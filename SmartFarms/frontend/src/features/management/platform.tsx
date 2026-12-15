"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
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
          overview: "Farm overview",
          farms: "Farm registrations",
          owners: "Farm owners",
        }[view]
      }
      subtitle="Manage registered farms and the people responsible for them."
    >
      {farms.isError || owners.isError ? (
        <p role="alert">
          Farm records could not be loaded.{" "}
          <button
            onClick={() => {
              void farms.refetch();
              void owners.refetch();
            }}
          >
            Try again
          </button>
        </p>
      ) : !farms.data || !owners.data ? (
        <p>Loading farm records…</p>
      ) : (
        <>
          {view === "overview" && (
            <>
              <Summary
                items={[
                  ["Registered farms", allFarms.length],
                  ["Active farms", allFarms.filter((f) => f.isActive).length],
                  ["Farm owners", uniqueOwners.length],
                ]}
              />
              <div className="mb-5 flex flex-wrap gap-3">
                <Link
                  className="sf-btn-primary px-4 py-2 rounded-lg"
                  href="/dashboard/admin/farms"
                >
                  Register a farm
                </Link>
                <Link
                  className="sf-card px-4 py-2"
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
                <Link href="/dashboard/admin/farms">
                  Register an active farm first
                </Link>
              )}
              {!!uniqueOwners.length && (
                <details>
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
          <section className="sf-panel">
            <h2>{view === "owners" ? "Owner directory" : "Farm directory"}</h2>
            <div className="sf-toolbar">
              <label>
                Search
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              {view !== "owners" && (
                <label>
                  Status
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="all">All farms</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
              )}
            </div>
            {view === "owners" ? (
              <Records
                headers={[
                  "Owner",
                  "Username",
                  "Farm",
                  "Assignment",
                  "Account",
                  "Actions",
                ]}
                rows={allOwners
                  .filter((o) =>
                    (o.name + " " + o.username + " " + o.farm)
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((o) => ({
                    id: o.id + o.farmId,
                    cells: [
                      o.name,
                      o.username,
                      o.farm,
                      o.isActive ? "Active" : "Inactive",
                      o.status.toLowerCase(),
                      <details key={o.id}>
                        <summary>Edit owner</summary>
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
                      </details>,
                    ],
                  }))}
                empty="No matching owner assignments."
              />
            ) : (
              <Records
                headers={[
                  "Farm",
                  "Code",
                  "Owner",
                  "Status",
                  ...(view === "farms" ? ["Actions"] : []),
                ]}
                rows={visibleFarms.map((f) => ({
                  id: f.id,
                  cells: [
                    f.name,
                    f.code,
                    allOwners
                      .filter((o) => o.farmId === f.id && o.isActive)
                      .map((o) => o.name)
                      .join(", ") || "Awaiting assignment",
                    f.isActive ? "Active" : "Inactive",
                    ...(view === "farms"
                      ? [
                          <details key={f.id}>
                            <summary>Edit farm</summary>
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
                          </details>,
                        ]
                      : []),
                  ],
                }))}
                empty="No matching farms."
              />
            )}
          </section>
        </>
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
