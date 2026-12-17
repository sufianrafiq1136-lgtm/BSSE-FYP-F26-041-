import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AiClientService } from './ai-client.service';
import { HeatStressController } from './heat-stress.controller';
import { HeatStressService } from './heat-stress.service';
import { WeatherService } from './weather.service';

@Module({
  imports: [AuthModule],
  controllers: [HeatStressController],
  providers: [AiClientService, WeatherService, HeatStressService],
  exports: [HeatStressService, AiClientService],
})
export class HeatStressModule {}
