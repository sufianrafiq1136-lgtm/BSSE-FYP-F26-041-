"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  History,
  Plus,
  Power,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import {
  deactivateWorkerTask,
  fetchWorkerTasks,
  formatFrequencyLabel,
  formatKarachiDateTime,
  formatScheduledTime12h,
  updateWorkerTask,
  type SerializedTaskItem,
  type TaskOccurrenceStatus,
  type TaskPriority,
} from "@/lib/tasks-api";
import { AddEditTaskModal } from "./add-edit-task-modal";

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

function formatActionBadge(action: string): { label: string; cls: string } {
  switch (action) {
    case "checked":
      return { label: "Completed", cls: "bg-[#e5f2e8] text-[#173d30]" };
    case "unchecked":
      return { label: "Unchecked", cls: "bg-[#fef3c7] text-[#b45309]" };
    case "created":
      return { label: "Assigned", cls: "bg-[#e0f2fe] text-[#0369a1]" };
    case "updated":
      return { label: "Edited", cls: "bg-[#e0e7ff] text-[#4338ca]" };
    case "deactivated":
      return { label: "Deactivated", cls: "bg-[#f3f4f6] text-[#4b5563]" };
    case "reactivated":
      return { label: "Reactivated", cls: "bg-[#d1fae5] text-[#047857]" };
    default:
      return { label: action, cls: "bg-[#f3f6f3] text-[#34483e]" };
  }
}

