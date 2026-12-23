/** Reads pasted posts. A table with dates (from Excel, Google Sheets or a CSV file), or plain posts with an empty line between them. */
export type Line = { text: string; when: number | null; bad?: boolean };
function cells(raw: string) {
  const sep = raw.split("\n", 1)[0].includes("\t") ? "\t" : ",", rows: string[][] = [[""]]; let quoted = false;
  for (let i = 0; i < raw.length; i++) { const c = raw[i], row = rows[rows.length - 1];
    if (quoted) { if (c !== '"') row[row.length - 1] += c; else if (raw[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else quoted = false; }
    else if (c === '"' && !row[row.length - 1]) quoted = true; else if (c === sep) row.push(""); else if (c === "\n") rows.push([""]); else row[row.length - 1] += c; }
  return { sep, rows: rows.filter((r) => r.some((x) => x.trim())) };
}
const DAY = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]+(\d{1,2}:\d{2})(?::\d{2})?)?\s*$/, TIME = /^\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*$/;
export function readMany(input: string): Line[] {
  const raw = input.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n"), { sep, rows } = cells(raw);
  if (rows[0] && !DAY.test(rows[0][0]) && rows[1] && DAY.test(rows[1][0])) rows.shift(); // column names
  if (!rows[0] || !DAY.test(rows[0][0])) return raw.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((text) => ({ text, when: null }));
  return rows.map((r) => { const d = DAY.exec(r[0]), alone = d && !d[4] && TIME.test(r[1] ?? ""), text = r.slice(alone ? 2 : 1).join(sep).trim();
    if (!d) return { text: r.join(sep).trim(), when: null, bad: true };
    const [h, m] = (alone ? r[1] : d[4] ?? "09:00").split(":").map(Number), at = new Date(+d[1], +d[2] - 1, +d[3], h, m);
    const real = at.getMonth() === +d[2] - 1 && at.getDate() === +d[3] && h < 24 && m < 60;
    return { text, when: +at, bad: !real || !text || +at < Date.now() }; });
}
