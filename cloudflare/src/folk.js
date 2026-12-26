// Игроки и кланы. Всё из официального API игры: профиль по точному нику и список кланов региона.
// Состав клана API показывает только его участникам, а результаты клановых войн не отдаёт совсем. Поэтому силу клана сайт
// оценивает по тем бойцам, которых знает: по лидерам всех кланов и по всем, кого искали на сайте.
import { Stop, attempt } from "./users.js";
const MIN = 6e4, HOUR = 36e5, DAY = 864e5, PAGE = 200;
// Эти показатели храним по дням, чтобы видеть рост. Порядок такой же, как в site/players.js.
export const KEYS = ["kil", "dea", "won-bf", "lost-bf", "kills-bf", "deaths-bf", "pres-plays", "pres-wins", "pres-kills", "pres-deaths", "fights-part", "won-fights-personal", "won-fights-equal", "completed-ops", "pla-tim"];
const TABLES = [
  "CREATE TABLE IF NOT EXISTS players (lc TEXT PRIMARY KEY, nick TEXT NOT NULL, clan TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL DEFAULT 0, asked INTEGER NOT NULL DEFAULT 0, v TEXT NOT NULL DEFAULT '', full TEXT NOT NULL DEFAULT '')",
  "CREATE INDEX IF NOT EXISTS players_at ON players (at)", "CREATE INDEX IF NOT EXISTS players_clan ON players (clan)",
  "CREATE TABLE IF NOT EXISTS phist (lc TEXT NOT NULL, d INTEGER NOT NULL, v TEXT NOT NULL, PRIMARY KEY (lc, d)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS clans (p INTEGER NOT NULL, d INTEGER NOT NULL, at INTEGER NOT NULL, v TEXT NOT NULL, PRIMARY KEY (p, d)) WITHOUT ROWID",
];
let ready; const open = env => ready ??= env.DB.batch(TABLES.map(q => env.DB.prepare(q))).catch(e => { ready = null; throw e; });
const ask = (env, path, ms) => fetch(`${env.API_URL}/${env.REGION}/${path}`, { headers: { "Client-Id": env.STALZONE_CLIENT_ID, "Client-Secret": env.STALZONE_CLIENT_SECRET }, signal: AbortSignal.timeout(ms) });
const today = () => Math.floor(Date.now() / DAY), num = v => typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;

// Из профиля берём только игровые показатели. Статус, который человек пишет о себе, и время последнего входа не храним и не показываем.
function shape(j) {
  const st = {}; for (const x of j.stats || []) if (/^[\w-]{1,48}$/.test(x.id)) st[x.id] = x.type === "DATE" ? Date.parse(x.value) || 0 : num(x.value);
  const c = j.clan?.info, m = j.clan?.member;
  return { nick: String(j.username || ""), alliance: String(j.alliance || ""), clan: c ? { id: String(c.id), name: String(c.name || ""), tag: String(c.tag || ""), rank: String(m?.rank || "") } : null, st, v: KEYS.map(k => Math.round(st[k] || 0)) };
}
async function keep(env, p, asked) {
  const lc = p.nick.toLowerCase(), t = Date.now(), v = JSON.stringify(p.v), full = asked ? JSON.stringify({ nick: p.nick, alliance: p.alliance, clan: p.clan, st: p.st }) : "";
  await env.DB.batch([
    env.DB.prepare("INSERT INTO players (lc, nick, clan, at, asked, v, full) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (lc) DO UPDATE SET nick = ?2, clan = ?3, at = ?4, asked = max(asked, ?5), v = ?6, full = CASE WHEN ?7 = '' THEN full ELSE ?7 END").bind(lc, p.nick, p.clan?.id || "", t, asked ? t : 0, v, full),
    env.DB.prepare("INSERT INTO phist (lc, d, v) VALUES (?, ?, ?) ON CONFLICT (lc, d) DO UPDATE SET v = excluded.v").bind(lc, today(), v)]);
}
const past = (env, lc) => env.DB.prepare("SELECT d, v FROM phist WHERE lc = ? AND d >= ? ORDER BY d").bind(lc, today() - 60).all().then(r => r.results.map(x => [x.d, JSON.parse(x.v)]));

