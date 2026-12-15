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
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#fffdf7] px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex items-center justify-between">
          <BrandMark compact />
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e8ddc0] bg-white px-3 py-1.5 text-xs font-semibold text-[#6e675a] hover:bg-[#fff2bd] hover:text-[#8b6500]"
          >
            <LogOut size={14} aria-hidden="true" />
            Sign out
          </button>
        </div>

        <section className="sf-card p-7 sm:p-9">
          <div className="mb-6">
            <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-[#fff3c8] text-[#8b6500]">
              <KeyRound size={22} aria-hidden="true" />
            </div>
            <h1 className="font-display text-3xl font-medium tracking-tight text-[#30291b]">
              {isMandatory ? "Set a permanent password" : "Change password"}
            </h1>
            <p className="mt-2 text-sm text-[#70695d]">
              Signed in as{" "}
              <strong className="text-[#30291b]">{user?.username}</strong>.
              Updating your password revokes all active sessions and requires a
              fresh sign-in.
            </p>
          </div>

          {isMandatory && (
            <div
              role="status"
              className="mb-5 flex items-start gap-2.5 rounded-xl bg-[#fff0b8] px-4 py-3 text-xs font-medium text-[#735100]"
            >
              <ShieldAlert
                size={16}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                Your account is using a temporary credential. You must set a new
                permanent password before accessing your SmartFarms dashboard.
              </span>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="mb-5 rounded-xl bg-[#f9e9e6] px-4 py-3 text-xs text-[#8d4242]"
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
                className="mb-1.5 block text-xs font-bold text-[#504838]"
              >
                Current password
              </label>
              <input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                {...register("currentPassword")}
                className="w-full rounded-xl border border-[#e9dfc4] bg-white px-3.5 py-2.5 text-sm text-[#30291d] outline-none focus:border-[#dbb13f] focus:ring-3 focus:ring-[#e5ad00]/20"
              />
              {errors.currentPassword && (
                <p className="mt-1 text-xs text-[#8d4242]">
                  {errors.currentPassword.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="newPassword"
                className="mb-1.5 block text-xs font-bold text-[#504838]"
              >
                New password
              </label>
              <input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                {...register("newPassword")}
                className="w-full rounded-xl border border-[#e9dfc4] bg-white px-3.5 py-2.5 text-sm text-[#30291d] outline-none focus:border-[#dbb13f] focus:ring-3 focus:ring-[#e5ad00]/20"
              />
              {errors.newPassword && (
                <p className="mt-1 text-xs text-[#8d4242]">
                  {errors.newPassword.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="mb-1.5 block text-xs font-bold text-[#504838]"
              >
                Confirm new password
              </label>
              <input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                {...register("confirmPassword")}
                className="w-full rounded-xl border border-[#e9dfc4] bg-white px-3.5 py-2.5 text-sm text-[#30291d] outline-none focus:border-[#dbb13f] focus:ring-3 focus:ring-[#e5ad00]/20"
              />
              {errors.confirmPassword && (
                <p className="mt-1 text-xs text-[#8d4242]">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[#efe5c6] bg-[#fffdf7] p-3.5 text-xs text-[#70695d]">
              <p className="mb-2 font-semibold text-[#504838]">
                Password requirements
              </p>
              <ul className="space-y-1">
                <li className="flex items-center gap-2">
                  <Check
                    size={14}
                    className={
                      watchedNew.length >= 12
                        ? "text-[#8b6500]"
                        : "text-[#c8bd9f]"
                    }
                  />
                  <span>At least 12 characters</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check
                    size={14}
                    className={
                      watchedNew.length > 0 && watchedNew !== watchedCurrent
                        ? "text-[#8b6500]"
                        : "text-[#c8bd9f]"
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
                className="sf-btn-primary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm shadow-sm"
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
                  className="rounded-xl border border-[#e8ddc0] bg-white px-4 py-3 text-sm font-semibold text-[#6e675a] hover:bg-[#fff2bd] hover:text-[#8b6500]"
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
