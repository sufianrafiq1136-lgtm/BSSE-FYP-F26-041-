"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { BrandMark } from "@/components/shared/brand-mark";
import { ApiError } from "@/lib/api";
import { resolveDefaultRoute, useAuth } from "@/providers/auth-provider";

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Enter your username or email address.")
    .max(255),
  password: z.string().min(1, "Enter your password.").max(128),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function LoginPageContent() {
  const { user, status, login, sessionExpired, signOutReason, clearSessionExpired } =
    useAuth();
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
      const target =
        !user.mustChangePassword &&
        nextPath &&
        nextPath.startsWith("/") &&
        !nextPath.startsWith("//") &&
        nextPath !== "/login"
          ? nextPath
          : resolveDefaultRoute(user);
      router.replace(target);
    }
  }, [nextPath, router, status, user]);

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    setSubmitDetails([]);
    clearSessionExpired();

    try {
      const authenticated = await login(values.identifier, values.password);
      const target =
        !authenticated.mustChangePassword &&
        nextPath &&
        nextPath.startsWith("/") &&
        !nextPath.startsWith("//") &&
        nextPath !== "/login"
          ? nextPath
          : resolveDefaultRoute(authenticated);
      router.replace(target);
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
    <div className="min-h-screen bg-[#fffdf7] lg:grid lg:grid-cols-[420px_minmax(0,1fr)]">
      <aside className="hidden flex-col justify-between bg-[#30291b] p-10 text-[#f8f4e8] lg:flex">
        <div>
          <BrandMark darkSurface />
          <div className="mt-14">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#ffdf83]">
              Smart Poultry Operations
            </p>
            <h2 className="font-display mt-4 text-4xl leading-tight font-medium tracking-tight text-[#fffdf5]">
              Reliable oversight from platform to shed.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#e5ddc8]">
              Role-scoped access for platform administrators, farm owners, and
              farm managers. On-site farm workers authenticate exclusively
              through verified shed controllers.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#f4be1c]/20 bg-white/5 p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck
              size={20}
              className="mt-0.5 shrink-0 text-[#ffdf79]"
              aria-hidden="true"
            />
            <div className="text-xs leading-relaxed text-[#e5ddc8]">
              <p className="font-semibold text-[#fff2c6]">
                Protected Cookie Sessions
              </p>
              <p className="mt-1">
                Browser sessions use HttpOnly cookies with CSRF protection and
                automatic token rotation. Tokens are never stored in browser
                storage.
              </p>
            </div>
          </div>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <BrandMark />
          </div>

          <section className="sf-card p-7 sm:p-9">
            <div className="mb-6">
              <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-[#fff3c8] text-[#8b6500]">
                <Lock size={22} aria-hidden="true" />
              </div>
              <h1 className="font-display text-3xl font-medium tracking-tight text-[#30291b]">
                Sign in
              </h1>
              <p className="mt-2 text-sm text-[#70695d]">
                Enter your SmartFarms username or email to access your
                authorized workspace.
              </p>
            </div>

            {showExpiredBanner && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-xl bg-[#fff0b8] px-4 py-3 text-xs font-medium text-[#735100]"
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
                className="mb-5 flex items-start gap-2.5 rounded-xl bg-[#fff2c2] px-4 py-3 text-xs font-medium text-[#795a00]"
              >
                <CheckCircle2
                  size={16}
                  className="mt-0.5 shrink-0"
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
                  htmlFor="identifier"
                  className="mb-1.5 block text-xs font-bold text-[#504838]"
                >
                  Username or email
                </label>
                <input
                  id="identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="e.g. superadmin or owner@farm.com"
                  {...register("identifier")}
                  className="w-full rounded-xl border border-[#e9dfc4] bg-white px-3.5 py-2.5 text-sm text-[#30291d] outline-none transition focus:border-[#dbb13f] focus:ring-3 focus:ring-[#e5ad00]/20"
                />
                {errors.identifier && (
                  <p className="mt-1 text-xs text-[#8d4242]">
                    {errors.identifier.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-xs font-bold text-[#504838]"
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
                    className="w-full rounded-xl border border-[#e9dfc4] bg-white py-2.5 pr-11 pl-3.5 text-sm text-[#30291d] outline-none transition focus:border-[#dbb13f] focus:ring-3 focus:ring-[#e5ad00]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-[#70695d] hover:bg-[#fff3c8] hover:text-[#30291b]"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs text-[#8d4242]">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="sf-btn-primary mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm shadow-sm"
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

            <div className="mt-6 border-t border-[#efe5c6] pt-4 text-xs leading-relaxed text-[#70695d]">
              <p>
                <strong className="text-[#30291b]">Farm Workers:</strong>{" "}
                Smartphone and web login is restricted. Use your farm&apos;s
                verified on-site controller terminal.
              </p>
            </div>
          </section>

          <div className="mt-5 flex items-center justify-between px-1 text-xs text-[#70695d]">
            <span>SmartFarms Web Portal</span>
            <Link
              href="/system-status"
              className="font-semibold text-[#8b6500] hover:underline"
            >
              System connection status
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#fffdf7]">
          <Loader2
            size={24}
            className="animate-spin text-[#8b6500]"
            aria-hidden="true"
          />
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
