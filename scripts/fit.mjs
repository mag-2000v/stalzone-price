// Считает, сколько в среднем добавляет к цене модуля каждый плюс.
// Цена = средняя цена редкости × множитель главного плюса × множитель второго плюса.
// Строка: {g: откуда (первая группа главная), s: вид цены, q: редкость, p: цена, a, d, c: ключи свойств, qc: редкость главного плюса или null}
import "../site/mods.js";
const { MODS } = globalThis;
const solve = (A, b) => { // метод Гаусса
  const n = b.length; A = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let m = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j;
    [A[i], A[m]] = [A[m], A[i]];
    for (let j = i + 1; j < n; j++) { const k = A[j][i] / A[i][i]; if (k) for (let t = i; t <= n; t++) A[j][t] -= k * A[i][t]; }
  }
  const x = Array(n); for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; }
  return x;
};
export function fit(rows, { prior = 2 } = {}) {
  const main = rows[0].g, ix = new Map(), col = k => { if (!ix.has(k)) ix.set(k, ix.size); return ix.get(k); };
  const kinds = {}; for (const r of rows) (kinds[r.g] ??= new Set()).add(r.s);
  const X = rows.map(r => { const v = [[col(`b|${r.g}|${r.q}`), 1], [col("k|" + r.c), 1], [col("k|" + r.a), 1], [col("k|" + r.d), 1]]; if (r.s !== [...kinds[r.g]][0]) v.push([col(`s|${r.g}|${r.s}`), 1]); if (r.qc != null && r.qc !== r.q) v.push([col("step"), r.qc - r.q]); return v; });
  const y = rows.map(r => Math.log(r.p)), n = ix.size, minus = new Set(MODS.filter(m => m[2] === 1).map(m => "k|" + m[0]));
  let w = rows.map(() => 1), b, sd;
  for (let it = 0; it < 25; it++) {
    const A = Array.from({ length: n }, () => Array(n).fill(0)), z = Array(n).fill(0);
    for (const [k, i] of ix) A[i][i] = k[0] === "k" ? prior * (minus.has(k) ? 3 : 1) : k[0] === "b" ? 1e-3 : .5;
    X.forEach((v, r) => { for (const [i, a] of v) { z[i] += w[r] * a * y[r]; for (const [j, c] of v) A[i][j] += w[r] * a * c; } });
    b = solve(A, z);
    const e = X.map((v, r) => y[r] - v.reduce((s, [i, a]) => s + a * b[i], 0)), s = e.map(Math.abs).sort((p, q) => p - q);
    sd = 1.4826 * s[s.length >> 1]; w = e.map(x => Math.min(1, 1.5 * sd / Math.max(1e-9, Math.abs(x)))); // выбросы весят меньше
  }
  const get = k => ix.has(k) ? b[ix.get(k)] : null, cnt = {}; for (const r of rows) for (const k of [r.a, r.d, r.c]) cnt[k] = (cnt[k] || 0) + 1;
  const mul = {}; for (const m of MODS) { const v = get("k|" + m[0]); if (v !== null) mul[m[0]] = [+Math.exp(v).toFixed(3), cnt[m[0]]]; }
  // Редкость без данных достраиваем по соседним.
  const base = Array.from({ length: 6 }, (_, q) => get(`b|${main}|${q}`)), known = base.map((v, q) => v === null ? null : q).filter(q => q !== null);
  for (let q = 0; q < 6; q++) if (base[q] === null) { const lo = known.filter(x => x < q).at(-1), hi = known.find(x => x > q); base[q] = lo === undefined ? base[hi] - (hi - q) * 1.2 : hi === undefined ? base[lo] + (q - lo) * 1.2 : base[lo] + (base[hi] - base[lo]) * (q - lo) / (hi - lo); }
  const seen = Array(6).fill(0); for (const r of rows) if (r.g === main) seen[r.q]++;
  return { base: base.map(v => Math.round(Math.exp(v))), seen, step: +Math.exp(get("step") ?? .27).toFixed(3), mul, sd: +sd.toFixed(2), shift: Object.fromEntries([...ix].filter(([k]) => k[0] === "s").map(([k, i]) => [k.slice(2), +Math.exp(b[i]).toFixed(2)])) };
}
