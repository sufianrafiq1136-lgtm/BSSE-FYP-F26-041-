# Notification Integration (In-App, SMS, WhatsApp)

This document describes the provider-independent notification delivery pipeline in `SmartFarms/backend/src/alerts/notification-provider.ts` and `alerts.service.ts`.

---

## 1. Supported Channels & Provider Modes

| Channel | Mode when Credentials Missing | Configured Live Mode |
|---|---|---|
| `in_app` | Native PostgreSQL delivery (`is_mock: false`) | Native |
| `sms` | Clearly labeled `mock` provider (`is_mock: true`) | HTTP SMS gateway (`SMS_PROVIDER_URL`, `SMS_PROVIDER_API_KEY`) |
| `whatsapp` | Clearly labeled `mock` provider (`is_mock: true`) | WhatsApp Business Cloud API (`WHATSAPP_API_URL`, `WHATSAPP_ACCESS_TOKEN`) |

Live external sending is disabled by default unless `NOTIFICATION_ALLOW_REAL_SEND=true` **and** the required provider credentials are present in environment variables. Mock deliveries are never sent to real recipients and are explicitly tagged `isMock: true` in the database and UI.

---

## 2. Environment Variables (Names Only — Never Commit Values)

- `NOTIFICATION_ALLOW_REAL_SEND` (`true` to enable real provider dispatch; defaults to mock)
- `NOTIFICATION_WEBHOOK_SECRET` (HMAC-SHA256 shared secret for delivery callback verification)
- `SMS_PROVIDER_NAME`, `SMS_PROVIDER_URL`, `SMS_PROVIDER_API_KEY`
- `WHATSAPP_PROVIDER_NAME`, `WHATSAPP_API_URL`, `WHATSAPP_ACCESS_TOKEN`

---

## 3. Durable Queue, Retry, Idempotency & Restart Recovery

- **Persistence**: Every outbound message is written to `notification_deliveries` before dispatch.
- **Idempotency**: `idempotency_key` has a PostgreSQL `UNIQUE` constraint (`ON CONFLICT (idempotency_key) DO NOTHING`), preventing duplicate sends on retries or concurrent scans.
- **Exponential Backoff**: Failed attempts increment `attempt_count`, append the error to `failure_history`, and schedule `next_retry_at` using backoff intervals (`30s`, `2m`, `5m`, `15m`, `30m`) up to `max_attempts` (`5`).
- **Crash / Restart Recovery**: On backend startup (`AlertsService.onModuleInit`), any delivery rows left in `status = 'sending'` are automatically reset to `status = 'pending'` with `next_retry_at = now()`.

---

## 4. Delivery & Read Receipt Webhooks

- Endpoint: `POST /api/v1/notifications/webhook`
- Verification: Requires `x-smartfarms-signature: sha256=<hex>` verified using `crypto.timingSafeEqual` against HMAC-SHA256 of the JSON payload with `NOTIFICATION_WEBHOOK_SECRET`. Invalid signatures return `401 Unauthorized`.
- Updates `status` (`sent`, `delivered`, `read`, `failed`), `delivered_at`, and `read_at` only where reported by the provider.

---

## 5. Privacy & Audit Controls

- Raw phone numbers (`phone_e164`) are never returned in delivery listings or audit logs; only masked numbers (`+923****567`) are exposed.
- Changes to escalation policies, user notification preferences, and daily Urdu summary settings are recorded in `notification_audit_logs`.
- Users must grant explicit consent and verify their phone number before external SMS/WhatsApp dispatch; opting out immediately sets `opted_out_at` and disables external delivery.
