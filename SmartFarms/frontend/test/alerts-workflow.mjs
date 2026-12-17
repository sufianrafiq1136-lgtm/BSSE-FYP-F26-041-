import fs from "node:fs";
import path from "node:path";

export async function verifyAlerts(page, base, shed) {
  const api = "http://localhost:3101/api/v1";
  const folder = path.join(base, "docs/verification/alerts");
  fs.mkdirSync(folder, { recursive: true });

  await page.goto("http://localhost:3100/alerts/center");
  const meRes = await page.context().request.get(`${api}/api/v1/auth/me`.replace("/api/v1/api/v1", "/api/v1"));
  const profile = await meRes.json();
  const farm = (profile.user ?? profile).memberships.find(
    (m) => m.role === "FARM_OWNER",
  ).farmId;

  const cookies = await page.context().cookies();
  const csrf = cookies.find((c) => c.name === "sf_csrf_token")?.value ?? "";
  const mutation = { Origin: "http://localhost:3100", "X-CSRF-Token": csrf };

  // Ingest two repeated camera alerts to verify grouping + live bell badge
  for (let i = 0; i < 2; i++) {
    const postRes = await page.context().request.post(`${api}/farms/${farm}/alerts/camera-event`, {
      headers: mutation,
      data: {
        shedId: shed,
        eventType: "possible_dead_bird",
        priority: "Critical",
        title: "Possible motionless bird detected in Shed Zone 1",
        description: `Automated camera observation #${i + 1} requires manual check.`,
        isSimulated: true,
      },
    });
    if (!postRes.ok()) {
      throw new Error(`camera-event failed (${postRes.status()}): ${await postRes.text()}`);
    }
  }

  await page.goto(`http://localhost:3100/alerts/center?farm=${farm}`);
  await page.getByText("Possible motionless bird detected in Shed Zone 1").first().waitFor();
  await page.getByText(/Grouped ×2/).first().waitFor();

  // Verify live notification bell button is visible in header
  const bell = page.getByRole("button", { name: "Open farm alerts" });
  await bell.waitFor();
  await page.screenshot({
    path: path.join(folder, "alert-center.png"),
    fullPage: true,
  });

  // Open Alert Details & acknowledge with field notes
  await page.getByRole("link", { name: "Details" }).first().click();
  await page.getByText("Grouped event history (2)").waitFor();
  await page.getByPlaceholder("Record inspection or farm action notes...").fill("Checked Zone 1 manually");
  await page.getByRole("button", { name: "Acknowledge" }).click();
  await page.getByText("Acknowledged", { exact: true }).first().waitFor();
  await page.screenshot({
    path: path.join(folder, "alert-details.png"),
    fullPage: true,
  });

  // Configure Daily Urdu WhatsApp Summary settings
  await page.goto(`http://localhost:3100/alerts/whatsapp-settings?farm=${farm}`);
  await page.getByPlaceholder("+923001234567").fill("+923001234567");
  const checkboxes = page.locator('input[type="checkbox"]');
  const count = await checkboxes.count();
  for (let i = 0; i < count; i++) {
    if (!(await checkboxes.nth(i).isChecked())) {
      await checkboxes.nth(i).check();
    }
  }
  await page.getByRole("button", { name: "Save WhatsApp summary settings" }).click();
  await page.getByText("Daily Urdu WhatsApp summary settings saved and audited.").waitFor();

  // Open Daily Urdu Summary, verify RTL preview, send authorized test
  await page.goto(`http://localhost:3100/alerts/urdu-summary?farm=${farm}`);
  const rtlBox = page.locator('[dir="rtl"][lang="ur"]');
  await rtlBox.waitFor();
  const rtlText = await rtlBox.innerText();
  if (!rtlText.includes("سمارٹ فارمز")) {
    throw new Error("Missing Urdu summary header in RTL preview");
  }

  await page.getByRole("button", { name: "Send authorized test" }).click();
  await page.getByText("Authorized test Urdu WhatsApp summary queued and processed.").waitFor();
  await page.screenshot({
    path: path.join(folder, "urdu-summary-rtl.png"),
    fullPage: true,
  });

  // Mobile responsive check (390x844)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const noOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 2,
  );
  if (!noOverflow) {
    throw new Error("Mobile horizontal overflow on Daily Urdu Summary");
  }
  await page.screenshot({
    path: path.join(folder, "urdu-summary-mobile.png"),
    fullPage: true,
  });

  // Verify Delivery History page
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.goto(`http://localhost:3100/alerts/deliveries?farm=${farm}`);
  await page.getByText("Mock").first().waitFor();
  await page.screenshot({
    path: path.join(folder, "delivery-history.png"),
    fullPage: true,
  });
}
