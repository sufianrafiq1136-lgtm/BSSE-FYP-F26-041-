"use client";

import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { ApiError } from "@/lib/api";
import { fetchHealth, isDatabaseDown } from "@/services/health";

export default function Home() {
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
    <main className="min-h-screen bg-stone-100 px-6 py-16 font-sans text-stone-900">
      <section className="mx-auto max-w-xl rounded-xl border border-stone-300 bg-white p-8">
        <h1 className="text-4xl font-semibold tracking-tight">SmartFarms</h1>
        <h2 className="mt-2 text-stone-600">Development connection status</h2>
        <div aria-live="polite">
          <dl className="my-6 divide-y divide-stone-200 border-y border-stone-200">
            {[
              ["Frontend", "Running"],
              ["Backend", backend],
              ["PostgreSQL", database],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt>{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {!checking && error && (
            <p className="mb-4 text-red-800">{error.message}</p>
          )}
        </div>
        <button
          type="button"
          disabled={checking}
          onClick={() => void refetch()}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-900 px-4 py-2 text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          <RefreshCw size={16} aria-hidden="true" /> Retry connection
        </button>
      </section>
    </main>
  );
}
