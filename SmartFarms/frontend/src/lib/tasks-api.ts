import { api } from "@/lib/api";

export type TaskFrequency = "daily" | "weekly" | "one_time";
export type TaskPriority = "low" | "medium" | "high";
export type TaskOccurrenceStatus = "pending" | "completed" | "overdue";
export type TaskActivityAction =
  | "created"
  | "updated"
  | "deactivated"
  | "reactivated"
  | "checked"
  | "unchecked";

export interface TaskSummaryMetrics {
  totalCurrent: number;
  completed: number;
  pending: number;
  overdue: number;
  completionPercentage: number;
}

export interface SerializedTaskItem {
  id: string;
  farmId: string;
  farmName: string;
  shedId: string | null;
  shedName: string | null;
  workerId: string;
  workerName: string;
  title: string;
  description: string | null;
  frequency: TaskFrequency;
  priority: TaskPriority;
  startDate: string;
  scheduledTime: string;
  dueDate: string | null;
  timezone: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  currentOccurrence: {
    id: string;
    cycleKey: string;
    cycleLabel: string;
    scheduledDate: string;
    scheduledAt: string;
    dueAt: string;
    isCompleted: boolean;
    completedAt: string | null;
    status: TaskOccurrenceStatus;
  } | null;
}

export interface SerializedHistoricalOccurrence {
  id: string;
  taskId: string;
  taskTitle: string;
  frequency: TaskFrequency;
  priority: TaskPriority;
  cycleKey: string;
  cycleLabel: string;
  scheduledDate: string;
  scheduledAt: string;
  dueAt: string;
  isCompleted: boolean;
  completedAt: string | null;
  status: TaskOccurrenceStatus;
}

export interface SerializedActivityLog {
  id: string;
  taskId: string;
  taskTitle: string;
  occurrenceId: string | null;
  workerId: string;
  workerName: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  action: TaskActivityAction;
  cycleKey: string | null;
  cycleLabel: string | null;
  scheduledAt: string | null;
  actionAt: string;
  details: Record<string, unknown> | null;
}

export interface WorkerTasksWorkspaceData {
  worker: {
    id: string;
    name: string;
    username: string;
    farmId: string;
    farmName: string;
    isActive: boolean;
  };
  timezone: string;
  summary: TaskSummaryMetrics;
  currentTasks: SerializedTaskItem[];
  inactiveTasks: SerializedTaskItem[];
  historicalOccurrences: SerializedHistoricalOccurrence[];
  activityHistory: SerializedActivityLog[];
  sheds: Array<{ id: string; name: string; isActive: boolean }>;
}

export interface MyTasksData {
  farmId: string;
  farmName: string;
  workerId: string;
  workerName: string;
  timezone: string;
  summary: TaskSummaryMetrics;
  tasks: SerializedTaskItem[];
}

export interface CreateWorkerTaskPayload {
  title: string;
  description?: string | null;
  shedId?: string | null;
  frequency: TaskFrequency;
  startDate: string;
  scheduledTime: string;
  dueDate?: string | null;
  priority: TaskPriority;
}

export interface UpdateWorkerTaskPayload {
  title?: string;
  description?: string | null;
  shedId?: string | null;
  frequency?: TaskFrequency;
  startDate?: string;
  scheduledTime?: string;
  dueDate?: string | null;
  priority?: TaskPriority;
  isActive?: boolean;
}

export async function fetchWorkerTasks(
  farmId: string,
  workerId: string,
  filters?: {
    status?: string;
    priority?: string;
    frequency?: string;
    date?: string;
  },
): Promise<WorkerTasksWorkspaceData> {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== "all") {
    params.set("status", filters.status);
  }
  if (filters?.priority && filters.priority !== "all") {
    params.set("priority", filters.priority);
  }
  if (filters?.frequency && filters.frequency !== "all") {
    params.set("frequency", filters.frequency);
  }
  if (filters?.date) {
    params.set("date", filters.date);
  }
  const qs = params.toString();
  const { data } = await api.get<WorkerTasksWorkspaceData>(
    `/api/v1/farms/${farmId}/workers/${workerId}/tasks${qs ? `?${qs}` : ""}`,
  );
  return data;
}

export async function createWorkerTask(
  farmId: string,
  workerId: string,
  payload: CreateWorkerTaskPayload,
): Promise<SerializedTaskItem> {
  const { data } = await api.post<SerializedTaskItem>(
    `/api/v1/farms/${farmId}/workers/${workerId}/tasks`,
    payload,
  );
  return data;
}

export async function updateWorkerTask(
  farmId: string,
  taskId: string,
  payload: UpdateWorkerTaskPayload,
): Promise<SerializedTaskItem> {
  const { data } = await api.patch<SerializedTaskItem>(
    `/api/v1/farms/${farmId}/tasks/${taskId}`,
    payload,
  );
  return data;
}

export async function deactivateWorkerTask(
  farmId: string,
  taskId: string,
): Promise<{ id: string; isActive: boolean }> {
  const { data } = await api.delete<{ id: string; isActive: boolean }>(
    `/api/v1/farms/${farmId}/tasks/${taskId}`,
  );
  return data;
}

export async function fetchMyTasks(farmId: string): Promise<MyTasksData> {
  const { data } = await api.get<MyTasksData>(
    `/api/v1/farms/${farmId}/my-tasks`,
  );
  return data;
}

export async function toggleMyTaskOccurrence(
  farmId: string,
  occurrenceId: string,
  completed: boolean,
): Promise<{
  occurrenceId: string;
  taskId: string;
  isCompleted: boolean;
  completedAt: string | null;
  status: TaskOccurrenceStatus;
  actionAt: string;
}> {
  const { data } = await api.post<{
    occurrenceId: string;
    taskId: string;
    isCompleted: boolean;
    completedAt: string | null;
    status: TaskOccurrenceStatus;
    actionAt: string;
  }>(`/api/v1/farms/${farmId}/my-tasks/${occurrenceId}/toggle`, {
    completed,
  });
  return data;
}

export function formatKarachiDateTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-PK", {
      timeZone: "Asia/Karachi",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatScheduledTime12h(time24: string): string {
  const parts = time24.split(":");
  if (parts.length !== 2) return time24;
  const h = Number(parts[0]);
  const m = parts[1];
  if (!Number.isFinite(h)) return time24;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export function formatFrequencyLabel(freq: TaskFrequency): string {
  if (freq === "daily") return "Daily";
  if (freq === "weekly") return "Weekly";
  return "One-Time";
}

export function getTodayKarachiDate(): string {
  const now = new Date();
  const pkt = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  const y = pkt.getUTCFullYear();
  const m = String(pkt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(pkt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
