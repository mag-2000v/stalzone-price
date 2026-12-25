// Пароль на вход. Если в GitHub Secrets есть SITE_PASSWORD, перед публикацией шифрует файлы с ценами (AES-256-GCM).
// Без пароля их не открыть и по прямой ссылке. Ключ получается из пароля через PBKDF2, сам пароль в файлы и журнал не пишется.
// Конверт: k и r хранят ключ файла, закрытый паролем (для людей) и ключом игры (для робота, чтобы история цен
// не потерялась при смене пароля), d хранит сжатые и зашифрованные данные.
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createCipheriv, createDecipheriv, createHash, hkdfSync, pbkdf2Sync, randomBytes } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";

// SALT и ROUNDS должны совпадать с site/app.js.
const SALT = "stalzone-price mag-2000v", ROUNDS = 600_000;
const pass = (process.env.SITE_PASSWORD || "").trim().normalize("NFKC"), master = process.env.STALZONE_CLIENT_SECRET || "";
const user = pass ? pbkdf2Sync(pass, SALT, ROUNDS, 32, "sha256") : null, robot = master ? Buffer.from(hkdfSync("sha256", master, SALT, "robot", 32)) : null;
const hex = s => createHash("sha256").update(s).digest("hex");
// Пропуск к живым лотам на Cloudflare. В открытый watch.json кладём только его хеш.
export const token = user ? hex("live " + user.toString("base64")) : "";
export const isSealed = t => t.startsWith('{"lock"');

function shutBox(key, data) { const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv); return Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]).toString("base64"); }
function openBox(key, text) { const b = Buffer.from(text, "base64"), c = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12)); c.setAuthTag(b.subarray(-16)); return Buffer.concat([c.update(b.subarray(12, -16)), c.final()]); }
export function seal(text) {
  const key = randomBytes(32);
  return JSON.stringify({ lock: 1, updated: JSON.parse(text).updated, k: shutBox(user, key), ...(robot && { r: shutBox(robot, key) }), d: shutBox(key, gzipSync(text, { level: 9 })) });
}
export function unseal(text) {
  if (!isSealed(text)) return text;
  const j = JSON.parse(text);
  for (const [k, box] of [[robot, j.r], [user, j.k]]) if (k && box) try { return gunzipSync(openBox(openBox(k, box), j.d)).toString("utf8"); } catch { /* другой ключ */ }
  throw new Error("файл закрыт другим паролем");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] || "site";
  if (!user) console.log("Пароля нет, сайт открыт для всех.");
  else {
    if ([...pass].length < 8) console.log("::warning::Пароль короче 8 символов, его легко подобрать. Лучше взять длиннее.");
    for (const f of ["prices.json", "fast.json", "hist.json", "mods.json"]) await writeFile(`${dir}/${f}`, seal(await readFile(`${dir}/${f}`, "utf8")));
    const w = JSON.parse(await readFile(`${dir}/watch.json`, "utf8")); await writeFile(`${dir}/watch.json`, JSON.stringify({ ...w, lock: hex(token) }));
    const html = await readFile(`${dir}/index.html`, "utf8"), out = html.replace('<meta name="lock" content="">', '<meta name="lock" content="1">');
    if (out === html) throw new Error('В index.html нет <meta name="lock" content="">');
    await writeFile(`${dir}/index.html`, out);
    console.log("Пароль включён, цены зашифрованы.");
  }
}
