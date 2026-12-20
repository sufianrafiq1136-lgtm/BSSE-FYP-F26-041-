"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { SmartIcon } from "@/components/shared/smart-icon";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import {
  formatNumber,
  formatPkr,
  statusBadgeClass,
  statusLabel,
  type PowerOverviewResponse,
} from "./types";

export function usePower<T>(farm: string, path: string, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["power", user?.id, farm, path],
    enabled: !!farm && !!user && enabled,
    refetchInterval: 30000,
    queryFn: async ({ signal }) =>
      (
        await api.get<T>(`/api/v1/farms/${farm}/power/${path}`, {
          signal,
        })
      ).data,
  });
}

export function PowerSummary({
  farm,
  owner,
}: {
  farm: string;
  owner: boolean;
}) {
  const q = usePower<PowerOverviewResponse>(farm, "overview");
  return (
    <section className="sf-panel">
      <h2 className="mb-3">Power &amp; generator</h2>
      {q.isError ? (
        <p role="alert">
          Power monitoring could not be loaded.{" "}
          <button onClick={() => void q.refetch()}>Try again</button>
        </p>
      ) : !q.data ? (
        <p>Loading power status…</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="group rounded-xl border border-[#e2ebe3] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#657a70]">Main electricity</p>
              <SmartIcon name="power" size={28} animate="hover" />
            </div>
            <p className="mt-1">
              <span
                className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(q.data.mainSupply.status)}`}
              >
                {statusLabel(q.data.mainSupply.status)}
              </span>
            </p>
            <p className="mt-2 text-lg font-bold text-[#173d30]">
              {q.data.mainSupply.latestAmps == null
                ? "—"
                : `${formatNumber(q.data.mainSupply.latestAmps)} A`}
            </p>
          </div>
          <div className="group rounded-xl border border-[#e2ebe3] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#657a70]">Generator</p>
              <SmartIcon name="generator" size={28} animate="hover" />
            </div>
            <p className="mt-1">
              <span
                className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(q.data.generator.status)}`}
              >
                {statusLabel(q.data.generator.status)}
              </span>
            </p>
            <p className="mt-2 text-lg font-bold text-[#173d30]">
              {q.data.generator.latestAmps == null
                ? "—"
                : `${formatNumber(q.data.generator.latestAmps)} A`}
            </p>
          </div>
          <div className="group rounded-xl border border-[#e2ebe3] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#657a70]">Outages (24h)</p>
              <SmartIcon name="alerts" size={28} animate="hover" />
            </div>
            <p className="mt-2 text-lg font-bold text-[#173d30]">
              {q.data.mainSupply.outages24hCount} ·{" "}
              {formatNumber(q.data.mainSupply.outage24hMinutes, 1)} min
            </p>
            <p className="mt-1 text-xs text-[#657a70]">
              Cumulative gen: {formatNumber(q.data.generator.cumulativeRuntimeHours)} h
            </p>
          </div>
          {owner && q.data.financials && (
            <div className="group rounded-xl border border-[#e2ebe3] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#657a70]">Recorded diesel cost</p>
                <SmartIcon name="reports" size={28} animate="hover" />
              </div>
              <p className="mt-2 text-lg font-bold text-[#173d30]">
                {formatPkr(q.data.financials.actualDieselCostPkr)}
              </p>
              <p className="mt-1 text-xs text-[#657a70]">
                Est. {formatNumber(q.data.generator.estimatedDieselLiters)} L
              </p>
            </div>
          )}
        </div>
      )}
      <Link
        className="mt-4 inline-block text-sm font-medium text-[#24684d] underline"
        href={`/power/overview?farm=${farm}`}
      >
        Open power &amp; generator monitoring
      </Link>
    </section>
  );
}
