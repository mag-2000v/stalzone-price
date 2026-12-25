// Обновляет самые дешёвые лоты примерно 400 самых ходовых вещей. Работают пять одинаковых воркеров, у каждого своя часть списка (PART):
// 0 проверяет HEAD главных вещей каждую минуту, остальные четыре делят между собой весь остаток.
// Первые FAST вещей в каждой части проходят круг примерно за 2 минуты, остальные за 10–15: чаще не даёт лимит игры.
// Лимит: 400 единиц в минуту на ключ, но каждый запрос стоит 2 (замер 25.12.2026), то есть всего 200 запросов.
// Воркеры берут до 146 (26 + 4 по 30), остальное нужно полному сбору на GitHub.
// Cloudflare не запускает воркер снова, пока прошлый запуск не закончился, поэтому каждый запуск обязан уложиться в минуту:
// после LAST_START новых запросов нет, к HARD_END обрываем начатые. Больше шести запросов сразу бесплатный тариф не даёт.
const PARTS = 5, HEAD = 26, TURN = 30, FAST = 44, PARALLEL = 6, MAX_CHARS = 450_000, LAST_START = 46e3, HARD_END = 57e3;
// Лимит кончился: ждём его сброса и продолжаем, а не бросаем остаток списка. MAX_SENT держит нас в 50 запросах за запуск.
const MAX_SENT = 47, sleep = ms => new Promise(r => setTimeout(r, ms));
const untilReset = v => { v = Number(v); const ms = !(v > 0) ? 15e3 : v > 1e12 ? v - Date.now() : v > 1e9 ? v * 1000 - Date.now() : v * 1000; return Math.min(Math.max(ms, 1000), 45e3); };
// Программа для ПК: MAIN вещей каждый раз и ещё EXTRA по очереди.
const MAIN = 24, EXTRA = 20, PC_LIST = 70;
const TABLE = "CREATE TABLE IF NOT EXISTS live (k TEXT PRIMARY KEY, v TEXT NOT NULL)", READ = "SELECT v FROM live WHERE k = ?",
  WRITE = "INSERT INTO live (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v";
const round = n => Math.max(1, Math.round(n));

// Самый дешёвый выкуп по каждому варианту. Для артефактов ключ "качество_заточка", для остальных пустая строка.
export function cheapest(lots, art) {
  const b = {};
  for (const x of lots || []) {
    if (!(x.buyoutPrice > 0) || !(x.amount > 0)) continue;
    const l = x.additional?.ptn ?? 0, k = art ? (x.additional?.qlt ?? 0) + "_" + l : "";
    if (!art && l) continue; // заточенное оружие и броню с обычными не сравниваем
    const u = round(x.buyoutPrice / x.amount);
    if (!b[k] || u < b[k]) b[k] = u;
  }
  return b;
}

// Часть списка для одного воркера. Артефакты отвечают тяжелее, поэтому раздаём их поровну и перемешиваем с остальными.
export function share(watch, part) {
  if (!part) return watch.slice(0, HEAD);
  const deal = L => L.filter((_, i) => i % (PARTS - 1) === part - 1), rest = watch.slice(HEAD), a = deal(rest.filter(w => w[1])), b = deal(rest.filter(w => !w[1])), n = a.length + b.length, out = [];
  for (let i = 0, x = 0, y = 0; i < n; i++) out.push(y >= b.length || (x < a.length && x * n <= i * a.length) ? a[x++] : b[y++]);
  return out;
}

// Первые head вещей проверяем каждый раз, из остальных по очереди берём extra.
// start: с какой вещи начать, если прошлый запуск остановился на полпути из-за больших ответов.
export function pick(watch, cursor, start = 0, head = MAIN, extra = EXTRA) {
  const top = watch.slice(0, head), s = start % (top.length || 1), main = top.slice(s).concat(top.slice(0, s)), rest = watch.slice(head);
  if (!rest.length) return main;
  const from = cursor % rest.length, n = Math.min(extra, rest.length);
  return main.concat(Array.from({ length: n }, (_, i) => rest[(from + i) % rest.length]));
}

// Что проверить сейчас: вещи, которые дольше всех ждут относительно своего срока. y: время последней неудачной попытки.
export function due(watch, items, now, n, part) {
  const wait = (w, i) => { const x = items[w[0]]; return (now - Math.max(x?.t || 0, x?.y || 0)) / (!part ? 6e4 : i < FAST ? 11e4 : 72e4); };
  return watch.map((w, i) => [w, wait(w, i)]).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
}

