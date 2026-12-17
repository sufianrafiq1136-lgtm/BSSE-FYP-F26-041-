import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { farmToday } from '../production/production-kpis';
import {
  allocateDieselCost,
  analyzeGenerator,
  analyzeMainSupply,
  DEFAULT_POWER_CONFIG,
  overlapSeconds,
  type AllocationTarget,
  type CurrentSample,
  type PowerConfig,
} from './power-state';
import {
  AllocateDieselDto,
  DieselLogDto,
  HourMeterDto,
  PowerConfigDto,
  PowerFilterDto,
} from './power.dto';

interface PowerConfigRow {
  farm_id: string;
  main_on_threshold_amps: number;
  main_off_threshold_amps: number;
  main_debounce_samples: number;
  generator_on_threshold_amps: number;
  generator_off_threshold_amps: number;
  generator_debounce_samples: number;
  stale_timeout_seconds: number;
  diesel_rate_lph: string;
  default_diesel_price_pkr: string;
  updated_at: Date;
}

interface PowerNodeRow {
  id: string;
  identifier: string;
  name: string;
  shed_id: string;
  shed_name: string;
  type: 'main_current' | 'generator_current';
  source: 'physical' | 'simulator';
  enabled: boolean;
  interval_seconds: number;
  installed_at: Date;
  last_communication_at: Date | null;
  duplicate_count: string;
  latest_value: number | null;
  latest_measured_at: Date | null;
  latest_received_at: Date | null;
}

@Injectable()
export class PowerService {
  constructor(private readonly db: DataSource) {}

  private parseIsoDate(value: string): Date {
    if (
      !/(Z|[+-]\d{2}:\d{2})$/.test(value) ||
      !Number.isFinite(+new Date(value))
    ) {
      throw new BadRequestException('Use an ISO timestamp with a timezone.');
    }
    return new Date(value);
  }

  private parseRange(f: PowerFilterDto, defaultDays = 7) {
    const to = f.to ? this.parseIsoDate(f.to) : new Date();
    const from = f.from
      ? this.parseIsoDate(f.from)
      : new Date(+to - defaultDays * 86400000);
    if (+from >= +to || +to - +from > 90 * 86400000 || +to > Date.now() + 1000) {
      throw new BadRequestException(
        'Choose a past range of up to 90 days with start before end.',
      );
    }
    return { from, to, page: f.page ?? 1, limit: f.limit ?? 50 };
  }

  private mapConfig(row?: PowerConfigRow): PowerConfig {
    if (!row) return { ...DEFAULT_POWER_CONFIG };
    return {
      mainOnThresholdAmps: Number(row.main_on_threshold_amps),
      mainOffThresholdAmps: Number(row.main_off_threshold_amps),
      mainDebounceSamples: Number(row.main_debounce_samples),
      generatorOnThresholdAmps: Number(row.generator_on_threshold_amps),
      generatorOffThresholdAmps: Number(row.generator_off_threshold_amps),
      generatorDebounceSamples: Number(row.generator_debounce_samples),
      staleTimeoutSeconds: Number(row.stale_timeout_seconds),
      dieselRateLph: Number(row.diesel_rate_lph),
      defaultDieselPricePkr: Number(row.default_diesel_price_pkr),
    };
  }

  async getConfig(
    farmId: string,
    em: EntityManager = this.db.manager,
  ): Promise<PowerConfig> {
    const [row] = await em.query<PowerConfigRow[]>(
      'SELECT * FROM power_configs WHERE farm_id=$1',
      [farmId],
    );
    return this.mapConfig(row);
  }

  async updateConfig(farmId: string, dto: PowerConfigDto) {
    if (dto.mainOffThresholdAmps > dto.mainOnThresholdAmps) {
      throw new BadRequestException(
        'Main supply off threshold cannot exceed on threshold.',
      );
    }
    if (dto.generatorOffThresholdAmps > dto.generatorOnThresholdAmps) {
      throw new BadRequestException(
        'Generator off threshold cannot exceed on threshold.',
      );
    }

    return this.db.transaction(async (em) => {
      await em.query(
        `INSERT INTO power_configs (
          farm_id, main_on_threshold_amps, main_off_threshold_amps, main_debounce_samples,
          generator_on_threshold_amps, generator_off_threshold_amps, generator_debounce_samples,
          stale_timeout_seconds, diesel_rate_lph, default_diesel_price_pkr, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now())
        ON CONFLICT (farm_id) DO UPDATE SET
          main_on_threshold_amps = EXCLUDED.main_on_threshold_amps,
          main_off_threshold_amps = EXCLUDED.main_off_threshold_amps,
          main_debounce_samples = EXCLUDED.main_debounce_samples,
          generator_on_threshold_amps = EXCLUDED.generator_on_threshold_amps,
          generator_off_threshold_amps = EXCLUDED.generator_off_threshold_amps,
          generator_debounce_samples = EXCLUDED.generator_debounce_samples,
          stale_timeout_seconds = EXCLUDED.stale_timeout_seconds,
          diesel_rate_lph = EXCLUDED.diesel_rate_lph,
          default_diesel_price_pkr = EXCLUDED.default_diesel_price_pkr,
          updated_at = now()`,
        [
          farmId,
          dto.mainOnThresholdAmps,
          dto.mainOffThresholdAmps,
          dto.mainDebounceSamples,
          dto.generatorOnThresholdAmps,
          dto.generatorOffThresholdAmps,
          dto.generatorDebounceSamples,
          dto.staleTimeoutSeconds,
          dto.dieselRateLph,
          dto.defaultDieselPricePkr,
        ],
      );

      const powerNodes = await em.query<{ id: string }[]>(
        `SELECT id FROM sensor_nodes WHERE farm_id=$1 AND type IN ('main_current','generator_current') FOR UPDATE`,
        [farmId],
      );
      for (const n of powerNodes) {
        await this.recomputeNode(em, farmId, n.id);
      }

      return this.getConfig(farmId, em);
    });
  }

