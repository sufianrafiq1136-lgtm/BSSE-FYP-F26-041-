import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ControllerDeviceEntity } from './controller-device.entity';
import { FarmMembershipEntity } from './farm-membership.entity';

@Entity({ name: 'farms' })
@Index('IDX_farms_is_active', ['isActive'])
export class FarmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Column({
    name: 'is_experimental_testbed',
    type: 'boolean',
    default: false,
  })
  isExperimentalTestbed: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'max_owners', type: 'integer', default: 1 })
  maxOwners: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToMany(() => FarmMembershipEntity, (membership) => membership.farm)
  memberships: FarmMembershipEntity[];

  @OneToMany(() => ControllerDeviceEntity, (device) => device.farm)
  devices: ControllerDeviceEntity[];
}
