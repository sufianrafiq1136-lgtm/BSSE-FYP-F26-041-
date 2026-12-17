import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

export async function verifyPower(page, base, shed, login) {
  const api = "http://localhost:3101/api/v1";
  const folder = path.join(base, "docs/verification/power");
  fs.mkdirSync(folder, { recursive: true });

  await page.goto("http://localhost:3100/power/overview");
  const farm = await page
    .getByRole("combobox", { name: "Farm", exact: true })
    .inputValue();
  const cookies = await page.context().cookies();
  const csrf = cookies.find((c) => c.name === "sf_csrf_token").value;
  const request = page.context().request;
  const mutation = { Origin: "http://localhost:3100", "X-CSRF-Token": csrf };

  // Set shed capacity and place an active batch so diesel cost allocation can link to batch costing
  await request.patch(`${api}/farms/${farm}/sheds/${shed}/capacity`, {
    headers: mutation,
    data: { capacity: 5000 },
  });
  const today = new Date().toISOString().slice(0, 10);
  const expected = new Date(Date.now() + 35 * 86400000).toISOString().slice(0, 10);
  const batchCode = "PWR-" + Date.now().toString(36).toUpperCase();
  const batchRes = await request.post(`${api}/farms/${farm}/batches`, {
    headers: mutation,
    data: {
      shedId: shed,
      code: batchCode,
      breed: "Cobb500",
      placement: today,
      expected,
      chicks: 2000,
      initialWeight: 42,
      status: "Active",
    },
  });
  if (!batchRes.ok()) throw Error("Batch fixture failed " + batchRes.status());

  // Provision controller & register main_current and generator_current simulator nodes
  const provision = await request.post(`${api}/farms/${farm}/devices`, {
    headers: mutation,
    data: { name: "Power monitoring controller" },
  });
  if (!provision.ok()) throw Error("Power controller fixture failed");
  const controller = await provision.json();

  const installedAt = new Date(Date.now() - 3600_000).toISOString();
  const createNode = async (type, name) => {
    const res = await request.post(`${api}/farms/${farm}/environment/nodes`, {
      headers: mutation,
      data: {
        identifier: `pwr-${type}-${randomUUID().slice(0, 8)}`,
        name,
        shedId: shed,
        controllerId: controller.id,
        type,
        source: "simulator",
        installedAt,
        intervalSeconds: 60,
      },
    });
    if (!res.ok()) throw Error(`Node ${type} creation failed ${res.status()}`);
    return res.json();
  };

  const mainNode = await createNode("main_current", "Main supply clamp");
  const genNode = await createNode("generator_current", "Standby generator clamp");

  // Run persistent Python edge simulator power-scenario with offline failure -> restart -> sync
  const queue = path.join(base, "edge", "power-browser-" + randomUUID() + ".sqlite");
  const script = path.join(base, "edge", "simulator.py");
  const options = {
    env: {
      ...process.env,
      SF_DEVICE_ID: controller.deviceIdentifier,
      SF_DEVICE_KEY: controller.deviceKey,
    },
    windowsHide: true,
    stdio: "pipe",
  };
  try {
    const queued = JSON.parse(
      execFileSync(
        "python",
        [
          script,
          "power-scenario",
          "--queue",
          queue,
          "--main-node",
          mainNode.id,
          "--gen-node",
          genNode.id,
          "--outage-minutes",
          "10",
          "--step-seconds",
          "60",
        ],
        options,
      ).toString(),
    );
    if (queued.queued !== 32) {
      throw Error("Expected 32 queued power scenario readings, got " + queued.queued);
    }

    let failed = false;
    try {
      execFileSync(
        "python",
        [script, "sync", "--queue", queue, "--url", "http://localhost:1"],
        options,
      );
    } catch {
      failed = true;
    }
    if (!failed) throw Error("Expected offline sync failure");

    await new Promise((r) => setTimeout(r, 3000));
    const synced = JSON.parse(
      execFileSync(
        "python",
        [script, "sync", "--queue", queue, "--url", "http://localhost:3101"],
        options,
      ).toString(),
    );
    if (synced.acknowledged !== 32) {
      throw Error("Expected 32 acknowledged readings, got " + synced.acknowledged);
    }
  } finally {
    for (const ext of ["", "-wal", "-shm"]) {
      if (fs.existsSync(queue + ext)) fs.unlinkSync(queue + ext);
    }
  }

  // 1. Overview page
  await page.goto(`http://localhost:3100/power/overview?farm=${farm}`);
  await page.getByText("Electricity available").first().waitFor();
  await page.screenshot({ path: path.join(folder, "overview.png"), fullPage: true });

  // 2. Outage history page
  await page.goto(`http://localhost:3100/power/outages?farm=${farm}`);
  await page.getByText("10 min").first().waitFor();
  await page.screenshot({ path: path.join(folder, "outages.png"), fullPage: true });

  // 3. Generator monitoring + record manual hour-meter reading
  await page.goto(`http://localhost:3100/power/generator?farm=${farm}`);
  const localDate = new Date(Date.now() - 60_000);
  const localText = new Date(+localDate - localDate.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  await page.locator('input[name="recordedAt"]').fill(localText);
  await page.locator('input[name="meterHours"]').fill("124.5");
  await page.locator('input[name="notes"]').fill("Browser test meter check");
  await page.getByRole("button", { name: "Save hour-meter reading" }).click();
  await page.getByText("Changes saved.", { exact: true }).waitFor();
  await page.screenshot({ path: path.join(folder, "generator.png"), fullPage: true });

  // 4. Diesel consumption & costs + allocate to batch costing
  await page.goto(`http://localhost:3100/power/diesel?farm=${farm}`);
  await page.locator('input[name="actualLiters"]').fill("15");
  await page.locator('input[name="totalCostPkr"]').fill("4200");
  await page.locator('input[name="notes"]').fill("Browser test diesel receipt");
  await page.getByRole("button", { name: "Save diesel record" }).click();
  await page.getByText("Changes saved.", { exact: true }).waitFor();
  await page.getByText("Allocate to batch costing").first().click();
  await page.getByRole("button", { name: "Confirm allocation" }).first().click();
  await page.getByText("Allocated to batch costing (single batch)").first().waitFor();
  await page.screenshot({ path: path.join(folder, "diesel.png"), fullPage: true });

  // 5. Analytics page
  await page.goto(`http://localhost:3100/power/analytics?farm=${farm}`);
  await page.getByText("Daily outages & generator runtime").waitFor();
  await page.screenshot({ path: path.join(folder, "analytics.png"), fullPage: true });

  // 6. Owner dashboard summary check
  await page.goto(`http://localhost:3100/dashboard/owner?farm=${farm}`);
  await page.getByRole("heading", { name: "Power & generator", exact: true }).waitFor();

  // 7. Mobile viewport check (390x844, zero horizontal overflow)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://localhost:3100/power/overview?farm=${farm}`);
  await page.getByText("Power current sensors").waitFor();
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  if (!fits) throw Error("Power overview overflows 390px mobile viewport");
  await page.screenshot({ path: path.join(folder, "mobile-overview.png"), fullPage: true });

  // 8. Manager RBAC verification: can access /power/overview, blocked from /power/diesel
  const mgrPage = await login("manager_a");
  await mgrPage.goto(`http://localhost:3100/dashboard/manager?farm=${farm}`);
  await mgrPage.getByRole("heading", { name: "Power & generator", exact: true }).waitFor();
  await mgrPage.goto(`http://localhost:3100/power/overview?farm=${farm}`);
  await mgrPage.getByText("Power current sensors").waitFor();
  await mgrPage.goto(`http://localhost:3100/power/diesel?farm=${farm}`);
  await mgrPage.waitForURL("**/forbidden**");
  await mgrPage.context().close();

  console.log(
    "Verified power monitoring, Python simulator outage/restart/sync, outage history, generator runtime, hour-meter entry, owner-only diesel allocation into batch costing, analytics, mobile layout, and manager RBAC.",
  );
}
