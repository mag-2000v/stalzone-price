// Готовит site/gear.json для калькулятора сборок: броня, контейнеры, рюкзаки и артефакты с характеристиками.
// Запуск: node scripts/gear.mjs <папка с базой EXBO>/global/items
import { readFile, readdir, writeFile } from "node:fs/promises";
const dir = process.argv[2], OUT = process.env.GEAR_OUT || "site/gear.json";
const r3 = n => Math.round(n * 1000) / 1000, stats = {}; // ключ: [название, единица]
async function read(path) {
  const j = JSON.parse(await readFile(path, "utf8")), out = { s: {}, bad: {}, info: {} };
  for (const b of j.infoBlocks || []) for (const e of b.elements || [b]) {
    if (e.type === "text") continue;
    const n = e.name || e.key || {}, full = n.key || "", k = full.split(".").pop();
    if (e.type === "key-value") { out.info[k] = e.value?.lines?.ru || e.value?.text || ""; continue; }
    if (/backpack/.test(full)) { out.info[k] = e.value; continue; }
    if (!/factor/.test(full) || e.type === "threshold") continue;
    const v = e.type === "range" ? (Math.abs(e.min) > Math.abs(e.max) ? e.min : e.max) : e.value; if (!v) continue;
    stats[k] ??= [n.lines?.ru || k, /%/.test(e.formatted?.value?.ru || "") ? "%" : ""];
    if (out.s[k] !== undefined) out.up = v; else out.s[k] = r3(v); // второе значение того же ключа: прибавка от заточки
    if (/^C15252$/i.test(e.formatted?.valueColor || "")) out.bad[k] = 1;
  }
  return { id: j.id, ru: j.name?.lines?.ru || j.id, color: j.color, ...out };
}
const files = async d => (await readdir(`${dir}/${d}`)).filter(f => f.endsWith(".json")).map(f => `${d}/${f}`);
// Дополнительные свойства, которые открываются на +5, +10 и +15. В базе EXBO их нет. Значения для качества 100% взяты со stalzone.wiki
// 17.12.2026 и сверены с osxc-pro.ru и waypointlab.ru. У «Радиатора» и «Хрусталя» горение осталось в старых единицах (−0,1), пересчитано в новые, как у остальных (×20).
const extra = JSON.parse(await readFile(new URL("../data/art-extra.json", import.meta.url), "utf8"));
const armor = [], cont = [], art = [];
for (const c of ["combat", "combined", "scientist", "clothes"]) for (const f of await files("armor/" + c)) {
  const x = await read(`${dir}/${f}`), up = [];
  for (let i = 1; i <= 15; i++) try { up.push(Math.round((await read(`${dir}/armor/${c}/_variants/${x.id}/${i}.json`)).up * 10) / 10 || 0); } catch { break; }
  if (Object.keys(x.s).length) armor.push([x.id, `armor/${c}/${x.id}`, x.ru, x.info.rank || "", x.info.category || "", x.s, up.length === 15 ? up : []]);
}
for (const c of ["containers", "backpacks"]) for (const f of await files(c)) { const x = await read(`${dir}/${f}`); if (x.info.size) cont.push([x.id, `${c}/${x.id}`, x.ru, x.info.rank || "", x.info.size, r3(x.info.effectiveness), r3(x.info.inner_protection), x.s]); }
for (const c of await readdir(`${dir}/artefact`)) for (const f of await files("artefact/" + c)) { const x = await read(`${dir}/${f}`); if (Object.keys(x.s).length || extra[x.id]) art.push([x.id, `artefact/${c}/${x.id}`, x.ru, x.s, Object.keys(x.bad), extra[x.id] || []]); }
if (armor.length < 100 || cont.length < 40 || art.length < 80) throw new Error(`Слишком мало данных: ${armor.length}, ${cont.length}, ${art.length}`);
await writeFile(OUT, JSON.stringify({ updated: process.env.GEAR_DATE || new Date().toISOString(), stats, armor, cont, art }));
console.log(`Сборки: брони ${armor.length}, контейнеров и рюкзаков ${cont.length}, артефактов ${art.length}, характеристик ${Object.keys(stats).length}`);
