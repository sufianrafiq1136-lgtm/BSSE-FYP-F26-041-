"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Check,
  KeyRound,
  Loader2,
  LogOut,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { RequireAuth } from "@/components/auth/require-auth";
import { BrandMark } from "@/components/shared/brand-mark";
import { ApiError } from "@/lib/api";
import { resolveDefaultRoute, useAuth } from "@/providers/auth-provider";

const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Enter your current password.")
      .max(128),
    newPassword: z
      .string()
      .min(12, "New password must be at least 12 characters.")
      .max(128, "New password must be at most 128 characters."),
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Password confirmation does not match.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "New password must be different from your current password.",
    path: ["newPassword"],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

function ChangePasswordForm() {
  const { user, changePassword, logout } = useAuth();
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitDetails, setSubmitDetails] = useState<string[]>([]);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const watchedNew = useWatch({ control, name: "newPassword" }) ?? "";
  const watchedCurrent = useWatch({ control, name: "currentPassword" }) ?? "";

  const isMandatory = Boolean(user?.mustChangePassword);

  const onSubmit = async (values: ChangePasswordValues) => {
    setSubmitError(null);
    setSubmitDetails([]);
    try {
      await changePassword(values.currentPassword, values.newPassword);
      router.replace("/login?reason=password-changed");
    } catch (error) {
      if (error instanceof ApiError) {
        setSubmitError(error.message);
        setSubmitDetails(error.details ?? []);
      } else {
        setSubmitError("Unable to update password. Please try again.");
      }
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <main className="min-h-screen bg-[#f3f6f3] px-4 py-10 text-[#34483e] sm:px-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <BrandMark compact />
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#d6e3d8] bg-white px-3 py-1.5 text-xs font-semibold text-[#34483e] hover:bg-[#e5f2e8] hover:text-[#173d30]"
          >
            <LogOut size={14} aria-hidden="true" />
            Sign out
          </button>
        </div>

        <div className="mb-5">
          <p className="text-xs font-bold text-[#173d30]">
            SmartFarms / Account
          </p>
          <div className="mt-1.5 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-[#ddebdd] text-[#24684d]">
              <KeyRound size={20} aria-hidden="true" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-[#173d30] sm:text-3xl">
              {isMandatory ? "Change password" : "Change password"}
            </h1>
          </div>
          <p className="mt-1.5 text-xs text-[#657a70]">
            Signed in as{" "}
            <strong className="text-[#173d30]">{user?.username}</strong>.
            Updating your password revokes all active sessions and requires a
            fresh sign-in.
          </p>
        </div>

        <section className="sf-card p-6 sm:p-8">
          {isMandatory && (
            <div
              role="status"
              className="mb-5 flex items-start gap-2.5 rounded-xl bg-[#fef3c7] px-4 py-3 text-xs font-medium text-[#92400e]"
            >
              <ShieldAlert
                size={16}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                Your account is using a temporary credential. You must set a new
                permanent password before accessing your Smart Farms dashboard.
              </span>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="mb-5 rounded-xl bg-[#fef2f2] px-4 py-3 text-xs text-[#991b1b]"
            >
              <div className="flex items-start gap-2 font-semibold">
                <AlertCircle
                  size={16}
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{submitError}</span>
              </div>
              {submitDetails.length > 0 && (
                <ul className="mt-2 list-disc pl-6">
                  {submitDetails.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <form
            onSubmit={(event) => void handleSubmit(onSubmit)(event)}
            className="space-y-4"
            noValidate
          >
            <div>
              <label
                htmlFor="currentPassword"
                className="mb-1.5 block text-xs font-bold text-[#173d30]"
              >
                Current password
              </label>
              <input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                {...register("currentPassword")}
                className="w-full rounded-lg border border-transparent bg-[#f1f4f1] px-3.5 py-2.5 text-sm text-[#173d30] outline-none focus:border-[#24684d] focus:bg-white focus:ring-2 focus:ring-[#24684d]/20"
              />
              {errors.currentPassword && (
                <p className="mt-1 text-xs text-[#991b1b]">
                  {errors.currentPassword.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="newPassword"
                className="mb-1.5 block text-xs font-bold text-[#173d30]"
              >
                New password (minimum 12 characters)
              </label>
              <input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                {...register("newPassword")}
                className="w-full rounded-lg border border-transparent bg-[#f1f4f1] px-3.5 py-2.5 text-sm text-[#173d30] outline-none focus:border-[#24684d] focus:bg-white focus:ring-2 focus:ring-[#24684d]/20"
              />
              {errors.newPassword && (
                <p className="mt-1 text-xs text-[#991b1b]">
                  {errors.newPassword.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="mb-1.5 block text-xs font-bold text-[#173d30]"
              >
                Confirm new password
              </label>
              <input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                {...register("confirmPassword")}
                className="w-full rounded-lg border border-transparent bg-[#f1f4f1] px-3.5 py-2.5 text-sm text-[#173d30] outline-none focus:border-[#24684d] focus:bg-white focus:ring-2 focus:ring-[#24684d]/20"
              />
              {errors.confirmPassword && (
                <p className="mt-1 text-xs text-[#991b1b]">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            <div className="rounded-xl bg-[#f3f6f3] p-3.5 text-xs text-[#657a70]">
              <p className="mb-2 font-semibold text-[#173d30]">
                Password requirements
              </p>
              <ul className="space-y-1">
                <li className="flex items-center gap-2">
                  <Check
                    size={14}
                    className={
                      watchedNew.length >= 12
                        ? "text-[#24684d]"
                        : "text-[#9cb0a4]"
                    }
                  />
                  <span>At least 12 characters</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check
                    size={14}
                    className={
                      watchedNew.length > 0 && watchedNew !== watchedCurrent
                        ? "text-[#24684d]"
                        : "text-[#9cb0a4]"
                    }
                  />
                  <span>Different from current password</span>
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="sf-btn-primary inline-flex flex-1 items-center justify-center gap-2 rounded-[8px] px-4 py-2.5 text-sm"
              >
                {isSubmitting && (
                  <Loader2
                    size={16}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {isSubmitting ? "Updating password…" : "Update password"}
                </span>
              </button>

              {!isMandatory && user && (
                <Link
                  href={resolveDefaultRoute(user)}
                  className="rounded-[8px] border border-[#d6e3d8] bg-white px-4 py-2.5 text-sm font-semibold text-[#34483e] hover:bg-[#e5f2e8] hover:text-[#173d30]"
                >
                  Cancel
                </Link>
              )}
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}

export default function ChangePasswordPage() {
  return (
    <RequireAuth allowPasswordChangeRequired>
      <ChangePasswordForm />
    </RequireAuth>
  );
}
