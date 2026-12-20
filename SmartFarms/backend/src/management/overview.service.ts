import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../auth/auth.types';
import { FarmRole, PlatformRole } from '../database/entities';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AuthorizedFarmRow {
  id: string;
  name: string;
  code: string;
  role: FarmRole;
  isActive: boolean;
  locationName: string | null;
  shedCount: number;
  activeShedCount: number;
  activeBatchCount: number;
}

export interface AuthorizedShedRow {
  id: string;
  farmId: string;
  farmName: string;
  name: string;
  isActive: boolean;
  capacity: number | null;
  activeBatchId: string | null;
  activeBatchCode: string | null;
  currentBirds: number | null;
  latestRiskLevel: string | null;
  latestTempC: number | null;
}

export interface PriorityAlertRow {
  id: string;
  farmId: string;
  farmName: string;
  shedId: string | null;
  shedName: string | null;
  category: string;
  priority: string;
  status: string;
  title: string;
  description: string;
  recommendedAction: string;
  occurrenceCount: number;
  occurredAt: string;
}

export interface OverviewSummaryResponse {
  scope: {
    farmId: string | null;
    farmName: string | null;
    shedId: string | null;
    shedName: string | null;
    resolvedFarmId: string | null;
    resolvedFarmName: string | null;
    isAllFarms: boolean;
    isAllSheds: boolean;
  };
  farms: AuthorizedFarmRow[];
  sheds: AuthorizedShedRow[];
  kpis: {
    totalFarms: number;
    totalSheds: number;
    activeSheds: number;
    activeBatches: number;
    teamMembers: number;
    teamScope: 'farm';
    connectedDevices: number;
    totalDevices: number;
    connectedControllers: number;
    totalControllers: number;
    connectedSensors: number;
    totalSensors: number;
  };
  priorityAlerts: PriorityAlertRow[];
  alertCounts: {
    openCount: number;
    priorityCount: number;
  };
  operationalSummary: {
    totalLiveBirds: number;
    shedsAtHeatRisk: number;
    activeOutages: number;
    activeGeneratorSessions: number;
    latestTelemetryAt: string | null;
  };
}

export interface GlobalSearchResultItem {
  id: string;
  category:
    | 'page'
    | 'farm'
    | 'shed'
    | 'batch'
    | 'team'
    | 'device'
    | 'alert'
    | 'owner';
  title: string;
  subtitle: string;
  href: string;
  badge?: string;
  farmId?: string;
  shedId?: string;
}

export interface GlobalSearchResponse {
  query: string;
  results: GlobalSearchResultItem[];
}

export interface ScopedTeamMemberRow {
  id: string;
  userId: string;
  farmId: string;
  farmName: string;
  name: string;
  username: string;
  role: FarmRole;
  isActive: boolean;
  accountStatus: string;
}

interface RawFarmMembership {
  id: string;
  name: string;
  code: string;
  role: FarmRole;
  isActive: boolean;
  locationName: string | null;
}

@Injectable()
export class OverviewService {
  constructor(private readonly db: DataSource) {}

  private assertUuid(value: string | undefined, label: string): string | null {
    if (!value || value.trim() === '' || value === 'all') {
      return null;
    }
    const trimmed = value.trim();
    if (!UUID_REGEX.test(trimmed)) {
      throw new BadRequestException(`Invalid ${label} identifier.`);
    }
    return trimmed;
  }

  private async getAuthorizedOperationalFarms(
    user: AuthenticatedUser,
  ): Promise<RawFarmMembership[]> {
    if (
      user.platformRole === PlatformRole.SUPER_ADMIN &&
      user.memberships.length === 0
    ) {
      throw new ForbiddenException(
        'Platform administration accounts do not access private farm operational overviews.',
      );
    }

    const rows = (await this.db.query(
      `SELECT f.id, f.name, f.code, m.role, f.is_active AS "isActive",
              NULLIF(TRIM(hc.location_name), '') AS "locationName"
       FROM farm_memberships m
       JOIN farms f ON f.id = m.farm_id
       LEFT JOIN heat_stress_configs hc ON hc.farm_id = f.id
       WHERE m.user_id = $1
         AND m.is_active = true
         AND f.is_active = true
         AND m.role IN ('FARM_OWNER', 'FARM_MANAGER')
       ORDER BY f.name ASC`,
      [user.id],
    )) as RawFarmMembership[];

    if (rows.length === 0) {
      throw new ForbiddenException(
        'No active Farm Owner or Farm Manager memberships found.',
      );
    }

    return rows;
  }

