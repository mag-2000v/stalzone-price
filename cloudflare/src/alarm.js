// Таймеры выброса и снежных бурь и уведомления о них на телефоны и ПК.
// Время выброса отдаёт API игры. Следующий приходит через 2 ч 26 мин – 3 ч 56 мин после начала прошлого: заранее точное время не знает никто.
// Время бурь API не отдаёт, считаем его от конца выброса: первая примерно через 5 минут, вторая через 70 минут после первой.
// Интервалы бурь: github.com/coldteacup/sz-storm и lunar-zone.com, погрешность около 3 минут. Две бури между выбросами: патч 09.12.2026.
import { box, unbox, Stop, attempt, sha } from "./users.js";
const MIN = 6e4, EARLY = 146 * MIN, LATE = 236 * MIN, LASTS = 4 * MIN, AFTER = 5 * MIN, STORM = 1840e3, PAUSE = 4230e3;
const SEASON = [Date.parse("2026-12-09T06:00:00Z"), Date.parse("2027-02-03T06:00:00Z")]; // по патчу бури идут до 3 февраля
const KINDS = ["storm", "emission", "after"], SAVE = "INSERT INTO live (k, v) VALUES ('when', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v";
const enc = new TextEncoder(), ms = t => { const x = Date.parse(t || ""); return x > 0 ? x : 0; };

// w: s и e начало и конец прошлого выброса, c начало идущего (0, если его нет), t когда спрашивали игру, n последние уведомления.
export function storms(w) {
  const end = w.c ? w.c + LASTS : w.e; if (!end) return [];
  const a = end + AFTER, b = a + STORM + PAUSE; return [[a, a + STORM], [b, b + STORM]].filter(x => x[0] >= SEASON[0] && x[0] < SEASON[1]);
}
export function view(w, now = Date.now()) {
  const from = w.c || w.s; if (!from) return null;
  return { s: w.s, e: w.e, c: w.c, t: w.t, from: from + EARLY, to: from + LATE, till: w.c ? w.c + LASTS : 0, storms: storms(w), season: SEASON[1], notes: (w.n || []).filter(x => now - x.at < 10 * MIN).map(({ id, k, at, t, b }) => ({ id, k, at, t, b })) };
}
// Какие уведомления пора отправить. till: после этого времени уведомление уже бесполезно.
export function ready(w, now) {
  const L = [], add = (id, k, at, till, t, b) => { if (now >= at && now < till && !(w.n || []).some(x => x.id === id)) L.push({ id, k, at: now, till, t, b, p: 0 }); }, left = t => Math.max(1, Math.round((t - now) / MIN));
  storms(w).forEach(([a], i) => { if (!w.c) add(`storm${i + 1}-${w.e}`, "storm", a - 5 * MIN, a + 3 * MIN, "Скоро снежная буря", a > now + 45e3 ? `Начнётся примерно через ${left(a)} мин и продлится полчаса.` : "Начинается прямо сейчас и продлится полчаса."); });
  if (w.c) add("now-" + w.c, "emission", w.c - MIN, w.c + LASTS, "Начался выброс", `Срочно в укрытие! Закончится примерно через ${left(w.c + LASTS)} мин.`);
  else {
    add("soon-" + w.s, "emission", w.s + EARLY, w.s + EARLY + 10 * MIN, "Выброс может начаться в любую минуту", "С прошлого прошло 2 ч 26 мин. Новый придёт в ближайшие полтора часа, держись рядом с укрытием.");
    add("after-" + w.e, "after", w.e, w.e + 10 * MIN, "Выброс закончился", "Артефакты появляются ближайшие 30 минут.");
  }
  return L;
}
const load = async env => JSON.parse(await env.DB.prepare("SELECT v FROM live WHERE k = 'when'").first("v").catch(() => null) || "{}");
const save = (env, w) => env.DB.prepare(SAVE).bind(JSON.stringify(w)).run();