  /**
   * Recompute electricity_outages or generator_sessions for one power node
   * atomically inside the caller's transaction (which holds FOR UPDATE on sensor_nodes).
   */
  async recomputeNode(
    em: EntityManager,
    farmId: string,
    nodeId: string,
  ): Promise<void> {
    const [node] = await em.query<
      { id: string; type: string; source: 'physical' | 'simulator' }[]
    >('SELECT id, type, source FROM sensor_nodes WHERE farm_id=$1 AND id=$2', [
      farmId,
      nodeId,
    ]);
    if (
      !node ||
      (node.type !== 'main_current' && node.type !== 'generator_current')
    ) {
      return;
    }

    const config = await this.getConfig(farmId, em);
    const rawSamples = await em.query<
      { measured_at: Date; value: number }[]
    >(
      `SELECT measured_at, value FROM sensor_readings
       WHERE node_id=$1 AND abs(clock_offset_seconds) <= (policy->>'clockSeconds')::int
       ORDER BY measured_at ASC, sequence ASC`,
      [nodeId],
    );

    const samples: CurrentSample[] = rawSamples.map((r) => ({
      measuredAt: new Date(r.measured_at),
      value: Number(r.value),
    }));
    const now = new Date();

    if (node.type === 'main_current') {
      const analysis = analyzeMainSupply(samples, config, now);
      await em.query('DELETE FROM electricity_outages WHERE node_id=$1', [
        nodeId,
      ]);
      for (const o of analysis.outages) {
        await em.query(
          `INSERT INTO electricity_outages(farm_id, node_id, started_at, ended_at, duration_seconds, source)
           VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT (node_id, started_at) DO NOTHING`,
          [farmId, nodeId, o.startedAt, o.endedAt, o.durationSeconds, node.source],
        );
      }
    } else {
      const analysis = analyzeGenerator(samples, config, now);
      await em.query('DELETE FROM generator_sessions WHERE node_id=$1', [
        nodeId,
      ]);
      for (const s of analysis.sessions) {
        await em.query(
          `INSERT INTO generator_sessions(
             farm_id, node_id, started_at, ended_at, duration_seconds,
             estimated_diesel_liters, estimated_cost_pkr, source
           ) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (node_id, started_at) DO NOTHING`,
          [
            farmId,
            nodeId,
            s.startedAt,
            s.endedAt,
            s.durationSeconds,
            s.estimatedDieselLiters,
            s.estimatedCostPkr,
            node.source,
          ],
        );
      }
    }
  }

  private async loadPowerNodes(
    farmId: string,
    filter: PowerFilterDto = {},
  ): Promise<PowerNodeRow[]> {
    return this.db.query<PowerNodeRow[]>(
      `SELECT n.id, n.identifier, n.name, n.shed_id, s.name AS shed_name, n.type, n.source,
              n.enabled, n.interval_seconds, n.installed_at, n.last_communication_at, n.duplicate_count,
              r.value AS latest_value, r.measured_at AS latest_measured_at, r.received_at AS latest_received_at
       FROM sensor_nodes n
       JOIN sheds s ON s.id = n.shed_id
       LEFT JOIN LATERAL (
         SELECT value, measured_at, received_at FROM sensor_readings
         WHERE node_id = n.id ORDER BY measured_at DESC, sequence DESC LIMIT 1
       ) r ON true
       WHERE n.farm_id=$1
         AND n.type IN ('main_current','generator_current')
         AND ($2::uuid IS NULL OR n.id=$2)
         AND ($3::text IS NULL OR n.source=$3)
       ORDER BY n.type, n.name`,
      [farmId, filter.nodeId ?? null, filter.source ?? null],
    );
  }

  private computeLiveNodeState(
    node: PowerNodeRow,
    config: PowerConfig,
    openOutageNodeIds: Set<string>,
    openSessionNodeIds: Set<string>,
    now: Date,
  ) {
    if (node.latest_measured_at === null || node.latest_value === null) {
      return 'unknown';
    }
    const ageSeconds =
      (now.getTime() - new Date(node.latest_measured_at).getTime()) / 1000;
    if (ageSeconds > config.staleTimeoutSeconds) {
      return 'stale';
    }
    if (node.type === 'main_current') {
      if (openOutageNodeIds.has(node.id)) return 'outage';
      return node.latest_value >= config.mainOnThresholdAmps
        ? 'available'
        : node.latest_value <= config.mainOffThresholdAmps
          ? 'outage'
          : 'available';
    }
    if (openSessionNodeIds.has(node.id)) return 'running';
    return node.latest_value >= config.generatorOnThresholdAmps
      ? 'running'
      : 'stopped';
  }

