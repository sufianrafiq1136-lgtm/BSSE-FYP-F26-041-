"use client";

import axios from "axios";
import { ClipboardCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  createWorkerTask,
  getTodayKarachiDate,
  updateWorkerTask,
  type SerializedTaskItem,
  type TaskFrequency,
  type TaskPriority,
} from "@/lib/tasks-api";

interface AddEditTaskModalProps {
  open: boolean;
  farmId: string;
  farmName: string;
  workerId: string;
  workerName: string;
  sheds: Array<{ id: string; name: string; isActive: boolean }>;
  editingTask: SerializedTaskItem | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

interface FieldErrors {
  title?: string;
  startDate?: string;
  scheduledTime?: string;
  dueDate?: string;
}

function extractApiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const msg = error.response?.data?.message;
    if (Array.isArray(msg)) return msg.join(". ");
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return "Could not save task. Please verify the entered details.";
}

export function AddEditTaskModal(props: AddEditTaskModalProps) {
  if (!props.open) return null;
  return (
    <AddEditTaskModalInner
      key={props.editingTask?.id ?? "new"}
      {...props}
    />
  );
}

function AddEditTaskModalInner({
  farmId,
  farmName,
  workerId,
  workerName,
  sheds,
  editingTask,
  onClose,
  onSaved,
}: AddEditTaskModalProps) {
  const isEdit = Boolean(editingTask);
  const [title, setTitle] = useState(editingTask?.title ?? "");
  const [description, setDescription] = useState(
    editingTask?.description ?? "",
  );
  const [shedId, setShedId] = useState(editingTask?.shedId ?? "");
  const [frequency, setFrequency] = useState<TaskFrequency>(
    editingTask?.frequency ?? "daily",
  );
  const [startDate, setStartDate] = useState(
    editingTask?.startDate ?? getTodayKarachiDate(),
  );
  const [scheduledTime, setScheduledTime] = useState(
    editingTask?.scheduledTime ?? "08:00",
  );
  const [dueDate, setDueDate] = useState(editingTask?.dueDate ?? "");
  const [priority, setPriority] = useState<TaskPriority>(
    editingTask?.priority ?? "medium",
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => titleInputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submitting, onClose]);

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (title.trim().length < 2) {
      next.title = "Task title is required (at least 2 characters).";
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      next.startDate = "Please select a valid start date.";
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(scheduledTime)) {
      next.scheduledTime = "Please enter a valid scheduled time.";
    }
    if (dueDate && dueDate < startDate) {
      next.dueDate = "Due date cannot be earlier than the start date.";
    }
    return next;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFormError("");

    const validation = validate();
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        shedId: shedId || null,
        frequency,
        startDate,
        scheduledTime,
        dueDate: dueDate || null,
        priority,
      };
      if (editingTask) {
        await updateWorkerTask(farmId, editingTask.id, payload);
      } else {
        await createWorkerTask(farmId, workerId, payload);
      }
      await onSaved();
      onClose();
    } catch (error) {
      setFormError(extractApiError(error));
    } finally {
      setSubmitting(false);
    }
  }

  const inputClasses = (hasErr?: string) =>
    `h-10 w-full rounded-[8px] border bg-white px-3 text-sm text-[#173d30] outline-none transition ${
      hasErr
        ? "border-[#dc2626] ring-1 ring-[#dc2626]/20 focus:border-[#dc2626]"
        : "border-[#d6e3d8] focus:border-[#24684d]"
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f261d]/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[16px] border border-[#dce6de] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#e2ebe3] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-[#e5f2e8] text-[#24684d]">
              <ClipboardCheck size={20} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="task-modal-title"
                className="text-base font-bold text-[#173d30]"
              >
                {isEdit ? "Edit Worker Task" : "Assign New Task"}
              </h2>
              <p className="text-xs text-[#657a70]">
                {isEdit
                  ? "Update schedule, priority, or details for this worker."
                  : "Schedule a daily, weekly, or one-time task (Asia/Karachi time)."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
            className="grid h-8 w-8 place-items-center rounded-lg text-[#657a70] hover:bg-[#f3f6f3] hover:text-[#173d30] disabled:opacity-50"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6" noValidate>
          {formError && (
            <div
              role="alert"
              className="rounded-[10px] border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]"
            >
              {formError}
            </div>
          )}

          {/* Auto-selected Assigned Worker & Farm */}
          <div className="grid grid-cols-1 gap-3 rounded-xl bg-[#f3f6f3] p-3 text-xs sm:grid-cols-2">
            <div>
              <span className="font-medium text-[#657a70]">Assigned Worker</span>
              <p className="mt-0.5 font-bold text-[#173d30]">{workerName}</p>
            </div>
            <div>
              <span className="font-medium text-[#657a70]">Farm</span>
              <p className="mt-0.5 font-bold text-[#173d30]">{farmName}</p>
            </div>
          </div>

          <div>
            <label
              htmlFor="task-title"
              className="mb-1 block text-xs font-semibold text-[#173d30]"
            >
              Task Title <span className="text-[#dc2626]">*</span>
            </label>
            <input
              ref={titleInputRef}
              id="task-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((p) => ({ ...p, title: undefined }));
              }}
              placeholder="e.g. Check water supply"
              className={inputClasses(errors.title)}
              disabled={submitting}
            />
            {errors.title && (
              <p className="mt-1 text-xs font-medium text-[#dc2626]">
                {errors.title}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="task-description"
              className="mb-1 block text-xs font-semibold text-[#173d30]"
            >
              Description <span className="font-normal text-[#657a70]">(Optional)</span>
            </label>
            <textarea
              id="task-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Clear instructions for the worker..."
              className="w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 py-2 text-sm text-[#173d30] outline-none focus:border-[#24684d]"
              disabled={submitting}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="task-shed"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Shed <span className="font-normal text-[#657a70]">(Optional)</span>
              </label>
              <select
                id="task-shed"
                value={shedId}
                onChange={(e) => setShedId(e.target.value)}
                className={inputClasses()}
                disabled={submitting}
              >
                <option value="">All / Farm-wide</option>
                {sheds.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {!s.isActive ? " (Inactive)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-frequency"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Task Frequency <span className="text-[#dc2626]">*</span>
              </label>
              <select
                id="task-frequency"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as TaskFrequency)}
                className={inputClasses()}
                disabled={submitting}
              >
                <option value="daily">Daily (resets every day)</option>
                <option value="weekly">Weekly (resets every Monday)</option>
                <option value="one_time">One-Time (no automatic reset)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="task-start-date"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Start Date <span className="text-[#dc2626]">*</span>
              </label>
              <input
                id="task-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (errors.startDate)
                    setErrors((p) => ({ ...p, startDate: undefined }));
                }}
                className={inputClasses(errors.startDate)}
                disabled={submitting}
              />
              {errors.startDate && (
                <p className="mt-1 text-xs font-medium text-[#dc2626]">
                  {errors.startDate}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="task-time"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Scheduled Time <span className="text-[#dc2626]">*</span>
              </label>
              <input
                id="task-time"
                type="time"
                value={scheduledTime}
                onChange={(e) => {
                  setScheduledTime(e.target.value);
                  if (errors.scheduledTime)
                    setErrors((p) => ({ ...p, scheduledTime: undefined }));
                }}
                className={inputClasses(errors.scheduledTime)}
                disabled={submitting}
              />
              {errors.scheduledTime && (
                <p className="mt-1 text-xs font-medium text-[#dc2626]">
                  {errors.scheduledTime}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="task-priority"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Priority <span className="text-[#dc2626]">*</span>
              </label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className={inputClasses()}
                disabled={submitting}
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          {frequency === "one_time" && (
            <div>
              <label
                htmlFor="task-due-date"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Due Date{" "}
                <span className="font-normal text-[#657a70]">
                  (Optional — defaults to Start Date)
                </span>
              </label>
              <input
                id="task-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  if (errors.dueDate)
                    setErrors((p) => ({ ...p, dueDate: undefined }));
                }}
                className={inputClasses(errors.dueDate)}
                disabled={submitting}
              />
              {errors.dueDate && (
                <p className="mt-1 text-xs font-medium text-[#dc2626]">
                  {errors.dueDate}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#e2ebe3] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-[8px] border border-[#d6e3d8] bg-white px-4 py-2 text-xs font-semibold text-[#173d30] hover:bg-[#f3f6f3] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="sf-btn-primary rounded-[8px] px-4 py-2 text-xs disabled:opacity-50"
            >
              {submitting
                ? isEdit
                  ? "Saving..."
                  : "Assigning..."
                : isEdit
                  ? "Save Changes"
                  : "Assign Task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
