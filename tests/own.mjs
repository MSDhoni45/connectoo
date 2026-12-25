// People can use their own Upload-Post key. Nobody's key may ever reach somebody else's accounts. Run npm run build first.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(import.meta.url), { chromium } = require("playwright"), sharp = require("sharp");
const BASE = "http://localhost:3161", MOCK = "http://localhost:3162", DIR = mkdtempSync(join(tmpdir(), "co-own-")), shots = process.env.SHOTS;
let n = 0; const log = [], ok = (m) => console.log(`ok ${++n} - ${m}`), calls = (k) => log.filter((l) => l.key === k);
const until = async (fn, label) => { for (let i = 0; i < 80; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 150)); } throw new Error(`timed out: ${label}`); };
writeFileSync(join(DIR, "p.jpg"), await sharp({ create: { width: 40, height: 40, channels: 3, background: "#0af" } }).jpeg().toBuffer());
const ig = (u) => ({ username: u, handle: u, display_name: u, reauth_required: false });
// All three use a profile with the same name on purpose.
const store = { "site-key-1": { limit: 2, profiles: [{ username: "default", social_accounts: { instagram: ig("owner.ig") } }] }, "amy-key-22": { limit: 2, profiles: [{ username: "default", social_accounts: { instagram: ig("amy.shop") } }] }, "bob-key-33": { limit: 2, profiles: [{ username: "default", social_accounts: {} }] } };
const off = new Set();
const mock = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks), url = new URL(req.url, MOCK), q = url.searchParams, type = req.headers["content-type"] ?? "";
  const send = (s, o = {}) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (url.pathname.startsWith("/signin.example.com/")) { const p = store[q.get("k")].profiles.find((x) => x.username === q.get("p")); (p.social_accounts ??= {})[q.get("id")] = ig(`${q.get("k").slice(0, 3)}.new`); res.writeHead(302, { location: `${q.get("to")}?connect_status=success` }); return res.end(); }
  const key = `${req.method} ${url.pathname.replace("/api.upload-post.com/api", "")}`, who = (req.headers.authorization ?? "").replace("Apikey ", ""), state = store[who];
  const body = type.includes("multipart") ? await new Response(raw, { headers: { "content-type": type } }).formData() : type.includes("json") && raw.length ? JSON.parse(raw) : {};
  log.push({ key, who, body, q }); if (!state || off.has(who)) return send(401);
  switch (key) {
    case "GET /uploadposts/me": return send(200, { plan: "Default", api_usage: { used: 0, limit: 10, remaining: 10, resets_at: "2027-01-21T00:00:00Z" } });
    case "GET /uploadposts/users": return send(200, { limit: state.limit, plan: "Default", profiles: state.profiles });
    case "POST /uploadposts/users": state.profiles.push({ username: body.username, social_accounts: {} }); return send(201);
    case "DELETE /uploadposts/users": state.profiles = state.profiles.filter((p) => p.username !== body.username); return send(200);
    case "POST /upload_photos": return send(200, { request_id: "r1", results: { instagram: { success: true, platform_post_id: "9", post_url: "https://www.instagram.com/p/9" } } });
    case "GET /uploadposts/media": return send(200, { media: [{ id: "8", caption: "x", permalink: "https://www.instagram.com/p/8" }] });
    case "GET /uploadposts/comments": return send(200, { comments: [{ id: "c1", text: `hello ${who.slice(0, 3)}`, username: "kim" }] });
  }
  if (key.startsWith("GET /analytics/")) return send(200, { [q.get("platforms")]: { followers: 5 } });
  const m = /^POST \/uploadposts\/oauth\/(\w+)\/start$/.exec(key);
  if (m) return send(200, { authorize_url: `https://signin.example.com/go?${new URLSearchParams({ k: who, p: body.profile, id: m[1], to: body.redirect_url })}` });
  send(404);
}).listen(3162);
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3161"], { stdio: ["ignore", "ignore", process.env.DEBUG ? "inherit" : "ignore"], env: { ...process.env, APP_URL: BASE, DATA_DIR: DIR, DATABASE_URL: "", MOCK_API: MOCK, WORKER_MS: "1000", SETUP_CODE: "own-code", UPLOADPOST_API_KEY: "site-key-1", UPLOADPOST_FOR: "owner" } });
const browser = await chromium.launch();
try {
  await until(async () => { try { return (await fetch(BASE)).ok; } catch { return false; } }, "server");
  const join1 = async (mail) => { const c = await browser.newContext({ viewport: { width: 745, height: 800 } }), p = await c.newPage(); p.setDefaultTimeout(10000); await p.goto(BASE); await p.getByLabel("Your email").fill(mail); await p.getByRole("button", { name: "Continue with email" }).click(); await p.getByLabel("Choose a password").fill("correct horse 42"); await p.getByRole("button", { name: "Create my free account" }).click(); await p.waitForURL("**/app"); return p; };
  const at = (p) => p.goto(`${BASE}/accounts`), names = (p) => p.locator(".accounts .name strong").allTextContents(), add = async (p, k) => { await at(p); await p.getByLabel("Paste it here").fill(k); await p.getByRole("button", { name: "Turn them on" }).click(); };
  const press = async (p, id) => { await p.getByRole("button", { name: new RegExp(`^(Connect|Add another) ${id}$`) }).click(); };
  const boss = await join1("own@example.com"); await boss.goto(`${BASE}/setup`); await boss.getByLabel("Setup code").fill("own-code"); await boss.getByRole("button", { name: "Continue as owner" }).click(); await boss.getByText("One key for seven platforms").waitFor();
  await at(boss); assert.equal(await boss.getByLabel("Paste it here").count(), 0); await press(boss, "instagram"); await boss.locator(".accounts").getByText("@owner.ig").waitFor(); ok("the owner keeps using the site's key");

  const amy = await join1("amy@example.com"), bob = await join1("bob@example.com"); await at(amy); assert.equal(await amy.getByRole("button", { name: "Connect instagram" }).count(), 0); if (shots) await amy.screenshot({ path: join(shots, "key.png"), fullPage: true });
  await add(amy, "wrong-key-99"); await amy.getByText("That key was not accepted").waitFor(); await add(amy, "bad key\nX: 1"); await amy.getByText("That key was not accepted").waitFor(); await at(amy); assert.equal(await amy.getByRole("button", { name: "Connect instagram" }).count(), 0); ok("a wrong key is refused and not kept");
  await add(amy, "amy-key-22"); await amy.locator(".accounts").getByText("@amy.shop").waitFor(); assert.deepEqual(await names(amy), ["@amy.shop"]); if (shots) await amy.screenshot({ path: join(shots, "on.png"), fullPage: true }); ok("someone's own free key opens Instagram and brings in their own account");
  assert.ok(!(await amy.content()).includes("amy-key-22")); ok("the key is never sent back to the browser");
  await press(amy, "threads"); await amy.locator(".accounts").getByText("@amy.new").waitFor(); assert.equal(calls("POST /uploadposts/oauth/threads/start")[0].who, "amy-key-22"); ok("Connect uses their own place, not the owner's");
  await press(amy, "instagram"); await until(async () => (await names(amy).catch(() => [])).length === 3, "second instagram"); assert.equal(store["amy-key-22"].profiles.length, 2); assert.equal(store["site-key-1"].profiles.length, 1); await at(amy); assert.equal(await amy.getByRole("button", { name: /instagram$/ }).count(), 0); await amy.getByText("Your Upload-Post account is full").first().waitFor(); ok("a full free plan says so instead of failing");

  await add(bob, "bob-key-33"); await bob.getByText("Your Upload-Post key is on.").waitFor(); assert.deepEqual(await names(bob), []); await press(bob, "instagram"); await bob.locator(".accounts").getByText("@bob.new").waitFor(); assert.deepEqual(await names(bob), ["@bob.new"]); await at(boss); assert.deepEqual(await names(boss), ["@owner.ig"]); ok("each person sees only their own accounts");
  const post = async (p, words, h) => { await p.goto(`${BASE}/app`); for (const b of await p.locator(".apps input:checked").all()) await b.uncheck({ force: true }); await p.locator(".apps label", { hasText: h }).first().locator("input").check({ force: true }); await p.locator('.compose input[type="file"]').first().setInputFiles(join(DIR, "p.jpg")); await p.locator(".photos li").first().waitFor(); await p.getByLabel("What do you want to say?").fill(words); await p.getByRole("button", { name: "Post now" }).click(); };
  await Promise.all([post(amy, "from amy", "@amy.shop"), post(bob, "from bob", "@bob.new"), post(boss, "from boss", "@owner.ig")]); await until(() => calls("POST /upload_photos").length === 3, "three posts");
  assert.deepEqual(Object.fromEntries(calls("POST /upload_photos").map((c) => [c.body.get("title"), c.who])), { "from amy": "amy-key-22", "from bob": "bob-key-33", "from boss": "site-key-1" }); ok("three people posting at once each use only their own key");
  await Promise.all([[amy, "amy"], [bob, "bob"], [boss, "sit"]].map(async ([p, w]) => { await p.goto(`${BASE}/comments`); await p.getByText(`hello ${w}`).first().waitFor(); for (const x of ["amy", "bob", "sit"]) if (x !== w) assert.equal(await p.getByText(`hello ${x}`).count(), 0); })); ok("comments stay with the right person");

  off.add("bob-key-33"); await post(bob, "again", "@bob.new"); await until(async () => { await bob.goto(`${BASE}/app`); return bob.getByText("Your Upload-Post key is not working").count(); }, "told"); assert.equal(calls("POST /upload_photos").filter((c) => c.body.get("title") === "again").length, 0); ok("a key that stops working says so and never falls back to the owner's");
  const before = log.length; await at(amy); await amy.getByRole("button", { name: "Remove your Upload-Post key" }).click(); await amy.getByLabel("Paste it here").waitFor(); assert.ok(await amy.getByText("Please connect again").count()); await amy.goto(`${BASE}/comments`); assert.equal(log.slice(before).filter((l) => l.who === "site-key-1").length, 0); await add(amy, "amy-key-22"); await until(async () => { await at(amy); return !(await amy.getByText("Please connect again").count()); }, "back"); assert.equal((await names(amy)).length, 3); ok("removing the key stops everything, and adding it again brings the accounts back");
  await amy.getByText("Delete my account").first().click(); await amy.locator('input[name="sure"]').check(); await amy.getByRole("button", { name: "Delete my account" }).click(); await until(() => store["amy-key-22"].profiles.length === 1, "cleaned"); assert.equal(store["amy-key-22"].profiles[0].username, "default"); assert.ok(calls("DELETE /uploadposts/users").every((c) => c.who === "amy-key-22")); assert.equal(store["site-key-1"].profiles.length, 1); ok("deleting an account cleans up only what Connectoo made in that person's own account");
  console.log(`${n} checks passed`);
} catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); server.kill(); mock.close(); }
