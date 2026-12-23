import { Mark } from "@/components/mark";
import { Shell } from "@/components/shell";
import { CopyBox, KeysForm, OwnerForm } from "@/components/ui";
import { callbackUrl } from "@/lib/accounts";
import { requireUser } from "@/lib/auth";
import { APP_URL, env } from "@/lib/config";
import { platform } from "@/lib/platforms";
import { hasOwner } from "@/lib/settings";
type Guide = { id: string; name: string; prefix: string; open: string; steps: string[]; callbacks: string[]; extra?: Parameters<typeof KeysForm>[0]["fields"] };
export default async function Page() {
  const user = await requireUser("/setup");
  if (!user.is_owner) return <Shell><section className="panel narrow card"><h1>Owner setup</h1>{(await hasOwner()) ? <p>This page is only for the owner of this site.</p> : <><p>Enter the setup code you were given. It works once.</p><OwnerForm /></>}</section></Shell>;
  const guides: Guide[] = [
    { id: "linkedin", name: "LinkedIn", prefix: "LINKEDIN", open: "https://www.linkedin.com/developers/apps/new", callbacks: ["linkedin"], steps: ["Create an app and link it to your LinkedIn company page.", "Under Products, add “Share on LinkedIn” and “Sign In with LinkedIn using OpenID Connect”.", "Under Auth, add the address below as a redirect URL. Copy the Client ID and Client Secret here."] },
    { id: "youtube", name: "Google and YouTube", prefix: "GOOGLE", open: "https://console.cloud.google.com/apis/credentials", callbacks: ["google-login", "youtube"], steps: ["Create a project and enable “YouTube Data API v3”.", `Fill in the consent screen: External, with ${APP_URL}/privacy and ${APP_URL}/terms. Add the scopes openid, email and https://www.googleapis.com/auth/youtube.force-ssl.`, "Create an OAuth client of type Web application, with both addresses below as redirect URIs.", "Add yourself as a test user. For everyone else, Google must verify the app first."],
      extra: [{ key: "YOUTUBE_ENABLED", label: "Show YouTube to people?", choice: [["false", "Not yet, only Google sign-in"], ["true", "Yes"]], value: env("YOUTUBE_ENABLED") || "false" }] },
    { id: "instagram", name: "Instagram", prefix: "INSTAGRAM", open: "https://developers.facebook.com/apps", callbacks: ["instagram"], steps: ["Switch your Instagram to a free Business or Creator account.", "Create an app and add Instagram with “API setup with Instagram login”.", "Add the address below in the business login settings. Copy the Instagram app ID and secret, not the Meta ones.", "Add your own Instagram as a tester. For everyone else, Meta must review the app first."] },
    { id: "threads", name: "Threads", prefix: "THREADS", open: "https://developers.facebook.com/apps", callbacks: ["threads"], steps: ["Create an app with the use case “Access the Threads API”.", "Add the address below as the redirect address. Copy the Threads app ID and secret, not the Meta ones.", "Turn on threads_content_publish, threads_read_replies, threads_manage_replies and threads_manage_insights.", "Add your own Threads account as a tester. For everyone else, Meta must review the app first."] },
    { id: "calendly", name: "Calendly", prefix: "CALENDLY", open: "https://developer.calendly.com", callbacks: ["calendly"], steps: ["Create a Production OAuth app with the address below.", "Choose the scopes users:read, event_types:read, scheduled_events:read and scheduling_links:write.", "Copy the secret straight away. Calendly shows it once."] },
    { id: "x", name: "X (costs you money)", prefix: "X", open: "https://console.x.com", callbacks: ["x"], steps: ["X charges you about $0.015 for each post anyone makes. Set a spending limit there first, and turn off auto-recharge.", "Create an app with user authentication as a Web App, with read and write access and the address below."], extra: [{ key: "X_MONTHLY_POSTS", label: "Most posts in 30 days, for everyone together", value: env("X_MONTHLY_POSTS") || "200" }] },
  ];
  return <Shell at="accounts"><div className="column"><h1>Owner setup</h1><p className="lead">Do one at a time. The moment you save its keys, that platform turns on for everyone.</p>
    {guides.map((g) => { const on = platform(g.id)!.ready(), saved = !!env(`${g.prefix}_CLIENT_SECRET`);
      return <details className="panel" key={g.id}><summary><Mark id={g.id} /><strong>{g.name}</strong><span className="meta">{on ? "On" : saved ? "Keys saved" : "Off"}</span></summary>
        <ol className="can">{g.steps.map((x) => <li key={x}>{x}</li>)}</ol><p><a href={g.open} target="_blank" rel="noreferrer">Open {new URL(g.open).host}</a></p>
        <div className="stack">{g.callbacks.map((c) => <CopyBox key={c} value={callbackUrl(c)} label={`Redirect address for ${c}`} />)}</div>
        <KeysForm saved={saved} fields={[{ key: `${g.prefix}_CLIENT_ID`, label: "Client ID", value: env(`${g.prefix}_CLIENT_ID`) }, { key: `${g.prefix}_CLIENT_SECRET`, label: "Client secret", secret: true }, ...(g.extra ?? [])]} /></details>; })}
    <details className="panel"><summary><strong>Your name on the legal pages</strong></summary><KeysForm saved={false} fields={[{ key: "LEGAL_NAME", label: "Your name or company", value: env("LEGAL_NAME") }, { key: "CONTACT_EMAIL", label: "Public contact email", value: env("CONTACT_EMAIL") }]} /></details>
    <details className="panel"><summary><strong>Sign-in emails (optional)</strong></summary><p>From resend.com, after you verify your own domain there.</p><KeysForm saved={!!env("RESEND_API_KEY")} fields={[{ key: "EMAIL_FROM", label: "Send from, for example Connectoo <hello@yourdomain.com>", value: env("EMAIL_FROM") }, { key: "RESEND_API_KEY", label: "Resend API key", secret: true }]} /></details>
    <section className="panel ask"><h2>Emergency stop</h2><KeysForm saved={false} fields={[{ key: "POSTING_PAUSED", label: "Posting for everyone", choice: [["false", "Running"], ["true", "Stopped"]], value: env("POSTING_PAUSED") || "false" }]} /></section>
  </div></Shell>;
}
