// Собирает цены аукциона STALZONE из официального API EXBO в site/prices.json.
// Ключи берутся только из переменных окружения (GitHub Secrets), в файлы они не пишутся.
import { readFile, writeFile } from "node:fs/promises";
import { fit } from "./fit.mjs";
import { token, seal, unseal } from "./lock.mjs";
import { trusted } from "../cloudflare/src/index.js";

const REGION = (process.env.REGION || "EU").toUpperCase();
const API = process.env.API_URL || "https://eapi.stalzone.com";
const LISTING = process.env.LISTING_URL || "https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main/global/listing.json";
const OUT = process.env.OUT || "site/prices.json", MODS_OUT = process.env.MODS_OUT || "site/mods.json";
// Предметы, которых нет в базе EXBO, но которые продают на аукционе (протоартефакт, подарки и другие).
const EXTRA = JSON.parse(await readFile(new URL("../data/extra.json", import.meta.url), "utf8"));
const MODULE = "1pyq";
// Сколько страниц по 200 продаж можно догонять за раз и сколько продаж хранить. У остальных 4 страницы и 1500 продаж, у артефактов 3000.
const PAGES = { "1pyq": 8, dm6l2: 12, "9yow": 8 }, DEPTH = { "1pyq": 5000, dm6l2: 5000, "9yow": 4000 };
const { STALZONE_CLIENT_ID: ID, STALZONE_CLIENT_SECRET: SECRET, PREV_URL } = process.env;
const DAY = 864e5, NOW = Date.now(), PAGE = 200, WORKERS = +(process.env.WORKERS || 32);
const DEADLINE = NOW + 100 * 60e3;
// После этого времени новые предметы не начинаем: у остальных остаются прошлые цены.
const SOFT = NOW + +(process.env.SOFT_MIN || 25) * 60e3;
// Сервер отвечает по 5–12 секунд, поэтому спрашиваем в много потоков. Лимит API 400 единиц в минуту на ключ, но каждый запрос
// стоит 2 (замер 25.12.2026), то есть всего 200 запросов. Из них 146 нужны воркерам Cloudflare, сбору остаётся около 45.
const GAP = +(process.env.GAP_MS || 700);
// Как часто обновляем полную цену: от 10 продаж в день раз в час, от 1 до 10 раз в 2 часа, реже раз в 6 часов. Цена считается по трём дням продаж,
// поэтому за час почти не меняется, а лоты ходовых вещей всё это время проверяют воркеры.
// Хеш делит вещи поровну между запусками, чтобы все запуски были одинаковой длины.
const HALF = 30 * 60e3, RUN = Math.round(NOW / HALF), tier = v => v < 1 ? 12 : v < 10 ? 4 : 2;
const hash = id => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const isLate = i => !!i?.at && NOW - i.at > (tier(i.v) + .7) * HALF;
const canWait = i => !!i?.at && !isLate(i) && (RUN + hash(i.id)) % tier(i.v) !== 0;

