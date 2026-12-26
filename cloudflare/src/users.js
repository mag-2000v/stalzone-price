// Пользователи сайта: вход по нику и паролю, баны и приложение администратора.
// Пароли выдаёт администратор. В базе они лежат зашифрованными, чтобы их мог показать только он.
// Ключи берутся из STALZONE_CLIENT_SECRET: он есть и здесь, и у робота на GitHub, поэтому новых секретов не нужно.
const SALT = "stalzone-price mag-2000v", MIN = 6e4, DAY = 864e5;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))), bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const hex = a => [...new Uint8Array(a)].map(b => b.toString(16).padStart(2, "0")).join("");
const sha = async t => hex(await crypto.subtle.digest("SHA-256", enc.encode(t)));
const subs = {};
const sub = (env, info) => subs[info] ??= (async () => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: enc.encode(SALT), info: enc.encode(info) }, await crypto.subtle.importKey("raw", enc.encode(env.STALZONE_CLIENT_SECRET), "HKDF", false, ["deriveBits"]), 256)))();
// Ключ к ценам одного выпуска. Тот же расчёт в scripts/lock.mjs.
export async function priceKey(env, e) { const k = await crypto.subtle.importKey("raw", await sub(env, "users"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return b64(await crypto.subtle.sign("HMAC", k, enc.encode(String(e)))); }
async function box(env, text) { const iv = crypto.getRandomValues(new Uint8Array(12)), k = await crypto.subtle.importKey("raw", await sub(env, "passwords"), "AES-GCM", false, ["encrypt"]); const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(text))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return b64(o); }
async function unbox(env, t) { try { const b = bytes(t), k = await crypto.subtle.importKey("raw", await sub(env, "passwords"), "AES-GCM", false, ["decrypt"]); return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, k, b.subarray(12))); } catch { return ""; } }

const tidy = s => String(s ?? "").trim().normalize("NFKC"), low = s => tidy(s).toLowerCase();
// Сети IPv6 выдают целыми блоками /64, поэтому баним блок, иначе бан обходится сменой адреса.
export function ipKey(ip) {
  ip = tidy(ip).toLowerCase(); if (!ip.includes(":")) return /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) ? ip : "";
  if (!/^[0-9a-f:]+(\/64)?$/.test(ip)) return "";
  const [a, b = ""] = ip.replace("/64", "").split("::"), L = a ? a.split(":") : [], R = b ? b.split(":") : [];
  const all = ip.includes("::") ? [...L, ...Array(Math.max(0, 8 - L.length - R.length)).fill("0"), ...R] : L;
  return all.length === 8 ? all.slice(0, 4).map(x => x.replace(/^0+(?=.)/, "")).join(":") + "::/64" : "";
}
const from = req => ipKey(req.headers.get("cf-connecting-ip") || "");

const TABLES = [
  "CREATE TABLE IF NOT EXISTS live (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, nick TEXT NOT NULL, lc TEXT NOT NULL UNIQUE, pw TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', banned INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, ip TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS sess (h TEXT PRIMARY KEY, uid INTEGER NOT NULL, made INTEGER NOT NULL, seen INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS bans (ip TEXT PRIMARY KEY, note TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS fails (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL)",
];
let ready; const open = env => ready ??= env.DB.batch(TABLES.map(q => env.DB.prepare(q))).catch(e => { ready = null; throw e; });
const one = (env, q, ...a) => env.DB.prepare(q).bind(...a).first();
const run = (env, q, ...a) => env.DB.prepare(q).bind(...a).run();
// Пропуск робота с GitHub, он не зависит от общего входа.
export const robotPass = async (env, p) => await sha("cmp " + p) === await sha("cmp r:" + hex(await sub(env, "live")));
class Stop extends Error { constructor(status, text) { super(text); this.status = status; } }