  async overview(farmId: string, isOwner: boolean, filter: PowerFilterDto = {}) {
    const config = await this.getConfig(farmId);
    const nodes = await this.loadPowerNodes(farmId, filter);
    const now = new Date();
    const dayAgo = new Date(+now - 86400000);
    const weekAgo = new Date(+now - 7 * 86400000);
    const monthAgo = new Date(+now - 30 * 86400000);

    const openOutages = await this.db.query<
      { id: string; node_id: string; started_at: Date; source: string }[]
    >(
      `SELECT id, node_id, started_at, source FROM electricity_outages
       WHERE farm_id=$1 AND ended_at IS NULL
         AND ($2::uuid IS NULL OR node_id=$2)
         AND ($3::text IS NULL OR source=$3)`,
      [farmId, filter.nodeId ?? null, filter.source ?? null],
    );
    const openSessions = await this.db.query<
      { id: string; node_id: string; started_at: Date; source: string }[]
    >(
      `SELECT id, node_id, started_at, source FROM generator_sessions
       WHERE farm_id=$1 AND ended_at IS NULL
         AND ($2::uuid IS NULL OR node_id=$2)
         AND ($3::text IS NULL OR source=$3)`,
      [farmId, filter.nodeId ?? null, filter.source ?? null],
    );

    const openOutageSet = new Set(openOutages.map((o) => o.node_id));
    const openSessionSet = new Set(openSessions.map((s) => s.node_id));

    const enrichedNodes = nodes.map((n) => ({
      id: n.id,
      identifier: n.identifier,
      name: n.name,
      shedName: n.shed_name,
      type: n.type,
      source: n.source,
      enabled: n.enabled,
      status: this.computeLiveNodeState(
        n,
        config,
        openOutageSet,
        openSessionSet,
        now,
      ),
      latestAmps: n.latest_value,
      latestMeasuredAt: n.latest_measured_at,
      latestReceivedAt: n.latest_received_at,
      lastCommunicationAt: n.last_communication_at,
    }));

    const mainNodes = enrichedNodes.filter((n) => n.type === 'main_current');
    const genNodes = enrichedNodes.filter((n) => n.type === 'generator_current');

    const mainStatus = !mainNodes.length
      ? 'unknown'
      : mainNodes.some((n) => n.status === 'outage')
        ? 'outage'
        : mainNodes.some((n) => n.status === 'available')
          ? 'available'
          : mainNodes.some((n) => n.status === 'stale')
            ? 'stale'
            : 'unknown';

    const generatorStatus = !genNodes.length
      ? 'unknown'
      : genNodes.some((n) => n.status === 'running')
        ? 'running'
        : genNodes.some((n) => n.status === 'stopped')
          ? 'stopped'
          : genNodes.some((n) => n.status === 'stale')
            ? 'stale'
            : 'unknown';

    const allOutages = await this.db.query<
      { started_at: Date; ended_at: Date | null }[]
    >(
      `SELECT started_at, ended_at FROM electricity_outages
       WHERE farm_id=$1
         AND ($2::uuid IS NULL OR node_id=$2)
         AND ($3::text IS NULL OR source=$3)`,
      [farmId, filter.nodeId ?? null, filter.source ?? null],
    );
    const allSessions = await this.db.query<
      {
        started_at: Date;
        ended_at: Date | null;
        duration_seconds: number | null;
        estimated_diesel_liters: string | null;
        estimated_cost_pkr: string | null;
      }[]
    >(
      `SELECT started_at, ended_at, duration_seconds, estimated_diesel_liters, estimated_cost_pkr
       FROM generator_sessions
       WHERE farm_id=$1
         AND ($2::uuid IS NULL OR node_id=$2)
         AND ($3::text IS NULL OR source=$3)`,
      [farmId, filter.nodeId ?? null, filter.source ?? null],
    );

    const sumOverlap = (
      rows: { started_at: Date; ended_at: Date | null }[],
      wStart: Date,
    ) =>
      rows.reduce(
        (acc, r) =>
          acc +
          overlapSeconds(
            new Date(r.started_at),
            r.ended_at ? new Date(r.ended_at) : now,
            wStart,
            now,
          ),
        0,
      );

    const outage24hSeconds = sumOverlap(allOutages, dayAgo);
    const outage7dSeconds = sumOverlap(allOutages, weekAgo);
    const outage30dSeconds = sumOverlap(allOutages, monthAgo);
    const outages24hCount = allOutages.filter(
      (o) =>
        new Date(o.started_at) < now &&
        (o.ended_at ? new Date(o.ended_at) : now) > dayAgo,
    ).length;

    const runtimeDailyHours = Number(
      (sumOverlap(allSessions, dayAgo) / 3600).toFixed(2),
    );
    const runtimeWeeklyHours = Number(
      (sumOverlap(allSessions, weekAgo) / 3600).toFixed(2),
    );
    const runtimeMonthlyHours = Number(
      (sumOverlap(allSessions, monthAgo) / 3600).toFixed(2),
    );
    const cumulativeSeconds = allSessions.reduce(
      (acc, s) =>
        acc +
        (s.duration_seconds != null
          ? Number(s.duration_seconds)
          : Math.max(0, (now.getTime() - new Date(s.started_at).getTime()) / 1000)),
      0,
    );
    const cumulativeRuntimeHours = Number((cumulativeSeconds / 3600).toFixed(2));
    const estimatedDieselLiters = Number(
      (cumulativeRuntimeHours * config.dieselRateLph).toFixed(3),
    );

    let ownerFinancials: {
      estimatedDieselCostPkr: number;
      actualDieselLiters: number;
      actualDieselCostPkr: number;
      unallocatedLogs: number;
    } | null = null;

    if (isOwner) {
      const [dieselAgg] = await this.db.query<
        {
          actual_liters: string;
          actual_cost: string;
          unallocated: number;
        }[]
      >(
        `SELECT coalesce(sum(actual_liters),0)::text AS actual_liters,
                coalesce(sum(total_cost_pkr),0)::text AS actual_cost,
                count(*) FILTER (WHERE allocated_at IS NULL)::int AS unallocated
         FROM diesel_consumption_logs WHERE farm_id=$1`,
        [farmId],
      );
      ownerFinancials = {
        estimatedDieselCostPkr: Number(
          (estimatedDieselLiters * config.defaultDieselPricePkr).toFixed(2),
        ),
        actualDieselLiters: Number(dieselAgg?.actual_liters ?? 0),
        actualDieselCostPkr: Number(dieselAgg?.actual_cost ?? 0),
        unallocatedLogs: Number(dieselAgg?.unallocated ?? 0),
      };
    }

    return {
      mainSupply: {
        status: mainStatus,
        latestAmps: mainNodes[0]?.latestAmps ?? null,
        latestMeasuredAt: mainNodes[0]?.latestMeasuredAt ?? null,
        activeOutageStartedAt: openOutages[0]?.started_at ?? null,
        outages24hCount,
        outage24hMinutes: Number((outage24hSeconds / 60).toFixed(1)),
        outage7dMinutes: Number((outage7dSeconds / 60).toFixed(1)),
        outage30dMinutes: Number((outage30dSeconds / 60).toFixed(1)),
      },
      generator: {
        status: generatorStatus,
        latestAmps: genNodes[0]?.latestAmps ?? null,
        latestMeasuredAt: genNodes[0]?.latestMeasuredAt ?? null,
        activeSessionStartedAt: openSessions[0]?.started_at ?? null,
        runtimeDailyHours,
        runtimeWeeklyHours,
        runtimeMonthlyHours,
        cumulativeRuntimeHours,
        estimatedDieselLiters,
      },
      config,
      nodes: enrichedNodes,
      financials: ownerFinancials,
    };
  }

