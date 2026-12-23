// A photo must survive a server that loses its files (free hosting). Run after npm run build.
import assert from "node:assert/strict"; import { spawn } from "node:child_process"; import { mkdtempSync, readdirSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"), B = "http://localhost:3161", DATA_DIR = mkdtempSync(join(tmpdir(), "cs-disk-")), MEDIA_DIR = join(DATA_DIR, "media");
const s = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3161"], { env: { ...process.env, APP_URL: B, DATA_DIR, MEDIA_DIR, DATABASE_URL: "", MEDIA_IN_DB: "true" }, stdio: "ignore" });
for (let i = 0; i < 100; i++) { try { if ((await fetch(B)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 150)); }
const b = await chromium.launch();
try {
  const p = await b.newPage(); p.setDefaultTimeout(15000); await p.goto(B);
  await p.getByLabel("Your email").fill("photo@example.com"); await p.getByRole("button", { name: "Continue with email" }).click(); await p.getByLabel("Choose a password").fill("a long password"); await p.getByRole("button", { name: "Create my free account" }).click(); await p.waitForURL("**/app");
  const photo = [...Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50000, 7)])];
  const up = await p.evaluate(async (x) => (await fetch("/api/media", { method: "POST", body: new Uint8Array(x) })).json(), photo); assert(up.id, JSON.stringify(up));
  assert(readdirSync(MEDIA_DIR).includes(up.id)); rmSync(MEDIA_DIR, { recursive: true });
  const back = await p.evaluate(async (id) => [...new Uint8Array(await (await fetch(`/api/media/${id}`)).arrayBuffer())], up.id);
  assert.deepEqual(back, photo); console.log("ok 1 - a photo comes back whole after the server loses its files");
} finally { await b.close(); s.kill("SIGTERM"); }
