import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || "playwright");
const url = new URL("/?guest=1", process.argv[2] ?? "http://localhost:4173");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
context.setDefaultTimeout(5000);
const errors = [];
context.on("page", (page) => page.on("pageerror", (error) => errors.push(error.message)));
context.on("response", response => {
  if (response.status() >= 400) errors.push(response.status() + " response for " + new URL(response.url()).pathname);
});
context.on("request", (request) => {
  const requestUrl = new URL(request.url());
  if (requestUrl.protocol.startsWith("http") && (requestUrl.origin !== url.origin || requestUrl.pathname.startsWith("/api/"))) {
    errors.push("Unexpected request from guest editor: " + requestUrl.pathname);
  }
});
const button = (page, name) => page.getByRole("button", { name, exact: true });
const content = page => page.getByRole("textbox", { name: "Page content" });
const title = page => page.getByRole("textbox", { name: "Page title" });
async function open() {
  const page = await context.newPage();
  await page.goto(url.href);
  await content(page).waitFor();
  return page;
}

try {
  // Keep the normal landing page and its signup route working without contacting the waitlist.
  const marketing = await browser.newPage();
  const landingErrors = [];
  marketing.on("console", event => { if (event.type() === "error") landingErrors.push(event.text()); });
  marketing.on("pageerror", error => landingErrors.push(error.message));
  await marketing.route("**/api/waitlist/stats", route => route.fulfill({ json: { subscriberCount: 20 } }));
  await marketing.goto(url.origin);
  await marketing.locator("#waitlist").waitFor();
  assert.equal(await marketing.locator('a[href="/?guest=1"]').count(), 2);
  assert(!marketing.mainFrame().url().includes("guest"));
  await marketing.setViewportSize({ width: 320, height: 800 });
  assert(await marketing.evaluate(() => document.body.scrollWidth <= innerWidth));
  await marketing.getByRole("link", { name: "Try Motion" }).click();
  await content(marketing).waitFor();
  await marketing.close();
  assert.deepEqual(landingErrors, []);

  const first = await open();
  assert.equal((await first.request.get(new URL("/image.png", url).href)).status(), 200);
  assert.equal(await first.getByRole("checkbox").count(), 4);
  const second = await open();
  await first.getByRole("checkbox").nth(1).check();
  await second.locator("li[data-checked=true]").nth(1).waitFor();
  await button(first, "New page").click();
  await title(first).fill("A local draft");
  await title(first).press("Enter");
  await first.keyboard.type("An edit without a server");
  await button(second, "A local draft").click();
  await content(second).getByText("An edit without a server").waitFor();
  await content(second).click();
  await second.keyboard.press("Control+End");
  await second.keyboard.type(" from tab two");
  await content(first).getByText(/from tab two/).waitFor();
  await context.setOffline(true);
  await content(first).click();
  await first.keyboard.press("Control+End");
  await first.keyboard.press("Enter");
  await button(first, "Bold").click();
  await first.keyboard.type("Offline note");
  await content(first).locator("strong").getByText("Offline note").waitFor();
  await first.getByText("Saved locally").waitFor();
  await context.setOffline(false);
  await first.reload();
  await content(first).getByText(/Offline note/).waitFor();
  assert.equal(await title(first).inputValue(), "A local draft");
  await first.keyboard.press("Control+k");
  const search = first.getByRole("searchbox");
  await search.fill("offline note");
  assert.equal(await first.locator(".guest-page-link").count(), 1);
  await search.press("Enter");
  const downloading = first.waitForEvent("download");
  await button(first, "Download text").click();
  const file = await downloading;
  assert.match(await readFile(await file.path(), "utf8"), /Offline note/);
  await button(first, "Delete page").click();
  await first.keyboard.press("Escape");
  assert.equal(await title(first).inputValue(), "A local draft");
  await button(first, "Delete page").click();
  await button(first, "Delete").click();
  await button(second, "A local draft").waitFor({ state: "detached" });
  await button(first, "Switch to light theme").click();
  await first.setViewportSize({ width: 390, height: 844 });
  await button(first, "Toggle pages").click();
  await button(first, "Project plan").click();
  await first.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(await title(first).inputValue(), "Project plan");
  await button(first, "Toggle pages").click();
  await button(first, "Reset workspace").click();
  await button(first, "Reset").click();
  await first.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(await title(first).inputValue(), "Welcome to Motion");
  assert.equal(await first.locator("li[data-checked=true]").count(), 1);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await first.setViewportSize({ width, height: 800 });
    await first.waitForFunction(() => document.querySelector(".guest-header").scrollWidth <= window.innerWidth);
    assert(await first.evaluate(() => document.body.scrollWidth <= innerWidth && document.querySelector(".guest-main").scrollWidth <= innerWidth));
  }
  const memory = await context.newPage();
  await memory.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new Error("storage blocked"); } }));
  await memory.goto(url.href);
  await memory.getByRole("alert").waitFor();
  await content(memory).waitFor();
  assert.deepEqual(errors, []);
  console.log("Guest editor passed. Two tabs, offline edits, rich text, reload, search, download, delete, reset, storage failure, responsive layout and local-only requests.");
} finally {
  await browser.close();
}
