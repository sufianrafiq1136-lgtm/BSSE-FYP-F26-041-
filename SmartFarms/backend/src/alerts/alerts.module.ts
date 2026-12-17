import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import {
  AlertsController,
  NotificationsWebhookController,
} from './alerts.controller';
import { AlertsService } from './alerts.service';
import { NotificationProviderService } from './notification-provider';
import { UrduSummaryService } from './urdu-summary.service';

@Module({
  imports: [AuthModule],
  controllers: [AlertsController, NotificationsWebhookController],
  providers: [
    NotificationProviderService,
    AlertsService,
    UrduSummaryService,
  ],
  exports: [AlertsService, UrduSummaryService, NotificationProviderService],
})
export class AlertsModule {}