const CATS = { weapon: "Оружие", armor: "Броня", artefact: "Артефакты", attachment: "Обвесы и снаряжение", backpacks: "Обвесы и снаряжение", containers: "Обвесы и снаряжение", device: "Обвесы и снаряжение", weapon_modules: "Обвесы и снаряжение", misc: "Ресурсы", supply: "Еда и медицина", medicine: "Еда и медицина", bullet: "Патроны и гранаты", grenade: "Патроны и гранаты", cosmetics: "Облики", other: "Разное" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const round = n => n > 0 ? Math.max(1, Math.round(n)) : 0;

// Оставляет расчёт модулей, который уже есть на сайте.
async function keepMods() {
  if (PREV_URL) try { const r = await fetch(PREV_URL.replace("prices.json", "mods.json"), { signal: AbortSignal.timeout(20000) }); if (r.ok) { const live = JSON.parse(unseal(await r.text())); if (live.base && live.updated > JSON.parse(await readFile(MODS_OUT, "utf8")).updated) await writeFile(MODS_OUT, JSON.stringify(live)); } } catch {}
}
let prev = JSON.parse(await readFile(OUT, "utf8"));
if (PREV_URL) try {
  const r = await fetch(PREV_URL, { signal: AbortSignal.timeout(20000) });
  if (r.ok) { const live = JSON.parse(unseal(await r.text())); if (live.items?.length && live.updated > prev.updated) prev = live; }
} catch (e) { console.log(`::warning::Прошлые цены с сайта не прочитались: ${e.message}`); }

if (!ID || !SECRET) {
  await writeFile(OUT, JSON.stringify(prev));
  console.log("::warning::Нет ключей STALZONE_CLIENT_ID и STALZONE_CLIENT_SECRET. Сайт работает на старых ценах.");
  process.exit(0);
}

// После правки кода сайт выкладываем сразу, с ценами, которые уже на нём стоят, если им меньше часа.
if (process.env.QUICK === "1" && prev.source === "api" && NOW - Date.parse(prev.updated) < 36e5) {
  await writeFile(OUT, JSON.stringify(prev)); await keepMods();
  console.log(`Правка кода: цены от ${prev.updated} остаются, предметов ${prev.items.length}.`);
  process.exit(0);
}

let pausedUntil = 0, slot = 0, calls = 0, limited = 0, busy = 0, doneItems = 0;
// Что отвечает сервер: сколько раз какой код или какая ошибка сети. Ключи в журнал не попадают.
// Сколько из общего лимита взял этот сбор (история + лоты) и сколько осталось к концу каждой минуты: видно, хватает ли ключа на всех.
const mins = new Map(), minute = (reset, lots, left) => { const m = mins.get(reset) || [0, 0, 400]; m[lots ? 1 : 0]++; m[2] = Math.min(m[2], left); mins.set(reset, m); };
const seen = {}, note = k => { seen[k] = (seen[k] || 0) + 1; };
const status = () => `${doneItems} предметов, запросов ${calls}, в среднем ${calls ? Math.round(busy / calls) : 0} мс, ответы ${JSON.stringify(seen)}, прошло ${Math.round((Date.now() - NOW) / 1000)} с.`;
// Сколько ждать до сброса лимита: сервер может прислать время в мс, в секундах или число оставшихся секунд.
const untilReset = v => { v = Number(v); if (!(v > 0)) return 0; const ms = v > 1e12 ? v - Date.now() : v > 1e9 ? v * 1000 - Date.now() : v * 1000; return Math.min(Math.max(ms, 0), 120e3); };
let shown = false; const lag = { history: [0, 0], lots: [0, 0] };
async function api(path) {
  for (let n = 0; n < 8; n++) {
    if (Date.now() > DEADLINE) throw new Error("Не хватило времени на сбор цен");
    while (Date.now() < pausedUntil) await sleep(pausedUntil - Date.now() + 50);
    slot = Math.max(slot + GAP, Date.now()); await sleep(slot - Date.now()); calls++;
    let r; const t0 = Date.now();
    try { r = await fetch(API + path, { headers: { "Client-Id": ID, "Client-Secret": SECRET }, signal: AbortSignal.timeout(30000) }); }
    catch (e) { busy += Date.now() - t0; note("сеть " + (e.cause?.code || e.name)); await sleep(1000 * 2 ** Math.min(n, 5)); continue; }
    busy += Date.now() - t0; note(r.status); { const g = lag[path.includes("/lots?") ? "lots" : "history"]; g[0]++; g[1] += Date.now() - t0; }
    const left = r.headers.get("x-ratelimit-remaining"), reset = untilReset(r.headers.get("x-ratelimit-reset"));
    if (reset && left !== null) minute(Math.round((Date.now() + reset) / 1000), path.includes("/lots?"), r.status === 429 ? 0 : +left);
    if (!shown) { shown = true; console.log(`Первый ответ сервера: HTTP ${r.status}, ${JSON.stringify(Object.fromEntries([...r.headers].filter(([k]) => /limit|retry|^server$|cache|^age$/i.test(k))))}`); }
    if (r.ok) {
      // Оставляем запас воркерам Cloudflare: им нужно до 292 единиц в минуту, живые лоты важнее полного сбора.
      if (left !== null && reset && +left < 25 + 290 * Math.min(1, reset / 60e3)) pausedUntil = Math.max(pausedUntil, Date.now() + Math.min(reset, 4000));
      const j = await r.json(), hit = /^(HIT|STALE|UPDATING)$/.test(r.headers.get("cf-cache-status") || ""); if (hit) note("из кэша");
      return hit && j ? Object.assign(j, { cached: Number(r.headers.get("age")) || 0 }) : j;
    }
    if (r.status === 401 || r.status === 403) { const e = new Error("API не принял ключи (HTTP " + r.status + ")"); e.fatal = true; throw e; }
    if (r.status !== 429 && r.status < 500) return null;
    const after = Number(r.headers.get("retry-after"));
    const wait = after > 0 ? after * 1000 : r.status === 429 && reset ? reset + 500 : Math.min(60000, 2000 * 2 ** n);
    if (r.status === 429) limited++;
    if (r.status === 429) pausedUntil = Math.max(pausedUntil, Date.now() + wait); else await sleep(wait);
  }
  throw new Error("API не отвечает: " + path);
}

// Плюсы модуля лежат в additional.attributes: type 0 второй плюс, 1 минус, 2 главный плюс.
const known = new Set(globalThis.MODS.map(m => m[0]));
function plus(x) {
  const L = Array.isArray(x.additional?.attributes) ? x.additional.attributes : [], by = t => L.find(a => (a?.type ?? 0) === t), a = by(0), d = by(1), c = by(2);
  return a && d && c && [a, d, c].every(v => known.has(v.definitionId)) ? { a: a.definitionId, d: d.definitionId, c: c.definitionId, qc: c.quality ?? 0 } : null;
}
// Продажи за две недели храним между запусками (ROWS_FILE, кэш GitHub Actions) и каждый раз добираем только новые.
// Зачем: Cloudflare перед сервером игры 30 секунд отдаёт один и тот же ответ на любой offset, limit и sort. Поэтому следующую
// страницу того же предмета берём, только когда старый ответ истёк, иначе одни и те же продажи посчитались бы несколько раз.
const ROWS_FILE = process.env.ROWS_FILE || "", STALE = +(process.env.STALE_MS || 31e3), stored = new Map(), cut = NOW - 14 * DAY;
// back: сколько дополнительных страниц вглубь можно взять за весь сбор, пока история не заполнена.
let back = +(process.env.BACK_PAGES || 300), deep = 0, gaps = 0, waited = 0;
if (ROWS_FILE) try { const j = JSON.parse(unseal(await readFile(ROWS_FILE, "utf8"))); if (j.region === REGION && j.v === 1) for (const id in j.items) stored.set(id, j.items[id]); console.log(`Прошлые продажи: предметов ${stored.size}, от ${j.updated}.`); } catch (e) { console.log(`Прошлых продаж нет (${e.code || e.message}), собираю заново.`); }
// Строка: [время в секундах, цена за всё, штук, качество, заточка, плюсы модуля]. Новые сверху.
const toRow = (x, id) => { const m = id === MODULE ? plus(x) : null; return [Math.round(Date.parse(x.time) / 1000), x.price, x.amount, x.additional?.qlt ?? 0, x.additional?.ptn ?? 0, ...(m ? [[m.a, m.d, m.c, m.qc]] : [])]; };
// Соединяет две соседние выгрузки. Продажи на стыке, в ту же секунду, считаем один раз.
function join(newer, older) {
  if (!newer.length) return older; if (!older.length) return newer;
  const edge = older[0][0], count = {}, key = r => r.slice(0, 5).join(), top = newer.filter(r => r[0] > edge), same = newer.filter(r => r[0] === edge);
  for (const r of older) { if (r[0] !== edge) break; count[key(r)] = (count[key(r)] || 0) + 1; }
  return [...top, ...same.filter(r => !(count[key(r)] > 0 && count[key(r)]--)), ...older];
}
const rowsOf = (j, id) => (j?.prices || []).filter(x => x.price > 0 && x.amount > 0).map(x => toRow(x, id));
// Страница продолжает наши продажи без дыры: начинается не позже последней из них и заканчивается не раньше.
const follows = (got, last) => got.length > 0 && got[0][0] >= last && got.at(-1)[0] <= last;
// Ответ из памяти Cloudflare мог остаться от чужого запроса с другим offset. Если он нам подходит (fits), берём его, иначе ждём, пока истечёт.
// enough: на что согласны, если за все попытки ничего лучше не пришло.
async function page(id, offset, fits, tries = 3, enough = null) {
  for (let n = 1; ; n++) {
    const j = await api(`/${REGION}/auction/${id}/history?additional=true&limit=${PAGE}&offset=${offset}`);
    if (!j || j.cached === undefined || fits(rowsOf(j, id), j)) return j;
    if (n >= tries) return enough?.(rowsOf(j, id), j) ? j : null; waited++; await sleep(Math.max(1000, STALE - j.cached * 1000));
  }
}
const depthOf = (id, folder) => DEPTH[id] || (folder === "artefact" ? 3000 : 1500), asked = new Map(), shallow = [];
async function history(id, folder) {
  const depth = depthOf(id, folder), [wasFull = 0, was = []] = stored.get(id) || [], old = was.filter(r => r[0] * 1000 > cut), out = [];
  let rows = [], total = 0, linked = !old.length, end = false;
  // Новые продажи: идём от свежих к старым, пока не дойдём до тех, что уже есть.
  for (let p = 0; p < (PAGES[id] || 4) && !end; p++) {
    if (p) await sleep(STALE);
    const last = rows.at(-1)?.[0], j = await page(id, Math.max(0, rows.length - (p ? 5 : 0)), (g, j) => p ? follows(g, last) : !old.length ? g.length >= Math.min(100, j.total ?? 0) : follows(g, old[0][0]) || (g.length >= 100 && g[0][0] >= old[0][0]), p ? 3 : 4, p || old.length ? null : (g, j) => g.length >= Math.min(20, j.total ?? 0));
    if (!j) { if (p) break; if (!old.length) throw new Error("Продажи не пришли: " + id); rows = old; linked = true; break; }
    const got = rowsOf(j, id); total = j.total ?? 0;
    if (p && !follows(got, last)) break; // между страницами дыра
    rows = p ? join(rows, got.filter(r => r[0] <= last)) : got;
    end = !got.length || got.at(-1)[0] * 1000 < cut || rows.length >= total;
    if (old.length && rows.length && rows.at(-1)[0] <= old[0][0]) { rows = join(rows, old); linked = true; break; }
    if (!old.length) break;
  }
  if (!linked && !end) gaps++; // продаж было больше, чем успели догнать: старую часть отбрасываем, чтобы не считать дыру за тишину
  const full = end || (total > 0 && rows.length >= total) || (linked && !!old.length && !!wasFull);
  rows = rows.filter(r => r[0] * 1000 > cut).slice(0, depth); stored.set(id, [full ? 1 : 0, rows]); asked.set(id, Date.now());
  if (!full && rows.length && rows.length < depth) shallow.push([id, depth]);
  for (const [t, price, a, q, l, m] of rows) out.push({ t: t * 1000, u: price / a, a, q, l, m: m ? { a: m[0], d: m[1], c: m[2], qc: m[3] } : null });
  out.full = full; // true, если выгрузка дошла до начала двух недель
  return out;
}
// Когда все цены собраны, в оставшееся время достраиваем историю вглубь, по странице за круг. Пригодится следующему сбору.
async function deeper(until) {
  let list = shallow.splice(0);
  while (list.length && back > 0 && Date.now() < until) {
    const next = [];
    await Promise.all(Array.from({ length: 16 }, async () => {
      while (list.length && back > 0 && Date.now() < until) {
        const [id, depth, miss = 0] = list.shift(), rows = stored.get(id)[1], last = rows.at(-1)[0];
        await sleep(Math.max(0, asked.get(id) + STALE - Date.now())); if (Date.now() > until) return;
        const j = await page(id, Math.max(0, rows.length - 10), g => follows(g, last), 1).catch(() => null), got = rowsOf(j, id); asked.set(id, Date.now());
        if (!j || (got.length && !follows(got, last))) { if (miss < 3) next.push([id, depth, miss + 1]); continue; }
        back--; deep++;
        const all = got.length ? join(rows, got.filter(r => r[0] <= last)) : rows, full = !got.length || got.at(-1)[0] * 1000 < cut || all.length >= j.total;
        stored.set(id, [full ? 1 : 0, all.filter(r => r[0] * 1000 > cut).slice(0, depth)]);
        if (!full && all.length < depth) next.push([id, depth]);
      }
    }));
    list = next;
  }
}

// История по дням: медиана и число продаж за каждый из последних HD дней (UTC). Старые дни берём из прошлого файла.
const HD = 30, D0 = Math.floor(NOW / DAY), PREV_D0 = Math.floor(Date.parse(prev.updated) / DAY);
const prevItems = new Map((prev.items || []).map(i => [i.id, i]));
function daily(rows, old) {
  const by = {}; for (const r of rows) (by[Math.floor(r.t / DAY)] ??= []).push(r.u);
  const first = Math.min(...rows.map(r => r.t)), h = [], m = [];
  for (let d = D0 - HD + 1; d <= D0; d++) {
    // Самый ранний день в выгрузке бывает неполным, поэтому для него старое значение важнее.
    const i = d - PREV_D0 + HD - 1, was = old?.h?.[i] || 0, wasN = old?.m?.[i] || 0, a = by[d] || [];
    const keep = was && (!a.length || (d * DAY < first && wasN > a.length));
    h.push(keep ? was : round(median(a))); m.push(keep ? wasN : a.length);
  }
  return h.some(Boolean) ? { h, m } : {};
}
// Вещь, которую в этот раз не обновляли: если наступил новый день, сдвигаем её историю, чтобы графики не съехали.
function aged(it) {
  const n = Math.min(HD, D0 - PREV_D0); if (n < 1) return it;
  for (const o of it.w ? Object.values(it.w) : [it]) for (const k of ["h", "m"]) if (o[k]) o[k] = [...o[k].slice(n), ...Array(n).fill(0)];
  return it;
}
// Разброс внутри дня: насколько каждая продажа отличалась от медианы соседних суток, в процентах.
// Так рост или падение рынка за две недели не выглядит как возможность для перекупа.
const QS = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95];
function spread(rows) {
  if (rows.length < 12) return null;
  if (rows.length > 700) { const k = rows.length / 700; rows = Array.from({ length: 700 }, (_, i) => rows[Math.floor(i * k)]); } // хватает выборки, иначе считать слишком долго
  const r = rows.map(x => { const near = rows.filter(y => Math.abs(y.t - x.t) <= DAY); return near.length < 4 ? null : x.u / median(near.map(y => y.u)); }).filter(Boolean).sort((a, b) => a - b);
  return r.length < 12 ? null : QS.map(q => Math.round(r[Math.min(r.length - 1, Math.round(q / 100 * (r.length - 1)))] * 100));
}
// Часы продаж по всему рынку: берём только целые сутки, которые выгрузка покрыла полностью.
const hours = Array.from({ length: 24 }, () => 0);
function countHours(rows) {
  const from = Math.max(D0 - 7, Math.floor(Math.min(...rows.map(r => r.t)) / DAY) + 1);
  for (const r of rows) { const d = Math.floor(r.t / DAY); if (d >= from && d < D0) hours[new Date(r.t).getUTCHours()]++; }
}

