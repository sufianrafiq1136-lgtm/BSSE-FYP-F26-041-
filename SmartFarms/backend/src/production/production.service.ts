import { soldBirds, validatePopulation } from './population';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { createHash } from 'node:crypto';
import { ShedEntity } from '../database/entities';
import { Batch, Daily, History, GrowthStandard } from './production.entity';
import {
  BatchDto,
  DailyDto,
  CorrectionDto,
  LifecycleDto,
} from './production.dto';
import { days, farmToday, productionTrend } from './production-kpis';

@Injectable()
export class ProductionService {
  constructor(private db: DataSource) {}
  async list(farmId: string) {
    const batches = await this.db.manager.find(Batch, {
      where: { farmId },
      order: { placement: 'DESC', code: 'ASC' },
    });
    const losses: { batchId: string; loss: number }[] = await this.db.query(
      `SELECT removals.batch_id AS "batchId", sum(removals.n)::float8 AS loss
       FROM (
         SELECT r.batch_id, r.mortality::bigint + r.culls AS n
         FROM flock_records r JOIN flock_batches b ON b.id=r.batch_id
         WHERE b.farm_id=$1
         UNION ALL
         SELECT batch_id, birds FROM batch_finance_entries
         WHERE farm_id=$1 AND kind='sale'
       ) removals GROUP BY removals.batch_id`,
      [farmId],
    );
    const byBatch = new Map(losses.map((v) => [v.batchId, v.loss]));
    return batches.map((b) =>
      Object.assign(b, {
        age: Math.max(0, days(b.placement, b.ended ?? farmToday())),
        live:
          b.status === 'Planned' ? null : b.chicks - (byBatch.get(b.id) ?? 0),
      }),
    );
  }
  async details(farmId: string, id: string) {
    const batch = await this.db.manager.findOneByOrFail(Batch, { id, farmId });
    const [records, history, standards] = await Promise.all([
      this.db.manager.find(Daily, {
        where: { batchId: id },
        order: { day: 'ASC' },
      }),
      this.db.manager.find(History, {
        where: { batchId: id },
        order: { occurredAt: 'DESC' },
        select: {
          id: true,
          actor: true,
          event: true,
          occurredAt: true,
          beforeValue: true,
          afterValue: true,
        },
      }),
      this.db.manager.find(GrowthStandard, {
        where: { breed: batch.breed, edition: '2022 as hatched' },
        order: { age: 'ASC' },
      }),
    ]);
    const actors = [
      ...new Set([
        ...history.map((h) => h.actor),
        ...records.map((r) => r.recordedBy),
      ]),
    ];
    const people: { id: string; name: string }[] = await this.db.query(
      'SELECT id, full_name AS name FROM users WHERE id=ANY($1::uuid[])',
      [actors],
    );
    return {
      people: Object.fromEntries(people.map((p) => [p.id, p.name])),
      batch,
      records,
      history,
      standards,
      trend: productionTrend(
        batch,
        records,
        new Map(standards.map((s) => [s.age, s.grams])),
        await soldBirds(this.db.manager, id),
      ),
    };
  }
  private async checkShed(
    m: EntityManager,
    b: BatchDto | Batch,
    farmId: string,
  ) {
    const shed = await m.findOneOrFail(ShedEntity, {
      where: { id: b.shedId, farmId, isActive: true },
      lock: { mode: 'pessimistic_write' },
    });
    if (shed.capacity === null || b.chicks > shed.capacity)
      throw new BadRequestException(
        'Set a shed capacity that covers the placement count.',
      );
  }
  private async checkOccupancy(m: EntityManager, b: BatchDto | Batch) {
    if (b.placement > farmToday())
      throw new BadRequestException(
        'Activation requires a placement date on or before today.',
      );
    const overlap = await m
      .createQueryBuilder(Batch, 'b')
      .where('b.shedId=:shed', { shed: b.shedId })
      .andWhere(
        "(b.status='Active' OR (b.status='Completed' AND b.ended>=:placement) OR (b.status='Cancelled' AND b.ended>=:placement AND EXISTS(SELECT 1 FROM flock_history h WHERE h.batch_id=b.id AND h.after_value->>'status'='Active')))",
        { placement: b.placement },
      )
      .getExists();
    if (overlap)
      throw new ConflictException('This shed has an overlapping batch.');
  }
  async capacity(farmId: string, id: string, capacity: number) {
    return this.db.transaction(async (m) => {
      const shed = await m.findOneOrFail(ShedEntity, {
        where: { id, farmId },
        lock: { mode: 'pessimistic_write' },
      });
      const occupied = await m
        .createQueryBuilder(Batch, 'b')
        .where(
          "b.shedId=:id AND b.status IN ('Active','Planned') AND b.chicks>:capacity",
          { id, capacity },
        )
        .getExists();
      if (occupied)
        throw new ConflictException(
          'A current placement exceeds that capacity.',
        );
      shed.capacity = capacity;
      return m.save(shed);
    });
  }
  async create(farmId: string, actor: string, d: BatchDto) {
    if (d.expected < d.placement)
      throw new BadRequestException(
        'Expected completion must follow placement.',
      );
    if (
      (d.waterMin == null) !== (d.waterMax == null) ||
      (d.waterMin != null && (d.waterMax ?? 0) <= d.waterMin)
    )
      throw new BadRequestException(
        'Enter an increasing pair of water-to-feed limits.',
      );
    return this.db.transaction(async (m) => {
      await this.checkShed(m, d, farmId);
      if (d.status === 'Active') await this.checkOccupancy(m, d);
      const batch = await m.save(
        Batch,
        Object.assign(m.create(Batch, d), {
          farmId,
          code: d.code.toUpperCase(),
          breed: d.breed.trim(),
        }),
      );
      await m.save(History, {
        batchId: batch.id,
        actor,
        event: 'Batch created',
        afterValue: batch,
      });
      return batch;
    });
  }
  async lifecycle(farmId: string, id: string, actor: string, d: LifecycleDto) {
    return this.db.transaction(async (m) => {
      const b = await m.findOneOrFail(Batch, {
        where: { id, farmId },
        lock: { mode: 'pessimistic_write' },
      });
      const before = structuredClone(b);
      if (!(
        (b.status === 'Planned' &&
          ['Active', 'Cancelled'].includes(d.status)) ||
        (b.status === 'Active' && ['Completed', 'Cancelled'].includes(d.status))
      ))
        throw new ConflictException('This batch cannot make that change.');
      if (d.status === 'Active') {
        await this.checkShed(m, b, farmId);
        await this.checkOccupancy(m, b);
      } else b.ended = farmToday();
      b.status = d.status;
      await m.save(b);
      await m.save(History, {
        batchId: id,
        actor,
        event: 'Batch ' + d.status.toLowerCase(),
        beforeValue: before,
        afterValue: b,
      });
      return b;
    });
  }
  async record(
    farmId: string,
    batchId: string,
    actor: string,
    d: DailyDto | CorrectionDto,
    recordId?: string,
  ) {
    if (d.accountId !== actor)
      throw new ForbiddenException(
        'Sign in with the account that created this entry.',
      );
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify([
          batchId,
          recordId ?? null,
          ...Object.entries(d).sort(([a], [b]) => a.localeCompare(b)),
        ]),
      )
      .digest('hex');
    return this.db.transaction(async (m) => {
      const batch = await m.findOneOrFail(Batch, {
        where: { id: batchId, farmId },
        lock: { mode: 'pessimistic_write' },
      });
      const replay = await m.findOneBy(History, {
        requestKey: d.requestKey,
        actor,
      });
      if (replay) {
        if (replay.fingerprint !== fingerprint)
          throw new ConflictException('This submission has changed.');
        return replay.afterValue;
      }
      const entries = await m.find(Daily, {
        where: { batchId },
        order: { day: 'ASC' },
      });
      const prior = recordId
        ? entries.find((r) => r.id === recordId)
        : undefined;
      if (recordId && !prior) throw new NotFoundException();
      if (prior && prior.version !== (d as CorrectionDto).version)
        throw new ConflictException(
          'A newer correction exists. Review the current record.',
        );
      if (!prior && entries.some((r) => r.day === d.day))
        throw new ConflictException('A record already exists for this date.');
      if (batch.status !== 'Active' && !(prior && batch.status === 'Completed'))
        throw new ConflictException('This batch is closed for entry.');
      if (
        d.day < batch.placement ||
        d.day > (batch.ended ?? farmToday()) ||
        (prior && prior.day !== d.day)
      )
        throw new BadRequestException(
          'Choose a date within this batch. Correction dates must match the original.',
        );
      if ((d.sample === 0) !== (d.weight == null))
        throw new BadRequestException(
          'Enter both the sample count and weight, or leave the sample empty.',
        );
      const changed = m.create(Daily, {
        id: prior?.id,
        createdAt: prior?.createdAt,
        batchId,
        day: d.day,
        mortality: d.mortality,
        culls: d.culls,
        feed: d.feed,
        water: d.water,
        sample: d.sample,
        weight: d.weight ?? null,
        notes: d.notes,
        recordedBy: prior?.recordedBy ?? actor,
        version: (prior?.version ?? 0) + 1,
      });
      validatePopulation(
        batch.chicks,
        [...entries.filter((r) => r.id !== recordId), changed],
        await soldBirds(m, batchId),
      );
      const saved = await m.save(changed);
      await m.save(History, {
        batchId,
        actor,
        requestKey: d.requestKey,
        fingerprint,
        event: prior ? 'Record corrected' : 'Record added',
        beforeValue: prior ?? null,
        afterValue: saved,
      });
      return saved;
    });
  }
}
