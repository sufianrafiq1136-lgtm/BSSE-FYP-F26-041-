"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import {
  resolvePrimaryRole,
  useAuth,
  type EffectiveRole,
} from "@/providers/auth-provider";

interface RequireAuthProps {
  children: ReactNode;
  allowedRoles?: EffectiveRole[];
  allowPasswordChangeRequired?: boolean;
}

export function RequireAuth({
  children,
  allowedRoles,
  allowPasswordChangeRequired = false,
}: RequireAuthProps) {
  const { user, status, signOutReason } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const primaryRole = resolvePrimaryRole(user);
  const roleAllowed =
    !allowedRoles ||
    allowedRoles.length === 0 ||
    allowedRoles.includes(primaryRole);

  useEffect(() => {
    if (status === "loading") return;

    if (status === "unauthenticated" || !user) {
      const params = new URLSearchParams();
      if (signOutReason) {
        params.set("reason", signOutReason);
      }
      if (
        pathname &&
        pathname.startsWith("/") &&
        pathname !== "/login" &&
        pathname !== "/change-password" &&
        pathname !== "/forbidden"
      ) {
        params.set("next", pathname);
      }
      const query = params.toString();
      router.replace(query ? `/login?${query}` : "/login");
      return;
    }

    if (user.mustChangePassword && !allowPasswordChangeRequired) {
      router.replace("/change-password");
      return;
    }

    if (!roleAllowed) {
      router.replace("/forbidden");
    }
  }, [
    allowPasswordChangeRequired,
    pathname,
    roleAllowed,
    router,
    signOutReason,
    status,
    user,
  ]);

  if (
    status === "loading" ||
    status === "unauthenticated" ||
    !user ||
    (user.mustChangePassword && !allowPasswordChangeRequired) ||
    !roleAllowed
  ) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f3f6f3] px-6 text-[#34483e]">
        <Loader2
          size={28}
          className="animate-spin text-[#24684d]"
          aria-hidden="true"
        />
        <p className="text-sm font-medium text-[#657a70]">
          Verifying your Smart Farms session…
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