// Если свежих продаж хватает, берём 3 дня, иначе 14 дней.
const price = rows => { const f = rows.filter(r => r.t > NOW - 3 * DAY), s = f.length >= 20 ? f : rows; return [round(median(s.map(r => r.u))), rows.length]; };
function change(rows) {
  const a = rows.filter(r => r.t > NOW - 2 * DAY), b = rows.filter(r => r.t < NOW - 6 * DAY && r.t > NOW - 9 * DAY);
  return a.length > 2 && b.length > 2 ? Math.round((median(a.map(r => r.u)) / median(b.map(r => r.u)) - 1) * 100) : null;
}

// Лоты ходовых вещей всё время проверяют воркеры Cloudflare. Берём их готовые данные, если им меньше 5 минут и там все лоты,
// чтобы не спрашивать сервер игры дважды.
const LIVE = process.env.LIVE_URL, liveCache = { at: 0, items: {}, used: 0, ages: [] };
async function liveLots(id, art) {
  if (!LIVE) return null;
  if (Date.now() - liveCache.at > 6e4) {
    liveCache.at = Date.now();
    try { const j = await (await fetch(LIVE, { ...(token && { method: "POST", body: token }), signal: AbortSignal.timeout(15000) })).json(); for (const p of j.parts || []) for (const k in p.items) if (!(liveCache.items[k]?.t >= p.items[k].t)) liveCache.items[k] = p.items[k]; } catch {}
    const T = Object.values(liveCache.items).map(x => (Date.now() - x.t) / 1000).sort((a, b) => a - b); if (T.length) liveCache.ages.push([T[T.length >> 1], T[Math.floor(T.length * .95)], T.at(-1), T.length]);
  }
  const x = liveCache.items[id], keys = Object.keys(x?.b || {});
  if (!x?.f || Date.now() - x.t > 3e5 || keys.some(k => k.includes("_") !== art)) return null;
  liveCache.used++; return keys.map(k => ({ u: x.b[k], q: +k.split("_")[0] || 0, l: +k.split("_")[1] || 0 }));
}
async function lotsOf(id, art) {
  const ready = await liveLots(id, art); if (ready) return ready;
  let j; for (let n = 0; n < 3; n++) { j = await api(`/${REGION}/auction/${id}/lots?additional=true&limit=${PAGE}&offset=0&order=asc&sort=buyout_price`).catch(e => { if (e.fatal) throw e; return null; }); if (!j || trusted(j)) break; await sleep(STALE); }
  return (j?.lots || []).filter(x => x.buyoutPrice > 0).map(x => ({ u: round(x.buyoutPrice / x.amount), q: x.additional?.qlt ?? 0, l: x.additional?.ptn ?? 0 }));
}

