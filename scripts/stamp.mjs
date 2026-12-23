// Перед публикацией: стили кладёт прямо в страницу, а к файлам дописывает ?v=<хеш>.
// Файл с тем же хешем браузер берёт из памяти телефона, не спрашивая сеть.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const dir = process.argv[2] || "site", rd = f => readFile(`${dir}/${f}`), v = async f => createHash("sha1").update(await rd(f)).digest("hex").slice(0, 8);
let html = String(await rd("index.html"));
const files = {}; for (const f of ["rank.js", "app.js", "fast.json", "hist.json", "catalog.json", "mods.js", "mods.json"]) files[f] = await v(f);
for (const f of ["rank.js", "app.js", "fast.json"]) html = html.replace(`"${f}"`, `"${f}?v=${files[f]}"`);
html = html.replace('<meta name="files" content="">', `<meta name="files" content="${Object.entries(files).map(([f, h]) => f + "?v=" + h).join(" ")}">`);
html = html.replace('<link rel="stylesheet" href="style.css">', `<style>${String(await rd("style.css")).trim()}</style>`);
await writeFile(`${dir}/index.html`, html);
console.log("Версии:", files);
