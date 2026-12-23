import { APP_NAME, env } from "./config";
import { call } from "./http";
export async function sendLoginEmail(to: string, link: string) {
  await call("https://api.resend.com/emails", { token: env("RESEND_API_KEY"), json: { from: env("EMAIL_FROM"), to: [to], subject: `Sign in to ${APP_NAME}`,
    text: `Open this link to sign in to ${APP_NAME}:\n\n${link}\n\nIt works once, for 15 minutes. If you did not ask for it, ignore this email.` } });
}
