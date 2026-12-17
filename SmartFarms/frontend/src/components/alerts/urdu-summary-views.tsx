"use client";

import { useEffect, useState } from "react";
import {
  getUrduSummaryConfig,
  listUrduSummaryHistory,
  previewUrduSummary,
  sendDailyUrduSummary,
  sendTestUrduSummary,
  updateUrduSummaryConfig,
  type UrduSummaryConfig,
  type UrduSummaryHistoryItem,
  type UrduSummaryPreview,
} from "@/lib/alerts-api";

export function DailyUrduSummaryView({ farmId }: { farmId: string }) {
  const [preview, setPreview] = useState<UrduSummaryPreview | null>(null);
  const [history, setHistory] = useState<UrduSummaryHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      previewUrduSummary(farmId),
      listUrduSummaryHistory(farmId),
    ])
      .then(([p, h]) => {
        if (cancelled) return;
        setPreview(p);
        setHistory(h);
        setError(null);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load Daily Urdu Summary preview.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [farmId, refreshTick]);

  const handleSend = async (isTest: boolean) => {
    setSending(true);
    setNotice(null);
    setError(null);
    try {
      if (isTest) {
        await sendTestUrduSummary(farmId);
        setNotice("Authorized test Urdu WhatsApp summary queued and processed.");
      } else {
        await sendDailyUrduSummary(farmId);
        setNotice("Daily Urdu WhatsApp summary generated and queued for today.");
      }
      setRefreshTick((t) => t + 1);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data
              ?.message
          : null;
      setError(
        msg ||
          "Verify your WhatsApp phone number and grant consent in WhatsApp settings first.",
      );
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#e2ebe3] bg-white p-8 text-center text-sm text-[#657a70]">
        Preparing Daily Urdu Summary...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div className="rounded-xl border border-[#b7dfc2] bg-[#e5f2e8] px-4 py-2.5 text-xs font-medium text-[#173d30]">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-2.5 text-xs font-medium text-[#991b1b]">
          {error}
        </div>
      )}

      {preview && (
        <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl border border-[#e2ebe3] bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#173d30]">
                  Urdu WhatsApp preview ({preview.reportDate})
                </h2>
                <p className="text-xs text-[#657a70]">
                  Timezone: {preview.timezone} • Template: {preview.whatsappTemplateName} •
                  WhatsApp provider:{" "}
                  <strong>{preview.providerAvailability.whatsapp.mode.toUpperCase()}</strong>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend(true)}
                  className="rounded-lg border border-[#24684d] px-3 py-1.5 text-xs font-semibold text-[#24684d] hover:bg-[#e5f2e8] disabled:opacity-60"
                >
                  Send authorized test
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend(false)}
                  className="rounded-lg bg-[#24684d] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1c523c] disabled:opacity-60"
                >
                  Send today&apos;s summary
                </button>
              </div>
            </div>

            <div
              dir="rtl"
              lang="ur"
              className="whitespace-pre-line rounded-2xl border border-[#d6e3d8] bg-[#f7fbf7] p-5 text-right text-sm leading-7 text-[#173d30]"
            >
              {preview.urduText}
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-[#e2ebe3] bg-white p-5">
            <h3 className="text-sm font-bold text-[#173d30]">
              Included farm metrics
            </h3>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#f3f6f3] p-3">
                <dt className="text-[#657a70]">Active batches</dt>
                <dd className="mt-0.5 text-base font-bold text-[#173d30]">
                  {preview.structuredData.activeBatchCount}
                </dd>
              </div>
              <div className="rounded-xl bg-[#f3f6f3] p-3">
                <dt className="text-[#657a70]">Live birds</dt>
                <dd className="mt-0.5 text-base font-bold text-[#173d30]">
                  {preview.structuredData.liveBirds ?? "Unavailable"}
                </dd>
              </div>
              <div className="rounded-xl bg-[#f3f6f3] p-3">
                <dt className="text-[#657a70]">Environmental risk</dt>
                <dd className="mt-0.5 text-base font-bold text-[#173d30]">
                  {preview.structuredData.environmentalRisk}
                </dd>
              </div>
              <div className="rounded-xl bg-[#f3f6f3] p-3">
                <dt className="text-[#657a70]">Priority alerts</dt>
                <dd className="mt-0.5 text-base font-bold text-[#991b1b]">
                  {preview.structuredData.unresolvedPriorityAlerts}
                </dd>
              </div>
              <div className="rounded-xl bg-[#f3f6f3] p-3">
                <dt className="text-[#657a70]">Outage duration</dt>
                <dd className="mt-0.5 text-base font-bold text-[#173d30]">
                  {preview.structuredData.outageDurationMinutes ?? 0} min
                </dd>
              </div>
              <div className="rounded-xl bg-[#f3f6f3] p-3">
                <dt className="text-[#657a70]">Generator runtime</dt>
                <dd className="mt-0.5 text-base font-bold text-[#173d30]">
                  {preview.structuredData.generatorRuntimeMinutes ?? 0} min
                </dd>
              </div>
            </dl>
            <p className="text-[11px] text-[#657a70]">
              Missing measurements are explicitly labeled as unavailable in Urdu (دستیاب نہیں)
              rather than fabricated.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-[#e2ebe3] bg-white p-5">
        <h3 className="text-sm font-bold text-[#173d30]">Summary delivery history</h3>
        {history.length === 0 ? (
          <p className="mt-2 text-xs text-[#657a70]">
            No daily Urdu summaries have been sent yet.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e2ebe3] p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#173d30]">
                    {item.reportDate} {item.isTest ? "(Authorized test)" : "(Scheduled daily)"}
                  </p>
                  <p className="text-[11px] text-[#657a70]">
                    Sent: {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>
                {item.delivery && (
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#e5f2e8] px-2.5 py-0.5 font-semibold text-[#173d30]">
                      {item.delivery.status}
                    </span>
                    <span className="text-[#657a70]">
                      {item.delivery.provider}
                      {item.delivery.isMock ? " (Mock)" : ""} •{" "}
                      {item.delivery.recipientPhoneMasked || "—"}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function WhatsAppSummarySettingsView({ farmId }: { farmId: string }) {
  const [cfg, setCfg] = useState<UrduSummaryConfig | null>(null);
  const [phoneInput, setPhoneInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getUrduSummaryConfig(farmId)
      .then(setCfg)
      .catch(() => setError("Could not load WhatsApp summary settings."));
  }, [farmId]);

  if (!cfg) {
    return (
      <div className="rounded-2xl border border-[#e2ebe3] bg-white p-6 text-sm text-[#657a70]">
        {error || "Loading WhatsApp summary settings..."}
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        enabled: cfg.enabled,
        deliveryTimeLocal: cfg.deliveryTimeLocal,
        timezone: cfg.timezone,
        phoneVerified: cfg.phoneVerified,
        consentGranted: cfg.consentGranted,
        optOut: !cfg.consentGranted,
        whatsappTemplateName: cfg.whatsappTemplateName,
      };
      if (phoneInput.trim()) payload.recipientPhoneE164 = phoneInput.trim();
      const updated = await updateUrduSummaryConfig(farmId, payload);
      setCfg(updated);
      setPhoneInput("");
      setNotice("Daily Urdu WhatsApp summary settings saved and audited.");
    } catch {
      setError("Check phone number format (E.164, e.g. +923001234567) and time (HH:MM).");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="space-y-4 rounded-2xl border border-[#e2ebe3] bg-white p-5"
    >
      <div>
        <h2 className="text-base font-bold text-[#173d30]">
          Daily Urdu WhatsApp summary schedule
        </h2>
        <p className="text-xs text-[#657a70]">
          Automatically delivers a concise Urdu summary to the verified Farm Owner WhatsApp
          number once per day in the configured farm timezone.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#e5f2e8] px-4 py-2 text-xs font-medium text-[#173d30]">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-[#fef2f2] px-4 py-2 text-xs font-medium text-[#991b1b]">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-[#173d30]">
          <span>Daily delivery time (24-hour HH:MM)</span>
          <input
            type="time"
            value={cfg.deliveryTimeLocal}
            onChange={(e) => setCfg({ ...cfg, deliveryTimeLocal: e.target.value })}
            className="w-full rounded-lg border border-[#d6e3d8] px-3 py-2 text-sm"
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-[#173d30]">
          <span>Farm timezone</span>
          <select
            value={cfg.timezone}
            onChange={(e) => setCfg({ ...cfg, timezone: e.target.value })}
            className="w-full rounded-lg border border-[#d6e3d8] px-3 py-2 text-sm"
          >
            <option value="Asia/Karachi">Asia/Karachi (PKT, UTC+5)</option>
            <option value="UTC">UTC</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-medium text-[#173d30]">
          <span>
            Verified WhatsApp phone (E.164){" "}
            {cfg.recipientPhoneMasked ? `— Current: ${cfg.recipientPhoneMasked}` : ""}
          </span>
          <input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="+923001234567"
            className="w-full rounded-lg border border-[#d6e3d8] px-3 py-2 text-sm"
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-[#173d30]">
          <span>Approved WhatsApp template name</span>
          <input
            type="text"
            value={cfg.whatsappTemplateName}
            onChange={(e) => setCfg({ ...cfg, whatsappTemplateName: e.target.value })}
            className="w-full rounded-lg border border-[#d6e3d8] px-3 py-2 text-sm"
          />
        </label>
      </div>

      <div className="space-y-2 text-xs text-[#34483e]">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })}
          />
          Enable automated daily Urdu WhatsApp summary
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={cfg.phoneVerified}
            onChange={(e) => setCfg({ ...cfg, phoneVerified: e.target.checked })}
          />
          Confirm recipient WhatsApp number is verified
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={cfg.consentGranted}
            onChange={(e) => setCfg({ ...cfg, consentGranted: e.target.checked })}
          />
          Owner consents to daily WhatsApp summaries (uncheck to opt out)
        </label>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="rounded-lg bg-[#24684d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c523c] disabled:opacity-60"
      >
        {saving ? "Saving..." : "Save WhatsApp summary settings"}
      </button>
    </form>
  );
}
