// Real screens and server code against pretend platforms that enforce the documented request formats.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const PORT = 3121, BASE = `http://localhost:${PORT}`, MOCK = "http://localhost:3123", DATA_DIR = mkdtempSync(join(tmpdir(), "co-plat-"));
const shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true });
const log = [], codes = new Map(); let n = 0, liMode = "ok", ytScope = true, calRefresh = "cal-r1", ytRevoked = false;
const ok = (m) => console.log(`ok ${++n} - ${m}`);
const until = async (fn, label) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 200)); } throw new Error(`timed out: ${label}`); };
const jwt = (s, k) => `${k}.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + s })).toString("base64url")}.x`, BS = jwt(7200, "two"); let tgAdmin = false;
const JPEG = Buffer.from("ffd8ff", "hex");

let refuse = "", badKey = false;
const mock = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks), url = new URL(req.url, MOCK), path = url.pathname, key = `${req.method} ${path}`, auth = req.headers.authorization;
  const type = req.headers["content-type"] ?? "";
  const body = type.includes("json") ? JSON.parse(raw) : type.includes("urlencoded") ? Object.fromEntries(new URLSearchParams(raw.toString())) : raw;
  log.push({ key, body, auth, q: url.searchParams, raw: raw.toString("latin1") });
  const send = (s, o, h = {}) => { res.writeHead(s, { "content-type": "application/json", ...h }); res.end(JSON.stringify(o)); };
  const need = (t) => { if (auth !== `Bearer ${t}`) { send(401, {}); return false; } return true; };
  const isAuth = { "/www.linkedin.com/oauth/v2/authorization": "li", "/www.instagram.com/oauth/authorize": "ig", "/accounts.google.com/o/oauth2/v2/auth": "go", "/auth.calendly.com/oauth/authorize": "cal", "/x.com/i/oauth2/authorize": "x", "/mastodon.social/oauth/authorize": "ma", "/threads.com/oauth/authorize": "th" }[path];
  if (isAuth) {
    const code = `${isAuth}-${codes.size}`; codes.set(code, { challenge: url.searchParams.get("code_challenge"), redirect: url.searchParams.get("redirect_uri"), scope: url.searchParams.get("scope") });
    const to = new URL(url.searchParams.get("redirect_uri")); if (refuse) { to.searchParams.set("error", refuse); to.searchParams.set("error_description", "<b>free text</b>"); } else to.searchParams.set("code", code); to.searchParams.set("state", url.searchParams.get("state"));
    res.writeHead(302, { location: to.href }); return res.end();
  }
  const grant = (pkce) => { const c = codes.get(body.code); codes.delete(body.code); return c && c.redirect === body.redirect_uri && (!pkce || c.challenge === createHash("sha256").update(body.code_verifier ?? "").digest("base64url")) ? c : null; };
  switch (key) {
    case "POST /www.linkedin.com/oauth/v2/accessToken": if (badKey) return send(401, { error: "invalid_client", error_description: "private words" }); return grant() && body.client_secret === "li-s" ? send(200, { access_token: "li-t", expires_in: 5184000 }) : send(400, {});
    case "GET /api.linkedin.com/v2/userinfo": return need("li-t") && send(200, { sub: "abc", name: "Ada Test" });
    case "POST /api.linkedin.com/v2/assets": return need("li-t") && send(200, { value: { asset: "urn:li:digitalmediaAsset:1", uploadMechanism: { "com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest": { uploadUrl: "https://api.linkedin.com/mediaUpload/1" } } } });
    case "PUT /api.linkedin.com/mediaUpload/1": return raw.subarray(0, 3).equals(JPEG) ? send(201, {}) : send(400, {});
    case "POST /api.linkedin.com/v2/ugcPosts": if (!need("li-t")) return;
      if (liMode === "reject") return send(422, {}); if (liMode === "drop") return req.socket.destroy(); if (liMode === "gone") return send(401, {});
      return req.headers["x-restli-protocol-version"] === "2.0.0" && body.author === "urn:li:person:abc" ? send(201, {}, { "x-restli-id": "urn:li:share:7" }) : send(400, {});
    case "POST /api.linkedin.com/rest/reactions": return need("li-t") && send(url.searchParams.get("actor") === "urn:li:person:abc" && /^\d{6}$/.test(req.headers["linkedin-version"]) && body.reactionType === "LIKE" && body.root === "urn:li:activity:7123456789012345678" ? 201 : 400, {});
    case "POST /api.linkedin.com/rest/socialActions/urn%3Ali%3Aactivity%3A7123456789012345678/comments": return need("li-t") && send(body.actor === "urn:li:person:abc" && body.object === "urn:li:activity:7123456789012345678" && body.message.text ? 201 : 400, {});
    case "GET /www.googleapis.com/youtube/v3/videos": return need("go-t2") && send(200, { items: url.searchParams.get("part") === "statistics" ? url.searchParams.get("id").split(",").map((id) => ({ id, statistics: { viewCount: "900", likeCount: "7" } })) : url.searchParams.get("id") === "dQw4w9WgXcQ" ? [{ snippet: { title: "Garden tour", channelTitle: "Bo" } }] : [] });
    case "POST /www.googleapis.com/youtube/v3/videos/rate": if (!need("go-t2")) return; res.writeHead(url.searchParams.get("rating") === "like" && !raw.length ? 204 : 400); return res.end();
    case "POST /www.googleapis.com/youtube/v3/commentThreads": return need("go-t2") && send(body.snippet.videoId === "dQw4w9WgXcQ" && body.snippet.topLevelComment.snippet.textOriginal ? 200 : 400, {});
    case "POST /graph.instagram.com/v27.0/k1": return need("ig-t") && send(url.searchParams.get("hide") === "true" ? 200 : 400, { success: true });
    case "POST /api.x.com/2/users/5/retweets": return need("x-t2") && send(200, { data: { retweeted: true } });
    case "POST /api.instagram.com/oauth/access_token": return grant() ? send(200, { data: [{ access_token: "ig-short", user_id: "9" }] }) : send(400, {});
    case "GET /graph.instagram.com/access_token": return url.searchParams.get("access_token") === "ig-short" ? send(200, { access_token: "ig-t", expires_in: 5183944 }) : send(400, {});
    case "GET /graph.instagram.com/v27.0/me": return need("ig-t") && send(200, { user_id: "99", username: "ada.shop", followers_count: 640 });
    case "GET /graph.instagram.com/v27.0/99/content_publishing_limit": return send(200, { data: [{ quota_usage: 1, config: { quota_total: 100 } }] });
    case "POST /graph.instagram.com/v27.0/99/media": if (body.media_type === "CAROUSEL") return need("ig-t") && send(200, { id: "c1" }); { if (!need("ig-t")) return; const f = await fetch(body.image_url ?? body.video_url); const b = Buffer.from(await f.arrayBuffer());
      log.push({ key: "ig-file", ok: f.ok && b.subarray(0, 3).equals(JPEG), type: f.headers.get("content-type"), url: body.image_url }); return send(200, { id: "c1" }); }
    case "GET /graph.instagram.com/v27.0/c1": return send(200, { status_code: log.filter((l) => l.key === key).length < 3 ? "IN_PROGRESS" : "FINISHED" });
    case "POST /graph.instagram.com/v27.0/99/media_publish": return body.creation_id === "c1" ? send(200, { id: "m1" }) : send(400, {});
    case "GET /graph.instagram.com/v27.0/m1": return send(200, { permalink: "https://www.instagram.com/p/x/", like_count: 1200, comments_count: 34 });
    case "POST /graph.instagram.com/v27.0/m1/comments": return need("ig-t") && send(body.message ? 200 : 400, { id: "fc" });
    case "GET /graph.instagram.com/v27.0/me/media": return send(200, { data: [{ permalink: "https://www.instagram.com/p/x/", comments: { data: [{ id: "k1", text: "Do you ship abroad?", username: "sam", timestamp: "2026-12-01T10:00:00+0000" }] } }] });
    case "POST /graph.instagram.com/v27.0/k1/replies": return need("ig-t") && send(200, { id: "r1" });
    case "POST /oauth2.googleapis.com/token": if (body.grant_type === "refresh_token") return ytRevoked ? send(400, { error: "invalid_grant" }) : send(200, { access_token: "go-t2", expires_in: 3600 });
      { const c = grant(true); return c ? send(200, { access_token: "go-t", refresh_token: "go-r", expires_in: 60, scope: ytScope ? c.scope : "openid" }) : send(400, {}); }
    case "GET /openidconnect.googleapis.com/v1/userinfo": return send(200, { email: "Ada@Example.com", email_verified: true });
    case "GET /www.googleapis.com/youtube/v3/channels": return send(200, { items: [{ id: "UC1", snippet: { title: "Ada Films" } }] });
    case "POST /www.googleapis.com/upload/youtube/v3/videos": return need("go-t2") && send(200, {}, { location: "https://www.googleapis.com/upload/youtube/v3/session1" });
    case "PUT /www.googleapis.com/upload/youtube/v3/session1": return Number(req.headers["content-length"]) === raw.length && raw.length > 1000 ? send(201, { id: "vid1" }) : send(400, {});
    case "GET /www.googleapis.com/youtube/v3/commentThreads": return send(200, { items: [] });
    case "POST /oauth2.googleapis.com/revoke": return send(200, {});
    case "POST /auth.calendly.com/oauth/token": if (auth !== `Basic ${Buffer.from("cal-i:cal-s").toString("base64")}`) return send(401, {});
      if (body.grant_type === "refresh_token") { if (body.refresh_token !== calRefresh) return send(400, {}); calRefresh = `cal-r${log.length}`; return send(200, { access_token: "cal-t2", refresh_token: calRefresh, expires_in: 7200 }); }
      return grant(true) ? send(200, { access_token: "cal-t", refresh_token: calRefresh, expires_in: 60 }) : send(400, {});
    case "GET /api.calendly.com/users/me": return send(200, { resource: { uri: "https://api.calendly.com/users/U", name: "Ada" } });
    case "GET /api.calendly.com/event_types": return need("cal-t2") && send(200, { collection: [{ uri: "https://api.calendly.com/event_types/E", name: "Intro call", duration: 30, scheduling_url: "https://calendly.com/ada/intro" }] });
    case "GET /api.calendly.com/scheduled_events": return need("cal-t2") && send(200, { collection: [{ name: "Intro call", start_time: "2027-01-02T10:00:00Z", end_time: "2027-01-02T10:30:00Z" }] });
    case "POST /api.calendly.com/scheduling_links": return body.max_event_count === 1 && body.owner_type === "EventType" ? send(201, { resource: { booking_url: "https://calendly.com/d/one" } }) : send(400, {});
    case "POST /api.x.com/2/oauth2/token": if (auth !== `Basic ${Buffer.from("x-i:x-s").toString("base64")}`) return send(401, {});
      if (body.grant_type === "refresh_token") return body.refresh_token === "x-r" ? send(200, { access_token: "x-t2", refresh_token: "x-r2", expires_in: 7200 }) : send(400, {});
      return grant(true) ? send(200, { access_token: "x-t", refresh_token: "x-r", expires_in: 60 }) : send(400, {});
    case "GET /api.x.com/2/users/me": return need("x-t") && send(200, { data: { id: "5", username: "adatest" } });
    case "POST /api.x.com/2/media/upload": return need("x-t2") && (Buffer.from(body.media, "base64").subarray(0, 3).equals(JPEG) && body.media_category === "tweet_image" ? send(200, { data: { id: "xm" } }) : send(400, {}));
    case "POST /api.x.com/2/tweets": return need("x-t2") && send(201, { data: { id: "77", text: body.text } });
    case "POST /api.x.com/2/oauth2/revoke": return send(200, {});
    // Bluesky, Mastodon, Telegram, Discord and Threads
    case "POST /bsky.social/xrpc/com.atproto.server.createSession": return body.password === "abcd-efgh-ijkl-mnop" && body.identifier === "ada.bsky.social" ? send(200, { accessJwt: jwt(60, "one"), refreshJwt: "bs-r", handle: "ada.bsky.social", did: "did:plc:ada" }) : send(401, {});
    case "POST /bsky.social/xrpc/com.atproto.server.refreshSession": return need("bs-r") && send(raw.length ? 400 : 200, { accessJwt: BS, refreshJwt: "bs-r2", handle: "ada.bsky.social", did: "did:plc:ada" });
    case "POST /bsky.social/xrpc/com.atproto.repo.uploadBlob": return need(BS) && send(type === "image/jpeg" && raw.subarray(0, 3).equals(JPEG) ? 200 : 400, { blob: { $type: "blob", ref: { $link: "b" }, mimeType: "image/jpeg", size: raw.length } });
    case "POST /bsky.social/xrpc/com.atproto.repo.createRecord": return need(BS) && send(body.repo === "did:plc:ada" && body.record.$type === body.collection && body.record.createdAt ? 200 : 400, { uri: `at://did:plc:ada/${body.collection}/3k${log.length}`, cid: "cid1" });
    case "GET /bsky.social/xrpc/com.atproto.identity.resolveHandle": return url.searchParams.get("handle") === "bo.example.com" ? send(200, { did: "did:plc:bo" }) : send(400, {});
    case "GET /bsky.social/xrpc/app.bsky.feed.getPosts": return need(BS) && send(200, { posts: url.searchParams.getAll("uris").map((uri) => ({ uri, cid: "c9", author: { handle: "bo.example.com" }, record: { text: "Look at this", reply: uri.includes("deep") ? { root: { uri: "at://root", cid: "c0" } } : undefined }, likeCount: 10, replyCount: 2, repostCount: 1, quoteCount: 1 })) });
    case "GET /bsky.social/xrpc/app.bsky.notification.listNotifications": return need(BS) && send(200, { notifications: [{ uri: "at://did:plc:bo/app.bsky.feed.post/3kdeep", cid: "c5", author: { handle: "bo.example.com" }, reason: "reply", record: { text: "Is it open today?" }, indexedAt: "2026-12-20T10:00:00Z" }] });
    case "POST /mastodon.social/api/v1/apps": return send(body.redirect_uris === `${BASE}/connect/mastodon/callback` && body.client_name ? 200 : 422, { client_id: "ma-i", client_secret: "ma-s" });
    case "POST /mastodon.social/oauth/token": return grant(true) && body.client_secret === "ma-s" ? send(200, { access_token: "ma-t" }) : send(400, {});
    case "GET /bsky.social/xrpc/app.bsky.actor.getProfile": return need(BS) && send(200, { followersCount: 77 });
    case "GET /mastodon.social/api/v1/accounts/verify_credentials": return need("ma-t") && send(200, { id: "3", username: "ada" });
    case "POST /mastodon.social/api/v2/media": return need("ma-t") && send(raw.includes(JPEG) ? 202 : 422, { id: `mm${log.length}` });
    case "POST /mastodon.social/api/v1/statuses": return need("ma-t") && send(200, { id: "s1", url: "https://mastodon.social/@ada/1100000000" });
    case "GET /mastodon.social/api/v1/statuses/s1": return need("ma-t") && send(200, { id: "s1", favourites_count: 3, replies_count: 1, reblogs_count: 0, account: { acct: "bo@mas.to" }, visibility: "public" });
    case "GET /mastodon.social/api/v2/search": return need("ma-t") && send(200, { statuses: [{ id: "s9", url: url.searchParams.get("q"), content: "<p>Hi &amp; hello</p>", account: { acct: "bo@mas.to" } }] });
    case "POST /mastodon.social/api/v1/statuses/s9/favourite": case "POST /mastodon.social/api/v1/statuses/s9/reblog": return need("ma-t") && send(200, {});
    case "GET /mastodon.social/api/v1/notifications": return send(200, []);
    case "POST /mastodon.social/oauth/revoke": return send(200, {});
    case "POST /api.telegram.org/bot12345678:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/getMe": return send(200, { ok: true, result: { id: 7 } });
    case "POST /api.telegram.org/bot12345678:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/getChat": return body.chat_id === "@adanews" ? send(200, { ok: true, result: { id: -100, username: "adanews", title: "News" } }) : send(400, { ok: false });
    case "POST /api.telegram.org/bot12345678:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/getChatMember": return send(200, { ok: true, result: { status: tgAdmin ? "administrator" : "member" } });
    case "POST /api.telegram.org/bot12345678:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/sendMediaGroup": return send(/name="f0"/.test(raw) && /name="f1"/.test(raw) && raw.includes("attach://f1") ? 200 : 400, { ok: true, result: [{ message_id: 41 }, { message_id: 42 }] });
    case `GET /discord.com/api/webhooks/123456789012345678/${"d".repeat(68)}`: return send(200, { id: "123456789012345678", name: "News bot", guild_id: "11", channel_id: "22" });
    case `POST /discord.com/api/webhooks/123456789012345678/${"d".repeat(68)}`: return send(url.searchParams.get("wait") === "true" && raw.includes('"allowed_mentions":{"parse":[]}') && raw.includes("files[1]") ? 200 : 400, { id: "33" });
    case "POST /graph.threads.com/oauth/access_token": return grant() ? send(200, { access_token: "th-short", user_id: 1 }) : send(400, {});
    case "GET /graph.threads.com/access_token": return send(url.searchParams.get("grant_type") === "th_exchange_token" ? 200 : 400, { access_token: "th-t", expires_in: 5183944 });
    case "GET /graph.threads.com/v1.0/me": return need("th-t") && send(200, { id: "77", username: "ada" });
    case "POST /graph.threads.com/v1.0/77/threads": return need("th-t") && send(200, { id: "tc" });
    case "GET /graph.threads.com/v1.0/tc": return send(200, { status: "FINISHED" });
    case "POST /graph.threads.com/v1.0/77/threads_publish": return send(200, { id: "tm" });
    case "GET /graph.threads.com/v1.0/tm": return send(200, { permalink: "https://www.threads.com/@ada/post/tm" });
    case "GET /graph.threads.com/v1.0/me/threads": return need("th-t") && send(200, { data: [{ id: "tm", permalink: "https://www.threads.com/@ada/post/tm" }] });
    case "GET /graph.threads.com/v1.0/tm/replies": return need("th-t") && send(200, { data: [{ id: "tr", username: "kim", text: "Which colour is new?", timestamp: "2026-12-20T09:00:00+0000" }] });
    case "POST /graph.threads.com/v1.0/tr/manage_reply": return need("th-t") && send(body.hide === true ? 200 : 400, { success: true });
    case "GET /graph.threads.com/v1.0/tm/insights": return send(200, { data: [["views", 50], ["likes", 5], ["replies", 1], ["reposts", 0], ["quotes", 0]].map(([name, value]) => ({ name, values: [{ value }] })) });
    case "POST /api.resend.com/emails": return send(200, {});
  }
  if (/^GET \/mastodon\.social\/api\/v1\/media\/mm\d+$/.test(key)) return send(200, { id: path.split("/").pop() });
  console.error("UNEXPECTED", key); send(404, {});
}).listen(3123);
const cbServer = createServer((_, r) => r.end("ok")).listen(3124);
const calls = (k) => log.filter((l) => l.key === k);

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { stdio: ["ignore", "ignore", process.env.DEBUG ? "inherit" : "ignore"], env: { ...process.env,
  APP_URL: BASE, DATA_DIR, DATABASE_URL: "", MOCK_API: MOCK, WORKER_MS: "1000", RESEND_API_KEY: "re", EMAIL_FROM: "x@example.com", LINKEDIN_CLIENT_ID: "li-i", LINKEDIN_CLIENT_SECRET: "li-s", GOOGLE_CLIENT_ID: "go-i", GOOGLE_CLIENT_SECRET: "go-s", YOUTUBE_ENABLED: "true",
  INSTAGRAM_CLIENT_ID: "ig-i", INSTAGRAM_CLIENT_SECRET: "ig-s", CALENDLY_CLIENT_ID: "cal-i", CALENDLY_CLIENT_SECRET: "cal-s", X_CLIENT_ID: "x-i", X_CLIENT_SECRET: "x-s", X_MONTHLY_POSTS: "2", THREADS_CLIENT_ID: "th-i", THREADS_CLIENT_SECRET: "th-s" } });
