const { contextBridge, ipcRenderer: r } = require("electron");
contextBridge.exposeInMainWorld("api", { get: () => r.invoke("get"), set: (k, v) => r.invoke("set", k, v), key: (a, b) => r.invoke("key", a, b), test: () => r.send("test"), link: u => r.send("link", u), onState: f => r.on("state", (e, s) => f(s)) });