async function build(o) {
  const id = o.data.split("/").pop().replace(".json", ""), folder = o.data.split("/")[2], L = o.name?.lines || {};
  const was = prevItems.get(id);
  if (canWait(was)) return { id, it: aged(was) };
  const all = await history(id, folder);
  if (!all.length) return { id };
  // По качеству делим артефакты, а ещё модули, ядра и всё остальное, где в продажах есть качество (кроме оружия и брони).
  const art = folder === "artefact" || (!["weapon", "armor"].includes(folder) && all.some(r => r.q > 0)), plain = all.filter(r => r.l === 0), base = !art && plain.length ? plain : all;
  // За сколько дней эти продажи: при полной выгрузке 14, иначе от самой старой продажи до сейчас.
  const age = (NOW - Math.min(...all.map(r => r.t))) / DAY, days = all.full && all.length < 30 ? 14 : Math.max(.05, age);
  const it = { id, at: NOW, k: CATS[folder] || "Разное", ru: L.ru || L.en || id, en: L.en || id, i: o.icon, v: +(all.reduce((s, r) => s + r.a, 0) / days).toFixed(1), ...(days < 13 && { s: +days.toFixed(2) }) };
  const old = prevItems.get(id), lots = await lotsOf(id, art);
  countHours(all);
  if (id === MODULE) modDays = +days.toFixed(1);
  if (id === MODULE) modRows = all.filter(r => r.m && r.q < 6).map(r => ({ g: REGION, s: "sale", q: r.q, p: r.u, ...r.m }));
  if (!art) {
    [it.p, it.n] = price(base); it.c = change(base); it.b = 0;
    for (const x of lots) if (x.l === 0 && (!it.b || x.u < it.b)) it.b = x.u;
    Object.assign(it, daily(base, old)); it.q = spread(base);
    return { id, it };
  }
  // Вариант артефакта: ключ "качество_заточка", внутри p цена, n продаж за 14 дней, b самый дешёвый лот, h и m история, q разброс.
  const g = {}; for (const r of all) (g[r.q + "_" + r.l] ??= []).push(r);
  it.w = {};
  for (const k in g) { const [p, n] = price(g[k]); it.w[k] = { p, n, b: 0, ...daily(g[k], old?.w?.[k]), q: spread(g[k]) }; }
  for (const x of lots) { const w = it.w[x.q + "_" + x.l] ??= { p: 0, n: 0, b: 0 }; if (!w.b || x.u < w.b) w.b = x.u; }
  return { id, it };
}

