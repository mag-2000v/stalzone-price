// Готовит аккаунт Cloudflare к выкладке воркера: находит аккаунт, создаёт адрес workers.dev и базу D1, если их ещё нет.
// Запускается из .github/workflows/cloudflare.yml. Ключ берётся только из GitHub Secrets.
import { readFile, writeFile, appendFile } from "node:fs/promises";
const T = process.env.CLOUDFLARE_API_TOKEN, API = process.env.CF_API || "https://api.cloudflare.com/client/v4", CFG = process.env.CFG || "wrangler.jsonc", DB = "stalzone-live";
const out = (k, v) => process.env.GITHUB_OUTPUT ? appendFile(process.env.GITHUB_OUTPUT, `${k}=${v}\n`) : console.log(k, v);
const stop = m => { console.log("::error::" + m); process.exit(1); };
if (!T) { console.log("::notice::Секрета CLOUDFLARE_API_TOKEN ещё нет, выкладывать нечего."); await out("ready", 0); process.exit(0); }
async function cf(path, method = "GET", body) {
  const r = await fetch(API + path, { method, headers: { Authorization: "Bearer " + T, "Content-Type": "application/json" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({})); return { ok: r.ok && j.success !== false, status: r.status, result: j.result, err: (j.errors || []).map(e => `${e.code} ${e.message}`).join("; ") };
}
const acc = await cf("/accounts?per_page=50");
if (!acc.ok) stop(`Cloudflare не принял ключ: HTTP ${acc.status} ${acc.err}`);
if (acc.result?.length !== 1) stop(`Ключ должен видеть один аккаунт, а видит ${acc.result?.length ?? 0}.`);
const id = acc.result[0].id;
// Адрес *.workers.dev. У нового аккаунта его нет, поэтому создаём.
let sub = (await cf(`/accounts/${id}/workers/subdomain`)).result?.subdomain;
for (const name of ["mag2000v", "mag2000v-stalzone", "stalzone-" + id.slice(0, 6)]) {
  if (sub) break;
  const r = await cf(`/accounts/${id}/workers/subdomain`, "PUT", { subdomain: name });
  if (r.ok) sub = r.result?.subdomain || name; else console.log(`Адрес ${name} не подошёл: ${r.err}`);
}
if (!sub) stop("Не получилось создать адрес workers.dev.");
const list = await cf(`/accounts/${id}/d1/database?name=${DB}&per_page=50`);
if (!list.ok) stop(`Нет доступа к D1: HTTP ${list.status} ${list.err}`);
let db = list.result?.find(d => d.name === DB)?.uuid;
if (!db) { const r = await cf(`/accounts/${id}/d1/database`, "POST", { name: DB }); if (!r.ok) stop("База D1 не создалась: " + r.err); db = r.result.uuid; console.log("База D1 создана."); }
const cfg = await readFile(CFG, "utf8"), next = cfg.replace(`"database_name": "${DB}"`, `"database_name": "${DB}", "database_id": "${db}"`);
if (next === cfg) stop("В wrangler.jsonc не нашлась база " + DB);
await writeFile(CFG, next);
console.log(`Адрес воркера: https://stalzone-live.${sub}.workers.dev`);
await out("account", id); await out("ready", 1);
