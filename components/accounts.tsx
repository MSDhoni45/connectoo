import Link from "next/link";
import { disconnectAccount } from "@/app/actions";
import { Mark } from "@/components/mark";
import { ConnectButton, OwnKey } from "@/components/ui";
import { MAX_PER_PLATFORM, type Account } from "@/lib/accounts";
import { BRIDGE, bridgeOn } from "@/lib/adapters/bridge";
import type { Adapter } from "@/lib/adapters/types";
import { fullFor, openFor, viaBridge } from "@/lib/bridge";
import { getT } from "@/lib/i18n";
import { platform, PLATFORMS } from "@/lib/platforms";
import { hasOwner } from "@/lib/settings";
/** Where to sign out or switch, for platforms that never ask which account to use. */
const LEAVE: Record<string, string> = { linkedin: "https://www.linkedin.com/m/logout/", x: "https://x.com/logout", facebook: "https://www.facebook.com", threads: "https://www.threads.com", pinterest: "https://www.pinterest.com" };
/** Connected accounts first, then a tile for everything that can be added now, then what is not open yet. */
export async function AccountLists({ accounts, user }: { accounts: Account[]; user: { id: string; is_owner: boolean; is_tester?: boolean; has_key?: boolean } }) {
  const t = await getT(), count = (id: string) => accounts.filter((a) => a.platform === id).length, owned = user.is_owner || (await hasOwner());
  const button = (p: Adapter, label: string, leave?: string) => <ConnectButton leave={leave} platform={p.id} name={t(p.name)} label={label} servers={p.servers} form={p.form && { help: p.form.help, open: p.form.open, openLabel: p.form.openLabel, fields: p.form.fields }} />;
  const mine = PLATFORMS.flatMap((p) => accounts.filter((a) => a.platform === p.id)), open = await openFor(user), full = await fullFor(user), can = (p: Adapter) => open(p.id), room = (p: Adapter) => count(p.id) < (p.id === "demo" ? 1 : MAX_PER_PLATFORM);
  const add = PLATFORMS.filter((p) => can(p) && room(p)), soon = PLATFORMS.filter((p) => !can(p) && !count(p.id)), oneKey = soon.filter((p) => p.id in BRIDGE), rest = soon.filter((p) => user.is_owner ? bridgeOn() || !(p.id in BRIDGE) : !owned || !(p.id in BRIDGE)), asks = !user.is_owner && owned && (oneKey.length > 0 || user.has_key);
  return <>{mine.length > 0 && <section><ul className="group rows accounts">{mine.map((a) => { const p = platform(a.platform, a.external_id)!, ending = a.expires_at && !(p.tokens?.refresh && (p.tokens.own || a.refresh_enc)) && +new Date(a.expires_at) < Date.now() + 7 * 86400_000;
      return <li key={a.id}><Mark id={p.id} /><div className="name"><strong>{a.handle}</strong><span>{t(p.name)}</span>{(a.reconnect || ending) && <span className="warn">{t(a.reconnect ? "Please connect again" : "Connect again soon")}</span>}</div>
        {can(platform(a.platform)!) && (a.reconnect || ending) && button(p, "Reconnect")}<form action={disconnectAccount}><input type="hidden" name="id" value={a.id} /><button className="link" aria-label={`${t("Disconnect")} ${a.handle}`}>{t("Disconnect")}</button></form></li>; })}</ul></section>}
    {!owned && <section className="group key"><h2>{t("Are you the owner of this site?")}</h2><p>{t("Finish the setup so Instagram, LinkedIn, YouTube and the others can be connected.")}</p><Link className="btn" href="/setup?open=one">{t("Finish setup")}</Link></section>}
    {user.is_owner && !bridgeOn() && oneKey.length > 0 && <section className="group key"><div className="stackup" aria-hidden="true">{oneKey.map((p) => <Mark key={p.id} id={p.id} />)}</div><h2>Turn on {oneKey.length} more platforms with one key</h2><p>{oneKey.map((p) => p.name).join(", ")}. Paste one Upload-Post key, and their Connect buttons start working for you.</p><Link className="btn" href="/setup?open=one">Turn them on</Link></section>}
    {asks && <OwnKey on={!!user.has_key} ids={oneKey.map((p) => p.id)} names={oneKey.map((p) => t(p.name)).join(", ")} />}
    <section><h2 className="cap">{t("Add an account")}</h2><ul className="tiles">{add.map((p) => { const more = count(p.id) > 0; if (full(p.id) && !user.is_owner) return <li key={p.id} className="tile"><Mark id={p.id} /><strong>{t(p.name)}</strong><span>{t("Your Upload-Post account is full. Make room there, then try again.")}</span><a className="btn small" href="https://app.upload-post.com" target="_blank" rel="noreferrer">{t("Open Upload-Post")}</a></li>;
      if (full(p.id)) return <li key={p.id} className="tile"><Mark id={p.id} /><strong>{t(p.name)}</strong><span>Your Upload-Post plan is full. Use your own {p.name} keys to add up to {MAX_PER_PLATFORM}.</span><a className="btn small" href={`/setup?open=${p.id}`} aria-label={`Make room for ${p.name}`}>Make room</a></li>;
      return <li key={p.id} className="tile"><Mark id={p.id} /><strong>{t(p.name)}</strong><span>{more && p.auth && !p.auth.picks ? t("First sign in to your other account on {p}.", { p: p.name }) : t(viaBridge(p.id, user) ? BRIDGE[p.id].note : p.note)}</span>{button(p, more ? "Add another" : "Connect", more && p.auth && !p.auth.picks ? LEAVE[p.id] : undefined)}</li>; })}</ul></section>
    {rest.length > 0 && <section><h2 className="cap">{t("Not open yet")}</h2><ul className="group later">{rest.map((p) => <li key={p.id} className="soon"><Mark id={p.id} /><span>{t(p.name)}</span>{user.is_owner && <a href={`/setup?open=${p.id}`} aria-label={`Turn on ${p.name}`}>Turn on</a>}</li>)}</ul></section>}</>;
}