  async outages(farmId: string, filter: PowerFilterDto) {
    const { from, to, page, limit } = this.parseRange(filter, 30);
    const args = [farmId, filter.nodeId ?? null, filter.source ?? null, from, to];
    const where = `o.farm_id=$1 AND ($2::uuid IS NULL OR o.node_id=$2) AND ($3::text IS NULL OR o.source=$3)
                   AND o.started_at < $5 AND coalesce(o.ended_at, $5) > $4`;

    const [summary] = await this.db.query<
      { total: number; total_seconds: number }[]
    >(
      `SELECT count(*)::int AS total,
              coalesce(sum(extract(epoch FROM least(coalesce(o.ended_at,$5),$5) - greatest(o.started_at,$4))),0)::float AS total_seconds
       FROM electricity_outages o WHERE ${where}`,
      args,
    );
    const rows = await this.db.query(
      `SELECT o.id, o.node_id, n.name AS node_name, o.source, o.started_at, o.ended_at, o.duration_seconds
       FROM electricity_outages o
       JOIN sensor_nodes n ON n.id = o.node_id
       WHERE ${where}
       ORDER BY o.started_at DESC, o.id
       LIMIT $6 OFFSET $7`,
      [...args, limit, (page - 1) * limit],
    );

    const rangeSeconds = Math.max(1, (to.getTime() - from.getTime()) / 1000);
    const totalSeconds = Number(summary?.total_seconds ?? 0);
    const availabilityPercent = Number(
      Math.max(0, Math.min(100, (1 - totalSeconds / rangeSeconds) * 100)).toFixed(
        2,
      ),
    );

    return {
      rows,
      total: Number(summary?.total ?? 0),
      page,
      limit,
      totalOutageMinutes: Number((totalSeconds / 60).toFixed(1)),
      availabilityPercent,
    };
  }

  async generator(farmId: string, isOwner: boolean, filter: PowerFilterDto) {
    const ov = await this.overview(farmId, isOwner, filter);
    const meters = await this.hourMeters(farmId, filter);
    const comparisons = await this.computeHourMeterComparisons(farmId, filter);
    return {
      generator: ov.generator,
      config: ov.config,
      nodes: ov.nodes.filter((n) => n.type === 'generator_current'),
      hourMeters: meters.rows,
      comparisons,
      financials: isOwner ? ov.financials : null,
    };
  }

  async sessions(farmId: string, isOwner: boolean, filter: PowerFilterDto) {
    const { from, to, page, limit } = this.parseRange(filter, 30);
    const args = [farmId, filter.nodeId ?? null, filter.source ?? null, from, to];
    const where = `s.farm_id=$1 AND ($2::uuid IS NULL OR s.node_id=$2) AND ($3::text IS NULL OR s.source=$3)
                   AND s.started_at < $5 AND coalesce(s.ended_at, $5) > $4`;

    const [count] = await this.db.query<{ total: number }[]>(
      `SELECT count(*)::int AS total FROM generator_sessions s WHERE ${where}`,
      args,
    );
    const rows = await this.db.query<
      {
        id: string;
        node_id: string;
        node_name: string;
        source: string;
        started_at: Date;
        ended_at: Date | null;
        duration_seconds: number | null;
        estimated_diesel_liters: string | null;
        estimated_cost_pkr: string | null;
      }[]
    >(
      `SELECT s.id, s.node_id, n.name AS node_name, s.source, s.started_at, s.ended_at,
              s.duration_seconds, s.estimated_diesel_liters, s.estimated_cost_pkr
       FROM generator_sessions s
       JOIN sensor_nodes n ON n.id = s.node_id
       WHERE ${where}
       ORDER BY s.started_at DESC, s.id
       LIMIT $6 OFFSET $7`,
      [...args, limit, (page - 1) * limit],
    );

    return {
      rows: rows.map((r) => ({
        id: r.id,
        nodeId: r.node_id,
        nodeName: r.node_name,
        source: r.source,
        startedAt: r.started_at,
        endedAt: r.ended_at,
        durationSeconds: r.duration_seconds,
        estimatedDieselLiters:
          r.estimated_diesel_liters != null
            ? Number(r.estimated_diesel_liters)
            : null,
        estimatedCostPkr:
          isOwner && r.estimated_cost_pkr != null
            ? Number(r.estimated_cost_pkr)
            : null,
      })),
      total: Number(count?.total ?? 0),
      page,
      limit,
    };
  }

  async hourMeters(farmId: string, filter: PowerFilterDto) {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 50;
    const args = [farmId, filter.nodeId ?? null];
    const where = `m.farm_id=$1 AND ($2::uuid IS NULL OR m.node_id=$2)`;
    const [count] = await this.db.query<{ total: number }[]>(
      `SELECT count(*)::int AS total FROM generator_hour_meters m WHERE ${where}`,
      args,
    );
    const rows = await this.db.query(
      `SELECT m.id, m.node_id, n.name AS node_name, m.recorded_at, m.meter_hours::float AS meter_hours,
              m.notes, u.full_name AS actor_name, m.created_at
       FROM generator_hour_meters m
       JOIN sensor_nodes n ON n.id = m.node_id
       JOIN users u ON u.id = m.actor_id
       WHERE ${where}
       ORDER BY m.recorded_at DESC, m.id
       LIMIT $3 OFFSET $4`,
      [...args, limit, (page - 1) * limit],
    );
    return { rows, total: Number(count?.total ?? 0), page, limit };
  }

