import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
export async function verifyEnvironment(page, base, shed) {
  const api = "http://localhost:3101/api/v1";
  const folder = path.join(base, "docs/verification/environment");
  fs.mkdirSync(folder, { recursive: true });
  await page.goto("http://localhost:3100/environment/nodes");
  const farm = await page
    .getByRole("combobox", { name: "Farm", exact: true })
    .inputValue();
  const cookies = await page.context().cookies();
  const csrf = cookies.find((c) => c.name === "sf_csrf_token").value;
  const request = page.context().request;
  const mutation = { Origin: "http://localhost:3100", "X-CSRF-Token": csrf };
  const provision = await request.post(api + "/farms/" + farm + "/devices", {
    headers: mutation,
    data: { name: "Environmental test controller" },
  });
  if (!provision.ok()) throw Error("Controller fixture failed");
  const controller = await provision.json();
  await page.reload();
  const createdName = "Temperature south";
  await page.getByLabel("Sensor name", { exact: true }).fill(createdName);
  await page
    .getByLabel("Unique sensor identifier")
    .fill("browser-" + Date.now());
  await page.getByRole("combobox", { name: "Assigned shed", exact: true }).selectOption(shed);
  await page
    .getByRole("combobox", { name: "Controller", exact: true })
    .selectOption(controller.id);
  await page
    .getByRole("combobox", { name: "Measurement source", exact: true })
    .selectOption("simulator");
  const localDate = new Date(Date.now() - 3600000);
  const localText = new Date(+localDate - localDate.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  await page.getByLabel("Installation time").fill(localText);
  await page
    .getByRole("button", { name: "Register sensor", exact: true })
    .click();
  await page.getByText("Changes saved.", { exact: true }).waitFor();
  const list = await (
    await request.get(api + "/farms/" + farm + "/environment/nodes")
  ).json();
  const temperature = list.find((n) => n.name === createdName);
  if (!temperature) throw Error("Sensor was not persisted");
  const headers = {
    "X-Device-Id": controller.deviceIdentifier,
    "X-Device-Key": controller.deviceKey,
  };
  const nodes = [temperature];
  for (const [type, name] of [
    ["humidity", "Humidity south"],
    ["ammonia", "Ammonia south"],
    ["co2", "CO₂ south"],
  ]) {
    const response = await request.post(
      api + "/farms/" + farm + "/environment/nodes",
      {
        headers: mutation,
        data: {
          identifier: "browser-" + randomUUID(),
          name,
          shedId: shed,
          controllerId: controller.id,
          type,
          source: "simulator",
          installedAt: temperature.installed_at,
          intervalSeconds: 60,
        },
      },
    );
    if (!response.ok()) throw Error("Additional sensor fixture failed");
    nodes.push(await response.json());
  }
  for (const n of nodes) {
    const value = { temperature: 27, humidity: 65, ammonia: 8, co2: 850 }[
      n.type
    ];
    const readings = Array.from({ length: 12 }, (_, i) => ({
      id: randomUUID(),
      nodeId: n.id,
      sequence: i,
      measuredAt: new Date(Date.now() - (12 - i) * 60000).toISOString(),
      value: value + i / 100,
    }));
    const response = await request.post(api + "/telemetry/bulk", {
      headers,
      data: { source: "simulator", sentAt: new Date().toISOString(), readings },
    });
    if (!response.ok())
      throw Error("Synthetic telemetry fixture failed " + response.status());
  }
  // A separate sensor owns its persistent sequence ledger.
  const queueNodeResponse = await request.post(
    api + "/farms/" + farm + "/environment/nodes",
    {
      headers: mutation,
      data: {
        identifier: "edge-" + randomUUID(),
        name: "Persistent edge simulator",
        shedId: shed,
        controllerId: controller.id,
        type: "temperature",
        source: "simulator",
        installedAt: temperature.installed_at,
        intervalSeconds: 60,
      },
    },
  );
  const queueNode = await queueNodeResponse.json();
  const queue = path.join(base, "edge", "browser-" + randomUUID() + ".sqlite");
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
    execFileSync(
      "python",
      [
        script,
        "collect",
        "--queue",
        queue,
        "--node",
        queueNode.id,
        "--value",
        "26",
      ],
      options,
    );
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
    if (!failed) throw Error("Controlled disconnect did not occur");
    execFileSync(
      "python",
      [
        script,
        "collect",
        "--queue",
        queue,
        "--node",
        queueNode.id,
        "--value",
        "26.1",
      ],
      options,
    );
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const result = JSON.parse(
      execFileSync(
        "python",
        [script, "sync", "--queue", queue, "--url", "http://localhost:3101"],
        options,
      ).toString(),
    );
    if (result.acknowledged !== 2)
      throw Error("Restarted edge queue did not synchronize");
    const status = JSON.parse(
      execFileSync(
        "python",
        [script, "status", "--queue", queue],
        options,
      ).toString(),
    );
    if (status.pending || status.acknowledged !== 2)
      throw Error("Acknowledged queue was not cleared");
  } finally {
    for (const extension of ["", "-wal", "-shm"])
      if (fs.existsSync(queue + extension)) fs.unlinkSync(queue + extension);
  }
  const go = async (view) =>
    page.goto(
      "http://localhost:3100/environment/" +
        view +
        "?farm=" +
        farm +
        "&sensor=" +
        temperature.id,
    );
  await go("details");
  await page.getByRole("button", { name: "Save sensor settings" }).waitFor();
  await page.locator('input[name="stuckTolerance"]').fill("0.2");
  await page.getByRole("button", { name: "Save sensor settings" }).click();
  await page.getByText("Changes saved.", { exact: true }).waitFor();
  const bad = {
    id: randomUUID(),
    nodeId: temperature.id,
    sequence: 12,
    measuredAt: new Date().toISOString(),
    value: 200,
  };
  await request.post(api + "/telemetry/readings", {
    headers,
    data: { ...bad, source: "simulator", sentAt: new Date().toISOString() },
  });
  await go("faults");
  await page.getByRole("button", { name: "Save inspection" }).first().waitFor();
  const form = page.locator("form").first();
  await form.locator('[name="assessment"]').selectOption("confirmed");
  await form
    .locator('[name="notes"]')
    .fill("Synthetic fault inspected during software verification");
  await form.getByRole("button", { name: "Save inspection" }).click();
  await page.getByText("Changes saved.", { exact: true }).waitFor();
  await go("calibrations");
  await page.locator('[name="measuredAt"]').fill(localText);
  await page.locator('[name="instrument"]').fill("Synthetic reference fixture");
  await page.locator('[name="sensorValue"]').fill("25.2");
  await page.locator('[name="referenceValue"]').fill("25");
  await page.locator('[name="notes"]').fill("Software test only");
  await page.getByRole("button", { name: "Save calibration" }).click();
  await page.getByText("Changes saved.", { exact: true }).waitFor();
  await page.goto("http://localhost:3100/environment/overview?farm=" + farm);
  await page.getByRole("heading", { name: "CO₂ south", exact: true }).waitFor();
  await page.screenshot({
    path: path.join(folder, "overview.png"),
    fullPage: true,
  });
  await go("trends");
  await page.getByLabel("Aggregation").selectOption("minute");
  await page.locator(".recharts-line").first().waitFor();
  await page.screenshot({
    path: path.join(folder, "trends.png"),
    fullPage: true,
  });
  await page.goto("http://localhost:3100/dashboard/owner?farm=" + farm);
  await page.getByRole("heading", { name: "Shed environment", exact: true }).waitFor();
  await page
    .getByRole("link", { name: "Open environmental monitoring", exact: true })
    .waitFor();
  await go("reliability");
  await page.getByText("Reading completeness", { exact: true }).waitFor();
  await page.screenshot({
    path: path.join(folder, "reliability.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://localhost:3100/environment/conditions?farm=" + farm);
  await page.getByRole("heading", { name: "CO₂ south", exact: true }).waitFor();
  if (
    !(await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ))
  )
    throw Error("Monitoring overflows mobile viewport");
  await page.screenshot({
    path: path.join(folder, "mobile-conditions.png"),
    fullPage: true,
  });
  console.log(
    "Verified sensor registration, settings, four telemetry types, persistent Python queue outage/restart/reconnect, fault review, calibration, charts and mobile conditions using test fixtures.",
  );
}