// Подбор пароля: после limit ошибок с одного адреса ждём 15 минут.
async function guard(env, key, limit) { const f = await one(env, "SELECT n, t FROM fails WHERE ip = ?", key); if (f && f.n >= limit && Date.now() - f.t < 15 * MIN) throw new Stop(429, "Слишком много попыток. Подожди 15 минут."); }
const miss = (env, key) => run(env, "INSERT INTO fails (ip, n, t) VALUES (?1, 1, ?2) ON CONFLICT (ip) DO UPDATE SET n = CASE WHEN ?2 - t > 900000 THEN 1 ELSE n + 1 END, t = ?2", key, Date.now());
async function same(a, b) { return await sha("cmp " + a) === await sha("cmp " + b); }
const banned = async (env, ip) => !!ip && !!await one(env, "SELECT 1 AS x FROM bans WHERE ip = ?", ip);

// Проверка сессии. Возвращает пользователя или бросает Stop.
export async function session(env, req, s) {
  await open(env); if (!/^[0-9a-f]{64}$/.test(s || "")) throw new Stop(401, "Войди заново.");
  const ip = from(req), h = await sha("sess " + s);
  const [u, b] = await env.DB.batch([env.DB.prepare("SELECT u.id, u.nick, u.banned, u.ip, u.seen, s.seen AS sseen FROM sess s JOIN users u ON u.id = s.uid WHERE s.h = ?").bind(h), env.DB.prepare("SELECT 1 AS x FROM bans WHERE ip = ?").bind(ip)]);
  const user = u.results[0]; if (!user) throw new Stop(401, "Войди заново.");
  if (user.banned || b.results.length) throw new Stop(403, "Доступ закрыт владельцем сайта.");
  // Отметку «был на сайте» пишем не чаще раза в 10 минут, чтобы не тратить лимит записей.
  if (Date.now() - user.sseen > 10 * MIN || (ip && ip !== user.ip)) await env.DB.batch([env.DB.prepare("UPDATE users SET seen = ?, ip = ? WHERE id = ?").bind(Date.now(), ip || user.ip, user.id), env.DB.prepare("UPDATE sess SET seen = ? WHERE h = ?").bind(Date.now(), h)]);
  return user;
}
// Общий вход (один ник и пароль на всех) можно выключить в приложении администратора.
export const shared = async env => (await env.DB.prepare("SELECT v FROM live WHERE k = 'shared'").first("v").catch(() => null)) !== "off";
export async function blockedIp(env, req) { try { await open(env); return await banned(env, from(req)); } catch { return false; } }

async function login(env, req, j) {
  const ip = from(req); await guard(env, "u " + ip, 12); if (await banned(env, ip)) throw new Stop(403, "Доступ закрыт владельцем сайта.");
  const u = await one(env, "SELECT id, nick, pw, banned FROM users WHERE lc = ?", low(j.n)), pw = u && await unbox(env, u.pw);
  if (!u || !pw || !await same(pw, tidy(j.p))) { await miss(env, "u " + ip); throw new Stop(401, "Ник или пароль не подошёл."); }
  if (u.banned) throw new Stop(403, "Доступ закрыт владельцем сайта.");
  const s = hex(crypto.getRandomValues(new Uint8Array(32))), t = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sess (h, uid, made, seen) VALUES (?, ?, ?, ?)").bind(await sha("sess " + s), u.id, t, t),
    env.DB.prepare("DELETE FROM sess WHERE uid = ?1 AND h NOT IN (SELECT h FROM sess WHERE uid = ?1 ORDER BY seen DESC LIMIT 5)").bind(u.id), // не больше пяти устройств
    env.DB.prepare("UPDATE users SET seen = ?, ip = ? WHERE id = ?").bind(t, ip, u.id), env.DB.prepare("DELETE FROM fails WHERE ip = ?").bind("u " + ip)]);
  return { s, n: u.nick, k: await keys(env, j.e) };
}
async function keys(env, list) { const o = {}; for (const e of (Array.isArray(list) ? list : []).slice(0, 6)) if (/^\d{1,12}$/.test(String(e))) o[e] = await priceKey(env, e); return o; }