  async recordHourMeter(farmId: string, actorId: string, dto: HourMeterDto) {
    const recordedAt = this.parseIsoDate(dto.recordedAt);
    if (+recordedAt > Date.now() + 1000) {
      throw new BadRequestException(
        'Hour-meter reading time cannot be in the future.',
      );
    }

    const [node] = await this.db.query<{ id: string }[]>(
      `SELECT id FROM sensor_nodes WHERE farm_id=$1 AND id=$2 AND type='generator_current'`,
      [farmId, dto.nodeId],
    );
    if (!node) {
      throw new NotFoundException('Generator current sensor not found in this farm.');
    }

    const [inserted] = await this.db.query(
      `INSERT INTO generator_hour_meters(farm_id, node_id, request_id, recorded_at, meter_hours, notes, actor_id)
       VALUES($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (request_id) DO NOTHING
       RETURNING *`,
      [
        farmId,
        dto.nodeId,
        dto.requestId,
        recordedAt,
        dto.meterHours.toFixed(2),
        (dto.notes ?? '').trim(),
        actorId,
      ],
    );
    if (inserted) return inserted;

    const [existing] = await this.db.query(
      'SELECT * FROM generator_hour_meters WHERE farm_id=$1 AND request_id=$2',
      [farmId, dto.requestId],
    );
    if (
      !existing ||
      existing.node_id !== dto.nodeId ||
      +new Date(existing.recorded_at) !== +recordedAt ||
      Number(existing.meter_hours) !== Number(dto.meterHours.toFixed(2))
    ) {
      throw new ConflictException(
        'Hour-meter request ID was reused with different details.',
      );
    }
    return existing;
  }

  private async computeHourMeterComparisons(
    farmId: string,
    filter: PowerFilterDto = {},
  ) {
    const genNodes = await this.db.query<{ id: string; name: string }[]>(
      `SELECT id, name FROM sensor_nodes
       WHERE farm_id=$1 AND type='generator_current'
         AND ($2::uuid IS NULL OR id=$2)
       ORDER BY name`,
      [farmId, filter.nodeId ?? null],
    );

    const results: {
      nodeId: string;
      nodeName: string;
      readingCount: number;
      baselineAt: Date | null;
      latestAt: Date | null;
      measuredDeltaHours: number | null;
      calculatedRuntimeHours: number | null;
      differenceHours: number | null;
      percentError: number | null;
    }[] = [];

    for (const node of genNodes) {
      const meters = await this.db.query<
        { recorded_at: Date; meter_hours: string }[]
      >(
        `SELECT recorded_at, meter_hours FROM generator_hour_meters
         WHERE farm_id=$1 AND node_id=$2 ORDER BY recorded_at ASC`,
        [farmId, node.id],
      );
      if (meters.length < 2) {
        results.push({
          nodeId: node.id,
          nodeName: node.name,
          readingCount: meters.length,
          baselineAt: meters[0]?.recorded_at ?? null,
          latestAt: meters.at(-1)?.recorded_at ?? null,
          measuredDeltaHours: null,
          calculatedRuntimeHours: null,
          differenceHours: null,
          percentError: null,
        });
        continue;
      }
      const first = meters[0];
      const last = meters[meters.length - 1];
      const firstTime = new Date(first.recorded_at);
      const lastTime = new Date(last.recorded_at);
      const measuredDelta = Number(
        (Number(last.meter_hours) - Number(first.meter_hours)).toFixed(2),
      );
      const sessions = await this.db.query<
        { started_at: Date; ended_at: Date | null }[]
      >(
        `SELECT started_at, ended_at FROM generator_sessions
         WHERE node_id=$1 AND started_at < $3 AND coalesce(ended_at, now()) > $2`,
        [node.id, firstTime, lastTime],
      );
      const calcSeconds = sessions.reduce(
        (acc, s) =>
          acc +
          overlapSeconds(
            new Date(s.started_at),
            s.ended_at ? new Date(s.ended_at) : lastTime,
            firstTime,
            lastTime,
          ),
        0,
      );
      const calcHours = Number((calcSeconds / 3600).toFixed(2));
      const diff = Number((calcHours - measuredDelta).toFixed(2));
      const pctError =
        measuredDelta > 0
          ? Number(((Math.abs(diff) / measuredDelta) * 100).toFixed(2))
          : null;

      results.push({
        nodeId: node.id,
        nodeName: node.name,
        readingCount: meters.length,
        baselineAt: firstTime,
        latestAt: lastTime,
        measuredDeltaHours: measuredDelta,
        calculatedRuntimeHours: calcHours,
        differenceHours: diff,
        percentError: pctError,
      });
    }

    return results;
  }

