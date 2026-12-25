// One Upload-Post key connects seven platforms: sign-in and back, posts, inbox, numbers, AI tools and safe limits. Run npm run build first.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isPublic, goodLink } from "../lib/public-file.ts";
const require = createRequire(import.meta.url), { chromium } = require("playwright"), sharp = require("sharp");
const BASE = "http://localhost:3141", MOCK = "http://localhost:3142", KEY = "up-right", DIR = mkdtempSync(join(tmpdir(), "co-br-")), shots = process.env.SHOTS;
let n = 0; const log = [], ok = (m) => console.log(`ok ${++n} - ${m}`), calls = (k) => log.filter((l) => l.key === k);
const until = async (fn, label) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 150)); } throw new Error(`timed out: ${label}`); };
const png = await sharp({ create: { width: 40, height: 40, channels: 4, background: "#0af" } }).png().toBuffer(), jpg = await sharp(png).flatten().jpeg().toBuffer(); writeFileSync(join(DIR, "p.jpg"), jpg);
for (const [n, background] of [["c1", "#d11"], ["c2", "#1a1"], ["c3", "#11d"]]) writeFileSync(join(DIR, `${n}.jpg`), await sharp({ create: { width: 600, height: 400, channels: 3, background } }).jpeg().toBuffer());
// The pretend service keeps its own list, in the shape the real one answers with.
const ig = (u) => ({ username: u, handle: u, display_name: u, reauth_required: false });
const state = { limit: 2, used: 0, profiles: [{ username: "default", social_accounts: { instagram: ig("rohit.demo"), linkedin: "" } }, { username: "second", social_accounts: { instagram: ig("freak.demo") } }] };
let grant = true, person = 1, fetched = [];
const mock = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks), url = new URL(req.url, MOCK), path = url.pathname.replace("/api.upload-post.com/api", ""), key = `${req.method} ${path}`, q = url.searchParams, type = req.headers["content-type"] ?? "";
  const send = (s, o = {}) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (url.pathname === "/cb") return res.end("ok");
  if (url.pathname.startsWith("/files.example.com/")) { res.writeHead(200); return res.end(url.pathname.endsWith("png") ? png : url.pathname.endsWith("jpg") ? jpg : "<html>"); }
  if (url.pathname.startsWith("/www.instagram.com/oauth/authorize")) return res.end("the real Instagram page");
  if (url.pathname.startsWith("/signin.example.com/")) { // the platform's own page, which says yes and sends the person back
    const p = state.profiles.find((x) => x.username === q.get("p")), id = q.get("id"), to = new URL(q.get("to"));
    const put = () => { (p.social_accounts ??= {})[id] = id === "linkedin" ? { display_name: "Rohit K" } : ig(`${id}.new${person++}`); };
    if (grant) id === "linkedin" ? setTimeout(put, 1000) : put(); // LinkedIn shows up in the list a little late
    to.searchParams.set("connect_status", grant === null ? "cancelled" : "success"); to.searchParams.set("platform", id); res.writeHead(302, { location: to.href }); return res.end();
  }
  const form = type.includes("multipart") ? await new Response(raw, { headers: { "content-type": type } }).formData() : null, body = type.includes("json") && raw.length ? JSON.parse(raw) : form ?? {};
  log.push({ key, body, q });
  if (req.headers.authorization !== `Apikey ${KEY}`) return send(401, { success: false });
  switch (key) {
    case "GET /uploadposts/me": return send(200, { success: true, plan: "Default", api_usage: { used: state.used, limit: 10, remaining: 10 - state.used, unlimited: false, resets_at: "2027-01-21T00:00:00Z" } });
    case "GET /uploadposts/users": return send(200, { success: true, limit: state.limit, plan: "Default", profiles: state.profiles });
    case "POST /uploadposts/users": if (state.profiles.length >= state.limit) return send(403, {}); state.profiles.push({ username: body.username, social_accounts: {} }); return send(201, { success: true });
    case "DELETE /uploadposts/users": state.profiles = state.profiles.filter((p) => p.username !== body.username); return send(200, { success: true });
    case "DELETE /uploadposts/users/social": state.profiles.find((p) => p.username === body.profile_username).social_accounts[body.social_platform] = ""; return send(200, { success: true });
    case "GET /uploadposts/linkedin/pages": return send(200, { pages: [{ id: "urn:li:organization:77", name: "Influ Co" }] });
    case "GET /uploadposts/facebook/pages": return send(200, { pages: [{ id: "501", name: "Page One" }, { id: "502", name: "Page Two" }] });
    case "POST /upload_text": case "POST /upload_photos": case "POST /upload": { fetched = []; for (const f of [...form.getAll("photos[]"), ...form.getAll("video")]) { const r = await fetch(f); fetched.push([r.status, r.headers.get("content-type")]); } state.used++; return send(200, { success: true, request_id: "r1", total_platforms: 1 }); }
    case "GET /uploadposts/status": { const p = log.findLast((l) => /POST \/upload/.test(l.key)).body.get("platform[]"), polls = calls(key).length; return send(200, polls % 2 ? { status: "in_progress", results: [] } : { status: "completed", results: [{ platform: p, success: true, platform_post_id: "900", post_url: `https://www.${p}.com/p/900` }] }); }
    case "GET /uploadposts/media": return send(200, { success: true, media: [{ id: "800", caption: "An older post", permalink: "https://www.instagram.com/p/800", timestamp: "2026-12-20T10:00:00+0000", media_type: "IMAGE" }] });
    case "GET /uploadposts/comments": return send(200, { comments: q.get("user") === "default" && q.get("platform") === "instagram" ? [{ id: "c1", text: "Lovely! <b>x</b>", timestamp: "2026-12-20T11:00:00+0000", username: "kim", user: { username: "kim" } }, { id: "c2", text: "my own", username: "rohit.demo" }] : [] });
    case "POST /uploadposts/comments/create": case "POST /uploadposts/comments/action": return send(200, { success: true });
    case "GET /uploadposts/post-analytics": return send(200, { success: true, platforms: { [q.get("platform")]: { success: true, post_metrics: { likes: 31, comments: 4, shares: 2, views: 115 } } } });
  }
  if (path.startsWith("/analytics/")) return send(200, { [q.get("platforms")]: { followers: 1214, reach: 14108, views: 24529, likes: 1333, comments: 38, shares: 335, saves: 8 } });
  const m = /^POST \/uploadposts\/oauth\/(\w+)\/start$/.exec(key);
  if (m) return state.profiles.some((p) => p.username === body.profile) ? send(200, { success: true, authorize_url: `https://signin.example.com/go?${new URLSearchParams({ p: body.profile, id: m[1], to: body.redirect_url.split("?")[0] })}`, expires_in: 900 }) : send(404);
  console.error("UNEXPECTED", key); send(404);
}).listen(3142);
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3141"], { stdio: ["ignore", "ignore", process.env.DEBUG ? "inherit" : "ignore"], env: { ...process.env, APP_URL: BASE, DATA_DIR: DIR, DATABASE_URL: "", MOCK_API: MOCK, WORKER_MS: "1000", SETUP_CODE: "own-code" } });
const browser = await chromium.launch();
try {
  for (const a of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "172.20.0.1", "192.168.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "64:ff9b::a00:1", "2002:a00:1::"]) assert.equal(isPublic(a), false, a);
  for (const a of ["8.8.8.8", "2606:4700::1111"]) assert.equal(isPublic(a), true, a);
  for (const u of ["http://a.com/x.jpg", "https://127.0.0.1/x", "https://[::1]/x", "https://localhost/x", "https://a.com:8443/x", "https://u:p@a.com/x", "https://2130706433/x", "file:///etc/passwd"]) assert.equal(goodLink(u), null, u);
  ok("links from an AI app can never reach this server's own network");
  await until(async () => { try { return (await fetch(BASE)).ok; } catch { return false; } }, "server");
  const join1 = async (mail) => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1 }), p = await c.newPage(); p.setDefaultTimeout(10000); await p.goto(BASE); await p.getByLabel("Your email").fill(mail); await p.getByRole("button", { name: "Continue with email" }).click(); await p.getByLabel("Choose a password").fill("correct horse 42"); await p.getByRole("button", { name: "Create my free account" }).click(); await p.waitForURL("**/app"); return p; };
  const snap = async (p, name) => shots && p.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
  const page = await join1("own@example.com"), names = (p) => p.locator(".accounts .name strong").allTextContents(), at = async (p) => { await p.goto(`${BASE}/accounts`); };
  await at(page); await page.getByText("Are you the owner of this site?").waitFor(); assert.equal(await page.getByRole("button", { name: "Connect instagram" }).count(), 0);
  await page.getByRole("link", { name: "Finish setup" }).click(); await page.getByLabel("Setup code").fill("own-code"); await page.getByRole("button", { name: "Continue as owner" }).click(); await page.getByLabel("Upload-Post API key").waitFor();
  await at(page); await page.getByText("more platforms with one key").waitFor(); await snap(page, "1-before"); await page.getByRole("link", { name: "Turn them on" }).click();
  const save = async (k) => { await page.getByLabel("Upload-Post API key").fill(k); await page.locator("details", { has: page.getByLabel("Upload-Post API key") }).getByRole("button", { name: "Save" }).click(); };
  await save("wrong"); await page.getByText("did not accept that key").waitFor(); await at(page); assert.equal(await page.getByRole("button", { name: "Connect instagram" }).count(), 0); ok("a wrong key is refused and not kept");
  await page.goto(`${BASE}/setup?open=one`); await save(KEY); await page.waitForURL("**/accounts"); assert.deepEqual((await names(page)).sort(), ["@freak.demo", "@rohit.demo"]); await snap(page, "2-after"); ok("the right key turns the buttons on and brings in accounts already connected there");
  for (const id of ["linkedin", "facebook", "youtube", "threads", "x", "pinterest"]) await page.getByRole("button", { name: `Connect ${id}` }).waitFor();

  const go = async (p, id, label = "(Connect|Add another|Reconnect)") => { await p.getByRole("button", { name: new RegExp(`^${label} ${id}$`) }).first().click(); };
  await go(page, "linkedin"); await page.locator(".accounts").getByText("Rohit K", { exact: true }).waitFor(); await page.locator(".accounts").getByText("Influ Co", { exact: true }).waitFor();
  const start = calls("POST /uploadposts/oauth/linkedin/start")[0].body; assert.equal(start.profile, "default"); assert.match(start.redirect_url, /\/connect\/bridge\/linkedin\/\w+/); ok("Connect goes to the platform's page and comes back, with the company page too");
  await page.goto(`${start.redirect_url}?connect_status=success`); await page.getByText("opened twice").waitFor();
  grant = false; await at(page); await go(page, "threads"); await page.getByText("Nothing was connected.").waitFor(); grant = null; await at(page); await go(page, "threads"); await page.getByText("Nothing was connected.").waitFor(); grant = true; ok("a used link, a cancelled sign-in and a false “success” connect nothing");
  await at(page); await go(page, "facebook"); await page.locator(".accounts").getByText("Page Two").waitFor();
  await go(page, "youtube"); await page.locator(".accounts").getByText("youtube.new", { exact: false }).first().waitFor(); assert.equal(state.profiles.length, 2); ok("Pages and channels connect without using more of the plan");
  await at(page); await page.getByRole("link", { name: "Make room for Instagram" }).click(); await page.waitForURL("**/setup?open=instagram"); await at(page); assert.equal(await page.getByRole("button", { name: /instagram$/ }).count(), 0); assert.equal(calls("POST /uploadposts/users").length, 0); ok("it stops before the plan's limit, so nothing can cost extra");

  // posting
  await page.goto(`${BASE}/app`); const pick = (h) => page.locator(".apps label", { hasText: h });
  for (const b of await page.locator(".apps input:checked").all()) await b.uncheck({ force: true });
  await pick("@rohit.demo").locator("input").check({ force: true }); await page.locator('.compose input[type="file"], .write input[type="file"]').first().setInputFiles(join(DIR, "p.jpg")); await page.locator(".photos li").first().waitFor();
  await page.getByLabel("What do you want to say?").fill("Fresh colours"); await page.getByRole("button", { name: "Post now" }).click();
  await until(() => calls("POST /upload_photos").length, "upload"); const f = calls("POST /upload_photos")[0].body; assert.deepEqual([f.get("user"), f.get("platform[]"), f.get("title"), f.get("media_type"), f.get("async_upload")], ["default", "instagram", "Fresh colours", "IMAGE", "true"]); assert.deepEqual(fetched, [[200, "image/jpeg"]]);
  await until(async () => { await page.goto(`${BASE}/app`); return page.locator('.posts a[href="https://www.instagram.com/p/900"]').count(); }, "posted"); ok("a photo goes out to the right Instagram account and its link comes back");

  // collage
  { await page.goto(`${BASE}/app`); for (const b of await page.locator(".apps input:checked").all()) await b.uncheck({ force: true });
    await pick("@rohit.demo").locator("input").check({ force: true }); await page.locator('.compose input[type="file"], .write input[type="file"]').first().setInputFiles(["c1", "c2", "c3"].map((n) => join(DIR, `${n}.jpg`)));
    await until(async () => (await page.locator(".photos li").count()) === 3, "3 photos"); assert.equal(await page.locator(".collage").count(), 0);
    const size = () => page.locator(".collage").evaluate(async (x) => { await x.decode(); return `${x.naturalWidth}x${x.naturalHeight}`; }).catch(() => "");
    const corner = () => page.locator(".collage").evaluate(async (x) => { await x.decode(); const c = document.createElement("canvas"); c.width = x.naturalWidth; c.height = x.naturalHeight; const g = c.getContext("2d"); g.drawImage(x, 0, 0); const [r, gg, b] = g.getImageData(60, 60, 1, 1).data; return r > 150 ? "red" : gg > 100 ? "green" : b > 150 ? "blue" : "?"; }).catch(() => "");
    await page.getByRole("button", { name: "One collage" }).click(); await until(async () => (await size()) === "1080x1080", "square"); assert.equal(await corner(), "red");
    await page.getByRole("button", { name: "Tall" }).click(); await until(async () => (await size()) === "1080x1350", "tall"); await page.getByRole("button", { name: "White borders" }).click();
    await page.getByRole("button", { name: "Move earlier" }).first().click(); await until(async () => (await corner()) === "green", "new order"); await snap(page, "4-collage");
    const was = calls("POST /upload_photos").length; await page.getByLabel("What do you want to say?").fill("Three in one"); await page.getByRole("button", { name: "Post now" }).click(); await until(() => calls("POST /upload_photos").length > was, "collage post");
    const c = calls("POST /upload_photos").at(-1).body; assert.equal(c.getAll("photos[]").length, 1); assert.equal(c.get("title"), "Three in one"); ok("three photos become one collage, in the chosen shape and order"); }

  await page.goto(`${BASE}/comments`); await page.getByText("Lovely! <b>x</b>").waitFor(); assert.equal(await page.getByText("my own").count(), 0); const talk = page.locator(".talk").first();
  await talk.getByLabel("Your reply").fill("Thank you!"); await talk.getByRole("button", { name: "Reply" }).click(); await until(() => calls("POST /uploadposts/comments/create").length, "reply"); assert.deepEqual(calls("POST /uploadposts/comments/create")[0].body, { platform: "instagram", user: "default", comment_id: "c1", message: "Thank you!" });
  await page.goto(`${BASE}/comments`); await page.locator(".talk").first().getByRole("button", { name: "Hide" }).click(); await page.getByText("Hidden from everyone else.").waitFor(); assert.equal(calls("POST /uploadposts/comments/action")[0].body.action, "hide"); ok("comments can be read, answered and hidden");
  await page.goto(`${BASE}/insights`); await page.getByText("1,214").first().waitFor(); await page.getByText("14,108").first().waitFor(); await snap(page, "3-insights"); const reads = log.filter((l) => l.key.startsWith("GET /analytics")).length; await page.reload(); assert.equal(log.filter((l) => l.key.startsWith("GET /analytics")).length, reads); ok("followers and reach show, and are read once an hour at most");

  // an AI app
  const cb = `${MOCK}/cb`, v = "v".repeat(50), { client_id } = await (await fetch(`${BASE}/oauth/register`, { method: "POST", body: JSON.stringify({ client_name: "Test AI", redirect_uris: [cb] }) })).json();
  await page.goto(`${BASE}/oauth/authorize?${new URLSearchParams({ response_type: "code", client_id, redirect_uri: cb, code_challenge_method: "S256", code_challenge: createHash("sha256").update(v).digest("base64url") })}`); await page.getByRole("button", { name: "Allow" }).click(); await page.waitForURL("**/cb**");
  const t = await (await fetch(`${BASE}/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", client_id, redirect_uri: cb, code_verifier: v, code: new URL(page.url()).searchParams.get("code") }) })).json();
  const tool = async (name, args = {}) => { const r = await (await fetch(`${BASE}/mcp`, { method: "POST", headers: { authorization: `Bearer ${t.access_token}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) })).json(), x = r.result.content[0].text; return r.result.isError ? { error: x } : JSON.parse(x); };
  const acc = (await tool("list_accounts")).accounts.find((a) => a.name === "@rohit.demo").account_id;
  assert.equal((await tool("get_account_insights")).find((a) => a.account_id === acc).followers, 1214); assert.equal((await tool("list_account_posts", { account_id: acc }))[0].text, "An older post"); assert.equal((await tool("get_results"))[0].views, 115); assert.equal((await tool("list_comments", { account_id: acc }))[0].id, "c1"); ok("the AI can read numbers, posts, results and comments");
  const sent = () => log.filter((l) => /^POST \/upload/.test(l.key) && !l.key.includes("uploadposts")).length, before = sent();
  const d = await tool("create_draft", { account_id: acc, text: "From the AI", media_urls: ["https://files.example.com/a.png", "https://files.example.com/b.jpg"], made_with_ai: true }); assert.equal(d.files_attached, 2); assert.equal(d.still_needed, null);
  for (const bad of ["https://127.0.0.1/a.jpg", "https://localhost/a.jpg", "https://files.example.com/page.html"]) assert.ok((await tool("create_draft", { account_id: acc, text: "x", media_urls: [bad] })).error, bad);
  await new Promise((r) => setTimeout(r, 1500)); assert.equal(sent(), before); await page.goto(`${BASE}/app`); await snap(page, "4-approve"); await page.locator(`#${d.post_id}`).getByRole("button", { name: "Approve and post" }).click(); await until(() => sent() === before + 1, "approved"); await until(async () => (await tool("get_post", { post_id: d.post_id })).status === "published", "live");
  const g = calls("POST /upload_photos").at(-1).body; assert.equal(g.getAll("photos[]").length, 2); assert.equal(g.get("is_ai_generated"), "true"); assert.deepEqual(fetched.map((x) => x[1]), ["image/jpeg", "image/jpeg"]); ok("the AI adds photos from links, and they go out only after a yes");
  { const two = ["https://files.example.com/a.png", "https://files.example.com/b.jpg"], soon = new Date(Date.now() + 9000).toISOString(), was = calls("POST /upload_photos").length;
    const c = await tool("create_draft", { account_id: acc, text: "Later collage", media_urls: two, collage: "wide", scheduled_at: soon }), m = await tool("create_draft", { account_id: acc, text: "Later set", media_urls: two, scheduled_at: soon }); assert.deepEqual([c.files_attached, m.files_attached], [1, 2]);
    assert.match((await tool("create_draft", { account_id: acc, text: "x", media_urls: two.slice(1), collage: "wide" })).error, /2 to 10/);
    for (const x of [c, m]) { await page.goto(`${BASE}/app`); await page.locator(`#${x.post_id}`).getByRole("button", { name: /Approve/ }).click(); await until(async () => (await tool("get_post", { post_id: x.post_id })).status === "scheduled", "scheduled"); }
    assert.ok(Date.now() < Date.parse(soon), "test too slow to prove the wait"); assert.equal(calls("POST /upload_photos").length, was); await until(() => calls("POST /upload_photos").length === was + 2, "both go out", 25000); assert.ok(Date.now() >= Date.parse(soon));
    assert.deepEqual(calls("POST /upload_photos").slice(was).map((x) => x.body.getAll("photos[]").length).sort(), [1, 2]); ok("a collage and a set of photos wait for their time, then go out"); }
  state.used = 10; const e = await tool("create_draft", { account_id: acc, text: "Too many", media_urls: ["https://files.example.com/b.jpg"] }), was = sent(); await page.goto(`${BASE}/app`); await page.locator(`#${e.post_id}`).getByRole("button", { name: "Approve and post" }).click();
  await until(async () => (await tool("get_post", { post_id: e.post_id })).status === "failed", "limit"); assert.match((await tool("get_post", { post_id: e.post_id })).problem, /used up.*2027-01-21/); assert.equal(sent(), was); state.used = 3; ok("when the month's posts are used up it says so and sends nothing");

  // someone else
  const other = await join1("other@example.com"); await at(other); assert.equal(await other.getByRole("button", { name: "Connect instagram" }).count(), 0); assert.equal(await other.getByText("owner of this site").count(), 0); await other.getByText("Not open yet").waitFor(); ok("by default nobody else can use the owner's key");
  await page.goto(`${BASE}/setup?open=one`); await page.getByLabel("Who can connect with it?").selectOption("everyone"); await page.locator("details", { has: page.getByLabel("Upload-Post API key") }).getByRole("button", { name: "Save" }).click(); await page.getByText("Saved", { exact: true }).waitFor();
  await at(other); assert.equal(await other.getByRole("button", { name: "Connect instagram" }).count(), 0); const guest = async () => /Connect Instagram/.test((await (await fetch(BASE)).text()).split("With your own free Upload-Post account")[0]); assert.equal(await guest(), false);
  await page.goto(`${BASE}/setup?open=one`); await page.getByText("no free profiles").waitFor();
  state.limit = 3; assert.equal(await guest(), true); ok("a Connect button only shows while there is a place for it"); await at(other); await go(other, "instagram"); await other.locator(".accounts").getByText("@instagram.new", { exact: false }).waitFor(); assert.equal((await names(other)).length, 1); const own = state.profiles[2].username; assert.match(own, /^cto_/);
  await at(page); assert.equal((await names(page)).filter((x) => x.startsWith("@instagram")).length, 0); ok("everyone gets a separate place and sees only their own accounts");
  await go(other, "x"); await other.locator(".accounts").getByText("@x.new", { exact: false }).waitFor(); const back = calls("POST /uploadposts/oauth/x/start").at(-1).body; assert.equal(back.profile, own);
  const drop = async (p, h) => { const li = p.locator(".accounts li", { hasText: h }).first(); await li.getByRole("button", { name: "Disconnect" }).click(); await until(async () => !(await names(p)).some((x) => x.includes(h)), "gone"); };
  await drop(page, "@freak.demo"); assert.equal(calls("DELETE /uploadposts/users/social").length, 0); assert.ok(state.profiles[1].social_accounts.instagram); await drop(other, "@x.new"); assert.deepEqual(calls("DELETE /uploadposts/users/social")[0].body, { profile_username: own, social_platform: "x" }); ok("disconnecting also ends access there, but never touches what the owner set up themselves");
  await other.getByText("Delete my account").first().click(); await other.locator('input[name="sure"]').check(); await other.getByRole("button", { name: "Delete my account" }).click(); await until(() => state.profiles.length === 2, "profile removed"); assert.deepEqual(state.profiles.map((p) => p.username), ["default", "second"]); ok("deleting an account removes its place too");
  await page.goto(`${BASE}/setup?open=instagram`); const card = page.locator("details", { has: page.locator("summary", { hasText: /^Instagram/ }) }); await card.getByLabel("Client ID").fill("cid"); await card.getByRole("button", { name: "Save" }).click(); await card.getByText("Both keys are needed").waitFor(); assert.equal(await card.getByText("Saved", { exact: true }).count(), 0); ok("one key without the other is refused"); await card.getByLabel("Client ID").fill("cid"); await card.getByLabel("Client secret").fill("sec"); await card.getByRole("button", { name: "Save" }).click(); await card.getByText("Saved", { exact: true }).waitFor();
  assert.equal(await card.getByLabel("Who can connect?").inputValue(), "testers");
  await at(page); await go(page, "instagram"); await page.getByText("the real Instagram page").waitFor(); ok("a platform's own keys take over once they are saved");
  state.limit = 2; const third = await join1("third@example.com"); await at(third); assert.equal(await third.getByRole("button", { name: "Connect instagram" }).count(), 0);
  await page.goto(`${BASE}/setup?open=tester`); await page.getByRole("button", { name: "Make a new test account" }).click(); const name = await page.getByLabel("Test account name").inputValue(), pass = await page.getByLabel("Test account password").inputValue();
  const rc = await browser.newContext(), rev = await rc.newPage(); rev.setDefaultTimeout(10000); await rev.goto(BASE); await rev.getByLabel("Your email").fill(name); await rev.getByRole("button", { name: "Continue with email" }).click(); await rev.getByLabel(/password/i).first().fill(pass); await rev.keyboard.press("Enter"); await rev.waitForURL("**/app");
  await at(rev); assert.equal((await names(rev)).length, 0); await go(rev, "instagram"); await rev.getByText("the real Instagram page").waitFor(); await rev.goto(`${BASE}/setup`); await rev.getByText("only for the owner").waitFor(); ok("while a platform is being checked, only the owner and the test account can connect it");
  await page.goto(`${BASE}/setup?open=instagram`); const c2 = page.locator("details", { has: page.locator("summary", { hasText: /^Instagram/ }) }); await c2.getByLabel("Who can connect?").selectOption("everyone"); await c2.getByRole("button", { name: "Save" }).click(); await c2.getByText("Saved", { exact: true }).waitFor();
  await at(third); await go(third, "instagram"); await third.getByText("the real Instagram page").waitFor(); ok("once approved, one switch opens it to everyone");
  assert.ok(!(await (await fetch(`${BASE}/`)).text()).includes(KEY)); console.log(`${n} checks passed`);
} catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); server.kill(); mock.close(); }
