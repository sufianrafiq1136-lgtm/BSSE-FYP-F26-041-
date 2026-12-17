import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PowerController } from './power.controller';
import { PowerService } from './power.service';

@Module({
  imports: [AuthModule],
  controllers: [PowerController],
  providers: [PowerService],
  exports: [PowerService],
})
export class PowerModule {}
