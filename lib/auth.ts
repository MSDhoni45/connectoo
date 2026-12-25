import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { q, withinLimit } from "./db";
import { loadSettings } from "./settings";
import { APP_URL, showLoginCode } from "./config";
import { mailReady, sendCode } from "./email";
import { UserError } from "./errors";

export const secret = () => randomBytes(32).toString("base64url");
export const newId = (p: string) => `${p}_${randomBytes(12).toString("hex")}`;
export const hash = (v: string) => createHash("sha256").update(v).digest("hex");

const secure = APP_URL.startsWith("https://");
const COOKIE = secure ? "__Host-session" : "session";
export type User = { id: string; name: string; is_owner: boolean; is_tester: boolean };

/** Only allow paths on this site, so a sign-in link can never send people elsewhere. */
export function safeNext(next: unknown) {
  if (typeof next !== "string" || !next.startsWith("/")) return "/app";
  const u = new URL(next, APP_URL);
  return u.origin === new URL(APP_URL).origin && !next.startsWith("//") ? u.pathname + u.search : "/app";
}

const LOGIN = "login";
export type Step = { step: "code" | "password" | "new"; code?: string };
/** One box for everyone: an emailed code when emails are set up, a password when they are not. */
export async function begin(who: string, next: string): Promise<Step> {
  const name = cleanName(who), ip = await clientIp();
  if (!name.includes("@")) { if (!name) throw new UserError("Please enter your email address."); return { step: "password" }; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name) || name.length > 200) throw new UserError("Please enter your email address.");
  if (!(await withinLimit(`login-ip:${ip}`, 30, 3600))) throw new UserError("Too many tries. Please wait an hour.");
  if (showLoginCode() || mailReady()) {
    if (!(await withinLimit(`login:${name}`, 5, 3600))) throw new UserError("Too many tries. Please wait an hour.");
    const token = secret(), code = String(randomInt(1_000_000)).padStart(6, "0");
    try {
      if (!showLoginCode()) await sendCode(name, code);
      // Only the browser that asked can use the code, so nobody else can guess at it or use up its tries.
      await q(`INSERT INTO login_codes (hash, email, code_hash, next, expires_at) VALUES ($1,$2,$3,$4, now() + interval '10 minutes')`, [hash(token), name, hash(token + code), safeNext(next)]);
      (await cookies()).set(LOGIN, token, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 600 });
      return { step: "code", code: showLoginCode() ? code : undefined };
    } catch { console.error("sign-in email not sent"); }
  }
  const [u] = await q<{ pass_hash: string | null }>(`SELECT pass_hash FROM users WHERE email = $1`, [name]);
  if (u && !u.pass_hash) throw new UserError(mailReady() ? "The email could not be sent. Please try again." : "This account has no password. Please continue with Google.");
  return { step: u ? "password" : "new" };
}
export async function useCode(typed: string) {
  const jar = await cookies(), token = jar.get(LOGIN)?.value ?? "", code = typed.replace(/\D/g, "");
  const [row] = await q<{ code_hash: string }>(`UPDATE login_codes SET tries = tries + 1 WHERE hash = $1 AND expires_at > now() AND tries < 5 RETURNING code_hash`, [hash(token)]);
  if (!row) throw new UserError("This code has expired. Please ask for a new one.");
  if (row.code_hash !== hash(token + code)) throw new UserError("That code is not right. Please try again.");
  const [used] = await q<{ email: string; next: string }>(`DELETE FROM login_codes WHERE hash = $1 RETURNING email, next`, [hash(token)]);
  if (!used) throw new UserError("This code has expired. Please ask for a new one.");
  jar.delete(LOGIN); await startSession(used.email);
  return used.next;
}

/** Only for an email address the person has just proved is theirs, by code or through Google. */
export async function startSession(email: string) {
  const [user] = await q<{ id: string }>(
    `INSERT INTO users (id, email) VALUES ($1, $2) ON CONFLICT (email) DO UPDATE SET email = excluded.email RETURNING id`,
    [newId("usr"), email]);
  // Someone else may have typed this address first, without proving it. Lock out whoever that was.
  const [taken] = await q(`UPDATE users SET email_verified = true, pass_hash = NULL WHERE id = $1 AND NOT email_verified RETURNING id`, [user.id]);
  if (taken) for (const t of ["sessions", "oauth_tokens", "oauth_codes"]) await q(`DELETE FROM ${t} WHERE user_id = $1`, [user.id]);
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
    `SELECT u.id, COALESCE(u.username, u.email) AS name, u.is_owner, u.is_tester, u.up_key_enc IS NOT NULL AS has_key FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = $1 AND s.expires_at > now()`, [hash(token)]);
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

/* ---- Passwords, for when sign-in emails are not set up ---- */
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

export async function signUp(who: string, password: string) {
  const email = cleanName(who);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new UserError("Please enter your email address.");
  checkPassword(password);
  if (!(await withinLimit(`signup:${await clientIp()}`, 10, 3600)) || !(await withinLimit("signups", 1000, 86400))) throw new UserError("Too many tries. Please wait an hour.");
  const [user] = await q<{ id: string }>(`INSERT INTO users (id, email, email_verified, pass_hash) VALUES ($1,$2,false,$3) ON CONFLICT DO NOTHING RETURNING id`, [newId("usr"), email, await hashPassword(password)]);
  if (!user) throw new UserError("There is already an account with this email. Please go back and try again.");
  await openSession(user.id);
}
async function slowDown(name: string) {
  if (!(await withinLimit(`pw:${name}:${await clientIp()}`, 10, 900)) || !(await withinLimit(`pw:${name}`, 100, 3600)) || !(await withinLimit(`pw-ip:${await clientIp()}`, 60, 900))) throw new UserError("Too many tries. Please wait an hour.");
}
export async function signIn(who: string, password: string) {
  const name = cleanName(who).slice(0, 200); await slowDown(name);
  const [u] = await q<{ id: string; pass_hash: string }>(`SELECT id, pass_hash FROM users WHERE ${name.includes("@") ? "email" : "username"} = $1`, [name]);
  if (!(await matches(password.slice(0, 200), u?.pass_hash))) throw new UserError("That password is not right.");
  await openSession(u.id);
}
/** Accounts from before email sign-in have a username and a recovery code. */
export async function resetPassword(username: string, code: string, password: string) {
  const name = cleanName(username).slice(0, 30); await slowDown(name); checkPassword(password);
  const next = newCode(), pass = await hashPassword(password);
  const [u] = await q<{ id: string }>(`UPDATE users SET pass_hash = $3, recovery_hash = $4 WHERE username = $1 AND recovery_hash = $2 RETURNING id`, [name, hash(cleanCode(code)), pass, hash(cleanCode(next))]);
  if (!u) throw new UserError("That username or recovery code is not right.");
  await q(`DELETE FROM sessions WHERE user_id = $1`, [u.id]);
  await showCode(next); await openSession(u.id);
}
/** People at Meta and Google cannot read our emails, so they get a name and a password. */
export async function makeTester() {
  const name = `reviewer-${randomBytes(3).toString("hex")}`, password = newCode();
  await q(`INSERT INTO users (id, username, pass_hash, is_tester) VALUES ($1,$2,$3,true)`, [newId("usr"), name, await hashPassword(password)]);
  return { name, password };
}
