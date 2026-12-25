import { beginOAuth, listAccounts, saveAccount, type Account } from "./accounts";
import { BRIDGE, bridgeForAll, bridgeOn, isVia, linked, profiles, up, usage, viaId, viaOf, withKey, type Profile } from "./adapters/bridge";
import { newId } from "./auth";
import { APP_URL, env, mockApi } from "./config";
import { seal, unseal } from "./crypto";
import { at } from "./http";
import { q } from "./db";
import { msg, UserError } from "./errors";
import { platform, PLATFORMS } from "./platforms";

type Person = { id: string; is_owner: boolean; is_tester?: boolean; has_key?: boolean };
const personal = (u: Person) => !u.is_owner && !!u.has_key, seat = (userId: string) => `upkey:${userId}`;
/** The person's own key. It never falls back to the site's key. */
export async function ownKey(userId: string) {
  const [r] = await q<{ up_key_enc: string | null }>(`SELECT up_key_enc FROM users WHERE id = $1`, [userId]);
  return r?.up_key_enc ? unseal(r.up_key_enc, seat(userId)) : null;
}
async function as<T>(u: Person, fn: () => Promise<T>) {
  if (!personal(u)) return withKey("", fn);
  const key = await ownKey(u.id);
  if (!key) throw new UserError("That is not available yet.");
  return withKey(key, fn);
}
/** While Meta or Google is still checking our app, only the owner and test accounts can use it. */
const ownOpen = (id: string, u: Person | null) => platform(id)!.ready() && (env(`${id.toUpperCase()}_OPEN`) !== "testers" || !!u?.is_owner || !!u?.is_tester);
/** A platform's own keys always win. Without them, the one key is used, for the owner only unless they chose everyone. */
export const viaBridge = (id: string, u: Person) => id in BRIDGE && !ownOpen(id, u) && (personal(u) || (bridgeOn() && (u.is_owner || bridgeForAll())));
export const canConnect = (id: string, u: Person) => ownOpen(id, u) || viaBridge(id, u);
type Seen = { at: number; list: Profile[]; limit: number; ok: boolean };
const seen = new Map<string, Seen>();
/** The plan's places, asked for once a minute at most. If the answer does not come, treat it as full. */
async function places(u: Person | null): Promise<Seen> {
  const key = u && personal(u) ? u.id : `site:${env("UPLOADPOST_API_KEY")}`, old = seen.get(key);
  if (old && Date.now() - old.at < (mockApi() ? 0 : 60_000)) return old;
  const r = await (u ? as(u, profiles) : withKey("", profiles)).then((x) => ({ ...x, ok: true }), () => ({ list: [], limit: 0, ok: false })); const now: Seen = { at: Date.now(), list: r.list, limit: r.limit, ok: r.ok };
  if (seen.size > 500) seen.clear();
  seen.set(key, now);
  return now;
}
const roomIn = (id: string, list: Profile[], limit: number, ps: Profile[], have: Account[]) => list.length < limit || ps.some((p) => !have.some((a) => a.platform === id && !a.reconnect && viaOf(a.external_id!).user === p.username));
/** For the owner: which platforms have used every place in the plan, so the page can say what to do instead of failing. */
export async function fullFor(u: Person) {
  if (!personal(u) && (!u.is_owner || !bridgeOn())) return () => false;
  const { list, limit, ok } = await places(u), have = (await listAccounts(u.id)).filter(mineVia(u)), ps = await allowed(u, list);
  return (id: string) => ok && viaBridge(id, u) && !roomIn(id, list, limit, ps, have);
}
/** Nobody should see a Connect button that cannot work, so it only shows while there is a place for this person. */
export async function openFor(u: Person | null) {
  const own = (id: string) => ownOpen(id, u);
  if (u && (personal(u) || (u.is_owner && bridgeOn()))) return (id: string) => canConnect(id, u);
  if (!bridgeForAll()) return own;
  const { list, limit } = await places(u), have = u ? (await listAccounts(u.id)).filter(mineVia(u)) : [], ps = u ? await allowed(u, list) : [];
  return (id: string) => own(id) || (id in BRIDGE && roomIn(id, list, limit, ps, have));
}
/** Profiles Connectoo made belong to the person they were made for. The rest are the owner's own. */
async function allowed(u: Person, list: Profile[]) {
  if (personal(u)) return list.filter((p) => !p.blocked); // their own account there, so all of it is theirs
  const made = new Map((await q<{ name: string; user_id: string }>(`SELECT * FROM bridge_profiles`)).map((r) => [r.name, r.user_id]));
  return list.filter((p) => !p.blocked && (made.has(p.username) ? made.get(p.username) === u.id : u.is_owner));
}
const mineVia = (u: Person) => (a: Account) => isVia(a.external_id) && viaOf(a.external_id!).own === personal(u);
const mine = async (u: Person, id: string) => (await listAccounts(u.id)).filter((a) => a.platform === id && mineVia(u)(a));
async function add(u: Person, id: string, p: Profile) {
  const userId = u.id;
  const s = linked(p, id);
  if (!s) throw new UserError("Nothing was connected.");
  const at = s.username || s.handle, name = s.display_name || at || p.username, one = (sub: string, handle: string) => ({ access: "bridge", externalId: viaId(p.username, sub, personal(u)), handle });
  if (id === "facebook") {
    const { pages = [] } = await up(`/uploadposts/facebook/pages?profile=${encodeURIComponent(p.username)}`);
    if (!pages.length) throw new UserError("No Facebook Page was shared. Make a Page or tick one when Facebook asks, then try again.");
    return saveAccount(userId, id, pages.map((x: any) => one(String(x.id), String(x.name))));
  }
  if (id === "pinterest") {
    const { boards = [] } = await up(`/uploadposts/pinterest/boards?user=${encodeURIComponent(p.username)}`);
    if (!boards.length) throw new UserError("Make a board on Pinterest first, then try again.");
    return saveAccount(userId, id, boards.map((x: any) => one(String(x.id), `${x.name} (${name})`)));
  }
  const pages = id === "linkedin" ? (await up(`/uploadposts/linkedin/pages?profile=${encodeURIComponent(p.username)}`).catch(() => ({}))).pages ?? [] : [];
  return saveAccount(userId, id, [one("", ["instagram", "threads", "x"].includes(id) && at ? `@${at.replace(/^@/, "")}` : name), ...pages.map((x: any) => one(String(x.id), String(x.name)))]);
}
const missingFrom = (ps: Profile[], have: Account[], id: string) => ps.filter((p) => linked(p, id) && !have.some((a) => !a.reconnect && viaOf(a.external_id!).user === p.username));
/** Brings in what the person already connected at Upload-Post. */
export const bringIn = (u: Person) => as(u, async () => {
  const ps = await allowed(u, (await profiles()).list);
  for (const { id } of PLATFORMS) if (viaBridge(id, u)) for (const p of missingFrom(ps, await mine(u, id), id)) await add(u, id, p).catch((e) => { if (!(e instanceof UserError)) throw e; });
});
/** Keeps someone's own key once it is known to work, then adds what they already connected there. */
export async function saveOwnKey(u: Person, key: string) {
  if (u.is_owner || !/^[\w.=+/-]{8,2000}$/.test(key)) throw new UserError(BAD_KEY);
  try { await withKey(key, usage); } catch { throw new UserError(BAD_KEY); }
  await q(`UPDATE users SET up_key_enc = $2 WHERE id = $1`, [u.id, seal(key, seat(u.id))]);
  seen.delete(u.id);
  await bringIn({ ...u, has_key: true });
}
const BAD_KEY = "That key was not accepted. Copy it again, and leave the list of allowed IP addresses empty.";
export async function dropOwnKey(u: Person) {
  await q(`UPDATE users SET up_key_enc = NULL WHERE id = $1`, [u.id]);
  await q(`UPDATE accounts SET reconnect = true, access_enc = NULL WHERE user_id = $1 AND external_id LIKE 'up::%'`, [u.id]);
  seen.delete(u.id);
}
/** Returns the platform's own sign-in page, or null if an account was already there and is now added. */
export const startBridge = (u: Person, id: string) => as(u, async (): Promise<string | null> => {
  const { list, limit } = await profiles(), ps = await allowed(u, list), have = await mine(u, id), broken = have.find((a) => a.reconnect);
  const again = broken && ps.find((p) => p.username === viaOf(broken.external_id!).user);
  if (again && linked(again, id)) { await add(u, id, again); return null; }
  if (!again && (u.is_owner || personal(u))) { const ready = missingFrom(ps, have, id); if (ready.length) { for (const p of ready) await add(u, id, p); return null; } }
  let profile = (again ?? ps.find((p) => !have.some((a) => viaOf(a.external_id!).user === p.username)))?.username;
  if (!profile) {
    // Going past the plan could cost the owner money, so stop before it.
    if (list.length >= limit) throw new UserError(msg("There is no free place for another {p} account right now.", { p: platform(id)!.name }));
    profile = newId("cto");
    await q(`INSERT INTO bridge_profiles (name, user_id, own) VALUES ($1,$2,$3)`, [profile, u.id, personal(u)]);
    try { await up("/uploadposts/users", { json: { username: profile, display_name: "Connectoo" } }); } catch (e) { await q(`DELETE FROM bridge_profiles WHERE name = $1`, [profile]); throw e; }
  }
  const { state } = await beginOAuth(`up:${id}`, u.id, "/accounts", profile);
  // The state is part of the path, because extra words after a ? might get lost on the way back.
  const r = await up(`/uploadposts/oauth/${id}/start`, { json: { profile, redirect_url: `${APP_URL}/connect/bridge/${id}/${state}`, force_reauth: !!again || have.length > 0 } });
  if (!/^https:\/\/[^/]/.test(r.authorize_url ?? "")) throw new UserError("That did not work. Please try again.");
  return at(r.authorize_url);
});
/** What the address bar says is only a hint. The account counts once Upload-Post itself lists it. */
export const finishBridge = (u: Person, id: string, profile: string, sure = false) => as(u, async () => {
  const find = async () => (await allowed(u, (await profiles()).list)).find((x) => x.username === profile);
  let p = await find();
  // A new account can take a moment to show up in their list.
  for (let i = 0; sure && i < 3 && !(p && linked(p, id)); i++) { await new Promise((r) => setTimeout(r, 1500)); p = await find(); }
  if (!p) throw new UserError("Nothing was connected.");
  await add(u, id, p);
});
const made = async (name: string, userId: string) => (await q(`SELECT 1 FROM bridge_profiles WHERE name = $1 AND user_id = $2`, [name, userId])).length > 0;
/** Only undoes at Upload-Post what Connectoo set up there. The owner's own profiles are left alone. */
export async function release(a: Account) {
  const { user, own } = viaOf(a.external_id!), key = own ? await ownKey(a.user_id) : "";
  if (key === null) return;
  if (!(await made(user, a.user_id)) || (await listAccounts(a.user_id)).some((x) => x.id !== a.id && x.platform === a.platform && isVia(x.external_id) && viaOf(x.external_id!).own === own && viaOf(x.external_id!).user === user)) return;
  await withKey(key, () => up("/uploadposts/users/social", { method: "DELETE", json: { profile_username: user, social_platform: a.platform } }));
}
export async function releaseAll(userId: string) {
  const mineKey = await ownKey(userId);
  for (const { name, own } of await q<{ name: string; own: boolean }>(`SELECT name, own FROM bridge_profiles WHERE user_id = $1`, [userId])) if (!own || mineKey)
    await withKey(own ? mineKey! : "", () => up("/uploadposts/users", { method: "DELETE", json: { username: name } })).catch(() => console.error("profile not removed"));
}