// Поиск игрока. Лимит игры общий с ценами: ответ живёт 5 минут и не больше 10 новых запросов в минуту на всех.
export async function player(env, u, j) {
  const n = String(j.n ?? "").trim().normalize("NFKC"); if (!/^[\p{L}\p{N}_.\- ]{2,32}$/u.test(n)) throw new Stop(400, "В нике бывают только буквы, цифры, тире и подчёркивание.");
  await open(env); const lc = n.toLowerCase(), old = await env.DB.prepare("SELECT at, full FROM players WHERE lc = ?").bind(lc).first(), show = async (full, at, late) => ({ ...JSON.parse(full), at, hist: await past(env, lc), ...(late && { late }) });
  if (old?.full && Date.now() - old.at < 5 * MIN) { await env.DB.prepare("UPDATE players SET asked = ? WHERE lc = ?").bind(Date.now(), lc).run(); return show(old.full, old.at); }
  await attempt(env, "p " + u.id, 60);
  const m = Math.floor(Date.now() / MIN), k = +await env.DB.prepare("INSERT INTO live (k, v) VALUES (?1, '1') ON CONFLICT (k) DO UPDATE SET v = CAST(v AS INTEGER) + 1 RETURNING v").bind("find:" + m).first("v");
  if (k === 1) await env.DB.prepare("DELETE FROM live WHERE k LIKE 'find:%' AND k <> ?").bind("find:" + m).run();
  if (k > 10) { if (old?.full) return show(old.full, old.at, 1); throw new Stop(429, "Сейчас ищут много игроков. Попробуй через минуту."); }
  let r; try { r = await ask(env, `character/by-name/${encodeURIComponent(n)}/profile`, 27000); } catch { r = null; }
  if (r?.status === 404) { await r.body?.cancel(); throw new Stop(404, "На сервере EU такого ника нет. Проверь каждую букву: игра ищет только точный ник."); }
  if (!r?.ok) { await r?.body?.cancel(); if (old?.full) return show(old.full, old.at, 1); throw new Stop(503, "Сервер игры не ответил. Попробуй ещё раз через минуту."); }
  const p = shape(await r.json()); if (!p.nick) throw new Stop(503, "Сервер игры прислал пустой профиль. Попробуй позже.");
  await keep(env, p, true); return { nick: p.nick, alliance: p.alliance, clan: p.clan, st: p.st, at: Date.now(), hist: await past(env, p.nick.toLowerCase()) };
}