// Раз в минуту. Пока выброс возможен или идёт, спрашиваем игру дважды за минуту, чтобы предупредить быстрее.
// halt.on останавливает проверку лотов в этой минуте: рассылка важнее, а запросов за запуск можно сделать только 50.
export async function watch(env, halt, begun = Date.now(), pause = ms => new Promise(r => setTimeout(r, ms))) {
  let w = await load(env), room = 12;
  const step = async () => {
    const now = Date.now(), L = ready(w, now); if (L.length) { w.n = [...(w.n || []), ...L].slice(-8); await save(env, w); }
    const sent = await deliver(env, w, room, halt); room -= sent;
  };
  await step(); // бури и «может начаться» известны заранее, их не держим в ожидании ответа игры
  for (let i = 0; i < 2; i++) {
    const old = JSON.stringify([w.s, w.e, w.c]), stale = Date.now() - (w.t || 0) > 9 * MIN;
    try {
      const r = await fetch(`${env.API_URL}/${env.REGION}/emission`, { headers: { "Client-Id": env.STALZONE_CLIENT_ID, "Client-Secret": env.STALZONE_CLIENT_SECRET }, signal: AbortSignal.timeout(20000) });
      if (r.ok) {
        const j = await r.json(), c = ms(j.currentStart), s = ms(j.previousStart), e = ms(j.previousEnd), now = Date.now();
        if (s || c) w = { ...w, s: s || w.s || 0, e: e || (s ? s + LASTS : w.e || 0), c: c && now - c < 15 * MIN && c !== s ? c : 0, t: now };
        if (JSON.stringify([w.s, w.e, w.c]) !== old || stale) await save(env, w);
      } else await r.body?.cancel();
    } catch { /* игра не ответила, спросим через минуту */ }
    await step();
    const hot = w.c || Date.now() - w.s > EARLY - 2 * MIN; if (i || !hot || Date.now() - begun > 26e3) break;
    await pause(Math.max(0, begun + 30e3 - Date.now()));
  }
  return 12 - room;
}
// Ночью, с 23 до 8 по часам человека, молчим, если он так попросил.
const asleep = (x, now) => { const h = new Date(now + x.tz * MIN).getUTCHours(); return x.quiet && (h >= 23 || h < 8); };
async function deliver(env, w, room, halt) {
  let sent = 0;
  for (const n of w.n || []) {
    if (n.done || Date.now() > n.till) continue; const left = room - sent; if (left < 1) break;
    const L = await env.DB.prepare("SELECT p.id, p.ep, p.pk, p.au, p.quiet, p.tz FROM push p JOIN users u ON u.id = p.uid WHERE u.ok = 1 AND u.banned = 0 AND p.id > ? AND p.kinds LIKE ? ORDER BY p.id LIMIT ?").bind(n.p || 0, `%,${n.k},%`, left).all().then(r => r.results, () => []);
    n.p = L.at(-1)?.id ?? n.p; if (L.length < left) n.done = 1;
    await save(env, w); // место в очереди записываем до отправки, чтобы сбой не прислал одно и то же дважды
    const go = L.filter(x => !asleep(x, Date.now())); if (!go.length) continue; halt.on = go.length > 3; sent += go.length;
    const out = await Promise.all(go.map(x => push(env, x, n).catch(() => 0))), dead = go.filter((x, i) => out[i] === 404 || out[i] === 410);
    if (dead.length) await env.DB.batch(dead.map(x => env.DB.prepare("DELETE FROM push WHERE id = ?").bind(x.id)));
    console.log(`Уведомление «${n.t}»: отправлено ${out.filter(s => s >= 200 && s < 300).length} из ${go.length}`);
  }
  return sent;
}

