import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { ShedEntity } from '../database/entities';
import {
  FarmManagementController,
  PlatformController,
} from './management.controller';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([ShedEntity])],
  controllers: [FarmManagementController, PlatformController],
})
export class ManagementModule {}
