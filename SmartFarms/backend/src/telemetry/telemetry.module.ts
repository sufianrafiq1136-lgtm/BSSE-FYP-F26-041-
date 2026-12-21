import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PowerModule } from '../power/power.module';
import { SimulationController } from './simulation.controller';
import { SimulationService } from './simulation.service';
import { IngestController, TelemetryController } from './telemetry.controller';
import { TelemetryService } from './telemetry.service';

@Module({
  imports: [AuthModule, PowerModule],
  controllers: [TelemetryController, IngestController, SimulationController],
  providers: [TelemetryService, SimulationService],
})
export class TelemetryModule {}
