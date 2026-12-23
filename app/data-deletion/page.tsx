import { Shell } from "@/components/shell";
import { env } from "@/lib/config";
import { loadSettings } from "@/lib/settings";
export default async function Page() { await loadSettings(); return <Shell><article className="legal"><h1>Delete your data</h1>
  <ol><li><a href="/app">Sign in</a>.</li><li>At the bottom of the <a href="/accounts">Accounts</a> page, open <strong>Delete my account</strong>.</li><li>Tick the box and press the button.</li></ol>
  <p>Your account, connections, drafts and history are removed at once. Uploaded files are removed within a few hours. To remove just one platform, press Disconnect beside it.</p>
  <p>Cannot sign in? Write to {env("CONTACT_EMAIL") || "[contact email coming soon]"}.</p></article></Shell>; }