  async diesel(farmId: string, filter: PowerFilterDto) {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 50;
    const [count] = await this.db.query<{ total: number }[]>(
      'SELECT count(*)::int AS total FROM diesel_consumption_logs WHERE farm_id=$1',
      [farmId],
    );
    const logs = await this.db.query<
      {
        id: string;
        node_id: string | null;
        node_name: string | null;
        day: string;
        actual_liters: string;
        unit_price_pkr: string;
        total_cost_pkr: string;
        notes: string;
        allocation_method: string;
        allocated_at: Date | null;
        actor_name: string;
        created_at: Date;
      }[]
    >(
      `SELECT l.id, l.node_id, n.name AS node_name, l.day::text, l.actual_liters, l.unit_price_pkr,
              l.total_cost_pkr, l.notes, l.allocation_method, l.allocated_at, u.full_name AS actor_name, l.created_at
       FROM diesel_consumption_logs l
       LEFT JOIN sensor_nodes n ON n.id = l.node_id
       JOIN users u ON u.id = l.actor_id
       WHERE l.farm_id=$1
       ORDER BY l.day DESC, l.created_at DESC
       LIMIT $2 OFFSET $3`,
      [farmId, limit, (page - 1) * limit],
    );

    const logIds = logs.map((l) => l.id);
    const allocations = logIds.length
      ? await this.db.query<
          {
            diesel_log_id: string;
            batch_id: string;
            batch_code: string;
            diesel_ref: string;
            share_percent: string;
            allocated_liters: string;
            allocated_cost_pkr: string;
          }[]
        >(
          `SELECT a.diesel_log_id, a.batch_id, b.code AS batch_code, a.diesel_ref,
                  a.share_percent, a.allocated_liters, a.allocated_cost_pkr
           FROM diesel_batch_allocations a
           JOIN flock_batches b ON b.id = a.batch_id
           WHERE a.diesel_log_id = ANY($1::uuid[])
           ORDER BY b.code`,
          [logIds],
        )
      : [];

    const allocByLog = new Map<string, typeof allocations>();
    for (const a of allocations) {
      const list = allocByLog.get(a.diesel_log_id) ?? [];
      list.push(a);
      allocByLog.set(a.diesel_log_id, list);
    }

    const config = await this.getConfig(farmId);
    const [est] = await this.db.query<{ liters: string; cost: string }[]>(
      `SELECT coalesce(sum(estimated_diesel_liters),0)::text AS liters,
              coalesce(sum(estimated_cost_pkr),0)::text AS cost
       FROM generator_sessions WHERE farm_id=$1`,
      [farmId],
    );
    const [act] = await this.db.query<{ liters: string; cost: string }[]>(
      `SELECT coalesce(sum(actual_liters),0)::text AS liters,
              coalesce(sum(total_cost_pkr),0)::text AS cost
       FROM diesel_consumption_logs WHERE farm_id=$1`,
      [farmId],
    );

    const batches = await this.db.query<
      { id: string; code: string; status: string; live_birds: number; finalized: boolean }[]
    >(
      `SELECT b.id, b.code, b.status,
              greatest(0, b.chicks
                - coalesce((SELECT sum(r.mortality + r.culls) FROM flock_records r WHERE r.batch_id = b.id), 0)
                - coalesce((SELECT sum(e.birds) FROM batch_finance_entries e WHERE e.batch_id = b.id AND e.kind='sale'), 0)
              )::int AS live_birds,
              EXISTS(SELECT 1 FROM batch_finance_closures c WHERE c.batch_id = b.id) AS finalized
       FROM flock_batches b
       WHERE b.farm_id=$1 AND b.status IN ('Active','Completed')
       ORDER BY b.placement DESC, b.code`,
      [farmId],
    );

    const estimatedLiters = Number(est?.liters ?? 0);
    const actualLiters = Number(act?.liters ?? 0);
    const estimationErrorLiters =
      actualLiters > 0 ? Number((estimatedLiters - actualLiters).toFixed(3)) : null;
    const estimationErrorPercent =
      actualLiters > 0
        ? Number(
            ((Math.abs(estimatedLiters - actualLiters) / actualLiters) * 100).toFixed(
              2,
            ),
          )
        : null;

    return {
      summary: {
        dieselRateLph: config.dieselRateLph,
        defaultDieselPricePkr: config.defaultDieselPricePkr,
        estimatedLiters,
        estimatedCostPkr: Number(est?.cost ?? 0),
        actualLiters,
        actualCostPkr: Number(act?.cost ?? 0),
        estimationErrorLiters,
        estimationErrorPercent,
      },
      rows: logs.map((l) => ({
        id: l.id,
        nodeId: l.node_id,
        nodeName: l.node_name,
        day: l.day,
        actualLiters: Number(l.actual_liters),
        unitPricePkr: Number(l.unit_price_pkr),
        totalCostPkr: Number(l.total_cost_pkr),
        notes: l.notes,
        allocationMethod: l.allocation_method,
        allocatedAt: l.allocated_at,
        actorName: l.actor_name,
        createdAt: l.created_at,
        allocations: (allocByLog.get(l.id) ?? []).map((a) => ({
          batchId: a.batch_id,
          batchCode: a.batch_code,
          dieselRef: a.diesel_ref,
          sharePercent: Number(a.share_percent),
          allocatedLiters: Number(a.allocated_liters),
          allocatedCostPkr: Number(a.allocated_cost_pkr),
        })),
      })),
      batches,
      total: Number(count?.total ?? 0),
      page,
      limit,
    };
  }

  async recordDiesel(farmId: string, actorId: string, dto: DieselLogDto) {
    if (dto.day > farmToday()) {
      throw new BadRequestException('Diesel consumption date cannot be in the future.');
    }
    if (dto.nodeId) {
      const [node] = await this.db.query<{ id: string }[]>(
        `SELECT id FROM sensor_nodes WHERE farm_id=$1 AND id=$2 AND type='generator_current'`,
        [farmId, dto.nodeId],
      );
      if (!node) {
        throw new NotFoundException('Generator sensor not found in this farm.');
      }
    }

    const [inserted] = await this.db.query(
      `INSERT INTO diesel_consumption_logs(
         farm_id, node_id, request_id, day, actual_liters, unit_price_pkr, total_cost_pkr, notes, actor_id
       ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (request_id) DO NOTHING
       RETURNING *`,
      [
        farmId,
        dto.nodeId ?? null,
        dto.requestId,
        dto.day,
        dto.actualLiters.toFixed(3),
        dto.unitPricePkr.toFixed(2),
        dto.totalCostPkr.toFixed(2),
        dto.notes.trim(),
        actorId,
      ],
    );
    if (inserted) return inserted;

    const [existing] = await this.db.query(
      'SELECT *, day::text AS day_text FROM diesel_consumption_logs WHERE farm_id=$1 AND request_id=$2',
      [farmId, dto.requestId],
    );
    if (
      !existing ||
      existing.day_text !== dto.day ||
      Number(existing.actual_liters) !== Number(dto.actualLiters.toFixed(3)) ||
      Number(existing.total_cost_pkr) !== Number(dto.totalCostPkr.toFixed(2))
    ) {
      throw new ConflictException(
        'Diesel consumption request ID was reused with different details.',
      );
    }
    return existing;
  }

