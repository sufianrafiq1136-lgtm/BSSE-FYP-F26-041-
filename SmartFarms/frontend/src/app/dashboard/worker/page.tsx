"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Lightbulb,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { DemoNoticeBanner } from "@/components/shared/demo-notice-banner";
import { TILE_TONE_CLASSES } from "@/lib/navigation";
import {
  fetchMyTasks,
  formatFrequencyLabel,
  formatKarachiDateTime,
  formatScheduledTime12h,
  toggleMyTaskOccurrence,
  type TaskOccurrenceStatus,
  type TaskPriority,
} from "@/lib/tasks-api";
import { useAuth } from "@/providers/auth-provider";

function priorityBadgeClasses(priority: TaskPriority): string {
  if (priority === "high") return "bg-[#fee2e2] text-[#b91c1c] border-[#fecaca]";
  if (priority === "medium")
    return "bg-[#fef3c7] text-[#b45309] border-[#fde68a]";
  return "bg-[#dcfce7] text-[#15803d] border-[#bbf7d0]";
}

function statusBadgeClasses(status: TaskOccurrenceStatus): string {
  if (status === "completed") return "bg-[#e5f2e8] text-[#173d30]";
  if (status === "overdue") return "bg-[#fee2e2] text-[#b91c1c]";
  return "bg-[#fef3c7] text-[#92400e]";
}

function formatStatusLabel(status: TaskOccurrenceStatus): string {
  if (status === "completed") return "Completed";
  if (status === "overdue") return "Overdue";
  return "Pending";
}

function formatPriorityLabel(priority: TaskPriority): string {
  if (priority === "high") return "High";
  if (priority === "medium") return "Medium";
  return "Low";
}

function FarmWorkerDashboardContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const initialTab = searchParams.get("tab") === "overview" ? "overview" : "tasks";
  const [activeTab, setActiveTab] = useState<"tasks" | "overview">(initialTab);
  const [demoLightOn, setDemoLightOn] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const workerFarmId =
    user?.boundFarmId ??
    user?.memberships.find((m) => m.role === "FARM_WORKER")?.farmId ??
    "";

  const myTasksQuery = useQuery({
    queryKey: ["worker-my-tasks", workerFarmId],
    enabled: Boolean(workerFarmId),
    queryFn: () => fetchMyTasks(workerFarmId),
    staleTime: 10_000,
  });

  async function handleToggle(occurrenceId: string, nextCompleted: boolean) {
    if (!workerFarmId || togglingId) return;
    setTogglingId(occurrenceId);
    setToggleError(null);
    try {
      await toggleMyTaskOccurrence(workerFarmId, occurrenceId, nextCompleted);
      await queryClient.invalidateQueries({
        queryKey: ["worker-my-tasks", workerFarmId],
      });
      await myTasksQuery.refetch();
    } catch {
      setToggleError("Could not update task status. Please try again.");
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <AppShell
      eyebrow="CONTROLLER / WORKER WORKSPACE"
      pageTitle={activeTab === "tasks" ? "My Tasks" : "Controller Overview"}
      subtitle="Smart Farms • Verified on-site controller workspace"
    >
      <div className="space-y-6">
        {/* Clean Worker Tab Switcher */}
        <div className="inline-flex rounded-[10px] border border-[#d6e3d8] bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab("tasks")}
            className={`inline-flex items-center gap-1.5 rounded-[8px] px-4 py-2 text-xs font-bold transition ${
              activeTab === "tasks"
                ? "bg-[#24684d] text-white"
                : "text-[#34483e] hover:bg-[#f3f6f3]"
            }`}
          >
            <ClipboardList size={14} aria-hidden="true" />
            My Tasks
            {myTasksQuery.data && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  activeTab === "tasks"
                    ? "bg-white/20 text-white"
                    : "bg-[#e5f2e8] text-[#173d30]"
                }`}
              >
                {myTasksQuery.data.summary.totalCurrent}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`inline-flex items-center gap-1.5 rounded-[8px] px-4 py-2 text-xs font-bold transition ${
              activeTab === "overview"
                ? "bg-[#24684d] text-white"
                : "text-[#34483e] hover:bg-[#f3f6f3]"
            }`}
          >
            <Lightbulb size={14} aria-hidden="true" />
            Controller Overview
          </button>
        </div>

        {activeTab === "tasks" ? (
          <div className="space-y-5">
            {toggleError && (
              <div
                role="alert"
                className="rounded-[10px] border border-[#fecaca] bg-[#fef2f2] px-4 py-2.5 text-xs font-medium text-[#b91c1c]"
              >
                {toggleError}
              </div>
            )}

            {myTasksQuery.isLoading && (
              <div className="space-y-3">
                <div className="sf-card h-24 animate-pulse p-4" />
                <div className="sf-card h-32 animate-pulse p-4" />
              </div>
            )}

            {myTasksQuery.isError && (
              <section role="alert" className="sf-card p-6 text-sm text-[#b91c1c]">
                Could not load your assigned tasks.{" "}
                <button
                  type="button"
                  onClick={() => void myTasksQuery.refetch()}
                  className="underline"
                >
                  Try again
                </button>
              </section>
            )}

            {myTasksQuery.data && (
              <>
                <section className="sf-summary-banner p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[#173d30]">
                        {myTasksQuery.data.farmName} — Daily &amp; Assigned Tasks
                      </h2>
                      <p className="text-xs text-[#34483e]">
                        Check off each task as you finish it. Completion time is
                        recorded automatically.
                      </p>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#24684d]">
                      {myTasksQuery.data.summary.completionPercentage}% Completed
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-white/80 p-3">
                      <p className="text-[11px] font-medium text-[#657a70]">
                        Total Tasks
                      </p>
                      <p className="text-xl font-bold text-[#173d30]">
                        {myTasksQuery.data.summary.totalCurrent}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/80 p-3">
                      <p className="text-[11px] font-medium text-[#657a70]">
                        Completed
                      </p>
                      <p className="text-xl font-bold text-[#15803d]">
                        {myTasksQuery.data.summary.completed}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/80 p-3">
                      <p className="text-[11px] font-medium text-[#657a70]">
                        Pending
                      </p>
                      <p className="text-xl font-bold text-[#b45309]">
                        {myTasksQuery.data.summary.pending}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/80 p-3">
                      <p className="text-[11px] font-medium text-[#657a70]">
                        Overdue
                      </p>
                      <p className="text-xl font-bold text-[#b91c1c]">
                        {myTasksQuery.data.summary.overdue}
                      </p>
                    </div>
                  </div>
                </section>

                {myTasksQuery.data.tasks.length === 0 ? (
                  <section className="sf-card p-8 text-center">
                    <p className="text-sm font-semibold text-[#173d30]">
                      No tasks assigned to you right now.
                    </p>
                    <p className="mt-1 text-xs text-[#657a70]">
                      Tasks assigned by your Farm Owner or Manager will appear
                      here automatically.
                    </p>
                  </section>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {myTasksQuery.data.tasks.map((task) => {
                      const occ = task.currentOccurrence;
                      if (!occ) return null;
                      const busy = togglingId === occ.id;
                      return (
                        <article
                          key={task.id}
                          className={`sf-card p-5 transition ${
                            occ.isCompleted
                              ? "border-[#bbf7d0] bg-[#f8fdf9]"
                              : ""
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              aria-label={`Mark ${task.title} as ${
                                occ.isCompleted ? "pending" : "completed"
                              }`}
                              checked={occ.isCompleted}
                              disabled={busy}
                              onChange={(e) =>
                                void handleToggle(occ.id, e.target.checked)
                              }
                              className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-[#24684d] disabled:opacity-50"
                            />

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <h3
                                  className={`text-base font-bold ${
                                    occ.isCompleted
                                      ? "text-[#4b6056] line-through"
                                      : "text-[#173d30]"
                                  }`}
                                >
                                  {task.title}
                                </h3>
                                <span
                                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeClasses(occ.status)}`}
                                >
                                  {formatStatusLabel(occ.status)}
                                </span>
                              </div>

                              {task.description && (
                                <p className="mt-1 text-xs text-[#4b6056]">
                                  {task.description}
                                </p>
                              )}

                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${priorityBadgeClasses(task.priority)}`}
                                >
                                  {formatPriorityLabel(task.priority)}
                                </span>
                                <span className="rounded-full bg-[#e5f2e8] px-2.5 py-0.5 text-[11px] font-semibold text-[#173d30]">
                                  {formatFrequencyLabel(task.frequency)}
                                </span>
                                {task.shedName && (
                                  <span className="rounded-full bg-[#f3f6f3] px-2.5 py-0.5 text-[11px] font-medium text-[#34483e]">
                                    {task.shedName}
                                  </span>
                                )}
                              </div>

                              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#34483e]">
                                <span className="inline-flex items-center gap-1">
                                  <Clock
                                    size={12}
                                    className="text-[#24684d]"
                                    aria-hidden="true"
                                  />
                                  {formatScheduledTime12h(task.scheduledTime)}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Calendar
                                    size={12}
                                    className="text-[#24684d]"
                                    aria-hidden="true"
                                  />
                                  {occ.cycleLabel}
                                </span>
                              </div>

                              {occ.completedAt && (
                                <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#15803d]">
                                  <CheckCircle2 size={13} aria-hidden="true" />
                                  Completed:{" "}
                                  {formatKarachiDateTime(occ.completedAt)}
                                </p>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            <DemoNoticeBanner
              title="Verified on-site controller only • Demonstration preview"
              description="Use the on-site controller to sign in. The lighting preview does not operate shed equipment."
            />

            <section className="sf-summary-banner p-6">
              <h2 className="text-base font-bold text-[#173d30]">
                Verified controller terminal status
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <p className="text-2xl font-bold text-[#173d30]">
                    {demoLightOn ? "Lights ON" : "Lights OFF"}
                  </p>
                  <p className="mt-0.5 text-xs text-[#34483e]">
                    Authorized action (Demo preview)
                  </p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#173d30]">
                    Controller
                  </p>
                  <p className="mt-0.5 text-xs text-[#34483e]">
                    On-site access
                  </p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#173d30]">Locked</p>
                  <p className="mt-0.5 text-xs text-[#34483e]">
                    Thresholds &amp; financials denied
                  </p>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <section id="lighting" className="sf-card p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.amber}`}
                    >
                      <Lightbulb size={20} aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-sm font-bold text-[#173d30]">
                        Shed lighting control
                      </h2>
                      <p className="text-xs text-[#657a70]">Lighting preview</p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      demoLightOn
                        ? "bg-[#e5f2e8] text-[#24684d]"
                        : "bg-[#f3f6f3] text-[#657a70]"
                    }`}
                  >
                    {demoLightOn ? "ON (Demo)" : "OFF (Demo)"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setDemoLightOn((prev) => !prev)}
                  className="sf-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-[8px] px-4 py-2.5 text-sm"
                >
                  <Lightbulb size={16} aria-hidden="true" />
                  {demoLightOn
                    ? "Switch lights off (Demo)"
                    : "Switch lights on (Demo)"}
                </button>
              </section>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function FarmWorkerDashboardPage() {
  return (
    <RequireAuth allowedRoles={["FARM_WORKER"]}>
      <Suspense fallback={null}>
        <FarmWorkerDashboardContent />
      </Suspense>
    </RequireAuth>
  );
}
