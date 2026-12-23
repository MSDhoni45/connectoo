import { APP_NAME, env } from "./config";
import { call } from "./http";
import { getT } from "./i18n";
/** "Connectoo <hi@site.com>" or just "hi@site.com". */
const from = () => { const m = /^(.*?)<([^>]+)>\s*$/.exec(env("EMAIL_FROM")); return { name: (m?.[1] ?? "").trim() || APP_NAME, email: (m?.[2] ?? env("EMAIL_FROM")).trim() }; };
export const mailReady = () => !!(env("EMAIL_FROM") && (env("BREVO_API_KEY") || env("RESEND_API_KEY")));
async function send(to: string, subject: string, text: string) {
  const f = from();
  if (env("BREVO_API_KEY")) await call("https://api.brevo.com/v3/smtp/email", { headers: { "api-key": env("BREVO_API_KEY") }, json: { sender: f, to: [{ email: to }], subject, textContent: text, htmlContent: `<p style="font:18px/1.5 sans-serif;white-space:pre-line">${text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</p>` }, timeout: 12_000 });
  else await call("https://api.resend.com/emails", { token: env("RESEND_API_KEY"), json: { from: `${f.name} <${f.email}>`, to: [to], subject, text }, timeout: 12_000 });
}
export async function sendCode(to: string, code: string) {
  const t = await getT();
  await send(to, t("{code} is your {name} code", { code, name: APP_NAME }), `${t("{code} is your {name} code", { code, name: APP_NAME })}\n\n${t("It works for 10 minutes. If you did not ask for it, ignore this email.")}`);
}
export const sendTest = () => send(from().email, `${APP_NAME} email works`, "Sign-in codes can now be sent. People only need their email address to sign in.");
