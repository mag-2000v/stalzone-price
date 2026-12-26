const { contextBridge, ipcRenderer: r } = require("electron");
if (location.protocol === "file:") contextBridge.exposeInMainWorld("retry", () => r.send("retry"));
else contextBridge.exposeInMainWorld("desk", {
  deals: l => r.send("deals", l), note: (t, b, go) => r.send("note", t, b, go), top: () => r.send("top"), settings: () => r.send("settings"),
  onState: f => r.on("state", (e, s) => f(s)), onLive: f => r.on("live", (e, s) => f(s)), onOpen: f => r.on("open", (e, s) => f(s)),
});