// ---------- администратор ----------
const admins = "adm"; // сессии администратора лежат в sess с uid = 0
async function adminSession(env, req, s) {
  if (!/^[0-9a-f]{64}$/.test(s || "")) throw new Stop(401, "Войди заново.");
  const r = await one(env, "SELECT made FROM sess WHERE h = ? AND uid = 0", await sha(admins + s)); if (!r || Date.now() - r.made > 30 * DAY) throw new Stop(401, "Войди заново.");
}
const ABC = "abcdefghjkmnpqrstuvwxyz23456789";
export const newPass = () => { const r = crypto.getRandomValues(new Uint8Array(40)); let s = ""; for (const x of r) { if (x < 248 && s.length < 10) s += ABC[x % 31]; } return s.length === 10 ? s : newPass(); };
const num = v => { const n = Number(v); if (!Number.isInteger(n) || n < 1) throw new Stop(400, "Нет такого пользователя."); return n; };
const ADMIN = {
  async list(env, req) {
    const [u, b, s, c] = await env.DB.batch([env.DB.prepare("SELECT id, nick, pw, note, banned, made, seen, ip FROM users ORDER BY banned, lc"), env.DB.prepare("SELECT ip, note, at FROM bans ORDER BY at DESC"), env.DB.prepare("SELECT uid, COUNT(*) AS n FROM sess WHERE uid > 0 GROUP BY uid"), env.DB.prepare("SELECT v FROM live WHERE k = 'shared'")]);
    const dev = Object.fromEntries(s.results.map(x => [x.uid, x.n]));
    return { users: await Promise.all(u.results.map(async x => ({ ...x, pw: await unbox(env, x.pw), dev: dev[x.id] || 0 }))), bans: b.results, shared: c.results[0]?.v !== "off", ip: from(req) };
  },
  async add(env, req, j) {
    const nick = tidy(j.n).slice(0, 32), pw = tidy(j.p) || newPass(); if (nick.length < 2) throw new Stop(400, "Ник слишком короткий, нужно от 2 символов."); if (pw.length < 6 || pw.length > 64) throw new Stop(400, "Пароль должен быть от 6 до 64 символов.");
    if (await one(env, "SELECT 1 AS x FROM users WHERE lc = ?", low(nick))) throw new Stop(409, "Такой ник уже есть.");
    if ((await one(env, "SELECT COUNT(*) AS n FROM users")).n >= 300) throw new Stop(400, "Уже 300 пользователей, это предел.");
    await run(env, "INSERT INTO users (nick, lc, pw, note, made) VALUES (?, ?, ?, ?, ?)", nick, low(nick), await box(env, pw), tidy(j.note).slice(0, 80), Date.now()); return { n: nick, p: pw };
  },
  async pass(env, req, j) { const id = num(j.id), pw = tidy(j.p) || newPass(); if (pw.length < 6 || pw.length > 64) throw new Stop(400, "Пароль должен быть от 6 до 64 символов."); await env.DB.batch([env.DB.prepare("UPDATE users SET pw = ? WHERE id = ?").bind(await box(env, pw), id), env.DB.prepare("DELETE FROM sess WHERE uid = ?").bind(id)]); return { p: pw }; },
  async note(env, req, j) { await run(env, "UPDATE users SET note = ? WHERE id = ?", tidy(j.note).slice(0, 80), num(j.id)); },
  async del(env, req, j) { const id = num(j.id); await env.DB.batch([env.DB.prepare("DELETE FROM sess WHERE uid = ?").bind(id), env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id)]); },
  async out(env, req, j) { await run(env, "DELETE FROM sess WHERE uid = ?", num(j.id)); },
  async ban(env, req, j) {
    const id = num(j.id), u = await one(env, "SELECT nick, ip FROM users WHERE id = ?", id); if (!u) throw new Stop(404, "Нет такого пользователя.");
    if (j.ip && u.ip && u.ip === from(req)) throw new Stop(400, "Это твой собственный IP. Забань только аккаунт.");
    await env.DB.batch([env.DB.prepare("UPDATE users SET banned = 1 WHERE id = ?").bind(id), env.DB.prepare("DELETE FROM sess WHERE uid = ?").bind(id), ...(j.ip && u.ip ? [env.DB.prepare("INSERT INTO bans (ip, note, at) VALUES (?, ?, ?) ON CONFLICT (ip) DO UPDATE SET note = excluded.note").bind(u.ip, u.nick, Date.now())] : [])]);
  },
  async unban(env, req, j) { const id = num(j.id), u = await one(env, "SELECT ip FROM users WHERE id = ?", id); await env.DB.batch([env.DB.prepare("UPDATE users SET banned = 0 WHERE id = ?").bind(id), env.DB.prepare("DELETE FROM bans WHERE ip = ?").bind(u?.ip || "")]); },
  async banip(env, req, j) { const ip = ipKey(j.ip); if (!ip) throw new Stop(400, "Это не похоже на IP-адрес."); if (ip === from(req)) throw new Stop(400, "Это твой собственный IP."); await run(env, "INSERT INTO bans (ip, note, at) VALUES (?, ?, ?) ON CONFLICT (ip) DO UPDATE SET note = excluded.note", ip, tidy(j.note).slice(0, 80), Date.now()); },
  async unbanip(env, req, j) { await run(env, "DELETE FROM bans WHERE ip = ?", tidy(j.ip)); },
  async shared(env, req, j) { await run(env, "INSERT INTO live (k, v) VALUES ('shared', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", j.on ? "on" : "off"); },
  async bye(env, req, j) { await run(env, "DELETE FROM sess WHERE h = ? AND uid = 0", await sha(admins + j.a)); },
};

