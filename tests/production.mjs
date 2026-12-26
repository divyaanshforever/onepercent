import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
if (process.env.FORMA_LIVE) process.loadEnvFile(".env.production.local");
const origin = process.env.FORMA_LIVE
  ? new URL(process.env.ONEPERCENT_LIVE_ORIGIN).origin
  : process.env.FORMA_LOCAL
    ? "http://localhost:3000"
    : "https://forma.test";
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  await p.emulateMedia({ colorScheme: "light" });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (
      process.env.FORMA_LIVE &&
      url.href === process.env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/settings"
    )
      return route.continue();
    if (url.origin !== origin) return route.abort();
    if (process.env.FORMA_LOCAL || process.env.FORMA_LIVE)
      return route.continue();
    const path = resolve(
      "out",
      "." + (url.pathname === "/" ? "/index.html" : url.pathname),
    );
    if (!path.startsWith(resolve("out") + "/")) return route.abort();
    try {
      await route.fulfill({ path });
    } catch {
      await route.abort();
    }
  });
  const response = await p.goto(origin);
  assert.equal(response.status(), 200);
  if (process.env.FORMA_LIVE) {
    const denied = await p.request.post(origin + "/api/ai", {
      data: { kind: "meal", text: "test" },
    });
    assert.equal(denied.status(), 401);
    console.log("Live API correctly rejects anonymous requests.");
  }
  const heading = p.getByRole("heading", { name: "Sign in" });
  await heading.waitFor({ timeout: 6000 });
  await p.locator(".landscape").waitFor({ timeout: 6000 });
  assert.match(await p.title(), /^OnePercent/);
  await p.getByText("OnePercent", { exact: true }).waitFor();
  await p.getByRole("button", { name: "Dark mode" }).click();
  await p.reload();
  await p
    .getByRole("button", { name: "Light mode" })
    .waitFor({ timeout: 5000 });
  await p.screenshot({ path: "/tmp/onepercent-auth-dark.png" });
  await p.getByRole("button", { name: "Light mode" }).click();
  await p.waitForTimeout(350);
  await p.screenshot({ path: "/tmp/forma-auth.png" });
  await p.setViewportSize({ width: 375, height: 760 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.getByText("Register", { exact: true }).click();
  await p.getByRole("heading", { name: "Register" }).waitFor();
  await p.getByText("Reset password", { exact: true }).click();
  await p.getByRole("heading", { name: "Reset password" }).waitFor();
  assert.equal(await p.getByText("Local preview").count(), 0);
  assert.equal(await p.locator("input[type=password]").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Production export opens sign-in, registration and recovery without loading preview data.",
  );
} finally {
  await browser.close();
}