function WorkerTasksInner({ role }: { role: "owner" | "manager" }) {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const farmId = searchParams.get("farm") ?? "";
  const workerId = searchParams.get("worker") ?? "";

  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [frequencyFilter, setFrequencyFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [historyTab, setHistoryTab] = useState<"activity" | "cycles">("activity");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<SerializedTaskItem | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const teamHref = `/dashboard/${role}/team`;

  const tasksQuery = useQuery({
    queryKey: [
      "worker-tasks",
      farmId,
      workerId,
      statusFilter,
      priorityFilter,
      frequencyFilter,
      dateFilter,
    ],
    enabled: Boolean(farmId && workerId),
    queryFn: () =>
      fetchWorkerTasks(farmId, workerId, {
        status: statusFilter,
        priority: priorityFilter,
        frequency: frequencyFilter,
        date: dateFilter || undefined,
      }),
    staleTime: 10_000,
  });

  const refreshTasks = async () => {
    await queryClient.invalidateQueries({
      queryKey: ["worker-tasks", farmId, workerId],
    });
    await tasksQuery.refetch();
  };

  async function handleDeactivate(task: SerializedTaskItem) {
    if (actionBusyId) return;
    setActionBusyId(task.id);
    setFeedback(null);
    try {
      await deactivateWorkerTask(farmId, task.id);
      setFeedback(`"${task.title}" was deactivated. Completion history is preserved.`);
      await refreshTasks();
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleReactivate(task: SerializedTaskItem) {
    if (actionBusyId) return;
    setActionBusyId(task.id);
    setFeedback(null);
    try {
      await updateWorkerTask(farmId, task.id, { isActive: true });
      setFeedback(`"${task.title}" was reactivated.`);
      await refreshTasks();
    } finally {
      setActionBusyId(null);
    }
  }

  const hasActiveFilters =
    statusFilter !== "all" ||
    priorityFilter !== "all" ||
    frequencyFilter !== "all" ||
    Boolean(dateFilter);

  if (!farmId || !workerId) {
    return (
      <AppShell
        eyebrow="WORKER TASK MANAGEMENT"
        pageTitle="Worker Tasks"
        subtitle="Select a worker from Team Management to manage their assigned tasks."
      >
        <section className="sf-card p-6">
          <p className="text-sm text-[#34483e]">
            No worker was specified. Open Team Management and click{" "}
            <strong>Tasks</strong> on a worker&apos;s card.
          </p>
          <Link
            href={teamHref}
            className="sf-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-[8px] px-4 py-2 text-xs"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back to Team Management
          </Link>
        </section>
      </AppShell>
    );
  }

  const data = tasksQuery.data;

  return (
    <AppShell
      eyebrow="WORKER TASK MANAGEMENT"
      pageTitle={data ? `${data.worker.name} — Tasks` : "Worker Tasks"}
      subtitle={
        data
          ? `${data.worker.farmName} • @${data.worker.username} • Operational timezone: ${data.timezone}`
          : "Loading assigned tasks and completion history..."
      }
    >
      <div className="space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={teamHref}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#d6e3d8] bg-white px-3.5 py-2 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back to Team Management
          </Link>

          {data && (
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
              className="sf-btn-primary inline-flex items-center gap-1.5 rounded-[8px] px-4 py-2 text-xs"
            >
              <Plus size={14} aria-hidden="true" />
              Add Task
            </button>
          )}
        </div>

        {feedback && (
          <div
            role="status"
            className="rounded-[10px] border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-2.5 text-xs font-medium text-[#166534]"
          >
            {feedback}
          </div>
        )}

        {tasksQuery.isError && (
          <section role="alert" className="sf-card p-6 text-sm text-[#b91c1c]">
            Could not load tasks for this worker.{" "}
            <button
              type="button"
              onClick={() => void tasksQuery.refetch()}
              className="underline"
            >
              Try again
            </button>
          </section>
        )}

        {tasksQuery.isLoading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="sf-card h-24 animate-pulse p-4" />
            ))}
          </div>
        )}

        {data && (
          <>
            {/* Compact Worker Task Summary */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="sf-card p-4">
                <p className="text-xs font-medium text-[#657a70]">
                  Current Tasks
                </p>
                <p className="mt-1 text-2xl font-bold text-[#173d30]">
                  {data.summary.totalCurrent}
                </p>
              </div>
              <div className="sf-card p-4">
                <p className="text-xs font-medium text-[#657a70]">Completed</p>
                <p className="mt-1 text-2xl font-bold text-[#15803d]">
                  {data.summary.completed}
                </p>
              </div>
              <div className="sf-card p-4">
                <p className="text-xs font-medium text-[#657a70]">Pending</p>
                <p className="mt-1 text-2xl font-bold text-[#b45309]">
                  {data.summary.pending}
                </p>
              </div>
              <div className="sf-card p-4">
                <p className="text-xs font-medium text-[#657a70]">Overdue</p>
                <p className="mt-1 text-2xl font-bold text-[#b91c1c]">
                  {data.summary.overdue}
                </p>
              </div>
              <div className="sf-card col-span-2 p-4 sm:col-span-1">
                <p className="text-xs font-medium text-[#657a70]">
                  Completion Rate
                </p>
                <p className="mt-1 text-2xl font-bold text-[#24684d]">
                  {data.summary.completionPercentage}%
                </p>
              </div>
            </section>

            {/* Filter Bar */}
            <section className="sf-card p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
                    Status
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="h-9 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium text-[#173d30] outline-none focus:border-[#24684d]"
                    >
                      <option value="all">All Statuses</option>
                      <option value="pending">Pending</option>
                      <option value="completed">Completed</option>
                      <option value="overdue">Overdue</option>
                    </select>
                  </label>

                  <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
                    Priority
                    <select
                      value={priorityFilter}
                      onChange={(e) => setPriorityFilter(e.target.value)}
                      className="h-9 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium text-[#173d30] outline-none focus:border-[#24684d]"
                    >
                      <option value="all">All Priorities</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </label>

                  <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
                    Frequency
                    <select
                      value={frequencyFilter}
                      onChange={(e) => setFrequencyFilter(e.target.value)}
                      className="h-9 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium text-[#173d30] outline-none focus:border-[#24684d]"
                    >
                      <option value="all">All Frequencies</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="one_time">One-Time</option>
                    </select>
                  </label>

                  <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
                    Scheduled Date
                    <input
                      type="date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="h-9 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium text-[#173d30] outline-none focus:border-[#24684d]"
                    />
                  </label>
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("all");
                      setPriorityFilter("all");
                      setFrequencyFilter("all");
                      setDateFilter("");
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-semibold text-[#173d30] hover:bg-[#f3f6f3]"
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    Reset Filters
                  </button>
                )}
              </div>
            </section>

            {/* Current Tasks Section */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#173d30]">
                  <ClipboardList size={18} className="text-[#24684d]" aria-hidden="true" />
                  Current Tasks ({data.currentTasks.length})
                </h2>
                <span className="text-xs text-[#657a70]">
                  Daily tasks reset each day • Weekly tasks reset each Monday
                </span>
              </div>

              {data.currentTasks.length === 0 ? (
                <div className="sf-card p-8 text-center">
                  <p className="text-sm font-semibold text-[#173d30]">
                    {hasActiveFilters
                      ? "No current tasks match the selected filters."
                      : `No tasks assigned to ${data.worker.name} yet.`}
                  </p>
                  {!hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(null);
                        setModalOpen(true);
                      }}
                      className="sf-btn-primary mt-3 inline-flex items-center gap-1.5 rounded-[8px] px-4 py-2 text-xs"
                    >
                      <Plus size={14} aria-hidden="true" />
                      Assign First Task
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {data.currentTasks.map((task) => {
                    const occ = task.currentOccurrence;
                    const status: TaskOccurrenceStatus = occ?.status ?? "pending";
                    return (
                      <article
                        key={task.id}
                        className="sf-card flex flex-col justify-between p-5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-base font-bold text-[#173d30]">
                                {task.title}
                              </h3>
                              {task.description && (
                                <p className="mt-1 text-xs text-[#4b6056]">
                                  {task.description}
                                </p>
                              )}
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeClasses(status)}`}
                            >
                              {formatStatusLabel(status)}
                            </span>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${priorityBadgeClasses(task.priority)}`}
                            >
                              {formatPriorityLabel(task.priority)} Priority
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

                          <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#f3f6f3] p-3 text-xs">
                            <div className="flex items-center gap-1.5 text-[#34483e]">
                              <Clock size={13} className="text-[#24684d]" aria-hidden="true" />
                              <span>
                                <strong>{formatScheduledTime12h(task.scheduledTime)}</strong>
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[#34483e]">
                              <Calendar size={13} className="text-[#24684d]" aria-hidden="true" />
                              <span>{occ?.cycleLabel ?? task.startDate}</span>
                            </div>
                            {occ?.completedAt && (
                              <div className="col-span-2 flex items-center gap-1.5 border-t border-[#e2ebe3] pt-2 text-[#15803d]">
                                <CheckCircle2 size={13} aria-hidden="true" />
                                <span>
                                  Completed at{" "}
                                  <strong>
                                    {formatKarachiDateTime(occ.completedAt)}
                                  </strong>
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[#e2ebe3] pt-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTask(task);
                              setModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-[8px] border border-[#d6e3d8] bg-white px-3 py-1.5 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
                          >
                            <Edit3 size={12} aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={actionBusyId === task.id}
                            onClick={() => void handleDeactivate(task)}
                            className="inline-flex items-center gap-1 rounded-[8px] border border-[#fecaca] bg-white px-3 py-1.5 text-xs font-semibold text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50"
                          >
                            <Power size={12} aria-hidden="true" />
                            Deactivate
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Inactive Tasks (if any) */}
            {data.inactiveTasks.length > 0 && (
              <section className="sf-card p-5">
                <details>
                  <summary className="cursor-pointer text-sm font-bold text-[#173d30]">
                    Inactive Tasks ({data.inactiveTasks.length})
                  </summary>
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {data.inactiveTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#e2ebe3] bg-[#f8faf8] p-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-[#34483e]">{task.title}</p>
                          <p className="text-[#657a70]">
                            {formatFrequencyLabel(task.frequency)} •{" "}
                            {formatScheduledTime12h(task.scheduledTime)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={actionBusyId === task.id}
                          onClick={() => void handleReactivate(task)}
                          className="rounded-[8px] border border-[#d6e3d8] bg-white px-3 py-1.5 font-semibold text-[#24684d] hover:bg-[#e5f2e8] disabled:opacity-50"
                        >
                          Reactivate
                        </button>
                      </div>
                    ))}
                  </div>
                </details>
              </section>
            )}

            {/* Historical Records & Completion Activity Log (Separated from Current Tasks) */}
            <section className="sf-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2ebe3] pb-3">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#173d30]">
                  <History size={18} className="text-[#24684d]" aria-hidden="true" />
                  Completion History &amp; Past Cycles
                </h2>
                <div className="inline-flex rounded-[8px] border border-[#d6e3d8] bg-[#f3f6f3] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setHistoryTab("activity")}
                    className={`rounded-[6px] px-3 py-1 font-semibold ${
                      historyTab === "activity"
                        ? "bg-white text-[#173d30] shadow-xs"
                        : "text-[#657a70]"
                    }`}
                  >
                    Activity Log ({data.activityHistory.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryTab("cycles")}
                    className={`rounded-[6px] px-3 py-1 font-semibold ${
                      historyTab === "cycles"
                        ? "bg-white text-[#173d30] shadow-xs"
                        : "text-[#657a70]"
                    }`}
                  >
                    Past Cycles ({data.historicalOccurrences.length})
                  </button>
                </div>
              </div>

              {historyTab === "activity" ? (
                data.activityHistory.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#657a70]">
                    No task activity recorded yet.
                  </p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#e2ebe3] text-[#657a70]">
                          <th className="py-2 pr-3 font-semibold">Task</th>
                          <th className="py-2 pr-3 font-semibold">Action</th>
                          <th className="py-2 pr-3 font-semibold">Cycle</th>
                          <th className="py-2 pr-3 font-semibold">Scheduled</th>
                          <th className="py-2 pr-3 font-semibold">Recorded At</th>
                          <th className="py-2 font-semibold">Actor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef3ef]">
                        {data.activityHistory.map((log) => {
                          const badge = formatActionBadge(log.action);
                          return (
                            <tr key={log.id}>
                              <td className="py-2.5 pr-3 font-semibold text-[#173d30]">
                                {log.taskTitle}
                              </td>
                              <td className="py-2.5 pr-3">
                                <span
                                  className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td className="py-2.5 pr-3 text-[#34483e]">
                                {log.cycleLabel ?? "—"}
                              </td>
                              <td className="py-2.5 pr-3 text-[#657a70]">
                                {formatKarachiDateTime(log.scheduledAt)}
                              </td>
                              <td className="py-2.5 pr-3 font-medium text-[#173d30]">
                                {formatKarachiDateTime(log.actionAt)}
                              </td>
                              <td className="py-2.5 text-[#34483e]">
                                {log.actorName}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : data.historicalOccurrences.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#657a70]">
                  No past recurring cycles yet. Completed daily and weekly cycles
                  will appear here automatically when a new day or week begins.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#e2ebe3] text-[#657a70]">
                        <th className="py-2 pr-3 font-semibold">Task</th>
                        <th className="py-2 pr-3 font-semibold">Cycle</th>
                        <th className="py-2 pr-3 font-semibold">Frequency</th>
                        <th className="py-2 pr-3 font-semibold">Status</th>
                        <th className="py-2 font-semibold">Completed At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef3ef]">
                      {data.historicalOccurrences.map((occ) => (
                        <tr key={occ.id}>
                          <td className="py-2.5 pr-3 font-semibold text-[#173d30]">
                            {occ.taskTitle}
                          </td>
                          <td className="py-2.5 pr-3 text-[#34483e]">
                            {occ.cycleLabel}
                          </td>
                          <td className="py-2.5 pr-3 text-[#34483e]">
                            {formatFrequencyLabel(occ.frequency)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${statusBadgeClasses(occ.status)}`}
                            >
                              {formatStatusLabel(occ.status)}
                            </span>
                          </td>
                          <td className="py-2.5 text-[#34483e]">
                            {formatKarachiDateTime(occ.completedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <AddEditTaskModal
              open={modalOpen}
              farmId={data.worker.farmId}
              farmName={data.worker.farmName}
              workerId={data.worker.id}
              workerName={data.worker.name}
              sheds={data.sheds}
              editingTask={editingTask}
              onClose={() => {
                setModalOpen(false);
                setEditingTask(null);
              }}
              onSaved={async () => {
                setFeedback(
                  editingTask
                    ? "Task updated successfully."
                    : "Task assigned successfully.",
                );
                await refreshTasks();
              }}
            />
          </>
        )}
      </div>
    </AppShell>
  );
}

export function WorkerTasksPage({ role }: { role: "owner" | "manager" }) {
  return (
    <RequireAuth
      allowedRoles={[role === "owner" ? "FARM_OWNER" : "FARM_MANAGER"]}
    >
      <Suspense fallback={null}>
        <WorkerTasksInner role={role} />
      </Suspense>
    </RequireAuth>
  );
}
