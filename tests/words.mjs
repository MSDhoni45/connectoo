// Every text on screen must exist in every language, with the same {values}.
import { readdirSync, readFileSync } from "node:fs";
const files = ["app", "lib", "components"].flatMap((d) => readdirSync(d, { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`));
const keys = new Set(), skip = /^app\/setup|^lib\/settings/;
const str = /"((?:[^"\\]|\\.)*)"/g, add = (s) => { if (/[A-Za-z]{2}/.test(s)) keys.add(JSON.parse(`"${s}"`)); };
for (const f of files) { const s = readFileSync(f, "utf8");
  if (!skip.test(f)) for (const m of s.matchAll(/(?<![\w.$])t\(((?:[^()]|\([^()]*\))*)\)/g)) { if (/^\{|"/.test(m[1])) for (const x of m[1].matchAll(str)) if (!/^(ios|android|mac|private|unlisted|public|signup|signin|reset|you)$/.test(x[1]) || /^"/.test(m[1])) add(x[1]); }
  for (const m of s.matchAll(/(?:UserError|PublishError|msg|new Error)\(([^;]*?)\)/g)) for (const x of m[1].matchAll(str)) if (/ .*\.$/.test(x[1])) add(x[1]);
  for (const m of s.matchAll(/(?:return|error:|\?|:|const add =|change =) "([A-Z][^"]*)"/g)) if (!/^app\/(setup|api\/cron|oauth\/(token|register))|^app\/(privacy|terms|data)|oauth\.ts|mcp/.test(f) && !/^[A-Z]+$/.test(m[1]) && !/^(M\d|Not found|Blocked|Bearer|Text|Saving|Saved)/.test(m[1])) add(m[1]); }
for (const x of ["Post", "Answer comments", "Hide comments", "This post changed since you opened it. Please check it again.","We could not confirm this went out. Check the account before posting again.", "Copy", "Copied", "Posts", "Comments", "Install", "you", "Practice account", "Your personal profile", "Needs a free Business or Creator account", "Your channel", "Booking links and meetings", "Short posts, without links", "Try things out. Nothing goes on the internet."]) keys.add(x);
for (const x of ["published", "post", "Sam", "Hello! This is a practice comment.", "Connect your accounts once. Post, comment and share from the AI app you already use.", "Not used here", "English", "Español", "Português", "Français", "Bahasa Indonesia", "Calendly", "EventType", "YouTube", "Instagram", "LinkedIn"]) keys.delete(x);
if (process.argv[2] === "list") { console.log([...keys].join("\n")); process.exit(); }
let bad = 0; const vars = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
for (const l of ["hi", "es", "pt", "fr", "ar", "id"]) { const d = JSON.parse(readFileSync(`lib/locales/${l}.json`)); for (const k of keys) if (!d[k] || vars(d[k]) !== vars(k)) { bad++; console.error(l, JSON.stringify(k)); } }
console.log(bad ? `${bad} missing` : `ok - ${keys.size} texts in 7 languages`); process.exitCode = bad ? 1 : 0;
