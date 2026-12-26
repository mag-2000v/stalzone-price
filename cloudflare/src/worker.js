// Точка входа воркера: расписание, живые лоты, лоты одного предмета для раздела «Аукцион» и вход пользователей.
import { update, startRobot, trusted } from "./index.js";
import { watch, when, view } from "./alarm.js";
import { gather } from "./folk.js";
import { users, regOn, session, blockedIp, robotPass, tidyUp, body, parse, Stop } from "./users.js";

const json = (status, body, h = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store", ...h } });
const sha = async t => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, "0")).join("");
const row = (env, k) => env.DB.prepare("SELECT v FROM live WHERE k = ?").bind(k).first("v").catch(() => null);
// То же, но ошибка базы не превращается в «пароля нет»: лучше не ответить, чем пустить чужого.
const strict = (env, k) => env.DB.prepare("SELECT v FROM live WHERE k = ?").bind(k).first("v");
const put = (env, k, v) => env.DB.prepare("INSERT INTO live (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(k, v).run();

// Пропуск приходит в теле POST: "s:<сессия>" у пользователя со своим ником или хеш общего входа. Пока пароля на сайте нет, пускаем всех.
async function enter(env, req, pass, lock, shared) {
  if (!lock) return;
  if (pass.startsWith("s:")) return void await session(env, req, pass.slice(2));
  if (pass.startsWith("r:")) { if (await robotPass(env, pass)) return; throw new Stop(401, "Нужен пароль"); }
  if (!pass || await sha(pass) !== lock) throw new Stop(401, "Нужен пароль");
  if (shared !== "on") throw new Stop(403, "Общий вход выключен, теперь у каждого свой ник. Нажми «Создать свой».");
  if (await blockedIp(env, req)) throw new Stop(403, "Доступ закрыт владельцем сайта.");
}

// Лоты одного предмета по запросу. Лимит игры общий с ценами, поэтому ответ живёт 45 секунд и не больше 8 новых запросов в минуту на всех.
const FRESH = 45e3, PER_MIN = 8;
async function item(env, req) {
  const j = parse(await body(req, 500));
  const id = String(j.id || "");
  if (!/^[a-z0-9]{3,8}$/.test(id)) throw new Stop(400, "Нет такого предмета");
  await enter(env, req, String(j.t || ""), await strict(env, "lock"), await strict(env, "common"));
  const k = "item:" + id, old = await row(env, k), prev = old && JSON.parse(old), now = Date.now();
  if (prev && now - prev.at < FRESH) return json(200, old);
  // Счётчик меняем одним запросом к базе, чтобы одновременные запросы не съели лимит, нужный ценам.
  const m = Math.floor(now / 6e4), n = +await env.DB.prepare("INSERT INTO live (k, v) VALUES (?1, '1') ON CONFLICT (k) DO UPDATE SET v = CAST(v AS INTEGER) + 1 RETURNING v").bind("rate:" + m).first("v");
  if (n === 1) await env.DB.prepare("DELETE FROM live WHERE k LIKE 'rate%' AND k <> ?").bind("rate:" + m).run();
  if (n > PER_MIN) { if (prev) return json(200, { ...prev, wait: 1 }); throw new Stop(429, `Сейчас смотрят много лотов. Попробуй через ${60 - Math.floor(now / 1e3) % 60} с.`); }
  let r; try { r = await fetch(`${env.API_URL}/${env.REGION}/auction/${id}/lots?additional=true&limit=200&offset=0&order=asc&sort=buyout_price`, { headers: { "Client-Id": env.STALZONE_CLIENT_ID, "Client-Secret": env.STALZONE_CLIENT_SECRET }, signal: AbortSignal.timeout(25000) }); } catch { r = null; }
  if (!r?.ok) { await r?.body?.cancel(); if (prev) return json(200, { ...prev, wait: 1 }); throw new Stop(503, "Сервер игры не ответил. Попробуй ещё раз через минуту."); }
  const d = await r.json(); if (!trusted(d) && prev) return json(200, { ...prev, wait: 1 });
  const v = JSON.stringify({ at: Date.now(), id, total: d.total ?? (d.lots || []).length, lots: (d.lots || []).map(x => [+x.buyoutPrice || 0, +x.currentPrice || +x.startPrice || 0, +x.amount || 1, Date.parse(x.endTime) || 0, +x.additional?.qlt || 0, +x.additional?.ptn || 0]) });
  await put(env, k, v); return json(200, v);
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(startRobot(env, new Date(event.scheduledTime)).then(on => on && tidyUp(env)).catch(e => console.log("Уборка: " + e.message))); 
    // Воркер 4 заодно собирает кланы и профили игроков, по одному запросу к игре в минуту.
    if (+env.PART === 4) ctx.waitUntil(gather(env).then(m => console.log(m), e => console.log("Кланы: " + e.message)));
    if (+env.PART) return console.log(await update(env.PART === "4" ? { ...env, MAX_SENT: 44 } : env));
    // Воркер 0 ещё следит за выбросами. Из 50 запросов за запуск 22 оставляем на это и на уведомления.
    const halt = { on: false }, bell = watch(env, halt).catch(e => console.log("Уведомления: " + e.message)); ctx.waitUntil(bell); console.log(await update({ ...env, MAX_SENT: 32, HALT: halt })); },
  async fetch(req, env) {
    if (!["GET", "HEAD", "POST"].includes(req.method)) return new Response(null, { status: 405, headers: { Allow: "GET, HEAD, POST" } });
    const url = new URL(req.url), path = url.pathname; if (+env.PART) return json(404, "{}");
    try {
      // /all отдаёт части всех воркеров. В t перечислены времена частей, которые у страницы уже есть, их не повторяем.
      // Строки из базы склеиваем как есть: разбирать JSON дорого для бесплатного лимита процессора.
      if (path === "/all") {
        const have = new Set((url.searchParams.get("t") || "").split(",")), all = await env.DB.prepare("SELECT k, v FROM live WHERE k LIKE 'live%' OR k IN ('lock', 'common', 'when') ORDER BY k").all().then(r => r.results, () => []), get = k => all.find(r => r.k === k)?.v;
        await enter(env, req, req.method === "POST" ? await body(req, 100) : "", get("lock"), get("common"));
        return json(200, `{"parts":[${all.filter(r => r.k.startsWith("live")).map(r => r.v).filter(v => !have.has(v.slice(12, 36))).join()}],"when":${JSON.stringify(view(JSON.parse(get("when") || "{}")))}}`, { "Cache-Control": "public, max-age=5" });
      }
      if (path === "/item" && req.method === "POST") return await item(env, req);
      if (path === "/status") {
        const rows = await env.DB.prepare("SELECT k, CASE WHEN k LIKE 'live%' THEN substr(v, 13, 24) ELSE v END AS v FROM live WHERE k LIKE 'live%' OR k LIKE 'stat%' ORDER BY k").all().then(r => r.results, () => []);
        const folk = await env.DB.prepare("SELECT json_extract(v, '$.at') AS at, (SELECT SUM(json_array_length(value)) FROM json_each(v, '$.clans')) AS clans, json_array_length(v, '$.people') AS people FROM live WHERE k = 'folk'").first().catch(() => null);
        return json(200, { now: new Date().toISOString(), folk: folk && { ...folk, at: new Date(folk.at).toISOString() }, ...Object.fromEntries(rows.map(r => [r.k, r.k.startsWith("stat") ? JSON.parse(r.v) : r.v])) });
      }
      // Время выброса и бурь не секрет: его видит каждый в игре. pk: открытый ключ для уведомлений.
      if (path === "/when") return json(200, await when(env), { "Cache-Control": "public, max-age=10" });
      if (path === "/mode") return json(200, { shared: await strict(env, "common") === "on", admin: !!env.ADMIN_PASSWORD, reg: await regOn(env) });
      if (/^\/(login|key|logout|register|wait|cancel|push|player|clans|admin\/\w+)$/.test(path)) return await users(req, env, path);
      return json(404, "{}");
    } catch (e) { if (e instanceof Stop) return json(e.status, { error: e.message }); console.log("Ошибка: " + e.message); return json(500, { error: "Сервер не ответил, попробуй ещё раз." }); }
  },
};
