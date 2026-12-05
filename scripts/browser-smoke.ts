import assert from "node:assert/strict";
import { chromium } from "playwright";

async function runSmoke() {
  const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:4024";
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  async function clickModel(name: string) {
    await page.getByRole("button", { name: new RegExp(`Select model ${name}`) }).click();
  }

  async function waitForStatus(status: string) {
    await page.waitForFunction(
      (expected) => document.querySelector(".run-detail-card .status-chip")?.textContent?.trim() === expected,
      status,
      { timeout: 25_000 },
    );
  }

try {
  const response = await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  assert.equal(response?.status(), 200, "workspace page should return HTTP 200");
  await page.getByRole("heading", { name: "Model dependency graph" }).waitFor({ timeout: 20_000 });
  assert.equal(await page.locator(".graph-node").count(), 8, "the seeded DAG should show all eight models");
  await clickModel("mart_revenue");

  const nameInput = page.getByRole("textbox", { name: "Model name" });
  await nameInput.fill("mart_revenue_smoke");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("Model saved").waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Model dependency graph" }).waitFor();
  await clickModel("mart_revenue_smoke");
  assert.equal(await page.getByRole("textbox", { name: "Model name" }).inputValue(), "mart_revenue_smoke", "model rename should persist after reload");
  await page.getByRole("textbox", { name: "Model name" }).fill("mart_revenue");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("Model saved").waitFor();

  const sqlEditor = page.getByRole("textbox", { name: "SQL editor for mart_revenue" });
  const originalSql = await sqlEditor.inputValue();
  await sqlEditor.fill(`${originalSql}\n-- browser smoke persistence checkpoint`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("Model saved").waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Model dependency graph" }).waitFor();
  await clickModel("mart_revenue");
  assert.match(await page.getByRole("textbox", { name: "SQL editor for mart_revenue" }).inputValue(), /browser smoke persistence checkpoint/);
  await page.getByRole("textbox", { name: "SQL editor for mart_revenue" }).fill(originalSql);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("Model saved").waitFor();

  await page.getByRole("tab", { name: /Docs/ }).click();
  const docsInput = page.locator(".docs-description-input");
  const originalDescription = await docsInput.inputValue();
  const editedDescription = `${originalDescription} Browser smoke documentation checkpoint.`;
  await docsInput.fill(editedDescription);
  await page.getByRole("button", { name: "Save docs" }).click();
  await page.getByText("Documentation saved").waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Model dependency graph" }).waitFor();
  await clickModel("mart_revenue");
  await page.getByRole("tab", { name: /Docs/ }).click();
  assert.equal(await page.locator(".docs-description-input").inputValue(), editedDescription, "documentation should persist after reload");
  await page.locator(".docs-description-input").fill(originalDescription);
  await page.getByRole("button", { name: "Save docs" }).click();
  await page.getByText("Documentation saved").waitFor();

  await clickModel("fct_orders");
  await page.getByRole("tab", { name: /Tests/ }).click();
  const addedTest = page.locator(".test-row").filter({ hasText: "not null order_id" });
  await page.getByRole("button", { name: /Add test/ }).click();
  await addedTest.waitFor();
  await addedTest.getByRole("button", { name: "Delete not_null test" }).click();
  await addedTest.waitFor({ state: "detached" });
  const uniqueTest = page.locator(".test-row").filter({ hasText: "unique order_id" });
  await uniqueTest.getByRole("button", { name: "Disable unique test" }).click();
  await uniqueTest.getByRole("button", { name: "Enable unique test" }).waitFor();
  await uniqueTest.getByRole("button", { name: "Enable unique test" }).click();
  await uniqueTest.getByRole("button", { name: "Disable unique test" }).waitFor();

  await page.getByRole("button", { name: "Run tests" }).click();
  await page.getByRole("heading", { name: /Runs/ }).waitFor();
  await waitForStatus("success");
  assert.ok(await page.locator(".result-table-row").count(), "test command should produce visible test results");
  await page.getByRole("button", { name: /Artifacts/ }).click();
  await page.locator(".artifact-list button").filter({ hasText: "manifest.json" }).waitFor();
  assert.match(await page.locator(".artifact-preview").innerText(), /"simulation": true/, "manifest artifact should be inspectable");

  await page.getByRole("button", { name: "Retry" }).click();
  await waitForStatus("success");

  await page.locator(".sidebar-link").filter({ hasText: "Develop" }).click();
  await page.getByRole("button", { name: /dbt build/ }).click();
  await page.getByRole("button", { name: "Cancel run" }).waitFor({ timeout: 5_000 });
  await page.getByRole("button", { name: "Cancel run" }).click();
  await page.waitForFunction(
    () => document.querySelector(".run-detail-card .status-chip")?.textContent?.trim() === "cancelled",
    undefined,
    { timeout: 10_000 },
  );

  await page.locator(".sidebar-link").filter({ hasText: "Develop" }).click();
  await page.getByRole("combobox", { name: "Command" }).selectOption("run");
  await page.getByRole("button", { name: /dbt run/ }).click();
  await page.getByRole("heading", { name: /Runs/ }).waitFor();
  await waitForStatus("success");

  await page.getByRole("button", { name: "Jobs" }).click();
  const nightly = page.locator(".job-card").filter({ hasText: "Nightly production build" });
  await nightly.getByRole("button", { name: "Pause schedule" }).click();
  await nightly.getByRole("button", { name: "Enable schedule" }).waitFor();
  await nightly.getByRole("button", { name: "Enable schedule" }).click();
  await nightly.getByRole("button", { name: "Pause schedule" }).waitFor();
  await nightly.getByRole("button", { name: "Run now" }).click();
  await page.getByRole("heading", { name: /Runs/ }).waitFor();
  await waitForStatus("success");
  assert.ok(await page.locator(".run-list-item").count() >= 3, "run history should persist recent runs");
  await page.getByRole("button", { name: /Artifacts/ }).click();
  await page.locator(".artifact-list button").filter({ hasText: "run_results.json" }).waitFor();

  await page.locator(".sidebar-link").filter({ hasText: "Documentation" }).click();
  await page.getByRole("heading", { name: "Documentation" }).waitFor();
  await page.getByRole("button", { name: /mart_revenue/ }).first().click();
  assert.equal(pageErrors.length, 0, `browser runtime errors: ${pageErrors.join("; ")}`);
  console.log("Browser smoke passed: DAG, SQL/docs persistence, tests, simulated test/job runs, retry, cancel, schedules, history, and artifacts.");
} finally {
  await browser.close();
}
}

runSmoke().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
