import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, Public, Roles } from '../auth/decorators/auth.decorators';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { FarmScopeGuard } from '../auth/guards/farm-scope.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { FarmRole } from '../database/entities';
import {
  AlertActionDto,
  AlertFilterDto,
  AlertPolicyUpdateDto,
  CameraAlertContractDto,
  DeliveryWebhookDto,
  NotificationPreferenceUpdateDto,
  UrduSummaryConfigUpdateDto,
} from './alerts.dto';
import { AlertsService } from './alerts.service';
import { NotificationProviderService } from './notification-provider';
import { UrduSummaryService } from './urdu-summary.service';

@Controller('farms/:farmId/alerts')
@UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
@Roles(FarmRole.FARM_OWNER, FarmRole.FARM_MANAGER)
export class AlertsController {
  constructor(
    private readonly alertsService: AlertsService,
    private readonly urduSummaryService: UrduSummaryService,
    private readonly provider: NotificationProviderService,
  ) {}

  @Get()
  listAlerts(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Query() filter: AlertFilterDto,
  ) {
    return this.alertsService.listAlerts(farmId, filter);
  }

  @Get('provider-status')
  providerStatus() {
    return this.provider.getAvailability();
  }

  @Post('scan')
  @HttpCode(HttpStatus.OK)
  async scanFarm(@Param('farmId', ParseUUIDPipe) farmId: string) {
    const scan = await this.alertsService.scanFarmEvents(farmId);
    const escalated = await this.alertsService.processEscalations();
    const deliveriesProcessed = await this.alertsService.processPendingDeliveries();
    return { ...scan, escalated, deliveriesProcessed };
  }

  @Post('camera-event')
  @HttpCode(HttpStatus.CREATED)
  ingestCameraEvent(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Body() dto: CameraAlertContractDto,
  ) {
    return this.alertsService.ingestCameraAlert(farmId, dto);
  }

  @Get('policy')
  getPolicy(@Param('farmId', ParseUUIDPipe) farmId: string) {
    return this.alertsService.getPolicy(farmId);
  }

  @Patch('policy')
  @Roles(FarmRole.FARM_OWNER)
  updatePolicy(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AlertPolicyUpdateDto,
  ) {
    return this.alertsService.updatePolicy(farmId, user.id, dto);
  }

  @Get('preferences')
  getMyPreferences(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.alertsService.getMyPreferences(farmId, user.id);
  }

  @Patch('preferences')
  updateMyPreferences(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: NotificationPreferenceUpdateDto,
  ) {
    return this.alertsService.updateMyPreferences(farmId, user.id, dto);
  }

  @Get('deliveries')
  listDeliveries(@Param('farmId', ParseUUIDPipe) farmId: string) {
    return this.alertsService.listDeliveries(farmId);
  }

  @Get('audit-logs')
  @Roles(FarmRole.FARM_OWNER)
  getAuditLogs(@Param('farmId', ParseUUIDPipe) farmId: string) {
    return this.alertsService.getAuditLogs(farmId);
  }

  // --- Owner-only Daily Urdu WhatsApp Summary (P2) ---

  @Get('urdu-summary/config')
  @Roles(FarmRole.FARM_OWNER)
  getUrduSummaryConfig(@Param('farmId', ParseUUIDPipe) farmId: string) {
    return this.urduSummaryService.getConfig(farmId);
  }

  @Patch('urdu-summary/config')
  @Roles(FarmRole.FARM_OWNER)
  updateUrduSummaryConfig(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UrduSummaryConfigUpdateDto,
  ) {
    return this.urduSummaryService.updateConfig(farmId, user.id, dto);
  }

  @Get('urdu-summary/preview')
  @Roles(FarmRole.FARM_OWNER)
  previewUrduSummary(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Query('date') date?: string,
  ) {
    return this.urduSummaryService.buildSummaryPreview(farmId, date);
  }

  @Post('urdu-summary/send-test')
  @Roles(FarmRole.FARM_OWNER)
  @HttpCode(HttpStatus.CREATED)
  sendTestUrduSummary(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query('date') date?: string,
  ) {
    return this.urduSummaryService.sendDailySummary(farmId, user.id, {
      isTest: true,
      reportDate: date,
    });
  }

  @Post('urdu-summary/send-daily')
  @Roles(FarmRole.FARM_OWNER)
  @HttpCode(HttpStatus.CREATED)
  sendScheduledUrduSummary(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query('date') date?: string,
  ) {
    return this.urduSummaryService.sendDailySummary(farmId, user.id, {
      isTest: false,
      reportDate: date,
    });
  }

  @Get('urdu-summary/history')
  @Roles(FarmRole.FARM_OWNER)
  listUrduSummaryHistory(@Param('farmId', ParseUUIDPipe) farmId: string) {
    return this.urduSummaryService.listHistory(farmId);
  }

  // --- Parameterized alert item routes last ---

  @Get(':alertId')
  getAlertDetail(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('alertId', ParseUUIDPipe) alertId: string,
  ) {
    return this.alertsService.getAlertDetail(farmId, alertId);
  }

  @Post(':alertId/acknowledge')
  @HttpCode(HttpStatus.OK)
  acknowledgeAlert(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('alertId', ParseUUIDPipe) alertId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AlertActionDto,
  ) {
    return this.alertsService.acknowledgeAlert(farmId, alertId, user.id, dto);
  }

  @Post(':alertId/resolve')
  @HttpCode(HttpStatus.OK)
  resolveAlert(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('alertId', ParseUUIDPipe) alertId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AlertActionDto,
  ) {
    return this.alertsService.resolveAlert(farmId, alertId, user.id, dto);
  }
}

@Controller('notifications')
export class NotificationsWebhookController {
  constructor(private readonly alertsService: AlertsService) {}

  @Public()
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  handleWebhook(
    @Headers('x-smartfarms-signature') signature: string | undefined,
    @Body() dto: DeliveryWebhookDto,
  ) {
    const canonicalPayload = JSON.stringify(dto);
    return this.alertsService.handleWebhookCallback(
      canonicalPayload,
      signature,
      dto,
    );
  }
}
