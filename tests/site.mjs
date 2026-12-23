// Password sign-in, recovery, languages and the owner page: npm run build first.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.SITE || "http://localhost:3131", live = !!process.env.SITE, shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true });
let n = 0; const ok = (m) => console.log(`ok ${++n} - ${m}`);
let server;
if (!live) {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3131"], { env: { ...process.env, APP_URL: BASE, DATA_DIR: mkdtempSync(join(tmpdir(), "cs-site-")), DATABASE_URL: "", SETUP_CODE: "owner-test-code", SHOW_LOGIN_LINK: "" }, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 150)); }
}
const browser = await chromium.launch(), name = `test${Date.now().toString(36)}`, pass = "correct horse 42";
const open = async (o = {}) => { const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", ...o })).newPage(); p.setDefaultTimeout(15000); return p; };
const snap = (p, f) => shots && p.screenshot({ path: join(shots, `${f}.png`), fullPage: true });
const signIn = async (p, u, w) => { await p.goto(BASE); await p.getByRole("button", { name: "I have an account" }).click(); await p.getByLabel("Username").fill(u); await p.getByLabel("Password", { exact: true }).fill(w); await p.getByRole("button", { name: "Sign in", exact: true }).click(); };
try {
  const a = await open(); await a.goto(BASE); await snap(a, "home-phone");
  const wide = await open({ viewport: { width: 1366, height: 800 } }); await wide.goto(BASE); await snap(wide, "home-laptop");
  for (const p of [a, wide]) assert(await p.evaluate(() => { const e = document.querySelector(".lang select"), r = e.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === e; }), "language menu can be reached");
  await a.getByLabel("Username").fill(name); await a.getByLabel("Password", { exact: true }).fill(pass); await a.getByRole("button", { name: "Create my free account" }).click();
  await a.waitForURL("**/welcome**"); const code = await a.getByLabel("Recovery code").inputValue(); assert.match(code, /^([A-Z0-9]{4}-){4}[A-Z0-9]{4}$/);
  await a.getByLabel("I saved it somewhere safe").check(); await a.getByRole("button", { name: "Continue" }).click(); await a.waitForURL("**/app"); ok("anyone can create an account with no email");
  await snap(a, "start-phone");
  await a.getByRole("button", { name: "Connect Practice account" }).or(a.getByRole("button", { name: /Connect demo/i })).first().click();
  await a.getByLabel("What do you want to say?").fill("Hello from Connectoo"); await a.getByRole("button", { name: "Post now" }).click();
  await a.locator(".tag.published").waitFor(); await snap(a, "app-phone"); ok("a first practice post goes out");
  const w2 = await (await browser.newContext({ storageState: await a.context().storageState(), viewport: { width: 1366, height: 800 }, colorScheme: "dark" })).newPage(); await w2.goto(`${BASE}/app`); await snap(w2, "app-laptop-dark");
  const b = await open(); await signIn(b, name, "wrong password"); await b.getByText("That username or password is not right.").waitFor(); ok("a wrong password is refused");
  await signIn(b, name.toUpperCase(), pass); await b.waitForURL("**/app"); ok("the right password works on another device");
  const c = await open(); await c.goto(BASE); await c.getByRole("button", { name: "I have an account" }).click(); await c.getByRole("button", { name: "Forgot it?" }).click();
  await c.getByLabel("Username").fill(name); await c.getByLabel("Recovery code").fill(code.toLowerCase()); await c.getByLabel("New password").fill("another horse 43"); await c.getByRole("button", { name: "Save and sign in" }).click();
  await c.waitForURL("**/welcome**"); await b.goto(`${BASE}/app`); assert(!b.url().endsWith("/app")); ok("a recovery code sets a new password and signs out old devices");
  for (const [l, dir, text] of [["hi", "ltr", "मुफ़्त शुरू करें"], ["es", "ltr", "Empieza gratis"], ["pt", "ltr", "Comece grátis"], ["fr", "ltr", "Commencer gratuitement"], ["ar", "rtl", "ابدأ مجانًا"], ["id", "ltr", "Mulai gratis"]]) {
    const p = await open({ locale: l }); await p.goto(BASE); await p.getByText(text).waitFor(); assert.equal(await p.locator("html").getAttribute("dir"), dir);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${l} fits`); await snap(p, `home-${l}`); await p.context().close(); }
  ok("the site opens in each visitor's own language and fits a phone");
  await c.goto(`${BASE}/accounts`); await c.getByLabel("Language").selectOption("ar"); await c.getByRole("heading", { name: "حساباتك" }).waitFor(); await snap(c, "app-ar"); ok("the language menu changes the app");
  await c.getByLabel("اللغة").selectOption("en"); await c.getByRole("heading", { name: "Your accounts" }).waitFor();
  if (!live) {
    await c.goto(`${BASE}/setup`); await c.getByLabel("Setup code").fill("nope"); await c.getByRole("button", { name: "Continue as owner" }).click(); await c.getByText("not right").waitFor();
    await c.getByLabel("Setup code").fill("owner-test-code"); await c.getByRole("button", { name: "Continue as owner" }).click(); await c.getByText("Do one at a time").waitFor(); ok("only the setup code opens the owner page");
    const li = c.locator("details", { hasText: "LinkedIn" }).first(); await li.locator("summary").click(); await li.getByLabel("Client ID").fill("cid"); await li.getByLabel("Client secret").fill("sssh-secret"); await snap(c, "setup");
    await li.getByRole("button", { name: "Save" }).click(); await li.getByText("On", { exact: true }).waitFor(); assert(!(await c.content()).includes("sssh-secret"));
    await c.goto(`${BASE}/accounts`); await c.getByRole("button", { name: /Connect LinkedIn/i }).waitFor(); ok("saving keys turns a platform on, and the secret is never shown again");
    const d = await open(); await d.goto(BASE); await d.getByLabel("Username").fill("someoneelse"); await d.getByLabel("Password", { exact: true }).fill(pass); await d.getByRole("button", { name: "Create my free account" }).click(); await d.waitForURL("**/welcome**");
    await d.goto(`${BASE}/setup`); await d.getByText("only for the owner").waitFor(); ok("nobody else can become the owner");
  }
  await c.goto(`${BASE}/accounts`); await c.getByText("Delete my account").first().click(); await c.getByLabel("Yes, delete everything").check(); await c.getByRole("button", { name: "Delete my account" }).click(); await c.waitForURL((u) => u.pathname === "/"); ok("a person can delete their account");
} finally { await browser.close(); server?.kill("SIGTERM"); }