// Готовый снимок для раздела «Кланы» собирает сама база, воркер отдаёт его строкой. Обновляется раз в полчаса.
export async function clans(env) { return await env.DB.prepare("SELECT v FROM live WHERE k = 'folk'").first("v").catch(() => null) || '{"at":0,"clans":[],"past":[],"people":[]}'; }
async function snapshot(env) {
  const d = today(), old = await env.DB.prepare("SELECT MIN(d) AS d FROM clans WHERE d >= ? AND d < ? AND d > 0").bind(d - 7, d).first("d");
  const [a, b, c] = await env.DB.batch([
    env.DB.prepare("SELECT group_concat(v, ',') AS v FROM clans WHERE d = 0"), env.DB.prepare("SELECT group_concat(v, ',') AS v FROM clans WHERE d = ?").bind(old || -1),
    env.DB.prepare("SELECT json_group_array(json_array(p.nick, p.clan, json(p.v), (SELECT json_array(h.d, json(h.v)) FROM phist h WHERE h.lc = p.lc AND h.d >= ? AND h.d < ? ORDER BY h.d LIMIT 1))) AS v FROM players p WHERE p.clan <> '' AND p.v <> '' AND p.at > ?").bind(d - 7, d, Date.now() - 21 * DAY)]);
  // json_group_array отдаёт вложенный json_array из подзапроса строкой, сайт это учитывает.
  await env.DB.prepare("INSERT INTO live (k, v) VALUES ('folk', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(`{"at":${Date.now()},"d":${d},"old":${old || 0},"clans":[${a.results[0]?.v || ""}],"past":[${b.results[0]?.v || ""}],"people":${c.results[0]?.v || "[]"}}`).run();
}
async function page(env, p) {
  const r = await ask(env, `clans?limit=${PAGE}&offset=${p * PAGE}`, 40000); if (!r.ok) { await r.body?.cancel(); return "Список кланов: HTTP " + r.status; }
  const j = await r.json(), L = j.data || [], d = today(), t = Date.now(), now = JSON.stringify(L.map(c => [c.id, c.name, c.tag, c.level, c.levelPoints, c.alliance, c.leader, c.memberCount, Math.floor((Date.parse(c.registrationTime) || 0) / DAY)])), hist = JSON.stringify(Object.fromEntries(L.map(c => [c.id, [c.level, c.levelPoints, c.memberCount]])));
  const put = "INSERT INTO clans (p, d, at, v) VALUES (?, ?, ?, ?) ON CONFLICT (p, d) DO UPDATE SET at = excluded.at, v = excluded.v", last = Math.max(1, Math.ceil((j.totalClans || 0) / PAGE));
  await env.DB.batch([env.DB.prepare(put).bind(p, 0, t, now), env.DB.prepare(put).bind(p, d, t, hist), env.DB.prepare("DELETE FROM clans WHERE d = 0 AND p >= ?").bind(last),
    env.DB.prepare("INSERT INTO players (lc, nick, clan) SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]') FROM json_each(?) WHERE true ON CONFLICT (lc) DO NOTHING").bind(JSON.stringify(L.filter(c => c.leader).map(c => [c.leader.toLowerCase(), c.leader, c.id]))),
    env.DB.prepare("INSERT INTO live (k, v) VALUES ('clanpages', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(String(last))]);
  return `Кланы: страница ${p + 1} из ${last}, ${L.length}`;
}
// Раз в минуту одно дело: страница списка кланов, снимок для сайта или один профиль. За сутки обходит всех лидеров.
export async function gather(env) {
  await open(env); const t = Date.now(), minute = Math.floor(t / MIN), [pg, n, snap] = await Promise.all([env.DB.prepare("SELECT p, at FROM clans WHERE d = 0 ORDER BY p").all().then(r => r.results), env.DB.prepare("SELECT v FROM live WHERE k = 'clanpages'").first("v"), env.DB.prepare("SELECT CAST(substr(v, 7, 13) AS INTEGER) AS t FROM live WHERE k = 'folk'").first("t")]);
  const all = pg.length >= (+n || 1), stale = p => { const x = pg.find(y => y.p === p); return !x || t - x.at > 3 * HOUR; };
  let old = -1; for (let p = 0; p < Math.max(1, +n || 1); p++) if (stale(p)) { old = p; break; }
  // Снимок раз в 30 минут и сразу после того, как обновились все страницы кланов.
  if (all && pg.length && (t - (snap || 0) > 30 * MIN || old < 0 && (snap || 0) < Math.max(...pg.map(y => y.at)))) { await snapshot(env); if (minute % 1440 < 30) await env.DB.batch([env.DB.prepare("DELETE FROM clans WHERE d > 0 AND d < ?").bind(today() - 35), env.DB.prepare("DELETE FROM phist WHERE d < ?").bind(today() - 60)]); }
  if (old >= 0) return page(env, old);
  // Сначала те, кого искали за последний месяц, потом лидеры, у которых профиля ещё нет, потом самые старые записи.
  const x = await env.DB.prepare("SELECT lc, nick FROM players WHERE at < ? ORDER BY (asked > ?) DESC, at LIMIT 1").bind(t - 20 * HOUR, t - 30 * DAY).first(); if (!x) return "Профили свежие";
  const r = await ask(env, `character/by-name/${encodeURIComponent(x.nick)}/profile`, 40000);
  if (r.ok) { const p = shape(await r.json()); if (p.nick) { await keep(env, p, false); if (p.nick.toLowerCase() === x.lc) return "Профиль обновлён"; } }
  else await r.body?.cancel(); if (r.ok || r.status === 404) await env.DB.prepare("UPDATE players SET at = ? WHERE lc = ?").bind(t, x.lc).run(); return "Профиль: HTTP " + r.status;
}