// Список предметов игры. GitHub иногда отвечает страницей ошибки, поэтому пробуем несколько раз,
// а если не вышло, проверяем то, что уже есть на сайте.
async function getListing() {
  for (let n = 0; n < 5; n++) {
    try {
      const r = await fetch(LISTING, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json(); if (Array.isArray(j) && j.length > 500) return j; throw new Error("список пустой");
    } catch (e) { console.log(`Список предметов не загрузился (${e.message}), попытка ${n + 1} из 5.`); if (n < 4) await sleep(+(process.env.LIST_WAIT || 5000) * 2 ** n); }
  }
  console.log("::warning::Список предметов не загрузился, обновляю только то, что уже есть на сайте.");
  return prev.items.map(i => ({ data: `/items/${i.i?.split("/")[2] || "other"}/${i.id}.json`, icon: i.i, name: { lines: { ru: i.ru, en: i.en || i.ru } } }));
}
const listing = await getListing();
{ const have = new Set(listing.map(o => o.data.split("/").pop().replace(".json", "")));
  for (const [id, ru, en] of [...EXTRA.sold, ...EXTRA.maybe]) if (!have.has(id)) listing.push({ data: `/items/other/${id}.json`, icon: `/icons/other/x/${id}.png`, name: { lines: { ru, en: en || ru } } }); }
let modRows = [], modDays = 14;
let queue = listing.filter(o => !["PERSONAL_ON_GET", "PERSONAL_DROP_ON_GET"].includes(o.status?.state));
// Предметы без продаж проверяем раз в сутки, чтобы не тратить лимит API.
const dead = new Set(new Date(NOW).getUTCHours() < 1 ? [] : prev.dead || []);
queue = queue.filter(o => !dead.has(o.data.split("/").pop().replace(".json", "")));
// Сначала то, что давно ждёт, затем то, что чаще продаётся: если времени не хватит, главные цены всё равно будут свежими.
const last = o => prevItems.get(o.data.split("/").pop().replace(".json", ""));
queue.sort((a, b) => isLate(last(b)) - isLate(last(a)) || (last(b)?.v || 0) - (last(a)?.v || 0));
const total = queue.length, items = [], failed = [], newDead = new Set(dead);
console.log(`Регион ${REGION}, предметов к проверке: ${total}`);
let fatal = null;
const beat = setInterval(() => console.log(status()), 30e3);
await Promise.all(Array.from({ length: WORKERS }, async () => {
  while (queue.length && !fatal && Date.now() < SOFT) {
    const o = queue.shift();
    try { const r = await build(o); if (r.it) items.push(r.it); else newDead.add(r.id); }
    catch (e) { if (e.fatal || Date.now() > DEADLINE) fatal = e; else failed.push(o.data); }
    doneItems++;
  }
}));
await deeper(NOW + +(process.env.DEEP_MIN || 21) * 60e3);
clearInterval(beat); console.log(status());
if (LIVE) console.log(`Лоты с Cloudflare: ${liveCache.used} вещей.`);
{ const n = [...stored.values()].reduce((s, [, r]) => s + r.length, 0), all = [...stored.values()].filter(([f]) => f).length; console.log(`Продажи: всего ${n}, полных историй ${all} из ${stored.size}, вглубь взято страниц ${deep}, ждали кэш ${waited} раз, разрывов ${gaps}.`); }
if (ROWS_FILE) await writeFile(ROWS_FILE, seal(JSON.stringify({ v: 1, region: REGION, updated: new Date().toISOString(), items: Object.fromEntries([...stored].map(([k, [f, r]]) => [k, [f, r.filter(x => x[0] * 1000 > cut)]]).filter(([, [, r]]) => r.length)) }), true));
if (liveCache.ages.length) console.log(`Возраст лотов с Cloudflare по минутам, секунд (середина/95%/самый старый): ${liveCache.ages.map(a => a.slice(0, 3).map(Math.round).join("/")).join(", ")}. Вещей: ${liveCache.ages.at(-1)[3]}. Дольше всех ждали: ${Object.entries(liveCache.items).sort((a, b) => a[1].t - b[1].t).slice(0, 12).map(([id, x]) => id + " " + Math.round((liveCache.at - x.t) / 1000)).join(", ")}.`);
for (const k in lag) if (lag[k][0]) console.log(`Скорость ответа, ${k === "lots" ? "лоты" : "история"}: в среднем ${Math.round(lag[k][1] / lag[k][0])} мс, запросов ${lag[k][0]}.`);
console.log(`Лимит по минутам (история+лоты/осталось): ${[...mins].sort((a, b) => a[0] - b[0]).filter(m => m[1][0] + m[1][1] > 5).map(([, m]) => `${m[0]}+${m[1]}/${m[2]}`).join(", ")}.`);
if (fatal) { console.error("::error::" + fatal.message); process.exit(1); }
if (failed.length > total * .1 || items.length < 50) { console.error(`::error::Данные неполные: ошибок ${failed.length}, предметов ${items.length}. Старые цены остаются на сайте.`); process.exit(1); }
if (queue.length) console.log(`::warning::Не успел проверить ${queue.length} предметов, у них остаются прошлые цены.`);
const have = new Set(items.map(i => i.id));
for (const d of [...failed, ...queue.map(o => o.data)]) { const old = prev.items.find(i => d.endsWith("/" + i.id + ".json")); if (old && !have.has(old.id)) items.push(aged(old)); }
items.sort((a, b) => a.id < b.id ? -1 : 1);
await writeFile(OUT, JSON.stringify({ updated: new Date().toISOString(), region: REGION, source: "api", hours: hours.some(Boolean) ? hours : null, items, dead: [...newDead] }));
// Сколько дают за каждый плюс модуля. Пока продаж мало, остаётся прошлый расчёт.
if (modRows.length >= 150) {
  const { shift, ...r } = fit(modRows);
  await writeFile(MODS_OUT, JSON.stringify({ updated: new Date().toISOString(), region: REGION, source: "api", sales: modRows.length, days: modDays, ...r }));
  console.log(`Модули: расчёт по ${modRows.length} продажам.`);
} else {
  await keepMods();
  console.log(`Модули: продаж с плюсами только ${modRows.length}, остаётся прошлый расчёт.`);
}
console.log(`Готово: ${items.length} предметов с ценами, ошибок ${failed.length}, запросов ${calls}, пауз из-за лимита ${limited}.`);