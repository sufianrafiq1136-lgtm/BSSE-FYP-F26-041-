import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PowerModule } from '../power/power.module';
import { TelemetryController, IngestController } from './telemetry.controller';
import { TelemetryService } from './telemetry.service';
@Module({
  imports: [AuthModule, PowerModule],
  controllers: [TelemetryController, IngestController],
  providers: [TelemetryService],
})
export class TelemetryModule {}
