// Several accounts on one platform, groups, many posts at once, Facebook, TikTok, Pinterest, the offline page and a new domain. Run npm run build first.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer, request } from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = "http://localhost:3125", MOCK = "http://localhost:3126", DATA_DIR = mkdtempSync(join(tmpdir(), "co-many-"));
let n = 0, who = 1, codes = 0, ttPart = 0; const log = [], ok = (m) => console.log(`ok ${++n} - ${m}`), calls = (k) => log.filter((l) => l.key === k);
const until = async (fn, label) => { for (let i = 0; i < 75; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 200)); } throw new Error(`timed out: ${label}`); };
/** Each pretend platform signs in as person `who`, and every key only works for its own account. */
const mock = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks), url = new URL(req.url, MOCK), key = `${req.method} ${url.pathname}`, auth = (req.headers.authorization ?? "").replace("Bearer ", ""), type = req.headers["content-type"] ?? "", q = url.searchParams;
  const body = type.includes("json") && raw.length ? JSON.parse(raw) : type.includes("urlencoded") ? Object.fromEntries(new URLSearchParams(raw.toString())) : raw;
  log.push({ key, body, auth, q, range: req.headers["content-range"] });
  const send = (s, o = {}, h = {}) => { res.writeHead(s, { "content-type": "application/json", ...h }); res.end(JSON.stringify(o)); }, me = auth.split("-")[1];
  if (/authorize|authorization$|dialog\/oauth$|pinterest\.com\/oauth\/$|\/v2\/auth$/.test(url.pathname)) { const to = new URL(q.get("redirect_uri")); to.searchParams.set("code", `c${++codes}`); to.searchParams.set("state", q.get("state")); res.writeHead(302, { location: to.href }); return res.end(); }
  switch (key) {
    case "GET /api/ping": return send(200);
    case "POST /api.instagram.com/oauth/access_token": return send(200, { access_token: `igs-${who}` });
    case "GET /graph.instagram.com/access_token": return send(200, { access_token: q.get("access_token").replace("igs", "ig"), expires_in: 5184000 });
    case "GET /graph.instagram.com/v27.0/me": return send(200, { user_id: `90${me}`, username: `shop${me}` });
    case "POST /www.linkedin.com/oauth/v2/accessToken": return send(200, { access_token: `li-${who}`, expires_in: 5184000 });
    case "GET /api.linkedin.com/v2/userinfo": return send(200, { sub: `person${me}`, name: `Person ${me}` });
    case "POST /api.linkedin.com/v2/ugcPosts": return send(body.author === `urn:li:person:person${me}` ? 201 : 403, {}, { "x-restli-id": `urn:li:share:${log.length}` });
    case "POST /api.x.com/2/oauth2/token": return send(200, { access_token: `x-${who}`, refresh_token: `xr-${who}`, expires_in: 7200 });
    case "GET /api.x.com/2/users/me": return send(200, { data: { id: me, username: `xperson${me}` } });
    case "POST /api.x.com/2/tweets": return send(201, { data: { id: String(log.length) } });
    case "POST /oauth2.googleapis.com/token": return send(200, { access_token: `go-${who}`, refresh_token: `gor-${who}`, expires_in: 3600, scope: "https://www.googleapis.com/auth/youtube.force-ssl" });
    case "GET /www.googleapis.com/youtube/v3/channels": return send(200, { items: [{ id: `UC${me}`, snippet: { title: `Channel ${me}` } }] });
    case "POST /oauth2.googleapis.com/revoke": return send(200);
    // Facebook: a short key, a long key, then one key for each Page
    case "GET /graph.facebook.com/v27.0/oauth/access_token": return q.get("client_secret") === "fb-s" ? send(200, { access_token: q.get("grant_type") === "fb_exchange_token" ? (q.get("fb_exchange_token") === "fb-short" ? "fb-long" : "bad") : "fb-short" }) : send(400);
    case "GET /graph.facebook.com/v27.0/me/accounts": return auth === "fb-long" ? send(200, { data: [1, 2, 3].map((i) => ({ id: `70${i}`, name: `Page ${i}`, access_token: `page-${i}` })) }) : send(401);
    case "POST /graph.facebook.com/v27.0/701/feed": return auth === "page-1" ? send(200, { id: "701_1" }) : send(401);
    case "POST /graph.facebook.com/v27.0/702/feed": return auth === "page-2" ? send(200, { id: "702_1" }) : send(401);
    case "POST /graph.facebook.com/v27.0/701/photos": { const f = await fetch(body.url); return send(f.ok && body.published === false ? 200 : 400, { id: `ph${log.length}` }); }
    case "POST /graph-video.facebook.com/v27.0/701/videos": { const f = await fetch(body.file_url); return send(f.ok ? 200 : 400, { id: "vid" }); }
    case "GET /graph.facebook.com/v27.0/701/feed": return send(200, { data: [{ permalink_url: "https://www.facebook.com/701/posts/1", comments: { data: [{ id: "701_1_9", message: "Do you open on Sunday?", from: { id: "5", name: "Kim" }, created_time: "2026-12-20T10:00:00+0000" }] } }] });
    case "GET /graph.facebook.com/v27.0/702/feed": case "GET /graph.facebook.com/v27.0/703/feed": case "GET /graph.instagram.com/v27.0/me/media": case "GET /www.googleapis.com/youtube/v3/commentThreads": return send(200, {});
    case "POST /graph.facebook.com/v27.0/701_1_9/comments": return send(auth === "page-1" && body.message ? 200 : 400, { id: "r" });
    case "POST /graph.facebook.com/v27.0/701_1_9": return send(body.is_hidden === true ? 200 : 400, { success: true });
    // TikTok
    case "POST /open.tiktokapis.com/v2/oauth/token/": return send(200, { access_token: `tt-${who}`, refresh_token: `ttr-${who}`, expires_in: 86400, open_id: `open${who}` });
    case "GET /open.tiktokapis.com/v2/user/info/": return send(200, { data: { user: { open_id: `open${me}`, display_name: `Tok ${me}` } } });
    case "POST /open.tiktokapis.com/v2/post/publish/inbox/video/init/": return send(200, { data: { publish_id: "p1", upload_url: "https://open-upload.tiktokapis.com/video/1" } });
    case "PUT /open-upload.tiktokapis.com/video/1": ttPart += raw.length; return send(201);
    case "POST /open.tiktokapis.com/v2/post/publish/status/fetch/": return send(200, { data: { status: calls(key).length > 1 ? "SEND_TO_USER_INBOX" : "PROCESSING_UPLOAD" } });
    // Pinterest
    case "POST /api.pinterest.com/v5/oauth/token": return req.headers.authorization === `Basic ${Buffer.from("pi-i:pi-s").toString("base64")}` ? send(200, { access_token: "pina", expires_in: 2592000 }) : send(401);
    case "GET /api.pinterest.com/v5/user_account": return send(200, { username: "adapins" });
    case "GET /api.pinterest.com/v5/boards": return send(200, { items: [{ id: "b1", name: "Colours" }, { id: "b2", name: "Rooms" }] });
    case "POST /api.pinterest.com/v5/pins": { const m = body.media_source, list = m.items ?? [m]; return send(body.board_id === "b2" && list.every((x) => x.content_type === "image/jpeg" && Buffer.from(x.data, "base64")[0] === 255) ? 201 : 400, { id: "991" }); }
  }
  if (/^GET \/graph\.facebook\.com\/v27\.0\/(vid|70\d_\d)$/.test(key)) return send(200, { likes: { summary: { total_count: 41 } }, comments: { summary: { total_count: 2 } }, shares: { count: 3 } });
  console.error("UNEXPECTED", key); send(404);
}).listen(3126);
const keys = Object.fromEntries(["INSTAGRAM", "LINKEDIN", "X", "GOOGLE"].flatMap((p) => [[`${p}_CLIENT_ID`, "i"], [`${p}_CLIENT_SECRET`, "s"]]));
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3125"], { stdio: ["ignore", "ignore", process.env.DEBUG ? "inherit" : "ignore"], env: { ...process.env, ...keys, APP_URL: BASE, DATA_DIR, DATABASE_URL: "", MOCK_API: MOCK, WORKER_MS: "1000", YOUTUBE_ENABLED: "true",
  FACEBOOK_CLIENT_ID: "fb-i", FACEBOOK_CLIENT_SECRET: "fb-s", TIKTOK_CLIENT_ID: "tt-i", TIKTOK_CLIENT_SECRET: "tt-s", PINTEREST_CLIENT_ID: "pi-i", PINTEREST_CLIENT_SECRET: "pi-s", RENDER_EXTERNAL_URL: MOCK, AWAKE_MS: "800" } });
