import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { Batch, Daily } from '../production/production.entity';
import { farmToday } from '../production/production-kpis';
import { soldBirds, validatePopulation } from '../production/population';
import { CloseDto, ExpenseDto, SaleDto } from './finance.dto';
import { financeSummary } from './finance-summary';

const columns =
  `id, kind, day::text, amount, category, quantity, unit_cost AS "unitCost",
   birds, weight_kg AS "weightKg", notes, diesel_ref AS "dieselRef",
   recorded_by AS "recordedBy", created_at AS "createdAt", updated_at AS "updatedAt", version`;
interface Entry {
  id: string;
  version: number;
  dieselRef: string | null;
}
@Injectable()
export class FinanceService {
  constructor(private db: DataSource) {}
  summary(farm: string) {
    return this.db.query(financeSummary, [farm]);
  }
  async details(farm: string, batch: string) {
    return this.db.transaction('REPEATABLE READ', async (m) => {
      await m.findOneByOrFail(Batch, { id: batch, farmId: farm });
      const entries = await m.query(
        `SELECT ${columns},(SELECT full_name FROM users WHERE id=recorded_by) AS recorder FROM batch_finance_entries WHERE batch_id=$1 ORDER BY day DESC,created_at DESC`,
        [batch],
      );
      const history = await m.query(
        'SELECT h.id,h.event,h.at,u.full_name AS actor,h.before_value AS before,h.after_value AS after FROM batch_finance_history h JOIN users u ON u.id=h.actor WHERE h.batch_id=$1 ORDER BY h.at DESC',
        [batch],
      );
      return { entries, history };
    });
  }
  private async mutation(
    farm: string,
    id: string,
    actor: string,
    event: string,
    target: string | null,
    d: ExpenseDto | SaleDto | CloseDto,
    run: (
      m: EntityManager,
      b: Batch,
    ) => Promise<{ before: object | null; after: object }>,
  ) {
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify([
          actor,
          event,
          target,
          Object.entries(d).sort(([a], [b]) => a.localeCompare(b)),
        ]),
      )
      .digest('hex');
    return this.db.transaction(async (m) => {
      const b = await m.findOneOrFail(Batch, {
        where: { id, farmId: farm },
        lock: { mode: 'pessimistic_write' },
      });
      const [prior] = await m.query(
        'SELECT fingerprint,after_value FROM batch_finance_history WHERE batch_id=$1 AND request_key=$2',
        [id, d.requestKey],
      );
      if (prior) {
        if (prior.fingerprint !== fingerprint)
          throw new ConflictException(
            'This submission key has already been used for different details.',
          );
        return prior.after_value;
      }
      const { before, after } = await run(m, b);
      await m.query(
        'INSERT INTO batch_finance_history(batch_id,actor,event,request_key,fingerprint,before_value,after_value) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [id, actor, event, d.requestKey, fingerprint, before, after],
      );
      return after;
    });
  }
  save(
    farm: string,
    batchId: string,
    actor: string,
    d: ExpenseDto | SaleDto,
    id?: string,
    version?: number,
  ) {
    const expense = d instanceof ExpenseDto;
    const kind = expense ? 'expense' : 'sale';
    return this.mutation(
      farm,
      batchId,
      actor,
      kind + (id ? ' corrected' : ' added'),
      id ?? null,
      d,
      async (m, b) => {
        if (
          (
            await m.query(
              'SELECT 1 FROM batch_finance_closures WHERE batch_id=$1',
              [batchId],
            )
          ).length
        )
          throw new ConflictException(
            'Reopen the batch finances before making a correction.',
          );
        if (d.day > farmToday())
          throw new BadRequestException(
            'The transaction date cannot be in the future.',
          );
        let before: Entry | null = null;
        if (id) {
          [before] = await m.query(
            `SELECT ${columns} FROM batch_finance_entries WHERE id=$1 AND batch_id=$2 AND kind=$3`,
            [id, batchId, kind],
          );
          if (!before) throw new NotFoundException();
          if (before.version !== version)
            throw new ConflictException(
              'Another correction was saved. Reload the record before editing.',
            );
        }
        if (expense) {
          if (
            Number(d.amount) <= 0 ||
            (d.quantity != null && Number(d.quantity) <= 0)
          )
            throw new BadRequestException(
              'Expense amount and supplied quantity must be positive.',
            );
          if (d.dieselRef && d.category !== 'Diesel')
            throw new BadRequestException(
              'A generator event can only be linked to a diesel expense.',
            );
          if (before?.dieselRef && d.dieselRef !== before.dieselRef)
            throw new ConflictException(
              'Keep the original diesel event reference.',
            );
        } else {
          if (
            (!['Active', 'Completed'].includes(b.status) &&
              !(id && b.status === 'Cancelled')) ||
            d.day < b.placement ||
            d.day > (b.ended ?? farmToday())
          )
            throw new BadRequestException(
              'Choose a sale date within an active or completed placement.',
            );
          if (Number(d.weightKg) <= 0)
            throw new BadRequestException(
              'Enter a positive measured sale weight.',
            );
          const sales = (await soldBirds(m, batchId)).filter(
            (s) => s.id !== id,
          );
          validatePopulation(b.chicks, await m.findBy(Daily, { batchId }), [
            ...sales,
            { id: id ?? '', day: d.day, birds: d.birds },
          ]);
        }
        const values = [
          d.day,
          d.amount,
          d.unitCost ?? null,
          d.notes?.trim() ?? '',
          expense ? d.category : null,
          expense ? (d.quantity ?? null) : null,
          expense ? null : d.birds,
          expense ? null : d.weightKg,
          expense ? (d.dieselRef ?? null) : null,
        ];
        const [after] = id
          ? await m.query(
              `WITH saved AS (
                 UPDATE batch_finance_entries
                 SET day=$1, amount=$2, unit_cost=$3, notes=$4, category=$5, quantity=$6,
                     birds=$7, weight_kg=$8, diesel_ref=$9, updated_at=now(), version=version+1
                 WHERE id=$10 AND batch_id=$11 RETURNING ${columns}
               ) SELECT * FROM saved`,
              [...values, id, batchId],
            )
          : await m.query(
              `INSERT INTO batch_finance_entries(
                 day, amount, unit_cost, notes, category, quantity, birds, weight_kg,
                 diesel_ref, kind, farm_id, batch_id, recorded_by
               ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
               RETURNING ${columns}`,
              [...values, kind, farm, batchId, actor],
            );
        return { before, after };
      },
    );
  }
  close(farm: string, batch: string, actor: string, d: CloseDto) {
    return this.mutation(
      farm,
      batch,
      actor,
      d.finalized ? 'Finances finalized' : 'Finances reopened',
      null,
      d,
      async (m, b) => {
        if (b.status !== 'Completed')
          throw new ConflictException(
            'Complete the production batch before finalizing its finances.',
          );
        const [previous] = await m.query(
          'SELECT closed_at FROM batch_finance_closures WHERE batch_id=$1',
          [batch],
        );
        if (!!previous === d.finalized)
          throw new ConflictException(
            'The financial status has already changed.',
          );
        if (d.finalized) {
          if (
            !(
              await m.query(
                'SELECT 1 FROM batch_finance_entries WHERE batch_id=$1 LIMIT 1',
                [batch],
              )
            ).length
          )
            throw new BadRequestException(
              'Record the batch costs or sales before finalizing.',
            );
          await m.query(
            'INSERT INTO batch_finance_closures(batch_id,actor) VALUES($1,$2)',
            [batch, actor],
          );
        } else
          await m.query(
            'DELETE FROM batch_finance_closures WHERE batch_id=$1',
            [batch],
          );
        return {
          before: { finalized: !!previous },
          after: { finalized: d.finalized },
        };
      },
    );
  }
}
