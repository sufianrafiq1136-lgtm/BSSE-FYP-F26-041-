import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class AlertFilterDto {
  @IsOptional()
  @IsIn(['Open', 'Acknowledged', 'Resolved'])
  status?: 'Open' | 'Acknowledged' | 'Resolved';

  @IsOptional()
  @IsIn(['Low', 'Medium', 'High', 'Critical'])
  priority?: 'Low' | 'Medium' | 'High' | 'Critical';

  @IsOptional()
  @IsString()
  @MaxLength(48)
  category?: string;

  @IsOptional()
  @IsUUID()
  shedId?: string;

  @IsOptional()
  @IsIn(['true', 'false'])
  priorityOnly?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class AlertActionDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class AlertPolicyUpdateDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(1440)
  groupingWindowMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1440)
  cooldownMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(240)
  escalateCriticalMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(480)
  escalateHighMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(720)
  escalateMediumMinutes?: number | null;

  @IsOptional()
  @IsBoolean()
  escalateLowEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  autoEscalateIfNoManager?: boolean;
}

export class NotificationPreferenceUpdateDto {
  @IsOptional()
  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/, {
    message: 'Phone number must be in E.164 format (e.g., +923001234567)',
  })
  phoneE164?: string;

  @IsOptional()
  @IsBoolean()
  phoneVerified?: boolean;

  @IsOptional()
  @IsBoolean()
  inAppEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  smsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  whatsappEnabled?: boolean;

  @IsOptional()
  @IsIn(['Low', 'Medium', 'High', 'Critical'])
  minPriority?: 'Low' | 'Medium' | 'High' | 'Critical';

  @IsOptional()
  @IsBoolean()
  consentGranted?: boolean;

  @IsOptional()
  @IsBoolean()
  optOut?: boolean;
}

export class CameraAlertContractDto {
  @IsOptional()
  @IsUUID()
  shedId?: string;

  @IsIn(['possible_dead_bird', 'abnormal_crowding', 'camera_offline'])
  eventType!: 'possible_dead_bird' | 'abnormal_crowding' | 'camera_offline';

  @IsIn(['Medium', 'High', 'Critical'])
  priority!: 'Medium' | 'High' | 'Critical';

  @IsString()
  @MaxLength(160)
  title!: string;

  @IsString()
  @MaxLength(500)
  description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  recommendedAction?: string;

  @IsOptional()
  @IsBoolean()
  isSimulated?: boolean;
}

export class UrduSummaryConfigUpdateDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'deliveryTimeLocal must be in HH:MM 24-hour format',
  })
  deliveryTimeLocal?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/, {
    message: 'Recipient phone must be in E.164 format (e.g., +923001234567)',
  })
  recipientPhoneE164?: string;

  @IsOptional()
  @IsBoolean()
  phoneVerified?: boolean;

  @IsOptional()
  @IsBoolean()
  consentGranted?: boolean;

  @IsOptional()
  @IsBoolean()
  optOut?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  whatsappTemplateName?: string;
}

export class DeliveryWebhookDto {
  @IsString()
  @MaxLength(160)
  providerMessageId!: string;

  @IsIn(['sent', 'delivered', 'read', 'failed'])
  status!: 'sent' | 'delivered' | 'read' | 'failed';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  error?: string;
}
