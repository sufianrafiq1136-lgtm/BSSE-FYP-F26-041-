import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { FarmEntity } from './farm.entity';

@Entity('sheds')
@Unique(['farmId', 'name'])
export class ShedEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'farm_id', type: 'uuid' }) farmId: string;
  @ManyToOne(() => FarmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'farm_id' })
  farm: FarmEntity;
  @Column({ type: "integer", nullable: true }) capacity: number | null;
  @Column({ length: 150 }) name: string;
  @Column({ name: 'is_active', default: true }) isActive: boolean;
}
