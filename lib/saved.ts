import { newId } from "./auth";
import { q } from "./db";
import { UserError } from "./errors";
/** Account groups and texts people want to use again. */
export type Group = { id: string; name: string; ids: string[] };
export type Words = { id: string; name: string; text: string };
export async function listSaved(userId: string) {
  const rows = await q(`SELECT id, kind, name, value FROM saved WHERE user_id = $1 ORDER BY created_at`, [userId]);
  return { groups: rows.filter((r) => r.kind === "group").map((r) => ({ id: r.id, name: r.name, ids: r.value })) as Group[], texts: rows.filter((r) => r.kind === "text").map((r) => ({ id: r.id, name: r.name, text: r.value })) as Words[] };
}
export async function addSaved(userId: string, i: { kind: string; name: string; text: string; ids: string[] }) {
  const group = i.kind === "group", text = i.text.trim().slice(0, 5000), name = (i.name.trim() || text.split("\n")[0]).slice(0, 40);
  if (!name) throw new UserError(group ? "Give the group a name." : "Write something first.");
  const mine = group ? (await q(`SELECT id FROM accounts WHERE user_id = $1`, [userId])).map((r) => r.id as string).filter((id) => i.ids.includes(id)) : [];
  if (group && !mine.length) throw new UserError("Choose at least one account.");
  if ((await q(`SELECT 1 FROM saved WHERE user_id = $1`, [userId])).length >= 100) throw new UserError("You have saved a lot already. Remove something first.");
  await q(`INSERT INTO saved (id, user_id, kind, name, value) VALUES ($1,$2,$3,$4,$5::jsonb)`, [newId("sav"), userId, group ? "group" : "text", name, JSON.stringify(group ? mine : text)]);
}
export const removeSaved = (userId: string, id: string) => q(`DELETE FROM saved WHERE id = $1 AND user_id = $2`, [id, userId]);
