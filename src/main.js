const { app, BrowserWindow, Menu, ipcMain, screen } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { readNowPlaying, togglePlay, skipTrack } = require("./nowplaying");
const { startSystem, stopSystem } = require("./system");
const { coverColor } = require("./color");

const WIDTH = 280;
const HEIGHT = 260;
const MARGIN = 12;
const POLL_MS = 1000;
const HOLD_MS = 2000;

let win = null;
let current = null;

const SETTINGS = path.join(app.getPath("userData"), "settings.json");
function loadSettings() {
  try {
    return JSON.parse(fs.readFileSync(SETTINGS, "utf8"));
  } catch {
    return {};
  }
}
function saveSettings(patch) {
  try {
    fs.writeFileSync(SETTINGS, JSON.stringify({ ...loadSettings(), ...patch }));
  } catch {
  }
}
const savedRpm = loadSettings().rpm;
let rpm = ["slow", 33, 45].includes(savedRpm) ? savedRpm : "slow";

const DISCS = ["auto", "black", "white", "marble", "evergreen", "cranberry"];
const savedDisc = loadSettings().disc;
let disc = DISCS.includes(savedDisc) ? savedDisc : "auto";

const savedHoliday = loadSettings().holiday;
let holiday = ["carol", "off"].includes(savedHoliday) ? savedHoliday : "carol";

const BULBS = ["christmas", "warm", "rainbow"];
let bulbs = BULBS.includes(loadSettings().bulbs) ? loadSettings().bulbs : "christmas";

const SIZES = { small: 0.7, medium: 0.85, large: 1 };
const savedSize = loadSettings().size;
let size = savedSize in SIZES ? savedSize : "auto";

function scaleFor(workArea) {
  if (size !== "auto") return SIZES[size];
  return Math.min(1, Math.max(0.6, (workArea.height * 0.12) / 176));
}

function fitWindow() {
  if (!win) return;
  const { workArea } = screen.getPrimaryDisplay();
  const scale = scaleFor(workArea);
  const width = Math.round(WIDTH * scale);

  const height = Math.round(HEIGHT * scale + 50 * (1 - scale));
  win.setBounds({
    width,
    height,
    x: workArea.x + workArea.width - width - MARGIN,
    y: workArea.y + workArea.height - height - MARGIN,
  });
  win.webContents.setZoomFactor(scale);
  win.webContents.send("scale", scale);
}

function createWindow() {
  win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
    },
  });
  win.setAlwaysOnTop(true, "floating");
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, "renderer", "index.html"));
  fitWindow();
  win.webContents.on("did-finish-load", () => {
    fitWindow();
    win.webContents.send("rpm", rpm);
    win.webContents.send("disc", disc);
    win.webContents.send("holiday", holiday);
    win.webContents.send("bulbs", bulbs);
    if (current) win.webContents.send("now-playing", current);
  });
}

let inflight = null;
function poll() {
  if (inflight || !win) return inflight || Promise.resolve();
  inflight = (async () => {
    try {
      const track = await readNowPlaying();

      if (track) track.color = await coverColor(track.art);
      const changed = JSON.stringify(track) !== JSON.stringify(current);
      current = track;
      if (changed) win.webContents.send("now-playing", track);
    } catch {
    }
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function pollFresh() {
  if (inflight) await inflight;
  await poll();
}

ipcMain.on("set-clickable", (_e, clickable) => {
  win?.setIgnoreMouseEvents(!clickable, { forward: true });
});

ipcMain.on("toggle", () => {
  if (current) {
    togglePlay(current.app)
      .then(() => new Promise((resolve) => setTimeout(resolve, HOLD_MS + 100)))
      .then(pollFresh)
      .then(() => win?.webContents.send("now-playing", current));
  }
});

function skip(dir) {
  if (!current) return;

  skipTrack(current.app, dir)
    .then(() => new Promise((resolve) => setTimeout(resolve, 300)))
    .then(pollFresh);
}
ipcMain.on("skip", (_e, dir) => skip(dir > 0 ? 1 : -1));

ipcMain.on("menu", () => {
  const setRpm = (value) => {
    rpm = value;
    saveSettings({ rpm });
    win?.webContents.send("rpm", rpm);
  };
  const setDisc = (value) => {
    disc = value;
    saveSettings({ disc });
    win?.webContents.send("disc", disc);
  };
  const setHoliday = (value) => {
    holiday = value;
    saveSettings({ holiday });
    win?.webContents.send("holiday", holiday);
  };
  const setSize = (value) => {
    size = value;
    saveSettings({ size });
    fitWindow();
  };
  Menu.buildFromTemplate([
    { label: current ? `${current.title} — ${current.artist}` : "재생 중인 곡 없음", enabled: false },
    { label: "다음 곡", enabled: !!current, click: () => skip(1) },
    { label: "이전 곡", enabled: !!current, click: () => skip(-1) },
    { type: "separator" },
    { label: "느긋하게", type: "radio", checked: rpm === "slow", click: () => setRpm("slow") },
    { label: "33⅓ RPM (실제 속도)", type: "radio", checked: rpm === 33, click: () => setRpm(33) },
    { label: "45 RPM", type: "radio", checked: rpm === 45, click: () => setRpm(45) },
    { type: "separator" },
    {
      label: "판 색",
      submenu: [
        ["auto", "앨범 커버 따라"],
        ["black", "블랙"],
        ["white", "화이트"],
        ["marble", "마블"],
        ["evergreen", "에버그린"],
        ["cranberry", "크랜베리"],
      ].map(([value, label]) => ({ label, type: "radio", checked: disc === value, click: () => setDisc(value) })),
    },
    {
      label: "크리스마스",
      submenu: [
        ...[
          ["carol", "캐롤이 나오면 눈 내리기"],
          ["off", "끄기"],
        ].map(([value, label]) => ({ label, type: "radio", checked: holiday === value, click: () => setHoliday(value) })),
        { type: "separator" },
        { label: "전구 색", enabled: false },
        ...[
          ["christmas", "크리스마스 (빨강·금색·초록)"],
          ["warm", "따뜻한 전구색"],
          ["rainbow", "알록달록"],
        ].map(([value, label]) => ({
          label,
          type: "radio",
          checked: bulbs === value,
          click: () => {
            bulbs = value;
            saveSettings({ bulbs });
            win?.webContents.send("bulbs", bulbs);
          },
        })),
      ],
    },
    {
      label: "크기",
      submenu: [
        ["auto", "화면에 맞춤"],
        ["small", "작게"],
        ["medium", "보통"],
        ["large", "크게"],
      ].map(([value, label]) => ({ label, type: "radio", checked: size === value, click: () => setSize(value) })),
    },
    { type: "separator" },
    { label: "Vinyl Corner 끄기", click: () => app.quit() },
  ]).popup({ window: win });
});

app.on("will-quit", stopSystem);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(() => {
    app.dock?.hide();
    createWindow();

    for (const event of ["display-added", "display-removed", "display-metrics-changed"]) screen.on(event, fitWindow);
    startSystem();
    poll();
    setInterval(poll, POLL_MS);
  });
}
