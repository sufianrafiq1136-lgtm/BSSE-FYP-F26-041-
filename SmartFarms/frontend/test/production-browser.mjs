import { verifyCosting } from "./costing-workflow.mjs";
import { verifyEnvironment } from "./environment-workflow.mjs";
import { verifyPower } from "./power-workflow.mjs";
import { verifyHeatStress } from "./heat-stress-workflow.mjs";
import { verifyAlerts } from "./alerts-workflow.mjs";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const resolver = createRequire(import.meta.url);
const modulePath = resolver.resolve(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const { chromium } = (await import(pathToFileURL(modulePath).href)).default;
const base = path.resolve(import.meta.dirname, "../.."),
  origin = "http://localhost:3100",
  api = "http://localhost:3101";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const processes = [];
async function start(cwd, args, env, url) {
  try {
    await fetch(url);
    throw Error("Test port already occupied");
  } catch (e) {
    if (e.message !== "fetch failed") throw e;
  }
  const child = spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: "ignore",
    windowsHide: true,
  });
  processes.push(child);
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw Error("Server startup failed");
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await wait(500);
  }
  throw Error("Server startup timed out");
}
(async () => {
  let browser;
  try {
    await start(
      path.join(base, "backend"),
      ["dist/main.js"],
      { DB_NAME: "SmartFarms_test_db", PORT: "3101", CORS_ORIGIN: origin },
      api + "/health",
    );
    await start(
      path.join(base, "frontend"),
      ["node_modules/next/dist/bin/next", "start", "-p", "3100"],
      {},
      origin + "/login",
    );
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH,
      headless: true,
    });
    const suffix = Date.now().toString(36);
    const fixture = fs
      .readFileSync(
        path.join(base, "backend/test/auth-rbac.e2e-spec.ts"),
        "utf8",
      )
      .match(/fastHasher\.hash\('([^']+)'\)/)[1];
    async function login(username) {
      const ctx = await browser.newContext();
      await ctx.route("http://localhost:3001/**", (r) =>
        r.continue({
          url: r.request().url().replace("localhost:3001", "localhost:3101"),
        }),
      );
      const page = await ctx.newPage();
      page.setDefaultTimeout(12000);
      await page.goto(origin + "/login");
      await page.getByLabel("Email or username").fill(username);
      await page.getByLabel("Password", { exact: true }).fill(fixture);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.waitForURL("**/dashboard/**");
      return page;
    }
    const page = await login("owner_a");
    const output = path.join(base, "docs", "verification", "flock-production");
    fs.mkdirSync(output, { recursive: true });
    const shot = async (file) =>
      page.screenshot({ path: path.join(output, file) });
    page.on("dialog", async (d) => d.accept());
    const link = (s) =>
      page.getByRole("link", { name: s, exact: true }).first();
    const date = (offset) => {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() + offset);
      return d.toISOString().slice(0, 10);
    };
    await link("Sheds").click();
    await page
      .locator("input[name=name]")
      .first()
      .fill("Broiler house " + suffix);
    await page.getByRole("button", { name: "Add shed", exact: true }).click();
    await page.getByRole("cell", { name: "Broiler house " + suffix }).waitFor();
    if (process.argv.includes("--heat-stress")) {
      const select = await page.context().request.get(api + "/api/v1/auth/me");
      const profile = await select.json();
      const farm = (profile.user ?? profile).memberships.find(
        (m) => m.role === "FARM_OWNER",
      ).farmId;
      const sheds = await (
        await page
          .context()
          .request.get(api + "/api/v1/farms/" + farm + "/sheds")
      ).json();
      await verifyHeatStress(
        page,
        base,
        sheds.find((s) => s.name === "Broiler house " + suffix).id,
        login,
      );
      return;
    }
    if (process.argv.includes("--power")) {
      const select = await page.context().request.get(api + "/api/v1/auth/me");
      const profile = await select.json();
      const farm = (profile.user ?? profile).memberships.find(
        (m) => m.role === "FARM_OWNER",
      ).farmId;
      const sheds = await (
        await page
          .context()
          .request.get(api + "/api/v1/farms/" + farm + "/sheds")
      ).json();
      await verifyPower(
        page,
        base,
        sheds.find((s) => s.name === "Broiler house " + suffix).id,
        login,
      );
      return;
    }
    if (process.argv.includes("--alerts")) {
      const select = await page.context().request.get(api + "/api/v1/auth/me");
      const profile = await select.json();
      const farm = (profile.user ?? profile).memberships.find(
        (m) => m.role === "FARM_OWNER",
      ).farmId;
      const sheds = await (
        await page
          .context()
          .request.get(api + "/api/v1/farms/" + farm + "/sheds")
      ).json();
      await verifyAlerts(
        page,
        base,
        sheds.find((s) => s.name === "Broiler house " + suffix).id,
      );
      return;
    }
    if (process.argv.includes("--environment")) {
      const select = await page.context().request.get(api + "/api/v1/auth/me");
      const profile = await select.json();
      const farm = (profile.user ?? profile).memberships.find(
        (m) => m.role === "FARM_OWNER",
      ).farmId;
      const sheds = await (
        await page
          .context()
          .request.get(api + "/api/v1/farms/" + farm + "/sheds")
      ).json();
      await verifyEnvironment(
        page,
        base,
        sheds.find((s) => s.name === "Broiler house " + suffix).id,
      );
      return;
    }
    await link("Flock production").click();
    await link("Create batch").click();
    const setup = page.locator("form:visible").nth(1),
      create = page.locator("form:visible").first();
    const shed = await setup
      .locator("option")
      .filter({ hasText: "Broiler house " + suffix })
      .getAttribute("value");
    await setup.locator("select").selectOption(shed);
    await setup.locator("input").fill("300");
    await setup.getByRole("button").click();
    await page.getByText("Shed capacity saved.").waitFor();
    await create.locator("select[name=shedId]").selectOption(shed);
    const code = "BR-" + suffix.toUpperCase();
    for (const [key, value] of Object.entries({
      code,
      breed: "Cobb500",
      placement: date(-2),
      expected: date(40),
      chicks: "150",
      initialWeight: "42",
      waterMin: "1",
      waterMax: "3",
    }))
      await create.locator('[name="' + key + '"]').fill(value);
    await create.locator("select[name=status]").selectOption("Active");
    await create.getByRole("button").click();
    await page.getByRole("heading", { name: code + " · Active" }).waitFor();
    if (process.argv.includes("--costing")) {
      await verifyCosting(page, base, code, date);
      return;
    }
    await shot("batch-details.png");
    await link("Daily record entry").click();
    const enter = async (day, feed) => {
      for (const [k, v] of Object.entries({
        day,
        mortality: "0",
        culls: "0",
        feed,
        water: "3",
        sample: "6",
        weight: "55",
        notes: "Test register observation",
      }))
        await page.locator('[name="' + k + '"]').fill(v);
      await page.locator("form:visible button:visible").click();
    };
    await enter(date(-2), "1.5");
    await page
      .getByText(/Synchronized/)
      .first()
      .waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "اردو", exact: true }).click();
    await page.context().setOffline(true);
    await enter(date(-1), "1.8");
    await page
      .getByText(/مطابقت پذیری زیر التوا/)
      .first()
      .waitFor();
    if ((await page.locator("[lang=ur]").getAttribute("dir")) !== "rtl")
      throw Error("Missing RTL layout");
    if (
      !(await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ))
    )
      throw Error("Mobile overflow");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: path.join(output, "offline-urdu.png"),
      fullPage: true,
    });
    await page.context().setOffline(false);
    await page.waitForFunction(
      () => !document.body.innerText.includes("مطابقت پذیری زیر التوا"),
    );
    await page.getByRole("button", { name: "English", exact: true }).click();
    await enter(date(-1), "2");
    await page.getByRole("button", { name: "Review and correct" }).click();
    await page.getByText("Compare the saved record").waitFor();
    await page.locator("form:visible button:visible").click();
    await page.waitForFunction(
      () => !document.body.innerText.includes("Review and correct"),
    );
    await link("Daily flock records").click();
    await page
      .getByRole("row")
      .filter({ hasText: date(-1) })
      .getByRole("cell", { name: "2", exact: true })
      .waitFor();
    await page.setViewportSize({ width: 1280, height: 820 });
    await link("Production analytics").click();
    await page
      .getByRole("heading", { name: "Estimated live biomass FCR" })
      .waitFor();
    await shot("production-analytics.png");
    await link("Growth performance").click();
    await page
      .getByRole("heading", { name: "Actual and target weight" })
      .waitFor();
    const farmId = new URL(page.url()).searchParams.get("farm");
    const batchId = new URL(page.url()).searchParams.get("batch");
    await page
      .getByRole("button", { name: "Sign out", exact: true })
      .first()
      .click();
    await page.waitForURL((url) => url.pathname === "/login");
    await page.goto(origin + "/login");
    await page.getByLabel("Email or username").fill("manager_a");
    await page.getByLabel("Password", { exact: true }).fill(fixture);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/dashboard/manager");
    await page.goto(
      origin + "/production/entry?farm=" + farmId + "&batch=" + batchId,
    );
    await page.getByText("No entries queued.", { exact: true }).waitFor();
    if (await page.getByText("Synchronized", { exact: true }).isVisible())
      throw Error("A local draft crossed accounts");
    console.log(
      "Verified production placement, current records, Urdu offline storage, reconnect synchronization, duplicate conflict correction, trend and growth routes.",
    );
  } finally {
    if (browser) await browser.close();
    for (const child of processes) child.kill();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
