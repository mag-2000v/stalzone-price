// Готовит site/watch.json: какие вещи Cloudflare проверяет всё время. Главные стоят в начале, всего до 400. Формат строки: [id, 1 если артефакт].
import { readFile, writeFile } from "node:fs/promises";
import "../site/rank.js";
const { prep, watchList } = globalThis.RANK, src = process.env.OUT || "site/prices.json", out = process.env.WATCH_OUT || "site/watch.json";
const { items, updated } = JSON.parse(await readFile(src, "utf8")), { hasQ } = prep(items), list = watchList(items, hasQ, 400);
await writeFile(out, JSON.stringify({ updated, items: list }));
console.log(`Список для живой проверки лотов: ${list.length} вещей`);