  private async resolveScope(
    user: AuthenticatedUser,
    farmIdParam?: string,
    shedIdParam?: string,
  ): Promise<{
    allFarms: RawFarmMembership[];
    requestedFarmId: string | null;
    requestedShedId: string | null;
    effectiveFarmIds: string[];
    effectiveShedId: string | null;
    selectedFarm: RawFarmMembership | null;
    selectedShed: { id: string; name: string; farmId: string; farmName: string } | null;
    resolvedFarm: RawFarmMembership | null;
  }> {
    const allFarms = await this.getAuthorizedOperationalFarms(user);
    const farmById = new Map(allFarms.map((f) => [f.id, f]));

    const requestedFarmId = this.assertUuid(farmIdParam, 'farm');
    const requestedShedId = this.assertUuid(shedIdParam, 'shed');

    let selectedFarm: RawFarmMembership | null = null;
    if (requestedFarmId) {
      selectedFarm = farmById.get(requestedFarmId) ?? null;
      if (!selectedFarm) {
        throw new NotFoundException('Farm not found.');
      }
    }

    let selectedShed: {
      id: string;
      name: string;
      farmId: string;
      farmName: string;
    } | null = null;

    if (requestedShedId) {
      const shedRows = (await this.db.query(
        `SELECT s.id, s.name, s.farm_id AS "farmId", f.name AS "farmName"
         FROM sheds s
         JOIN farms f ON f.id = s.farm_id
         WHERE s.id = $1`,
        [requestedShedId],
      )) as Array<{ id: string; name: string; farmId: string; farmName: string }>;

      const shed = shedRows[0];
      if (!shed || !farmById.has(shed.farmId)) {
        throw new NotFoundException('Shed not found.');
      }
      if (requestedFarmId && shed.farmId !== requestedFarmId) {
        throw new NotFoundException('Shed not found in the selected farm.');
      }
      selectedShed = shed;
    }

    // Scenario 1: All Farms + All Sheds -> all authorized farm IDs, no shed filter
    // Scenario 2: Selected Farm + All Sheds -> [selectedFarm.id], no shed filter
    // Scenario 3: Selected Farm + Selected Shed -> [selectedFarm.id], selectedShed.id
    // Scenario 4: All Farms + Selected Shed -> [selectedShed.farmId], selectedShed.id
    let effectiveFarmIds: string[];
    let resolvedFarm: RawFarmMembership | null = selectedFarm;

    if (selectedShed) {
      effectiveFarmIds = [selectedShed.farmId];
      resolvedFarm = farmById.get(selectedShed.farmId) ?? null;
    } else if (selectedFarm) {
      effectiveFarmIds = [selectedFarm.id];
    } else {
      effectiveFarmIds = allFarms.map((f) => f.id);
    }

    return {
      allFarms,
      requestedFarmId,
      requestedShedId,
      effectiveFarmIds,
      effectiveShedId: selectedShed?.id ?? null,
      selectedFarm,
      selectedShed,
      resolvedFarm,
    };
  }

