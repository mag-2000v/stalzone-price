// Проверка после выкладки на Cloudflare: лоты одного предмета и то, что карты можно показать на сайте.
import { token } from "./lock.mjs";
const base = process.env.LIVE_URL || "https://stalzone-live.mag2000v.workers.dev/", id = process.argv[2] || "j0gv7";
{
  const r = await fetch(new URL("item", base), { method: "POST", body: JSON.stringify({ t: token, id }) }), j = await r.json().catch(() => ({}));
  if (!r.ok) console.log(`::warning::Лоты: ${r.status} ${j.error || ""}`);
  else { const v = j.lots.map(x => x[0]); console.log(`Лоты ${id}: всего ${j.total}, пришло ${v.length}, без выкупа ${v.filter(x => !x).length}, порядок ${v.every((x, i) => !i || x >= v[i - 1]) ? "верный" : "НЕ по возрастанию"}`); }
}
const mode = await fetch(new URL("mode", base)).then(r => r.json()); console.log("Общий вход:", mode);
const w = await fetch(new URL("when", base)).then(r => r.json()), iso = t => t ? new Date(t).toISOString().slice(5, 19) : "нет"; console.log("Выброс: прошлый", iso(w.s), "–", iso(w.e), "идёт", iso(w.c), "следующий", iso(w.from), "–", iso(w.to), "бури", (w.storms || []).map(x => x.map(iso).join("–")).join(", "), "ключ уведомлений", w.pk?.length);
console.log("Кланы и игроки в снимке:", (await fetch(new URL("status", base)).then(r => r.json())).folk);
const SITE = "https://mag-2000v.github.io", ADM = "https://stalzone-admin.mag2000v.workers.dev";
for (const [p, origin, want] of [["admin/list", ADM, 401], ["admin/list", SITE, 403], ["key", SITE, 401], ["key", ADM, 403], ["register", SITE, 400], ["register", ADM, 403], ["wait", SITE, 401], ["admin/approve", ADM, 401], ["admin/approve", SITE, 403], ["push", SITE, 401], ["player", SITE, 401], ["clans", SITE, 401], ["clans", ADM, 403]]) { const r = await fetch(new URL(p, base), { method: "POST", headers: { origin }, body: "{}" }); console.log(p, "с", origin, "без входа:", r.status); if (r.status !== want) throw new Error("Сервер входа ответил не так, как надо"); }
for (const f of ["", "admin.js", "qr.js", "manifest.webmanifest", "sw.js", "fonts/golos-cyrillic.woff2"]) { const r = await fetch(ADM + "/" + f).catch(e => ({ status: e.message, headers: new Headers })); console.log("«Доступы» /" + f, r.status, r.headers.get("content-type"), "рамка:", r.headers.get("x-frame-options")); }
for (const m of ["north-zone", "south-zone", "lyubech", "graveyard", "labyrinth"]) { const r = await fetch("https://stalzone.wiki/maps/" + m).catch(e => ({ status: e.message, headers: new Headers })); console.log("Карта", m, r.status, r.url || "", "x-frame-options:", r.headers.get("x-frame-options"), "frame-ancestors:", /frame-ancestors[^;]*/.exec(r.headers.get("content-security-policy") || "")?.[0] || "нет"); }
