// Временный замер: сколько единиц лимита стоит каждый вид запроса. Ключи в журнал не попадают.
import "../site/rank.js"; import { unseal } from "./lock.mjs";
const { STALZONE_CLIENT_ID: I, STALZONE_CLIENT_SECRET: S } = process.env, A = "https://eapi.stalzone.com/EU/auction/", sleep = ms => new Promise(r => setTimeout(r, ms));
const P = JSON.parse(unseal(await (await fetch(process.env.PREV_URL)).text())).items.sort((a, b) => b.v - a.v), art = P.filter(i => i.w).map(i => i.id), oth = P.filter(i => !i.w).map(i => i.id);
async function one(path) { const t = Date.now(), r = await fetch(A + path, { headers: { "Client-Id": I, "Client-Secret": S }, signal: AbortSignal.timeout(40000) }).catch(e => null); if (!r) return { s: "x", ms: Date.now() - t }; const b = await r.text(); return { s: r.status, left: +r.headers.get("x-ratelimit-remaining"), reset: +r.headers.get("x-ratelimit-reset"), cf: r.headers.get("cf-cache-status"), age: r.headers.get("age"), ms: Date.now() - t, kb: Math.round(b.length / 1024), at: Date.now() }; }
const lots = (id, l, x = "true") => `${id}/lots?additional=${x}&limit=${l}&offset=0&order=asc&sort=buyout_price`, hist = (id, o, l = 200) => `${id}/history?additional=true&limit=${l}&offset=${o}`;
const N = 24, tests = [["фон", () => []], ["лоты 40 обычные", k => oth.slice(150 + k * N, 150 + (k + 1) * N).map(id => lots(id, 40))], ["лоты 100 арты", () => art.slice(0, N).map(id => lots(id, 100))], ["лоты 200 арты", () => art.slice(N, 2 * N).map(id => lots(id, 200))], ["лоты 20 арты", () => art.slice(2 * N, 3 * N).map(id => lots(id, 20))], ["история 200", k => oth.slice(150 + k * N, 150 + (k + 1) * N).map(id => hist(id, 0))], ["история 200 арты стр.2", () => art.slice(0, N).map(id => hist(id, 200))], ["лоты 100 без additional", () => art.slice(0, N).map(id => lots(id, 100, "false"))]];
let k = 0;
for (const [name, make] of tests) {
  // Окно лимита меняется в :37.8 каждой минуты, начинаем через 4 с после смены.
  const w = (37.756 + 4) * 1000, now = Date.now() % 60000; await sleep(((w - now) % 60000 + 60000) % 60000);
  const id = oth[400 + k], a = await one(lots(id, 1)), t0 = Date.now(), R = await Promise.all(make(k++).map(one)), z = await one(lots(oth[420 + k], 1));
  const ok = R.filter(r => r.s === 200), c = {}; for (const r of R) c[r.s + "/" + r.cf] = (c[r.s + "/" + r.cf] || 0) + 1;
  const same = R.filter(r => r.reset === a.reset), ms = ok.map(r => r.ms).sort((x, y) => x - y);
  console.log(`${name}: до ${a.left}, минимум ${Math.min(...same.map(r => r.left), 999)}, после ${z.left}${z.reset !== a.reset ? " (новое окно)" : ""}, прошло ${Math.round((z.at - a.at) / 1000)} с, запросов ${R.length + 1}, ответы ${JSON.stringify(c)}, мс середина ${ms[ms.length >> 1]} максимум ${ms.at(-1)}, КБ ${Math.round(ok.reduce((s, r) => s + r.kb, 0) / (ok.length || 1))}, остатки ${R.map(r => r.left).sort((x, y) => y - x).join(" ")}`);
}