  async getOverviewSummary(
    user: AuthenticatedUser,
    farmIdParam?: string,
    shedIdParam?: string,
  ): Promise<OverviewSummaryResponse> {
    const scope = await this.resolveScope(user, farmIdParam, shedIdParam);
    const allFarmIds = scope.allFarms.map((f) => f.id);
    const effectiveFarmIds = scope.effectiveFarmIds;
    const effectiveShedId = scope.effectiveShedId;

    const ownerEffectiveFarmIds = scope.allFarms
      .filter(
        (f) =>
          f.role === FarmRole.FARM_OWNER && effectiveFarmIds.includes(f.id),
      )
      .map((f) => f.id);

    const shedsListFarmIds = scope.selectedFarm
      ? [scope.selectedFarm.id]
      : allFarmIds;

    const [
      farmStatsRows,
      shedRows,
      kpiRow,
      deviceRow,
      alertRows,
      alertCountRow,
      opSummaryRow,
    ] = await Promise.all([
      this.db.query(
        `SELECT f.id,
                COUNT(DISTINCT s.id)::int AS "shedCount",
                COUNT(DISTINCT s.id) FILTER (WHERE s.is_active = true)::int AS "activeShedCount",
                COUNT(DISTINCT b.id) FILTER (WHERE b.status = 'Active')::int AS "activeBatchCount"
         FROM farms f
         LEFT JOIN sheds s ON s.farm_id = f.id
         LEFT JOIN flock_batches b ON b.farm_id = f.id
         WHERE f.id = ANY($1::uuid[])
         GROUP BY f.id`,
        [allFarmIds],
      ) as Promise<
        Array<{
          id: string;
          shedCount: number;
          activeShedCount: number;
          activeBatchCount: number;
        }>
      >,

      this.db.query(
        `SELECT s.id,
                s.farm_id AS "farmId",
                f.name AS "farmName",
                s.name,
                s.is_active AS "isActive",
                s.capacity,
                ab.id AS "activeBatchId",
                ab.code AS "activeBatchCode",
                ab.current_birds AS "currentBirds",
                lr.risk_level AS "latestRiskLevel",
                lr.temperature_c AS "latestTempC"
         FROM sheds s
         JOIN farms f ON f.id = s.farm_id
         LEFT JOIN LATERAL (
           SELECT b.id, b.code,
                  GREATEST(
                    0,
                    b.chicks
                    - COALESCE((SELECT SUM(r.mortality + r.culls) FROM flock_records r WHERE r.batch_id = b.id), 0)
                    - COALESCE((SELECT SUM(fe.birds) FROM batch_finance_entries fe WHERE fe.batch_id = b.id AND fe.kind = 'sale'), 0)
                  )::int AS current_birds
           FROM flock_batches b
           WHERE b.shed_id = s.id AND b.status = 'Active'
           ORDER BY b.placement DESC
           LIMIT 1
         ) ab ON true
         LEFT JOIN LATERAL (
           SELECT ra.risk_level, ra.temperature_c
           FROM shed_risk_assessments ra
           WHERE ra.shed_id = s.id
           ORDER BY ra.assessed_at DESC
           LIMIT 1
         ) lr ON true
         WHERE s.farm_id = ANY($1::uuid[])
         ORDER BY f.name ASC, s.name ASC`,
        [shedsListFarmIds],
      ) as Promise<AuthorizedShedRow[]>,

      this.db.query(
        `SELECT
           (SELECT COUNT(*)::int FROM sheds s
            WHERE s.farm_id = ANY($1::uuid[])
              AND ($2::uuid IS NULL OR s.id = $2)) AS "totalSheds",
           (SELECT COUNT(*)::int FROM sheds s
            WHERE s.farm_id = ANY($1::uuid[])
              AND ($2::uuid IS NULL OR s.id = $2)
              AND s.is_active = true) AS "activeSheds",
           (SELECT COUNT(*)::int FROM flock_batches b
            WHERE b.farm_id = ANY($1::uuid[])
              AND ($2::uuid IS NULL OR b.shed_id = $2)
              AND b.status = 'Active') AS "activeBatches",
           (SELECT COUNT(DISTINCT m.user_id)::int FROM farm_memberships m
            JOIN users u ON u.id = m.user_id
            WHERE m.farm_id = ANY($1::uuid[])
              AND m.is_active = true
              AND u.status = 'ACTIVE') AS "teamMembers"`,
        [effectiveFarmIds, effectiveShedId],
      ) as Promise<
        Array<{
          totalSheds: number;
          activeSheds: number;
          activeBatches: number;
          teamMembers: number;
        }>
      >,

      this.db.query(
        `SELECT
           (SELECT COUNT(*)::int FROM controller_devices c
            WHERE c.farm_id = ANY($3::uuid[])
              AND c.is_active = true
              AND c.revoked_at IS NULL
              AND (
                $2::uuid IS NULL
                OR EXISTS (
                  SELECT 1 FROM sensor_nodes sn
                  WHERE sn.controller_id = c.id AND sn.shed_id = $2
                )
              )
              AND c.last_seen_at IS NOT NULL
              AND c.last_seen_at >= now() - interval '15 minutes') AS "connectedControllers",
           (SELECT COUNT(*)::int FROM controller_devices c
            WHERE c.farm_id = ANY($3::uuid[])
              AND c.is_active = true
              AND c.revoked_at IS NULL
              AND (
                $2::uuid IS NULL
                OR EXISTS (
                  SELECT 1 FROM sensor_nodes sn
                  WHERE sn.controller_id = c.id AND sn.shed_id = $2
                )
              )) AS "totalControllers",
           (SELECT COUNT(*)::int FROM sensor_nodes n
            WHERE n.farm_id = ANY($1::uuid[])
              AND ($2::uuid IS NULL OR n.shed_id = $2)
              AND n.enabled = true
              AND n.last_communication_at IS NOT NULL
              AND n.last_communication_at >= now() - interval '1 second' * n.interval_seconds * COALESCE((n.policy->>'silentIntervals')::int, 3)) AS "connectedSensors",
           (SELECT COUNT(*)::int FROM sensor_nodes n
            WHERE n.farm_id = ANY($1::uuid[])
              AND ($2::uuid IS NULL OR n.shed_id = $2)
              AND n.enabled = true) AS "totalSensors"`,
        [effectiveFarmIds, effectiveShedId, ownerEffectiveFarmIds],
      ) as Promise<
        Array<{
          connectedControllers: number;
          totalControllers: number;
          connectedSensors: number;
          totalSensors: number;
        }>
      >,

      this.db.query(
        `SELECT a.id,
                a.farm_id AS "farmId",
                f.name AS "farmName",
                a.shed_id AS "shedId",
                s.name AS "shedName",
                a.category,
                a.priority,
                a.status,
                a.title,
                a.description,
                a.recommended_action AS "recommendedAction",
                a.occurrence_count AS "occurrenceCount",
                a.last_occurred_at AS "occurredAt"
         FROM alerts a
         JOIN farms f ON f.id = a.farm_id
         LEFT JOIN sheds s ON s.id = a.shed_id
         WHERE a.farm_id = ANY($1::uuid[])
           AND ($2::uuid IS NULL OR a.shed_id = $2)
           AND a.status IN ('Open', 'Acknowledged')
         ORDER BY
           CASE a.priority
             WHEN 'Critical' THEN 1
             WHEN 'High' THEN 2
             WHEN 'Medium' THEN 3
             ELSE 4
           END ASC,
           a.last_occurred_at DESC
         LIMIT 5`,
        [effectiveFarmIds, effectiveShedId],
      ) as Promise<PriorityAlertRow[]>,

      this.db.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'Open')::int AS "openCount",
           COUNT(*) FILTER (WHERE status IN ('Open', 'Acknowledged') AND priority IN ('Critical', 'High'))::int AS "priorityCount"
         FROM alerts
         WHERE farm_id = ANY($1::uuid[])
           AND ($2::uuid IS NULL OR shed_id = $2)`,
        [effectiveFarmIds, effectiveShedId],
      ) as Promise<Array<{ openCount: number; priorityCount: number }>>,

      this.db.query(
        `SELECT
           COALESCE((
             SELECT SUM(
               GREATEST(
                 0,
                 b.chicks
                 - COALESCE((SELECT SUM(r.mortality + r.culls) FROM flock_records r WHERE r.batch_id = b.id), 0)
                 - COALESCE((SELECT SUM(fe.birds) FROM batch_finance_entries fe WHERE fe.batch_id = b.id AND fe.kind = 'sale'), 0)
               )
             )::int
             FROM flock_batches b
             WHERE b.farm_id = ANY($1::uuid[])
               AND ($2::uuid IS NULL OR b.shed_id = $2)
               AND b.status = 'Active'
           ), 0) AS "totalLiveBirds",
           (SELECT COUNT(*)::int FROM (
             SELECT DISTINCT ON (ra.shed_id) ra.risk_level
             FROM shed_risk_assessments ra
             WHERE ra.farm_id = ANY($1::uuid[])
               AND ($2::uuid IS NULL OR ra.shed_id = $2)
             ORDER BY ra.shed_id, ra.assessed_at DESC
           ) latest WHERE latest.risk_level IN ('High', 'Medium')) AS "shedsAtHeatRisk",
           (SELECT COUNT(*)::int FROM electricity_outages eo
            JOIN sensor_nodes sn ON sn.id = eo.node_id
            WHERE eo.farm_id = ANY($1::uuid[])
              AND ($2::uuid IS NULL OR sn.shed_id = $2)
              AND eo.ended_at IS NULL) AS "activeOutages",
           (SELECT COUNT(*)::int FROM generator_sessions gs
            JOIN sensor_nodes sn ON sn.id = gs.node_id
            WHERE gs.farm_id = ANY($1::uuid[])
              AND ($2::uuid IS NULL OR sn.shed_id = $2)
              AND gs.ended_at IS NULL) AS "activeGeneratorSessions",
           (SELECT MAX(n.last_communication_at)
            FROM sensor_nodes n
            WHERE n.farm_id = ANY($1::uuid[])
              AND ($2::uuid IS NULL OR n.shed_id = $2)) AS "latestTelemetryAt"`,
        [effectiveFarmIds, effectiveShedId],
      ) as Promise<
        Array<{
          totalLiveBirds: number;
          shedsAtHeatRisk: number;
          activeOutages: number;
          activeGeneratorSessions: number;
          latestTelemetryAt: Date | string | null;
        }>
      >,
    ]);

    const farmStatsById = new Map(farmStatsRows.map((row) => [row.id, row]));
    const farms: AuthorizedFarmRow[] = scope.allFarms.map((farm) => {
      const stats = farmStatsById.get(farm.id);
      return {
        ...farm,
        shedCount: stats?.shedCount ?? 0,
        activeShedCount: stats?.activeShedCount ?? 0,
        activeBatchCount: stats?.activeBatchCount ?? 0,
      };
    });

    const kpi = kpiRow[0] ?? {
      totalSheds: 0,
      activeSheds: 0,
      activeBatches: 0,
      teamMembers: 0,
    };
    const dev = deviceRow[0] ?? {
      connectedControllers: 0,
      totalControllers: 0,
      connectedSensors: 0,
      totalSensors: 0,
    };
    const counts = alertCountRow[0] ?? { openCount: 0, priorityCount: 0 };
    const op = opSummaryRow[0] ?? {
      totalLiveBirds: 0,
      shedsAtHeatRisk: 0,
      activeOutages: 0,
      activeGeneratorSessions: 0,
      latestTelemetryAt: null,
    };

    return {
      scope: {
        farmId: scope.selectedFarm?.id ?? null,
        farmName: scope.selectedFarm?.name ?? null,
        shedId: scope.selectedShed?.id ?? null,
        shedName: scope.selectedShed?.name ?? null,
        resolvedFarmId: scope.resolvedFarm?.id ?? null,
        resolvedFarmName: scope.resolvedFarm?.name ?? null,
        isAllFarms: !scope.selectedFarm,
        isAllSheds: !scope.selectedShed,
      },
      farms,
      sheds: shedRows,
      kpis: {
        totalFarms: effectiveFarmIds.length,
        totalSheds: kpi.totalSheds,
        activeSheds: kpi.activeSheds,
        activeBatches: kpi.activeBatches,
        teamMembers: kpi.teamMembers,
        teamScope: 'farm',
        connectedDevices: dev.connectedControllers + dev.connectedSensors,
        totalDevices: dev.totalControllers + dev.totalSensors,
        connectedControllers: dev.connectedControllers,
        totalControllers: dev.totalControllers,
        connectedSensors: dev.connectedSensors,
        totalSensors: dev.totalSensors,
      },
      priorityAlerts: alertRows.map((a) => ({
        ...a,
        occurredAt: new Date(a.occurredAt).toISOString(),
      })),
      alertCounts: counts,
      operationalSummary: {
        totalLiveBirds: op.totalLiveBirds,
        shedsAtHeatRisk: op.shedsAtHeatRisk,
        activeOutages: op.activeOutages,
        activeGeneratorSessions: op.activeGeneratorSessions,
        latestTelemetryAt: op.latestTelemetryAt
          ? new Date(op.latestTelemetryAt).toISOString()
          : null,
      },
    };
  }

  async getScopedTeamMembers(
    user: AuthenticatedUser,
    farmIdParam?: string,
    shedIdParam?: string,
  ): Promise<ScopedTeamMemberRow[]> {
    const scope = await this.resolveScope(user, farmIdParam, shedIdParam);
    const rows = (await this.db.query(
      `SELECT m.id,
              u.id AS "userId",
              m.farm_id AS "farmId",
              f.name AS "farmName",
              u.full_name AS name,
              u.username,
              m.role,
              m.is_active AS "isActive",
              u.status AS "accountStatus"
       FROM farm_memberships m
       JOIN users u ON u.id = m.user_id
       JOIN farms f ON f.id = m.farm_id
       WHERE m.farm_id = ANY($1::uuid[])
       ORDER BY f.name ASC, u.full_name ASC`,
      [scope.effectiveFarmIds],
    )) as ScopedTeamMemberRow[];

    return rows;
  }

  async globalSearch(
    user: AuthenticatedUser,
    rawQuery: string,
    farmIdParam?: string,
    shedIdParam?: string,
  ): Promise<GlobalSearchResponse> {
    const query = rawQuery.trim();
    if (query.length < 1) {
      return { query: '', results: [] };
    }
    const pattern = `%${query}%`;

    // Super Admin: strictly platform directory only (farms + owners). Never private operational data.
    if (user.platformRole === PlatformRole.SUPER_ADMIN) {
      const [farms, owners] = await Promise.all([
        this.db.query(
          `SELECT id, name, code, is_active AS "isActive"
           FROM farms
           WHERE name ILIKE $1 OR code ILIKE $1
           ORDER BY name ASC
           LIMIT 5`,
          [pattern],
        ) as Promise<
          Array<{ id: string; name: string; code: string; isActive: boolean }>
        >,
        this.db.query(
          `SELECT DISTINCT u.id, u.full_name AS name, u.username, u.status
           FROM farm_memberships m
           JOIN users u ON u.id = m.user_id
           WHERE m.role = 'FARM_OWNER'
             AND (u.full_name ILIKE $1 OR u.username ILIKE $1)
           ORDER BY u.full_name ASC
           LIMIT 5`,
          [pattern],
        ) as Promise<
          Array<{ id: string; name: string; username: string; status: string }>
        >,
      ]);

      const results: GlobalSearchResultItem[] = [
        ...farms.map((f) => ({
          id: `farm-${f.id}`,
          category: 'farm' as const,
          title: f.name,
          subtitle: `Farm code ${f.code}`,
          href: `/dashboard/admin/farms`,
          badge: f.isActive ? 'Active' : 'Inactive',
          farmId: f.id,
        })),
        ...owners.map((o) => ({
          id: `owner-${o.id}`,
          category: 'owner' as const,
          title: o.name,
          subtitle: `@${o.username}`,
          href: `/dashboard/admin/owners`,
          badge: o.status === 'ACTIVE' ? 'Active' : o.status,
        })),
      ];

      return { query, results };
    }

    // Operational roles (Owner / Manager)
    const scope = await this.resolveScope(user, farmIdParam, shedIdParam);
    const farmIds = scope.effectiveFarmIds;
    const shedId = scope.effectiveShedId;
    const isOwnerAnywhere = scope.allFarms.some(
      (f) => f.role === FarmRole.FARM_OWNER,
    );
    const ownerFarmIds = scope.allFarms
      .filter(
        (f) => f.role === FarmRole.FARM_OWNER && farmIds.includes(f.id),
      )
      .map((f) => f.id);
    const rolePrefix = isOwnerAnywhere ? '/dashboard/owner' : '/dashboard/manager';

    const [farms, sheds, batches, members, controllers, sensors, alerts] =
      await Promise.all([
        this.db.query(
          `SELECT id, name, code, is_active AS "isActive"
           FROM farms
           WHERE id = ANY($1::uuid[])
             AND (name ILIKE $2 OR code ILIKE $2)
           ORDER BY name ASC
           LIMIT 5`,
          [farmIds, pattern],
        ) as Promise<
          Array<{ id: string; name: string; code: string; isActive: boolean }>
        >,

        this.db.query(
          `SELECT s.id, s.name, s.farm_id AS "farmId", f.name AS "farmName", s.is_active AS "isActive"
           FROM sheds s
           JOIN farms f ON f.id = s.farm_id
           WHERE s.farm_id = ANY($1::uuid[])
             AND ($2::uuid IS NULL OR s.id = $2)
             AND (s.name ILIKE $3 OR f.name ILIKE $3)
           ORDER BY f.name ASC, s.name ASC
           LIMIT 5`,
          [farmIds, shedId, pattern],
        ) as Promise<
          Array<{
            id: string;
            name: string;
            farmId: string;
            farmName: string;
            isActive: boolean;
          }>
        >,

        this.db.query(
          `SELECT b.id, b.code, b.breed, b.status, b.farm_id AS "farmId", b.shed_id AS "shedId", s.name AS "shedName", f.name AS "farmName"
           FROM flock_batches b
           JOIN farms f ON f.id = b.farm_id
           JOIN sheds s ON s.id = b.shed_id
           WHERE b.farm_id = ANY($1::uuid[])
             AND ($2::uuid IS NULL OR b.shed_id = $2)
             AND (b.code ILIKE $3 OR b.breed ILIKE $3 OR s.name ILIKE $3)
           ORDER BY b.placement DESC
           LIMIT 5`,
          [farmIds, shedId, pattern],
        ) as Promise<
          Array<{
            id: string;
            code: string;
            breed: string;
            status: string;
            farmId: string;
            shedId: string;
            shedName: string;
            farmName: string;
          }>
        >,

        this.db.query(
          `SELECT m.id, u.full_name AS name, u.username, m.role, m.farm_id AS "farmId", f.name AS "farmName", m.is_active AS "isActive"
           FROM farm_memberships m
           JOIN users u ON u.id = m.user_id
           JOIN farms f ON f.id = m.farm_id
           WHERE m.farm_id = ANY($1::uuid[])
             AND (u.full_name ILIKE $2 OR u.username ILIKE $2 OR m.role::text ILIKE $2)
           ORDER BY u.full_name ASC
           LIMIT 5`,
          [farmIds, pattern],
        ) as Promise<
          Array<{
            id: string;
            name: string;
            username: string;
            role: string;
            farmId: string;
            farmName: string;
            isActive: boolean;
          }>
        >,

        ownerFarmIds.length > 0
          ? (this.db.query(
              `SELECT c.id, c.name, c.device_identifier AS "deviceIdentifier", c.farm_id AS "farmId", f.name AS "farmName",
                      (c.is_active = true AND c.revoked_at IS NULL AND c.last_seen_at IS NOT NULL AND c.last_seen_at >= now() - interval '15 minutes') AS connected
               FROM controller_devices c
               JOIN farms f ON f.id = c.farm_id
               WHERE c.farm_id = ANY($1::uuid[])
                 AND (c.name ILIKE $2 OR c.device_identifier ILIKE $2)
               ORDER BY c.name ASC
               LIMIT 4`,
              [ownerFarmIds, pattern],
            ) as Promise<
              Array<{
                id: string;
                name: string;
                deviceIdentifier: string;
                farmId: string;
                farmName: string;
                connected: boolean;
              }>
            >)
          : Promise.resolve([]),

        this.db.query(
          `SELECT n.id, n.name, n.identifier, n.type, n.farm_id AS "farmId", n.shed_id AS "shedId", s.name AS "shedName",
                  (n.enabled = true AND n.last_communication_at IS NOT NULL AND n.last_communication_at >= now() - interval '1 second' * n.interval_seconds * COALESCE((n.policy->>'silentIntervals')::int, 3)) AS connected
           FROM sensor_nodes n
           JOIN sheds s ON s.id = n.shed_id
           WHERE n.farm_id = ANY($1::uuid[])
             AND ($2::uuid IS NULL OR n.shed_id = $2)
             AND (n.name ILIKE $3 OR n.identifier ILIKE $3 OR n.type ILIKE $3)
           ORDER BY n.name ASC
           LIMIT 4`,
          [farmIds, shedId, pattern],
        ) as Promise<
          Array<{
            id: string;
            name: string;
            identifier: string;
            type: string;
            farmId: string;
            shedId: string;
            shedName: string;
            connected: boolean;
          }>
        >,

        this.db.query(
          `SELECT a.id, a.title, a.priority, a.status, a.farm_id AS "farmId", a.shed_id AS "shedId",
                  f.name AS "farmName", s.name AS "shedName"
           FROM alerts a
           JOIN farms f ON f.id = a.farm_id
           LEFT JOIN sheds s ON s.id = a.shed_id
           WHERE a.farm_id = ANY($1::uuid[])
             AND ($2::uuid IS NULL OR a.shed_id = $2)
             AND (a.title ILIKE $3 OR a.category ILIKE $3 OR a.description ILIKE $3)
           ORDER BY a.last_occurred_at DESC
           LIMIT 5`,
          [farmIds, shedId, pattern],
        ) as Promise<
          Array<{
            id: string;
            title: string;
            priority: string;
            status: string;
            farmId: string;
            shedId: string | null;
            farmName: string;
            shedName: string | null;
          }>
        >,
      ]);

    const results: GlobalSearchResultItem[] = [
      ...farms.map((f) => ({
        id: `farm-${f.id}`,
        category: 'farm' as const,
        title: f.name,
        subtitle: `Farm · ${f.code}`,
        href: `${rolePrefix}/sheds?farm=${f.id}`,
        badge: f.isActive ? 'Active' : 'Inactive',
        farmId: f.id,
      })),
      ...sheds.map((s) => ({
        id: `shed-${s.id}`,
        category: 'shed' as const,
        title: s.name,
        subtitle: s.farmName,
        href: `/environment/conditions?farm=${s.farmId}&shed=${s.id}`,
        badge: s.isActive ? 'Active' : 'Inactive',
        farmId: s.farmId,
        shedId: s.id,
      })),
      ...batches.map((b) => ({
        id: `batch-${b.id}`,
        category: 'batch' as const,
        title: b.code,
        subtitle: `${b.breed} · ${b.farmName} / ${b.shedName}`,
        href: `/production/details?farm=${b.farmId}&shed=${b.shedId}&batch=${b.id}`,
        badge: b.status,
        farmId: b.farmId,
        shedId: b.shedId,
      })),
      ...members.map((m) => ({
        id: `team-${m.id}`,
        category: 'team' as const,
        title: m.name,
        subtitle: `@${m.username} · ${m.farmName}`,
        href: `${rolePrefix}/team?farm=${m.farmId}`,
        badge: m.isActive ? 'Active' : 'Inactive',
        farmId: m.farmId,
      })),
      ...controllers.map((c) => ({
        id: `controller-${c.id}`,
        category: 'device' as const,
        title: c.name,
        subtitle: `Controller ${c.deviceIdentifier} · ${c.farmName}`,
        href: `/dashboard/owner/devices?farm=${c.farmId}`,
        badge: c.connected ? 'Connected' : 'Offline',
        farmId: c.farmId,
      })),
      ...sensors.map((n) => ({
        id: `sensor-${n.id}`,
        category: 'device' as const,
        title: n.name,
        subtitle: `${n.type} sensor · ${n.shedName}`,
        href: `/environment/nodes?farm=${n.farmId}&shed=${n.shedId}`,
        badge: n.connected ? 'Connected' : 'Offline',
        farmId: n.farmId,
        shedId: n.shedId,
      })),
      ...alerts.map((a) => ({
        id: `alert-${a.id}`,
        category: 'alert' as const,
        title: a.title,
        subtitle: `${a.farmName}${a.shedName ? ` · ${a.shedName}` : ''} · ${a.status}`,
        href: `/alerts/details?farm=${a.farmId}&id=${a.id}`,
        badge: a.priority,
        farmId: a.farmId,
        shedId: a.shedId ?? undefined,
      })),
    ];

    return { query, results };
  }
}
