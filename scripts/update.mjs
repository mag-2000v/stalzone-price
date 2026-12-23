// Собирает цены аукциона STALZONE из официального API EXBO в site/prices.json.
// Ключи берутся только из переменных окружения (GitHub Secrets), в файлы они не пишутся.
import { readFile, writeFile } from "node:fs/promises";

const REGION = (process.env.REGION || "EU").toUpperCase();
const API = process.env.API_URL || "https://eapi.stalzone.com";
const LISTING = process.env.LISTING_URL || "https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main/global/listing.json";
const OUT = process.env.OUT || "site/prices.json";
const { STALZONE_CLIENT_ID: ID, STALZONE_CLIENT_SECRET: SECRET, PREV_URL } = process.env;
const DAY = 864e5, NOW = Date.now(), PAGE = 200, MAX_PAGES = 3, WORKERS = 3;
const DEADLINE = NOW + 100 * 60e3;

const CATS = { weapon: "Оружие", armor: "Броня", artefact: "Артефакты", attachment: "Обвесы и снаряжение", backpacks: "Обвесы и снаряжение", containers: "Обвесы и снаряжение", device: "Обвесы и снаряжение", weapon_modules: "Обвесы и снаряжение", misc: "Ресурсы", supply: "Еда и медицина", medicine: "Еда и медицина", bullet: "Патроны и гранаты", grenade: "Патроны и гранаты", cosmetics: "Облики", other: "Разное" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const round = n => n > 0 ? Math.max(1, Math.round(n)) : 0;

let prev = JSON.parse(await readFile(OUT, "utf8"));
if (PREV_URL) try {
  const r = await fetch(PREV_URL, { signal: AbortSignal.timeout(20000) });
  if (r.ok) { const live = await r.json(); if (live.items?.length && live.updated > prev.updated) prev = live; }
} catch { console.log("Прошлых цен на сайте пока нет."); }

if (!ID || !SECRET) {
  await writeFile(OUT, JSON.stringify(prev));
  console.log("::warning::Нет ключей STALZONE_CLIENT_ID и STALZONE_CLIENT_SECRET. Сайт работает на старых ценах.");
  process.exit(0);
}

let pausedUntil = 0;
async function api(path) {
  for (let n = 0; n < 8; n++) {
    if (Date.now() > DEADLINE) throw new Error("Не хватило времени на сбор цен");
    while (Date.now() < pausedUntil) await sleep(pausedUntil - Date.now() + 50);
    let r;
    try { r = await fetch(API + path, { headers: { "Client-Id": ID, "Client-Secret": SECRET }, signal: AbortSignal.timeout(30000) }); }
    catch { await sleep(1000 * 2 ** Math.min(n, 5)); continue; }
    if (r.ok) return r.json();
    if (r.status === 401 || r.status === 403) { const e = new Error("API не принял ключи (HTTP " + r.status + ")"); e.fatal = true; throw e; }
    if (r.status !== 429 && r.status < 500) return null;
    const after = Number(r.headers.get("retry-after"));
    const wait = after > 0 ? after * 1000 : Math.min(60000, 2000 * 2 ** n);
    if (r.status === 429) pausedUntil = Math.max(pausedUntil, Date.now() + wait); else await sleep(wait);
  }
  throw new Error("API не отвечает: " + path);
}

async function history(id) {
  const rows = [];
  for (let p = 0; p < MAX_PAGES; p++) {
    const j = await api(`/${REGION}/auction/${id}/history?additional=true&limit=${PAGE}&offset=${p * PAGE}`);
    if (!j?.prices?.length) break;
    for (const x of j.prices) {
      const t = Date.parse(x.time), u = x.price / x.amount;
      if (t > NOW - 14 * DAY && u > 0) rows.push({ t, u, a: x.amount, q: x.additional?.qlt ?? 0, l: x.additional?.ptn ?? 0 });
    }
    if (Date.parse(j.prices.at(-1).time) < NOW - 14 * DAY || (p + 1) * PAGE >= j.total) break;
  }
  return rows;
}

// Если свежих продаж хватает, берём 3 дня, иначе 14 дней.
const price = rows => { const f = rows.filter(r => r.t > NOW - 3 * DAY), s = f.length >= 20 ? f : rows; return [round(median(s.map(r => r.u))), rows.length]; };
function change(rows) {
  const a = rows.filter(r => r.t > NOW - 2 * DAY), b = rows.filter(r => r.t < NOW - 6 * DAY && r.t > NOW - 9 * DAY);
  return a.length > 2 && b.length > 2 ? Math.round((median(a.map(r => r.u)) / median(b.map(r => r.u)) - 1) * 100) : null;
}

async function build(o) {
  const id = o.data.split("/").pop().replace(".json", ""), folder = o.data.split("/")[2], L = o.name?.lines || {};
  const all = await history(id);
  if (!all.length) return { id };
  const art = folder === "artefact", plain = all.filter(r => r.l === 0), base = !art && plain.length ? plain : all;
  const days = Math.max(1, (NOW - Math.min(...all.map(r => r.t))) / DAY);
  const it = { id, k: CATS[folder] || "Разное", ru: L.ru || L.en || id, en: L.en || id, i: o.icon, v: +(all.reduce((s, r) => s + r.a, 0) / days).toFixed(1) };
  if (!art) { [it.p] = price(base); it.c = change(base); return { id, it }; }
  const g = {}; for (const r of all) (g[r.q + "_" + r.l] ??= []).push(r);
  it.w = {}; for (const k in g) it.w[k] = [...price(g[k]), 0];
  const lots = await api(`/${REGION}/auction/${id}/lots?additional=true&limit=${PAGE}&offset=0&order=asc&sort=buyout_price`).catch(e => { if (e.fatal) throw e; return null; });
  for (const x of lots?.lots || []) {
    if (!(x.buyoutPrice > 0)) continue;
    const k = (x.additional?.qlt ?? 0) + "_" + (x.additional?.ptn ?? 0), u = round(x.buyoutPrice / x.amount), w = it.w[k] ??= [0, 0, 0];
    if (!w[2] || u < w[2]) w[2] = u;
  }
  return { id, it };
}

const listing = await (await fetch(LISTING, { signal: AbortSignal.timeout(60000) })).json();
let queue = listing.filter(o => !["PERSONAL_ON_GET", "PERSONAL_DROP_ON_GET"].includes(o.status?.state));
// Предметы без продаж проверяем раз в сутки, чтобы не тратить лимит API.
const dead = new Set(new Date(NOW).getUTCHours() < 2 ? [] : prev.dead || []);
queue = queue.filter(o => !dead.has(o.data.split("/").pop().replace(".json", "")));
const total = queue.length, items = [], failed = [], newDead = new Set(dead);
console.log(`Регион ${REGION}, предметов к проверке: ${total}`);
let fatal = null;
await Promise.all(Array.from({ length: WORKERS }, async () => {
  while (queue.length && !fatal) {
    const o = queue.shift();
    try { const r = await build(o); if (r.it) items.push(r.it); else newDead.add(r.id); }
    catch (e) { if (e.fatal || Date.now() > DEADLINE) fatal = e; else failed.push(o.data); }
  }
}));
if (fatal) { console.error("::error::" + fatal.message); process.exit(1); }
if (failed.length > total * .1 || items.length < 50) { console.error(`::error::Данные неполные: ошибок ${failed.length}, предметов ${items.length}. Старые цены остаются на сайте.`); process.exit(1); }
const have = new Set(items.map(i => i.id));
for (const d of failed) { const old = prev.items.find(i => d.endsWith("/" + i.id + ".json")); if (old && !have.has(old.id)) items.push(old); }
items.sort((a, b) => a.id < b.id ? -1 : 1);
await writeFile(OUT, JSON.stringify({ updated: new Date().toISOString(), region: REGION, source: "api", items, dead: [...newDead] }));
console.log(`Готово: ${items.length} предметов с ценами, ошибок ${failed.length}.`);
