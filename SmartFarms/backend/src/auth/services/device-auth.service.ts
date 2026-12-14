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
import { CreateControllerDeviceDto } from '../dto/auth.dto';

export interface SanitizedControllerDevice {
  id: string;
  farmId: string;
  deviceIdentifier: string;
  name: string;
  deviceType: ControllerDeviceType;
  isActive: boolean;
  revokedAt: Date | null;
  lastSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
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
    const devices = await this.deviceRepository.find({
      where: { farmId },
      order: { createdAt: 'DESC' },
    });
    return devices.map((device) => this.sanitize(device));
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

    const deviceIdentifier =
      dto.deviceIdentifier ?? `ctrl_${generateOpaqueSecret(12)}`;
    const existing = await this.deviceRepository.findOne({
      where: { deviceIdentifier },
    });
    if (existing) {
      throw new ConflictException('Controller device identifier already exists.');
    }

    const plaintextKey = generateOpaqueSecret(32);
    const secretHash = hashSha256(plaintextKey);

    const created = this.deviceRepository.create({
      farmId: farm.id,
      deviceIdentifier,
      name: dto.name,
      deviceType,
      secretHash,
      isActive: true,
      revokedAt: null,
      createdByUserId: actorUserId,
    });

    const saved = await this.deviceRepository.save(created);
    return {
      ...this.sanitize(saved),
      deviceKey: plaintextKey,
    };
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
      deviceIdentifier: device.deviceIdentifier,
      name: device.name,
      deviceType: device.deviceType,
      isActive: device.isActive,
      revokedAt: device.revokedAt,
      lastSeenAt: device.lastSeenAt,
      createdAt: device.createdAt,
      updatedAt: device.updatedAt,
    };
  }
}
