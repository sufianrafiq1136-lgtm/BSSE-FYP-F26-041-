"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { SmartIcon, type SmartIconName } from "@/components/shared/smart-icon";
import { useAuth } from "@/providers/auth-provider";
import { api } from "@/lib/api";
import { Sensor, number, stamp } from "./types";

function sensorIconName(type: string): SmartIconName {
  switch (type) {
    case "temperature":
      return "temperature";
    case "humidity":
      return "humidity";
    case "ammonia":
      return "ammonia";
    case "co2":
      return "co2";
    case "main_current":
      return "power";
    case "generator_current":
      return "generator";
    default:
      return "devices";
  }
}
export function useEnvironment<T>(farm: string, path: string, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["environment", user?.id, farm, path],
    enabled: !!farm && !!user && enabled,
    refetchInterval: 30000,
    queryFn: async ({ signal }) =>
      (
        await api.get<T>("/api/v1/farms/" + farm + "/environment/" + path, {
          signal,
        })
      ).data,
  });
}
export function Conditions({ nodes }: { nodes: Sensor[] }) {
  if (!nodes.length)
    return (
      <p className="sf-panel">
        No sensors match these filters. Register a sensor to begin monitoring.
      </p>
    );
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {nodes.map((n) => (
        <article className="sf-panel group min-w-0" key={n.id}>
          <div className="mb-2 flex items-start justify-between gap-2">
            <p className="text-xs uppercase tracking-wide">
              {n.shed_name} ·{" "}
              {n.source === "simulator" ? "Simulator data" : "Physical sensor"}
            </p>
            <SmartIcon name={sensorIconName(n.type)} size={32} animate="hover" />
          </div>
          <h2 className="my-2">{n.name}</h2>
          <p className="text-2xl font-bold text-[#173D30]">
            {number(n.value)} <span className="text-sm">{n.unit}</span>
          </p>
          <p className="my-2 text-sm">
            {n.status}
            {n.stale ? " · Reading is stale" : ""}
            {n.open_faults ? " · Inspection needed" : ""}
          </p>
          <p className="text-xs">Measured {stamp(n.measured_at)}</p>
          <p className="mt-1 text-xs">Received {stamp(n.received_at)}</p>
        </article>
      ))}
    </div>
  );
}
export function EnvironmentSummary({ farm }: { farm: string }) {
  const q = useEnvironment<Sensor[]>(farm, "conditions");
  return (
    <section className="sf-panel">
      <h2 className="mb-3">Shed environment</h2>
      {q.isError ? (
        <p role="alert">
          Monitoring could not be loaded.{" "}
          <button onClick={() => void q.refetch()}>Try again</button>
        </p>
      ) : q.data ? (
        <Conditions nodes={q.data.slice(0, 4)} />
      ) : (
        <p>Loading environmental conditions…</p>
      )}
      <Link
        className="mt-4 inline-block underline"
        href={"/environment/overview?farm=" + farm}
      >
        Open environmental monitoring
      </Link>
    </section>
  );
}
