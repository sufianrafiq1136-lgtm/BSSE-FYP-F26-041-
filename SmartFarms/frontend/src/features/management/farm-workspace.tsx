"use client";
import { useState } from "react";
import { EnvironmentSummary } from "../environment/summary";
import { HeatStressSummary } from "../heat-stress/summary";
import { PowerSummary } from "../power/summary";
import { OwnerCostSummary } from "../costing/summary";
import type { Batch } from "../production/types";
import Link from "next/link";
import { api } from "@/lib/api";
import { AppShell } from "@/components/layout/app-shell";
import { RequireAuth } from "@/components/auth/require-auth";
import { formatRoleLabel, useAuth } from "@/providers/auth-provider";
import type {
  AuthMembership,
  ControllerDeviceSummary,
  FarmRole,
} from "@/types/auth";
import {
  AccountFields,
  AccountValues,
  Field,
  Records,
  SaveForm,
  StatusSelect,
  Summary,
  useRecords,
} from "./controls";

type View = "overview" | "sheds" | "team" | "devices";
type Shed = { id: string; name: string; isActive: boolean };
type Member = Shed & { username: string; role: FarmRole };
const titles = {
  overview: "Farm overview",
  sheds: "Sheds",
  team: "Farm team",
  devices: "Controller devices",
};

function FarmRecords({
  farm,
  view,
  home,
}: {
  farm: AuthMembership;
  view: View;
  home: string;
}) {
  const owner = farm.role === "FARM_OWNER";
  const path = "farms/" + farm.farmId;
  const base = "/api/v1/" + path;
  const production = useRecords<Batch>(
    path + "/batches",
    view === "overview" && farm.role !== "FARM_WORKER",
  );
  const sheds = useRecords<Shed>(path + "/sheds", farm.role !== "FARM_WORKER");
  const members = useRecords<Member>(
    path + "/members",
    farm.role !== "FARM_WORKER",
  );
  const devices = useRecords<ControllerDeviceSummary>(path + "/devices", owner);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [credential, setCredential] = useState<{
    deviceIdentifier: string;
    deviceKey: string;
  } | null>(null);
  const matches = (row: Shed, more = "") =>
    (row.name + " " + more).toLowerCase().includes(search.toLowerCase()) &&
    (status === "all" || row.isActive === (status === "active"));
  const roles = (current = "FARM_WORKER") => (
    <label>
      Role
      <select name="role" defaultValue={current}>
        <option value="FARM_WORKER">Farm worker</option>
        {owner && <option value="FARM_MANAGER">Farm manager</option>}
      </select>
    </label>
  );
  if (farm.role === "FARM_WORKER" || (view === "devices" && !owner))
    return (
      <p>
        Select a farm where you manage{" "}
        {view === "devices" ? "controllers" : "operations"}.
      </p>
    );
  if (sheds.isError || members.isError || (owner && devices.isError))
    return (
      <p role="alert">
        Could not load farm records.{" "}
        <button
          onClick={() => {
            void sheds.refetch();
            void members.refetch();
            if (owner) void devices.refetch();
          }}
        >
          Try again
        </button>
      </p>
    );
  if (!sheds.data || !members.data || (owner && !devices.data))
    return <p>Loading farm records…</p>;
  if (view === "overview")
    return (
      <>
        <Summary
          items={[
            ["Active sheds", sheds.data.filter((s) => s.isActive).length],
            [
              "Active team members",
              members.data.filter((m) => m.isActive).length,
            ],
            ...(owner
              ? [
                  [
                    "Active controllers",
                    devices.data!.filter((d) => d.isActive).length,
                  ] as [string, number],
                ]
              : []),
          ]}
        />
        <section className="sf-panel">
          <h2>Flock production</h2>
          {production.data ? (
            <p>
              {production.data.filter((b) => b.status === "Active").length}{" "}
              active batches ·{" "}
              {production.data
                .filter((b) => b.status === "Active")
                .reduce((n, b) => n + (b.live ?? 0), 0)}{" "}
              recorded live birds
            </p>
          ) : (
            <p>
              {production.isError
                ? "Production records unavailable."
                : "Loading batches…"}
            </p>
          )}
          <Link
            className="underline"
            href={"/production/batches?farm=" + farm.farmId}
          >
            View batches and daily records
          </Link>
        </section>
        <EnvironmentSummary farm={farm.farmId} />
        <HeatStressSummary farm={farm.farmId} />
        <PowerSummary farm={farm.farmId} owner={owner} />
        {owner && <OwnerCostSummary farm={farm.farmId} />}
        <section className="sf-panel">
          <h2>Manage this farm</h2>
          <div className="flex flex-wrap gap-4">
            {(["sheds", "team", ...(owner ? ["devices"] : [])] as View[]).map(
              (v) => (
                <Link
                  className="sf-btn-primary rounded-lg px-4 py-2"
                  key={v}
                  href={home + "/" + v + "?farm=" + farm.farmId}
                >
                  {titles[v]}
                </Link>
              ),
            )}
          </div>
        </section>
      </>
    );
  return (
    <>
      {view === "sheds" && owner && (
        <section className="sf-panel">
          <h2>Add a shed</h2>
          <SaveForm
            submit="Add shed"
            refresh={sheds.refetch}
            action={(d) => api.post(base + "/sheds", { name: d.get("name") })}
          >
            <Field name="name" label="Shed name" />
          </SaveForm>
        </section>
      )}
      {view === "team" && (
        <section className="sf-panel">
          <h2>Add a team member</h2>
          <SaveForm
            submit="Add team member"
            refresh={members.refetch}
            action={(d) =>
              api.post(base + "/members", {
                ...AccountValues(d),
                role: d.get("role"),
              })
            }
          >
            <AccountFields />
            {roles()}
          </SaveForm>
        </section>
      )}
      {view === "devices" && (
        <section className="sf-panel">
          <h2>Register a controller</h2>
          <SaveForm
            submit="Register controller"
            refresh={devices.refetch}
            action={async (d) =>
              setCredential(
                (await api.post(base + "/devices", { name: d.get("name") }))
                  .data,
              )
            }
          >
            <Field label="Controller name" name="name" />
          </SaveForm>
          {credential && (
            <div role="status" className="sf-summary-banner mt-4 p-4">
              <strong>Save these details to set up the controller</strong>
              <p>Controller ID: {credential.deviceIdentifier}</p>
              <p className="break-all">Setup key: {credential.deviceKey}</p>
              <button onClick={() => setCredential(null)}>
                Hide setup key
              </button>
            </div>
          )}
        </section>
      )}
      <section className="sf-panel">
        <h2>{titles[view]}</h2>
        <div className="sf-toolbar">
          <label>
            Search
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label>
            Status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All records</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
        </div>
        {view === "sheds" && (
          <Records
            headers={["Shed", "Status", ...(owner ? ["Actions"] : [])]}
            rows={sheds.data
              .filter((s) => matches(s))
              .map((s) => ({
                id: s.id,
                cells: [
                  s.name,
                  s.isActive ? "Active" : "Inactive",
                  ...(owner
                    ? [
                        <details key={s.id}>
                          <summary>Edit shed</summary>
                          <SaveForm
                            submit="Save shed"
                            refresh={sheds.refetch}
                            action={(d) =>
                              api.patch(base + "/sheds/" + s.id, {
                                name: d.get("name"),
                                isActive: d.get("status") === "active",
                              })
                            }
                          >
                            <Field
                              label="Shed name"
                              name="name"
                              value={s.name}
                            />
                            <StatusSelect active={s.isActive} />
                          </SaveForm>
                        </details>,
                      ]
                    : []),
                ],
              }))}
            empty="No matching sheds."
          />
        )}
        {view === "team" && (
          <Records
            headers={["Name", "Username", "Role", "Status", "Actions"]}
            rows={members.data
              .filter((m) =>
                matches(m, m.username + " " + formatRoleLabel(m.role)),
              )
              .map((m) => ({
                id: m.id,
                cells: [
                  m.name,
                  m.username,
                  formatRoleLabel(m.role),
                  m.isActive ? "Active" : "Inactive",
                  m.role === "FARM_OWNER" ||
                  (!owner && m.role !== "FARM_WORKER") ? (
                    "—"
                  ) : (
                    <details key={m.id}>
                      <summary>Edit assignment</summary>
                      <SaveForm
                        submit="Save assignment"
                        refresh={members.refetch}
                        action={(d) =>
                          api.patch(base + "/members/" + m.id, {
                            role: d.get("role"),
                            isActive: d.get("status") === "active",
                          })
                        }
                      >
                        {roles(m.role)}
                        <StatusSelect active={m.isActive} />
                      </SaveForm>
                    </details>
                  ),
                ],
              }))}
            empty="No matching team members."
          />
        )}
        {view === "devices" && (
          <Records
            headers={["Controller", "Device ID", "Status", "Actions"]}
            rows={(devices.data ?? [])
              .filter((d) => matches(d, d.deviceIdentifier))
              .map((d) => ({
                id: d.id,
                cells: [
                  d.name,
                  d.deviceIdentifier,
                  d.isActive ? "Active" : "Inactive",
                  d.isActive ? (
                    <details key={d.id}>
                      <summary>Manage controller</summary>
                      <SaveForm
                        submit="Replace setup key"
                        refresh={devices.refetch}
                        action={async () =>
                          setCredential(
                            (
                              await api.post(
                                base + "/devices/" + d.id + "/rotate-key",
                              )
                            ).data,
                          )
                        }
                      />
                      <SaveForm
                        submit="Revoke controller access"
                        refresh={devices.refetch}
                        action={async () => {
                          await api.patch(
                            base + "/devices/" + d.id + "/revoke",
                          );
                          setCredential(null);
                        }}
                      />
                    </details>
                  ) : (
                    "—"
                  ),
                ],
              }))}
            empty="No matching controllers."
          />
        )}
      </section>
    </>
  );
}

