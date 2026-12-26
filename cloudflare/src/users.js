// Пользователи сайта: вход по нику и паролю, баны и приложение администратора.
// Пароль, который выдал администратор, лежит в базе зашифрованным, и он может его посмотреть.
// Пароль, который человек придумал сам при заявке, на сервер не попадает: приходит и хранится только хеш, его не видит никто.
// Ключи берутся из STALZONE_CLIENT_SECRET: он есть и здесь, и у робота на GitHub, поэтому новых секретов не нужно.
import { subscribe } from "./alarm.js";
import { player, clans } from "./folk.js";
const SALT = "stalzone-price mag-2000v", MIN = 6e4, DAY = 864e5;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))), bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const hex = a => [...new Uint8Array(a)].map(b => b.toString(16).padStart(2, "0")).join("");
export const sha = async t => hex(await crypto.subtle.digest("SHA-256", enc.encode(t)));
const subs = {};
const sub = (env, info) => subs[info] ??= (async () => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: enc.encode(SALT), info: enc.encode(info) }, await crypto.subtle.importKey("raw", enc.encode(env.STALZONE_CLIENT_SECRET), "HKDF", false, ["deriveBits"]), 256)))();
// Ключ к ценам одного выпуска. Тот же расчёт в scripts/lock.mjs.
export async function priceKey(env, e) { const k = await crypto.subtle.importKey("raw", await sub(env, "users"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return b64(await crypto.subtle.sign("HMAC", k, enc.encode(String(e)))); }
export async function box(env, text) { const iv = crypto.getRandomValues(new Uint8Array(12)), k = await crypto.subtle.importKey("raw", await sub(env, "passwords"), "AES-GCM", false, ["encrypt"]); const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(text))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return b64(o); }
export async function unbox(env, t) { try { const b = bytes(t), k = await crypto.subtle.importKey("raw", await sub(env, "passwords"), "AES-GCM", false, ["decrypt"]); return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, k, b.subarray(12))); } catch { return ""; } }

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
  "CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, nick TEXT NOT NULL, lc TEXT NOT NULL UNIQUE, pw TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', banned INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, ip TEXT NOT NULL DEFAULT '', ok INTEGER NOT NULL DEFAULT 1)",
  "CREATE TABLE IF NOT EXISTS sess (h TEXT PRIMARY KEY, uid INTEGER NOT NULL, made INTEGER NOT NULL, seen INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS bans (ip TEXT PRIMARY KEY, note TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS push (id INTEGER PRIMARY KEY, uid INTEGER NOT NULL, ep TEXT NOT NULL UNIQUE, pk TEXT NOT NULL, au TEXT NOT NULL, kinds TEXT NOT NULL, quiet INTEGER NOT NULL DEFAULT 0, tz INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS fails (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL)",
];
// ok = 0: заявка с сайта, которую администратор ещё не подтвердил. В старой базе этого столбца нет, добавляем.
let ready; const open = env => ready ??= (async () => {
  await env.DB.batch(TABLES.map(q => env.DB.prepare(q))); const has = () => env.DB.prepare("SELECT ok FROM users LIMIT 1").first();
  try { await has(); } catch { await env.DB.prepare("ALTER TABLE users ADD COLUMN ok INTEGER NOT NULL DEFAULT 1").run().catch(() => {}); await has(); }
})().catch(e => { ready = null; throw e; });
const one = (env, q, ...a) => env.DB.prepare(q).bind(...a).first();
const run = (env, q, ...a) => env.DB.prepare(q).bind(...a).run();
// Пропуск робота с GitHub, он не зависит от общего входа.
export const robotPass = async (env, p) => await sha("cmp " + p) === await sha("cmp r:" + hex(await sub(env, "live")));
class Stop extends Error { constructor(status, text) { super(text); this.status = status; } }

