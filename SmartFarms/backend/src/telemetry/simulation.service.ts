import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { AuthenticatedDevice } from '../auth/auth.types';
import { ControllerDeviceType } from '../database/entities';
import { defaultPolicy, units } from './reliability';
import { TelemetryService } from './telemetry.service';

export interface SimulatedReadingSnapshot {
  nodeId: string;
  name: string;
  type: string;
  unit: string;
  source: 'simulator';
  value: number | null;
  measuredAt: string | null;
}

export interface SimulationStatusResponse {
  controllerId: string;
  controllerMode: 'physical' | 'simulated';
  running: boolean;
  startedAt: string | null;
  lastReadingAt: string | null;
  intervalSeconds: number;
  latestReadings: SimulatedReadingSnapshot[];
}

interface ActiveRunner {
  timer: ReturnType<typeof setInterval>;
  inFlight: boolean;
  lastValues: Record<string, number>;
}

const SIMULATION_INTERVAL_MS = 10_000;

@Injectable()
export class SimulationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SimulationService.name);
  private readonly runners = new Map<string, ActiveRunner>();

  constructor(
    private readonly db: DataSource,
    private readonly telemetryService: TelemetryService,
  ) {}

  async onModuleInit() {
    // Handle service restarts safely: clear any stale simulation_running flags from prior process
    try {
      await this.db.query(
        `UPDATE controller_devices
         SET simulation_running = false
         WHERE simulation_running = true`,
      );
    } catch {
      // Ignore during early migration bootstrap
    }
  }

  onModuleDestroy() {
    for (const [id, runner] of this.runners.entries()) {
      clearInterval(runner.timer);
      this.runners.delete(id);
    }
  }

  private async loadController(farmId: string, deviceId: string) {
    const rows = (await this.db.query(
      `SELECT c.id,
              c.farm_id AS "farmId",
              c.shed_id AS "shedId",
              s.name AS "shedName",
              c.device_identifier AS "deviceIdentifier",
              c.name,
              c.device_type AS "deviceType",
              c.controller_mode AS "controllerMode",
              c.is_active AS "isActive",
              c.revoked_at AS "revokedAt",
              c.simulation_running AS "simulationRunning",
              c.simulation_started_at AS "simulationStartedAt",
              c.simulation_last_reading_at AS "simulationLastReadingAt"
       FROM controller_devices c
       LEFT JOIN sheds s ON s.id = c.shed_id
       WHERE c.id = $1 AND c.farm_id = $2`,
      [deviceId, farmId],
    )) as Array<{
      id: string;
      farmId: string;
      shedId: string | null;
      shedName: string | null;
      deviceIdentifier: string;
      name: string;
      deviceType: ControllerDeviceType;
      controllerMode: 'physical' | 'simulated';
      isActive: boolean;
      revokedAt: Date | null;
      simulationRunning: boolean;
      simulationStartedAt: Date | null;
      simulationLastReadingAt: Date | null;
    }>;

    const controller = rows[0];
    if (!controller) {
      throw new NotFoundException('Controller device not found.');
    }
    return controller;
  }

  private async ensureVirtualSensors(controller: {
    id: string;
    farmId: string;
    shedId: string | null;
    shedName: string | null;
  }) {
    if (!controller.shedId || !controller.shedName) {
      throw new BadRequestException(
        'Simulated controller must be assigned to an active shed.',
      );
    }

    const specs: Array<{
      type: 'temperature' | 'humidity' | 'ammonia' | 'co2';
      label: string;
      suffix: string;
    }> = [
      { type: 'temperature', label: 'Temperature', suffix: 'temp' },
      { type: 'humidity', label: 'Humidity', suffix: 'hum' },
      { type: 'ammonia', label: 'Ammonia (NH3)', suffix: 'nh3' },
      { type: 'co2', label: 'CO2', suffix: 'co2' },
    ];
    const installedAt = new Date();
    const shortId = controller.id.replace(/-/g, '').slice(0, 10);

    for (const spec of specs) {
      const inserted = (await this.db.query(
        `INSERT INTO sensor_nodes(
           identifier, name, farm_id, shed_id, controller_id,
           type, source, installed_at, interval_seconds, enabled, policy
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'simulator', $7, 10, true, $8)
         ON CONFLICT DO NOTHING
         RETURNING id`,
        [
          `sim_${shortId}_${spec.suffix}`,
          `${controller.shedName} ${spec.label}`,
          controller.farmId,
          controller.shedId,
          controller.id,
          spec.type,
          installedAt,
          JSON.stringify(defaultPolicy(spec.type)),
        ],
      )) as Array<{ id: string }>;

      if (inserted[0]) {
        await this.db.query(
          `INSERT INTO sensor_schedules(node_id, starts_at, interval_seconds, enabled)
           VALUES ($1, $2, 10, true)`,
          [inserted[0].id, installedAt],
        );
      }
    }
  }

  private nextSimulatedValue(
    type: string,
    previous: number | undefined,
  ): number {
    const jitter = (delta: number) => (Math.random() * 2 - 1) * delta;
    switch (type) {
      case 'temperature': {
        const base = previous ?? 29.2;
        return Number(Math.max(25.0, Math.min(35.5, base + jitter(0.35))).toFixed(2));
      }
      case 'humidity': {
        const base = previous ?? 62.0;
        return Number(Math.max(48.0, Math.min(82.0, base + jitter(1.2))).toFixed(1));
      }
      case 'ammonia': {
        const base = previous ?? 11.5;
        return Number(Math.max(4.0, Math.min(28.0, base + jitter(0.8))).toFixed(1));
      }
      case 'co2': {
        const base = previous ?? 1350;
        return Math.round(Math.max(700, Math.min(2800, base + jitter(55))));
      }
      default:
        return Number((previous ?? 0).toFixed(2));
    }
  }

  private async emitSimulatedBatch(
    farmId: string,
    deviceId: string,
    lastValues: Record<string, number>,
  ): Promise<void> {
    const controller = await this.loadController(farmId, deviceId);
    if (
      !controller.isActive ||
      controller.revokedAt !== null ||
      controller.controllerMode !== 'simulated'
    ) {
      await this.stopSimulation(farmId, deviceId);
      return;
    }

    const nodes = (await this.db.query(
      `SELECT n.id,
              n.type,
              COALESCE((SELECT MAX(r.sequence)::bigint FROM sensor_readings r WHERE r.node_id = n.id), -1) AS "maxSeq"
       FROM sensor_nodes n
       WHERE n.controller_id = $1 AND n.farm_id = $2 AND n.source = 'simulator' AND n.enabled = true`,
      [deviceId, farmId],
    )) as Array<{ id: string; type: string; maxSeq: string | number }>;

    if (nodes.length === 0) return;

    const nowIso = new Date().toISOString();
    const readings = nodes.map((n) => {
      const value = this.nextSimulatedValue(n.type, lastValues[n.id]);
      lastValues[n.id] = value;
      return {
        id: randomUUID(),
        nodeId: n.id,
        sequence: Number(n.maxSeq) + 1,
        measuredAt: nowIso,
        value,
      };
    });

    const authDevice: AuthenticatedDevice = {
      id: controller.id,
      farmId: controller.farmId,
      deviceIdentifier: controller.deviceIdentifier,
      name: controller.name,
      deviceType: controller.deviceType,
    };

    await this.telemetryService.ingest(authDevice, {
      source: 'simulator',
      sentAt: nowIso,
      readings,
    });

    await this.db.query(
      `UPDATE controller_devices
       SET simulation_last_reading_at = $2
       WHERE id = $1`,
      [deviceId, nowIso],
    );
  }

  async startSimulation(
    farmId: string,
    deviceId: string,
  ): Promise<SimulationStatusResponse> {
    const controller = await this.loadController(farmId, deviceId);

    if (controller.controllerMode !== 'simulated') {
      throw new BadRequestException(
        'Simulation is only permitted on Simulated controllers. Physical controllers never generate artificial readings.',
      );
    }
    if (!controller.isActive || controller.revokedAt !== null) {
      throw new BadRequestException(
        'Cannot start simulation on an inactive or revoked controller.',
      );
    }

    await this.ensureVirtualSensors(controller);

    // Prevent concurrent simulation processes for the same controller
    if (this.runners.has(deviceId)) {
      return this.getStatus(farmId, deviceId);
    }

    const now = new Date();
    await this.db.query(
      `UPDATE controller_devices
       SET simulation_running = true,
           simulation_started_at = $2
       WHERE id = $1`,
      [deviceId, now],
    );

    const lastValues: Record<string, number> = {};
    const runner: ActiveRunner = {
      inFlight: false,
      lastValues,
      timer: setInterval(() => {
        if (runner.inFlight) return;
        runner.inFlight = true;
        void this.emitSimulatedBatch(farmId, deviceId, runner.lastValues)
          .catch((err) => {
            this.logger.warn(
              `Simulation tick failed for controller ${deviceId}: ${String(err)}`,
            );
          })
          .finally(() => {
            runner.inFlight = false;
          });
      }, SIMULATION_INTERVAL_MS),
    };
    runner.timer.unref();
    this.runners.set(deviceId, runner);

    // Emit the first reading batch immediately so the shed dashboard updates right away
    runner.inFlight = true;
    try {
      await this.emitSimulatedBatch(farmId, deviceId, runner.lastValues);
    } finally {
      runner.inFlight = false;
    }

    return this.getStatus(farmId, deviceId);
  }

  async stopSimulation(
    farmId: string,
    deviceId: string,
  ): Promise<SimulationStatusResponse> {
    await this.loadController(farmId, deviceId);

    const existing = this.runners.get(deviceId);
    if (existing) {
      clearInterval(existing.timer);
      this.runners.delete(deviceId);
    }

    await this.db.query(
      `UPDATE controller_devices
       SET simulation_running = false
       WHERE id = $1 AND farm_id = $2`,
      [deviceId, farmId],
    );

    return this.getStatus(farmId, deviceId);
  }

  async getStatus(
    farmId: string,
    deviceId: string,
  ): Promise<SimulationStatusResponse> {
    const controller = await this.loadController(farmId, deviceId);
    const isActuallyRunning =
      this.runners.has(deviceId) && controller.simulationRunning;

    const latestRows = (await this.db.query(
      `SELECT n.id AS "nodeId",
              n.name,
              n.type,
              lr.value,
              lr.measured_at AS "measuredAt"
       FROM sensor_nodes n
       LEFT JOIN LATERAL (
         SELECT value, measured_at
         FROM sensor_readings
         WHERE node_id = n.id
         ORDER BY measured_at DESC
         LIMIT 1
       ) lr ON true
       WHERE n.controller_id = $1 AND n.farm_id = $2 AND n.source = 'simulator'
       ORDER BY n.type ASC`,
      [deviceId, farmId],
    )) as Array<{
      nodeId: string;
      name: string;
      type: string;
      value: number | null;
      measuredAt: Date | string | null;
    }>;

    return {
      controllerId: controller.id,
      controllerMode: controller.controllerMode,
      running: isActuallyRunning,
      startedAt: controller.simulationStartedAt
        ? new Date(controller.simulationStartedAt).toISOString()
        : null,
      lastReadingAt: controller.simulationLastReadingAt
        ? new Date(controller.simulationLastReadingAt).toISOString()
        : null,
      intervalSeconds: 10,
      latestReadings: latestRows.map((r) => ({
        nodeId: r.nodeId,
        name: r.name,
        type: r.type,
        unit: units[r.type] ?? '',
        source: 'simulator' as const,
        value: r.value,
        measuredAt: r.measuredAt ? new Date(r.measuredAt).toISOString() : null,
      })),
    };
  }
}
