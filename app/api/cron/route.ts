import { timingSafeEqual } from "node:crypto";
import { hash } from "@/lib/auth";
import { publishDue } from "@/lib/posts";
import { alarmDue, setAlarm } from "@/lib/alarm";
import { maintain } from "@/lib/maintain";
export const maxDuration = 800;
export async function GET(req: Request) {
  const key = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  if (!key || !timingSafeEqual(Buffer.from(hash(given)), Buffer.from(hash(`Bearer ${key}`)))) return new Response("Not allowed", { status: 401 });
  if (!(await alarmDue())) return Response.json({ published: 0 });
  const published = await publishDue();
  await maintain();
  await setAlarm();
  return Response.json({ published });
}
