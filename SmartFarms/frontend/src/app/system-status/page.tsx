"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw } from "lucide-react";
import Link from "next/link";
import { BrandMark } from "@/components/shared/brand-mark";
import { ApiError } from "@/lib/api";
import { fetchHealth, isDatabaseDown } from "@/services/health";

export default function SystemStatusPage() {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => fetchHealth(signal),
    retry: false,
    networkMode: "always",
  });
  const failure = error instanceof ApiError ? error : undefined;
  const checking = isFetching || (!data && !error);
  let backend = "Checking…";
  let database = "Checking…";
  if (error && !checking) {
    backend = failure?.status ? "Reachable" : "Unreachable";
    database = failure && isDatabaseDown(failure) ? "Unavailable" : "Unknown";
  } else if (data && !checking) {
    backend = "Reachable";
    database = "Connected";
  }

  return (
    <main className="min-h-screen bg-[#fffdf7] px-6 py-14 text-[#30291d]">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center justify-between">
          <BrandMark compact />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8b6500] hover:underline"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back to portal
          </Link>
        </div>

        <section className="sf-card p-8">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#8b6500]">
            Diagnostics
          </p>
          <h1 className="font-display mt-1 text-3xl font-medium tracking-tight text-[#30291b]">
            System connection status
          </h1>
          <p className="mt-2 text-sm text-[#70695d]">
            Live probe of the Next.js frontend, NestJS API (`GET /health`), and
            PostgreSQL database.
          </p>

          <div aria-live="polite">
            <dl className="my-6 divide-y divide-[#efe5c6] border-y border-[#efe5c6] text-sm">
              {[
                ["Frontend", "Running"],
                ["Backend", backend],
                ["PostgreSQL", database],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-3.5">
                  <dt className="text-[#70695d]">{label}</dt>
                  <dd className="font-semibold text-[#30291b]">{value}</dd>
                </div>
              ))}
            </dl>
            {!checking && error && (
              <p className="mb-4 rounded-xl bg-[#f9e9e6] px-4 py-2.5 text-xs font-medium text-[#8d4242]">
                {error.message}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={checking}
            onClick={() => void refetch()}
            className="sf-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm"
          >
            <RefreshCw size={16} aria-hidden="true" />
            Retry connection
          </button>
        </section>
      </div>
    </main>
  );
}