// Читает тело запроса, но не больше max символов: огромный запрос не должен занять память воркера.
export async function body(req, max) {
  if (Number(req.headers.get("content-length")) > max * 4) throw new Stop(413, "Слишком длинный запрос");
  const r = req.body?.getReader(); if (!r) return ""; const d = new TextDecoder(); let t = "";
  for (;;) { const { done, value } = await r.read(); if (done) return t + d.decode(); t += d.decode(value, { stream: true }); if (t.length > max) { await r.cancel(); throw new Stop(413, "Слишком длинный запрос"); } }
}
export function parse(t) { let j; try { j = JSON.parse(t); } catch { /* ниже */ } if (!j || typeof j !== "object" || Array.isArray(j)) throw new Stop(400, "Плохой запрос"); return j; }

// Подбор пароля: после limit попыток ждём 15 минут. Попытку записываем до проверки пароля и одним запросом к базе,
// чтобы тысяча одновременных запросов не проскочила мимо счётчика. Удачный вход счётчик обнуляет.
export async function attempt(env, key, limit) {
  const wait = new Stop(429, "Слишком много попыток. Подожди 15 минут."), t = Date.now(), f = await one(env, "SELECT n, t FROM fails WHERE ip = ?", key); if (f && f.n >= limit && t - f.t < 15 * MIN) throw wait;
  const n = await env.DB.prepare("INSERT INTO fails (ip, n, t) VALUES (?1, 1, ?2) ON CONFLICT (ip) DO UPDATE SET n = CASE WHEN ?2 - t > 900000 THEN 1 ELSE n + 1 END, t = CASE WHEN ?2 - t > 900000 OR n < ?3 THEN ?2 ELSE t END RETURNING n").bind(key, t, limit).first("n"); if (n > limit) throw wait;
}
const clear = (env, ...keys) => env.DB.batch(keys.map(k => env.DB.prepare("DELETE FROM fails WHERE ip = ?").bind(k)));
// Раз в полчаса убираем старое: счётчики попыток (в них IP) и входы, которыми давно не пользовались.
const IDLE = 60 * DAY, ADM = 30 * DAY;
export async function tidyUp(env, t = Date.now()) { await open(env); await env.DB.batch([env.DB.prepare("DELETE FROM fails WHERE t < ?").bind(t - DAY), env.DB.prepare("DELETE FROM sess WHERE (uid > 0 AND seen < ?) OR (uid = 0 AND made < ?)").bind(t - IDLE, t - ADM), env.DB.prepare("DELETE FROM live WHERE k LIKE 'item:%' AND CAST(json_extract(v, '$.at') AS INTEGER) < ?").bind(t - DAY),
  env.DB.prepare("DELETE FROM sess WHERE uid IN (SELECT id FROM users WHERE ok = 0 AND made < ?)").bind(t - 14 * DAY), env.DB.prepare("DELETE FROM users WHERE ok = 0 AND made < ?").bind(t - 14 * DAY), env.DB.prepare("DELETE FROM push WHERE uid NOT IN (SELECT id FROM users)")]); }
async function same(a, b) { return await sha("cmp " + a) === await sha("cmp " + b); }
const banned = async (env, ip) => !!ip && !!await one(env, "SELECT 1 AS x FROM bans WHERE ip = ?", ip);

// Проверка сессии. Возвращает пользователя или бросает Stop.
export async function session(env, req, s, waiting = false) {
  await open(env); if (!/^[0-9a-f]{64}$/.test(s || "")) throw new Stop(401, "Войди заново.");
  const ip = from(req), h = await sha("sess " + s);
  const [u, b] = await env.DB.batch([env.DB.prepare("SELECT u.id, u.nick, u.banned, u.ok, u.ip, u.seen, s.seen AS sseen FROM sess s JOIN users u ON u.id = s.uid WHERE s.h = ?").bind(h), env.DB.prepare("SELECT 1 AS x FROM bans WHERE ip = ?").bind(ip)]);
  const user = u.results[0]; if (!user || Date.now() - user.sseen > IDLE) throw new Stop(401, "Войди заново.");
  if (user.banned || b.results.length) throw new Stop(403, "Доступ закрыт владельцем сайта.");
  if (!user.ok && !waiting) throw new Stop(403, "Владелец ещё не подтвердил заявку.");
  // Отметку «был на сайте» пишем не чаще раза в 10 минут, чтобы не тратить лимит записей.
  if (Date.now() - user.sseen > 10 * MIN || (ip && ip !== user.ip)) await env.DB.batch([env.DB.prepare("UPDATE users SET seen = ?, ip = ? WHERE id = ?").bind(Date.now(), ip || user.ip, user.id), env.DB.prepare("UPDATE sess SET seen = ? WHERE h = ?").bind(Date.now(), h)]);
  return user;
}
// Общий вход (один ник и пароль на всех) выключен, пока администратор сам не включит его в «Доступах».
// Запись в базе называется common: старая, shared, осталась от времени, когда вход был включён для всех, её не читаем.
export const shared = async env => (await env.DB.prepare("SELECT v FROM live WHERE k = 'common'").first("v").catch(() => null)) === "on";
export async function blockedIp(env, req) { try { await open(env); return await banned(env, from(req)); } catch { return false; } }

