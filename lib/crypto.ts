import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DATA_DIR, IS_LOCAL } from "./config";

let cached: Buffer | undefined;
function key() {
  if (cached) return cached;
  let raw = process.env.ENCRYPTION_KEY;
  if (!raw) {
    if (!IS_LOCAL) throw new Error("ENCRYPTION_KEY is not set");
    const file = `${DATA_DIR}/encryption.key`;
    if (!existsSync(file)) { mkdirSync(DATA_DIR, { recursive: true }); writeFileSync(file, randomBytes(32).toString("base64"), { mode: 0o600 }); }
    raw = readFileSync(file, "utf8");
  }
  const k = Buffer.from(raw.trim(), "base64");
  if (k.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes in base64");
  return (cached = k);
}
/** The context ties a value to its owner, so a copied value cannot be used on another account. */
export function seal(text: string, context: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv);
  c.setAAD(Buffer.from(context));
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}
export function unseal(value: string, context: string) {
  const b = Buffer.from(value, "base64"), d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  d.setAAD(Buffer.from(context)); d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
const mac = (v: string) => createHmac("sha256", key()).update(`media:${v}`).digest("base64url");
export function signMedia(id: string, seconds: number) {
  const v = `${id}.${Math.floor(Date.now() / 1000) + seconds}`;
  return `${v}.${mac(v)}`;
}
export function checkMedia(token: string) {
  const [id, exp, sig] = token.split(".");
  if (!id || !exp || !sig) return null;
  const want = Buffer.from(mac(`${id}.${exp}`)), got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) && Number(exp) > Date.now() / 1000 ? id : null;
}
