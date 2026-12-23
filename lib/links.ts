/** Works out what a pasted link points to. Used on the screen and again on the server, which has the last word. */
export type Act = "like" | "comment" | "share";
export function readLink(raw: string): { site: "youtube" | "linkedin" | "x" | "bluesky" | "mastodon" | "web"; id: string; url: string } | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port || !/\.[a-z]{2,}$/i.test(u.hostname) || raw.length > 1000) return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, ""), path = u.pathname;
  let id: string | undefined;
  if (host === "youtu.be") id = /^\/([\w-]{11})\/?$/.exec(path)?.[1];
  if (host === "youtube.com") id = path === "/watch" ? /^[\w-]{11}$/.exec(u.searchParams.get("v") ?? "")?.[0] : /^\/(?:shorts|live)\/([\w-]{11})\/?$/.exec(path)?.[1];
  if (id) return { site: "youtube", id, url: `https://www.youtube.com/watch?v=${id}` };
  if (host === "linkedin.com") {
    const m = /urn:li:(activity|share|ugcPost):(\d{10,25})/.exec(decodeURIComponentSafe(path)) ?? (path.startsWith("/posts/") ? /-(activity|share|ugcPost)-(\d{10,25})/.exec(path) : null);
    if (m) return { site: "linkedin", id: `urn:li:${m[1]}:${m[2]}`, url: `https://www.linkedin.com/feed/update/urn:li:${m[1]}:${m[2]}` };
  }
  if (host === "x.com" || host === "twitter.com") {
    const m = /^\/\w+\/status\/(\d{5,25})/.exec(path);
    if (m) return { site: "x", id: m[1], url: `https://x.com/i/status/${m[1]}` };
  }
  if (host === "bsky.app") { const m = /^\/profile\/((?:did:[a-z]+:)?[\w.-]+)\/post\/(\w{5,20})\/?$/.exec(path); if (m) return { site: "bluesky", id: `${m[1]}/${m[2]}`, url: `https://bsky.app${path}` }; }
  if (/^\/@[\w.]+(@[\w.-]+)?\/\d{5,25}\/?$/.test(path)) return { site: "mastodon", id: `https://${u.hostname}${path}`, url: `https://${u.hostname}${path}` };
  return { site: "web", id: u.href, url: u.href };
}
function decodeURIComponentSafe(s: string) { try { return decodeURIComponent(s); } catch { return s; } }
/** Which links each platform can act on. LinkedIn can share any page; the others only their own posts. */
export function fits(platform: string, act: Act, link: string) {
  const l = readLink(link);
  if (!l) return false;
  return platform === "demo" || (platform === "linkedin" && act === "share") || l.site === platform;
}