export async function update(env, now = Date.now()) {
  if (!env.STALZONE_CLIENT_ID || !env.STALZONE_CLIENT_SECRET) return "Нет ключей STALZONE_CLIENT_ID и STALZONE_CLIENT_SECRET";
  const began = Date.now();
  let watch = env.WATCH, lock = ""; // программа для ПК передаёт список сама
  const pc = !!watch, part = pc ? 0 : +(env.PART || 0), KEY = part ? "live" + part : "live", head = pc ? MAIN : part ? 0 : HEAD;
  if (!watch) {
    const r = await fetch(env.WATCH_URL, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return "Список вещей не загрузился: HTTP " + r.status;
    ({ items: watch, lock = "" } = await r.json());
  }
  watch = pc ? watch.slice(0, PC_LIST) : share(watch, part);
  const main = !pc && !part, saved = await env.DB.batch([env.DB.prepare(TABLE), env.DB.prepare(READ).bind(KEY), ...(pc ? [] : [env.DB.prepare(READ).bind("stat" + part), env.DB.prepare(READ).bind("lock")])]);
  // lock: хеш пропуска. Он появляется в watch.json, когда на сайте включён пароль, и пропадает, когда пароль убрали.
  if (main && (saved[3].results[0]?.v || "") !== lock) await env.DB.prepare(WRITE).bind("lock", lock).run();
  const prev = JSON.parse(saved[1].results[0]?.v || '{"items":{}}'), items = {}, ids = new Set(watch.map(w => w[0]));
  const failed = {}, list = pc ? pick(watch, prev.cursor || 0, prev.start || 0) : due(watch, prev.items, now, part ? TURN : HEAD, part), half = pc ? Math.min(MAIN, watch.length) : list.length >> 1;
  // Перед записью перечитываем базу: по каждой вещи остаётся самая свежая проверка.
  async function save(cursor) {
    const last = JSON.parse((await env.DB.batch([env.DB.prepare(TABLE), env.DB.prepare(READ).bind(KEY)]))[1].results[0]?.v || '{"items":{}}'), out = {};
    for (const id of ids) { const a = items[id], b = last.items[id], x = a && b ? (a.t >= b.t ? a : b) : a || b; if (x) out[id] = failed[id] > x.t ? { ...x, y: failed[id] } : x; }
    const t = Math.max(...Object.values(out).map(x => x.t));
    await env.DB.prepare(WRITE).bind(KEY, JSON.stringify({ updated: new Date(t).toISOString(), part, region: env.REGION, cursor, start, items: out })).run();
  }
  const headers = { "Client-Id": env.STALZONE_CLIENT_ID, "Client-Secret": env.STALZONE_CLIENT_SECRET };
  let i = 0, stop = "", chars = 0, ok = 0, start = 0, sent = 0, until = 0, limited = 0, slow = 0, left = [];
  await Promise.all(Array.from({ length: env.PARALLEL || PARALLEL }, async () => {
    while (i < list.length && !stop) {
      if (!pc && Math.max(until, Date.now()) - began > LAST_START) { stop = until > Date.now() ? "Лимит кончился" : "Минута кончилась"; break; }
      if (Date.now() < until) await sleep(until - Date.now());
      if (stop || i >= list.length) break;
      const [id, art] = list[i++]; sent++;
      try {
        const q = await fetch(`${env.API_URL}/${env.REGION}/auction/${id}/lots?additional=true&limit=${art ? 100 : 40}&offset=0&order=asc&sort=buyout_price`, { headers, signal: AbortSignal.timeout(pc ? 15000 : Math.max(1000, Math.min(25000, began + HARD_END - Date.now()))) });
        const l = q.headers.get("x-ratelimit-remaining"); if (l !== null) left.push(+l);
        if (q.status === 429 && !pc && ++limited <= PARALLEL * 2) {
          until = Math.max(until, Date.now() + untilReset(q.headers.get("x-ratelimit-reset")) + 500 + Math.random() * 2500);
          if (sent + list.length - i < MAX_SENT) list.push([id, art]);
          await q.body?.cancel(); continue;
        }
        if ([401, 403, 429].includes(q.status)) { stop = "API ответил HTTP " + q.status; await q.body?.cancel(); break; }
        if (!q.ok) { await q.body?.cancel(); continue; }
        const t = await q.text();
        if ((chars += t.length) > (env.MAX_CHARS || MAX_CHARS)) { if (!stop) start = ok < head ? ((prev.start || 0) + ok) % head : 0; stop = "Слишком большой ответ, остальное в следующий раз"; break; }
        const j = JSON.parse(t);
        // f: 1, если пришли все лоты. Тогда вариант без цены значит, что его сейчас не продают.
        items[id] = { t: Date.now(), b: cheapest(j.lots, art), f: (j.total ?? Infinity) <= (j.lots?.length || 0) ? 1 : 0 };
        // Первую половину записываем сразу, не ждём остальных.
        if (++ok === half && list.length > half) await save(prev.cursor || 0);
      } catch { slow++; failed[id] = Date.now(); /* этот предмет останется с прошлыми лотами */ }
    }
  }));
  // Короткий журнал последних запусков для /status: только время и счётчики, цен в нём нет.
  if (!pc) {
    const log = JSON.parse(saved[2].results[0]?.v || "[]").slice(-7); log.push({ at: new Date(now).toISOString().slice(11, 19), sec: Math.round((Date.now() - began) / 1000), ok, sent, limited, slow, left: [left[0] ?? null, Math.min(...left, 400)], ...(stop && { stop }) });
    await env.DB.prepare(WRITE).bind("stat" + part, JSON.stringify(log)).run();
  }
  if (!ok) return stop || "API не отвечает";
  // Очередь остальных вещей сдвигаем ровно на столько, сколько успели проверить.
  const cursor = ((prev.cursor || 0) + Math.max(0, ok - head)) % Math.max(1, watch.length - head);
  await save(cursor);
  return `Обновлено вещей: ${ok}${stop ? ". " + stop : ""}`;
}

// Каждые 30 минут запускает полный сбор цен на GitHub: его собственное расписание опаздывает на часы.
// Нужен секрет GH_TOKEN, ключ GitHub только для этого репозитория с правом Actions. Без него шаг пропускается.
export async function startRobot(env, at) {
  // Начинаем в :05 и :35. Если ровно в эту минуту запуска не было, хватит любой из следующих десяти; номер получаса помним в базе.
  const m = at.getUTCMinutes() % 30, slot = String(Math.floor((at - 5 * 6e4) / 18e5));
  if (+env.PART || !env.GH_TOKEN || !env.GH_REPO || m < 5 || m > 14) return false;
  try {
    if (await env.DB.prepare(READ).bind("robot").first("v") === slot) return false;
    const r = await fetch(`https://api.github.com/repos/${env.GH_REPO}/actions/workflows/update.yml/dispatches`, { method: "POST", body: '{"ref":"main"}', signal: AbortSignal.timeout(15000), headers: { Authorization: "Bearer " + env.GH_TOKEN, Accept: "application/vnd.github+json", "User-Agent": "stalzone-live", "X-GitHub-Api-Version": "2022-11-28" } });
    await r.body?.cancel(); console.log("Полный сбор цен: " + (r.ok ? "запущен" : "GitHub ответил HTTP " + r.status));
    if (r.ok) await env.DB.prepare(WRITE).bind("robot", slot).run();
    return r.ok;
  } catch (e) { console.log("Полный сбор цен: не запустился, " + e.name); return false; }
}

// Если на сайте включён пароль, лоты отдаём только тому, кто прислал пропуск. Он приходит в теле POST, а не в адресе.
async function allowed(lock, req) {
  if (!lock) return true;
  if (req.method !== "POST") return false;
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode((await req.text()).slice(0, 100)));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("") === lock;
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(startRobot(env, new Date(event.scheduledTime))); console.log(await update(env)); },
  async fetch(req, env) {
    const h = { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=20" };
    if (!["GET", "HEAD", "POST"].includes(req.method)) return new Response(null, { status: 405, headers: { Allow: "GET, HEAD, POST" } });
    const url = new URL(req.url), no = () => new Response('{"error":"Нужен пароль"}', { status: 401, headers: { ...h, "Cache-Control": "no-store" } });
    // /all отдаёт части всех воркеров. В t перечислены времена частей, которые у страницы уже есть, их не повторяем.
    // Строки из базы склеиваем как есть: разбирать JSON дорого для бесплатного лимита процессора.
    if (url.pathname === "/all") {
      const have = new Set((url.searchParams.get("t") || "").split(",")), all = await env.DB.prepare("SELECT k, v FROM live WHERE k LIKE 'live%' OR k = 'lock' ORDER BY k").all().then(r => r.results, () => []), rows = all.filter(r => r.k !== "lock");
      if (!await allowed(all.find(r => r.k === "lock")?.v, req)) return no();
      return new Response(`{"parts":[${rows.map(r => r.v).filter(v => !have.has(v.slice(12, 36))).join()}]}`, { headers: { ...h, "Cache-Control": "public, max-age=5" } });
    }
    if (url.pathname === "/status") {
      const rows = await env.DB.prepare("SELECT k, CASE WHEN k LIKE 'live%' THEN substr(v, 13, 24) ELSE v END AS v FROM live WHERE k LIKE 'live%' OR k LIKE 'stat%' ORDER BY k").all().then(r => r.results, () => []);
      return new Response(JSON.stringify({ now: new Date().toISOString(), ...Object.fromEntries(rows.map(r => [r.k, r.k.startsWith("stat") ? JSON.parse(r.v) : r.v])) }), { headers: { ...h, "Cache-Control": "no-store" } });
    }
    if (url.pathname !== "/" || +env.PART) return new Response("{}", { status: 404, headers: h });
    const v = await env.DB.prepare(READ).bind("live").first("v").catch(() => null); // до первого запуска таблицы ещё нет
    if (v && !await allowed(await env.DB.prepare(READ).bind("lock").first("v"), req)) return no();
    return new Response(v || '{"items":{}}', { headers: h });
  },
};