const browser = await chromium.launch();
try {
  await until(async () => { try { return (await fetch(BASE)).ok; } catch { return false; } }, "server");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage(); page.setDefaultTimeout(10000);
  await page.goto(BASE); await page.getByText("Use email instead").click(); await page.getByLabel("Your email").fill("many@example.com"); await page.getByRole("button", { name: "Continue with email" }).click(); await page.getByLabel("Choose a password").fill("correct horse 42"); await page.getByRole("button", { name: "Create my free account" }).click(); await page.waitForURL("**/app");
  const add = async (id, person, handle) => { who = person; await page.goto(`${BASE}/accounts`); await Promise.all([page.waitForResponse((r) => r.url().includes(`/connect/${id}/callback`)), (async () => { await page.getByRole("button", { name: new RegExp(`^(Connect|Add another) ${id}$`) }).click(); const on = page.locator("dialog[open]").getByRole("button", { name: /^Continue to / }); if (await on.count()) await on.click(); })()]); await page.waitForURL("**/accounts"); await page.locator(".accounts").getByText(handle, { exact: true }).waitFor(); };
  for (const i of [1, 2, 3, 4]) await add("instagram", i, `@shop${i}`);
  for (const i of [1, 2, 3]) { await add("linkedin", i, `Person ${i}`); await add("x", i, `@xperson${i}`); }
  await add("youtube", 1, "Channel 1"); await add("youtube", 2, "Channel 2"); assert.equal(await page.getByRole("button", { name: /^Disconnect/ }).count(), 12);
  const ig = calls("GET /www.instagram.com/oauth/authorize"); assert.equal(ig[0].q.get("force_reauth"), null); assert.equal(ig[1].q.get("force_reauth"), "true"); assert.match(calls("GET /accounts.google.com/o/oauth2/v2/auth")[0].q.get("prompt"), /select_account/); await page.getByText("First sign in to your other account on LinkedIn.").waitFor(); ok("4 Instagram, 3 LinkedIn, 3 X and 2 YouTube accounts connect side by side");
  await add("linkedin", 2, "Person 2"); assert.equal(await page.locator(".accounts").getByText("Person 2", { exact: true }).count(), 1); ok("connecting the same account again does not make a copy");
  { who = 1; const was = await page.locator(".accounts li").count(); await page.goto(`${BASE}/accounts`); await page.getByRole("button", { name: "Add another linkedin" }).click(); const box = page.locator("dialog[open]"); await box.getByText("all your LinkedIn accounts stay connected here together").waitFor(); assert.match(await box.getByRole("link").getAttribute("href"), /^https:\/\/www\.linkedin\.com\//); if (process.env.SHOTS) { await page.waitForTimeout(900); await page.screenshot({ path: `${process.env.SHOTS}/switch.png` }); }
    await box.getByRole("button", { name: "Continue to LinkedIn" }).click(); await page.getByText("LinkedIn sent back Person 1, which is already connected").waitFor(); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/same.png` }); assert.equal(await page.locator(".accounts li").count(), was); ok("if a platform sends the same account again, it says so and how to switch"); }
  for (let i = 4; i <= 10; i++) await add("linkedin", i, `Person ${i}`); assert.equal(await page.getByRole("button", { name: "Add another linkedin" }).count(), 0); ok("each platform stops at 10 accounts");
  await page.getByRole("button", { name: "Disconnect Channel 1" }).click(); await page.getByText("Channel 1", { exact: true }).waitFor({ state: "detached" }); assert.equal(calls("POST /oauth2.googleapis.com/revoke").length, 0);
  await page.getByRole("button", { name: "Disconnect Channel 2" }).click(); await page.getByRole("button", { name: "Connect youtube" }).waitFor(); assert.equal(calls("POST /oauth2.googleapis.com/revoke").length, 1); ok("disconnecting one channel leaves the other one working");
  for (let i = 4; i <= 10; i++) { await page.getByRole("button", { name: `Disconnect Person ${i}`, exact: true }).click(); await page.locator(".accounts").getByText(`Person ${i}`, { exact: true }).waitFor({ state: "detached" }); }

  assert.equal(calls("GET /api/ping").length, 0);
  const box = page.getByLabel("What do you want to say?"), go = page.getByRole("button", { name: "Post now" }), form = page.locator("form.compose");
  const pick = async (...names) => { for (const l of await form.locator(".apps label").all()) if ((await l.locator("input").isChecked()) !== names.includes(await l.locator("small").innerText())) await l.click(); };
  await page.goto(`${BASE}/app`); await pick("Person 1", "Person 3"); await page.getByRole("button", { name: "Groups" }).click(); const sheet = page.locator("dialog[open]"); await sheet.getByLabel("Name for a new group").fill("My team"); await sheet.getByRole("button", { name: "Save group" }).click(); await sheet.getByText("2 accounts").waitFor(); await sheet.getByRole("button", { name: "Close" }).click();
  await pick("Person 2"); await page.getByRole("button", { name: "My team" }).click(); assert.equal(await form.locator(".apps input:checked").count(), 2);
  await box.fill("#studio #colour"); await page.getByRole("button", { name: "Saved texts" }).click(); await sheet.getByRole("button", { name: "Save what I wrote" }).click(); await sheet.locator(".use").waitFor(); await sheet.getByRole("button", { name: "Close" }).click();
  await box.fill("Hello team"); await page.getByRole("button", { name: "Saved texts" }).click(); await sheet.locator(".use").click(); assert.equal(await box.inputValue(), "Hello team\n\n#studio #colour"); await go.click(); await page.locator('.island[data-on="true"]').waitFor();
  await until(() => calls("POST /api.linkedin.com/v2/ugcPosts").length === 2, "two people"); assert.deepEqual(calls("POST /api.linkedin.com/v2/ugcPosts").map((c) => [c.auth, c.body.author]).sort(), [["li-1", "urn:li:person:person1"], ["li-3", "urn:li:person:person3"]]); ok("a saved group and a saved text post to the right two accounts, each with its own key");

  await page.reload(); await pick("@xperson1", "@xperson2"); await box.fill("Same words everywhere"); await go.click(); await page.getByText("X does not allow the same post").waitFor(); assert.equal(calls("POST /api.x.com/2/tweets").length, 0);
  await page.getByLabel("Different text for each account").check(); await page.getByLabel("X @xperson2", { exact: true }).fill("My own words here"); await go.click(); await until(() => calls("POST /api.x.com/2/tweets").length === 2, "two different");
  await page.reload(); await pick("@xperson3"); await box.fill("same words, EVERYWHERE!"); await go.click(); await page.getByText("X does not allow the same post").waitFor(); await new Promise((r) => setTimeout(r, 1300)); assert.equal(calls("POST /api.x.com/2/tweets").length, 2); ok("X never gets the same post from two accounts, even later");

  await add("facebook", 1, "Page 1"); for (const p of ["Page 2", "Page 3"]) await page.locator(".accounts").getByText(p, { exact: true }).waitFor(); await add("tiktok", 1, "Tok 1"); await add("tiktok", 2, "Tok 2"); await add("pinterest", 1, "Rooms (adapins)"); ok("one Facebook sign-in brings every Page; TikTok and Pinterest boards connect");
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 300; c.getContext("2d").fillRect(0, 0, 300, 300); return c.toDataURL("image/png").split(",")[1]; }), "base64"), photo = join(DATA_DIR, "a.png"), movie = join(DATA_DIR, "b.mp4"); writeFileSync(photo, png); writeFileSync(movie, Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(300000, 7)]));
  await page.goto(`${BASE}/app`); await pick("Page 2"); await box.fill("Read https://example.com/a now"); await go.click(); await until(() => calls("POST /graph.facebook.com/v27.0/702/feed").length === 1, "page 2"); assert.equal(calls("POST /graph.facebook.com/v27.0/702/feed")[0].body.link, "https://example.com/a");
  await page.reload(); await pick("Page 1", "Rooms (adapins)"); await box.fill("Two photos"); await form.locator('input[type="file"]').setInputFiles([photo, photo]); await until(async () => (await form.locator("img.media").count()) === 2, "photos"); await go.click();
  await until(() => calls("POST /graph.facebook.com/v27.0/701/feed").length && calls("POST /api.pinterest.com/v5/pins").length, "photos out"); assert.equal(calls("POST /graph.facebook.com/v27.0/701/feed")[0].body.attached_media.length, 2); assert.equal(calls("POST /api.pinterest.com/v5/pins")[0].body.media_source.source_type, "multiple_image_base64");
  await page.reload(); await pick("Page 1", "Tok 2"); await box.fill("A short film"); await form.locator('input[type="file"]').setInputFiles(movie); await form.locator(".media").waitFor(); await go.click(); await page.getByText("in your TikTok inbox").waitFor(); assert.equal(ttPart, 300012); assert.equal(calls("PUT /open-upload.tiktokapis.com/video/1")[0].range, "bytes 0-300011/300012"); assert.equal(calls("POST /open.tiktokapis.com/v2/post/publish/inbox/video/init/")[0].auth, "tt-2"); await until(() => calls("POST /graph-video.facebook.com/v27.0/701/videos").length === 1, "page video"); ok("text, links, photos and videos reach Facebook Pages, Pinterest and TikTok drafts");
  await page.goto(`${BASE}/comments`); const talk = page.locator(".talk", { hasText: "Do you open on Sunday?" }); await talk.getByLabel("Your reply").fill("Yes, until four"); await talk.getByRole("button", { name: "Reply" }).click(); await until(() => calls("POST /graph.facebook.com/v27.0/701_1_9/comments").length === 1, "reply"); await talk.getByRole("button", { name: "Hide" }).click(); await until(() => calls("POST /graph.facebook.com/v27.0/701_1_9").length === 1, "hide"); ok("read, answer and hide a comment on a Page");

  await page.goto(`${BASE}/calendar`); await page.getByText("Add many posts at once").click(); const many = page.locator(".many"), put = async (t) => many.getByLabel("Your posts").fill(t); await many.locator("label", { hasText: "Person 1" }).click(); await many.locator("label", { hasText: "Person 2" }).click();
  await put("2020-01-01,09:00,Too late"); await many.getByText("Check the date and text").waitFor(); assert.ok(await many.getByRole("button", { name: /^Schedule/ }).isDisabled());
  const y = new Date(Date.now() + 5 * 86400_000), d = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`; await put(`date,time,text\n${d},09:30,"First, with a comma"\n${d},18:00,Second`); await many.getByRole("button", { name: "Schedule 4 posts" }).click(); await many.getByText("You can see them on the calendar").waitFor();
  await many.locator("label", { hasText: "Person 1" }).click(); await put("Queue one\n\nQueue two\n\nQueue three"); await many.getByRole("button", { name: "Schedule 3 posts" }).click(); await many.getByText("You can see them on the calendar").waitFor(); await page.goto(`${BASE}/app`); await until(async () => (await page.locator(".tag.scheduled").count()) === 7, "seven scheduled"); assert.equal(await page.locator(".posts li", { hasText: "First, with a comma" }).count(), 2); ok("a table and a plain paste fill the calendar for several accounts");

  const csv = await page.evaluate(() => fetch("/insights/file").then(async (r) => [r.status, await r.text()])); assert.equal(csv[0], 200); assert.match(csv[1], /"Date","Platform"/); assert.match(csv[1], /"Facebook","Page 2".*"41","2","3"/); assert.equal((await fetch(`${BASE}/insights/file`)).status, 401);
  await page.goto(`${BASE}/nothing-here`); await page.getByText("There is no page here").waitFor(); for (const p of ["app", "accounts", "calendar"]) { await page.goto(`${BASE}/${p}`); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p); } ok("results download as a table for the person only, and every page fits a phone");
  assert.ok(calls("GET /api/ping").length > 0); ok("the site stays awake while a post is due soon");
  const moved = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3127"], { stdio: "ignore", env: { ...process.env, APP_URL: "https://new.example.com", ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"), DATA_DIR: mkdtempSync(join(tmpdir(), "co-moved-")), DATABASE_URL: "", RENDER_EXTERNAL_HOSTNAME: "old.example.com" } });
  const visit = (path, host) => new Promise((done, no) => request({ host: "localhost", port: 3127, path, headers: { host } }, (r) => { r.resume(); done(r); }).on("error", no).end());
  try { await until(() => visit("/api/ping", "x").then(() => true, () => false), "moved site"); const r = await visit("/install?a=1", "old.example.com"); assert.equal(r.statusCode, 308); assert.equal(r.headers.location, "https://new.example.com/install?a=1"); assert.equal((await visit("/api/ping", "old.example.com")).statusCode, 200); assert.equal((await visit("/install", "new.example.com")).statusCode, 200); } finally { moved.kill(); } ok("after a move, old links lead to the new domain");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await page.goto(`${BASE}/app`); server.kill(); await new Promise((r) => server.once("exit", r)); await page.goto(`${BASE}/calendar`); await page.getByText("Waking up…").waitFor(); ok("if the site cannot be reached, a friendly page keeps trying");
  console.log(`\nAll ${n} checks for many accounts passed`);
} catch (e) { console.error("FAILED:", e); process.exitCode = 1; const p = browser.contexts()[0]?.pages()[0]; if (p) console.error((await p.locator("body").innerText().catch(() => "")).slice(0, 1200)); }
finally { await browser.close(); server.kill(); mock.close(); }
