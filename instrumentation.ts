export async function register() {
  // On an always-on server this publishes scheduled posts. Elsewhere, call /api/cron every minute instead.
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.DISABLE_WORKER === "true" || process.env.VERCEL) return;
  const { publishDue } = await import("./lib/posts");
  const { alarmDue, setAlarm } = await import("./lib/alarm");
  const { maintain } = await import("./lib/maintain");
  const { stayAwake } = await import("./lib/awake");
  setInterval(() => stayAwake().catch(() => {}), Number(process.env.AWAKE_MS || 600_000)).unref();
  let running = 0;
  setInterval(async () => {
    if (running >= 3) return; // a slow video must not hold up everyone else
    running++;
    try { if (!(await alarmDue())) return; await publishDue(); await maintain(); await setAlarm(); } catch { console.error("schedule check failed"); } finally { running--; }
  }, Number(process.env.WORKER_MS || 15000)).unref();
}
