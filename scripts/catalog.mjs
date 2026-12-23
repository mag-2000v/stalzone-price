// Готовит site/catalog.json: все предметы игры, которые можно передать другому игроку. Формат строки: [путь иконки, название, английское название].
import { readFile, writeFile } from "node:fs/promises";
const URL_ = process.env.LISTING_URL || "https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main/global/listing.json", OUT = process.env.CATALOG_OUT || "site/catalog.json";
try {
  const r = await fetch(URL_, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error("HTTP " + r.status);
  const list = (await r.json()).filter(o => !["PERSONAL_ON_GET", "PERSONAL_DROP_ON_GET"].includes(o.status?.state) && o.icon?.startsWith("/icons/") && o.icon.endsWith(".png"));
  const out = list.map(o => { const l = o.name?.lines || {}, ru = l.ru || l.en, en = l.en || ""; return ru && [o.icon.slice(7, -4), ru, en === ru ? "" : en]; }).filter(Boolean);
  const have = new Set(out.map(x => x[0].split("/").pop())), extra = JSON.parse(await readFile(new URL("../data/extra.json", import.meta.url), "utf8")).sold;
  for (const [id, ru, en] of extra) if (!have.has(id)) out.push(["other/x/" + id, ru, en === ru ? "" : en]);
  if (out.length < 1000) throw new Error("слишком короткий список: " + out.length);
  await writeFile(OUT, JSON.stringify(out)); console.log(`Предметов в каталоге: ${out.length}`);
} catch (e) { const n = JSON.parse(await readFile(OUT, "utf8")).length; console.log(`::warning::Каталог не обновился (${e.message}), остаётся прежний: ${n}`); }
