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
import { AuthChannel } from './auth.enums';
import { ControllerDeviceEntity } from './controller-device.entity';
import { FarmEntity } from './farm.entity';
import { UserEntity } from './user.entity';

@Entity({ name: 'auth_sessions' })
@Index('IDX_auth_sessions_user_revoked', ['userId', 'revokedAt'])
@Index('IDX_auth_sessions_family', ['familyId'])
@Index('IDX_auth_sessions_expires', ['expiresAt'])
@Index('IDX_auth_sessions_device_revoked', ['deviceId', 'revokedAt'])
export class AuthSessionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'device_id', type: 'uuid', nullable: true })
  deviceId: string | null;

  @Column({ name: 'farm_id', type: 'uuid', nullable: true })
  farmId: string | null;

  @Column({ name: 'family_id', type: 'uuid' })
  familyId: string;

  @Column({
    name: 'refresh_token_hash',
    type: 'varchar',
    length: 128,
    unique: true,
    select: false,
  })
  refreshTokenHash: string;

  @Column({
    type: 'enum',
    enum: AuthChannel,
    enumName: 'auth_channel_enum',
  })
  channel: AuthChannel;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @Column({ name: 'replaced_by_session_id', type: 'uuid', nullable: true })
  replacedBySessionId: string | null;

  @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
  lastUsedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => UserEntity, (user) => user.sessions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity;

  @ManyToOne(() => ControllerDeviceEntity, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'device_id' })
  device: ControllerDeviceEntity | null;

  @ManyToOne(() => FarmEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'farm_id' })
  farm: FarmEntity | null;
}