// ---------- отправка: Web Push, RFC 8291 и 8292 ----------
const b64u = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), un = t => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const cat = (...L) => { const o = new Uint8Array(L.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of L) { o.set(x, i); i += x.length; } return o; };
const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), n * 8));
// Пара ключей сайта для уведомлений. Создаётся один раз и лежит в базе зашифрованной.
let pair; export const vapid = env => pair ??= (async () => {
  const read = () => env.DB.prepare("SELECT v FROM live WHERE k = 'vapid'").first("v"); let v = await read();
  if (!v) {
    const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]), j = { pub: b64u(await crypto.subtle.exportKey("raw", k.publicKey)), key: await crypto.subtle.exportKey("jwk", k.privateKey) };
    await env.DB.prepare("INSERT INTO live (k, v) VALUES ('vapid', ?) ON CONFLICT (k) DO NOTHING").bind(await box(env, JSON.stringify(j))).run(); v = await read();
  }
  const j = JSON.parse(await unbox(env, v)); return { pub: j.pub, key: await crypto.subtle.importKey("jwk", j.key, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]), jwt: {} };
})().catch(e => { pair = null; throw e; });
export async function seal(pk, au, text) {
  const ua = un(pk), auth = un(au), salt = crypto.getRandomValues(new Uint8Array(16)), me = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]), mine = new Uint8Array(await crypto.subtle.exportKey("raw", me.publicKey));
  const both = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []) }, me.privateKey, 256));
  const ikm = await hkdf(auth, both, cat(enc.encode("WebPush: info\0"), ua, mine), 32), cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), iv = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]), cat(enc.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, c);
}
async function push(env, x, n) {
  const v = await vapid(env), aud = new URL(x.ep).origin, now = Math.floor(Date.now() / 1e3); let t = v.jwt[aud];
  if (!t || t.exp - now < 3600) { const exp = now + 12 * 3600, d = b64u(enc.encode('{"typ":"JWT","alg":"ES256"}')) + "." + b64u(enc.encode(JSON.stringify({ aud, exp, sub: env.SITE_ORIGIN + "/stalzone-price/" }))); t = v.jwt[aud] = { exp, s: d + "." + b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, v.key, enc.encode(d))) }; }
  const r = await fetch(x.ep, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(12000), body: await seal(x.pk, x.au, JSON.stringify({ id: n.id, k: n.k, t: n.t, b: n.b })), headers: { Authorization: `vapid t=${t.s}, k=${v.pub}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(Math.max(30, Math.round((n.till - Date.now()) / 1e3))), Urgency: "high" } });
  await r.body?.cancel(); return r.status;
}
// Адрес для уведомлений даёт браузер. Принимаем только адреса известных служб, чтобы сервер нельзя было натравить на чужой сайт.
const SERVICE = /^(fcm\.googleapis\.com|jmt17\.google\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)+notify\.windows\.com|([\w-]+\.)*push\.apple\.com)$/;
// Включить, поменять или выключить уведомления на этом устройстве. Уведомления получает только тот, кто вошёл под своим ником.
export async function subscribe(env, u, j) {
  let url; try { url = new URL(String(j.ep)); } catch { throw new Stop(400, "Плохой запрос"); }
  if (url.protocol !== "https:" || url.port || url.username || url.href.length > 1200 || !SERVICE.test(url.hostname)) throw new Stop(400, "Уведомления этого браузера пока не поддерживаются. Попробуй Chrome, Edge или Firefox.");
  const kinds = KINDS.filter(k => Array.isArray(j.k) && j.k.includes(k));
  if (!kinds.length) { await env.DB.prepare("DELETE FROM push WHERE ep = ? AND uid = ?").bind(url.href, u.id).run(); return { k: [] }; }
  if (!/^[\w-]{86,88}$/.test(j.pk || "") || !/^[\w-]{21,24}$/.test(j.au || "") || un(j.pk).length !== 65 || un(j.au).length !== 16) throw new Stop(400, "Плохой запрос");
  const tz = Math.max(-840, Math.min(840, Math.round(+j.tz) || 0));
  await env.DB.batch([
    env.DB.prepare("INSERT INTO push (uid, ep, pk, au, kinds, quiet, tz, made) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (ep) DO UPDATE SET uid = excluded.uid, pk = excluded.pk, au = excluded.au, kinds = excluded.kinds, quiet = excluded.quiet, tz = excluded.tz, made = excluded.made").bind(u.id, url.href, j.pk, j.au, `,${kinds.join()},`, j.quiet ? 1 : 0, tz, Date.now()),
    env.DB.prepare("DELETE FROM push WHERE uid = ?1 AND id NOT IN (SELECT id FROM push WHERE uid = ?1 ORDER BY made DESC LIMIT 6)").bind(u.id)]);
  if (!j.test) return { k: kinds };
  await attempt(env, "t " + u.id, 6); const s = await push(env, { ep: url.href, pk: j.pk, au: j.au }, { id: "test-" + Date.now(), k: "test", t: "Уведомления работают", b: "Так придёт сообщение о буре или выбросе.", till: Date.now() + 5 * MIN }).catch(() => 0);
  if (s < 200 || s > 299) throw new Stop(502, `Служба уведомлений ответила ошибкой ${s || "сети"}. Выключи и включи уведомления ещё раз.`); return { k: kinds, sent: true };
}
export async function when(env, now = Date.now()) { return { ...view(await load(env), now), pk: (await vapid(env)).pub }; }
