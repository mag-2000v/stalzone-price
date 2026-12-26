// Вход по нику и паролю. Если в GitHub Secrets есть SITE_PASSWORD (и SITE_NICK), перед публикацией шифрует файлы с ценами (AES-256-GCM).
// Без пароля их не открыть и по прямой ссылке. Ключ получается из ника и пароля через PBKDF2, сами они в файлы и журнал не пишутся.
// Конверт хранит ключ файла в трёх закрытых копиях: k открывается общим ником и паролем, u ключом, который сервер входа
// выдаёт пользователям со своим ником (e: номер выпуска, у забаненного нового ключа не будет), r ключом робота, чтобы история
// цен не потерялась при смене пароля. В d лежат сжатые и зашифрованные данные. Общий вход можно выключить, тогда k нет.
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, pbkdf2Sync, randomBytes } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";

// SALT и ROUNDS должны совпадать с site/app.js.
const SALT = "stalzone-price mag-2000v", ROUNDS = 600_000;
// Большие и маленькие буквы в нике не важны, в пароле важны.
const clean = s => (s || "").trim().normalize("NFKC"), pass = clean(process.env.SITE_PASSWORD), nick = clean(process.env.SITE_NICK).toLowerCase(), master = process.env.STALZONE_CLIENT_SECRET || "";
const user = pass ? pbkdf2Sync(pass, SALT + (nick && " " + nick), ROUNDS, 32, "sha256") : null, robot = master ? Buffer.from(hkdfSync("sha256", master, SALT, "robot", 32)) : null;
// Тот же расчёт в cloudflare/src/users.js, функция priceKey.
const E = Math.floor(Date.now() / 1000), folk = master ? createHmac("sha256", Buffer.from(hkdfSync("sha256", master, SALT, "users", 32))).update(String(E)).digest() : null;
let common = true; // общий вход включён
const hex = s => createHash("sha256").update(s).digest("hex");
// Пропуск к живым лотам на Cloudflare для общего входа. В открытый watch.json кладём только его хеш. У робота пропуск свой.
const people = user ? hex("live " + user.toString("base64")) : "";
export const token = master ? "r:" + Buffer.from(hkdfSync("sha256", master, SALT, "live", 32)).toString("hex") : people;
export const isSealed = t => t.startsWith('{"lock"');

function shutBox(key, data) { const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv); return Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]).toString("base64"); }
function openBox(key, text) { const b = Buffer.from(text, "base64"), c = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12)); c.setAuthTag(b.subarray(-16)); return Buffer.concat([c.update(b.subarray(12, -16)), c.final()]); }
// own: открыть сможет только робот.
export function seal(text, own = false) {
  const key = randomBytes(32);
  return JSON.stringify({ lock: 1, nick: nick ? 1 : 0, updated: JSON.parse(text).updated, ...(common && user && !own && { k: shutBox(user, key) }), ...(folk && !own && { e: E, u: shutBox(folk, key) }), ...(robot && { r: shutBox(robot, key) }), d: shutBox(key, gzipSync(text, { level: 9 })) });
}
export function unseal(text) {
  if (!isSealed(text)) return text;
  const j = JSON.parse(text);
  for (const [k, box] of [[robot, j.r], [user, j.k]]) if (k && box) try { return gunzipSync(openBox(openBox(k, box), j.d)).toString("utf8"); } catch { /* другой ключ */ }
  throw new Error("файл закрыт другим паролем");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] || "site";
  if (!user) console.log(nick ? "::warning::Есть только ник, без пароля сайт остаётся открытым для всех." : "Пароля нет, сайт открыт для всех.");
  else {
    // Не выключен ли общий вход в приложении администратора. Если сервер не ответил, оставляем как в прошлый раз.
    if (process.env.LIVE_URL && folk) {
      const base = new URL("/mode", process.env.LIVE_URL); let ok = false, was = false;
      for (let i = 0; i < 3 && !ok; i++) try { const r = await fetch(base, { signal: AbortSignal.timeout(10000) }); if (r.ok) { common = (await r.json()).shared !== false; ok = true; } } catch { /* попробуем ещё раз */ }
      if (!ok && process.env.PREV_URL) try { const t = await (await fetch(process.env.PREV_URL.replace("prices.json", "fast.json"))).text(); if (isSealed(t)) { common = !!JSON.parse(t).k; was = true; } } catch { /* ниже */ }
      // Не знаем, выключен ли общий вход: не публикуем, чтобы случайно его не вернуть. Старый сайт остаётся на месте.
      if (!ok && !was) throw new Error("Не удалось узнать, включён ли общий вход.");
    }
    if ([...pass].length < 8) console.log("::warning::Пароль короче 8 символов, его легко подобрать. Лучше взять длиннее.");
    for (const f of ["prices.json", "fast.json", "hist.json", "mods.json"]) await writeFile(`${dir}/${f}`, seal(await readFile(`${dir}/${f}`, "utf8")));
    const w = JSON.parse(await readFile(`${dir}/watch.json`, "utf8")); await writeFile(`${dir}/watch.json`, JSON.stringify({ ...w, lock: hex(people) }));
    const html = await readFile(`${dir}/index.html`, "utf8"), out = html.replace('<meta name="lock" content="">', '<meta name="lock" content="1">');
    if (out === html) throw new Error('В index.html нет <meta name="lock" content="">');
    await writeFile(`${dir}/index.html`, out);
    if (!common) console.log("Общий вход выключен, зайти можно только под своим ником.");
    console.log(nick ? "Вход по нику и паролю включён, цены зашифрованы." : "::warning::Вход включён только по паролю: секрета SITE_NICK нет, подойдёт любой ник.");
  }
}
