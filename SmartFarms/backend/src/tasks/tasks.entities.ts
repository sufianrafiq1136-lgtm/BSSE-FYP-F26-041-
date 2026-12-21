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
import { FarmEntity } from '../database/entities/farm.entity';
import { ShedEntity } from '../database/entities/shed.entity';
import { UserEntity } from '../database/entities/user.entity';

export type TaskFrequency = 'daily' | 'weekly' | 'one_time';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskActivityAction =
  | 'created'
  | 'updated'
  | 'deactivated'
  | 'reactivated'
  | 'checked'
  | 'unchecked';

@Entity({ name: 'worker_tasks' })
@Index('idx_worker_tasks_farm_worker_active', ['farmId', 'workerId', 'isActive'])
@Index('idx_worker_tasks_worker_active', ['workerId', 'isActive'])
export class WorkerTaskEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'farm_id', type: 'uuid' })
  farmId!: string;

  @Column({ name: 'shed_id', type: 'uuid', nullable: true })
  shedId!: string | null;

  @Column({ name: 'worker_id', type: 'uuid' })
  workerId!: string;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById!: string | null;

  @Column({ type: 'varchar', length: 160 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'varchar', length: 16 })
  frequency!: TaskFrequency;

  @Column({ type: 'varchar', length: 16, default: 'medium' })
  priority!: TaskPriority;

  @Column({ name: 'start_date', type: 'date' })
  startDate!: string;

  @Column({ name: 'scheduled_time', type: 'varchar', length: 8 })
  scheduledTime!: string;

  @Column({ name: 'due_date', type: 'date', nullable: true })
  dueDate!: string | null;

  @Column({ type: 'varchar', length: 64, default: 'Asia/Karachi' })
  timezone!: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @ManyToOne(() => FarmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'farm_id' })
  farm?: FarmEntity;

  @ManyToOne(() => ShedEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'shed_id' })
  shed?: ShedEntity | null;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker?: UserEntity;
}

@Entity({ name: 'worker_task_occurrences' })
@Index('idx_worker_task_occurrences_farm_worker_date', [
  'farmId',
  'workerId',
  'scheduledDate',
])
@Index('idx_worker_task_occurrences_task_date', ['taskId', 'scheduledDate'])
export class WorkerTaskOccurrenceEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'task_id', type: 'uuid' })
  taskId!: string;

  @Column({ name: 'farm_id', type: 'uuid' })
  farmId!: string;

  @Column({ name: 'worker_id', type: 'uuid' })
  workerId!: string;

  @Column({ name: 'cycle_key', type: 'varchar', length: 32 })
  cycleKey!: string;

  @Column({ name: 'cycle_label', type: 'varchar', length: 64 })
  cycleLabel!: string;

  @Column({ name: 'scheduled_date', type: 'date' })
  scheduledDate!: string;

  @Column({ name: 'scheduled_at', type: 'timestamptz' })
  scheduledAt!: Date;

  @Column({ name: 'due_at', type: 'timestamptz' })
  dueAt!: Date;

  @Column({ name: 'is_completed', type: 'boolean', default: false })
  isCompleted!: boolean;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt!: Date | null;

  @Column({ name: 'completed_by_id', type: 'uuid', nullable: true })
  completedById!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @ManyToOne(() => WorkerTaskEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task?: WorkerTaskEntity;
}

@Entity({ name: 'worker_task_activity_logs' })
@Index('idx_worker_task_activity_logs_farm_worker_time', [
  'farmId',
  'workerId',
  'actionAt',
])
@Index('idx_worker_task_activity_logs_task_time', ['taskId', 'actionAt'])
export class WorkerTaskActivityLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'task_id', type: 'uuid' })
  taskId!: string;

  @Column({ name: 'occurrence_id', type: 'uuid', nullable: true })
  occurrenceId!: string | null;

  @Column({ name: 'farm_id', type: 'uuid' })
  farmId!: string;

  @Column({ name: 'worker_id', type: 'uuid' })
  workerId!: string;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId!: string | null;

  @Column({ name: 'actor_name', type: 'varchar', length: 120 })
  actorName!: string;

  @Column({ name: 'actor_role', type: 'varchar', length: 32 })
  actorRole!: string;

  @Column({ type: 'varchar', length: 32 })
  action!: TaskActivityAction;

  @Column({ name: 'cycle_key', type: 'varchar', length: 32, nullable: true })
  cycleKey!: string | null;

  @Column({ name: 'cycle_label', type: 'varchar', length: 64, nullable: true })
  cycleLabel!: string | null;

  @Column({ name: 'scheduled_at', type: 'timestamptz', nullable: true })
  scheduledAt!: Date | null;

  @Column({ name: 'action_at', type: 'timestamptz', default: () => 'now()' })
  actionAt!: Date;

  @Column({ type: 'jsonb', nullable: true })
  details!: Record<string, unknown> | null;
}
