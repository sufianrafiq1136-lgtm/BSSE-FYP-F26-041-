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
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#f3f6f3] px-4 py-12">
      <div className="w-full max-w-md text-center">
        <div className="mb-8 flex justify-center">
          <BrandMark compact />
        </div>
        <section className="sf-card p-8">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-[#fef2f2] text-[#991b1b]">
            <ShieldX size={28} aria-hidden="true" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#657a70]">
            HTTP 403 • Access Restricted
          </p>
          <h1 className="mt-2 text-2xl font-bold text-[#173d30]">
            Unauthorized Role Access
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#657a70]">
            Your current role (
            <strong className="text-[#173d30]">
              {formatRoleLabel(primaryRole)}
            </strong>
            ) is not permitted to access this workspace. Permissions are
            enforced by the Smart Farms backend.
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href={safeHome}
              className="sf-btn-primary inline-flex items-center justify-center gap-2 rounded-[8px] px-4 py-2.5 text-sm"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Go to my workspace
            </Link>
            {user && (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center justify-center gap-2 rounded-[8px] border border-[#d6e3d8] bg-white px-4 py-2.5 text-sm font-semibold text-[#34483e] hover:bg-[#e5f2e8] hover:text-[#173d30]"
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