function Workspace({ view, home }: { view: View; home: string }) {
  const { user } = useAuth();
  const [selected, setSelected] = useState(() =>
    typeof window === "undefined"
      ? ""
      : (new URLSearchParams(window.location.search).get("farm") ?? ""),
  );
  const farm =
    user?.memberships.find((m) => m.farmId === selected) ??
    user?.memberships.find((m) => m.role !== "FARM_WORKER");
  return (
    <AppShell
      eyebrow="FARM MANAGEMENT"
      pageTitle={titles[view]}
      subtitle={farm?.farmName}
      selectedFarmId={farm?.farmId}
      onSelectFarmId={(id) => {
        setSelected(id);
        const url = new URL(window.location.href);
        url.searchParams.set("farm", id);
        window.history.replaceState(null, "", url);
      }}
    >
      {farm ? (
        <FarmRecords key={farm.farmId} farm={farm} view={view} home={home} />
      ) : (
        <p>No assigned farms.</p>
      )}
    </AppShell>
  );
}
export function FarmPage({
  view,
  role,
}: {
  view: View;
  role: "owner" | "manager";
}) {
  return (
    <RequireAuth
      allowedRoles={[role === "owner" ? "FARM_OWNER" : "FARM_MANAGER"]}
    >
      <Workspace home={"/dashboard/" + role} view={view} />
    </RequireAuth>
  );
}
