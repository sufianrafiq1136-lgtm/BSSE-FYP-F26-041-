import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TelemetryController, IngestController } from './telemetry.controller';
import { TelemetryService } from './telemetry.service';
@Module({
  imports: [AuthModule],
  controllers: [TelemetryController, IngestController],
  providers: [TelemetryService],
})
export class TelemetryModule {}
