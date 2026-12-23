import { disconnectAccount } from "@/app/actions";
import { Mark } from "@/components/mark";
import { ConnectButton } from "@/components/ui";
import type { Account } from "@/lib/accounts";
import { getT } from "@/lib/i18n";
import { PLATFORMS } from "@/lib/platforms";
/** Connected first, then what can be added now, then what is still to come. */
export async function AccountLists({ accounts }: { accounts: Account[] }) {
  const t = await getT(), has = (id: string) => accounts.find((a) => a.platform === id);
  const groups = [["", PLATFORMS.filter((p) => has(p.id))], ["Add an account", PLATFORMS.filter((p) => !has(p.id) && p.ready())], ["Coming soon", PLATFORMS.filter((p) => !has(p.id) && !p.ready())]] as const;
  return <>{groups.map(([title, list]) => list.length > 0 && <section key={title}>{title && <h2 className="cap">{t(title)}</h2>}<ul className="group rows accounts">
    {list.map((p) => { const a = has(p.id), ready = p.ready(), ending = a?.expires_at && !p.tokens?.refresh && +new Date(a.expires_at) < Date.now() + 7 * 86400_000;
      return <li key={p.id} className={a || ready ? "" : "soon"}><Mark id={p.id} /><div className="name"><strong>{t(p.name)}</strong><span>{!a ? t(p.note) : a.reconnect ? t("Please connect again") : ending ? t("Connect again soon") : a.handle}</span></div>
        {ready && (!a || a.reconnect || ending) && <ConnectButton platform={p.id} name={t(p.name)} label={a ? "Reconnect" : "Connect"} servers={p.servers} form={p.form && { help: p.form.help, open: p.form.open, openLabel: p.form.openLabel, fields: p.form.fields }} />}
        {a && <form action={disconnectAccount}><input type="hidden" name="id" value={a.id} /><button className="link">{t("Disconnect")}</button></form>}</li>; })}</ul></section>)}</>;
}
