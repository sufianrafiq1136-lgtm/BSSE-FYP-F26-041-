"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { BrandMark } from "@/components/shared/brand-mark";
import { resolveDefaultRoute, useAuth } from "@/providers/auth-provider";

export default function HomePage() {
  const { user, status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "loading") return;
    if (status === "authenticated" && user) {
      router.replace(resolveDefaultRoute(user));
    } else {
      router.replace("/login");
    }
  }, [router, status, user]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#f3f6f3] px-6">
      <BrandMark />
      <div className="flex items-center gap-2 text-sm text-[#657a70]">
        <Loader2
          size={18}
          className="animate-spin text-[#24684d]"
          aria-hidden="true"
        />
        <span>Loading Smart Farms workspace…</span>
      </div>
    </main>
  );
}
