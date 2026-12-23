// Sign-in codes by email, older accounts with a username, and nobody taking over someone else's address. Run npm run build first.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes, scryptSync } from "node:crypto";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { PGlite } from "@electric-sql/pglite";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = "http://localhost:3128", MOCK = "http://localhost:3129", DATA_DIR = mkdtempSync(join(tmpdir(), "co-mail-")), PASS = "correct horse 42", shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true });
let n = 0, down = false, server; const mails = [], ok = (m) => console.log(`ok ${++n} - ${m}`);
const mock = createServer(async (req, res) => {
  const c = []; for await (const x of req) c.push(x);
  const good = req.url === "/api.brevo.com/v3/smtp/email" && req.headers["api-key"] === "brevo-key" && !down, body = JSON.parse(Buffer.concat(c).toString() || "{}");
  if (good && body.sender?.email && body.to?.[0]?.email && body.subject && body.htmlContent) mails.push(body);
  res.writeHead(good ? 201 : 401, { "content-type": "application/json" }); res.end('{"messageId":"1"}');
}).listen(3129);
const start = async () => { server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3128"], { stdio: ["ignore", "ignore", process.env.DEBUG ? "inherit" : "ignore"], env: { ...process.env, APP_URL: BASE, DATA_DIR, DATABASE_URL: "", MOCK_API: MOCK, SETUP_CODE: "owner-code", SHOW_LOGIN_CODE: "" } });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 150)); } throw new Error("no server"); };
const stop = () => new Promise((r) => { server.once("exit", r); server.kill(); });
const db = async (fn) => { await stop(); const d = await PGlite.create(`${DATA_DIR}/postgres`); try { return await fn(d); } finally { await d.close(); await start(); } };
await start(); const browser = await chromium.launch();
const open = async () => { const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })).newPage(); p.setDefaultTimeout(10000); return p; };
const begin = async (p, who) => { await p.goto(BASE); await p.getByLabel("Your email").fill(who); await p.getByRole("button", { name: "Continue with email" }).click(); };
const box = (p) => p.getByRole("textbox", { name: /6-digit code/ }), last = () => /^\d{6}/.exec(mails.at(-1).subject)[0];
const create = async (p, who) => { await begin(p, who); await p.getByLabel("Choose a password").fill(PASS); await p.getByRole("button", { name: "Create my free account" }).click(); await p.waitForURL("**/app"); };
try {
  // An account from before email sign-in
  await db(async (d) => { const salt = randomBytes(16), key = scryptSync(PASS, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 ** 2 });
    await d.query("INSERT INTO users (id, username, pass_hash, recovery_hash) VALUES ('old','old.friend',$1,$2)", [`${salt.toString("base64")}.${key.toString("base64")}`, createHash("sha256").update("ABCDEFGHJKMNPQRSTVWX").digest("hex")]); });
  const o = await open(); await begin(o, "Old.Friend"); await o.getByLabel("Password", { exact: true }).fill(PASS); await o.locator(".enter").getByRole("button", { name: "Sign in", exact: true }).click(); await o.waitForURL("**/app");
  const o2 = await open(); await begin(o2, "old.friend"); await o2.getByRole("button", { name: "Forgot it?" }).click(); await o2.getByLabel("Recovery code").fill("abcd-efgh-jkmn-pqrs-tvwx"); await o2.getByLabel("New password").fill("another horse 43"); await o2.getByRole("button", { name: "Save and sign in" }).click(); await o2.waitForURL("**/welcome**");
  await o.goto(`${BASE}/app`); assert.ok(!o.url().endsWith("/app")); ok("older accounts still work with their username and recovery code");

  const thief = await open(); await create(thief, "victim@example.com"); await thief.getByRole("button", { name: "Connect demo" }).click(); await thief.getByLabel("What do you want to say?").waitFor();
  const own = await open(); await create(own, "owner@example.com"); await own.goto(`${BASE}/setup`); await own.getByLabel("Setup code").fill("owner-code"); await own.getByRole("button", { name: "Continue as owner" }).click();
  const card = own.locator("details", { hasText: "Sign-in codes by email" }); await card.locator("summary").click(); await card.getByLabel("The email address you added").fill("hi@example.com"); await card.getByLabel("Brevo API key").fill("brevo-key"); await card.getByRole("button", { name: "Save" }).click();
  await card.getByRole("button", { name: "Send me a test email" }).click(); await card.getByText("Sent. Check your inbox.").waitFor(); assert.equal(mails[0].to[0].email, "hi@example.com"); assert.equal(mails[0].sender.name, "Connectoo"); if (shots) await own.screenshot({ path: join(shots, "setup.png") }); ok("the owner turns on emailed codes and tests them");

  const p = await open(); await begin(p, "New@Example.com"); await box(p).waitFor(); if (shots) await p.screenshot({ path: join(shots, "code.png") }); const code = last(); assert.equal(mails.at(-1).to[0].email, "new@example.com"); assert.ok(!(await p.content()).includes(code)); await box(p).fill(code); await p.waitForURL("**/app"); await p.getByText("connect your first account").waitFor(); ok("type an email, type the code, and you are in, with no password");
  const jar = (await p.context().cookies()).map((c) => c.name); assert.ok(!jar.includes("login"));

  const s = await open(), s2 = await open(); await begin(s, "new@example.com"); await box(s).waitFor(); const c1 = last(); await begin(s2, "stranger@example.com"); await box(s2).waitFor(); await box(s2).fill(c1 === last() ? "111111" : c1); await s2.getByText("That code is not right").waitFor();
  const bad = c1 === "000000" ? "000001" : "000000"; for (let i = 0; i < 5; i++) { const r = s.waitForResponse((x) => x.request().method() === "POST"); await box(s).fill(bad); await r; await s.getByText("That code is not right").waitFor(); await s.waitForFunction(() => document.querySelector("#code")?.value === ""); }
  await box(s).fill(c1); await s.getByText("This code has expired").waitFor(); ok("a code works only in the browser that asked, and stops after five wrong tries");
  await s.getByRole("button", { name: "Send a new code" }).click(); await s.getByText("This code has expired").waitFor({ state: "detached" }); await box(s).fill(last()); await s.waitForURL("**/app"); ok("a new code can be sent");

  const v = await open(); await begin(v, "victim@example.com"); await box(v).waitFor(); await box(v).fill(last()); await v.waitForURL("**/app"); await thief.goto(`${BASE}/app`); assert.ok(!thief.url().endsWith("/app")); ok("proving an address locks out anyone who used it before");
  down = true; const w = await open(); await begin(w, "victim@example.com"); await w.getByText("The email could not be sent.").waitFor(); await begin(w, "fresh@example.com"); await w.getByLabel("Choose a password").waitFor(); await begin(w, "owner@example.com"); await w.getByText("Welcome back").waitFor(); ok("if the email service is down, people still get in where it is safe");
  const [r] = await db(async (d) => (await d.query("SELECT pass_hash, email_verified FROM users WHERE email = 'victim@example.com'")).rows); assert.deepEqual(r, { pass_hash: null, email_verified: true }); ok("the old password on that address is gone");
  console.log(`\nAll ${n} email checks passed`);
} catch (e) { console.error("FAILED:", e); process.exitCode = 1; for (const c of browser.contexts().slice(-2)) for (const p of c.pages()) console.error((await p.locator("body").innerText().catch(() => "")).slice(0, 500)); }
finally { await browser.close(); server.kill(); mock.close(); }
