"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  acknowledgeAlert,
  getAlertDetail,
  getAlertPolicy,
  getNotificationPreferences,
  listAlerts,
  listNotificationDeliveries,
  resolveAlert,
  scanFarmAlerts,
  updateAlertPolicy,
  updateNotificationPreferences,
  type AlertDetail,
  type AlertItem,
  type AlertPolicy,
  type AlertSummaryCounts,
  type DeliveryRecord,
  type NotificationPreference,
  type ProviderAvailability,
} from "@/lib/alerts-api";
import { priorityBadgeClass, statusBadgeClass } from "./alerts-shell";

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

export function AlertListView({
  farmId,
  mode,
}: {
  farmId: string;
  mode: "center" | "priority" | "history";
}) {
  const [summary, setSummary] = useState<AlertSummaryCounts | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [priorityFilter, setPriorityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState(
    mode === "history" ? "" : mode === "priority" ? "Open" : "",
  );
  const [categoryFilter, setCategoryFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listAlerts(farmId, {
      status: statusFilter || undefined,
      priority: priorityFilter || undefined,
      category: categoryFilter || undefined,
      priorityOnly: mode === "priority",
      limit: mode === "history" ? 100 : 50,
    })
      .then((data) => {
        if (cancelled) return;
        setSummary(data.summary);
        setAlerts(data.alerts);
        setError(null);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load farm alerts.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [farmId, statusFilter, priorityFilter, categoryFilter, mode, refreshTick]);

  const reload = () => setRefreshTick((t) => t + 1);

  const handleScan = async () => {
    setScanning(true);
    setMessage(null);
    try {
      const res = await scanFarmAlerts(farmId);
      setMessage(
        `Scan complete: ${res.created} new, ${res.grouped} grouped, ${res.escalated} escalated.`,
      );
      reload();
    } catch {
      setError("Could not scan farm events.");
    } finally {
      setScanning(false);
    }
  };

  const handleAck = async (alertId: string) => {
    try {
      await acknowledgeAlert(farmId, alertId, "Acknowledged from dashboard");
      reload();
    } catch {
      setError("Could not acknowledge alert.");
    }
  };

  const handleResolve = async (alertId: string) => {
    try {
      await resolveAlert(farmId, alertId, "Resolved from dashboard");
      reload();
    } catch {
      setError("Could not resolve alert.");
    }
  };

  return (
    <div className="space-y-5">
      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#e2ebe3] bg-white p-4">
            <p className="text-xs font-medium text-[#657a70]">Open alerts</p>
            <p className="mt-1 text-2xl font-bold text-[#173d30]">{summary.openCount}</p>
          </div>
          <div className="rounded-2xl border border-[#fecaca] bg-[#fef2f2] p-4">
            <p className="text-xs font-medium text-[#991b1b]">Priority (High / Critical)</p>
            <p className="mt-1 text-2xl font-bold text-[#991b1b]">
              {summary.openPriorityCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#e2ebe3] bg-white p-4">
            <p className="text-xs font-medium text-[#657a70]">Acknowledged</p>
            <p className="mt-1 text-2xl font-bold text-[#92400e]">
              {summary.acknowledgedCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#e2ebe3] bg-white p-4">
            <p className="text-xs font-medium text-[#657a70]">Escalated to owner</p>
            <p className="mt-1 text-2xl font-bold text-[#173d30]">
              {summary.escalatedCount}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e2ebe3] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#d6e3d8] bg-white px-2.5 py-1.5 text-xs text-[#173d30]"
          >
            <option value="">All statuses</option>
            <option value="Open">Open</option>
            <option value="Acknowledged">Acknowledged</option>
            <option value="Resolved">Resolved</option>
          </select>

          {mode !== "priority" && (
            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="rounded-lg border border-[#d6e3d8] bg-white px-2.5 py-1.5 text-xs text-[#173d30]"
            >
              <option value="">All priorities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          )}

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[#d6e3d8] bg-white px-2.5 py-1.5 text-xs text-[#173d30]"
          >
            <option value="">All categories</option>
            <option value="heat_stress">Heat stress</option>
            <option value="temperature_forecast">Temperature forecast</option>
            <option value="humidity">Humidity</option>
            <option value="ammonia">Ammonia</option>
            <option value="co2">CO2</option>
            <option value="sensor_fault">Sensor fault</option>
            <option value="power_outage">Power outage</option>
            <option value="generator_status">Generator</option>
            <option value="water_abnormal">Water consumption</option>
            <option value="mortality_abnormal">Mortality</option>
            <option value="camera_alert">Camera observation</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void handleScan()}
          disabled={scanning}
          className="rounded-lg bg-[#24684d] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1c523c] disabled:opacity-60"
        >
          {scanning ? "Scanning farm events..." : "Scan farm events now"}
        </button>
      </div>

      {message && (
        <div className="rounded-xl border border-[#b7dfc2] bg-[#e5f2e8] px-4 py-2.5 text-xs font-medium text-[#173d30]">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-2.5 text-xs font-medium text-[#991b1b]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#e2ebe3] bg-white p-8 text-center text-sm text-[#657a70]">
          Loading alerts...
        </div>
      ) : alerts.length === 0 ? (
        <div className="rounded-2xl border border-[#e2ebe3] bg-white p-8 text-center">
          <p className="text-sm font-semibold text-[#173d30]">No alerts found</p>
          <p className="mt-1 text-xs text-[#657a70]">
            No alerts match the selected filters. Use &ldquo;Scan farm events now&rdquo; to
            check for new environmental, power, or flock alerts.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl border border-[#e2ebe3] bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${priorityBadgeClass(a.priority)}`}
                    >
                      {a.priority}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeClass(a.status)}`}
                    >
                      {a.status}
                    </span>
                    {a.occurrenceCount > 1 && (
                      <span className="rounded-full bg-[#e0e7ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#3730a3]">
                        Grouped ×{a.occurrenceCount}
                      </span>
                    )}
                    {a.escalatedAt && (
                      <span className="rounded-full bg-[#fee2e2] px-2.5 py-0.5 text-[11px] font-semibold text-[#991b1b]">
                        Escalated to Owner
                      </span>
                    )}
                    {a.isSimulated && (
                      <span className="rounded-full bg-[#f3e8ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#6b21a8]">
                        Simulated source
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/alerts/details?farm=${farmId}&id=${a.id}`}
                    className="block text-sm font-bold text-[#173d30] hover:underline"
                  >
                    {a.title}
                  </Link>
                  <p className="text-xs text-[#34483e]">{a.description}</p>
                  <p className="text-xs font-medium text-[#24684d]">
                    Recommended action: {a.recommendedAction}
                  </p>
                  <p className="text-[11px] text-[#657a70]">
                    {a.shedName ? `${a.shedName} • ` : ""}
                    Last seen: {fmtDate(a.lastOccurredAt)}
                    {a.assignedUserName ? ` • Assigned: ${a.assignedUserName}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {a.status === "Open" && (
                    <button
                      type="button"
                      onClick={() => void handleAck(a.id)}
                      className="rounded-lg border border-[#24684d] px-3 py-1.5 text-xs font-semibold text-[#24684d] hover:bg-[#e5f2e8]"
                    >
                      Acknowledge
                    </button>
                  )}
                  {a.status !== "Resolved" && (
                    <button
                      type="button"
                      onClick={() => void handleResolve(a.id)}
                      className="rounded-lg bg-[#24684d] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1c523c]"
                    >
                      Resolve
                    </button>
                  )}
                  <Link
                    href={`/alerts/details?farm=${farmId}&id=${a.id}`}
                    className="rounded-lg border border-[#d6e3d8] px-3 py-1.5 text-xs font-semibold text-[#34483e] hover:bg-[#f3f6f3]"
                  >
                    Details
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AlertDetailView({
  farmId,
  alertId,
}: {
  farmId: string;
  alertId: string;
}) {
  const [detail, setDetail] = useState<AlertDetail | null>(null);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(Boolean(alertId));
  const [refreshTick, setRefreshTick] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!alertId) return;
    let cancelled = false;
    void getAlertDetail(farmId, alertId)
      .then((data) => {
        if (cancelled) return;
        setDetail(data);
        setError(null);
      })
      .catch(() => {
        if (!cancelled) setError("Alert details could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [farmId, alertId, refreshTick]);

  if (!alertId) {
    return (
      <div className="rounded-2xl border border-[#e2ebe3] bg-white p-6 text-sm text-[#657a70]">
        Select an alert from the{" "}
        <Link href={`/alerts/center?farm=${farmId}`} className="font-semibold text-[#24684d] underline">
          Alert center
        </Link>{" "}
        to view its full timeline and delivery history.
      </div>
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#e2ebe3] bg-white p-8 text-center text-sm text-[#657a70]">
        Loading alert details...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="rounded-2xl border border-[#fecaca] bg-[#fef2f2] p-6 text-sm text-[#991b1b]">
        {error || "Alert not found."}
      </div>
    );
  }

  const handleAction = async (kind: "ack" | "resolve") => {
    try {
      if (kind === "ack") {
        await acknowledgeAlert(farmId, detail.id, notes || undefined);
      } else {
        await resolveAlert(farmId, detail.id, notes || undefined);
      }
      setNotes("");
      setRefreshTick((t) => t + 1);
    } catch {
      setError("Could not update alert status.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#e2ebe3] bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${priorityBadgeClass(detail.priority)}`}>
            {detail.priority}
          </span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(detail.status)}`}>
            {detail.status}
          </span>
          <span className="rounded-full bg-[#f3f6f3] px-2.5 py-0.5 text-xs font-medium text-[#34483e]">
            Occurrences: {detail.occurrenceCount}
          </span>
          {detail.escalatedAt && (
            <span className="rounded-full bg-[#fee2e2] px-2.5 py-0.5 text-xs font-semibold text-[#991b1b]">
              Escalated at {fmtDate(detail.escalatedAt)}
            </span>
          )}
        </div>

        <h2 className="mt-3 text-lg font-bold text-[#173d30]">{detail.title}</h2>
        <p className="mt-1 text-sm text-[#34483e]">{detail.description}</p>
        <div className="mt-3 rounded-xl bg-[#e5f2e8] p-3 text-xs font-medium text-[#173d30]">
          Recommended inspection action: {detail.recommendedAction}
        </div>

        <div className="mt-4 grid gap-3 text-xs text-[#657a70] sm:grid-cols-3">
          <div>Assigned recipient: <strong className="text-[#173d30]">{detail.assignedUserName || "Unassigned"}</strong></div>
          <div>Escalation target: <strong className="text-[#173d30]">{detail.escalationTargetName || "None"}</strong></div>
          <div>Escalation due: <strong className="text-[#173d30]">{fmtDate(detail.escalationDueAt)}</strong></div>
        </div>

        {detail.status !== "Resolved" && (
          <div className="mt-4 flex flex-col gap-2 border-t border-[#e2ebe3] pt-4 sm:flex-row">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Record inspection or farm action notes..."
              className="flex-1 rounded-lg border border-[#d6e3d8] px-3 py-2 text-xs text-[#173d30]"
            />
            {detail.status === "Open" && (
              <button
                type="button"
                onClick={() => void handleAction("ack")}
                className="rounded-lg border border-[#24684d] px-4 py-2 text-xs font-semibold text-[#24684d] hover:bg-[#e5f2e8]"
              >
                Acknowledge
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleAction("resolve")}
              className="rounded-lg bg-[#24684d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c523c]"
            >
              Resolve
            </button>
          </div>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#e2ebe3] bg-white p-5">
          <h3 className="text-sm font-bold text-[#173d30]">
            Grouped event history ({detail.events.length})
          </h3>
          <div className="mt-3 space-y-2">
            {detail.events.map((ev) => (
              <div key={ev.id} className="rounded-xl bg-[#f3f6f3] p-3 text-xs">
                <p className="font-semibold text-[#173d30]">{ev.summary}</p>
                <p className="mt-0.5 text-[11px] text-[#657a70]">
                  {ev.sourceModule} • {fmtDate(ev.occurredAt)}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#e2ebe3] bg-white p-5">
          <h3 className="text-sm font-bold text-[#173d30]">
            Lifecycle & notification deliveries
          </h3>
          <div className="mt-3 space-y-2">
            {detail.actions.map((ac) => (
              <div key={ac.id} className="rounded-xl border border-[#e2ebe3] p-3 text-xs">
                <p className="font-semibold text-[#173d30]">
                  {ac.actionType} — {ac.actorName}
                </p>
                <p className="text-[#34483e]">{ac.notes}</p>
                <p className="text-[11px] text-[#657a70]">{fmtDate(ac.createdAt)}</p>
              </div>
            ))}
            {detail.deliveries.map((d) => (
              <div key={d.id} className="rounded-xl bg-[#f3f6f3] p-3 text-xs">
                <p className="font-semibold text-[#173d30]">
                  {d.channel.toUpperCase()} via {d.provider} ({d.status})
                  {d.isMock ? " • Mock provider" : ""}
                </p>
                <p className="text-[11px] text-[#657a70]">
                  Recipient: {d.recipientPhoneMasked || "In-App"} • Attempts: {d.attemptCount}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function EscalationSettingsView({
  farmId,
  isOwner,
}: {
  farmId: string;
  isOwner: boolean;
}) {
  const [policy, setPolicy] = useState<AlertPolicy | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getAlertPolicy(farmId)
      .then(setPolicy)
      .catch(() => setError("Could not load escalation policy."));
  }, [farmId]);

  if (!policy) {
    return (
      <div className="rounded-2xl border border-[#e2ebe3] bg-white p-6 text-sm text-[#657a70]">
        {error || "Loading escalation settings..."}
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const updated = await updateAlertPolicy(farmId, policy);
      setPolicy(updated);
      setSavedMsg("Escalation policy saved and recorded in the farm audit log.");
    } catch {
      setError("Could not save escalation policy.");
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
          Manager-to-Owner escalation & grouping rules
        </h2>
        <p className="text-xs text-[#657a70]">
          Unacknowledged priority alerts notify the assigned Farm Manager first, then escalate
          automatically to the Farm Owner after the configured interval.
        </p>
      </div>

      {savedMsg && (
        <div className="rounded-xl bg-[#e5f2e8] px-4 py-2 text-xs font-medium text-[#173d30]">
          {savedMsg}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-[#fef2f2] px-4 py-2 text-xs font-medium text-[#991b1b]">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-[#173d30]">
          <span>Grouping window (minutes)</span>
          <input
            type="number"
            min={5}
            max={1440}
            disabled={!isOwner}
            value={policy.groupingWindowMinutes}
            onChange={(e) =>
              setPolicy({ ...policy, groupingWindowMinutes: Number(e.target.value) })
            }
            className="w-full rounded-lg border border-[#d6e3d8] px-3 py-2 text-sm"
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-[#173d30]">
          <span>Post-resolution cooldown (minutes)</span>
          <input
            type="number"
            min={1}
            max={1440}
            disabled={!isOwner}
            value={policy.cooldownMinutes}
            onChange={(e) =>
              setPolicy({ ...policy, cooldownMinutes: Number(e.target.value) })
            }
            className="w-full rounded-lg border border-[#d6e3d8] px-3 py-2 text-sm"
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-[#173d30]">
          <span>Escalate Critical alerts after (minutes)</span>
          <input
            type="number"
            min={1}
            max={240}
            disabled={!isOwner}
            value={policy.escalateCriticalMinutes}
            onChange={(e) =>
              setPolicy({ ...policy, escalateCriticalMinutes: Number(e.target.value) })
            }
            className="w-full rounded-lg border border-[#d6e3d8] px-3 py-2 text-sm"
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-[#173d30]">
          <span>Escalate High alerts after (minutes)</span>
          <input
            type="number"
            min={1}
            max={480}
            disabled={!isOwner}
            value={policy.escalateHighMinutes}
            onChange={(e) =>
              setPolicy({ ...policy, escalateHighMinutes: Number(e.target.value) })
            }
            className="w-full rounded-lg border border-[#d6e3d8] px-3 py-2 text-sm"
          />
        </label>
      </div>

      <label className="flex items-center gap-2 text-xs text-[#34483e]">
        <input
          type="checkbox"
          disabled={!isOwner}
          checked={policy.autoEscalateIfNoManager}
          onChange={(e) =>
            setPolicy({ ...policy, autoEscalateIfNoManager: e.target.checked })
          }
        />
        Notify Farm Owner directly when no eligible Farm Manager is assigned
      </label>

      {isOwner ? (
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[#24684d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c523c] disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save escalation settings"}
        </button>
      ) : (
        <p className="text-xs text-[#657a70]">
          Only the Farm Owner can modify escalation policies.
        </p>
      )}
    </form>
  );
}

export function NotificationPreferencesView({ farmId }: { farmId: string }) {
  const [pref, setPref] = useState<NotificationPreference | null>(null);
  const [phoneInput, setPhoneInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getNotificationPreferences(farmId)
      .then(setPref)
      .catch(() => setError("Could not load notification preferences."));
  }, [farmId]);

  if (!pref) {
    return (
      <div className="rounded-2xl border border-[#e2ebe3] bg-white p-6 text-sm text-[#657a70]">
        {error || "Loading notification preferences..."}
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        inAppEnabled: pref.inAppEnabled,
        smsEnabled: pref.smsEnabled,
        whatsappEnabled: pref.whatsappEnabled,
        phoneVerified: pref.phoneVerified,
        minPriority: pref.minPriority,
        consentGranted: pref.consentGranted,
        optOut: !pref.consentGranted,
      };
      if (phoneInput.trim()) payload.phoneE164 = phoneInput.trim();
      const updated = await updateNotificationPreferences(farmId, payload);
      setPref(updated);
      setPhoneInput("");
      setMessage("Notification preferences updated.");
    } catch {
      setError("Check that the phone number is in E.164 format (e.g. +923001234567).");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="space-y-4 rounded-2xl border border-[#e2ebe3] bg-white p-5"
    >
      <div className="rounded-xl bg-[#f3f6f3] p-3 text-xs text-[#34483e]">
        Provider status: SMS is{" "}
        <strong>{pref.providerAvailability.sms.mode.toUpperCase()}</strong> (
        {pref.providerAvailability.sms.provider}) • WhatsApp is{" "}
        <strong>{pref.providerAvailability.whatsapp.mode.toUpperCase()}</strong> (
        {pref.providerAvailability.whatsapp.provider}). Mock deliveries are clearly
        labeled and never sent to external recipients.
      </div>

      {message && (
        <div className="rounded-xl bg-[#e5f2e8] px-4 py-2 text-xs font-medium text-[#173d30]">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-[#fef2f2] px-4 py-2 text-xs font-medium text-[#991b1b]">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-[#173d30]">
          <span>
            Recipient phone (E.164){" "}
            {pref.phoneMasked ? `— Current: ${pref.phoneMasked}` : ""}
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
          <span>Minimum alert priority</span>
          <select
            value={pref.minPriority}
            onChange={(e) =>
              setPref({
                ...pref,
                minPriority: e.target.value as NotificationPreference["minPriority"],
              })
            }
            className="w-full rounded-lg border border-[#d6e3d8] px-3 py-2 text-sm"
          >
            <option value="Low">Low and above</option>
            <option value="Medium">Medium and above</option>
            <option value="High">High and Critical</option>
            <option value="Critical">Critical only</option>
          </select>
        </label>
      </div>

      <div className="space-y-2 text-xs text-[#34483e]">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={pref.inAppEnabled}
            onChange={(e) => setPref({ ...pref, inAppEnabled: e.target.checked })}
          />
          In-app alert notifications
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={pref.smsEnabled}
            onChange={(e) => setPref({ ...pref, smsEnabled: e.target.checked })}
          />
          SMS alerts for priority incidents
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={pref.whatsappEnabled}
            onChange={(e) => setPref({ ...pref, whatsappEnabled: e.target.checked })}
          />
          WhatsApp Business alerts
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={pref.phoneVerified}
            onChange={(e) => setPref({ ...pref, phoneVerified: e.target.checked })}
          />
          Confirm phone number is verified for farm notifications
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={pref.consentGranted}
            onChange={(e) => setPref({ ...pref, consentGranted: e.target.checked })}
          />
          I consent to receive automated farm alerts on this phone (uncheck to opt out)
        </label>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="rounded-lg bg-[#24684d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c523c] disabled:opacity-60"
      >
        {saving ? "Saving..." : "Save notification preferences"}
      </button>
    </form>
  );
}

export function DeliveryHistoryView({ farmId }: { farmId: string }) {
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([]);
  const [avail, setAvail] = useState<ProviderAvailability | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void listNotificationDeliveries(farmId)
      .then((res) => {
        setDeliveries(res.deliveries);
        setAvail(res.providerAvailability);
      })
      .finally(() => setLoading(false));
  }, [farmId]);

  return (
    <div className="space-y-4">
      {avail && (
        <div className="rounded-xl border border-[#e2ebe3] bg-white p-4 text-xs text-[#34483e]">
          Active delivery adapters: In-App (<strong>native</strong>) • SMS (
          <strong>{avail.sms.mode}</strong>) • WhatsApp (
          <strong>{avail.whatsapp.mode}</strong>).
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-[#e2ebe3] bg-white">
        {loading ? (
          <p className="p-6 text-center text-sm text-[#657a70]">Loading deliveries...</p>
        ) : deliveries.length === 0 ? (
          <p className="p-6 text-center text-sm text-[#657a70]">
            No notification deliveries have been recorded for this farm yet.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e2ebe3] bg-[#f3f6f3] text-[#173d30]">
              <tr>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Recipient</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Attempts</th>
                <th className="px-4 py-3">Sent / Read</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2ebe3]">
              {deliveries.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3 font-semibold uppercase text-[#173d30]">
                    {d.channel}
                  </td>
                  <td className="px-4 py-3 text-[#34483e]">
                    {d.recipientName || "Farm member"}{" "}
                    {d.recipientPhoneMasked ? `(${d.recipientPhoneMasked})` : ""}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-[#e5f2e8] px-2 py-0.5 font-semibold text-[#173d30]">
                      {d.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#34483e]">
                    {d.provider}
                    {d.isMock && (
                      <span className="ml-1.5 rounded bg-[#f3e8ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#6b21a8]">
                        Mock
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[#34483e]">{d.attemptCount}</td>
                  <td className="px-4 py-3 text-[#657a70]">
                    {fmtDate(d.readAt || d.deliveredAt || d.sentAt || d.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
