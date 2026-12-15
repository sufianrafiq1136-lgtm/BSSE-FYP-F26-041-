"use client";

import { ArrowLeft, LogOut, ShieldX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/shared/brand-mark";
import {
  formatRoleLabel,
  resolveDefaultRoute,
  useAuth,
} from "@/providers/auth-provider";

export default function ForbiddenPage() {
  const { user, primaryRole, logout } = useAuth();
  const router = useRouter();
  const safeHome = user ? resolveDefaultRoute(user) : "/login";

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#fffdf7] px-4 py-12">
      <div className="w-full max-w-md text-center">
        <div className="mb-8 flex justify-center">
          <BrandMark compact />
        </div>
        <section className="sf-card p-8">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-[#f9e9e6] text-[#8d4242]">
            <ShieldX size={28} aria-hidden="true" />
          </div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#8b6500]">
            HTTP 403 • Access Restricted
          </p>
          <h1 className="font-display mt-2 text-3xl font-medium text-[#30291b]">
            Unauthorized Role Access
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#70695d]">
            Your current role (
            <strong className="text-[#30291b]">
              {formatRoleLabel(primaryRole)}
            </strong>
            ) is not permitted to view this workspace or perform this action.
            Permissions are enforced by the SmartFarms backend.
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href={safeHome}
              className="sf-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Go to my workspace
            </Link>
            {user && (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#e8ddc0] bg-white px-4 py-2.5 text-sm font-semibold text-[#6e675a] hover:bg-[#fff2bd] hover:text-[#8b6500]"
              >
                <LogOut size={16} aria-hidden="true" />
                Sign out
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
