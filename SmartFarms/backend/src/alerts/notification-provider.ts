import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import type { NotificationChannel } from './alert-engine';

export interface ProviderSendRequest {
  deliveryId: string;
  channel: NotificationChannel;
  recipientPhone: string | null;
  messageText: string;
  templateName?: string | null;
  payload?: Record<string, unknown>;
  attemptNumber: number;
}

export interface ProviderSendResult {
  ok: boolean;
  provider: string;
  providerMessageId: string | null;
  isMock: boolean;
  status: 'sent' | 'delivered' | 'failed';
  error: string | null;
}

export interface ProviderAvailability {
  inApp: { configured: true; mode: 'native'; provider: 'in_app' };
  sms: { configured: boolean; mode: 'live' | 'mock'; provider: string };
  whatsapp: { configured: boolean; mode: 'live' | 'mock'; provider: string };
  webhookSignatureConfigured: boolean;
  realSendingEnabled: boolean;
}

@Injectable()
export class NotificationProviderService {
  constructor(private readonly config: ConfigService) {}

  getAvailability(): ProviderAvailability {
    const allowReal = this.config.get<string>('NOTIFICATION_ALLOW_REAL_SEND') === 'true';
    const smsUrl = this.config.get<string>('SMS_PROVIDER_URL')?.trim();
    const smsKey = this.config.get<string>('SMS_PROVIDER_API_KEY')?.trim();
    const waUrl = this.config.get<string>('WHATSAPP_API_URL')?.trim();
    const waToken = this.config.get<string>('WHATSAPP_ACCESS_TOKEN')?.trim();
    const smsConfigured = Boolean(allowReal && smsUrl && smsKey);
    const waConfigured = Boolean(allowReal && waUrl && waToken);
    const webhookSecret = this.getWebhookSecret();

    return {
      inApp: { configured: true, mode: 'native', provider: 'in_app' },
      sms: {
        configured: smsConfigured,
        mode: smsConfigured ? 'live' : 'mock',
        provider: smsConfigured
          ? this.config.get<string>('SMS_PROVIDER_NAME') || 'http_sms'
          : 'mock',
      },
      whatsapp: {
        configured: waConfigured,
        mode: waConfigured ? 'live' : 'mock',
        provider: waConfigured
          ? this.config.get<string>('WHATSAPP_PROVIDER_NAME') || 'meta_whatsapp'
          : 'mock',
      },
      webhookSignatureConfigured: Boolean(webhookSecret),
      realSendingEnabled: allowReal,
    };
  }

  getWebhookSecret(): string {
    return (
      this.config.get<string>('NOTIFICATION_WEBHOOK_SECRET')?.trim() ||
      'smartfarms-dev-webhook-secret'
    );
  }

  async send(req: ProviderSendRequest): Promise<ProviderSendResult> {
    if (req.channel === 'in_app') {
      return {
        ok: true,
        provider: 'in_app',
        providerMessageId: `inapp_${req.deliveryId.slice(0, 12)}`,
        isMock: false,
        status: 'delivered',
        error: null,
      };
    }

    // Allow deterministic retry testing in automated tests without calling external providers
    const failBefore =
      typeof req.payload?.simulateFailBeforeAttempt === 'number'
        ? req.payload.simulateFailBeforeAttempt
        : 0;
    if (failBefore > 0 && req.attemptNumber < failBefore) {
      return {
        ok: false,
        provider: 'mock',
        providerMessageId: null,
        isMock: true,
        status: 'failed',
        error: `Simulated transient provider failure (attempt ${req.attemptNumber})`,
      };
    }

    const avail = this.getAvailability();

    if (req.channel === 'sms' && avail.sms.configured && req.recipientPhone) {
      return this.sendHttpWebhook(
        this.config.get<string>('SMS_PROVIDER_URL')!,
        this.config.get<string>('SMS_PROVIDER_API_KEY')!,
        avail.sms.provider,
        {
          to: req.recipientPhone,
          body: req.messageText,
          deliveryId: req.deliveryId,
        },
      );
    }

    if (req.channel === 'whatsapp' && avail.whatsapp.configured && req.recipientPhone) {
      return this.sendHttpWebhook(
        this.config.get<string>('WHATSAPP_API_URL')!,
        this.config.get<string>('WHATSAPP_ACCESS_TOKEN')!,
        avail.whatsapp.provider,
        {
          messaging_product: 'whatsapp',
          to: req.recipientPhone,
          type: req.templateName ? 'template' : 'text',
          template: req.templateName
            ? { name: req.templateName, language: { code: 'ur' } }
            : undefined,
          text: { body: req.messageText },
          deliveryId: req.deliveryId,
        },
      );
    }

    // Clearly labeled mock provider fallback when real credentials are unavailable
    const shortId = crypto.randomBytes(6).toString('hex');
    return {
      ok: true,
      provider: 'mock',
      providerMessageId: `mock_${req.channel}_${shortId}`,
      isMock: true,
      status: 'sent',
      error: null,
    };
  }

  private async sendHttpWebhook(
    url: string,
    token: string,
    provider: string,
    body: Record<string, unknown>,
  ): Promise<ProviderSendResult> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) {
        return {
          ok: false,
          provider,
          providerMessageId: null,
          isMock: false,
          status: 'failed',
          error: `Provider HTTP ${res.status}`,
        };
      }
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const msgId =
        typeof data.id === 'string'
          ? data.id
          : typeof data.sid === 'string'
            ? data.sid
            : `${provider}_${crypto.randomBytes(6).toString('hex')}`;
      return {
        ok: true,
        provider,
        providerMessageId: msgId,
        isMock: false,
        status: 'sent',
        error: null,
      };
    } catch (err) {
      return {
        ok: false,
        provider,
        providerMessageId: null,
        isMock: false,
        status: 'failed',
        error: err instanceof Error ? err.message : 'Provider request failed',
      };
    }
  }
}
