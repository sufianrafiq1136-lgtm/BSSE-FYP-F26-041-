import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlertsNotificationsAndUrduSummary1765740011000
  implements MigrationInterface
{
  name = 'AlertsNotificationsAndUrduSummary1765740011000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE alerts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        shed_id uuid REFERENCES sheds(id) ON DELETE SET NULL,
        batch_id uuid REFERENCES flock_batches(id) ON DELETE SET NULL,
        category varchar(48) NOT NULL,
        priority varchar(16) NOT NULL CHECK (priority IN ('Low','Medium','High','Critical')),
        title varchar(180) NOT NULL,
        description text NOT NULL,
        recommended_action text NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Acknowledged','Resolved')),
        dedup_key varchar(200) NOT NULL,
        occurrence_count integer NOT NULL DEFAULT 1 CHECK (occurrence_count >= 1),
        first_occurred_at timestamptz NOT NULL DEFAULT now(),
        last_occurred_at timestamptz NOT NULL DEFAULT now(),
        assigned_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        escalation_target_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        escalation_due_at timestamptz,
        escalated_at timestamptz,
        escalation_cancelled_at timestamptz,
        acknowledged_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        acknowledged_at timestamptz,
        resolved_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        resolved_at timestamptz,
        source_module varchar(48) NOT NULL,
        source_ref varchar(160),
        is_simulated boolean NOT NULL DEFAULT false,
        metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_alerts_farm_status_prio ON alerts(farm_id, status, priority, created_at DESC);
      CREATE INDEX idx_alerts_farm_dedup ON alerts(farm_id, dedup_key, last_occurred_at DESC);
      CREATE INDEX idx_alerts_escalation_due ON alerts(status, escalation_due_at) WHERE escalated_at IS NULL AND escalation_cancelled_at IS NULL;

      CREATE TABLE alert_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        alert_id uuid NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        source_module varchar(48) NOT NULL,
        source_ref varchar(160),
        occurred_at timestamptz NOT NULL DEFAULT now(),
        summary text NOT NULL,
        payload jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_alert_events_alert ON alert_events(alert_id, occurred_at DESC);
      CREATE INDEX idx_alert_events_source ON alert_events(farm_id, source_module, source_ref);

      CREATE TABLE alert_actions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        alert_id uuid NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        action_type varchar(32) NOT NULL CHECK (action_type IN ('created','grouped','acknowledged','resolved','escalated','farm_action_logged')),
        notes text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_alert_actions_alert ON alert_actions(alert_id, created_at DESC);

      CREATE TABLE alert_policies (
        farm_id uuid PRIMARY KEY REFERENCES farms(id) ON DELETE CASCADE,
        grouping_window_minutes integer NOT NULL DEFAULT 60 CHECK (grouping_window_minutes BETWEEN 5 AND 1440),
        cooldown_minutes integer NOT NULL DEFAULT 30 CHECK (cooldown_minutes BETWEEN 1 AND 1440),
        escalate_critical_minutes integer NOT NULL DEFAULT 10 CHECK (escalate_critical_minutes BETWEEN 1 AND 240),
        escalate_high_minutes integer NOT NULL DEFAULT 20 CHECK (escalate_high_minutes BETWEEN 1 AND 480),
        escalate_medium_minutes integer CHECK (escalate_medium_minutes IS NULL OR escalate_medium_minutes BETWEEN 5 AND 720),
        escalate_low_enabled boolean NOT NULL DEFAULT false,
        auto_escalate_if_no_manager boolean NOT NULL DEFAULT true,
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE notification_preferences (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        phone_e164 varchar(24),
        phone_verified boolean NOT NULL DEFAULT false,
        in_app_enabled boolean NOT NULL DEFAULT true,
        sms_enabled boolean NOT NULL DEFAULT false,
        whatsapp_enabled boolean NOT NULL DEFAULT false,
        min_priority varchar(16) NOT NULL DEFAULT 'Medium' CHECK (min_priority IN ('Low','Medium','High','Critical')),
        consent_granted boolean NOT NULL DEFAULT false,
        opted_out_at timestamptz,
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (farm_id, user_id)
      );

      CREATE TABLE notification_deliveries (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        alert_id uuid REFERENCES alerts(id) ON DELETE SET NULL,
        summary_id uuid,
        recipient_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        recipient_phone_masked varchar(32),
        channel varchar(16) NOT NULL CHECK (channel IN ('in_app','sms','whatsapp')),
        provider varchar(32) NOT NULL DEFAULT 'mock',
        idempotency_key varchar(200) UNIQUE NOT NULL,
        template_name varchar(80),
        message_text text NOT NULL,
        payload jsonb NOT NULL DEFAULT '{}'::jsonb,
        status varchar(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','delivered','read','failed','cancelled')),
        attempt_count integer NOT NULL DEFAULT 0,
        max_attempts integer NOT NULL DEFAULT 5,
        next_retry_at timestamptz NOT NULL DEFAULT now(),
        provider_message_id varchar(160),
        last_error text,
        failure_history jsonb NOT NULL DEFAULT '[]'::jsonb,
        is_mock boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        sent_at timestamptz,
        delivered_at timestamptz,
        read_at timestamptz,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_notif_deliv_queue ON notification_deliveries(status, next_retry_at) WHERE status IN ('pending','sending');
      CREATE INDEX idx_notif_deliv_farm ON notification_deliveries(farm_id, created_at DESC);
      CREATE INDEX idx_notif_deliv_provider_msg ON notification_deliveries(provider_message_id) WHERE provider_message_id IS NOT NULL;

      CREATE TABLE notification_audit_logs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        setting_type varchar(48) NOT NULL,
        before_value jsonb,
        after_value jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_notif_audit_farm ON notification_audit_logs(farm_id, created_at DESC);

      CREATE TABLE daily_urdu_summary_configs (
        farm_id uuid PRIMARY KEY REFERENCES farms(id) ON DELETE CASCADE,
        enabled boolean NOT NULL DEFAULT false,
        delivery_time_local varchar(5) NOT NULL DEFAULT '20:00',
        timezone varchar(64) NOT NULL DEFAULT 'Asia/Karachi',
        recipient_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        recipient_phone_e164 varchar(24),
        phone_verified boolean NOT NULL DEFAULT false,
        consent_granted boolean NOT NULL DEFAULT false,
        opted_out_at timestamptz,
        whatsapp_template_name varchar(80) NOT NULL DEFAULT 'smartfarms_daily_urdu_summary_v1',
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE daily_urdu_summaries (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        report_date date NOT NULL,
        recipient_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        urdu_text text NOT NULL,
        structured_data jsonb NOT NULL,
        delivery_id uuid REFERENCES notification_deliveries(id) ON DELETE SET NULL,
        is_test boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX uq_daily_urdu_summary_scheduled ON daily_urdu_summaries(farm_id, report_date) WHERE is_test = false;
      CREATE INDEX idx_daily_urdu_summaries_farm ON daily_urdu_summaries(farm_id, created_at DESC);
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP TABLE IF EXISTS
        daily_urdu_summaries,
        daily_urdu_summary_configs,
        notification_audit_logs,
        notification_deliveries,
        notification_preferences,
        alert_policies,
        alert_actions,
        alert_events,
        alerts;
    `);
  }
}