// Все запросы: POST с JSON в теле. Ничего секретного в адрес не пишем.
export async function users(req, env, path) {
  const site = env.SITE_ORIGIN, o = req.headers.get("origin"), h = { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": site, "Cache-Control": "no-store", Vary: "Origin" };
  const out = (status, body) => new Response(JSON.stringify(body), { status, headers: h });
  if (req.method !== "POST") return out(405, { error: "Нужен POST" }); if (o !== site) return out(403, { error: "Чужой сайт" });
  try {
    const text = await req.text(); if (text.length > 4000) return out(413, { error: "Слишком длинный запрос" });
    let j; try { j = JSON.parse(text); } catch { return out(400, { error: "Плохой запрос" }); } await open(env);
    if (path === "/login") return out(200, await login(env, req, j));
    if (path === "/key") { const u = await session(env, req, j.s); return out(200, { n: u.nick, k: await keys(env, j.e) }); }
    if (path === "/logout") { await run(env, "DELETE FROM sess WHERE h = ? AND uid > 0", await sha("sess " + String(j.s))); return out(200, {}); }
    if (path === "/admin/login") {
      if (!env.ADMIN_PASSWORD) return out(503, { error: "Пароль администратора ещё не задан.", setup: true });
      const ip = from(req); await guard(env, "a " + ip, 5); await guard(env, "a all", 30);
      if (!await same(tidy(env.ADMIN_PASSWORD), tidy(j.p))) { await miss(env, "a " + ip); await miss(env, "a all"); return out(401, { error: "Пароль не подошёл." }); }
      const a = hex(crypto.getRandomValues(new Uint8Array(32))), t = Date.now(); await run(env, "DELETE FROM sess WHERE uid = 0 AND made < ?", t - 30 * DAY); await run(env, "INSERT INTO sess (h, uid, made, seen) VALUES (?, 0, ?, ?)", await sha(admins + a), t, t); await run(env, "DELETE FROM fails WHERE ip = ?", "a " + ip); return out(200, { a });
    }
    const act = path.startsWith("/admin/") && Object.hasOwn(ADMIN, path.slice(7)) && ADMIN[path.slice(7)]; if (!act) return out(404, { error: "Нет такого адреса" });
    await adminSession(env, req, j.a); return out(200, await act(env, req, j) || {});
  } catch (e) { if (e instanceof Stop) return out(e.status, { error: e.message }); console.log("Ошибка: " + e.message); return out(500, { error: "Сервер не ответил, попробуй ещё раз." }); }
}
export { Stop };
