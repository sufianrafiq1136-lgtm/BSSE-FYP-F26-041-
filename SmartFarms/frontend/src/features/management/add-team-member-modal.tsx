"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { SmartIcon } from "@/components/shared/smart-icon";
import { ApiError, api } from "@/lib/api";
import type { AuthMembership } from "@/types/auth";

interface AddTeamMemberModalProps {
  open: boolean;
  memberships: AuthMembership[];
  defaultFarmId: string;
  onClose: () => void;
  onCreated: () => Promise<unknown>;
}

interface FieldErrors {
  farmId?: string;
  fullName?: string;
  username?: string;
  password?: string;
  role?: string;
  general?: string;
}

function inputClass(hasError?: boolean) {
  return `h-10 w-full rounded-[8px] border bg-white px-3 text-sm text-[#173d30] outline-none transition ${
    hasError
      ? "border-[#dc2626] ring-1 ring-[#dc2626]/30 focus:border-[#dc2626]"
      : "border-[#d6e3d8] focus:border-[#24684d] focus:ring-2 focus:ring-[#24684d]/15"
  }`;
}

export function AddTeamMemberModal({
  open,
  memberships,
  defaultFarmId,
  onClose,
  onCreated,
}: AddTeamMemberModalProps) {
  const [farmId, setFarmId] = useState(defaultFarmId || memberships[0]?.farmId || "");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"FARM_WORKER" | "FARM_MANAGER">("FARM_WORKER");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);

  const activeFarmId =
    farmId && memberships.some((m) => m.farmId === farmId)
      ? farmId
      : defaultFarmId && memberships.some((m) => m.farmId === defaultFarmId)
        ? defaultFarmId
        : memberships[0]?.farmId ?? "";

  const canAssignManager =
    memberships.find((m) => m.farmId === activeFarmId)?.role === "FARM_OWNER";

  const effectiveRole =
    role === "FARM_MANAGER" && !canAssignManager ? "FARM_WORKER" : role;

  useEffect(() => {
    if (!open) return;
    const focusTimer = setTimeout(() => nameRef.current?.focus(), 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    const errs: FieldErrors = {};
    if (!activeFarmId) {
      errs.farmId = "Select a farm for this team member.";
    }
    if (fullName.trim().length < 2 || fullName.trim().length > 150) {
      errs.fullName = "Full name must be between 2 and 150 characters.";
    }
    if (!/^[a-z0-9._-]{3,100}$/.test(username.trim())) {
      errs.username =
        "Username must be 3–100 lowercase letters, numbers, dots, dashes, or underscores.";
    }
    if (password.length < 12 || password.length > 128) {
      errs.password = "Temporary password must be at least 12 characters.";
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      await api.post(`/api/v1/farms/${activeFarmId}/members`, {
        fullName: fullName.trim(),
        username: username.trim(),
        password,
        role: effectiveRole,
      });
      setFullName("");
      setUsername("");
      setPassword("");
      setRole("FARM_WORKER");
      await onCreated();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setErrors({
            username:
              err.message ||
              "This username already exists. Please choose another.",
          });
        } else {
          setErrors({ general: err.message });
        }
      } else {
        setErrors({
          general: "Could not add team member. Please try again.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-team-member-modal-title"
    >
      <div
        className="fixed inset-0 bg-[#173d30]/45 backdrop-blur-xs"
        onClick={() => {
          if (!submitting) onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[#e2ebe3] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#e2ebe3] pb-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-[#e0e7ff]">
              <SmartIcon name="team" size={30} animate="hover" />
            </span>
            <div>
              <h3
                id="add-team-member-modal-title"
                className="text-base font-bold text-[#173d30]"
              >
                Add Team Member
              </h3>
              <p className="text-xs text-[#657a70]">
                Assign a new manager or worker to an authorized farm.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close add team member modal"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#657a70] hover:bg-[#f3f6f3] hover:text-[#173d30]"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-4 space-y-4">
          {memberships.length > 1 && (
            <div>
              <label
                htmlFor="modal-member-farm"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Assigned Farm *
              </label>
              <select
                id="modal-member-farm"
                value={activeFarmId}
                disabled={submitting}
                onChange={(e) => {
                  setFarmId(e.target.value);
                  if (errors.farmId) setErrors((p) => ({ ...p, farmId: undefined }));
                }}
                aria-invalid={Boolean(errors.farmId)}
                className={inputClass(Boolean(errors.farmId))}
              >
                {memberships.map((m) => (
                  <option key={m.farmId} value={m.farmId}>
                    {m.farmName}
                  </option>
                ))}
              </select>
              {errors.farmId && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
                  {errors.farmId}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="modal-member-name"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Full Name *
              </label>
              <input
                ref={nameRef}
                id="modal-member-name"
                type="text"
                value={fullName}
                disabled={submitting}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (errors.fullName) setErrors((p) => ({ ...p, fullName: undefined }));
                }}
                placeholder="e.g., Bilal Ahmed"
                aria-invalid={Boolean(errors.fullName)}
                className={inputClass(Boolean(errors.fullName))}
              />
              {errors.fullName && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
                  {errors.fullName}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="modal-member-role"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Role *
              </label>
              <select
                id="modal-member-role"
                value={effectiveRole}
                disabled={submitting}
                onChange={(e) =>
                  setRole(
                    e.target.value === "FARM_MANAGER"
                      ? "FARM_MANAGER"
                      : "FARM_WORKER",
                  )
                }
                className={inputClass(false)}
              >
                <option value="FARM_WORKER">Farm Worker</option>
                {canAssignManager && (
                  <option value="FARM_MANAGER">Farm Manager</option>
                )}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="modal-member-username"
              className="mb-1 block text-xs font-semibold text-[#173d30]"
            >
              Username *
            </label>
            <input
              id="modal-member-username"
              type="text"
              value={username}
              disabled={submitting}
              autoComplete="off"
              onChange={(e) => {
                setUsername(e.target.value);
                if (errors.username) setErrors((p) => ({ ...p, username: undefined }));
              }}
              placeholder="lowercase letters, numbers, dots, dashes"
              aria-invalid={Boolean(errors.username)}
              className={inputClass(Boolean(errors.username))}
            />
            {errors.username && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
                {errors.username}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="modal-member-password"
              className="mb-1 block text-xs font-semibold text-[#173d30]"
            >
              Temporary Password (12+ characters) *
            </label>
            <input
              id="modal-member-password"
              type="password"
              value={password}
              disabled={submitting}
              autoComplete="new-password"
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
              }}
              aria-invalid={Boolean(errors.password)}
              className={inputClass(Boolean(errors.password))}
            />
            {errors.password && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
                {errors.password}
              </p>
            )}
          </div>

          {errors.general && (
            <p
              role="alert"
              className="rounded-lg bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#dc2626]"
            >
              {errors.general}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-[#e2ebe3] pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-4 text-xs font-semibold text-[#34483e] transition hover:bg-[#f3f6f3]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="sf-btn-primary h-9 rounded-[8px] px-4 text-xs"
            >
              {submitting ? "Adding Member…" : "Add Team Member"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
