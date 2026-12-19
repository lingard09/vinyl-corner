// 화면(renderer)에서 쓸 수 있는 기능만 골라서 열어준다. Node 기능은 화면에 직접 주지 않는다
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("lp", {
  onNowPlaying: (cb) => ipcRenderer.on("now-playing", (_e, track) => cb(track)),
  onRpm: (cb) => ipcRenderer.on("rpm", (_e, rpm) => cb(rpm)),
  onDisc: (cb) => ipcRenderer.on("disc", (_e, disc) => cb(disc)),
  onBulbs: (cb) => ipcRenderer.on("bulbs", (_e, value) => cb(value)),
  onHoliday: (cb) => ipcRenderer.on("holiday", (_e, value) => cb(value)),
  onScale: (cb) => ipcRenderer.on("scale", (_e, scale) => cb(scale)),
  setClickable: (clickable) => ipcRenderer.send("set-clickable", clickable),
  toggle: () => ipcRenderer.send("toggle"),
  skip: (dir) => ipcRenderer.send("skip", dir),
  menu: () => ipcRenderer.send("menu"),
});
