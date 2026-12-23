import { disconnectAccount } from "@/app/actions";
import { Mark } from "@/components/mark";
import { ConnectButton } from "@/components/ui";
import { MAX_PER_PLATFORM, type Account } from "@/lib/accounts";
import type { Adapter } from "@/lib/adapters/types";
import { getT } from "@/lib/i18n";
import { platform, PLATFORMS } from "@/lib/platforms";
/** Every connected account, then what can be added now, then what is still to come. */
export async function AccountLists({ accounts, owner }: { accounts: Account[]; owner?: boolean }) {
  const t = await getT(), count = (id: string) => accounts.filter((a) => a.platform === id).length;
  const button = (p: Adapter, label: string) => <ConnectButton platform={p.id} name={t(p.name)} label={label} servers={p.servers} form={p.form && { help: p.form.help, open: p.form.open, openLabel: p.form.openLabel, fields: p.form.fields }} />;
  const mine = PLATFORMS.flatMap((p) => accounts.filter((a) => a.platform === p.id)), add = PLATFORMS.filter((p) => p.ready() && count(p.id) < (p.id === "demo" ? 1 : MAX_PER_PLATFORM)).sort((a, b) => Math.min(1, count(a.id)) - Math.min(1, count(b.id))), soon = PLATFORMS.filter((p) => !p.ready() && !count(p.id));
  return <>{mine.length > 0 && <section><ul className="group rows accounts">{mine.map((a) => { const p = platform(a.platform)!, ending = a.expires_at && !(p.tokens?.refresh && (p.tokens.own || a.refresh_enc)) && +new Date(a.expires_at) < Date.now() + 7 * 86400_000;
      return <li key={a.id}><Mark id={p.id} /><div className="name"><strong>{t(p.name)}</strong><span>{a.handle}</span>{(a.reconnect || ending) && <span className="warn">{t(a.reconnect ? "Please connect again" : "Connect again soon")}</span>}</div>
        {p.ready() && (a.reconnect || ending) && button(p, "Reconnect")}<form action={disconnectAccount}><input type="hidden" name="id" value={a.id} /><button className="link" aria-label={`${t("Disconnect")} ${a.handle}`}>{t("Disconnect")}</button></form></li>; })}</ul></section>}
    <section><h2 className="cap">{t("Add an account")}</h2><ul className="group rows accounts">{add.map((p) => { const more = count(p.id) > 0; return <li key={p.id}><Mark id={p.id} /><div className="name"><strong>{t(p.name)}</strong><span>{more && p.auth && !p.auth.picks ? t("First sign in to your other account on {p}.", { p: p.name }) : t(p.note)}</span></div>{button(p, more ? "Add another" : "Connect")}</li>; })}</ul></section>
    {soon.length > 0 && <section><h2 className="cap">{t("Coming soon")}</h2><ul className="group rows accounts">{soon.map((p) => <li key={p.id} className="soon"><Mark id={p.id} /><div className="name"><strong>{t(p.name)}</strong><span>{t(p.note)}</span></div>{owner && <a className="btn small quiet" href={`/setup?open=${p.id}`} aria-label={`Turn on ${p.name}`}>Turn on</a>}</li>)}</ul></section>}</>;
}
