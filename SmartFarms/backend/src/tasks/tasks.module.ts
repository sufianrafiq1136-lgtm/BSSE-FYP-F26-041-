import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import {
  FarmEntity,
  FarmMembershipEntity,
  ShedEntity,
  UserEntity,
} from '../database/entities';
import { TasksController } from './tasks.controller';
import {
  WorkerTaskActivityLogEntity,
  WorkerTaskEntity,
  WorkerTaskOccurrenceEntity,
} from './tasks.entities';
import { TasksService } from './tasks.service';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      WorkerTaskEntity,
      WorkerTaskOccurrenceEntity,
      WorkerTaskActivityLogEntity,
      FarmMembershipEntity,
      FarmEntity,
      ShedEntity,
      UserEntity,
    ]),
  ],
  controllers: [TasksController],
  providers: [TasksService],
  exports: [TasksService],
})
export class TasksModule {}