const browser = await chromium.launch();
try {
  await until(async () => { try { return (await fetch(BASE)).ok; } catch { return false; } }, "server");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1 }), page = await ctx.newPage(); page.setDefaultTimeout(10000);
  const snap = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
  await page.goto(BASE); await snap("1-home");
  assert.equal(await page.getByLabel("Your email").isVisible(), false); await page.getByText("Use email instead").click(); await page.getByLabel("Your email").fill("e@example.com"); await page.getByRole("button", { name: "Continue with email" }).click(); await page.getByText("Enter the 6-digit code we sent to e@example.com.").waitFor();
  const mail = calls("POST /api.resend.com/emails")[0].body; const sent = /^\d{6}/.exec(mail.subject)[0]; assert.ok(mail.text.includes(sent)); assert.ok(!(await page.content()).includes(sent)); ok("the sign-in code is emailed, and never shown on screen");
  await page.goto(BASE); await page.getByRole("button", { name: "Continue with Google" }).click(); await page.waitForURL("**/app"); ok("sign in with Google");

  for (const [id, name] of [["linkedin", "Ada Test"], ["instagram", "@ada.shop"], ["calendly", "Ada"]]) { await page.getByRole("button", { name: `Connect ${id}` }).click(); await page.locator(".accounts").getByText(name, { exact: true }).waitFor(); }
  ytScope = false; await page.getByRole("button", { name: "Connect youtube" }).click(); await page.getByText("tick the YouTube box").waitFor();
  ytScope = true; await page.getByRole("button", { name: "Connect youtube" }).click(); await page.locator(".accounts").getByText("Ada Films").waitFor(); ok("one click connects LinkedIn, Instagram, Calendly and YouTube");
  const files = []; (function walk(d) { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : files.push(join(d, f.name)); })(DATA_DIR);
  assert.ok(files.length > 10); for (const f of files) { const b = readFileSync(f); for (const t of ["ig-short", "cal-r1", "go-t\0"]) assert.ok(!b.includes(t), `${t} in ${f}`); } ok("account keys are not readable in the database files");

  // a stranger's callback must not attach their account to this person
  const evil = await browser.newContext(), ep = await evil.newPage(); await ep.goto(BASE); await ep.getByRole("button", { name: "Continue with Google" }).click(); await ep.waitForURL("**/app");
  await page.goto(`${BASE}/connect/linkedin/callback?code=li-x&state=made-up`); await page.getByText("took too long").waitFor(); ok("a forged connection link is refused");
  for (const [why, says] of [["unauthorized_scope_error", "Reason: unauthorized_scope_error"], ["user_cancelled_login", "Nothing was connected."]]) { refuse = why; await page.goto(`${BASE}/accounts`); await page.getByRole("button", { name: "Connect linkedin" }).or(page.getByRole("button", { name: "Add another linkedin" })).first().click(); { const on = page.locator("dialog[open]").getByRole("button", { name: /^Continue to / }); if (await on.count()) await on.click(); } await page.getByText(says).waitFor(); }
  refuse = ""; badKey = true; await page.goto(`${BASE}/accounts`); await page.getByRole("button", { name: "Connect linkedin" }).or(page.getByRole("button", { name: "Add another linkedin" })).first().click(); { const on = page.locator("dialog[open]").getByRole("button", { name: /^Continue to / }); if (await on.count()) await on.click(); } await page.getByText("Reason: invalid_client").waitFor(); assert.equal(await page.getByText("private words").count(), 0); badKey = false;
  ok("when a platform refuses, the page says why");

  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 300; c.height = 900; c.getContext("2d").fillRect(0, 0, 300, 900); return c.toDataURL("image/png").split(",")[1]; }), "base64");
  const photo = join(DATA_DIR, "tall.png"), movie = join(DATA_DIR, "clip.mp4"), fake = join(DATA_DIR, "fake.mp4");
  writeFileSync(photo, png); writeFileSync(movie, Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(300000, 7)])); writeFileSync(fake, "<html><script>alert(1)</script>");
  const composer = page.locator("form", { has: page.getByLabel("What do you want to say?") });
  const only = async (...names) => { for (const c of await composer.locator("fieldset").first().locator("label").all()) if ((await c.locator("input").isChecked()) !== names.includes((await c.locator("strong").innerText()).trim())) await c.click(); };
  const upload = async (f, scope = composer) => { await scope.locator('input[type="file"]').setInputFiles(f); };
  const row = (t) => page.locator(".posts li").filter({ hasText: t }).first();

  await page.goto(`${BASE}/app`); await only("LinkedIn", "Instagram"); await page.getByLabel("What do you want to say?").fill("New colours are here");
  await composer.getByRole("button", { name: "Post now" }).click(); await page.getByText("Instagram needs a photo or video").waitFor(); assert.equal(calls("POST /api.linkedin.com/v2/ugcPosts").length, 0); assert.equal(await page.locator(".posts li").count(), 0); ok("if one account is not ready, nothing goes out anywhere");
  await upload(photo); await composer.locator("img.media").waitFor(); assert.equal(await page.getByText("Instagram needs a photo or video").count(), 0); await composer.getByLabel(/made or changed with AI/).check(); await snap("2-compose");
  await composer.getByRole("button", { name: "Post now" }).click(); await until(async () => (await page.locator(".posts .published").count()) === 2, "both posted");
  const li = calls("POST /api.linkedin.com/v2/ugcPosts")[0].body.specificContent["com.linkedin.ugc.ShareContent"]; assert.equal(li.shareCommentary.text, "New colours are here"); assert.equal(li.shareMediaCategory, "IMAGE");
  assert.ok(calls("ig-file")[0].ok); assert.equal(calls("POST /graph.instagram.com/v27.0/99/media")[0].body.is_ai_generated, true); assert.equal(calls("POST /graph.instagram.com/v27.0/99/media_publish").length, 1);
  assert.equal(await page.getByRole("link", { name: "View" }).count(), 2); ok("one post with a photo goes to LinkedIn and Instagram, with links back"); await snap("3-posted");
  const fileUrl = calls("ig-file")[0].url; assert.equal((await fetch(fileUrl.slice(0, -4) + "AAAA")).status, 404);
  const mine = await page.evaluate(() => fetch("/api/media", { method: "POST", body: new Blob([new Uint8Array([255, 216, 255, 224, 0, 0, 0, 0, 0, 0, 0, 0, 0])]) }).then((r) => r.json()));
  assert.equal((await fetch(`${BASE}/api/media/${mine.id}`)).status, 404); assert.equal((await fetch(`${BASE}/api/media`, { method: "POST", body: "x" })).status, 403); ok("uploads are private, and file links cannot be guessed");

  await only("YouTube"); await upload(fake); await page.getByText("Please choose a photo, or an MP4").waitFor(); await upload(movie); await composer.locator(".media").waitFor();
  await page.getByLabel("What do you want to say?").fill("Behind the scenes"); await page.getByLabel("Video title").fill("Studio tour"); await composer.getByRole("button", { name: "Post now" }).click();
  await row("Studio tour").locator(".published").waitFor(); const yt = calls("POST /www.googleapis.com/upload/youtube/v3/videos")[0].body;
  assert.equal(yt.snippet.title, "Studio tour"); assert.equal(yt.status.privacyStatus, "private"); assert.equal(yt.status.selfDeclaredMadeForKids, false);
  assert.equal(calls("PUT /www.googleapis.com/upload/youtube/v3/session1")[0].body.length, 300012); ok("video reaches YouTube complete, private by default, with a renewed key; fake files are refused");

  // like, comment and share on other people's posts
  const act = async (link, button, words) => { await page.goto(`${BASE}/app`); await page.getByRole("button", { name: "Like, comment, share" }).click(); await page.getByLabel("Link to the post or video").fill(link); if (words) await page.getByLabel("Your words").fill(words); await page.getByRole("button", { name: button, exact: true }).click(); await page.getByText("Sent. You can see it").waitFor(); };
  const IN = "https://www.linkedin.com/posts/bo_news-activity-7123456789012345678-abCD?utm_source=share", YT = "https://youtu.be/dQw4w9WgXcQ?si=x";
  await act(IN, "Like"); await act(IN, "Comment", "Lovely work"); await act(YT, "Like"); await act(YT, "Comment", "Great garden"); await act("https://example.com/story", "Share", "Worth reading");
  await until(() => calls("POST /www.googleapis.com/youtube/v3/commentThreads").length && calls("POST /www.googleapis.com/youtube/v3/videos/rate").length && calls("POST /api.linkedin.com/rest/reactions").length && calls("POST /api.linkedin.com/rest/socialActions/urn%3Ali%3Aactivity%3A7123456789012345678/comments").length && calls("POST /api.linkedin.com/v2/ugcPosts").length === 2, "actions");
  assert.equal(calls("POST /api.linkedin.com/v2/ugcPosts")[1].body.specificContent["com.linkedin.ugc.ShareContent"].media[0].originalUrl, "https://example.com/story");
  await page.goto(`${BASE}/app`); await row("Great garden").getByText("Garden tour (Bo)").waitFor(); await until(async () => { await page.reload(); return (await page.locator(".posts .published").count()) === 8; }, "all done"); await snap("3b-actions");
  await page.getByRole("button", { name: "Like, comment, share" }).click(); await page.getByLabel("Link to the post or video").fill("https://www.instagram.com/p/abc/"); assert.equal(await page.getByRole("button", { name: "Like", exact: true }).count(), 0); await snap("3c-engage"); ok("like, comment and share work on LinkedIn and YouTube, and are not offered where a platform forbids them"); await page.goto(`${BASE}/app`);

  await page.goto(`${BASE}/accounts`); await page.getByRole("button", { name: "Connect x" }).click(); await page.locator(".accounts").getByText("@adatest").waitFor(); await page.goto(`${BASE}/app`);
  const tweet = async (t) => { await only("X"); await page.getByLabel("What do you want to say?").fill(t); await composer.getByRole("button", { name: "Post now" }).click(); };
  const tweets = () => calls("POST /api.x.com/2/tweets");
  for (const t of ["Read example.com today", "See https://a.co/x"]) { await tweet(t); await page.getByText("cannot include links").waitFor(); await page.reload(); }
  await tweet("😀".repeat(141)); await page.getByText("too long for X").waitFor(); assert.equal(tweets().length, 0); await page.reload();
  await only("X"); await upload(photo); await composer.locator("img.media").waitFor(); await tweet("Hello X. Version 2.0 is here, e.g. now"); await row("Hello X").locator(".published").waitFor(); assert.deepEqual(tweets()[0].body.media, { media_ids: ["xm"] });
  await act("https://x.com/bo/status/1234567890123", "Share"); await until(() => calls("POST /api.x.com/2/users/5/retweets").length === 1, "repost"); assert.equal(calls("POST /api.x.com/2/users/5/retweets")[0].body.tweet_id, "1234567890123"); await page.goto(`${BASE}/app`); await tweet("Over budget"); await row("Over budget").locator(".failed").waitFor(); await page.getByText("free posts to X are used up").waitFor(); assert.equal(tweets().length, 1);
  await page.goto(`${BASE}/accounts`); await page.locator(".accounts li").filter({ has: page.getByText("X", { exact: true }) }).getByRole("button", { name: "Disconnect" }).click(); await page.getByRole("button", { name: "Connect x" }).waitFor(); assert.equal(calls("POST /api.x.com/2/oauth2/revoke")[0].body.token, "x-r2"); ok("X posts with a photo, reposts, refuses links, and stops at the monthly spending cap"); await page.goto(`${BASE}/app`);

  const text = async (t) => { await only("LinkedIn"); await page.getByLabel("What do you want to say?").fill(t); await composer.getByRole("button", { name: "Post now" }).click(); };
  liMode = "reject"; await text("Rejected one"); await row("Rejected one").locator(".failed").waitFor(); liMode = "ok";
  await row("Rejected one").getByRole("button", { name: "Fix and try again" }).click(); await page.getByRole("button", { name: "Approve and post" }).click(); await row("Rejected one").locator(".published").waitFor(); ok("a refused post says so and can be tried again");
  liMode = "drop"; const before = calls("POST /api.linkedin.com/v2/ugcPosts").length; await text("Lost contact"); await row("Lost contact").locator(".check").waitFor(); await new Promise((r) => setTimeout(r, 2500));
  assert.equal(calls("POST /api.linkedin.com/v2/ugcPosts").length, before + 1); assert.equal(await row("Lost contact").getByRole("button").count(), 0); ok("if contact is lost, it never posts twice");

  await page.goto(`${BASE}/comments`); await page.getByText("Do you ship abroad?").waitFor(); await snap("4-comments"); await page.getByLabel("Your reply").fill("Yes, we do!"); await page.getByRole("button", { name: "Reply" }).click();
  await until(() => calls("POST /graph.instagram.com/v27.0/k1/replies").length === 1, "reply"); assert.equal(calls("POST /graph.instagram.com/v27.0/k1/replies")[0].body.message, "Yes, we do!"); await page.getByRole("button", { name: "Hide" }).click(); await page.getByText("Hidden from everyone else.").waitFor(); ok("read, answer and hide an Instagram comment");

  // AI app
  const cb = "http://localhost:3124/cb", { client_id } = await (await fetch(`${BASE}/oauth/register`, { method: "POST", body: JSON.stringify({ client_name: "Test AI", redirect_uris: [cb] }) })).json(), v = "v".repeat(50);
  await page.goto(`${BASE}/oauth/authorize?${new URLSearchParams({ response_type: "code", client_id, redirect_uri: cb, code_challenge_method: "S256", code_challenge: createHash("sha256").update(v).digest("base64url") })}`);
  const back = page.waitForRequest((r) => r.url().startsWith(cb)); await page.getByRole("button", { name: "Allow" }).click(); const code = new URL((await back).url()).searchParams.get("code"); await page.waitForURL(`${cb}**`);
  const t = await (await fetch(`${BASE}/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", client_id, redirect_uri: cb, code_verifier: v, code }) })).json();
  const tool = async (name, args = {}) => { const r = await (await fetch(`${BASE}/mcp`, { method: "POST", headers: { authorization: `Bearer ${t.access_token}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) })).json(); const x = r.result.content[0].text; return r.result.isError ? { error: x } : JSON.parse(x); };
  const acc = Object.fromEntries((await tool("list_accounts")).accounts.map((a) => [a.platform, a.account_id]));
  const [type] = await tool("list_meeting_types", { account_id: acc.calendly }); assert.equal((await tool("list_bookings", { account_id: acc.calendly })).length, 1);
  assert.equal((await tool("create_booking_link", { account_id: acc.calendly, meeting_type_id: type.id })).link, "https://calendly.com/d/one"); assert.ok((await tool("create_booking_link", { account_id: acc.calendly, meeting_type_id: "https://api.calendly.com/event_types/OTHER" })).error);
  assert.equal(calls("POST /auth.calendly.com/oauth/token").filter((c) => c.body.grant_type === "refresh_token").length, 1); ok("AI reads Calendly and makes a booking link");
  const [c] = await tool("list_comments", { account_id: acc.instagram }), rep = await tool("draft_reply", { account_id: acc.instagram, comment_id: c.id, text: "Thanks!" }); assert.match(rep.status, /waiting/);
  assert.ok((await tool("draft_reply", { account_id: acc.instagram, comment_id: "someone-else", text: "x" })).error); assert.ok((await tool("list_comments", { account_id: acc.linkedin })).error);
  assert.ok((await tool("draft_action", { account_id: acc.instagram, action: "like", link: "https://www.instagram.com/p/abc/" })).error); assert.ok((await tool("draft_action", { account_id: acc.linkedin, action: "like", link: "https://evil.example/urn:li:activity:7123456789012345678" })).error);
  const la = await tool("draft_action", { account_id: acc.youtube, action: "like", link: YT }); assert.match(la.status, /waiting/); await new Promise((r) => setTimeout(r, 1300)); assert.equal(calls("POST /www.googleapis.com/youtube/v3/videos/rate").length, 1);
  await page.goto(`${BASE}/app`); await page.locator(`#${la.post_id}`).getByRole("button", { name: "Approve and like" }).click(); await until(() => calls("POST /www.googleapis.com/youtube/v3/videos/rate").length === 2, "approved like"); ok("an AI app can only suggest a like; it happens after a yes");
  const d = await tool("create_draft", { account_id: acc.instagram, text: "Winter sale" }); assert.match(d.still_needed, /photo or video/); await new Promise((r) => setTimeout(r, 1300)); assert.equal(calls("POST /graph.instagram.com/v27.0/k1/replies").length, 1); ok("AI replies and drafts wait for approval");
  await page.goto(`${BASE}/app`); const card = page.locator(`#${d.post_id}`); await snap("5-finish"); await card.getByRole("button", { name: "Finish this post" }).click(); await upload(photo, card); await card.locator("img.media").waitFor(); await card.getByRole("button", { name: "Save changes" }).click();
  await card.getByRole("button", { name: "Approve and post" }).click(); await row("Winter sale").locator(".published").waitFor(); ok("add a photo to an AI draft, then approve it");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); ok("the full page fits a phone");

  // Platforms that need nothing from the owner of the site
  await page.goto(`${BASE}/accounts`); const sheet = page.locator("dialog[open]"), joinUp = async (id, fields) => { if (!(await sheet.count())) await page.getByRole("button", { name: `Connect ${id}` }).click(); for (const [l, v] of Object.entries(fields)) await sheet.getByLabel(l).fill(v); await sheet.getByRole("button", { name: "Connect" }).click(); };
  await joinUp("bluesky", { "Your Bluesky name": "@Ada.bsky.social", "App password": "my real password" }); await sheet.getByText("not your main one").waitFor(); assert.equal(calls("POST /bsky.social/xrpc/com.atproto.server.createSession").length, 0);
  await joinUp("bluesky", { "Your Bluesky name": "@Ada.bsky.social", "App password": "zzzz-zzzz-zzzz-zzzz" }); await sheet.getByText("is not right").waitFor(); await snap("7-sheet"); await joinUp("bluesky", { "Your Bluesky name": "@Ada.bsky.social", "App password": "abcd-efgh-ijkl-mnop" }); await page.locator(".accounts").getByText("@ada.bsky.social").waitFor();
  const TG = `12345678:${"A".repeat(35)}`; await joinUp("telegram", { "Bot token": TG, "Channel name": "https://t.me/adanews" }); await sheet.getByText("to the channel as an admin").waitFor(); tgAdmin = true; await joinUp("telegram", { "Bot token": TG, "Channel name": "https://t.me/adanews" }); await page.locator(".accounts").getByText("@adanews").waitFor();
  await joinUp("discord", { "Webhook link": `https://discord.com.evil.example/api/webhooks/123456789012345678/${"d".repeat(68)}` }); await sheet.getByText("not a Discord webhook").waitFor(); await joinUp("discord", { "Webhook link": `https://discord.com/api/webhooks/123456789012345678/${"d".repeat(68)}` }); await page.locator(".accounts").getByText("News bot").waitFor();
  await page.getByRole("button", { name: "Connect mastodon" }).click(); await sheet.getByLabel("Your server").evaluate((e) => { e.add(new Option("169.254.169.254")); e.value = "169.254.169.254"; }); await sheet.getByRole("button", { name: "Connect" }).click(); await sheet.getByText("Choose your server").waitFor(); await sheet.getByLabel("Your server").selectOption("mastodon.social"); await sheet.getByRole("button", { name: "Connect" }).click(); await page.locator(".accounts").getByText("@ada@mastodon.social").waitFor();
  await page.getByRole("button", { name: "Connect threads" }).click(); await page.locator(".accounts").getByText("@ada", { exact: true }).waitFor(); ok("Bluesky, Mastodon, Telegram, Discord and Threads connect; main passwords, fake links and private servers are refused");

  const NEW = ["Bluesky", "Mastodon", "Telegram", "Discord", "Threads", "Instagram"]; await page.goto(`${BASE}/app`); await only(...NEW); await page.getByLabel("What do you want to say?").fill("Big news 🎉 at https://example.com/a. #launch with @bo.example.com");
  await upload([photo, photo]); await until(async () => (await composer.locator("img.media").count()) === 2, "two photos"); await composer.getByLabel("Different text for each account").check(); await composer.getByLabel("Threads", { exact: true }).fill("A shorter one for Threads"); await composer.getByLabel("First comment").fill("Details in the link"); await snap("8-everywhere");
  const posted = await page.locator(".posts .published").count(); await composer.getByRole("button", { name: "Post now" }).click(); await until(async () => (await page.locator(".posts .published").count()) === posted + 6, "all six"); 
  const recs = calls("POST /bsky.social/xrpc/com.atproto.repo.createRecord").map((c) => c.body.record), [bp, bf] = recs, cut = (f) => Buffer.from(bp.text).subarray(f.index.byteStart, f.index.byteEnd).toString();
  assert.equal(bp.embed.images.length, 2); assert.deepEqual(bp.facets.map(cut).sort(), ["#launch", "@bo.example.com", "https://example.com/a"]); assert.equal(bf.text, "Details in the link"); assert.equal(bf.reply.root.uri, bf.reply.parent.uri); assert.equal(calls("POST /bsky.social/xrpc/com.atproto.server.refreshSession").length, 1);
  const ms = calls("POST /mastodon.social/api/v1/statuses"); assert.equal(new URLSearchParams(ms[0].raw).getAll("media_ids[]").length, 2); assert.equal(ms[1].body.in_reply_to_id, "s1");
  const th = calls("POST /graph.threads.com/v1.0/77/threads").map((c) => c.body); assert.deepEqual(th.map((b) => b.media_type), ["IMAGE", "IMAGE", "CAROUSEL", "TEXT"]); assert.equal(th[2].text, "A shorter one for Threads"); assert.equal(th[2].children, "tc,tc"); assert.equal(th[3].reply_to_id, "tm");
  const igm = calls("POST /graph.instagram.com/v27.0/99/media").map((c) => c.body); assert.equal(igm.at(-1).media_type, "CAROUSEL"); assert.equal(igm.at(-1).children, "c1,c1"); assert.equal(calls("POST /graph.instagram.com/v27.0/m1/comments")[0].body.message, "Details in the link");
  assert.equal(calls(`POST /discord.com/api/webhooks/123456789012345678/${"d".repeat(68)}`).length, 1); for (const l of ["https://t.me/adanews/41", "https://discord.com/channels/11/22/33", "https://www.threads.com/@ada/post/tm"]) assert.equal(await page.locator(`.posts a[href="${l}"]`).count(), 1, l); ok("one post with two photos reaches six platforms, with its own text and a first comment");
  await only("Instagram"); await upload(photo); await composer.locator("img.media").waitFor(); await composer.getByLabel(/as a story/).check(); await composer.getByRole("button", { name: "Post now" }).click(); await until(() => calls("POST /graph.instagram.com/v27.0/99/media").at(-1).body.media_type === "STORIES", "story"); ok("a photo can go out as an Instagram story");

  const BL = "https://bsky.app/profile/bo.example.com/post/3kabcdefgh2", ML = "https://mas.to/@bo/1123456789"; await act(BL, "Like"); await act(BL, "Share"); await act(BL, "Comment", "Lovely"); await act(ML, "Like"); await act(ML, "Share"); await act(ML, "Comment", "Nice one");
  const has = (c) => calls("POST /bsky.social/xrpc/com.atproto.repo.createRecord").some((x) => x.body.collection === c); await until(() => has("app.bsky.feed.like") && has("app.bsky.feed.repost") && calls("POST /mastodon.social/api/v1/statuses/s9/favourite").length && calls("POST /mastodon.social/api/v1/statuses/s9/reblog").length && calls("POST /mastodon.social/api/v1/statuses").at(-1).body.status === "@bo@mas.to Nice one", "bluesky and mastodon actions");
  await page.goto(`${BASE}/comments`); const talk = page.locator(".talk", { hasText: "Is it open today?" }); await talk.getByLabel("Your reply").fill("Until six!"); await talk.getByRole("button", { name: "Reply" }).click(); await until(() => calls("POST /bsky.social/xrpc/com.atproto.repo.createRecord").at(-1).body.record.text === "Until six!", "bluesky reply"); assert.equal(calls("POST /bsky.social/xrpc/com.atproto.repo.createRecord").at(-1).body.record.reply.root.uri, "at://root"); ok("like, share, comment and reply work on Bluesky and Mastodon");
  await page.goto(`${BASE}/comments`); const tt = page.locator(".talk", { hasText: "Which colour is new?" }); await tt.getByLabel("Your reply").fill("All of them"); await tt.getByRole("button", { name: "Reply" }).click(); await until(() => calls("POST /graph.threads.com/v1.0/77/threads").at(-1).body.reply_to_id === "tr", "threads reply"); await page.goto(`${BASE}/comments`); await page.locator(".talk", { hasText: "Which colour is new?" }).getByRole("button", { name: "Hide" }).click(); await until(() => calls("POST /graph.threads.com/v1.0/tr/manage_reply").length === 1, "threads hide"); ok("read, answer and hide a Threads reply");

  await page.goto(`${BASE}/insights`); await page.locator(".group.totals").waitFor(); const seen = await page.locator("main").innerText(); for (const w of ["1,200", "Likes", "Views", "Followers"]) assert.ok(seen.includes(w), w); await page.locator(".best strong").waitFor(); await snap("9-insights"); const asked = calls("GET /bsky.social/xrpc/app.bsky.feed.getPosts").length; await page.reload(); await page.locator(".group.totals").waitFor(); assert.equal(calls("GET /bsky.social/xrpc/app.bsky.feed.getPosts").length, asked); assert.ok((await tool("get_results")).some((x) => x.likes === 10)); ok("results show likes, comments, shares and the best time, and are not fetched twice");
  await page.goto(`${BASE}/app`);

  liMode = "gone"; await text("Access removed"); await row("Access removed").locator(".failed").waitFor(); liMode = "ok";
  await page.goto(`${BASE}/accounts`); await page.getByRole("button", { name: "Reconnect linkedin" }).click(); await page.locator(".accounts").getByText("Ada Test").waitFor(); ok("if access is withdrawn, it asks to reconnect");
  await page.locator(".accounts li", { hasText: "YouTube" }).getByRole("button", { name: "Disconnect" }).click(); await page.getByRole("button", { name: "Connect youtube" }).waitFor(); assert.equal(calls("POST /oauth2.googleapis.com/revoke")[0].body.token, "go-r"); ok("disconnecting YouTube also cancels access at Google");
  await page.locator(".accounts li", { hasText: "Mastodon" }).getByRole("button", { name: "Disconnect" }).click(); await page.getByRole("button", { name: "Connect mastodon" }).waitFor(); assert.equal(calls("POST /mastodon.social/oauth/revoke")[0].body.token, "ma-t");
  for (const f of ((function walk(d) { return readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? walk(join(d, x.name)) : [join(d, x.name)])); })(DATA_DIR))) { const b = readFileSync(f); for (const s of ["abcd-efgh-ijkl-mnop", TG, "d".repeat(68), "ma-s\0"]) assert.ok(!b.includes(s), `secret readable in ${f}`); } ok("new passwords and tokens are not readable in the database");
  await ctx.clearCookies(); await page.goto(`${BASE}/install`); await page.getByRole("heading", { name: "Install Connectoo" }).waitFor(); await snap("6-install");
  const cdp = await ctx.newCDPSession(page), m = await cdp.send("Page.getAppManifest"); assert.equal(m.errors.length, 0); assert.equal(JSON.parse(m.data).name, "Connectoo");
  for (const i of JSON.parse(m.data).icons) { const f = await fetch(BASE + i.src); assert.equal(f.headers.get("content-type"), "image/png"); assert.equal(Buffer.from(await f.arrayBuffer()).readUInt32BE(16), Number(i.sizes.split("x")[0])); }
  const bad = (await cdp.send("Page.getInstallabilityErrors")).installabilityErrors.map((e) => e.errorId).filter((e) => e !== "in-incognito"); assert.deepEqual(bad, []); ok("anyone can open the install page, and the browser accepts the app as installable");
  for (const p of ["install", "privacy", "terms", "data-deletion"]) assert.equal((await fetch(`${BASE}/${p}`)).status, 200);
  console.log(`\nAll ${n} platform checks passed`);
} catch (e) { console.error("FAILED:", e); process.exitCode = 1; const p = browser.contexts()[0]?.pages()[0]; if (p) console.error((await p.locator("main").innerText().catch(() => "")).slice(0, 1500)); }
finally { await browser.close(); server.kill(); mock.close(); cbServer.close(); }
