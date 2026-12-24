// Проба: как часто сервер игры на самом деле обновляет лоты и историю. Ключи берутся из GitHub Secrets и в журнал не пишутся.
const { STALZONE_CLIENT_ID: ID, STALZONE_CLIENT_SECRET: SECRET } = process.env, API = "https://eapi.stalzone.com/EU/auction/";
import { createHash } from "node:crypto";
if (!ID || !SECRET) process.exit(0);
const w = (await (await fetch("https://mag-2000v.github.io/stalzone-price/watch.json")).json()).items.slice(0, 3);
const T0 = Date.now(), urls = w.map(([id, art]) => [id + " лоты", `${id}/lots?additional=true&limit=${art ? 100 : 40}&offset=0&order=asc&sort=buyout_price`]).concat([[w[0][0] + " история", `${w[0][0]}/history?additional=true&limit=20&offset=0`]]);
for (let n = 0; n < 16; n++) {
  await Promise.all(urls.map(async ([name, u]) => {
    const t = Date.now(), r = await fetch(API + u, { headers: { "Client-Id": ID, "Client-Secret": SECRET } }).catch(e => ({ status: e.name, headers: new Headers(), text: async () => "" })), b = await r.text();
    console.log(`${String(Math.round((t - T0) / 1000)).padStart(4)} с | ${name} | HTTP ${r.status} | ${Date.now() - t} мс | ${r.headers.get("cf-cache-status")} | age ${r.headers.get("age")} | осталось ${r.headers.get("x-ratelimit-remaining")} | ${createHash("sha1").update(b).digest("hex").slice(0, 6)} | ${b.length}`);
  }));
  await new Promise(r => setTimeout(r, 15000));
}
