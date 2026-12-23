import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { q, withinLimit } from "./db";
import { loadSettings } from "./settings";
import { APP_URL } from "./config";
import { UserError } from "./errors";

export const secret = () => randomBytes(32).toString("base64url");
export const newId = (p: string) => `${p}_${randomBytes(12).toString("hex")}`;
export const hash = (v: string) => createHash("sha256").update(v).digest("hex");

const secure = APP_URL.startsWith("https://");
const COOKIE = secure ? "__Host-session" : "session";
export type User = { id: string; name: string; is_owner: boolean };

/** Only allow paths on this site, so a sign-in link can never send people elsewhere. */
export function safeNext(next: unknown) {
  if (typeof next !== "string" || !next.startsWith("/")) return "/app";
  const u = new URL(next, APP_URL);
  return u.origin === new URL(APP_URL).origin && !next.startsWith("//") ? u.pathname + u.search : "/app";
}

export async function createLoginLink(email: string, next: string) {
  if (!(await withinLimit(`login:${email}`, 5, 3600))) throw new UserError("Too many tries. Please wait an hour.");
  const token = secret();
  await q(`INSERT INTO login_links VALUES ($1, $2, $3, now() + interval '15 minutes')`, [hash(token), email, safeNext(next)]);
  return `${APP_URL}/login/verify?token=${token}`;
}

export async function useLoginLink(token: string) {
  const [link] = await q<{ email: string; next: string }>(
    `DELETE FROM login_links WHERE hash = $1 AND expires_at > now() RETURNING email, next`, [hash(token)]);
  if (!link) return null;
  await startSession(link.email);
  return link.next;
}

export async function startSession(email: string) {
  const [user] = await q<{ id: string }>(
    `INSERT INTO users (id, email) VALUES ($1, $2) ON CONFLICT (email) DO UPDATE SET email = excluded.email RETURNING id`,
    [newId("usr"), email]);
  await openSession(user.id);
}
async function openSession(userId: string) {
  const session = secret();
  await q(`INSERT INTO sessions VALUES ($1, $2, now() + interval '30 days')`, [hash(session), userId]);
  (await cookies()).set(COOKIE, session, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 30 * 86400 });
}

export async function currentUser(): Promise<User | null> {
  await loadSettings();
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [u] = await q<User>(
    `SELECT u.id, COALESCE(u.username, u.email) AS name, u.is_owner FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = $1 AND s.expires_at > now()`, [hash(token)]);
  return u ?? null;
}

export async function requireUser(next = "/app") {
  return (await currentUser()) ?? redirect(`/?next=${encodeURIComponent(next)}`);
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await q(`DELETE FROM sessions WHERE hash = $1`, [hash(token)]);
  jar.set(COOKIE, "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 });
}

export async function clientIp() {
  const h = await headers();
  // Render sits behind Cloudflare, which sets this header itself. X-Forwarded-For could be faked there.
  if (process.env.RENDER) return h.get("cf-connecting-ip") || "unknown";
  return h.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

/** True only when the request came from a page on this site. */
export const sameOrigin = (req: Request) =>
  req.headers.get("sec-fetch-site") === "same-origin" || req.headers.get("origin") === new URL(APP_URL).origin;

/* ---- Username and password. No email is needed, so forgotten passwords use a recovery code. ---- */
const derive = (text: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(text.normalize("NFKC"), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 ** 2 }, (e, k) => (e ? no(e) : ok(k))));
async function hashPassword(text: string) { const salt = randomBytes(16); return `${salt.toString("base64")}.${(await derive(text, salt)).toString("base64")}`; }
async function matches(text: string, stored: string | null | undefined) {
  // Do the same work for unknown names, so timing does not reveal who has an account.
  const [salt, key] = (stored ?? `${Buffer.alloc(16).toString("base64")}.${Buffer.alloc(32).toString("base64")}`).split(".").map((x) => Buffer.from(x, "base64"));
  return timingSafeEqual(await derive(text, salt), key) && !!stored;
}
const cleanName = (n: string) => n.trim().toLowerCase();
function checkPassword(p: string) { if (p.length < 10 || p.length > 200) throw new UserError("Use a password with at least 10 characters."); }
const LETTERS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
const newCode = () => Array.from({ length: 5 }, () => Array.from({ length: 4 }, () => { let b; do b = randomBytes(1)[0]; while (b >= 240); return LETTERS[b % 30]; }).join("")).join("-");
const cleanCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** Shown once on the welcome page, then forgotten. */
async function showCode(code: string) { (await cookies()).set("recovery", code, { httpOnly: true, secure, sameSite: "strict", path: "/", maxAge: 900 }); }

export async function signUp(username: string, password: string) {
  const name = cleanName(username);
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(name)) throw new UserError("Use 3 to 30 letters or numbers for your username.");
  checkPassword(password);
  if (!(await withinLimit(`signup:${await clientIp()}`, 10, 3600)) || !(await withinLimit("signups", 1000, 86400))) throw new UserError("Too many tries. Please wait an hour.");
  const code = newCode();
  const [user] = await q<{ id: string }>(`INSERT INTO users (id, username, pass_hash, recovery_hash) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id`, [newId("usr"), name, await hashPassword(password), hash(cleanCode(code))]);
  if (!user) throw new UserError("That username is taken. Please try another.");
  await showCode(code); await openSession(user.id);
}
async function slowDown(name: string) {
  if (!(await withinLimit(`pw:${name}:${await clientIp()}`, 10, 900)) || !(await withinLimit(`pw:${name}`, 100, 3600)) || !(await withinLimit(`pw-ip:${await clientIp()}`, 60, 900))) throw new UserError("Too many tries. Please wait an hour.");
}
export async function signIn(username: string, password: string) {
  const name = cleanName(username).slice(0, 30); await slowDown(name);
  const [u] = await q<{ id: string; pass_hash: string }>(`SELECT id, pass_hash FROM users WHERE username = $1`, [name]);
  if (!(await matches(password.slice(0, 200), u?.pass_hash))) throw new UserError("That username or password is not right.");
  await openSession(u.id);
}
export async function resetPassword(username: string, code: string, password: string) {
  const name = cleanName(username).slice(0, 30); await slowDown(name); checkPassword(password);
  const next = newCode(), pass = await hashPassword(password);
  const [u] = await q<{ id: string }>(`UPDATE users SET pass_hash = $3, recovery_hash = $4 WHERE username = $1 AND recovery_hash = $2 RETURNING id`, [name, hash(cleanCode(code)), pass, hash(cleanCode(next))]);
  if (!u) throw new UserError("That username or recovery code is not right.");
  await q(`DELETE FROM sessions WHERE user_id = $1`, [u.id]);
  await showCode(next); await openSession(u.id);
}
