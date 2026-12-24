// Каждую минуту обновляет самые дешёвые лоты вещей из «Топа».
// Всё рассчитано на бесплатный тариф Cloudflare: до 48 запросов за запуск вместе с базой (лимит 50),
// две записи в базу D1 за запуск, то есть 2880 в день (лимит 100 000). В KV столько записей бесплатно нельзя.
const MAIN = 24, EXTRA = 20, PARALLEL = 6, MAX_CHARS = 450_000, KEY = "live";
const TABLE = "CREATE TABLE IF NOT EXISTS live (k TEXT PRIMARY KEY, v TEXT NOT NULL)", READ = "SELECT v FROM live WHERE k = ?";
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

// Первые MAIN вещей проверяем каждый раз, остальные по очереди.
// start: с какой вещи начать, если прошлый запуск остановился на полпути из-за больших ответов.
export function pick(watch, cursor, start = 0) {
  const top = watch.slice(0, MAIN), s = start % (top.length || 1), main = top.slice(s).concat(top.slice(0, s)), rest = watch.slice(MAIN);
  if (!rest.length) return main;
  const from = cursor % rest.length, n = Math.min(EXTRA, rest.length);
  return main.concat(Array.from({ length: n }, (_, i) => rest[(from + i) % rest.length]));
}

export async function update(env, now = Date.now()) {
  if (!env.STALZONE_CLIENT_ID || !env.STALZONE_CLIENT_SECRET) return "Нет ключей STALZONE_CLIENT_ID и STALZONE_CLIENT_SECRET";
  let watch = env.WATCH; // программа для ПК передаёт список сама
  if (!watch) {
    const r = await fetch(env.WATCH_URL, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return "Список вещей не загрузился: HTTP " + r.status;
    watch = (await r.json()).items;
  }
  const saved = await env.DB.batch([env.DB.prepare(TABLE), env.DB.prepare(READ).bind(KEY)]);
  const prev = JSON.parse(saved[1].results[0]?.v || '{"items":{}}'), items = {}, ids = new Set(watch.map(w => w[0]));
  // Запуски Cloudflare могут идти внахлёст, поэтому очередь остальных вещей считаем от номера минуты, а не от прошлой записи.
  const turn = env.WATCH ? prev.cursor || 0 : Math.floor(now / 6e4) * EXTRA, list = pick(watch, turn, prev.start || 0), main = Math.min(MAIN, watch.length);
  // Перед записью перечитываем базу: по каждой вещи остаётся самая свежая проверка.
  async function save(cursor) {
    const last = JSON.parse((await env.DB.batch([env.DB.prepare(TABLE), env.DB.prepare(READ).bind(KEY)]))[1].results[0]?.v || '{"items":{}}'), out = {};
    for (const id of ids) { const a = items[id], b = last.items[id], x = a && b ? (a.t >= b.t ? a : b) : a || b; if (x) out[id] = x; }
    const t = Math.max(...Object.values(out).map(x => x.t));
    await env.DB.prepare("INSERT INTO live (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(KEY, JSON.stringify({ updated: new Date(t).toISOString(), region: env.REGION, cursor, start, items: out })).run();
  }
  const headers = { "Client-Id": env.STALZONE_CLIENT_ID, "Client-Secret": env.STALZONE_CLIENT_SECRET };
  let i = 0, stop = "", chars = 0, ok = 0, start = 0;
  await Promise.all(Array.from({ length: env.PARALLEL || PARALLEL }, async () => {
    while (i < list.length && !stop) {
      const [id, art] = list[i++];
      try {
        const q = await fetch(`${env.API_URL}/${env.REGION}/auction/${id}/lots?additional=true&limit=${art ? 100 : 40}&offset=0&order=asc&sort=buyout_price`, { headers, signal: AbortSignal.timeout(15000) });
        if ([401, 403, 429].includes(q.status)) { stop = "API ответил HTTP " + q.status; await q.body?.cancel(); break; }
        if (!q.ok) { await q.body?.cancel(); continue; }
        const t = await q.text();
        if ((chars += t.length) > (env.MAX_CHARS || MAX_CHARS)) { if (!stop) start = ok < MAIN ? ((prev.start || 0) + ok) % MAIN : 0; stop = "Слишком большой ответ, остальное в следующий раз"; break; }
        const j = JSON.parse(t);
        // f: 1, если пришли все лоты. Тогда вариант без цены значит, что его сейчас не продают.
        items[id] = { t: Date.now(), b: cheapest(j.lots, art), f: (j.total ?? Infinity) <= (j.lots?.length || 0) ? 1 : 0 };
        // Главные вещи записываем сразу, не ждём остальных.
        if (++ok === main && list.length > main) await save(prev.cursor || 0);
      } catch { /* этот предмет останется с прошлыми лотами */ }
    }
  }));
  if (!ok) return stop || "API не отвечает";
  // Очередь остальных вещей сдвигаем ровно на столько, сколько успели проверить.
  const cursor = ((prev.cursor || 0) + Math.max(0, ok - MAIN)) % Math.max(1, watch.length - MAIN);
  await save(cursor);
  return `Обновлено вещей: ${ok}${stop ? ". " + stop : ""}`;
}

// Каждые 30 минут запускает полный сбор цен на GitHub: его собственное расписание опаздывает на часы.
// Нужен секрет GH_TOKEN, ключ GitHub только для этого репозитория с правом Actions. Без него шаг пропускается.
export async function startRobot(env, at) {
  if (!env.GH_TOKEN || !env.GH_REPO || at.getUTCMinutes() % 30 !== 5) return false;
  try {
    const r = await fetch(`https://api.github.com/repos/${env.GH_REPO}/actions/workflows/update.yml/dispatches`, { method: "POST", body: '{"ref":"main"}', signal: AbortSignal.timeout(15000), headers: { Authorization: "Bearer " + env.GH_TOKEN, Accept: "application/vnd.github+json", "User-Agent": "stalzone-live", "X-GitHub-Api-Version": "2022-11-28" } });
    await r.body?.cancel(); console.log("Полный сбор цен: " + (r.ok ? "запущен" : "GitHub ответил HTTP " + r.status)); return r.ok;
  } catch (e) { console.log("Полный сбор цен: GitHub не ответил, " + e.name); return false; }
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(startRobot(env, new Date(event.scheduledTime))); console.log(await update(env)); },
  async fetch(req, env) {
    const h = { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=20" };
    if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    if (new URL(req.url).pathname !== "/") return new Response("{}", { status: 404, headers: h });
    const v = await env.DB.prepare(READ).bind(KEY).first("v").catch(() => null); // до первого запуска таблицы ещё нет
    return new Response(v || '{"items":{}}', { headers: h });
  },
};
