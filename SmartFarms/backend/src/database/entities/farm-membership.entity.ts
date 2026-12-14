import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { FarmRole } from './auth.enums';
import { FarmEntity } from './farm.entity';
import { UserEntity } from './user.entity';

@Entity({ name: 'farm_memberships' })
@Unique('UQ_farm_memberships_user_farm', ['userId', 'farmId'])
@Index('IDX_farm_memberships_farm_role_active', ['farmId', 'role', 'isActive'])
@Index('IDX_farm_memberships_user_active', ['userId', 'isActive'])
export class FarmMembershipEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'farm_id', type: 'uuid' })
  farmId: string;

  @Column({
    type: 'enum',
    enum: FarmRole,
    enumName: 'farm_role_enum',
  })
  role: FarmRole;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'assigned_by_user_id', type: 'uuid', nullable: true })
  assignedByUserId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => UserEntity, (user) => user.memberships, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity;

  @ManyToOne(() => FarmEntity, (farm) => farm.memberships, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'farm_id' })
  farm: FarmEntity;

  @ManyToOne(() => UserEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'assigned_by_user_id' })
  assignedByUser: UserEntity | null;
}
