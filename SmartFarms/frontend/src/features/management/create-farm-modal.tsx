"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { SmartIcon } from "@/components/shared/smart-icon";
import { ApiError, api } from "@/lib/api";

export interface PlatformFarmRecord {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  maxOwners: number;
  assignedOwnersCount: number;
  availableOwnerSlots: number;
  shedCount?: number;
}

export interface FarmFieldErrors {
  name?: string;
  code?: string;
  maxOwners?: string;
  general?: string;
}

const FARM_CODE_REGEX = /^[A-Za-z0-9_-]{2,64}$/;

export function validateFarmFields(params: {
  name: string;
  code: string;
  maxOwnersRaw: string;
  existingFarms: PlatformFarmRecord[];
  editingFarmId?: string;
  minAllowedOwners?: number;
}): FarmFieldErrors {
  const errors: FarmFieldErrors = {};
  const trimmedName = params.name.trim();
  const trimmedCode = params.code.trim();
  const parsedMax = Number(params.maxOwnersRaw);
  const minRequired = Math.max(1, params.minAllowedOwners ?? 1);

  if (trimmedName.length < 2 || trimmedName.length > 150) {
    errors.name = "Farm name must be between 2 and 150 characters.";
  }

  if (!trimmedCode) {
    errors.code = "Farm code is required.";
  } else if (!FARM_CODE_REGEX.test(trimmedCode)) {
    errors.code =
      "Farm code must be 2 to 64 characters using letters, numbers, dashes, or underscores.";
  } else {
    const normalized = trimmedCode.toUpperCase();
    const conflict = params.existingFarms.find(
      (f) =>
        f.id !== params.editingFarmId && f.code.toUpperCase() === normalized,
    );
    if (conflict) {
      errors.code = `Farm code "${trimmedCode}" already exists. Please enter a unique farm code.`;
    }
  }

  if (
    params.maxOwnersRaw.trim() === "" ||
    !Number.isInteger(parsedMax) ||
    parsedMax < 1
  ) {
    errors.maxOwners = "Maximum owners must be a whole number of at least 1.";
  } else if (parsedMax < minRequired) {
    errors.maxOwners = `Maximum owners cannot be reduced below the currently assigned owner count (${minRequired}).`;
  }

  return errors;
}

export function extractFarmApiError(
  error: unknown,
  submittedCode: string,
): FarmFieldErrors {
  if (error instanceof ApiError) {
    if (
      error.status === 409 ||
      error.message.toLowerCase().includes("farm code")
    ) {
      return {
        code:
          error.message ||
          `Farm code "${submittedCode.trim()}" already exists. Please enter a unique farm code.`,
      };
    }
    if (error.message.toLowerCase().includes("maximum owners")) {
      return { maxOwners: error.message };
    }
    return { general: error.message };
  }
  return { general: "Could not save farm. Please try again." };
}

interface CreateFarmModalProps {
  open: boolean;
  existingFarms: PlatformFarmRecord[];
  onClose: () => void;
  onCreated: (farm: PlatformFarmRecord) => Promise<void> | void;
}

export function CreateFarmModal({
  open,
  existingFarms,
  onClose,
  onCreated,
}: CreateFarmModalProps) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [maxOwners, setMaxOwners] = useState("1");
  const [errors, setErrors] = useState<FarmFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const focusTimer = setTimeout(() => {
      nameInputRef.current?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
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

    const validationErrors = validateFarmFields({
      name,
      code,
      maxOwnersRaw: maxOwners,
      existingFarms,
    });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      const res = await api.post<PlatformFarmRecord>("/api/v1/platform/farms", {
        name: name.trim(),
        code: code.trim(),
        maxOwners: Number(maxOwners),
        isActive: true,
      });
      setName("");
      setCode("");
      setMaxOwners("1");
      await onCreated(res.data);
      onClose();
    } catch (error) {
      setErrors(extractFarmApiError(error, code));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-farm-modal-title"
    >
      <div
        className="fixed inset-0 bg-[#173d30]/45 backdrop-blur-xs"
        onClick={() => {
          if (!submitting) onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#e2ebe3] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#e2ebe3] pb-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-[#e0f2dc] text-[#24684d]">
              <SmartIcon name="farm" size={32} animate="hover" />
            </span>
            <div>
              <h3
                id="create-farm-modal-title"
                className="text-base font-bold text-[#173d30]"
              >
                Create New Farm
              </h3>
              <p className="text-xs text-[#657a70]">
                The new farm will be selected automatically for this owner.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close create farm modal"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#657a70] hover:bg-[#f3f6f3] hover:text-[#173d30]"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="modal-farm-name"
              className="mb-1 block text-xs font-semibold text-[#173d30]"
            >
              Farm Name *
            </label>
            <input
              ref={nameInputRef}
              id="modal-farm-name"
              type="text"
              value={name}
              disabled={submitting}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g., Chaudhry Farm"
              aria-invalid={Boolean(errors.name)}
              className={`h-10 w-full rounded-[8px] border bg-white px-3 text-sm text-[#173d30] outline-none transition ${
                errors.name
                  ? "border-[#dc2626] ring-1 ring-[#dc2626]/30 focus:border-[#dc2626]"
                  : "border-[#d6e3d8] focus:border-[#24684d] focus:ring-2 focus:ring-[#24684d]/15"
              }`}
            />
            {errors.name && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="modal-farm-code"
              className="mb-1 block text-xs font-semibold text-[#173d30]"
            >
              Farm Code *
            </label>
            <input
              id="modal-farm-code"
              type="text"
              value={code}
              disabled={submitting}
              onChange={(e) => {
                setCode(e.target.value);
                if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
              }}
              placeholder="e.g., 001"
              aria-invalid={Boolean(errors.code)}
              className={`h-10 w-full rounded-[8px] border bg-white px-3 text-sm text-[#173d30] outline-none transition ${
                errors.code
                  ? "border-[#dc2626] ring-1 ring-[#dc2626]/30 focus:border-[#dc2626]"
                  : "border-[#d6e3d8] focus:border-[#24684d] focus:ring-2 focus:ring-[#24684d]/15"
              }`}
            />
            {errors.code && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
                {errors.code}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="modal-farm-max-owners"
              className="mb-1 block text-xs font-semibold text-[#173d30]"
            >
              Maximum Owners *
            </label>
            <input
              id="modal-farm-max-owners"
              type="number"
              min={1}
              step={1}
              value={maxOwners}
              disabled={submitting}
              onChange={(e) => {
                setMaxOwners(e.target.value);
                if (errors.maxOwners) {
                  setErrors((prev) => ({ ...prev, maxOwners: undefined }));
                }
              }}
              aria-invalid={Boolean(errors.maxOwners)}
              className={`h-10 w-full rounded-[8px] border bg-white px-3 text-sm text-[#173d30] outline-none transition ${
                errors.maxOwners
                  ? "border-[#dc2626] ring-1 ring-[#dc2626]/30 focus:border-[#dc2626]"
                  : "border-[#d6e3d8] focus:border-[#24684d] focus:ring-2 focus:ring-[#24684d]/15"
              }`}
            />
            {errors.maxOwners && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#dc2626]">
                {errors.maxOwners}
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
              {submitting ? "Creating…" : "Create Farm"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
