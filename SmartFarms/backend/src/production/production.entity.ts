import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  PrimaryColumn,
} from 'typeorm';
@Entity('flock_batches')
export class Batch {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'farm_id', type: 'uuid' }) farmId: string;
  @Column({ name: 'shed_id', type: 'uuid' }) shedId: string;
  @Column() code: string;
  @Column() breed: string;
  @Column({ type: 'date' }) placement: string;
  @Column({ type: 'date' }) expected: string;
  @Column() chicks: number;
  @Column({ name: 'initial_weight', type: 'float8' }) initialWeight: number;
  @Column() status: string;
  @Column({ type: 'date', nullable: true }) ended: string | null;
  @Column({ type: 'float8', name: 'water_min', nullable: true }) waterMin:
    number | null;
  @Column({ type: 'float8', name: 'water_max', nullable: true }) waterMax:
    number | null;
}
@Entity('flock_records')
export class Daily {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'batch_id', type: 'uuid' }) batchId: string;
  @Column({ type: 'date' }) day: string;
  @Column() mortality: number;
  @Column() culls: number;
  @Column({ type: 'float8' }) feed: number;
  @Column({ type: 'float8' }) water: number;
  @Column() sample: number;
  @Column({ type: 'float8', nullable: true }) weight: number | null;
  @Column() notes: string;
  @Column({ name: 'recorded_by', type: 'uuid' }) recordedBy: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
  @Column({ default: 1 }) version: number;
}
@Entity('flock_history')
export class History {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'batch_id', type: 'uuid' }) batchId: string;
  @Column({ type: 'uuid' }) actor: string;
  @Column() event: string;
  @CreateDateColumn({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;
  @Column({ name: 'request_key', type: 'uuid', nullable: true }) requestKey:
    string | null;
  @Column({ type: 'text', nullable: true }) fingerprint: string | null;
  @Column({ name: 'before_value', type: 'jsonb', nullable: true }) beforeValue:
    object | null;
  @Column({ name: 'after_value', type: 'jsonb' }) afterValue: object;
}
@Entity('growth_standards')
export class GrowthStandard {
  @PrimaryColumn() breed: string;
  @PrimaryColumn() edition: string;
  @PrimaryColumn() age: number;
  @Column() grams: number;
}
