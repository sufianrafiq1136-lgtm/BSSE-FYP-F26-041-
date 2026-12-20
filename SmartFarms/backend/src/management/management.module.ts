import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { ShedEntity } from '../database/entities';
import {
  FarmManagementController,
  PlatformController,
} from './management.controller';
import { OverviewController } from './overview.controller';
import { OverviewService } from './overview.service';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([ShedEntity])],
  controllers: [
    FarmManagementController,
    PlatformController,
    OverviewController,
  ],
  providers: [OverviewService],
})
export class ManagementModule {}
