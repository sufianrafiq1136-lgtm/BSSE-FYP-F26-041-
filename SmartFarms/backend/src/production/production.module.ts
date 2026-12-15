import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Batch, Daily, History, GrowthStandard } from './production.entity';
import { ProductionController } from './production.controller';
import { ProductionService } from './production.service';
@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([Batch, Daily, History, GrowthStandard]),
  ],
  providers: [ProductionService],
  controllers: [ProductionController],
})
export class ProductionModule {}
