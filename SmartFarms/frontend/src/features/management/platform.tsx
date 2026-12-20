"use client";

import { Building2, Shield, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { api } from "@/lib/api";
import { TILE_TONE_CLASSES } from "@/lib/navigation";
import {
  AccountFields,
  AccountValues,
  Field,
  SaveForm,
  StatusSelect,
  Summary,
  useRecords,
} from "./controls";

type Farm = { id: string; name: string; code: string; isActive: boolean };
type Owner = {
  id: string;
  name: string;
  username: string;
  farmId: string;
  farm: string;
  isActive: boolean;
  status: string;
};
type View = "overview" | "farms" | "owners";
const base = "/api/v1/platform/farms";

function Platform({ view }: { view: View }) {
  const farms = useRecords<Farm>("platform/farms");
  const owners = useRecords<Owner>("platform/owners");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const allFarms = farms.data ?? [];
  const allOwners = owners.data ?? [];
  const uniqueOwners = [...new Map(allOwners.map((o) => [o.id, o])).values()];
  const visibleFarms = allFarms.filter(
    (f) =>
      (status === "all" || f.isActive === (status === "active")) &&
      (f.name + " " + f.code).toLowerCase().includes(search.toLowerCase()),
  );
  const visibleOwners = allOwners.filter((o) =>
    (o.name + " " + o.username + " " + o.farm)
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const farmFields = (farm?: Farm) => (
    <>
      <Field label="Farm name" name="name" value={farm?.name} />
      <Field
        label="Farm code"
        name="code"
        value={farm?.code}
        max={64}
        pattern="[A-Za-z0-9_\-]{2,64}"
      />
    </>
  );

  const farmPicker = (
    <label>
      Farm
      <select required name="farmId" defaultValue="">
        <option disabled value="">
          Select a farm
        </option>
        {allFarms
          .filter((f) => f.isActive)
          .map((f) => (
            <option value={f.id} key={f.id}>
              {f.name} ({f.code})
            </option>
          ))}
      </select>
    </label>
  );

  return (
    <AppShell
      eyebrow="PLATFORM ADMINISTRATION"
      pageTitle={
        {
          overview: "Platform Overview",
          farms: "Farm Registrations",
          owners: "Farm Owners",
        }[view]
      }
      subtitle="Manage registered farms and the farm owners responsible for them."
    >
      {farms.isError || owners.isError ? (
        <section role="alert" className="sf-panel text-sm text-[#991b1b]">
          Farm records could not be loaded.{" "}
          <button
            type="button"
            onClick={() => {
              void farms.refetch();
              void owners.refetch();
            }}
            className="underline"
          >
            Try again
          </button>
        </section>
      ) : !farms.data || !owners.data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="sf-card h-36 animate-pulse p-5" />
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {view === "overview" && (
            <>
              <Summary
                items={[
                  ["Registered farms", allFarms.length],
                  ["Active farms", allFarms.filter((f) => f.isActive).length],
                  ["Farm owners", uniqueOwners.length],
                ]}
              />
              <div className="flex flex-wrap gap-3">
                <Link
                  className="sf-btn-primary rounded-lg px-4 py-2 text-xs"
                  href="/dashboard/admin/farms"
                >
                  Register a farm
                </Link>
                <Link
                  className="sf-card px-4 py-2 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
                  href="/dashboard/admin/owners"
                >
                  Assign a farm owner
                </Link>
              </div>
            </>
          )}

          {view === "farms" && (
            <section className="sf-panel">
              <h2>Register a farm</h2>
              <SaveForm
                submit="Register farm"
                refresh={farms.refetch}
                action={(d) =>
                  api.post(base, { name: d.get("name"), code: d.get("code") })
                }
              >
                {farmFields()}
              </SaveForm>
            </section>
          )}

          {view === "owners" && (
            <section className="sf-panel">
              <h2>Create an owner account</h2>
              {allFarms.some((f) => f.isActive) ? (
                <SaveForm
                  submit="Create owner"
                  refresh={owners.refetch}
                  action={(d) =>
                    api.post(
                      base + "/" + d.get("farmId") + "/owners",
                      AccountValues(d),
                    )
                  }
                >
                  {farmPicker}
                  <AccountFields />
                </SaveForm>
              ) : (
                <Link
                  href="/dashboard/admin/farms"
                  className="text-sm font-semibold text-[#24684d] underline"
                >
                  Register an active farm first
                </Link>
              )}
              {!!uniqueOwners.length && (
                <details className="mt-4">
                  <summary>Assign an existing owner</summary>
                  <SaveForm
                    submit="Assign owner"
                    refresh={owners.refetch}
                    action={(d) =>
                      api.post(base + "/" + d.get("farmId") + "/assign-owner", {
                        userId: d.get("userId"),
                      })
                    }
                  >
                    {farmPicker}
                    <label>
                      Owner
                      <select name="userId">
                        {uniqueOwners.map((o) => (
                          <option value={o.id} key={o.id}>
                            {o.name} ({o.username})
                          </option>
                        ))}
                      </select>
                    </label>
                  </SaveForm>
                </details>
              )}
            </section>
          )}

          <section className="sf-card p-4">
            <div className="sf-toolbar">
              <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
                Search
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    view === "owners"
                      ? "Owner name, username, or farm…"
                      : "Farm name or code…"
                  }
                  className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-normal"
                />
              </label>
              {view !== "owners" && (
                <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
                  Status
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium"
                  >
                    <option value="all">All farms</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
              )}
            </div>
          </section>

          {view === "owners" ? (
            visibleOwners.length === 0 ? (
              <section className="sf-card p-8 text-center text-sm text-[#657a70]">
                No matching owner assignments.
              </section>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visibleOwners.map((o) => (
                  <article
                    key={o.id + o.farmId}
                    className="sf-card flex flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span
                            className={`grid h-11 w-11 shrink-0 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.sky}`}
                          >
                            <Users size={19} aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-bold text-[#173d30]">
                              {o.name}
                            </h3>
                            <p className="truncate text-xs text-[#657a70]">
                              @{o.username}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            o.isActive
                              ? "bg-[#e5f2e8] text-[#173d30]"
                              : "bg-[#f3f6f3] text-[#657a70]"
                          }`}
                        >
                          {o.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>

                      <div className="mt-4 space-y-2 rounded-xl bg-[#f3f6f3] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#657a70]">Assigned Farm</span>
                          <span className="truncate font-semibold text-[#173d30]">
                            {o.farm}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#657a70]">Account Status</span>
                          <span className="inline-flex items-center gap-1 capitalize font-semibold text-[#173d30]">
                            <Shield size={12} aria-hidden="true" />
                            {o.status.toLowerCase()}
                          </span>
                        </div>
                      </div>
                    </div>

                    <details className="mt-4 border-t border-[#e2ebe3] pt-3 text-xs">
                      <summary className="cursor-pointer font-semibold text-[#24684d]">
                        Edit owner
                      </summary>
                      <div className="mt-2 space-y-3 rounded-lg bg-[#f3f6f3] p-3">
                        <SaveForm
                          submit="Save farm access"
                          refresh={owners.refetch}
                          action={(d) =>
                            api.patch(
                              base + "/" + o.farmId + "/owners/" + o.id,
                              { isActive: d.get("status") === "active" },
                            )
                          }
                        >
                          <StatusSelect active={o.isActive} />
                        </SaveForm>
                        <SaveForm
                          submit="Save account status"
                          refresh={owners.refetch}
                          action={(d) =>
                            api.patch(
                              "/api/v1/platform/owners/" + o.id + "/status",
                              { status: d.get("accountStatus") },
                            )
                          }
                        >
                          <label>
                            Account access across all farms
                            <select
                              name="accountStatus"
                              defaultValue={o.status}
                            >
                              <option value="ACTIVE">Active</option>
                              <option value="SUSPENDED">Suspended</option>
                              <option value="DEACTIVATED">Deactivated</option>
                            </select>
                          </label>
                        </SaveForm>
                      </div>
                    </details>
                  </article>
                ))}
              </div>
            )
          ) : visibleFarms.length === 0 ? (
            <section className="sf-card p-8 text-center text-sm text-[#657a70]">
              No matching farms.
            </section>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibleFarms.map((f) => {
                const farmOwners = allOwners
                  .filter((o) => o.farmId === f.id && o.isActive)
                  .map((o) => o.name)
                  .join(", ");
                return (
                  <article
                    key={f.id}
                    className="sf-card flex flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span
                            className={`grid h-11 w-11 shrink-0 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.mint}`}
                          >
                            <Building2 size={19} aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-bold text-[#173d30]">
                              {f.name}
                            </h3>
                            <p className="text-xs text-[#657a70]">
                              Code: {f.code}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            f.isActive
                              ? "bg-[#e5f2e8] text-[#173d30]"
                              : "bg-[#f3f6f3] text-[#657a70]"
                          }`}
                        >
                          {f.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>

                      <div className="mt-4 rounded-xl bg-[#f3f6f3] p-3 text-xs">
                        <p className="text-[11px] text-[#657a70]">
                          Assigned Owner(s)
                        </p>
                        <p className="mt-0.5 font-semibold text-[#173d30]">
                          {farmOwners || "Awaiting assignment"}
                        </p>
                      </div>
                    </div>

                    {view === "farms" && (
                      <details className="mt-4 border-t border-[#e2ebe3] pt-3 text-xs">
                        <summary className="cursor-pointer font-semibold text-[#24684d]">
                          Edit farm
                        </summary>
                        <div className="mt-2 rounded-lg bg-[#f3f6f3] p-3">
                          <SaveForm
                            submit="Save farm"
                            refresh={farms.refetch}
                            action={(d) =>
                              api.patch(base + "/" + f.id, {
                                name: d.get("name"),
                                code: d.get("code"),
                                isActive: d.get("status") === "active",
                              })
                            }
                          >
                            {farmFields(f)}
                            <StatusSelect active={f.isActive} />
                          </SaveForm>
                        </div>
                      </details>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

export function PlatformPage({ view }: { view: View }) {
  return (
    <RequireAuth allowedRoles={["SUPER_ADMIN"]}>
      <Platform view={view} />
    </RequireAuth>
  );
}
