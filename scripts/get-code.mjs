// Only for the hosted site: the build fetches the code from the project's own private storage.
// With a normal checkout (GitHub, or your computer) the code is already here and this does nothing.
import { existsSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
if (!existsSync("app/layout.tsx")) {
  const { CODE_FILE, BLOB_READ_WRITE_TOKEN } = process.env;
  const r = await fetch(CODE_FILE, { headers: { Authorization: `Bearer ${BLOB_READ_WRITE_TOKEN}` } });
  if (!r.ok) throw new Error(`Could not get the code: ${r.status}`);
  writeFileSync("/tmp/code.tgz", Buffer.from(await r.arrayBuffer()));
  execFileSync("tar", ["xzf", "/tmp/code.tgz"]);
}