const token = () => hex(crypto.getRandomValues(new Uint8Array(32))), HEX = /^[0-9a-f]{64}$/;
// Хеш своего пароля. d считает браузер: PBKDF2 из ника и пароля, 600 000 шагов. Здесь добавляется секрет сервера.
async function own(env, lc, d) { const k = await crypto.subtle.importKey("raw", await sub(env, "own"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return "h:" + hex(await crypto.subtle.sign("HMAC", k, enc.encode(lc + " " + d))); }
const flag = async (env, k) => (await env.DB.prepare("SELECT v FROM live WHERE k = ?").bind(k).first("v")) !== "off";
export const regOn = env => flag(env, "reg");

// Заявка с сайта: человек сам придумал ник и пароль, а войдёт после подтверждения в «Доступах».
async function register(env, req, j) {
  const ip = from(req), nick = tidy(j.n), lc = low(nick); if (await banned(env, ip)) throw new Stop(403, "Доступ закрыт владельцем сайта.");
  if (!await flag(env, "reg")) throw new Stop(403, "Владелец сейчас не принимает заявки.");
  if (nick.length < 2 || nick.length > 32 || lc.length > 32) throw new Stop(400, "Ник должен быть от 2 до 32 символов."); if (/[\p{C}\p{Zl}\p{Zp}]/u.test(nick)) throw new Stop(400, "В нике есть невидимые символы. Напиши его заново."); if (!HEX.test(j.d || "")) throw new Stop(400, "Плохой запрос");
  await attempt(env, "r " + ip, 8);
  const c = await one(env, "SELECT COUNT(*) AS n, SUM(ok = 0) AS w, SUM(ok = 0 AND ip = ?1) AS mine, SUM(lc = ?2) AS taken FROM users", ip, lc);
  if (c.taken) throw new Stop(409, "Такой ник уже занят. Придумай другой."); if (c.mine >= 2) throw new Stop(429, "С твоего адреса уже есть две заявки. Дождись ответа владельца."); if (c.w >= 30 || c.n >= 300) throw new Stop(429, "Заявок сейчас слишком много. Попробуй позже.");
  const s = token(), t = Date.now(), u = await env.DB.prepare("INSERT INTO users (nick, lc, pw, note, made, ip, ok) SELECT ?1, ?2, ?3, ?4, ?5, ?6, 0 WHERE (SELECT COUNT(*) FROM users WHERE ok = 0) < 30 AND (SELECT COUNT(*) FROM users WHERE ok = 0 AND ip = ?6) < 2 ON CONFLICT (lc) DO NOTHING RETURNING id").bind(nick, lc, await own(env, lc, j.d), tidy(j.note).replace(/[\p{C}\p{Zl}\p{Zp}]/gu, " ").slice(0, 80), t, ip).first();
  if (!u) throw new Stop(409, "Не вышло: ник уже занят или заявок слишком много. Попробуй ещё раз.");
  await run(env, "INSERT INTO sess (h, uid, made, seen) VALUES (?, ?, ?, ?)", await sha("sess " + s), u.id, t, t); return { s, n: nick, wait: true };
}

async function login(env, req, j) {
  const ip = from(req), lc = low(j.n).slice(0, 32); if (await banned(env, ip)) throw new Stop(403, "Доступ закрыт владельцем сайта.");
  const u = await one(env, "SELECT id, nick, pw, banned, ok FROM users WHERE lc = ?", lc);
  // Свой пароль браузер не присылает, только хеш. Обычный пароль, который выдал администратор, спрашиваем вторым запросом.
  if (j.p === undefined && !u?.pw.startsWith("h:")) return { p: true };
  await attempt(env, "u " + ip, 12); if (u) await attempt(env, "n " + lc, 40); // второй счётчик: один ник подбирают с разных адресов
  const pw = u && (u.pw.startsWith("h:") ? u.pw : await unbox(env, u.pw)), mine = !!pw && u.pw.startsWith("h:"), given = mine ? HEX.test(j.d || "") && await own(env, lc, j.d) : tidy(j.p);
  if (!u || !pw || !given || !await same(pw, given)) throw new Stop(401, "Ник или пароль не подошёл.");
  if (u.banned) throw new Stop(403, "Доступ закрыт владельцем сайта.");
  const s = token(), t = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sess (h, uid, made, seen) VALUES (?, ?, ?, ?)").bind(await sha("sess " + s), u.id, t, t),
    env.DB.prepare("DELETE FROM sess WHERE uid = ?1 AND h NOT IN (SELECT h FROM sess WHERE uid = ?1 ORDER BY seen DESC LIMIT 5)").bind(u.id), // не больше пяти устройств
    env.DB.prepare("UPDATE users SET seen = ?, ip = ? WHERE id = ?").bind(t, ip, u.id)]);
  await clear(env, "u " + ip, "n " + lc);
  return u.ok ? { s, n: u.nick, k: await keys(env, j.e) } : { s, n: u.nick, wait: true };
}
// Ключ выдаём только к недавним выпускам. Иначе можно было бы запастись ключами на будущее и читать цены после бана.
async function keys(env, list) { const o = {}, t = Date.now() / 1000; for (const e of (Array.isArray(list) ? list : []).slice(0, 6)) if (/^\d{1,12}$/.test(String(e)) && e < t + 120 && e > t - 7 * 86400) o[e] = await priceKey(env, e); return o; }

