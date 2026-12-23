// Full journey against the production build: npm run build && npm run test:e2e
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
const { chromium } = createRequire(import.meta.url)("playwright");

const PORT = 3111, BASE = `http://localhost:${PORT}`, CB = "http://localhost:3112/callback";
const DATA_DIR = mkdtempSync(join(tmpdir(), "cs-e2e-"));
const shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true });
const callback = createServer((_, res) => res.end("connected")).listen(3112);
let server;
async function start(extra = {}) {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)],
    { env: { ...process.env, APP_URL: BASE, DATA_DIR, DATABASE_URL: process.env.TEST_DATABASE_URL || "", SHOW_LOGIN_CODE: "true", WORKER_MS: "1000", CRON_SECRET: "s3", ...extra }, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 150)); }
  throw new Error("server did not start");
}
const stop = () => new Promise((r) => { server.once("exit", r); server.kill("SIGTERM"); });
let n = 0; const ok = (m) => console.log(`ok ${++n} - ${m}`);
const snap = (page, name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });

const browser = await chromium.launch();
async function signIn(email) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(10000);
  await page.goto(BASE); if (email.startsWith("a@")) await snap(page, "1-home");
  await page.getByLabel("Your email").fill(email);
  await page.getByRole("button", { name: "Continue with email" }).click();
  const code = await page.locator(".note strong").innerText(), jar = await ctx.cookies(); assert.match(code, /^\d{6}$/); if (email.startsWith("a@")) await snap(page, "1-code");
  await page.getByRole("textbox", { name: /6-digit code/ }).fill(code);
  await page.waitForURL("**/app");
  await page.getByRole("button", { name: "Connect demo" }).click();
  await page.getByLabel("What do you want to say?").waitFor();
  return { page, ctx, code, jar };
}
const register = (redirect_uris) => fetch(`${BASE}/oauth/register`, { method: "POST", body: JSON.stringify({ client_name: "Test AI", redirect_uris }) });
const token = (f) => fetch(`${BASE}/oauth/token`, { method: "POST", body: new URLSearchParams(f) });
async function getCode(page, shot) {
  const { client_id } = await (await register([CB])).json();
  const code_verifier = randomBytes(32).toString("base64url");
  const q = new URLSearchParams({ response_type: "code", client_id, redirect_uri: CB, state: "xyz", code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(code_verifier).digest("base64url"), resource: `${BASE}/mcp` });
  await page.goto(`${BASE}/oauth/authorize?${q}`); if (shot) await snap(page, shot);
  const back = page.waitForRequest((r) => r.url().startsWith(CB));
  await page.getByRole("button", { name: "Allow" }).click();
  const url = new URL((await back).url()); await page.waitForURL(CB + "**"); assert.equal(url.searchParams.get("state"), "xyz");
  return { grant_type: "authorization_code", client_id, redirect_uri: CB, code_verifier, code: url.searchParams.get("code") };
}
async function ai(access) {
  const c = new Client({ name: "test", version: "1" });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${access}` } } }));
  return { names: async () => (await c.listTools()).tools.map((t) => t.name),
    call: async (name, args = {}) => { const r = await c.callTool({ name, arguments: args }); const t = r.content[0].text; return r.isError ? { error: t } : JSON.parse(t); } };
}
async function until(fn, label) { for (let i = 0; i < 60; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`timed out: ${label}`); }

try {
  await start();
  const a = await signIn("a@example.com"), b = await signIn("b@example.com");
  ok("two people sign in and connect a practice account on a phone screen");
  const again = await (await browser.newContext()).newPage();
  await again.goto(BASE); await again.getByLabel("Your email").fill("a@example.com"); await again.getByRole("button", { name: "Continue with email" }).click(); await again.locator(".note strong").waitFor();
  await again.context().addCookies(a.jar.filter((c) => c.name === "login")); await again.getByRole("textbox", { name: /6-digit code/ }).fill(a.code); await again.getByText("This code has expired").waitFor(); ok("a sign-in code works only once");

  const r401 = await fetch(`${BASE}/mcp`, { method: "POST", body: "{}" });
  assert.equal(r401.status, 401);
  const meta = await (await fetch(/resource_metadata="([^"]+)"/.exec(r401.headers.get("www-authenticate"))[1])).json();
  assert.equal(meta.resource, `${BASE}/mcp`); ok("AI link refuses strangers and tells apps where to sign in");

  const grantA = await getCode(a.page, "4-allow");
  const tokA = await (await token(grantA)).json(); assert.ok(tokA.access_token);
  assert.equal((await token(grantA)).status, 400); ok("AI app connects, and its code cannot be reused");
  const grantB = await getCode(b.page);
  assert.equal((await token({ ...grantB, code_verifier: "wrong" })).status, 400); ok("a stolen code is useless without its key");
  const tokB = await (await token(await getCode(b.page))).json();
  const refreshed = await (await token({ grant_type: "refresh_token", client_id: grantA.client_id, refresh_token: tokA.refresh_token })).json();
  assert.ok(refreshed.access_token);
  assert.equal((await token({ grant_type: "refresh_token", client_id: grantA.client_id, refresh_token: tokA.refresh_token })).status, 400); ok("refresh works once per token");
  assert.equal((await register(["javascript:alert(1)"])).status, 400);
  assert.equal((await register(["http://evil.example/cb"])).status, 400);
  await b.page.goto(`${BASE}/oauth/authorize?${new URLSearchParams({ response_type: "code", client_id: grantA.client_id, redirect_uri: "https://evil.example/", code_challenge_method: "S256", code_challenge: "a".repeat(43) })}`);
  await b.page.getByText("That link did not work").waitFor();
  assert.equal((await b.ctx.request.post(`${BASE}/oauth/decision`, { headers: { origin: "https://evil.example" }, form: { decision: "allow" } })).status(), 403); ok("bad addresses and other websites cannot get access");

  const A = await ai(refreshed.access_token), B = await ai(tokB.access_token);
  const names = await A.names(); assert.ok(!names.some((x) => /approve|publish|send/.test(x))); ok(`AI has no approve tool (${names.join(", ")})`);
  const acc = (await A.call("list_accounts")).accounts[0].account_id;
  const draft = await A.call("create_draft", { account_id: acc, text: "Our new workshop opens on Monday. Come and say hello!" });
  assert.match(draft.status, /waiting/);
  assert.ok((await B.call("get_post", { post_id: draft.post_id })).error);
  assert.ok((await B.call("edit_draft", { post_id: draft.post_id, text: "x" })).error);
  assert.ok((await B.call("cancel_post", { post_id: draft.post_id })).error);
  assert.ok((await B.call("create_draft", { account_id: acc, text: "x" })).error);
  assert.equal((await B.call("list_posts")).length, 0); ok("one user cannot see, change or use another user's things");
  await new Promise((r) => setTimeout(r, 1500));
  assert.match((await A.call("get_post", { post_id: draft.post_id })).status, /waiting/); ok("a draft never goes out by itself");

  await a.page.goto(`${BASE}/app`); await snap(a.page, "3-approve");
  await A.call("edit_draft", { post_id: draft.post_id, text: "Swapped text" });
  await a.page.getByRole("button", { name: "Approve and post" }).click();
  await a.page.getByText("changed since you opened it").waitFor();
  assert.match((await A.call("get_post", { post_id: draft.post_id })).status, /waiting/); ok("swapping the text after you looked blocks the approval");
  await a.page.reload(); await a.page.getByRole("button", { name: "Approve and post" }).click();
  await until(async () => (await A.call("get_post", { post_id: draft.post_id })).status === "published", "publish");
  assert.ok((await A.call("edit_draft", { post_id: draft.post_id, text: "late" })).error); ok("approved post goes out and is then locked");

  assert.ok((await A.call("create_draft", { account_id: acc, text: "x", scheduled_at: "2020-01-01T00:00:00Z" })).error);
  const at = (s) => new Date(Date.now() + s * 1000).toISOString();
  const moved = await A.call("create_draft", { account_id: acc, text: "Edited after approval", scheduled_at: at(3600) });
  const soon = await A.call("create_draft", { account_id: acc, text: "Reminder: doors open at nine.", scheduled_at: at(9) });
  await a.page.reload();
  for (const id of [moved.post_id, soon.post_id]) { await a.page.locator(`#${id}`).getByRole("button", { name: "Approve schedule" }).click();
    await until(async () => (await A.call("get_post", { post_id: id })).status === "scheduled", "schedule"); }
  assert.match((await A.call("edit_draft", { post_id: moved.post_id, text: "Sneaky" })).status, /waiting/); ok("editing a scheduled post cancels its approval");
  assert.equal((await A.call("get_post", { post_id: soon.post_id })).status, "scheduled", "must still be pending before the restart");
  await stop(); await start();
  await until(async () => (await A.call("get_post", { post_id: soon.post_id })).status === "published", "scheduled publish"); ok("a scheduled post survives a restart and goes out");

  await a.page.goto(`${BASE}/app`);
  await a.page.getByLabel("What do you want to say?").fill("Written by hand"); await a.page.getByRole("button", { name: "Post now" }).click();
  await a.page.locator(".posts").getByText("Written by hand").waitFor(); ok("writing a post on the website works");
  await snap(a.page, "2-posts"); await a.page.goto(`${BASE}/ai`); await snap(a.page, "5-ai");
  for (const p of ["/app", "/ai", "/calendar", "/comments", "/insights", "/accounts"]) { await a.page.goto(BASE + p); assert.ok(await a.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${p} scrolls sideways`); } ok("pages fit a phone");
  const P = a.page, say = P.getByLabel("What do you want to say?");
  await P.goto(`${BASE}/calendar`); await P.getByLabel("Time").first().fill("08:15"); await P.getByRole("button", { name: "Save times" }).click(); await P.getByText("Saved.").waitFor(); await snap(P, "6-calendar");
  await P.goto(`${BASE}/app`); for (const x of ["Queued one", "Queued two"]) { await say.fill(x); await P.getByRole("button", { name: "Queue", exact: true }).click(); await P.getByRole("button", { name: "Add to queue" }).click(); await P.locator(".posts").getByText(x).waitFor(); }
  const qd = (await A.call("list_posts")).filter((x) => /^Queued/.test(x.text)).map((x) => x.scheduled_at); assert.equal(new Set(qd).size, 2); assert.ok(qd.every((x) => /T(08:15|17:00):00/.test(x)), qd.join()); ok("the queue gives each post its own free time");
  const aq = await A.call("create_draft", { account_id: acc, text: "Queued by AI", use_queue: true }); assert.match(aq.status, /waiting/); assert.ok(!qd.includes(aq.scheduled_at) && +new Date(aq.scheduled_at) > Date.now());
  await say.fill("Not ready yet"); await P.getByRole("button", { name: "Save as draft" }).click(); const dr = P.locator(".ask", { hasText: "Not ready yet" }); await dr.waitFor(); await new Promise((r) => setTimeout(r, 1500)); assert.equal(await P.locator(".posts").getByText("Not ready yet").count(), 0);
  await dr.getByRole("button", { name: "Edit" }).click(); await dr.getByLabel("When? (empty means now)").fill("2027-06-01T10:30"); await dr.getByRole("button", { name: "Save changes" }).click(); await dr.getByRole("button", { name: "Approve schedule" }).click(); const sc = P.locator(".posts li", { hasText: "Not ready yet" }); await sc.getByText("Scheduled").waitFor();
  await sc.getByRole("button", { name: "Edit" }).click(); await dr.getByRole("button", { name: "Delete" }).click(); await P.locator(".posts li", { hasText: "Not ready yet" }).getByText("Cancelled").waitFor(); ok("a draft waits, takes a time, and can be changed or deleted");
  await P.goto(`${BASE}/calendar`); await P.locator(".days .today").waitFor(); await P.locator(".agenda").getByText("Written by hand").waitFor(); await P.getByRole("link", { name: "Write for this day" }).click(); await P.getByLabel("When? (your local time)").waitFor(); ok("the calendar shows posts and starts a new one for a day");
  await P.goto(`${BASE}/app`); await P.locator(".posts li", { hasText: "Written by hand" }).getByRole("link", { name: "Use again" }).click(); await P.waitForURL("**again=**"); await until(async () => (await say.inputValue()) === "Written by hand", "use again"); ok("an old post can be used again");
  assert.equal((await fetch(`${BASE}/api/cron`)).status, 401);
  assert.equal((await fetch(`${BASE}/api/cron`, { headers: { authorization: "Bearer s3" } })).status, 200); ok("schedule trigger needs its password");

  await b.page.goto(`${BASE}/accounts`); await b.page.getByText("Delete my account").first().click();
  await b.page.getByLabel("Yes, delete everything").check(); await b.page.getByRole("button", { name: "Delete my account" }).click();
  await b.page.getByLabel("Your email").waitFor();
  assert.equal((await fetch(`${BASE}/mcp`, { method: "POST", headers: { authorization: `Bearer ${tokB.access_token}` }, body: "{}" })).status, 401); ok("deleting an account also cuts off its AI apps");

  await stop(); await start({ POSTING_PAUSED: "true" });
  await a.page.goto(`${BASE}/app`); await a.page.getByRole("button", { name: "Approve schedule" }).first().click();
  await a.page.getByText("Posting is paused").waitFor(); ok("the emergency stop blocks posting");
  await stop(); await start({ APP_URL: "https://example.com" });
  const p = await (await browser.newContext()).newPage(); await p.goto(BASE);
  const html = await p.content(); assert.ok(!html.includes("Test mode"));
  console.log(`\nAll ${n} checks passed`);
} catch (e) { console.error("FAILED:", e); process.exitCode = 1; }
finally { callback.close(); await browser.close(); if (server.exitCode === null) await stop(); }