  async allocateDiesel(
    farmId: string,
    dieselLogId: string,
    actorId: string,
    dto: AllocateDieselDto,
  ) {
    return this.db.transaction(async (em) => {
      const [log] = await em.query<
        {
          id: string;
          farm_id: string;
          day: string;
          actual_liters: string;
          unit_price_pkr: string;
          total_cost_pkr: string;
          notes: string;
          allocated_at: Date | null;
        }[]
      >(
        `SELECT id, farm_id, day::text, actual_liters, unit_price_pkr, total_cost_pkr, notes, allocated_at
         FROM diesel_consumption_logs WHERE id=$1 AND farm_id=$2 FOR UPDATE`,
        [dieselLogId, farmId],
      );
      if (!log) {
        throw new NotFoundException('Diesel consumption record not found.');
      }
      if (log.allocated_at !== null) {
        throw new ConflictException(
          'This diesel consumption record has already been allocated to batch costing.',
        );
      }

      const batchIds = dto.batches.map((b) => b.batchId);
      const foundBatches = await em.query<
        {
          id: string;
          code: string;
          chicks: number;
          finalized: boolean;
          live_birds: number;
        }[]
      >(
        `SELECT b.id, b.code, b.chicks,
                EXISTS(SELECT 1 FROM batch_finance_closures c WHERE c.batch_id = b.id) AS finalized,
                greatest(0, b.chicks
                  - coalesce((SELECT sum(r.mortality + r.culls) FROM flock_records r WHERE r.batch_id = b.id), 0)
                  - coalesce((SELECT sum(e.birds) FROM batch_finance_entries e WHERE e.batch_id = b.id AND e.kind='sale'), 0)
                )::int AS live_birds
         FROM flock_batches b
         WHERE b.farm_id=$1 AND b.id = ANY($2::uuid[])
         FOR UPDATE OF b`,
        [farmId, batchIds],
      );

      if (foundBatches.length !== new Set(batchIds).size) {
        throw new NotFoundException(
          'One or more selected batches were not found in this farm.',
        );
      }
      const finalizedBatch = foundBatches.find((b) => b.finalized);
      if (finalizedBatch) {
        throw new ConflictException(
          `Batch ${finalizedBatch.code} finances are finalized. Reopen them before allocating diesel cost.`,
        );
      }

      const batchMap = new Map(foundBatches.map((b) => [b.id, b]));
      const targets: AllocationTarget[] = dto.batches.map((b) => ({
        batchId: b.batchId,
        weight: batchMap.get(b.batchId)?.live_birds ?? 0,
        percent: b.percent,
      }));

      let computed;
      try {
        computed = allocateDieselCost(
          dto.method,
          Number(log.actual_liters),
          Number(log.total_cost_pkr),
          targets,
        );
      } catch (err) {
        throw new BadRequestException(
          err instanceof Error ? err.message : 'Invalid allocation request.',
        );
      }

      const savedAllocations: {
        batchId: string;
        batchCode: string;
        financeEntryId: string;
        dieselRef: string;
        sharePercent: number;
        allocatedLiters: number;
        allocatedCostPkr: number;
      }[] = [];

      for (const alloc of computed) {
        const dieselRef = `diesel:${log.id}:${alloc.batchId}`;
        const batch = batchMap.get(alloc.batchId)!;
        const entryNotes = `Generator diesel (${dto.method}, ${alloc.sharePercent}%): ${log.notes}`;

        const [entry] = await em.query<{ id: string }[]>(
          `INSERT INTO batch_finance_entries(
             day, amount, unit_cost, notes, category, quantity, birds, weight_kg,
             diesel_ref, kind, farm_id, batch_id, recorded_by
           ) VALUES($1,$2,$3,$4,'Diesel',$5,NULL,NULL,$6,'expense',$7,$8,$9)
           RETURNING id, kind, day::text, amount, category, quantity, unit_cost AS "unitCost",
                     notes, diesel_ref AS "dieselRef", version`,
          [
            log.day,
            alloc.allocatedCostPkr.toFixed(2),
            Number(log.unit_price_pkr).toFixed(2),
            entryNotes,
            alloc.allocatedLiters.toFixed(3),
            dieselRef,
            farmId,
            alloc.batchId,
            actorId,
          ],
        );

        const histKey = randomUUID();
        const fingerprint = createHash('sha256')
          .update(JSON.stringify([actorId, 'diesel allocated', dieselRef, alloc]))
          .digest('hex');

        await em.query(
          `INSERT INTO batch_finance_history(
             batch_id, actor, event, request_key, fingerprint, before_value, after_value
           ) VALUES($1,$2,'expense added',$3,$4,NULL,$5)`,
          [alloc.batchId, actorId, histKey, fingerprint, JSON.stringify(entry)],
        );

        await em.query(
          `INSERT INTO diesel_batch_allocations(
             diesel_log_id, farm_id, batch_id, finance_entry_id, diesel_ref,
             share_percent, allocated_liters, allocated_cost_pkr
           ) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            log.id,
            farmId,
            alloc.batchId,
            entry.id,
            dieselRef,
            alloc.sharePercent.toFixed(2),
            alloc.allocatedLiters.toFixed(3),
            alloc.allocatedCostPkr.toFixed(2),
          ],
        );

        savedAllocations.push({
          batchId: alloc.batchId,
          batchCode: batch.code,
          financeEntryId: entry.id,
          dieselRef,
          sharePercent: alloc.sharePercent,
          allocatedLiters: alloc.allocatedLiters,
          allocatedCostPkr: alloc.allocatedCostPkr,
        });
      }

      await em.query(
        `UPDATE diesel_consumption_logs SET allocation_method=$2, allocated_at=now() WHERE id=$1`,
        [log.id, dto.method],
      );

      return {
        dieselLogId: log.id,
        method: dto.method,
        allocations: savedAllocations,
      };
    });
  }

  async analytics(farmId: string, isOwner: boolean, filter: PowerFilterDto) {
    const { from, to } = this.parseRange(filter, 30);
    const args = [farmId, filter.nodeId ?? null, filter.source ?? null, from, to];

    const telemetryReliability = await this.db.query(
      `SELECT n.id, n.name, n.type, n.source, n.duplicate_count,
              totals.expected::float,
              coalesce(observed.slots,0)::float AS received_slots,
              greatest(totals.expected - coalesce(observed.slots,0), 0)::float AS missing,
              CASE WHEN totals.expected > 0 THEN least(100, 100.0 * coalesce(observed.slots,0) / totals.expected)::float ELSE NULL END AS completeness,
              delays.readings,
              delays.clock_discrepancies
       FROM sensor_nodes n
       LEFT JOIN LATERAL(
         SELECT sum(greatest(0, ceil(extract(epoch FROM least(coalesce(s.ends_at,$5),$5) - s.starts_at) / s.interval_seconds)
           - greatest(0, ceil(extract(epoch FROM $4::timestamptz - s.starts_at) / s.interval_seconds)))) AS expected
         FROM sensor_schedules s
         WHERE s.node_id=n.id AND s.enabled AND s.starts_at < $5 AND coalesce(s.ends_at,$5) > $4
       ) totals ON true
       LEFT JOIN LATERAL(
         SELECT count(DISTINCT (s.id, floor(extract(epoch FROM r.measured_at - s.starts_at) / s.interval_seconds))) AS slots
         FROM sensor_readings r
         JOIN sensor_schedules s ON s.node_id=r.node_id AND s.enabled AND r.measured_at >= s.starts_at AND r.measured_at < coalesce(s.ends_at,$5)
         WHERE r.node_id=n.id AND r.measured_at >= $4 AND r.measured_at < $5
           AND s.starts_at + interval '1 second' * s.interval_seconds * floor(extract(epoch FROM r.measured_at - s.starts_at) / s.interval_seconds) >= $4
           AND abs(r.clock_offset_seconds) <= (r.policy->>'clockSeconds')::int
       ) observed ON true
       LEFT JOIN LATERAL(
         SELECT count(*)::int AS readings,
                count(*) FILTER (WHERE abs(clock_offset_seconds) > (policy->>'clockSeconds')::int)::int AS clock_discrepancies
         FROM sensor_readings WHERE node_id=n.id AND measured_at >= $4 AND measured_at < $5
       ) delays ON true
       WHERE n.farm_id=$1
         AND n.type IN ('main_current','generator_current')
         AND ($2::uuid IS NULL OR n.id=$2)
         AND ($3::text IS NULL OR n.source=$3)
       ORDER BY n.type, n.name`,
      args,
    );

    const dailyOutages = await this.db.query<
      { day: string; outage_count: number; outage_minutes: number }[]
    >(
      `SELECT date_trunc('day', started_at AT TIME ZONE 'UTC')::date::text AS day,
              count(*)::int AS outage_count,
              round((coalesce(sum(extract(epoch FROM least(coalesce(ended_at,$5),$5) - greatest(started_at,$4))),0) / 60.0)::numeric, 1)::float AS outage_minutes
       FROM electricity_outages
       WHERE farm_id=$1 AND ($2::uuid IS NULL OR node_id=$2) AND ($3::text IS NULL OR source=$3)
         AND started_at < $5 AND coalesce(ended_at,$5) > $4
       GROUP BY 1 ORDER BY 1`,
      args,
    );

    const dailyRuntime = await this.db.query<
      { day: string; session_count: number; runtime_hours: number; estimated_liters: number }[]
    >(
      `SELECT date_trunc('day', started_at AT TIME ZONE 'UTC')::date::text AS day,
              count(*)::int AS session_count,
              round((coalesce(sum(extract(epoch FROM least(coalesce(ended_at,$5),$5) - greatest(started_at,$4))),0) / 3600.0)::numeric, 2)::float AS runtime_hours,
              round(coalesce(sum(estimated_diesel_liters),0)::numeric, 3)::float AS estimated_liters
       FROM generator_sessions
       WHERE farm_id=$1 AND ($2::uuid IS NULL OR node_id=$2) AND ($3::text IS NULL OR source=$3)
         AND started_at < $5 AND coalesce(ended_at,$5) > $4
       GROUP BY 1 ORDER BY 1`,
      args,
    );

    const dayMap = new Map<
      string,
      {
        day: string;
        outageCount: number;
        outageMinutes: number;
        sessionCount: number;
        runtimeHours: number;
        estimatedLiters: number;
      }
    >();
    for (const o of dailyOutages) {
      dayMap.set(o.day, {
        day: o.day,
        outageCount: o.outage_count,
        outageMinutes: o.outage_minutes,
        sessionCount: 0,
        runtimeHours: 0,
        estimatedLiters: 0,
      });
    }
    for (const r of dailyRuntime) {
      const existing = dayMap.get(r.day) ?? {
        day: r.day,
        outageCount: 0,
        outageMinutes: 0,
        sessionCount: 0,
        runtimeHours: 0,
        estimatedLiters: 0,
      };
      existing.sessionCount = r.session_count;
      existing.runtimeHours = r.runtime_hours;
      existing.estimatedLiters = r.estimated_liters;
      dayMap.set(r.day, existing);
    }

    const dailySeries = [...dayMap.values()].sort((a, b) =>
      a.day.localeCompare(b.day),
    );
    const hourMeterComparisons = await this.computeHourMeterComparisons(
      farmId,
      filter,
    );

    let dieselAccuracy: {
      estimatedLiters: number;
      actualLiters: number;
      errorLiters: number | null;
      errorPercent: number | null;
      actualCostPkr: number;
    } | null = null;

    if (isOwner) {
      const d = await this.diesel(farmId, filter);
      dieselAccuracy = {
        estimatedLiters: d.summary.estimatedLiters,
        actualLiters: d.summary.actualLiters,
        errorLiters: d.summary.estimationErrorLiters,
        errorPercent: d.summary.estimationErrorPercent,
        actualCostPkr: d.summary.actualCostPkr,
      };
    }

    return {
      telemetryReliability,
      dailySeries,
      hourMeterComparisons,
      dieselAccuracy,
    };
  }
}
