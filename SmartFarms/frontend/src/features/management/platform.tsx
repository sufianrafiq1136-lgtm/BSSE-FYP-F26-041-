"use client";

import { Plus, Shield } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { SmartIcon } from "@/components/shared/smart-icon";
import { ApiError, api } from "@/lib/api";
import { TILE_TONE_CLASSES } from "@/lib/navigation";
import {
  CreateFarmModal,
  extractFarmApiError,
  validateFarmFields,
  type FarmFieldErrors,
  type PlatformFarmRecord,
} from "./create-farm-modal";
import { Summary, useRecords } from "./controls";

type Owner = {
  id: string;
  name: string;
  username: string;
  farmId: string;
  farm: string;
  farmMaxOwners?: number;
  isActive: boolean;
  status: string;
};

type View = "overview" | "farms" | "owners";
const base = "/api/v1/platform/farms";

function inputClass(hasError?: boolean) {
  return `h-10 w-full rounded-[8px] border bg-white px-3 text-sm text-[#173d30] outline-none transition ${
    hasError
      ? "border-[#dc2626] ring-1 ring-[#dc2626]/30 focus:border-[#dc2626]"
      : "border-[#d6e3d8] focus:border-[#24684d] focus:ring-2 focus:ring-[#24684d]/15"
  }`;
}

