// Делит site/prices.json на лёгкий site/fast.json (цены, грузится первым) и site/hist.json (история для графиков, грузится следом).
import { readFile, writeFile } from "node:fs/promises";
import "../site/rank.js";
const src = process.env.OUT || "site/prices.json", dir = src.replace(/[^/]*$/, "");
const text = await readFile(src, "utf8"), j = JSON.parse(text), hist = {};
const cut = v => { const h = {}; for (const k of ["h", "m", "q"]) { if (v[k]) h[k] = v[k]; delete v[k]; } return Object.keys(h).length ? h : null; };
for (const d of j.items) {
  const h = {}; delete d.at; if (d.en === d.ru) delete d.en;
  if (d.w) for (const k in d.w) { const x = cut(d.w[k]); if (x) (h.w ??= {})[k] = x; } else Object.assign(h, cut(d));
  if (Object.keys(h).length) hist[d.id] = h;
}
const full = globalThis.RANK.prep(JSON.parse(text).items); // есть ли история и разброс во всём файле
delete j.dead;
if (Object.keys(hist).length) j.more = [full.hist, full.hasQ];
const a = JSON.stringify(j), b = JSON.stringify({ updated: j.updated, items: hist });
await writeFile(dir + "fast.json", a); await writeFile(dir + "hist.json", b);
console.log(`Лёгкий файл ${Math.round(a.length / 1024)} КБ, история ${Math.round(b.length / 1024)} КБ.`);
