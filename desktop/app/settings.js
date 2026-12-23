"use strict";
const $ = i => document.getElementById(i);
function show(s) {
  if (!s) return;
  for (const k of ["top", "notify", "tray", "start"]) $(k).checked = s[k];
  for (const k of ["opacity", "min", "max"]) if (document.activeElement !== $(k)) $(k).value = s[k];
  $("opv").textContent = s.opacity + "%"; $("start").disabled = !s.canStart;
  if (document.activeElement !== $("hotkey")) $("hotkey").value = s.hotkey || "Отключено";
  $("hk").className = s.hotOk ? "" : "warn"; $("hk").textContent = s.hotOk ? "Нажми на поле и зажми новое сочетание. Backspace отключает клавишу." : "Это сочетание занято другой программой. Выбери другое.";
  $("ks").textContent = s.live || (s.hasKey ? "Ключ сохранён." : ""); $("ks").className = /не подош|не чита|Нет связи|не даёт|Лимит|API/.test(s.live) ? "warn" : ""; $("ks").hidden = !$("ks").textContent;
  $("kf").hidden = s.hasKey && !/не подош|не чита/.test(s.live); $("kdel").hidden = !s.hasKey; $("nk").hidden = s.hasKey; $("ver").textContent = "Версия " + s.version;
}
api.get().then(show); api.onState(show);
for (const k of ["top", "notify", "tray", "start"]) $(k).onchange = e => api.set(k, e.target.checked).then(show);
for (const k of ["min", "max"]) $(k).onchange = e => api.set(k, e.target.value).then(show);
$("opacity").oninput = e => { $("opv").textContent = e.target.value + "%"; api.set("opacity", e.target.value); };
$("hotkey").onfocus = () => { $("hotkey").value = "Зажми сочетание…"; }; $("hotkey").onblur = () => api.get().then(show);
$("hotkey").onkeydown = e => {
  if (e.key === "Tab") return; e.preventDefault();
  if (e.key === "Escape") return $("hotkey").blur();
  if (e.key === "Backspace") return api.set("hotkey", "").then(s => { $("hotkey").blur(); show(s); });
  // e.code не зависит от раскладки, поэтому русская клавиатура тоже подходит
  const c = e.code, k = /^Key[A-Z]$/.test(c) ? c[3] : /^Digit\d$/.test(c) ? c[5] : /^F\d{1,2}$/.test(c) ? c : "", m = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift"].filter(Boolean);
  if (!k || (!m.length && k[0] !== "F") || (k.length === 1 && m.join() === "Shift")) return;
  api.set("hotkey", [...m, k].join("+")).then(s => { $("hotkey").blur(); setTimeout(() => show(s), 50); });
};
$("test").onclick = () => api.test();
$("ksave").onclick = async () => { const a = $("kid").value.trim(), b = $("ksec").value.trim(); if (!a || !b) { $("ks").hidden = false; $("ks").className = "warn"; $("ks").textContent = "Заполни оба поля."; return; } $("ksave").disabled = true; const s = await api.key(a, b); $("ksec").value = ""; $("ksave").disabled = false; show(s); };
$("kdel").onclick = () => { if (confirm("Удалить ключ с этого ПК?")) api.key(null).then(show); };
document.addEventListener("click", e => { const a = e.target.closest("a"); if (a) { e.preventDefault(); api.link(a.href); } });
