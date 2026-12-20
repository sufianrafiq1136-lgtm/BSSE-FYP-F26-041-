"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Users,
  Warehouse,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { BrandMark } from "@/components/shared/brand-mark";
import { ApiError } from "@/lib/api";
import {
  resolveDefaultRoute,
  resolvePrimaryRole,
  useAuth,
} from "@/providers/auth-provider";
import type { AuthUser } from "@/types/auth";

function resolvePostLoginTarget(
  user: AuthUser,
  nextPath: string | null,
): string {
  const defaultRoute = resolveDefaultRoute(user);
  if (
    user.mustChangePassword ||
    !nextPath ||
    !nextPath.startsWith("/") ||
    nextPath.startsWith("//") ||
    nextPath === "/login" ||
    nextPath === "/forbidden"
  ) {
    return defaultRoute;
  }
  const role = resolvePrimaryRole(user);
  if (nextPath.startsWith("/dashboard/admin") && role !== "SUPER_ADMIN") {
    return defaultRoute;
  }
  if (nextPath.startsWith("/dashboard/owner") && role !== "FARM_OWNER") {
    return defaultRoute;
  }
  if (nextPath.startsWith("/dashboard/manager") && role !== "FARM_MANAGER") {
    return defaultRoute;
  }
  if (nextPath.startsWith("/dashboard/worker") && role !== "FARM_WORKER") {
    return defaultRoute;
  }
  if (nextPath.startsWith("/costing") && role !== "FARM_OWNER") {
    return defaultRoute;
  }
  return nextPath;
}

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Enter your email or username.")
    .max(255),
  password: z.string().min(1, "Enter your password.").max(128),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function LoginPageContent() {
  const {
    user,
    status,
    login,
    sessionExpired,
    signOutReason,
    clearSessionExpired,
  } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const reason = searchParams.get("reason");
  const nextPath = searchParams.get("next");

  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitDetails, setSubmitDetails] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
  });

  useEffect(() => {
    if (status === "authenticated" && user) {
      router.replace(resolvePostLoginTarget(user, nextPath));
    }
  }, [nextPath, router, status, user]);

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    setSubmitDetails([]);
    clearSessionExpired();

    try {
      const authenticated = await login(values.identifier, values.password);
      router.replace(resolvePostLoginTarget(authenticated, nextPath));
    } catch (error) {
      if (error instanceof ApiError) {
        setSubmitError(error.message);
        setSubmitDetails(error.details ?? []);
      } else {
        setSubmitError("Unable to sign in right now. Please try again.");
      }
    }
  };

  const showExpiredBanner = reason === "expired" || sessionExpired;
  const showPasswordChangedBanner =
    reason === "password-changed" || signOutReason === "password-changed";

  return (
    <div className="min-h-screen bg-[#f3f6f3] text-[#34483e] lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-4 lg:p-4">
      {/* V5 Account Workspace Floating Sidebar (Public Register omitted per RBAC) */}
      <aside className="sf-sidebar sticky top-4 hidden h-[calc(100vh-2rem)] flex-col p-4 lg:flex">
        <div className="mb-6 px-1">
          <BrandMark />
        </div>
        <p className="mb-2.5 px-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#173d30]">
          ACCOUNT WORKSPACE
        </p>
        <nav aria-label="Account navigation" className="space-y-1">
          <Link
            href="/login"
            className="flex min-h-[38px] items-center gap-2.5 rounded-[8px] bg-[#e5f2e8] px-2 py-1.5 text-[13px] font-bold text-[#173d30]"
          >
            <span className="grid h-7 w-7 place-items-center rounded-[7px] bg-[#e0f2fe] text-[#0369a1]">
              <Users size={15} aria-hidden="true" />
            </span>
            <span>Sign in</span>
          </Link>
          <Link
            href="/system-status"
            className="flex min-h-[38px] items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-[13px] font-normal text-[#34483e] hover:bg-[#f3f6f3]"
          >
            <span className="grid h-7 w-7 place-items-center rounded-[7px] bg-[#d1fae5] text-[#047857]">
              <Activity size={15} aria-hidden="true" />
            </span>
            <span>System status</span>
          </Link>
        </nav>

        <div className="mt-auto rounded-xl bg-[#f3f6f3] p-3 text-[11px] leading-relaxed text-[#657a70]">
          <p className="font-semibold text-[#173d30]">Protected access</p>
          <p className="mt-1">
            Ask your administrator for a username and temporary password.
          </p>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col px-4 py-6 sm:px-8 lg:min-h-0 lg:px-6 lg:py-4">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <div className="mb-3 lg:hidden">
              <BrandMark compact />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#657a70]">
              ACCOUNT / SIGN IN
            </p>
            <div className="mt-1.5 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-[#e0f2fe] text-[#0369a1]">
                <Users size={20} aria-hidden="true" />
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-[#173d30] sm:text-3xl">
                Sign in
              </h1>
            </div>
            <p className="mt-1 text-xs text-[#657a70]">
              Smart Farms • Secure role-based portal
            </p>
          </div>
          <Link
            href="/system-status"
            className="sf-btn-primary hidden rounded-[8px] px-4 py-2 text-xs sm:inline-flex"
          >
            System status
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-4">
          <section className="sf-card w-full max-w-[460px] p-7 sm:p-9">
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-[#dff6fb] text-[#0284c7]">
                <Warehouse size={28} strokeWidth={1.7} aria-hidden="true" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-[#173d30]">
                Welcome back
              </h2>
              <p className="mt-1 text-xs text-[#657a70]">
                Sign in with your authorized Smart Farms account.
              </p>
            </div>

            {showExpiredBanner && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-xl bg-[#fef3c7] px-4 py-3 text-xs font-medium text-[#92400e]"
              >
                <AlertCircle
                  size={16}
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Your previous session expired or was revoked. Please sign in
                  again.
                </span>
              </div>
            )}

            {showPasswordChangedBanner && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-xl bg-[#e5f2e8] px-4 py-3 text-xs font-medium text-[#173d30]"
              >
                <CheckCircle2
                  size={16}
                  className="mt-0.5 shrink-0 text-[#24684d]"
                  aria-hidden="true"
                />
                <span>
                  Your password was updated and previous sessions were signed
                  out. Sign in with your new password.
                </span>
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="mb-4 rounded-xl bg-[#fef2f2] px-4 py-3 text-xs text-[#991b1b]"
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
                  htmlFor="identifier"
                  className="mb-1.5 block text-xs font-bold text-[#173d30]"
                >
                  Email or username
                </label>
                <input
                  id="identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="e.g. superadmin or owner@farm.com"
                  {...register("identifier")}
                  className="w-full rounded-lg border border-transparent bg-[#f1f4f1] px-3.5 py-2.5 text-sm text-[#173d30] outline-none transition focus:border-[#24684d] focus:bg-white focus:ring-2 focus:ring-[#24684d]/20"
                />
                {errors.identifier && (
                  <p className="mt-1 text-xs text-[#991b1b]">
                    {errors.identifier.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-xs font-bold text-[#173d30]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    {...register("password")}
                    className="w-full rounded-lg border border-transparent bg-[#f1f4f1] py-2.5 pr-11 pl-3.5 text-sm text-[#173d30] outline-none transition focus:border-[#24684d] focus:bg-white focus:ring-2 focus:ring-[#24684d]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-[#657a70] hover:bg-[#e5f2e8] hover:text-[#173d30]"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs text-[#991b1b]">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="sf-btn-primary mt-2 inline-flex w-full items-center justify-center gap-2 rounded-[8px] px-4 py-2.5 text-sm"
              >
                {isSubmitting && (
                  <Loader2
                    size={16}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>{isSubmitting ? "Signing in…" : "Sign in"}</span>
              </button>
            </form>

            <div className="mt-6 border-t border-[#e2ebe3] pt-4 text-xs leading-relaxed text-[#657a70]">
              <p>
                <strong className="text-[#173d30]">Farm Workers:</strong>{" "}
                Smartphone and web login is restricted. Authenticate on your
                farm&apos;s verified on-site controller terminal.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f3f6f3]">
          <Loader2
            size={24}
            className="animate-spin text-[#24684d]"
            aria-hidden="true"
          />
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