function CreateFarmForm({
  existingFarms,
  onSaved,
}: {
  existingFarms: PlatformFarmRecord[];
  onSaved: () => Promise<unknown>;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [maxOwners, setMaxOwners] = useState("1");
  const [status, setStatus] = useState<"active" | "inactive">("active");
  const [errors, setErrors] = useState<FarmFieldErrors>({});
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;

    const validation = validateFarmFields({
      name,
      code,
      maxOwnersRaw: maxOwners,
      existingFarms,
    });
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      setSuccess("");
      return;
    }

    setPending(true);
    setErrors({});
    setSuccess("");
    try {
      await api.post(base, {
        name: name.trim(),
        code: code.trim(),
        maxOwners: Number(maxOwners),
        isActive: status === "active",
      });
      setName("");
      setCode("");
      setMaxOwners("1");
      setStatus("active");
      await onSaved();
      setSuccess("Farm registered successfully.");
    } catch (error) {
      setErrors(extractFarmApiError(error, code));
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="create-farm-name"
            className="mb-1 block text-xs font-semibold text-[#173d30]"
          >
            Farm Name *
          </label>
          <input
            id="create-farm-name"
            type="text"
            value={name}
            disabled={pending}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
            }}
            placeholder="e.g., Chaudhry Farm"
            aria-invalid={Boolean(errors.name)}
            className={inputClass(Boolean(errors.name))}
          />
          {errors.name && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
              {errors.name}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="create-farm-code"
            className="mb-1 block text-xs font-semibold text-[#173d30]"
          >
            Farm Code *
          </label>
          <input
            id="create-farm-code"
            type="text"
            value={code}
            disabled={pending}
            onChange={(e) => {
              setCode(e.target.value);
              if (errors.code) setErrors((p) => ({ ...p, code: undefined }));
            }}
            placeholder="e.g., 001"
            aria-invalid={Boolean(errors.code)}
            className={inputClass(Boolean(errors.code))}
          />
          {errors.code && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
              {errors.code}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="create-farm-max-owners"
            className="mb-1 block text-xs font-semibold text-[#173d30]"
          >
            Maximum Owners *
          </label>
          <input
            id="create-farm-max-owners"
            type="number"
            min={1}
            step={1}
            value={maxOwners}
            disabled={pending}
            onChange={(e) => {
              setMaxOwners(e.target.value);
              if (errors.maxOwners) {
                setErrors((p) => ({ ...p, maxOwners: undefined }));
              }
            }}
            aria-invalid={Boolean(errors.maxOwners)}
            className={inputClass(Boolean(errors.maxOwners))}
          />
          {errors.maxOwners && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
              {errors.maxOwners}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="create-farm-status"
            className="mb-1 block text-xs font-semibold text-[#173d30]"
          >
            Status
          </label>
          <select
            id="create-farm-status"
            value={status}
            disabled={pending}
            onChange={(e) =>
              setStatus(e.target.value === "inactive" ? "inactive" : "active")
            }
            className={inputClass(false)}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {errors.general && (
        <p
          role="alert"
          className="rounded-lg bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#dc2626]"
        >
          {errors.general}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="rounded-lg bg-[#e5f2e8] px-3 py-2 text-xs font-semibold text-[#173d30]"
        >
          {success}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={pending}
          className="sf-btn-primary h-10 rounded-[8px] px-5 text-xs"
        >
          {pending ? "Registering…" : "Register Farm"}
        </button>
      </div>
    </form>
  );
}

function EditFarmForm({
  farm,
  existingFarms,
  onSaved,
}: {
  farm: PlatformFarmRecord;
  existingFarms: PlatformFarmRecord[];
  onSaved: () => Promise<unknown>;
}) {
  const [name, setName] = useState(farm.name);
  const [code, setCode] = useState(farm.code);
  const [maxOwners, setMaxOwners] = useState(String(farm.maxOwners));
  const [status, setStatus] = useState<"active" | "inactive">(
    farm.isActive ? "active" : "inactive",
  );
  const [errors, setErrors] = useState<FarmFieldErrors>({});
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;

    const validation = validateFarmFields({
      name,
      code,
      maxOwnersRaw: maxOwners,
      existingFarms,
      editingFarmId: farm.id,
      minAllowedOwners: farm.assignedOwnersCount,
    });
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      setSuccess("");
      return;
    }

    setPending(true);
    setErrors({});
    setSuccess("");
    try {
      await api.patch(`${base}/${farm.id}`, {
        name: name.trim(),
        code: code.trim(),
        maxOwners: Number(maxOwners),
        isActive: status === "active",
      });
      await onSaved();
      setSuccess("Farm updated.");
    } catch (error) {
      setErrors(extractFarmApiError(error, code));
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-3">
      <p className="text-[11px] font-semibold text-[#173d30]">
        {farm.name} — {farm.assignedOwnersCount} of {farm.maxOwners} owners
        assigned
      </p>

      <div>
        <label className="mb-1 block text-[11px] font-semibold text-[#173d30]">
          Farm Name *
        </label>
        <input
          type="text"
          value={name}
          disabled={pending}
          onChange={(e) => {
            setName(e.target.value);
            if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
          }}
          aria-invalid={Boolean(errors.name)}
          className={inputClass(Boolean(errors.name))}
        />
        {errors.name && (
          <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
            {errors.name}
          </p>
        )}
      </div>

      <div>
        <label className="mb-1 block text-[11px] font-semibold text-[#173d30]">
          Farm Code *
        </label>
        <input
          type="text"
          value={code}
          disabled={pending}
          onChange={(e) => {
            setCode(e.target.value);
            if (errors.code) setErrors((p) => ({ ...p, code: undefined }));
          }}
          aria-invalid={Boolean(errors.code)}
          className={inputClass(Boolean(errors.code))}
        />
        {errors.code && (
          <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
            {errors.code}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#173d30]">
            Maximum Owners *
          </label>
          <input
            type="number"
            min={Math.max(1, farm.assignedOwnersCount)}
            step={1}
            value={maxOwners}
            disabled={pending}
            onChange={(e) => {
              setMaxOwners(e.target.value);
              if (errors.maxOwners) {
                setErrors((p) => ({ ...p, maxOwners: undefined }));
              }
            }}
            aria-invalid={Boolean(errors.maxOwners)}
            className={inputClass(Boolean(errors.maxOwners))}
          />
          {errors.maxOwners && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
              {errors.maxOwners}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#173d30]">
            Status
          </label>
          <select
            value={status}
            disabled={pending}
            onChange={(e) =>
              setStatus(e.target.value === "inactive" ? "inactive" : "active")
            }
            className={inputClass(false)}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {errors.general && (
        <p role="alert" className="text-xs font-medium text-[#dc2626]">
          {errors.general}
        </p>
      )}
      {success && (
        <p role="status" className="text-xs font-semibold text-[#24684d]">
          {success}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="sf-btn-primary h-9 rounded-[8px] px-4 text-xs"
      >
        {pending ? "Saving…" : "Save Farm"}
      </button>
    </form>
  );
}

function CreateOwnerSection({
  allFarms,
  uniqueOwners,
  onRefreshAll,
}: {
  allFarms: PlatformFarmRecord[];
  uniqueOwners: Owner[];
  onRefreshAll: () => Promise<unknown>;
}) {
  const [selectedFarmId, setSelectedFarmId] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    farmId?: string;
    fullName?: string;
    username?: string;
    password?: string;
    general?: string;
  }>({});
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  // Popup modal state
  const [farmModalOpen, setFarmModalOpen] = useState(false);

  // Assign existing owner state
  const [assignFarmId, setAssignFarmId] = useState("");
  const [assignUserId, setAssignUserId] = useState("");
  const [assignError, setAssignError] = useState("");
  const [assignSuccess, setAssignSuccess] = useState("");
  const [assignPending, setAssignPending] = useState(false);

  const eligibleFarms = allFarms.filter(
    (f) => f.isActive && f.availableOwnerSlots > 0,
  );

  // Keep selectedFarmId valid if farm capacity became full
  const effectiveSelectedFarmId = eligibleFarms.some(
    (f) => f.id === selectedFarmId,
  )
    ? selectedFarmId
    : "";

  const handleCreateOwner = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;

    const errs: typeof fieldErrors = {};
    if (!effectiveSelectedFarmId) {
      errs.farmId = "Please select an active farm with available capacity.";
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
      setFieldErrors(errs);
      setSuccess("");
      return;
    }

    setPending(true);
    setFieldErrors({});
    setSuccess("");
    try {
      await api.post(`${base}/${effectiveSelectedFarmId}/owners`, {
        fullName: fullName.trim(),
        username: username.trim(),
        password,
      });
      setFullName("");
      setUsername("");
      setPassword("");
      setSelectedFarmId("");
      await onRefreshAll();
      setSuccess("Farm owner account created and assigned.");
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.message.toLowerCase().includes("capacity")) {
          setFieldErrors({ farmId: error.message });
        } else if (error.status === 409) {
          setFieldErrors({
            username:
              error.message ||
              "This username already exists. Choose a different username.",
          });
        } else {
          setFieldErrors({ general: error.message });
        }
      } else {
        setFieldErrors({
          general: "Could not create owner account. Please try again.",
        });
      }
    } finally {
      setPending(false);
    }
  };

  const handleAssignExisting = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (assignPending) return;
    const chosenUser = assignUserId || uniqueOwners[0]?.id || "";
    if (!assignFarmId || !chosenUser) {
      setAssignError("Please select both a farm and an existing owner.");
      return;
    }
    setAssignPending(true);
    setAssignError("");
    setAssignSuccess("");
    try {
      await api.post(`${base}/${assignFarmId}/assign-owner`, {
        userId: chosenUser,
      });
      setAssignFarmId("");
      await onRefreshAll();
      setAssignSuccess("Owner assigned to farm.");
    } catch (error) {
      setAssignError(
        error instanceof ApiError
          ? error.message
          : "Could not assign owner. Please check farm capacity.",
      );
    } finally {
      setAssignPending(false);
    }
  };

  return (
    <>
      <section className="sf-panel space-y-5">
        <div>
          <h2>Create Farm Owner</h2>
          <p className="text-xs text-[#657a70]">
            Only active farms with available owner capacity are shown below.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleCreateOwner(e)}
          noValidate
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="owner-select-farm"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Select Farm *
              </label>
              <select
                id="owner-select-farm"
                value={effectiveSelectedFarmId}
                disabled={pending}
                onChange={(e) => {
                  setSelectedFarmId(e.target.value);
                  if (fieldErrors.farmId) {
                    setFieldErrors((p) => ({ ...p, farmId: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.farmId)}
                className={inputClass(Boolean(fieldErrors.farmId))}
              >
                <option value="">
                  {eligibleFarms.length > 0
                    ? "Select an available farm…"
                    : "No active farms with available capacity"}
                </option>
                {eligibleFarms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.assignedOwnersCount}/{f.maxOwners} assigned)
                  </option>
                ))}
              </select>
              {fieldErrors.farmId && (
                <p
                  role="alert"
                  className="mt-1 text-xs font-medium text-[#dc2626]"
                >
                  {fieldErrors.farmId}
                </p>
              )}

              <button
                type="button"
                onClick={() => setFarmModalOpen(true)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-[8px] border border-[#24684d]/40 bg-[#e5f2e8] px-3 py-1.5 text-xs font-semibold text-[#173d30] transition hover:bg-[#ddebdd]"
              >
                <Plus size={14} aria-hidden="true" />
                Create New Farm
              </button>
            </div>

            <div>
              <label
                htmlFor="owner-full-name"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Full Name *
              </label>
              <input
                id="owner-full-name"
                type="text"
                value={fullName}
                disabled={pending}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (fieldErrors.fullName) {
                    setFieldErrors((p) => ({ ...p, fullName: undefined }));
                  }
                }}
                placeholder="e.g., Muhammad Bilal"
                aria-invalid={Boolean(fieldErrors.fullName)}
                className={inputClass(Boolean(fieldErrors.fullName))}
              />
              {fieldErrors.fullName && (
                <p
                  role="alert"
                  className="mt-1 text-xs font-medium text-[#dc2626]"
                >
                  {fieldErrors.fullName}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="owner-username"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Username *
              </label>
              <input
                id="owner-username"
                type="text"
                value={username}
                disabled={pending}
                autoComplete="off"
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (fieldErrors.username) {
                    setFieldErrors((p) => ({ ...p, username: undefined }));
                  }
                }}
                placeholder="lowercase letters, numbers, dots, dashes"
                aria-invalid={Boolean(fieldErrors.username)}
                className={inputClass(Boolean(fieldErrors.username))}
              />
              {fieldErrors.username && (
                <p
                  role="alert"
                  className="mt-1 text-xs font-medium text-[#dc2626]"
                >
                  {fieldErrors.username}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="owner-password"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Temporary Password (12+ chars) *
              </label>
              <input
                id="owner-password"
                type="password"
                value={password}
                disabled={pending}
                autoComplete="new-password"
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((p) => ({ ...p, password: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.password)}
                className={inputClass(Boolean(fieldErrors.password))}
              />
              {fieldErrors.password && (
                <p
                  role="alert"
                  className="mt-1 text-xs font-medium text-[#dc2626]"
                >
                  {fieldErrors.password}
                </p>
              )}
            </div>
          </div>

          {fieldErrors.general && (
            <p
              role="alert"
              className="rounded-lg bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#dc2626]"
            >
              {fieldErrors.general}
            </p>
          )}
          {success && (
            <p
              role="status"
              className="rounded-lg bg-[#e5f2e8] px-3 py-2 text-xs font-semibold text-[#173d30]"
            >
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="sf-btn-primary h-10 rounded-[8px] px-5 text-xs"
          >
            {pending ? "Creating Owner…" : "Create Owner"}
          </button>
        </form>

        {uniqueOwners.length > 0 && (
          <details className="border-t border-[#e2ebe3] pt-4">
            <summary className="cursor-pointer text-xs font-semibold text-[#24684d]">
              Assign an existing owner to another farm
            </summary>
            <form
              onSubmit={(e) => void handleAssignExisting(e)}
              noValidate
              className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#173d30]">
                  Farm
                </label>
                <select
                  value={assignFarmId}
                  disabled={assignPending}
                  onChange={(e) => {
                    setAssignFarmId(e.target.value);
                    setAssignError("");
                  }}
                  className={inputClass(Boolean(assignError))}
                >
                  <option value="">
                    {eligibleFarms.length > 0
                      ? "Select an available farm…"
                      : "No farms with available capacity"}
                  </option>
                  {eligibleFarms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.assignedOwnersCount}/{f.maxOwners} assigned)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#173d30]">
                  Existing Owner
                </label>
                <select
                  value={assignUserId || uniqueOwners[0]?.id || ""}
                  disabled={assignPending}
                  onChange={(e) => setAssignUserId(e.target.value)}
                  className={inputClass(false)}
                >
                  {uniqueOwners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} (@{o.username})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={assignPending || eligibleFarms.length === 0}
                  className="sf-btn-primary h-10 w-full rounded-[8px] px-4 text-xs"
                >
                  {assignPending ? "Assigning…" : "Assign Owner"}
                </button>
              </div>

              {assignError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-[#dc2626] sm:col-span-3"
                >
                  {assignError}
                </p>
              )}
              {assignSuccess && (
                <p
                  role="status"
                  className="text-xs font-semibold text-[#24684d] sm:col-span-3"
                >
                  {assignSuccess}
                </p>
              )}
            </form>
          </details>
        )}
      </section>

      <CreateFarmModal
        open={farmModalOpen}
        existingFarms={allFarms}
        onClose={() => setFarmModalOpen(false)}
        onCreated={async (createdFarm) => {
          await onRefreshAll();
          setSelectedFarmId(createdFarm.id);
          setFieldErrors((p) => ({ ...p, farmId: undefined }));
        }}
      />
    </>
  );
}

function EditOwnerAssignmentForm({
  owner,
  allFarms,
  onRefreshAll,
}: {
  owner: Owner;
  allFarms: PlatformFarmRecord[];
  onRefreshAll: () => Promise<unknown>;
}) {
  const [targetFarmId, setTargetFarmId] = useState(owner.farmId);
  const [assignmentActive, setAssignmentActive] = useState(owner.isActive);
  const [accountStatus, setAccountStatus] = useState(owner.status);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  // In Edit Owner mode, always keep the owner's currently assigned farm visible even when full!
  const selectableFarms = allFarms.filter(
    (f) => f.id === owner.farmId || (f.isActive && f.availableOwnerSlots > 0),
  );

  const handleSaveAssignment = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    setSuccess("");
    try {
      await api.patch(`${base}/${owner.farmId}/owners/${owner.id}`, {
        isActive: assignmentActive,
        targetFarmId,
      });
      await onRefreshAll();
      setSuccess("Farm assignment updated.");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not update farm assignment.",
      );
    } finally {
      setPending(false);
    }
  };

  const handleSaveStatus = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    setSuccess("");
    try {
      await api.patch(`/api/v1/platform/owners/${owner.id}/status`, {
        status: accountStatus,
      });
      await onRefreshAll();
      setSuccess("Account status updated.");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not update account status.",
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="mt-2 space-y-3 rounded-lg bg-[#f3f6f3] p-3">
      <form
        onSubmit={(e) => void handleSaveAssignment(e)}
        className="space-y-2.5"
      >
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#173d30]">
            Assigned Farm
          </label>
          <select
            value={targetFarmId}
            disabled={pending}
            onChange={(e) => {
              setTargetFarmId(e.target.value);
              setError("");
            }}
            className={inputClass(Boolean(error))}
          >
            {selectableFarms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.assignedOwnersCount}/{f.maxOwners} assigned
                {f.id === owner.farmId ? " · current" : ""})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#173d30]">
            Farm Assignment Status
          </label>
          <select
            value={assignmentActive ? "active" : "inactive"}
            disabled={pending}
            onChange={(e) => setAssignmentActive(e.target.value === "active")}
            className={inputClass(false)}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive (releases farm slot)</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={pending}
          className="sf-btn-primary h-8 rounded-[8px] px-3 text-xs"
        >
          {pending ? "Saving…" : "Save Farm Assignment"}
        </button>
      </form>

      <form
        onSubmit={(e) => void handleSaveStatus(e)}
        className="space-y-2 border-t border-[#e2ebe3] pt-2.5"
      >
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#173d30]">
            Account Access Across All Farms
          </label>
          <select
            value={accountStatus}
            disabled={pending}
            onChange={(e) => setAccountStatus(e.target.value)}
            className={inputClass(false)}
          >
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="DEACTIVATED">Deactivated</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="h-8 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
        >
          Save Account Status
        </button>
      </form>

      {error && (
        <p role="alert" className="text-xs font-medium text-[#dc2626]">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="text-xs font-semibold text-[#24684d]">
          {success}
        </p>
      )}
    </div>
  );
}

function Platform({ view }: { view: View }) {
  const farms = useRecords<PlatformFarmRecord>("platform/farms");
  const owners = useRecords<Owner>("platform/owners");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const allFarms = farms.data ?? [];
  const allOwners = owners.data ?? [];
  const uniqueOwners = [...new Map(allOwners.map((o) => [o.id, o])).values()];

  const refreshAll = async () => {
    await Promise.all([farms.refetch(), owners.refetch()]);
  };

  const visibleFarms = allFarms.filter(
    (f) =>
      (status === "all" || f.isActive === (status === "active")) &&
      (f.name + " " + f.code).toLowerCase().includes(search.toLowerCase()),
  );

  const visibleOwners = allOwners.filter((o) =>
    (o.name + " " + o.username + " " + o.farm)
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  return (
    <AppShell
      eyebrow="PLATFORM ADMINISTRATION"
      pageTitle={
        {
          overview: "Platform Overview",
          farms: "Farm Registrations",
          owners: "Farm Owners",
        }[view]
      }
      subtitle="Manage registered farms, owner capacity, and assigned farm owners."
    >
      {farms.isError || owners.isError ? (
        <section role="alert" className="sf-panel text-sm text-[#991b1b]">
          Farm records could not be loaded.{" "}
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="underline"
          >
            Try again
          </button>
        </section>
      ) : !farms.data || !owners.data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="sf-card h-36 animate-pulse p-5" />
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {view === "overview" && (
            <>
              <Summary
                items={[
                  ["Registered farms", allFarms.length],
                  ["Active farms", allFarms.filter((f) => f.isActive).length],
                  ["Farm owners", uniqueOwners.length],
                ]}
              />
              <div className="flex flex-wrap gap-3">
                <Link
                  className="sf-btn-primary rounded-lg px-4 py-2 text-xs"
                  href="/dashboard/admin/farms"
                >
                  Register a farm
                </Link>
                <Link
                  className="sf-card px-4 py-2 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
                  href="/dashboard/admin/owners"
                >
                  Assign a farm owner
                </Link>
              </div>
            </>
          )}

          {view === "farms" && (
            <section className="sf-panel">
              <h2>Register a farm</h2>
              <CreateFarmForm existingFarms={allFarms} onSaved={refreshAll} />
            </section>
          )}

          {view === "owners" && (
            <CreateOwnerSection
              allFarms={allFarms}
              uniqueOwners={uniqueOwners}
              onRefreshAll={refreshAll}
            />
          )}

          <section className="sf-card p-4">
            <div className="sf-toolbar">
              <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
                Search
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    view === "owners"
                      ? "Owner name, username, or farm…"
                      : "Farm name or code…"
                  }
                  className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-normal"
                />
              </label>
              {view !== "owners" && (
                <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
                  Status
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium"
                  >
                    <option value="all">All farms</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
              )}
            </div>
          </section>

          {view === "owners" ? (
            visibleOwners.length === 0 ? (
              <section className="sf-card p-8 text-center text-sm text-[#657a70]">
                No matching owner assignments.
              </section>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visibleOwners.map((o) => (
                  <article
                    key={o.id + o.farmId}
                    className="sf-card group flex flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span
                            className={`grid h-12 w-12 shrink-0 place-items-center rounded-[12px] ${TILE_TONE_CLASSES.sky}`}
                          >
                            <SmartIcon name="team" size={32} animate="hover" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-bold text-[#173d30]">
                              {o.name}
                            </h3>
                            <p className="truncate text-xs text-[#657a70]">
                              @{o.username}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            o.isActive
                              ? "bg-[#e5f2e8] text-[#173d30]"
                              : "bg-[#f3f6f3] text-[#657a70]"
                          }`}
                        >
                          {o.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>

                      <div className="mt-4 space-y-2 rounded-xl bg-[#f3f6f3] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#657a70]">Assigned Farm</span>
                          <span className="truncate font-semibold text-[#173d30]">
                            {o.farm}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#657a70]">Account Status</span>
                          <span className="inline-flex items-center gap-1 capitalize font-semibold text-[#173d30]">
                            <Shield size={12} aria-hidden="true" />
                            {o.status.toLowerCase()}
                          </span>
                        </div>
                      </div>
                    </div>

                    <details className="mt-4 border-t border-[#e2ebe3] pt-3 text-xs">
                      <summary className="cursor-pointer font-semibold text-[#24684d]">
                        Edit owner
                      </summary>
                      <EditOwnerAssignmentForm
                        owner={o}
                        allFarms={allFarms}
                        onRefreshAll={refreshAll}
                      />
                    </details>
                  </article>
                ))}
              </div>
            )
          ) : visibleFarms.length === 0 ? (
            <section className="sf-card p-8 text-center text-sm text-[#657a70]">
              No matching farms.
            </section>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibleFarms.map((f) => {
                const farmOwners = allOwners
                  .filter((o) => o.farmId === f.id && o.isActive)
                  .map((o) => o.name)
                  .join(", ");
                const isFull = f.assignedOwnersCount >= f.maxOwners;
                return (
                  <article
                    key={f.id}
                    className="sf-card group flex flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span
                            className={`grid h-12 w-12 shrink-0 place-items-center rounded-[12px] ${TILE_TONE_CLASSES.mint}`}
                          >
                            <SmartIcon name="farm" size={34} animate="hover" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-bold text-[#173d30]">
                              {f.name}
                            </h3>
                            <p className="text-xs text-[#657a70]">
                              Code: {f.code}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            f.isActive
                              ? "bg-[#e5f2e8] text-[#173d30]"
                              : "bg-[#f3f6f3] text-[#657a70]"
                          }`}
                        >
                          {f.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>

                      <div className="mt-4 space-y-2 rounded-xl bg-[#f3f6f3] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#657a70]">Owner Capacity</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              isFull
                                ? "bg-[#fef3c7] text-[#92400e]"
                                : "bg-[#e5f2e8] text-[#173d30]"
                            }`}
                          >
                            {f.assignedOwnersCount} of {f.maxOwners} owners
                            assigned
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#657a70]">
                            Assigned Owner(s)
                          </span>
                          <span className="truncate font-semibold text-[#173d30]">
                            {farmOwners || "Awaiting assignment"}
                          </span>
                        </div>
                        {typeof f.shedCount === "number" && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#657a70]">Sheds</span>
                            <span className="font-semibold text-[#173d30]">
                              {f.shedCount}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {view === "farms" && (
                      <details className="mt-4 border-t border-[#e2ebe3] pt-3 text-xs">
                        <summary className="cursor-pointer font-semibold text-[#24684d]">
                          Edit farm
                        </summary>
                        <div className="mt-2 rounded-lg bg-[#f3f6f3] p-3">
                          <EditFarmForm
                            farm={f}
                            existingFarms={allFarms}
                            onSaved={refreshAll}
                          />
                        </div>
                      </details>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

export function PlatformPage({ view }: { view: View }) {
  return (
    <RequireAuth allowedRoles={["SUPER_ADMIN"]}>
      <Platform view={view} />
    </RequireAuth>
  );
}
