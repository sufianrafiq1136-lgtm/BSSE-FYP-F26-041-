import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import {
  AuthSessionEntity,
  ControllerDeviceEntity,
  ControllerDeviceType,
  FarmEntity,
} from '../../database/entities';
import type { AuthenticatedDevice } from '../auth.types';
import {
  generateOpaqueSecret,
  hashSha256,
  timingSafeEqualStrings,
} from '../crypto/token-hash.util';
import { defaultPolicy, units } from '../../telemetry/reliability';
import {
  CreateControllerDeviceDto,
  CreateEquipmentDeviceDto,
  EquipmentDeviceType,
} from '../dto/auth.dto';

export interface SanitizedControllerDevice {
  id: string;
  farmId: string;
  farmName?: string;
  shedId: string | null;
  shedName?: string | null;
  deviceIdentifier: string;
  name: string;
  deviceType: ControllerDeviceType;
  controllerMode: 'physical' | 'simulated';
  simulationRunning: boolean;
  simulationStartedAt: Date | null;
  simulationLastReadingAt: Date | null;
  isActive: boolean;
  isConnected?: boolean;
  connectedDeviceCount?: number;
  equipmentDeviceCount?: number;
  sensorNodeCount?: number;
  revokedAt: Date | null;
  lastSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ControllerEquipmentRecord {
  id: string;
  farmId: string;
  controllerId: string;
  shedId: string | null;
  name: string;
  deviceType: EquipmentDeviceType;
  isOn: boolean;
  activityStatus: string;
  controlMode: 'manual' | 'automatic';
  communicationStatus: 'online' | 'offline' | 'fault';
  lastCommunicationAt: string | null;
}

export interface ControllerDetailsResponse {
  controller: SanitizedControllerDevice;
  equipmentDevices: ControllerEquipmentRecord[];
  sensorNodes: Array<{
    id: string;
    name: string;
    identifier: string;
    type: string;
    source: string;
    unit: string;
    shedId: string;
    shedName: string;
    enabled: boolean;
    connected: boolean;
    latestValue: number | null;
    measuredAt: string | null;
    lastCommunicationAt: string | null;
  }>;
}

export interface ProvisionedControllerDevice extends SanitizedControllerDevice {
  deviceKey: string;
}

@Injectable()
export class DeviceAuthService {
  constructor(
    @InjectRepository(ControllerDeviceEntity)
    private readonly deviceRepository: Repository<ControllerDeviceEntity>,
    @InjectRepository(FarmEntity)
    private readonly farmRepository: Repository<FarmEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async verifyDeviceCredentials(
    deviceIdentifier: string | undefined,
    deviceKey: string | undefined,
  ): Promise<AuthenticatedDevice> {
    if (!deviceIdentifier || !deviceKey) {
      throw new UnauthorizedException('Controller device credentials required.');
    }

    const device = await this.deviceRepository
      .createQueryBuilder('device')
      .addSelect('device.secretHash')
      .innerJoinAndSelect('device.farm', 'farm')
      .where('device.deviceIdentifier = :deviceIdentifier', {
        deviceIdentifier: deviceIdentifier.trim(),
      })
      .getOne();

    const candidateHash = hashSha256(deviceKey);
    const dummyHash = hashSha256('smartfarms-invalid-device-key-placeholder');
    const storedHash = device?.secretHash ?? dummyHash;
    const keyMatches = timingSafeEqualStrings(candidateHash, storedHash);

    if (
      !device ||
      !keyMatches ||
      !device.isActive ||
      device.revokedAt !== null ||
      !device.farm?.isActive
    ) {
      throw new UnauthorizedException(
        'Invalid or revoked controller device credentials.',
      );
    }

    return {
      id: device.id,
      farmId: device.farmId,
      deviceIdentifier: device.deviceIdentifier,
      name: device.name,
      deviceType: device.deviceType,
    };
  }

  async touchLastSeen(deviceId: string): Promise<void> {
    await this.deviceRepository.update(
      { id: deviceId },
      { lastSeenAt: new Date() },
    );
  }

  async listFarmDevices(farmId: string): Promise<SanitizedControllerDevice[]> {
    const rows = (await this.dataSource.query(
      `SELECT c.id,
              c.farm_id AS "farmId",
              f.name AS "farmName",
              c.shed_id AS "shedId",
              s.name AS "shedName",
              c.device_identifier AS "deviceIdentifier",
              c.name,
              c.device_type AS "deviceType",
              c.controller_mode AS "controllerMode",
              c.simulation_running AS "simulationRunning",
              c.simulation_started_at AS "simulationStartedAt",
              c.simulation_last_reading_at AS "simulationLastReadingAt",
              c.is_active AS "isActive",
              c.revoked_at AS "revokedAt",
              c.last_seen_at AS "lastSeenAt",
              c.created_at AS "createdAt",
              c.updated_at AS "updatedAt",
              (c.is_active = true AND c.revoked_at IS NULL AND c.last_seen_at IS NOT NULL AND c.last_seen_at >= now() - interval '15 minutes') AS "isConnected",
              COALESCE((SELECT COUNT(*)::int FROM controller_equipment_devices e WHERE e.controller_id = c.id), 0)::int AS "equipmentDeviceCount",
              COALESCE((SELECT COUNT(*)::int FROM sensor_nodes n WHERE n.controller_id = c.id), 0)::int AS "sensorNodeCount",
              (
                COALESCE((SELECT COUNT(*)::int FROM controller_equipment_devices e WHERE e.controller_id = c.id), 0)
                + COALESCE((SELECT COUNT(*)::int FROM sensor_nodes n WHERE n.controller_id = c.id), 0)
              )::int AS "connectedDeviceCount"
       FROM controller_devices c
       JOIN farms f ON f.id = c.farm_id
       LEFT JOIN sheds s ON s.id = c.shed_id
       WHERE c.farm_id = $1
       ORDER BY c.created_at DESC`,
      [farmId],
    )) as SanitizedControllerDevice[];
    return rows;
  }

  async getDeviceDetails(
    farmId: string,
    deviceId: string,
  ): Promise<ControllerDetailsResponse> {
    const controllers = await this.listFarmDevices(farmId);
    const controller = controllers.find((c) => c.id === deviceId);
    if (!controller) {
      throw new NotFoundException('Controller device not found.');
    }

    const [equipmentDevices, sensorNodes] = await Promise.all([
      this.dataSource.query(
        `SELECT id,
                farm_id AS "farmId",
                controller_id AS "controllerId",
                shed_id AS "shedId",
                name,
                device_type AS "deviceType",
                is_on AS "isOn",
                activity_status AS "activityStatus",
                control_mode AS "controlMode",
                communication_status AS "communicationStatus",
                last_communication_at AS "lastCommunicationAt"
         FROM controller_equipment_devices
         WHERE farm_id = $1 AND controller_id = $2
         ORDER BY device_type ASC, name ASC`,
        [farmId, deviceId],
      ) as Promise<ControllerEquipmentRecord[]>,
      this.dataSource.query(
        `SELECT n.id,
                n.name,
                n.identifier,
                n.type,
                n.source,
                n.shed_id AS "shedId",
                s.name AS "shedName",
                n.enabled,
                (n.enabled = true AND n.last_communication_at IS NOT NULL AND n.last_communication_at >= now() - interval '1 second' * n.interval_seconds * COALESCE((n.policy->>'silentIntervals')::int, 3)) AS connected,
                lr.value AS "latestValue",
                lr.measured_at AS "measuredAt",
                n.last_communication_at AS "lastCommunicationAt"
         FROM sensor_nodes n
         JOIN sheds s ON s.id = n.shed_id
         LEFT JOIN LATERAL (
           SELECT value, measured_at
           FROM sensor_readings
           WHERE node_id = n.id
           ORDER BY measured_at DESC
           LIMIT 1
         ) lr ON true
         WHERE n.farm_id = $1 AND n.controller_id = $2
         ORDER BY n.type ASC, n.name ASC`,
        [farmId, deviceId],
      ).then((rows: Array<Omit<ControllerDetailsResponse['sensorNodes'][number], 'unit'>>) =>
        rows.map((r) => ({ ...r, unit: units[r.type] ?? '' })),
      ),
    ]);

    return {
      controller,
      equipmentDevices,
      sensorNodes,
    };
  }

  async addEquipmentDevice(
    farmId: string,
    deviceId: string,
    dto: CreateEquipmentDeviceDto,
  ): Promise<ControllerEquipmentRecord> {
    const controller = await this.deviceRepository.findOne({
      where: { id: deviceId, farmId },
    });
    if (!controller) {
      throw new NotFoundException('Controller device not found.');
    }
    if (!controller.isActive || controller.revokedAt !== null) {
      throw new BadRequestException(
        'Cannot attach equipment to a revoked or inactive controller.',
      );
    }

    const rows = (await this.dataSource.query(
      `INSERT INTO controller_equipment_devices (
         farm_id, controller_id, shed_id, name, device_type, control_mode, activity_status, communication_status
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'Standby', 'offline')
       RETURNING id,
                 farm_id AS "farmId",
                 controller_id AS "controllerId",
                 shed_id AS "shedId",
                 name,
                 device_type AS "deviceType",
                 is_on AS "isOn",
                 activity_status AS "activityStatus",
                 control_mode AS "controlMode",
                 communication_status AS "communicationStatus",
                 last_communication_at AS "lastCommunicationAt"`,
      [
        farmId,
        controller.id,
        controller.shedId,
        dto.name.trim(),
        dto.deviceType,
        dto.controlMode ?? 'manual',
      ],
    )) as ControllerEquipmentRecord[];
    return rows[0];
  }

  async createDevice(
    farmId: string,
    actorUserId: string,
    dto: CreateControllerDeviceDto,
  ): Promise<ProvisionedControllerDevice> {
    const farm = await this.farmRepository.findOne({
      where: { id: farmId, isActive: true },
    });
    if (!farm) {
      throw new NotFoundException('Farm resource not found.');
    }

    const deviceType =
      dto.deviceType ?? ControllerDeviceType.ON_SITE_CONTROLLER;
    if (
      deviceType === ControllerDeviceType.BENCH_TESTBED_CONTROLLER &&
      !farm.isExperimentalTestbed
    ) {
      throw new ForbiddenException(
        'Bench testbed controllers can only be registered on an experimental bench testbed farm.',
      );
    }

    let resolvedShedId: string | null = null;
    let resolvedShedName: string | null = null;

    if (dto.shedId) {
      const shedRows = (await this.dataSource.query(
        `SELECT id, name, is_active AS "isActive"
         FROM sheds
         WHERE id = $1 AND farm_id = $2`,
        [dto.shedId, farm.id],
      )) as Array<{ id: string; name: string; isActive: boolean }>;
      const shed = shedRows[0];
      if (!shed) {
        throw new NotFoundException('Selected shed was not found in this farm.');
      }
      if (!shed.isActive) {
        throw new BadRequestException(
          'Cannot assign a controller to an inactive shed.',
        );
      }
      const existingForShed = (await this.dataSource.query(
        `SELECT id FROM controller_devices
         WHERE shed_id = $1 AND is_active = true AND revoked_at IS NULL
         LIMIT 1`,
        [shed.id],
      )) as Array<{ id: string }>;
      if (existingForShed.length > 0) {
        throw new ConflictException(
          `${shed.name} already has an active controller assigned.`,
        );
      }
      resolvedShedId = shed.id;
      resolvedShedName = shed.name;
    }

    const resolvedName =
      dto.name?.trim() ||
      (resolvedShedName ? `${resolvedShedName} Controller` : '');
    if (resolvedName.length < 2) {
      throw new BadRequestException(
        'Select a shed or provide a controller name.',
      );
    }

    const deviceIdentifier =
      dto.deviceIdentifier ?? `ctrl_${generateOpaqueSecret(12)}`;
    const existing = await this.deviceRepository.findOne({
      where: { deviceIdentifier },
    });
    if (existing) {
      throw new ConflictException('Controller device identifier already exists.');
    }

    const controllerMode = dto.controllerMode ?? 'physical';
    if (controllerMode === 'simulated' && !dto.shedId) {
      throw new BadRequestException(
        'Select an active shed to register a simulated controller.',
      );
    }

    const plaintextKey = generateOpaqueSecret(32);
    const secretHash = hashSha256(plaintextKey);

    const created = this.deviceRepository.create({
      farmId: farm.id,
      shedId: resolvedShedId,
      deviceIdentifier,
      name: resolvedName,
      deviceType,
      controllerMode,
      simulationRunning: false,
      simulationStartedAt: null,
      simulationLastReadingAt: null,
      secretHash,
      isActive: true,
      revokedAt: null,
      createdByUserId: actorUserId,
    });

    try {
      const saved = await this.deviceRepository.save(created);
      let sensorNodeCount = 0;

      if (controllerMode === 'simulated' && resolvedShedId && resolvedShedName) {
        const virtualSpecs: Array<{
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
        const shortId = saved.id.replace(/-/g, '').slice(0, 10);
        for (const spec of virtualSpecs) {
          const inserted = (await this.dataSource.query(
            `INSERT INTO sensor_nodes(
               identifier, name, farm_id, shed_id, controller_id,
               type, source, installed_at, interval_seconds, enabled, policy
             )
             VALUES ($1, $2, $3, $4, $5, $6, 'simulator', $7, 10, true, $8)
             ON CONFLICT DO NOTHING
             RETURNING id`,
            [
              `sim_${shortId}_${spec.suffix}`,
              `${resolvedShedName} ${spec.label}`,
              farm.id,
              resolvedShedId,
              saved.id,
              spec.type,
              installedAt,
              JSON.stringify(defaultPolicy(spec.type)),
            ],
          )) as Array<{ id: string }>;
          if (inserted[0]) {
            await this.dataSource.query(
              `INSERT INTO sensor_schedules(node_id, starts_at, interval_seconds, enabled)
               VALUES ($1, $2, 10, true)`,
              [inserted[0].id, installedAt],
            );
          }
        }
        const countRows = (await this.dataSource.query(
          `SELECT COUNT(*)::int AS cnt FROM sensor_nodes WHERE controller_id = $1`,
          [saved.id],
        )) as Array<{ cnt: number }>;
        sensorNodeCount = countRows[0]?.cnt ?? 4;
      }

      return {
        ...this.sanitize(saved),
        farmName: farm.name,
        shedName: resolvedShedName,
        isConnected: false,
        equipmentDeviceCount: 0,
        sensorNodeCount,
        connectedDeviceCount: sensorNodeCount,
        deviceKey: plaintextKey,
      };
    } catch (error: unknown) {
      const pgCode =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (pgCode === '23505') {
        throw new ConflictException(
          resolvedShedName
            ? `${resolvedShedName} already has an active controller assigned.`
            : 'Controller device identifier already exists.',
        );
      }
      throw error;
    }
  }

  async rotateDeviceKey(
    farmId: string,
    deviceId: string,
  ): Promise<ProvisionedControllerDevice> {
    const device = await this.deviceRepository.findOne({
      where: { id: deviceId, farmId },
    });
    if (!device) {
      throw new NotFoundException('Controller device not found.');
    }
    if (!device.isActive || device.revokedAt !== null) {
      throw new BadRequestException(
        'Cannot rotate credentials for a revoked controller device.',
      );
    }

    const plaintextKey = generateOpaqueSecret(32);
    const secretHash = hashSha256(plaintextKey);
    const now = new Date();

    const updated = await this.dataSource.transaction(async (manager) => {
      await manager.update(
        ControllerDeviceEntity,
        { id: device.id, farmId },
        { secretHash },
      );
      await manager.update(
        AuthSessionEntity,
        { deviceId: device.id, revokedAt: IsNull() },
        { revokedAt: now },
      );
      return manager.findOneByOrFail(ControllerDeviceEntity, {
        id: device.id,
        farmId,
      });
    });

    return {
      ...this.sanitize(updated),
      deviceKey: plaintextKey,
    };
  }

  async revokeDevice(
    farmId: string,
    deviceId: string,
  ): Promise<SanitizedControllerDevice> {
    const device = await this.deviceRepository.findOne({
      where: { id: deviceId, farmId },
    });
    if (!device) {
      throw new NotFoundException('Controller device not found.');
    }

    const now = new Date();
    const updated = await this.dataSource.transaction(async (manager) => {
      await manager.update(
        ControllerDeviceEntity,
        { id: device.id, farmId },
        { isActive: false, revokedAt: now },
      );
      await manager.update(
        AuthSessionEntity,
        { deviceId: device.id, revokedAt: IsNull() },
        { revokedAt: now },
      );
      return manager.findOneByOrFail(ControllerDeviceEntity, {
        id: device.id,
        farmId,
      });
    });

    return this.sanitize(updated);
  }

  private sanitize(device: ControllerDeviceEntity): SanitizedControllerDevice {
    return {
      id: device.id,
      farmId: device.farmId,
      shedId: device.shedId ?? null,
      deviceIdentifier: device.deviceIdentifier,
      name: device.name,
      deviceType: device.deviceType,
      controllerMode: device.controllerMode ?? 'physical',
      simulationRunning: Boolean(device.simulationRunning),
      simulationStartedAt: device.simulationStartedAt ?? null,
      simulationLastReadingAt: device.simulationLastReadingAt ?? null,
      isActive: device.isActive,
      revokedAt: device.revokedAt,
      lastSeenAt: device.lastSeenAt,
      createdAt: device.createdAt,
      updatedAt: device.updatedAt,
    };
  }
}
