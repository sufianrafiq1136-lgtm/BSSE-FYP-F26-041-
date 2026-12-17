import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

export async function verifyHeatStress(page, base, shed, login) {
  const api = "http://localhost:3101/api/v1";
  const folder = path.join(base, "docs/verification/heat-stress");
  fs.mkdirSync(folder, { recursive: true });

  await page.goto("http://localhost:3100/heat-stress/overview");
  const farm = await page
    .getByRole("combobox", { name: "Farm", exact: true })
    .inputValue();
  const cookies = await page.context().cookies();
  const csrf = cookies.find((c) => c.name === "sf_csrf_token").value;
  const request = page.context().request;
  const mutation = { Origin: "http://localhost:3100", "X-CSRF-Token": csrf };

  // Set shed capacity + active 30-day finisher batch (target 19-22 C)
  await request.patch(`${api}/farms/${farm}/sheds/${shed}/capacity`, {
    headers: mutation,
    data: { capacity: 5000 },
  });
  const placed = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const expected = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  await request.post(`${api}/farms/${farm}/batches`, {
    headers: mutation,
    data: {
      shedId: shed,
      code: "HS-" + Date.now().toString(36).toUpperCase(),
      breed: "Cobb500",
      placement: placed,
      expected,
      chicks: 2000,
      initialWeight: 42,
      status: "Active",
    },
  });

  // Provision controller & register temperature, humidity, ammonia, CO2 simulator sensors
  const controller = await (
    await request.post(`${api}/farms/${farm}/devices`, {
      headers: mutation,
      data: { name: "Heat-stress test controller" },
    })
  ).json();

  const installedAt = new Date(Date.now() - 4 * 3600_000).toISOString();
  const mkNode = async (type, name) =>
    (
      await request.post(`${api}/farms/${farm}/environment/nodes`, {
        headers: mutation,
        data: {
          identifier: `hs-${type}-${randomUUID().slice(0, 8)}`,
          name,
          shedId: shed,
          controllerId: controller.id,
          type,
          source: "simulator",
          installedAt,
          intervalSeconds: 60,
        },
      })
    ).json();

  const tempNode = await mkNode("temperature", "Shed temp sensor");
  const humNode = await mkNode("humidity", "Shed humidity sensor");
  const nh3Node = await mkNode("ammonia", "Shed ammonia sensor");

  const now = Date.now();
  await request.post(`${api}/telemetry/bulk`, {
    headers: {
      "X-Device-Id": controller.deviceIdentifier,
      "X-Device-Key": controller.deviceKey,
    },
    data: {
      source: "simulator",
      sentAt: new Date(now).toISOString(),
      readings: [
        {
          id: randomUUID(),
          nodeId: tempNode.id,
          sequence: 0,
          measuredAt: new Date(now - 3 * 3600_000).toISOString(),
          value: 25.0,
        },
        {
          id: randomUUID(),
          nodeId: tempNode.id,
          sequence: 1,
          measuredAt: new Date(now - 2 * 3600_000).toISOString(),
          value: 26.5,
        },
        {
          id: randomUUID(),
          nodeId: tempNode.id,
          sequence: 2,
          measuredAt: new Date(now - 3600_000).toISOString(),
          value: 27.8,
        },
        {
          id: randomUUID(),
          nodeId: tempNode.id,
          sequence: 3,
          measuredAt: new Date(now - 30_000).toISOString(),
          value: 29.2,
        },
        {
          id: randomUUID(),
          nodeId: humNode.id,
          sequence: 0,
          measuredAt: new Date(now - 30_000).toISOString(),
          value: 74.0,
        },
        {
          id: randomUUID(),
          nodeId: nh3Node.id,
          sequence: 0,
          measuredAt: new Date(now - 30_000).toISOString(),
          value: 18.0,
        },
      ],
    },
  });

  // Record simulated outside weather
  await request.post(`${api}/farms/${farm}/heat-stress/weather/simulated`, {
    headers: mutation,
    data: { outsideTempC: 37.5, outsideHumidity: 48 },
  });

  // 1. Overview: run live assessment & forecast
  await page.goto(`http://localhost:3100/heat-stress/overview?farm=${farm}`);
  await page.getByRole("button", { name: "Run assessment & forecast" }).first().click();
  await page.getByText("Assessment and 1–3 hour forecasts updated.").waitFor();
  await page.getByText("High risk").first().waitFor();
  await page.screenshot({ path: path.join(folder, "overview.png"), fullPage: true });

  // 2. Forecasts chart page
  await page.goto(`http://localhost:3100/heat-stress/forecasts?farm=${farm}&shed=${shed}`);
  await page.locator(".recharts-line").first().waitFor();
  await page.screenshot({ path: path.join(folder, "forecasts.png"), fullPage: true });

  // 3. Ventilation recommendations page
  await page.goto(`http://localhost:3100/heat-stress/ventilation?farm=${farm}`);
  await page.getByText("Advisory ventilation recommendations").waitFor();
  await page.screenshot({ path: path.join(folder, "ventilation.png"), fullPage: true });

  // 4. Risk history page
  await page.goto(`http://localhost:3100/heat-stress/history?farm=${farm}`);
  await page.getByText("Deduplicated risk events (ready for C3 alerts)").waitFor();
  await page.screenshot({ path: path.join(folder, "history.png"), fullPage: true });

  // 5. Owner dashboard summary check
  await page.goto(`http://localhost:3100/dashboard/owner?farm=${farm}`);
  await page.getByRole("heading", { name: "Heat-stress risk & forecasts", exact: true }).waitFor();

  // 6. Mobile viewport check (390x844, zero overflow)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://localhost:3100/heat-stress/overview?farm=${farm}`);
  await page.getByText("Shed heat-stress status").waitFor();
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  if (!fits) throw Error("Heat-stress overview overflows 390px mobile viewport");
  await page.screenshot({ path: path.join(folder, "mobile-overview.png"), fullPage: true });

  // 7. Manager check
  const mgrPage = await login("manager_a");
  await mgrPage.goto(`http://localhost:3100/dashboard/manager?farm=${farm}`);
  await mgrPage.getByRole("heading", { name: "Heat-stress risk & forecasts", exact: true }).waitFor();
  await mgrPage.goto(`http://localhost:3100/heat-stress/overview?farm=${farm}`);
  await mgrPage.getByText("Shed heat-stress status").waitFor();
  await mgrPage.context().close();

  console.log(
    "Verified heat-stress assessment, 1-3h temperature forecasts, ventilation advisories, risk history, owner/manager dashboard summaries, and 390px mobile layout.",
  );
}
