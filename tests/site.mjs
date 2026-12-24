// Sign-in with a password, languages and the owner page: npm run build first.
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
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3131"], { env: { ...process.env, APP_URL: BASE, DATA_DIR: mkdtempSync(join(tmpdir(), "cs-site-")), DATABASE_URL: "", SETUP_CODE: "owner-test-code", SHOW_LOGIN_CODE: "" }, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 150)); }
}
const browser = await chromium.launch(), name = `test${Date.now().toString(36)}`, pass = "correct horse 42";
const open = async (o = {}) => { const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", ...o })).newPage(); p.setDefaultTimeout(15000); return p; };
const snap = (p, f) => shots && p.screenshot({ path: join(shots, `${f}.png`), fullPage: true });
// Email sits behind a link once Google sign-in is on.
const box = async (p) => { const x = p.locator(".instead summary"); if (await x.count()) await x.click(); };
const email = `${name}@example.com`, begin = async (p, u) => { await p.goto(BASE); await box(p); await p.getByLabel("Your email").fill(u); await p.getByRole("button", { name: "Continue with email" }).click(); };
const signIn = async (p, u, w) => { await begin(p, u); await p.getByLabel("Password", { exact: true }).fill(w); await p.locator(".enter").getByRole("button", { name: "Sign in", exact: true }).click(); };
try {
  const a = await open(); await a.goto(BASE); await snap(a, "home-phone");
  const wide = await open({ viewport: { width: 1366, height: 800 } }); await wide.goto(BASE); await snap(wide, "home-laptop");
  for (const p of [a, wide]) assert(await p.evaluate(() => { const e = document.querySelector(".lang select"), r = e.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === e; }), "language menu can be reached");
  await begin(a, "not an email@"); await a.getByText("Please enter your email address.").waitFor();
  await begin(a, email.toUpperCase()); await a.getByLabel("Choose a password").fill("short"); await a.getByLabel("Choose a password").fill(pass); await snap(a, "password-phone"); await a.getByRole("button", { name: "Create my free account" }).click(); await a.waitForURL("**/app"); ok("an email and a password open a new account, straight to Connect");
  await snap(a, "start-phone");
  await a.getByRole("button", { name: "Connect Practice account" }).or(a.getByRole("button", { name: /Connect demo/i })).first().click();
  await a.getByLabel("What do you want to say?").fill("Hello from Connectoo"); await a.getByRole("button", { name: "Post now" }).click();
  await a.locator(".tag.published").waitFor(); await snap(a, "app-phone"); ok("a first practice post goes out");
  const w2 = await (await browser.newContext({ storageState: await a.context().storageState(), viewport: { width: 1366, height: 800 }, colorScheme: "dark" })).newPage(); await w2.goto(`${BASE}/app`); await snap(w2, "app-laptop-dark");
  const b = await open(); await signIn(b, email, "wrong password"); await b.getByText("That password is not right.").waitFor(); ok("a wrong password is refused");
  await b.getByRole("button", { name: "Use a different email" }).click(); await signIn(b, email.toUpperCase(), pass); await b.waitForURL("**/app"); ok("the right password works on another device");
  const c = await open(); await signIn(c, email, pass); await c.waitForURL("**/app");
  for (const [l, dir, text] of [["hi", "ltr", "मुफ़्त शुरू करें"], ["es", "ltr", "Empieza gratis"], ["pt", "ltr", "Comece grátis"], ["fr", "ltr", "Commencer gratuitement"], ["ar", "rtl", "ابدأ مجانًا"], ["id", "ltr", "Mulai gratis"]]) {
    const p = await open({ locale: l }); await p.goto(BASE); await p.getByText(text).first().waitFor(); assert.equal(await p.locator("html").getAttribute("dir"), dir);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${l} fits`); await snap(p, `home-${l}`); await p.context().close(); }
  ok("the site opens in each visitor's own language and fits a phone");
  await c.goto(`${BASE}/accounts`); await c.getByLabel("Language").selectOption("ar"); await c.getByRole("heading", { name: "حساباتك" }).waitFor(); await snap(c, "app-ar"); ok("the language menu changes the app");
  await c.getByLabel("اللغة").selectOption("en"); await c.getByRole("heading", { name: "Your accounts" }).waitFor();
  if (!live) {
    await c.goto(`${BASE}/setup`); await c.getByLabel("Setup code").fill("nope"); await c.getByRole("button", { name: "Continue as owner" }).click(); await c.getByText("not right").waitFor();
    await c.getByLabel("Setup code").fill("owner-test-code"); await c.getByRole("button", { name: "Continue as owner" }).click(); await c.getByText("Start with the one key").waitFor(); ok("only the setup code opens the owner page");
    const li = c.locator("details", { has: c.locator("summary", { hasText: "LinkedIn" }) }).first(); await li.locator("summary").click(); await li.getByLabel("Client ID").fill("cid"); await li.getByLabel("Client secret").fill("sssh-secret"); await snap(c, "setup");
    await li.getByRole("button", { name: "Save" }).click(); await li.getByText("On", { exact: true }).waitFor(); assert(!(await c.content()).includes("sssh-secret"));
    await c.goto(`${BASE}/accounts`); await c.getByRole("button", { name: /Connect LinkedIn/i }).waitFor(); await c.getByRole("link", { name: "Turn on TikTok" }).click(); await c.getByLabel("Redirect address for tiktok").waitFor(); ok("saving keys turns a platform on, and the secret is never shown again");
    const d = await open(); await d.goto(BASE); await box(d); await d.getByLabel("Your email").fill("someone@example.com"); await d.getByRole("button", { name: "Continue with email" }).click(); await d.getByLabel("Choose a password").fill(pass); await d.getByRole("button", { name: "Create my free account" }).click(); await d.waitForURL("**/app"); assert.equal(await d.getByRole("link", { name: "Turn on TikTok" }).count(), 0);
    await d.goto(`${BASE}/setup`); await d.getByText("only for the owner").waitFor(); ok("nobody else can become the owner");
  }
  await c.goto(`${BASE}/accounts`); await c.getByText("Delete my account").first().click(); await c.getByLabel("Yes, delete everything").check(); await c.getByRole("button", { name: "Delete my account" }).click(); await c.waitForURL((u) => u.pathname === "/"); ok("a person can delete their account");
} finally { await browser.close(); server?.kill("SIGTERM"); }
