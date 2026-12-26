// Проверка после выкладки на Cloudflare: лоты одного предмета и то, что карты можно показать на сайте.
import { token } from "./lock.mjs";
const base = process.env.LIVE_URL || "https://stalzone-live.mag2000v.workers.dev/", id = process.argv[2] || "j0gv7";
{
  const r = await fetch(new URL("item", base), { method: "POST", body: JSON.stringify({ t: token, id }) }), j = await r.json().catch(() => ({}));
  if (!r.ok) console.log(`::warning::Лоты: ${r.status} ${j.error || ""}`);
  else { const v = j.lots.map(x => x[0]); console.log(`Лоты ${id}: всего ${j.total}, пришло ${v.length}, без выкупа ${v.filter(x => !x).length}, порядок ${v.every((x, i) => !i || x >= v[i - 1]) ? "верный" : "НЕ по возрастанию"}`); }
}
const mode = await fetch(new URL("mode", base)).then(r => r.json()); console.log("Общий вход:", mode);
for (const p of ["admin/list", "key"]) { const r = await fetch(new URL(p, base), { method: "POST", headers: { origin: "https://mag-2000v.github.io" }, body: "{}" }); console.log(p, "без входа:", r.status); if (r.status !== 401) throw new Error("Сервер входа пускает без входа"); }
for (const m of ["north-zone", "south-zone", "lyubech", "graveyard", "labyrinth"]) { const r = await fetch("https://stalzone.wiki/maps/" + m).catch(e => ({ status: e.message, headers: new Headers })); console.log("Карта", m, r.status, r.url || "", "x-frame-options:", r.headers.get("x-frame-options"), "frame-ancestors:", /frame-ancestors[^;]*/.exec(r.headers.get("content-security-policy") || "")?.[0] || "нет"); }
