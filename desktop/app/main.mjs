// Прайс STALZONE для ПК: окно с сайтом, режим поверх игры, трей, горячая клавиша и уведомления о выгодных лотах.
// Программа не читает и не меняет игру: она показывает сайт и спрашивает официальный API аукциона.
import { app, BrowserWindow, Tray, Menu, Notification, globalShortcut, ipcMain, safeStorage, shell, session, nativeImage, screen } from "electron";
import { readFileSync, writeFileSync, mkdirSync, renameSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { update } from "./live.mjs";

const DIR = dirname(fileURLToPath(import.meta.url)), WIN = process.platform === "win32", dev = !app.isPackaged && process.env;
const SITE = dev && dev.SZ_SITE || "https://mag-2000v.github.io/stalzone-price/", API = dev && dev.SZ_API || "https://eapi.stalzone.com";
const smoke = process.argv.find(a => a.startsWith("--smoke="))?.slice(8);
const ID = "mag2000v.stalzone.price", TITLE = "Прайс STALZONE", EVERY = dev && +dev.SZ_EVERY || 30_000;
app.setName(TITLE); app.setPath("userData", dev && dev.SZ_DATA || join(app.getPath("appData"), "stalzone-price"));
if (WIN) app.setAppUserModelId(ID);
if (!app.requestSingleInstanceLock()) app.exit(0);

// ---------- настройки ----------
const FILE = join(app.getPath("userData"), "settings.json");
const S = { top: false, opacity: 95, hotkey: "Ctrl+Alt+P", tray: true, notify: true, min: 15, max: "", bounds: {}, key: null, hinted: false };
try { Object.assign(S, JSON.parse(readFileSync(FILE, "utf8"))); } catch { /* первый запуск */ }
const save = () => { try { mkdirSync(dirname(FILE), { recursive: true }); writeFileSync(FILE + ".tmp", JSON.stringify(S)); renameSync(FILE + ".tmp", FILE); } catch (e) { console.error(e); } };

let win, setWin, tray, quitting = false, hotOk = true;
const icon = nativeImage.createFromPath(join(DIR, "icon.png"));
const prefs = { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false };
const mode = () => S.top ? "mini" : "full";
function area() {
  const b = S.bounds[mode()], seen = b && screen.getAllDisplays().some(({ workArea: w }) => b.x < w.x + w.width - 60 && b.x + b.width > w.x + 60 && b.y >= w.y - 10 && b.y < w.y + w.height - 60);
  if (seen) return b;
  const w = screen.getPrimaryDisplay().workArea, W = S.top ? 420 : Math.min(1120, w.width - 80), H = S.top ? Math.min(760, w.height - 60) : Math.min(860, w.height - 60);
  return { width: W, height: H, x: S.top ? w.x + w.width - W - 16 : w.x + Math.round((w.width - W) / 2), y: w.y + Math.round((w.height - H) / 2) };
}
const remember = () => { if (win && !win.isMaximized() && !win.isMinimized() && !win.isDestroyed()) { S.bounds[mode()] = win.getBounds(); clearTimeout(remember.t); remember.t = setTimeout(save, 500); } };
const state = () => ({ top: S.top, opacity: S.opacity, hotkey: S.hotkey, hotOk, tray: S.tray, notify: S.notify, min: S.min, max: S.max, start: WIN && app.getLoginItemSettings().openAtLogin, canStart: WIN && app.isPackaged, hasKey: !!S.key, live: liveMsg, version: app.getVersion() });
function broadcast() { win?.webContents.send("state", { top: S.top, key: !!S.key, notify: S.notify, version: app.getVersion() }); setWin?.webContents.send("state", state()); menu(); }

function setTop(on) {
  if (on === S.top) return;
  if (win.isMaximized()) win.unmaximize(); else remember();
  S.top = on; const b = area();
  win.setAlwaysOnTop(on, "screen-saver"); win.setOpacity(on ? S.opacity / 100 : 1); win.setBounds(b); save(); broadcast();
}
function reveal() { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
const toggle = () => win.isVisible() && win.isFocused() ? win.hide() : reveal();
function hotkey(k) {
  globalShortcut.unregisterAll();
  try { hotOk = !k || globalShortcut.register(k, toggle); } catch { hotOk = false; }
  return hotOk;
}
const safeOpen = u => { try { if (new URL(u).protocol === "https:") shell.openExternal(u); } catch { /* не ссылка */ } };

function createWindow() {
  win = new BrowserWindow({ ...area(), minWidth: 340, minHeight: 420, title: TITLE, icon, backgroundColor: "#000000", autoHideMenuBar: true, show: false, webPreferences: { ...prefs, preload: join(DIR, "preload.cjs"), backgroundThrottling: false } });
  win.setMenu(null);
  if (S.top) { win.setAlwaysOnTop(true, "screen-saver"); win.setOpacity(S.opacity / 100); }
  const wc = win.webContents, load = () => win.loadURL(SITE).catch(() => {});
  wc.setWindowOpenHandler(({ url }) => { safeOpen(url); return { action: "deny" }; });
  wc.on("will-navigate", (e, url) => { if (!url.startsWith(SITE) && url !== pathToFileURL(join(DIR, "offline.html")).href) { e.preventDefault(); safeOpen(url); } });
  wc.on("did-fail-load", (e, code, d, url, main) => { if (main && code !== -3 && url.startsWith(SITE)) win.loadFile(join(DIR, "offline.html")); });
  wc.on("did-finish-load", () => { broadcast(); if (mem) wc.send("live", mem); });
  wc.on("before-input-event", (e, i) => { if (i.type === "keyDown" && (i.key === "F5" || (i.control && i.code === "KeyR"))) { e.preventDefault(); load(); } });
  ipcMain.on("retry", e => { if (e.sender === wc) load(); });
  win.on("page-title-updated", e => e.preventDefault());
  win.on("resize", remember); win.on("move", remember);
  win.once("ready-to-show", () => { if (!process.argv.includes("--hidden")) win.show(); });
  win.on("close", e => {
    if (quitting || !S.tray) { quitting = true; if (!S.tray) setImmediate(() => app.quit()); return; }
    e.preventDefault(); win.hide();
    if (!S.hinted) { S.hinted = true; save(); note("Программа осталась в трее", `Открыть её снова: ${S.hotkey || "значок возле часов"}. Чтобы закрыть совсем, нажми на значок правой кнопкой и выбери «Выход».`); }
  });
  load();
}
function openSettings() {
  if (setWin) return void (setWin.show(), setWin.focus());
  setWin = new BrowserWindow({ width: 520, height: 780, title: "Настройки", icon, parent: S.top ? win : undefined, alwaysOnTop: S.top, backgroundColor: "#000000", autoHideMenuBar: true, webPreferences: { ...prefs, preload: join(DIR, "settings-preload.cjs") } });
  setWin.setMenu(null); setWin.on("closed", () => { setWin = null; });
  setWin.webContents.setWindowOpenHandler(({ url }) => { safeOpen(url); return { action: "deny" }; });
  setWin.webContents.on("will-navigate", e => e.preventDefault());
  setWin.loadFile(join(DIR, "settings.html"));
}
function menu() {
  tray?.setContextMenu(Menu.buildFromTemplate([
    { label: "Открыть", click: reveal }, { label: "Поверх игры", type: "checkbox", checked: S.top, click: () => { setTop(!S.top); reveal(); } },
    { label: "Уведомления", type: "checkbox", checked: S.notify, click: () => { S.notify = !S.notify; save(); broadcast(); } }, { label: "Настройки", click: openSettings },
    { type: "separator" }, { label: "Выход", click: () => { quitting = true; app.quit(); } }]));
}

// ---------- уведомления ----------
const alive = new Set(); // без ссылки уведомление может исчезнуть вместе с обработчиком клика
function note(title, body, go) {
  if (!Notification.isSupported()) return null;
  const n = new Notification({ title, body, icon }); alive.add(n);
  n.on("click", () => { reveal(); if (go) win.webContents.send("open", go); alive.delete(n); });
  n.on("close", () => alive.delete(n));
  n.on("failed", (e, err) => { noteErr = String(err); alive.delete(n); if (WIN) tray?.displayBalloon({ title, content: body, icon }); });
  n.on("show", () => { noteShown++; }); n.show(); return n;
}
// Все вещи проверяются по очереди за полторы минуты. Пока круг не пройден, лоты только запоминаем.
const READY = Date.now() + (dev && +dev.SZ_WARM || 100_000);
let noteErr = "", noteShown = 0, first = true;
const told = new Map(), nf = n => { const a = Math.abs(n); return a >= 999500 ? (n / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + " млн" : a >= 1e4 ? Math.round(n / 1e3).toLocaleString("ru-RU") + " тыс." : Math.round(n).toLocaleString("ru-RU"); };
function deals(list) {
  if (!Array.isArray(list)) return;
  const ok = list.filter(x => x && /^[\w-]{2,12}$/.test(x.id) && /^(\d_\d{1,2})?$/.test(x.k) && [x.b, x.p, x.g, x.r].every(Number.isFinite) && x.b > 0).slice(0, 60);
  const now = Date.now(), fresh = [];
  for (const [k, t] of told) if (now - t > 12 * 36e5) told.delete(k);
  const good = ok.filter(x => x.r >= S.min && (!+S.max || x.b <= +S.max));
  for (const x of good) { const k = x.id + "/" + x.k + "/" + x.b; if (!told.has(k)) { fresh.push(x); told.set(k, now); } }
  if (now < READY) return;
  const text = x => `Лот ${nf(x.b)} ₽, обычно ${nf(x.p)} ₽. Прибыль ${nf(x.g)} ₽ (${Math.round(x.r)}%)`, go = x => x.id + (x.k ? "/" + x.k : ""), name = x => String(x.name).slice(0, 80);
  if (first) { first = false; if (S.notify && good.length) note(good.length > 1 ? `Выгодных лотов сейчас: ${good.length}` : name(good[0]), (good.length > 1 ? name(good[0]) + ". " : "") + text(good[0]), go(good[0])); return; }
  if (!S.notify) return;
  for (const x of fresh.slice(0, 3)) note(name(x), text(x), go(x));
  if (fresh.length > 3) note(`И ещё выгодных лотов: ${fresh.length - 3}`, "Открой «Топ» в разделе «Перекуп».");
}

// ---------- свои живые лоты по ключу игры ----------
let mem = null, busy = false, pause = 0, watch = null, watchAt = 0, liveMsg = S.key ? "Проверяю лоты…" : "";
const readKey = () => { try { const [id, secret] = JSON.parse(safeStorage.decryptString(Buffer.from(S.key, "base64"))); return { id, secret }; } catch { return null; } };
const DB = { prepare: q => ({ bind: (...a) => ({ run: async () => { if (q.startsWith("INSERT")) mem = a[1]; } }) }), batch: async () => [{}, { results: mem ? [{ v: mem }] : [] }] };
async function tick() {
  if (!S.key || busy || Date.now() < pause) return;
  busy = true;
  try {
    const k = readKey(); if (!k) { liveMsg = "Ключ не читается. Введи его ещё раз."; return; }
    if (!watch || Date.now() - watchAt > 6e5) { const r = await fetch(SITE + "watch.json", { cache: "no-store", signal: AbortSignal.timeout(15000) }); if (r.ok) { watch = (await r.json()).items; watchAt = Date.now(); } }
    if (!watch) { liveMsg = "Не загрузился список вещей. Проверь интернет."; return; }
    const m = await update({ STALZONE_CLIENT_ID: k.id, STALZONE_CLIENT_SECRET: k.secret, REGION: "EU", API_URL: API, WATCH: watch, MAX_CHARS: 2e7, PARALLEL: 20, DB });
    if (m.startsWith("Обновлено")) { liveMsg = `Работает. ${m}, ${new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}.`; win?.webContents.send("live", mem); }
    if (/40[13]/.test(m)) { liveMsg = "Ключ не подошёл. Проверь ID и секрет."; pause = Infinity; }
    else if (/429/.test(m)) { liveMsg = "Лимит запросов API кончился, повторю через 2 минуты."; pause = Date.now() + 12e4; }
    else if (!m.startsWith("Обновлено")) liveMsg = m;
  } catch (e) { liveMsg = "Нет связи: " + (e.cause?.code || e.message); }
  finally { busy = false; setWin?.webContents.send("state", state()); }
}

// ---------- связь с окнами ----------
const fromSite = e => e.sender === win?.webContents && e.senderFrame?.url.startsWith(SITE), fromSet = e => !!setWin && e.sender === setWin.webContents && e.senderFrame?.url.startsWith("file:");
ipcMain.on("deals", (e, l) => { if (fromSite(e)) deals(l); });
// Уведомления о бурях и выбросах: когда и что показать, решает сайт, поэтому новые виды уведомлений не потребуют новой программы.
ipcMain.on("note", (e, t, b, go) => { if (fromSite(e) && S.notify) note(String(t).slice(0, 80), String(b).slice(0, 240), /^#\/[\w/-]{1,60}$/.test(go) ? go : ""); });
ipcMain.on("top", e => { if (fromSite(e)) setTop(!S.top); });
ipcMain.on("settings", e => { if (fromSite(e)) openSettings(); });
ipcMain.handle("get", e => fromSet(e) ? state() : null);
ipcMain.handle("set", (e, k, v) => {
  if (!fromSet(e)) return null;
  if (k === "top") setTop(!!v);
  else if (k === "opacity") { S.opacity = Math.max(50, Math.min(100, +v || 95)); if (S.top) win.setOpacity(S.opacity / 100); }
  else if (k === "hotkey") { const old = S.hotkey; if (hotkey(String(v))) S.hotkey = String(v); else { hotkey(old); return { ...state(), hotOk: false }; } }
  else if (k === "start" && WIN && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!v, args: ["--hidden"] });
  else if (k === "tray" || k === "notify") S[k] = !!v;
  else if (k === "min") S.min = Math.max(1, Math.min(500, +v || 10));
  else if (k === "max") S.max = +v > 0 ? +v : "";
  save(); broadcast(); return state();
});
ipcMain.handle("key", async (e, id, secret) => {
  if (!fromSet(e)) return null;
  if (id === null) { S.key = null; mem = null; liveMsg = ""; pause = 0; save(); broadcast(); return state(); }
  if (!safeStorage.isEncryptionAvailable()) return { ...state(), live: "Система не даёт зашифровать ключ, поэтому он не сохранён." };
  S.key = safeStorage.encryptString(JSON.stringify([String(id).trim(), String(secret).trim()])).toString("base64"); pause = 0; liveMsg = "Проверяю ключ…"; save(); broadcast();
  while (busy) await new Promise(r => setTimeout(r, 100));
  await tick(); return state();
});
ipcMain.on("test", e => { if (fromSet(e)) note("Магма, необычное +15", "Пример: лот 2,9 млн ₽, обычно 3,5 млн ₽. Прибыль 425 тыс. ₽ (15%)"); });
ipcMain.on("link", (e, u) => { if (fromSet(e)) safeOpen(u); });

// ---------- запуск ----------
app.on("second-instance", () => win && reveal());
app.on("before-quit", () => { quitting = true; });
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => globalShortcut.unregisterAll());
app.whenReady().then(async () => {
  if (dev && dev.SZ_PLAIN) safeStorage.setUsePlainTextEncryption?.(true);
  const allow = p => p === "clipboard-sanitized-write";
  session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(allow(p))); session.defaultSession.setPermissionCheckHandler((wc, p) => allow(p));
  if (WIN && app.isPackaged) { // ярлык с ID программы: без него Windows не показывает уведомления
    const l = join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs", TITLE + ".lnk");
    try { shell.writeShortcutLink(l, "create", { target: process.execPath, cwd: dirname(process.execPath), description: TITLE, icon: process.execPath, iconIndex: 0, appUserModelId: ID }); } catch (e) { console.error(e); }
  }
  tray = new Tray(icon.resize({ width: WIN ? 16 : 22 })); tray.setToolTip(TITLE); tray.on("click", toggle); menu();
  createWindow(); hotkey(S.hotkey); tick(); setInterval(tick, EVERY);
  if (smoke) runSmoke();
});
// Проверка сборки: пишет отчёт в файл и закрывается. Обычному пользователю не нужна.
async function runSmoke() {
  const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(9000); note("Проверка", "Уведомления работают"); await wait(2500);
  const page = await win.webContents.executeJavaScript(`({title:document.title,h1:document.querySelector("main h1")?.textContent,items:typeof D==="undefined"?0:D.length,desk:!!window.desk,node:typeof require+typeof process})`).catch(e => String(e));
  const full = win.getBounds(); writeFileSync(smoke + "-full.png", (await win.webContents.capturePage()).toPNG()); setTop(true); await wait(1500); writeFileSync(smoke + "-mini.png", (await win.webContents.capturePage()).toPNG());
  const out = { version: app.getVersion(), electron: process.versions.electron, page, full, mini: win.getBounds(), onTop: win.isAlwaysOnTop(), hotOk, encrypt: safeStorage.isEncryptionAvailable(), noteShown, noteErr, memMB: Math.round(app.getAppMetrics().reduce((s, m) => s + m.memory.workingSetSize, 0) / 1024) };
  setTop(false); writeFileSync(smoke + ".json", JSON.stringify(out, null, 1)); quitting = true; app.quit();
}
