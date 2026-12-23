import { Shell } from "@/components/shell";
import { APP_NAME, env } from "@/lib/config";
import { loadSettings } from "@/lib/settings";
export default async function Page() { await loadSettings(); return <Shell><article className="legal"><h1>Terms</h1>
  <p className="draft">Draft. Have this checked by a legal professional before opening to the public.</p>
  <p>{APP_NAME} is a free service run by {env("LEGAL_NAME") || "[owner name coming soon]"}. Contact: {env("CONTACT_EMAIL") || "[contact email coming soon]"}.</p>
  <h2>Your part</h2><ul><li>Connect only accounts you own or may manage.</li><li>You are responsible for everything you approve, including text written by an AI.</li><li>Follow the rules of each platform. If you use YouTube, you also agree to the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>.</li><li>No spam, harassment, deception or illegal content.</li></ul>
  <h2>Our part</h2><p>We aim to keep the service running, but we cannot promise that every post goes out on time or that a platform will always work. We may limit or close accounts that are misused.</p>
  <h2>Independence</h2><p>{APP_NAME} is not affiliated with or endorsed by LinkedIn, Instagram, Meta, X, YouTube, Google, Calendly, or any AI company.</p>
</article></Shell>; }
