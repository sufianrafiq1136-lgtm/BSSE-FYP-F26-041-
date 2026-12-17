import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import type { AuthenticatedDevice } from '../auth/auth.types';
import { PowerService } from '../power/power.service';
import {
  CalibrationDto,
  FilterDto,
  NodeDto,
  NodeSettingsDto,
  ReviewDto,
  UploadDto,
} from './telemetry.dto';
import { anomalies, defaultPolicy, Policy, Sample, units } from './reliability';
type Node = {
  id: string;
  farm_id: string;
  shed_id: string;
  controller_id: string;
  type: string;
  source: string;
  installed_at: Date;
  interval_seconds: number;
  enabled: boolean;
  last_communication_at: Date | null;
  policy: Policy;
};
@Injectable()
export class TelemetryService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private sweeping = false;
  constructor(
    private db: DataSource,
    private powerService: PowerService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.sweep().catch(() =>
        Logger.error('Sensor availability check failed', 'Telemetry'),
      );
    }, 30000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  private date(value: string): Date {
    if (
      !/(Z|[+-]\d{2}:\d{2})$/.test(value) ||
      !Number.isFinite(+new Date(value))
    )
      throw new BadRequestException('Use an ISO timestamp with a timezone.');
    return new Date(value);
  }
  private async node(
    farm: string,
    id: string,
    em: EntityManager = this.db.manager,
  ): Promise<Node> {
    const [row] = await em.query<Node[]>(
      'SELECT * FROM sensor_nodes WHERE farm_id=$1 AND id=$2',
      [farm, id],
    );
    if (!row) throw new NotFoundException('Sensor not found.');
    return row;
  }
  async create(farm: string, d: NodeDto) {
    const installed = this.date(d.installedAt);
    if (+installed > Date.now())
      throw new BadRequestException(
        'Installation time cannot be in the future.',
      );
    return this.db.transaction(async (em) => {
      const valid = await em.query(
        'SELECT s.id FROM sheds s, controller_devices c WHERE s.id=$1 AND s.farm_id=$2 AND s.is_active AND c.id=$3 AND c.farm_id=$2 AND c.is_active AND c.revoked_at IS NULL',
        [d.shedId, farm, d.controllerId],
      );
      if (!valid.length)
        throw new NotFoundException(
          'Active shed and controller required in this farm.',
        );
      const [row] = await em.query<Node[]>(
        `INSERT INTO sensor_nodes(identifier,name,farm_id,shed_id,controller_id,type,source,installed_at,interval_seconds,policy)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(identifier) DO NOTHING RETURNING *`,
        [
          d.identifier,
          d.name.trim(),
          farm,
          d.shedId,
          d.controllerId,
          d.type,
          d.source,
          installed,
          d.intervalSeconds,
          JSON.stringify(defaultPolicy(d.type)),
        ],
      );
      if (!row)
        throw new ConflictException('Sensor identifier is already registered.');
      await em.query(
        'INSERT INTO sensor_schedules(node_id,starts_at,interval_seconds,enabled) VALUES($1,$2,$3,true)',
        [row.id, installed, d.intervalSeconds],
      );
      return { ...row, unit: units[row.type] };
    });
  }
  async settings(farm: string, id: string, d: NodeSettingsDto) {
    if (d.policy.min >= d.policy.max)
      throw new BadRequestException('Minimum must be below maximum.');
    return this.db.transaction(async (em) => {
      await em.query(
        'SELECT id FROM sensor_nodes WHERE farm_id=$1 AND id=$2 FOR UPDATE',
        [farm, id],
      );
      const n = await this.node(farm, id, em);
      if (n.interval_seconds !== d.intervalSeconds || n.enabled !== d.enabled) {
        await em.query(
          'UPDATE sensor_schedules SET ends_at=now() WHERE node_id=$1 AND ends_at IS NULL',
          [id],
        );
        await em.query(
          'INSERT INTO sensor_schedules(node_id,starts_at,interval_seconds,enabled) VALUES($1,now(),$2,$3)',
          [id, d.intervalSeconds, d.enabled],
        );
      }
      await em.query(
        'UPDATE sensor_nodes SET interval_seconds=$2,enabled=$3,policy=$4,updated_at=now() WHERE id=$1',
        [id, d.intervalSeconds, d.enabled, JSON.stringify(d.policy)],
      );
      return this.node(farm, id, em);
    });
  }
  async ingest(device: AuthenticatedDevice, d: UploadDto) {
    const now = new Date(),
      sent = this.date(d.sentAt),
      clock = (+now - +sent) / 1000;
    const ack: { nodeId: string; id: string; duplicate: boolean }[] = [];
    await this.db.transaction(async (em) => {
      const ids = [...new Set(d.readings.map((r) => r.nodeId))].sort();
      for (const id of ids) {
        await em.query('SELECT id FROM sensor_nodes WHERE id=$1 FOR UPDATE', [
          id,
        ]);
        const n = await this.node(device.farmId, id, em);
        if (n.controller_id !== device.id)
          throw new NotFoundException(
            'Sensor not assigned to this controller.',
          );
        if (n.source !== d.source)
          throw new BadRequestException(
            'Reading source must match the registered sensor source.',
          );
        const changed: string[] = [];
        const silentSince = new Date(
          +new Date(n.last_communication_at ?? n.installed_at) +
            n.interval_seconds * n.policy.silentIntervals * 1000,
        );
        if (n.enabled && +silentSince < +now) {
          // Preserve outages even when the server was stopped during the gap.
          await em.query(
            "INSERT INTO sensor_faults(node_id,kind,detail,observed_at) VALUES($1,'silent','Communication resumed after a gap. Inspect power and network logs.',$2) ON CONFLICT DO NOTHING",
            [id, silentSince],
          );
          await em.query(
            'INSERT INTO sensor_outages(node_id,started_at) VALUES($1,$2) ON CONFLICT DO NOTHING',
            [id, silentSince],
          );
        }
        for (const r of d.readings.filter((r) => r.nodeId === id)) {
          const measured = this.date(r.measuredAt);
          if (
            +measured < +new Date(n.installed_at) ||
            +measured > +sent + 86400000
          )
            throw new BadRequestException(
              'Reading time is outside the supported installation or clock range.',
            );
          const old = await em.query<(Sample & { sequence: string })[]>(
            'SELECT * FROM sensor_readings WHERE node_id=$1 AND (id=$2 OR sequence=$3)',
            [id, r.id, r.sequence],
          );
          if (old.length) {
            if (
              old.length !== 1 ||
              old[0].id !== r.id ||
              Number(old[0].sequence) !== r.sequence ||
              +new Date(old[0].measured_at) !== +measured ||
              old[0].value !== r.value
            )
              throw new ConflictException(
                'Reading ID or sequence was reused with different data.',
              );
            await em.query(
              'UPDATE sensor_nodes SET duplicate_count=duplicate_count+1 WHERE id=$1',
              [id],
            );
            ack.push({ nodeId: id, id: r.id, duplicate: true });
          } else {
            await em.query(
              'INSERT INTO sensor_readings(id,node_id,sequence,measured_at,received_at,value,clock_offset_seconds,policy) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
              [
                r.id,
                id,
                r.sequence,
                measured,
                now,
                r.value,
                clock,
                JSON.stringify(n.policy),
              ],
            );
            changed.push(r.id);
            ack.push({ nodeId: id, id: r.id, duplicate: false });
          }
        }
        // Recheck successors too, so late packets can expose jumps or stuck runs.
        if (changed.length) {
          const rows = await em.query<(Sample & { policy: Policy })[]>(
            `SELECT DISTINCT r.* FROM sensor_readings seed
            CROSS JOIN LATERAL (SELECT * FROM sensor_readings x WHERE x.node_id=seed.node_id AND x.measured_at>=seed.measured_at ORDER BY x.measured_at,x.sequence LIMIT 101) r
            WHERE seed.node_id=$1 AND seed.id=ANY($2::uuid[]) ORDER BY r.measured_at,r.sequence`,
            [id, changed],
          );
          for (const r of rows) {
            const previous = await em.query<Sample[]>(
              'SELECT * FROM sensor_readings WHERE node_id=$1 AND measured_at<$2 ORDER BY measured_at DESC LIMIT 99',
              [id, r.measured_at],
            );
            const neighbors = await em.query<{ value: number }[]>(
              `SELECT DISTINCT ON(n.id) r.value FROM sensor_nodes n JOIN sensor_readings r ON r.node_id=n.id
              WHERE n.farm_id=$1 AND n.shed_id=$2 AND n.type=$3 AND n.source=$4 AND n.enabled AND n.id<>$5
              AND abs(extract(epoch FROM r.measured_at-$6::timestamptz))<=$7 AND abs(r.clock_offset_seconds)<=$8
              ORDER BY n.id,abs(extract(epoch FROM r.measured_at-$6::timestamptz))`,
              [
                n.farm_id,
                n.shed_id,
                n.type,
                n.source,
                id,
                r.measured_at,
                n.interval_seconds,
                n.policy.clockSeconds,
              ],
            );
            for (const kind of anomalies(
              r,
              previous.reverse(),
              neighbors.map((v) => v.value),
              r.policy,
            )) {
              await em.query(
                'INSERT INTO sensor_faults(node_id,reading_id,kind,detail,observed_at) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
                [
                  id,
                  r.id,
                  kind,
                  'Automatic check. Inspect the sensor and reference measurements before confirmation.',
                  r.measured_at,
                ],
              );
            }
          }
        }
        await em.query(
          'UPDATE sensor_nodes SET last_communication_at=$2 WHERE id=$1',
          [id, now],
        );
        await em.query(
          'UPDATE sensor_outages SET ended_at=$2 WHERE node_id=$1 AND ended_at IS NULL',
          [id, now],
        );
        await em.query(
          "UPDATE sensor_faults SET resolved_at=$2 WHERE node_id=$1 AND kind='silent' AND resolved_at IS NULL",
          [id, now],
        );
        if (
          changed.length &&
          (n.type === 'main_current' || n.type === 'generator_current')
        ) {
          await this.powerService.recomputeNode(em, device.farmId, id);
        }
      }
      await em.query(
        'UPDATE controller_devices SET last_seen_at=$2 WHERE id=$1',
        [device.id, now],
      );
    });
    return { serverTime: new Date().toISOString(), acknowledged: ack };
  }
  async sweep() {
    if (this.sweeping) return;
    this.sweeping = true;
    try {
      await this.db.transaction(async (em) => {
        // Row locks serialize this check with reconnecting uploads.
        const nodes = await em.query<
          (Node & { silent_since: Date })[]
        >(`SELECT *,coalesce(last_communication_at,installed_at)+interval '1 second'*interval_seconds*(policy->>'silentIntervals')::int AS silent_since
          FROM sensor_nodes WHERE enabled AND coalesce(last_communication_at,installed_at)+interval '1 second'*interval_seconds*(policy->>'silentIntervals')::int<now() FOR UPDATE`);
        for (const n of nodes) {
          await em.query(
            "INSERT INTO sensor_faults(node_id,kind,detail,observed_at) VALUES($1,'silent','No recent communication. Check power, network and sensor availability.',$2) ON CONFLICT DO NOTHING",
            [n.id, n.silent_since],
          );
          await em.query(
            'INSERT INTO sensor_outages(node_id,started_at) VALUES($1,$2) ON CONFLICT DO NOTHING',
            [n.id, n.silent_since],
          );
        }
      });
    } finally {
      this.sweeping = false;
    }
  }
  async nodes(farm: string, f: FilterDto = {}) {
    await this.sweep();
    const rows = await this.db.query(
      `SELECT n.*,s.name AS shed_name,r.value,r.measured_at,r.received_at,
      (SELECT count(*)::int FROM sensor_faults x WHERE x.node_id=n.id AND x.resolved_at IS NULL AND x.assessment<>'dismissed') AS open_faults,
      CASE WHEN NOT n.enabled THEN 'inactive' WHEN n.last_communication_at IS NULL OR n.last_communication_at<now()-interval '1 second'*n.interval_seconds*(n.policy->>'silentIntervals')::int THEN 'offline'
      WHEN EXISTS(SELECT 1 FROM sensor_faults x WHERE x.node_id=n.id AND x.assessment='confirmed' AND x.resolved_at IS NULL) THEN 'faulty' ELSE 'active' END AS status,
      (r.measured_at IS NULL OR r.measured_at<now()-interval '1 second'*n.interval_seconds*(n.policy->>'silentIntervals')::int OR r.measured_at>now()+interval '1 second'*(n.policy->>'clockSeconds')::int) AS stale
      FROM sensor_nodes n JOIN sheds s ON s.id=n.shed_id LEFT JOIN LATERAL(SELECT * FROM sensor_readings WHERE node_id=n.id ORDER BY measured_at DESC LIMIT 1) r ON true
      WHERE n.farm_id=$1 AND ($2::uuid IS NULL OR n.shed_id=$2) AND ($3::uuid IS NULL OR n.id=$3) AND ($4::text IS NULL OR n.source=$4)
      ORDER BY n.name,n.id`,
      [farm, f.shedId ?? null, f.nodeId ?? null, f.source ?? null],
    );
    return rows.map((r: Node) => ({ ...r, unit: units[r.type] }));
  }
  private range(f: FilterDto) {
    const to = f.to ? this.date(f.to) : new Date(),
      from = f.from ? this.date(f.from) : new Date(+to - 86400000);
    if (+from >= +to || +to - +from > 32 * 86400000 || +to > Date.now() + 1000)
      throw new BadRequestException(
        'Choose a past range of up to 32 days with start before end.',
      );
    return { from, to, page: f.page ?? 1, limit: f.limit ?? 50 };
  }
  async readings(farm: string, f: FilterDto, trend = false) {
    const { from, to, page, limit } = this.range(f);
    const args = [
      farm,
      f.shedId ?? null,
      f.nodeId ?? null,
      f.source ?? null,
      from,
      to,
    ];
    const where =
      'n.farm_id=$1 AND ($2::uuid IS NULL OR n.shed_id=$2) AND ($3::uuid IS NULL OR n.id=$3) AND ($4::text IS NULL OR n.source=$4) AND r.measured_at>=$5 AND r.measured_at<$6';
    if (trend)
      return this.db
        .query(
          `SELECT n.id AS node_id,n.name,n.type,n.source,date_trunc($7,r.measured_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS time,avg(r.value)::float AS value,min(r.value) AS min,max(r.value) AS max,count(*)::int AS samples
      FROM sensor_readings r JOIN sensor_nodes n ON n.id=r.node_id WHERE ${where} GROUP BY n.id,time ORDER BY time,n.id LIMIT 10001`,
          [...args, f.bucket ?? 'hour'],
        )
        .then((rows) => {
          if (rows.length > 10000)
            throw new BadRequestException(
              'Choose a shorter range, one sensor or a larger aggregation interval.',
            );
          return rows;
        });
    const [count] = await this.db.query(
      `SELECT count(*)::int AS total FROM sensor_readings r JOIN sensor_nodes n ON n.id=r.node_id WHERE ${where}`,
      args,
    );
    const rows = await this.db.query(
      `SELECT r.*,n.name,n.type,n.source FROM sensor_readings r JOIN sensor_nodes n ON n.id=r.node_id WHERE ${where} ORDER BY r.measured_at DESC,r.id LIMIT $7 OFFSET $8`,
      [...args, limit, (page - 1) * limit],
    );
    return { rows, total: count.total, page, limit };
  }
  async reliability(farm: string, f: FilterDto) {
    const { from, to } = this.range(f);
    return this.db.query(
      `SELECT n.id,n.name,n.type,n.source,n.duplicate_count,
      totals.expected::float,coalesce(observed.slots,0)::float AS received_slots,
      greatest(totals.expected-coalesce(observed.slots,0),0)::float AS missing,
      CASE WHEN totals.expected>0 THEN least(100,100.0*coalesce(observed.slots,0)/totals.expected)::float ELSE NULL END AS completeness,
      delays.readings,delays.p95_sync_seconds,delays.clock_discrepancies
      FROM sensor_nodes n
      LEFT JOIN LATERAL(SELECT sum(greatest(0,ceil(extract(epoch FROM least(coalesce(s.ends_at,$6),$6)-s.starts_at)/s.interval_seconds)-greatest(0,ceil(extract(epoch FROM $5::timestamptz-s.starts_at)/s.interval_seconds)))) AS expected FROM sensor_schedules s WHERE s.node_id=n.id AND s.enabled AND s.starts_at<$6 AND coalesce(s.ends_at,$6)>$5) totals ON true
      LEFT JOIN LATERAL(SELECT count(DISTINCT (s.id,floor(extract(epoch FROM r.measured_at-s.starts_at)/s.interval_seconds))) AS slots
        FROM sensor_readings r JOIN sensor_schedules s ON s.node_id=r.node_id AND s.enabled AND r.measured_at>=s.starts_at AND r.measured_at<coalesce(s.ends_at,$6)
        WHERE r.node_id=n.id AND r.measured_at>=$5 AND r.measured_at<$6
        AND s.starts_at+interval '1 second'*s.interval_seconds*floor(extract(epoch FROM r.measured_at-s.starts_at)/s.interval_seconds)>=$5
        AND abs(r.clock_offset_seconds)<=(r.policy->>'clockSeconds')::int) observed ON true
      LEFT JOIN LATERAL(SELECT count(*)::int AS readings,percentile_cont(0.95) WITHIN GROUP(ORDER BY greatest(0,extract(epoch FROM received_at-measured_at)))::float AS p95_sync_seconds,
        count(*) FILTER(WHERE abs(clock_offset_seconds)>(policy->>'clockSeconds')::int)::int AS clock_discrepancies FROM sensor_readings WHERE node_id=n.id AND measured_at>=$5 AND measured_at<$6) delays ON true
      WHERE n.farm_id=$1 AND ($2::uuid IS NULL OR n.shed_id=$2) AND ($3::uuid IS NULL OR n.id=$3) AND ($4::text IS NULL OR n.source=$4) ORDER BY n.name`,
      [farm, f.shedId ?? null, f.nodeId ?? null, f.source ?? null, from, to],
    );
  }
  async history(
    farm: string,
    f: FilterDto,
    kind: 'faults' | 'outages' | 'calibrations',
  ) {
    const { from, to, page, limit } = this.range(f);
    const table = {
      faults: 'sensor_faults',
      outages: 'sensor_outages',
      calibrations: 'sensor_calibrations',
    }[kind];
    const time = {
      faults: 'observed_at',
      outages: 'started_at',
      calibrations: 'measured_at',
    }[kind];
    const where = `n.farm_id=$1 AND ($2::uuid IS NULL OR n.shed_id=$2) AND ($3::uuid IS NULL OR n.id=$3) AND ($4::text IS NULL OR n.source=$4) AND x.${time}<$6 AND ${kind === 'outages' ? 'coalesce(x.ended_at,$6)>$5' : `x.${time}>=$5`}`;
    const args = [
      farm,
      f.shedId ?? null,
      f.nodeId ?? null,
      f.source ?? null,
      from,
      to,
    ];
    const [count] = await this.db.query(
      `SELECT count(*)::int AS total FROM ${table} x JOIN sensor_nodes n ON n.id=x.node_id WHERE ${where}`,
      args,
    );
    const rows = await this.db.query(
      `SELECT x.*,n.name,n.type,n.source ${kind === 'faults' ? ",(SELECT coalesce(jsonb_agg(v ORDER BY v.created_at),'[]') FROM sensor_fault_reviews v WHERE v.fault_id=x.id) AS reviews" : ''} FROM ${table} x JOIN sensor_nodes n ON n.id=x.node_id WHERE ${where} ORDER BY x.${time} DESC,x.id LIMIT $7 OFFSET $8`,
      [...args, limit, (page - 1) * limit],
    );
    return { rows, total: count.total, page, limit };
  }
  async review(farm: string, id: string, actor: string, d: ReviewDto) {
    return this.db.transaction(async (em) => {
      const rows = await em.query(
        'SELECT f.id FROM sensor_faults f JOIN sensor_nodes n ON n.id=f.node_id WHERE f.id=$1 AND n.farm_id=$2 FOR UPDATE OF f',
        [id, farm],
      );
      if (!rows.length) throw new NotFoundException('Fault not found.');
      await em.query(
        'INSERT INTO sensor_fault_reviews(fault_id,actor_id,assessment,resolved,notes) VALUES($1,$2,$3,$4,$5)',
        [id, actor, d.assessment, d.resolved, d.notes],
      );
      await em.query(
        'UPDATE sensor_faults SET assessment=$2,resolved_at=CASE WHEN $3 THEN now() ELSE NULL END WHERE id=$1',
        [id, d.assessment, d.resolved || d.assessment === 'dismissed'],
      );
      return { saved: true };
    });
  }
  async calibrate(farm: string, id: string, actor: string, d: CalibrationDto) {
    await this.node(farm, id);
    const time = this.date(d.measuredAt);
    if (+time > Date.now())
      throw new BadRequestException(
        'Calibration time cannot be in the future.',
      );
    const [row] = await this.db.query(
      'INSERT INTO sensor_calibrations(node_id,request_id,measured_at,reference_instrument,sensor_value,reference_value,notes,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(request_id) DO NOTHING RETURNING *',
      [
        id,
        d.requestId,
        time,
        d.referenceInstrument,
        d.sensorValue,
        d.referenceValue,
        d.notes,
        actor,
      ],
    );
    if (row) return row;
    const [old] = await this.db.query(
      'SELECT * FROM sensor_calibrations WHERE node_id=$1 AND request_id=$2',
      [id, d.requestId],
    );
    if (
      !old ||
      old.actor_id !== actor ||
      +new Date(old.measured_at) !== +time ||
      old.sensor_value !== d.sensorValue ||
      old.reference_value !== d.referenceValue ||
      old.notes !== d.notes ||
      old.reference_instrument !== d.referenceInstrument
    )
      throw new ConflictException(
        'Calibration request was reused with different data.',
      );
    return old;
  }
}
