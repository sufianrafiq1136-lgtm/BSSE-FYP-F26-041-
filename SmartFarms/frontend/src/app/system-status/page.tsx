"use client";

import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowLeft, RefreshCw } from "lucide-react";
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
    <main className="min-h-screen bg-[#f3f6f3] px-6 py-12 text-[#34483e]">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center justify-between">
          <BrandMark compact />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#24684d] hover:underline"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back to portal
          </Link>
        </div>

        <section className="sf-card p-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#657a70]">
            SYSTEM / DIAGNOSTICS
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-[#d1fae5] text-[#047857]">
              <Activity size={20} aria-hidden="true" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-[#173d30]">
              System connection status
            </h1>
          </div>
          <p className="mt-2 text-sm text-[#657a70]">
            Live probe of the Next.js frontend, NestJS API (`GET /health`), and
            PostgreSQL database.
          </p>

          <div aria-live="polite">
            <dl className="my-6 divide-y divide-[#e2ebe3] border-y border-[#e2ebe3] text-sm">
              {[
                ["Frontend", "Running"],
                ["Backend", backend],
                ["PostgreSQL", database],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-3.5">
                  <dt className="text-[#657a70]">{label}</dt>
                  <dd className="font-semibold text-[#173d30]">{value}</dd>
                </div>
              ))}
            </dl>
            {!checking && error && (
              <p className="mb-4 rounded-xl bg-[#fef2f2] px-4 py-2.5 text-xs font-medium text-[#991b1b]">
                {error.message}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={checking}
            onClick={() => void refetch()}
            className="sf-btn-primary inline-flex items-center gap-2 rounded-[8px] px-4 py-2.5 text-sm"
          >
            <RefreshCw size={16} aria-hidden="true" />
            Retry connection
          </button>
        </section>
      </div>
    </main>
  );
}