// ---------- администратор ----------
// Сессии администратора лежат в sess с uid = 0. В их хеш входит пароль: сменил ADMIN_PASSWORD, и все старые входы погасли.
const admHash = async (env, s) => sha("adm " + await sha("cmp " + tidy(env.ADMIN_PASSWORD)) + s);
async function adminSession(env, req, s) {
  if (!/^[0-9a-f]{64}$/.test(s || "")) throw new Stop(401, "Войди заново.");
  const r = env.ADMIN_PASSWORD && await one(env, "SELECT made FROM sess WHERE h = ? AND uid = 0", await admHash(env, s)); if (!r || Date.now() - r.made > ADM) throw new Stop(401, "Войди заново.");
}
// ---------- вход с кодом из телефона (TOTP, RFC 6238) ----------
// Секрет хранится зашифрованным вместе с отпечатком пароля администратора. Сменил ADMIN_PASSWORD на GitHub, и вход с кодом
// сбрасывается: это способ вернуться, если потерял и телефон, и запасные коды.
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function toB32(a) { let s = "", v = 0, n = 0; for (const b of a) { v = v << 8 | b; n += 8; while (n >= 5) { n -= 5; s += B32[v >>> n & 31]; v &= (1 << n) - 1; } } return n ? s + B32[v << 5 - n & 31] : s; }
function fromB32(s) { const o = []; let v = 0, n = 0; for (const c of s) { v = v << 5 | B32.indexOf(c); n += 5; if (n >= 8) { n -= 8; o.push(v >>> n & 255); v &= (1 << n) - 1; } } return new Uint8Array(o); }
export async function totp(secret, step) {
  const k = await crypto.subtle.importKey("raw", fromB32(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]), m = new DataView(new ArrayBuffer(8)); m.setUint32(0, Math.floor(step / 2 ** 32)); m.setUint32(4, step >>> 0);
  const h = new DataView(await crypto.subtle.sign("HMAC", k, m.buffer)), i = h.getUint8(19) & 15; return String((h.getUint32(i) & 0x7fffffff) % 1e6).padStart(6, "0");
}
const stepNow = () => Math.floor(Date.now() / 3e4), pwMark = env => sha("totp " + tidy(env.ADMIN_PASSWORD));
async function matches(secret, code, after = 0) { const n = stepNow(); for (const s of [n, n - 1, n + 1]) if (s > after && await same(await totp(secret, s), code)) return s; return 0; }
async function twoGet(env) { const v = await env.DB.prepare("SELECT v FROM live WHERE k = 'totp'").first("v"); if (!v) return null; const t = JSON.parse(await unbox(env, v) || "null"); return t && t.ph === await pwMark(env) ? { ...t, raw: v } : null; }
const bare = c => String(c ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
// Проверяет код и сразу гасит его, чтобы подсмотренный код не сработал второй раз. Больше 20 неверных кодов в день не принимаем.
async function useCode(env, two, code) {
  const c = bare(code), { raw, ...t } = two, day = "c " + Math.floor(Date.now() / DAY);
  const n = await env.DB.prepare("INSERT INTO fails (ip, n, t) VALUES (?1, 1, ?2) ON CONFLICT (ip) DO UPDATE SET n = n + 1, t = ?2 RETURNING n").bind(day, Date.now()).first("n"); if (n > 20) throw new Stop(429, "Сегодня было слишком много неверных кодов. Попробуй завтра или смени ADMIN_PASSWORD на GitHub.");
  if (/^\d{6}$/.test(c)) { const s = await matches(t.k, c, t.last); if (!s) return false; t.last = s; } else { const h = await sha("backup " + c), i = t.codes.indexOf(h); if (i < 0) return false; t.codes.splice(i, 1); }
  if (!await env.DB.prepare("UPDATE live SET v = ? WHERE k = 'totp' AND v = ? RETURNING k").bind(await box(env, JSON.stringify(t)), raw).first()) return false;
  await run(env, "UPDATE fails SET n = n - 1 WHERE ip = ?", day); return true;
}
const ABC = "abcdefghjkmnpqrstuvwxyz23456789";
export const newPass = () => { const r = crypto.getRandomValues(new Uint8Array(40)); let s = ""; for (const x of r) { if (x < 248 && s.length < 10) s += ABC[x % 31]; } return s.length === 10 ? s : newPass(); };
const num = v => { const n = Number(v); if (!Number.isInteger(n) || n < 1) throw new Stop(400, "Нет такого пользователя."); return n; };
const ADMIN = {
  async list(env, req) {
    const [u, b, s, c] = await env.DB.batch([env.DB.prepare("SELECT id, nick, pw, note, banned, made, seen, ip, ok FROM users ORDER BY banned, lc"), env.DB.prepare("SELECT ip, note, at FROM bans ORDER BY at DESC"), env.DB.prepare("SELECT uid, COUNT(*) AS n FROM sess WHERE uid > 0 GROUP BY uid"), env.DB.prepare("SELECT v FROM live WHERE k = 'common'")]), two = await twoGet(env);
    const dev = Object.fromEntries(s.results.map(x => [x.uid, x.n]));
    return { users: await Promise.all(u.results.map(async x => ({ ...x, own: x.pw.startsWith("h:"), pw: x.pw.startsWith("h:") ? null : await unbox(env, x.pw), dev: dev[x.id] || 0 }))), bans: b.results, shared: c.results[0]?.v === "on", ip: from(req), weak: tidy(env.ADMIN_PASSWORD).length < 12, reg: await flag(env, "reg"), two: !!two, left: two?.codes.length ?? 0 };
  },
  async approve(env, req, j) { await run(env, "UPDATE users SET ok = 1 WHERE id = ?", num(j.id)); },
  async reject(env, req, j) {
    const id = num(j.id), u = await one(env, "SELECT nick, ip FROM users WHERE id = ? AND ok = 0", id); if (!u) throw new Stop(404, "Этой заявки уже нет."); if (j.ip && u.ip && u.ip === from(req)) throw new Stop(400, "Это твой собственный IP. Отклони заявку без бана.");
    await env.DB.batch([env.DB.prepare("DELETE FROM sess WHERE uid = ?").bind(id), env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id), ...(j.ip && u.ip ? [env.DB.prepare("INSERT INTO bans (ip, note, at) VALUES (?, ?, ?) ON CONFLICT (ip) DO UPDATE SET note = excluded.note").bind(u.ip, "заявка " + u.nick, Date.now())] : [])]);
  },
  async reqs(env) { return { ids: (await env.DB.prepare("SELECT id FROM users WHERE ok = 0 ORDER BY id").all()).results.map(x => x.id) }; },
  async reg(env, req, j) { await run(env, "INSERT INTO live (k, v) VALUES ('reg', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", j.on ? "on" : "off"); },
  // Вход с кодом: tfnew выдаёт секрет, tfon включает после верного кода, tfoff выключает по коду.
  async tfnew(env) {
    if (await twoGet(env)) throw new Stop(400, "Вход с кодом уже включён."); const k = toB32(crypto.getRandomValues(new Uint8Array(20)));
    await run(env, "INSERT INTO live (k, v) VALUES ('totp-new', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", await box(env, JSON.stringify({ k, t: Date.now() })));
    return { k, u: `otpauth://totp/STALZONE:dostupy?secret=${k}&issuer=STALZONE` };
  },
  async tfon(env, req, j) {
    await attempt(env, "c on", 15); if (await twoGet(env)) throw new Stop(400, "Вход с кодом уже включён.");
    const v = await env.DB.prepare("SELECT v FROM live WHERE k = 'totp-new'").first("v"), n = v && JSON.parse(await unbox(env, v) || "null"); if (!n || Date.now() - n.t > 60 * MIN) throw new Stop(400, "Прошло больше часа. Начни настройку заново.");
    const last = /^\d{6}$/.test(bare(j.c)) && await matches(n.k, bare(j.c)); if (!last) throw new Stop(400, "Код не подошёл. Впиши свежие 6 цифр и проверь, что время на телефоне ставится автоматически.");
    const codes = Array.from({ length: 8 }, newPass); await env.DB.batch([env.DB.prepare("INSERT INTO live (k, v) VALUES ('totp', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(await box(env, JSON.stringify({ k: n.k, last, ph: await pwMark(env), codes: await Promise.all(codes.map(c => sha("backup " + c))) }))), env.DB.prepare("DELETE FROM live WHERE k = 'totp-new'"), env.DB.prepare("DELETE FROM sess WHERE uid = 0 AND h <> ?").bind(await admHash(env, j.a)), env.DB.prepare("DELETE FROM fails WHERE ip = 'c on'")]);
    return { codes: codes.map(c => c.slice(0, 5) + "-" + c.slice(5)) };
  },
  async tfoff(env, req, j) { const two = await twoGet(env); if (!two) return; if (!await useCode(env, two, j.c)) throw new Stop(400, "Код не подошёл."); await env.DB.batch([env.DB.prepare("DELETE FROM live WHERE k = 'totp'"), env.DB.prepare("DELETE FROM sess WHERE uid = 0 AND h <> ?").bind(await admHash(env, j.a))]); },
  async add(env, req, j) {
    const nick = tidy(j.n).slice(0, 32), pw = tidy(j.p) || newPass(); if (nick.length < 2) throw new Stop(400, "Ник слишком короткий, нужно от 2 символов."); if (pw.length < 8 || pw.length > 64) throw new Stop(400, "Пароль должен быть от 8 до 64 символов.");
    if (await one(env, "SELECT 1 AS x FROM users WHERE lc = ?", low(nick))) throw new Stop(409, "Такой ник уже есть.");
    if ((await one(env, "SELECT COUNT(*) AS n FROM users")).n >= 300) throw new Stop(400, "Уже 300 пользователей, это предел.");
    await run(env, "INSERT INTO users (nick, lc, pw, note, made) VALUES (?, ?, ?, ?, ?)", nick, low(nick), await box(env, pw), tidy(j.note).slice(0, 80), Date.now()); return { n: nick, p: pw };
  },
  async pass(env, req, j) { const id = num(j.id), pw = tidy(j.p) || newPass(); if (pw.length < 8 || pw.length > 64) throw new Stop(400, "Пароль должен быть от 8 до 64 символов."); await env.DB.batch([env.DB.prepare("UPDATE users SET pw = ? WHERE id = ?").bind(await box(env, pw), id), env.DB.prepare("DELETE FROM sess WHERE uid = ?").bind(id)]); return { p: pw }; },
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
  async shared(env, req, j) { await run(env, "INSERT INTO live (k, v) VALUES ('common', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", j.on ? "on" : "off"); },
  async bye(env, req, j) { await run(env, "DELETE FROM sess WHERE h = ? AND uid = 0", await admHash(env, j.a)); },
};

// Все запросы: POST с JSON в теле. Ничего секретного в адрес не пишем.
export async function users(req, env, path) {
  // Управление пользователями доступно только из приложения «Доступы», у него свой адрес. Сайту с ценами эта часть закрыта.
  const site = path.startsWith("/admin/") ? env.ADMIN_ORIGIN : env.SITE_ORIGIN, o = req.headers.get("origin"), h = { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": site, "Cache-Control": "no-store", Vary: "Origin" };
  const out = (status, body) => new Response(JSON.stringify(body), { status, headers: h });
  if (req.method !== "POST") return out(405, { error: "Нужен POST" }); if (o !== site) return out(403, { error: "Чужой сайт" });
  try {
    const j = parse(await body(req, 4000)); await open(env);
    if (path === "/login") return out(200, await login(env, req, j));
    if (path === "/register") return out(200, await register(env, req, j));
    if (path === "/wait") { const u = await session(env, req, j.s, true); if (u.ok && !u.seen) await run(env, "UPDATE users SET seen = ? WHERE id = ?", Date.now(), u.id); return out(200, u.ok ? { n: u.nick, k: await keys(env, j.e) } : { wait: true, n: u.nick }); }
    if (path === "/cancel") { const h = await sha("sess " + String(j.s)); await env.DB.batch([env.DB.prepare("DELETE FROM users WHERE ok = 0 AND id = (SELECT uid FROM sess WHERE h = ?)").bind(h), env.DB.prepare("DELETE FROM sess WHERE h = ? AND uid > 0").bind(h)]); return out(200, {}); }
    if (path === "/key") { const u = await session(env, req, j.s); return out(200, { n: u.nick, k: await keys(env, j.e) }); }
    if (path === "/push") return out(200, await subscribe(env, await session(env, req, j.s), j));
    if (path === "/player") return out(200, await player(env, await session(env, req, j.s), j));
    if (path === "/clans") { await session(env, req, j.s); return new Response(await clans(env), { headers: h }); }
    if (path === "/logout") { await run(env, "DELETE FROM sess WHERE h = ? AND uid > 0", await sha("sess " + String(j.s))); return out(200, {}); }
    if (path === "/admin/login") {
      if (!env.ADMIN_PASSWORD) return out(503, { error: "Пароль администратора ещё не задан.", setup: true });
      const ip = from(req); await attempt(env, "a " + ip, 8); await attempt(env, "a all", 30);
      if (!await same(tidy(env.ADMIN_PASSWORD), tidy(j.p))) return out(401, { error: "Пароль не подошёл." });
      // Счётчик попыток обнуляем только после кода, иначе с украденным паролем можно было бы перебирать коды без конца.
      const two = await twoGet(env); if (two && !j.c) return out(200, { code: true }); if (two && !await useCode(env, two, j.c)) return out(401, { error: "Код не подошёл. Дождись нового и впиши ещё раз.", code: true });
      const a = token(), t = Date.now(); await run(env, "INSERT INTO sess (h, uid, made, seen) VALUES (?, 0, ?, ?)", await admHash(env, a), t, t); await clear(env, "a " + ip, "a all"); return out(200, { a });
    }
    const act = path.startsWith("/admin/") && Object.hasOwn(ADMIN, path.slice(7)) && ADMIN[path.slice(7)]; if (!act) return out(404, { error: "Нет такого адреса" });
    await adminSession(env, req, j.a); return out(200, await act(env, req, j) || {});
  } catch (e) { if (e instanceof Stop) return out(e.status, { error: e.message }); console.log("Ошибка: " + e.message); return out(500, { error: "Сервер не ответил, попробуй ещё раз." }); }
}
export { Stop };
