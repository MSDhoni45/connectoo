import { createHash } from "node:crypto";
import { q } from "./db";
import { hash, newId, secret } from "./auth";
import { APP_URL, MCP_URL } from "./config";

export const metadata = {
  issuer: APP_URL,
  authorization_endpoint: `${APP_URL}/oauth/authorize`,
  token_endpoint: `${APP_URL}/oauth/token`,
  registration_endpoint: `${APP_URL}/oauth/register`,
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  authorization_response_iss_parameter_supported: true,
  scopes_supported: ["posts"],
};

const isLoopback = (u: URL) => u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);

export function validRedirect(uri: unknown): uri is string {
  if (typeof uri !== "string" || uri.length > 2000) return false;
  try { const u = new URL(uri); return !u.hash && !u.username && (u.protocol === "https:" || isLoopback(u)); } catch { return false; }
}
/** Exact match, except that apps on the user's own computer may use any port. */
function redirectAllowed(uri: string, registered: string[]) {
  if (!validRedirect(uri)) return false;
  if (registered.includes(uri)) return true;
  const u = new URL(uri);
  return isLoopback(u) && registered.some((r) => {
    const x = new URL(r); return isLoopback(x) && x.hostname === u.hostname && x.pathname === u.pathname && x.search === u.search;
  });
}

export async function registerClient(name: string, redirectUris: string[]) {
  const id = newId("app");
  await q(`INSERT INTO oauth_clients (id, name, redirect_uris) VALUES ($1, $2, $3::jsonb)`, [id, name, JSON.stringify(redirectUris)]);
  return id;
}

export type AuthRequest = { client_id: string; redirect_uri: string; code_challenge: string; state?: string };
export async function checkAuthRequest(p: Record<string, string | undefined>) {
  const [client] = await q<{ id: string; name: string; redirect_uris: string[] }>(`SELECT * FROM oauth_clients WHERE id = $1`, [p.client_id ?? ""]);
  if (!client || !p.redirect_uri || !redirectAllowed(p.redirect_uri, client.redirect_uris)) return null;
  if (p.response_type !== "code" || p.code_challenge_method !== "S256") return null;
  if (!/^[\w-]{43}$/.test(p.code_challenge ?? "")) return null;
  if (p.resource && p.resource.replace(/\/$/, "") !== MCP_URL) return null;
  return { client, redirect_uri: p.redirect_uri, code_challenge: p.code_challenge!, state: p.state };
}

export async function createCode(userId: string, clientId: string, redirectUri: string, challenge: string) {
  const code = secret();
  await q(`INSERT INTO oauth_codes VALUES ($1,$2,$3,$4,$5, now() + interval '2 minutes')`, [hash(code), clientId, userId, redirectUri, challenge]);
  return code;
}

async function issue(clientId: string, userId: string) {
  const access = secret(), refresh = secret();
  await q(`INSERT INTO oauth_tokens VALUES ($1,'access',$3,$4, now() + interval '1 hour'), ($2,'refresh',$3,$4, now() + interval '30 days')`,
    [hash(access), hash(refresh), clientId, userId]);
  return { access_token: access, refresh_token: refresh, token_type: "Bearer", expires_in: 3600, scope: "posts" };
}

export async function exchange(f: Record<string, string>) {
  if (f.resource && f.resource.replace(/\/$/, "") !== MCP_URL) return null;
  if (f.grant_type === "authorization_code") {
    const [c] = await q(`DELETE FROM oauth_codes WHERE hash = $1 RETURNING *, expires_at > now() AS fresh`, [hash(f.code ?? "")]);
    const challenge = createHash("sha256").update(f.code_verifier ?? "").digest("base64url");
    if (!c?.fresh || c.client_id !== f.client_id || c.redirect_uri !== f.redirect_uri || c.challenge !== challenge) return null;
    return issue(c.client_id, c.user_id);
  }
  if (f.grant_type === "refresh_token") {
    const [t] = await q(`DELETE FROM oauth_tokens WHERE hash = $1 AND kind = 'refresh' AND client_id = $2 AND expires_at > now() RETURNING *`,
      [hash(f.refresh_token ?? ""), f.client_id ?? ""]);
    return t ? issue(t.client_id, t.user_id) : null;
  }
  return null;
}

export async function tokenUser(token: string) {
  const [t] = await q<{ user_id: string; name: string }>(
    `SELECT t.user_id, c.name FROM oauth_tokens t JOIN oauth_clients c ON c.id = t.client_id WHERE t.hash = $1 AND t.kind = 'access' AND t.expires_at > now()`, [hash(token)]);
  return t ?? null;
}
export const connectedApps = (userId: string) =>
  q<{ id: string; name: string }>(`SELECT DISTINCT c.id, c.name FROM oauth_tokens t JOIN oauth_clients c ON c.id = t.client_id WHERE t.user_id = $1 AND t.expires_at > now()`, [userId]);
export const removeApp = (userId: string, clientId: string) =>
  q(`DELETE FROM oauth_tokens WHERE user_id = $1 AND client_id = $2`, [userId, clientId]);
