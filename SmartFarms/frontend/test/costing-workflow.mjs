import fs from "node:fs";
import path from "node:path";

export async function verifyCosting(page, base, code, date) {
  const production = page.url();
  const id = new URL(production).searchParams.get("batch");
  const folder = path.join(base, "docs/verification/batch-costing");
  fs.mkdirSync(folder, { recursive: true });
  const link = (name) => page.getByRole("link", { name, exact: true }).first();
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const field = (name) => page.locator('form:visible [name="' + name + '"]');
  const shot = async (filename) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: path.join(folder, filename),
      fullPage: true,
    });
  };
  await link("Batch costing").click();
  await page
    .getByRole("heading", { name: "Batch costing overview", exact: true })
    .waitFor();
  await page
    .getByRole("combobox", { name: "Batch", exact: true })
    .selectOption(id);
  await page.waitForURL((url) => url.searchParams.get("batch") === id);
  await link("Expense records").click();
  for (const [category, amount] of [
    ["Chicks", "7500"],
    ["Feed", "4500"],
    ["Medicine", "375"],
    ["Diesel", "625"],
  ]) {
    await link("Add expense").click();
    await field("category").selectOption(category);
    await field("day").fill(date(0));
    await field("amount").fill(amount);
    await field("notes").fill(category + " receipt");
    if (category === "Diesel") await field("dieselRef").fill("test-" + code);
    await button("Save expense").click();
    await page
      .getByRole("cell", { name: category + " receipt", exact: true })
      .waitFor();
  }
  await page
    .getByRole("row")
    .filter({ hasText: "Feed receipt" })
    .getByRole("link", { name: "Edit expense" })
    .click();
  await field("amount").fill("4700");
  await button("Save expense").click();
  await page.getByRole("cell", { name: "PKR 4,700.00", exact: true }).waitFor();
  await link("Batch sales summary").click();
  await link("Add sale").click();
  await field("day").fill(date(0));
  await field("birds").fill("25");
  await field("weightKg").fill("50");
  await field("unitCost").fill("350");
  await field("amount").fill("17500");
  await field("notes").fill("Measured dispatch");
  await button("Save sale").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await link("Edit sale").click();
  await field("birds").fill("24");
  await field("weightKg").fill("48");
  await field("amount").fill("16800");
  await button("Save sale").click();
  await page
    .locator("dd:visible")
    .filter({ hasText: "PKR 16,800.00" })
    .waitFor();
  await shot("mobile-sales.png");
  if (
    !(await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ))
  )
    throw Error("Sale directory overflows mobile viewport");
  await page.setViewportSize({ width: 1280, height: 820 });
  await link("Batch costing overview").click();
  await page.getByRole("heading", { name: "Expense breakdown" }).waitFor();
  await page.getByRole("cell", { name: "PKR 3,600.00", exact: true }).waitFor();
  await shot("overview.png");
  await link("Batch profitability").click();
  await page
    .getByText("Provisional result · " + code, { exact: true })
    .waitFor();
  await page.goto(production);
  await button("Mark completed").click();
  await page.getByRole("heading", { name: code + " · Completed" }).waitFor();
  await link("Batch costing").click();
  await page.getByRole("searchbox").fill(code);
  await link(code).click();
  await button("Finalize finances").click();
  await button("Reopen finances").waitFor();
  await page.getByText("PKR 275.00", { exact: true }).first().waitFor();
  await shot("profitability.png");
  console.log(
    "Verified owner expense and sale creation/correction, exact totals, margin workflow, mobile sales and explicit finalization.",
  );
}
