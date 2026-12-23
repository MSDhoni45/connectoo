import { lookup } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import type { IncomingMessage } from "node:http";
/** Opens a web link someone's AI app gave us, but never an address inside this server's own network. */
const inside = new BlockList(), outside6 = new BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]] as const) inside.addSubnet(a, n, "ipv4");
for (const [a, n] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) inside.addSubnet(a, n, "ipv6");
outside6.addSubnet("2000::", 3, "ipv6");
export const isPublic = (ip: string) => (isIP(ip) === 4 ? !inside.check(ip, "ipv4") : isIP(ip) === 6 && outside6.check(ip, "ipv6") && !inside.check(ip, "ipv6"));
export function goodLink(raw: string) {
  let u: URL; try { u = new URL(raw); } catch { return null; }
  return u.protocol === "https:" && !u.port && !u.username && !u.password && !isIP(u.hostname.replace(/^\[|\]$/g, "")) && /\.[a-z]{2,}$/i.test(u.hostname) && raw.length <= 2000 ? u : null;
}
export async function openPublic(raw: string, hops = 3): Promise<IncomingMessage> {
  const u = goodLink(raw);
  if (!u) throw new Error("bad link");
  const res = await new Promise<IncomingMessage>((done, fail) => {
    // The address is checked at the moment of connecting, so it cannot change in between.
    const req = request(u, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Connectoo)", Accept: "image/*,video/*" }, signal: AbortSignal.timeout(90_000), agent: false,
      lookup: (host, o, cb) => lookup(host, { ...o, all: true }, (e, list) => { const ok = (list ?? []).filter((x) => isPublic(x.address));
        if (e || !ok.length) return cb(e ?? new Error("private address"), "", 4);
        if (o.all) cb(null, ok); else cb(null, ok[0].address, ok[0].family); }) }, done);
    req.on("error", fail).end();
  });
  if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops > 0) { res.destroy(); return openPublic(new URL(res.headers.location, u).href, hops - 1); }
  if (res.statusCode !== 200) { res.destroy(); throw new Error("not found"); }
  return res;
}
