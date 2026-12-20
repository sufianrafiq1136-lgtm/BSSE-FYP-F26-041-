"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { SmartIcon } from "@/components/shared/smart-icon";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import {
  fmtNum,
  riskBadgeClass,
  type HeatStressOverviewResponse,
} from "./types";

export function useHeatStress<T>(farm: string, path: string, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["heat-stress", user?.id, farm, path],
    enabled: !!farm && !!user && enabled,
    refetchInterval: 30000,
    queryFn: async ({ signal }) =>
      (
        await api.get<T>(`/api/v1/farms/${farm}/heat-stress/${path}`, {
          signal,
        })
      ).data,
  });
}

export function HeatStressSummary({ farm }: { farm: string }) {
  const q = useHeatStress<HeatStressOverviewResponse>(farm, "overview");
  return (
    <section className="sf-panel">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <SmartIcon name="cooling" size={30} animate="hover" />
          <h2 className="!mb-0">Heat-stress risk &amp; forecasts</h2>
        </div>
        {q.data && (
          <span className="rounded-full bg-[#e5f2e8] px-2.5 py-0.5 text-xs font-semibold text-[#24684d]">
            {q.data.modelStatus.available
              ? `AI model: ${q.data.modelStatus.modelVersion}`
              : "Persistence baseline fallback"}
          </span>
        )}
      </div>
      {q.isError ? (
        <p role="alert">
          Heat-stress overview could not be loaded.{" "}
          <button onClick={() => void q.refetch()}>Try again</button>
        </p>
      ) : !q.data ? (
        <p>Loading heat-stress status…</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#e2ebe3] p-3">
            <p className="text-xs text-[#657a70]">High / Medium risk sheds</p>
            <p className="mt-1 text-xl font-bold text-[#173d30]">
              {q.data.counts.High} High · {q.data.counts.Medium} Medium
            </p>
            <p className="text-xs text-[#657a70]">
              {q.data.counts.Low} Low · {q.data.counts.Unknown} Unknown
            </p>
          </div>
          {q.data.sheds.slice(0, 3).map((s) => (
            <div key={s.shedId} className="rounded-xl border border-[#e2ebe3] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-[#173d30]">
                  {s.shedName}
                </p>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${riskBadgeClass(s.riskLevel)}`}
                >
                  {s.riskLevel}
                </span>
              </div>
              <p className="mt-1 text-lg font-bold text-[#173d30]">
                {s.temperatureC == null ? "—" : `${fmtNum(s.temperatureC)} °C`}
                {s.thi != null ? ` · THI ${fmtNum(s.thi)}` : ""}
              </p>
              <p className="text-xs text-[#657a70]">
                {s.forecasts.length
                  ? `1h forecast: ${fmtNum(s.forecasts[0].predicted_temp_c)} °C`
                  : "No forecast yet"}
              </p>
            </div>
          ))}
        </div>
      )}
      <Link
        className="mt-4 inline-block text-sm font-medium text-[#24684d] underline"
        href={`/heat-stress/overview?farm=${farm}`}
      >
        Open heat-stress &amp; forecasting
      </Link>
    </section>
  );
}
