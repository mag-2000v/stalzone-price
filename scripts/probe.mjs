// Временная проба: сколько лотов в минуту успевает отдавать сервер игры при разном числе потоков.
const { STALZONE_CLIENT_ID: ID, STALZONE_CLIENT_SECRET: SECRET } = process.env, API = "https://eapi.stalzone.com/EU/auction/";
if (!ID || !SECRET) process.exit(0);
const P = (await (await fetch("https://mag-2000v.github.io/stalzone-price/prices.json")).json()).items;
const rate = i => i.w ? Object.values(i.w).reduce((s, v) => s + (v.n || 0), 0) / (i.s || 14) : i.v || 0;
for (const m of [0.3, 1, 3, 10]) console.log(`Продаётся от ${m} в день: ${P.filter(i => rate(i) >= m).length} вещей`);
const Q = P.slice().sort((a, b) => rate(b) - rate(a)); let at = 0;
for (const [n, sec] of [[30, 50], [18, 40]]) {
  const T = Date.now(), lat = [], codes = {}; let bytes = 0, left = 999;
  await Promise.all(Array.from({ length: n }, async () => { while (Date.now() - T < sec * 1e3) {
    const i = Q[at++ % Q.length], t = Date.now();
    try { const r = await fetch(`${API}${i.id}/lots?additional=true&limit=${i.w ? 100 : 40}&offset=0&order=asc&sort=buyout_price`, { headers: { "Client-Id": ID, "Client-Secret": SECRET }, signal: AbortSignal.timeout(30000) }); bytes += (await r.text()).length; codes[r.status] = (codes[r.status] || 0) + 1; left = Math.min(left, +(r.headers.get("x-ratelimit-remaining") ?? 999)); if (r.status === 429) return; }
    catch (e) { codes[e.name] = (codes[e.name] || 0) + 1; }
    lat.push(Date.now() - t);
  } }));
  const s = (Date.now() - T) / 1e3; lat.sort((a, b) => a - b);
  console.log(`${n} потоков: ${lat.length} запросов за ${s.toFixed(0)} с = ${Math.round(lat.length / s * 60)} в минуту, медиана ${lat[lat.length >> 1]} мс, 90% до ${lat[Math.floor(lat.length * .9)]} мс, ответы ${JSON.stringify(codes)}, минимум остатка ${left}, в среднем ${Math.round(bytes / lat.length)} байт`);
}
