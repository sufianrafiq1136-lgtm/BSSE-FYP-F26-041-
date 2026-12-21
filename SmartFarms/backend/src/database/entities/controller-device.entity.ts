import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ControllerDeviceType } from './auth.enums';
import { FarmEntity } from './farm.entity';
import { UserEntity } from './user.entity';

@Entity({ name: 'controller_devices' })
@Index('IDX_controller_devices_farm_active', ['farmId', 'isActive'])
export class ControllerDeviceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'farm_id', type: 'uuid' })
  farmId: string;

  @Column({ name: 'shed_id', type: 'uuid', nullable: true })
  shedId: string | null;

  @Column({
    name: 'device_identifier',
    type: 'varchar',
    length: 128,
    unique: true,
  })
  deviceIdentifier: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({
    name: 'device_type',
    type: 'enum',
    enum: ControllerDeviceType,
    enumName: 'controller_device_type_enum',
    default: ControllerDeviceType.ON_SITE_CONTROLLER,
  })
  deviceType: ControllerDeviceType;

  @Column({ name: 'secret_hash', type: 'varchar', length: 128, select: false })
  secretHash: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  @Column({
    name: 'controller_mode',
    type: 'varchar',
    length: 16,
    default: 'physical',
  })
  controllerMode: 'physical' | 'simulated';

  @Column({ name: 'simulation_running', type: 'boolean', default: false })
  simulationRunning: boolean;

  @Column({
    name: 'simulation_started_at',
    type: 'timestamptz',
    nullable: true,
  })
  simulationStartedAt: Date | null;

  @Column({
    name: 'simulation_last_reading_at',
    type: 'timestamptz',
    nullable: true,
  })
  simulationLastReadingAt: Date | null;

  @Column({ name: 'created_by_user_id', type: 'uuid', nullable: true })
  createdByUserId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => FarmEntity, (farm) => farm.devices, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'farm_id' })
  farm: FarmEntity;

  @ManyToOne(() => UserEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by_user_id' })
  createdByUser: UserEntity | null;
}
