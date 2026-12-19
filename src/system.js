const { spawn, execFile } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const { nativeImage } = require("electron");
const path = require("node:path");

const SKIP_BUNDLES = new Set(["com.spotify.client", "com.apple.Music"]);

function adapterDir() {
  const packaged = process.resourcesPath ? path.join(process.resourcesPath, "mediaremote") : null;
  const dev = path.join(__dirname, "..", "vendor", "mediaremote");
  return [packaged, dev].find((dir) => dir && fs.existsSync(path.join(dir, "MediaRemoteAdapter.framework")));
}

let state = {};
let child = null;
let stopped = false;
let restarts = 0;
let artUrl = null;

function start() {
  const dir = adapterDir();
  if (!dir || stopped) return;
  const args = [path.join(dir, "mediaremote-adapter.pl"), path.join(dir, "MediaRemoteAdapter.framework"), "stream", "--micros", "--debounce=200"];
  child = spawn("/usr/bin/perl", args, { stdio: ["ignore", "pipe", "ignore"] });

  let buf = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (line.trim()) apply(line);
    }
  });
  child.on("exit", () => {
    child = null;
    state = {};
    artUrl = null;

    if (!stopped && restarts++ < 5) setTimeout(start, 3000 * restarts);
  });
}

let artSeq = 0;
async function toArtUrl(base64) {
  try {
    const buf = Buffer.from(base64, "base64");
    let image = nativeImage.createFromBuffer(buf);
    if (image.isEmpty()) image = await viaSips(buf);
    if (!image || image.isEmpty()) return null;
    const { width } = image.getSize();
    if (width > 300) image = image.resize({ width: 300, quality: "good" });
    return `data:image/jpeg;base64,${image.toJPEG(85).toString("base64")}`;
  } catch {
    return null;
  }
}

function viaSips(buf) {
  return new Promise((resolve) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vinyl-art-"));
    const src = path.join(dir, "in");
    const out = path.join(dir, "out.jpg");
    fs.writeFileSync(src, buf);
    execFile("/usr/bin/sips", ["-s", "format", "jpeg", src, "--out", out], { timeout: 4000 }, (err) => {
      let image = null;
      if (!err && fs.existsSync(out)) image = nativeImage.createFromPath(out);
      fs.rmSync(dir, { recursive: true, force: true });
      resolve(image);
    });
  });
}

function apply(line) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  if (msg.type !== "data" || !msg.payload) return;
  restarts = 0;
  const next = msg.diff ? { ...state } : {};
  for (const [key, value] of Object.entries(msg.payload)) {
    if (value === null) delete next[key];
    else next[key] = value;
  }
  if (next.artworkData !== state.artworkData || !msg.diff) {
    const seq = ++artSeq;
    artUrl = null;
    if (next.artworkData) {
      toArtUrl(next.artworkData).then((url) => {
        if (seq === artSeq) artUrl = url;
      });
    }
  }
  state = next;
  if (!next.title) lastOther = null;
}

let lastOther = null;

function readSystem() {
  const s = state;
  if (!s.title) return null;

  if (SKIP_BUNDLES.has(s.parentApplicationBundleIdentifier || s.bundleIdentifier)) {
    return lastOther ? { ...lastOther, playing: false } : null;
  }

  let progress = 0;
  if (s.durationMicros > 0 && s.elapsedTimeMicros != null) {
    let elapsed = s.elapsedTimeMicros;
    if (s.playing && s.timestampEpochMicros) elapsed += (Date.now() * 1000 - s.timestampEpochMicros) * (s.playbackRate || 1);
    progress = Math.min(1, Math.max(0, elapsed / s.durationMicros));
  }
  lastOther = {
    app: "system",
    playing: Boolean(s.playing),
    title: s.title,
    artist: s.artist || "",
    album: s.album || "",
    id: s.uniqueIdentifier ? String(s.uniqueIdentifier) : `${s.bundleIdentifier}\u0000${s.title}\u0000${s.artist}`,
    art: artUrl,
    progress,
  };
  return lastOther;
}

function sendSystem(command) {
  const dir = adapterDir();
  if (!dir) return Promise.resolve();
  const args = [path.join(dir, "mediaremote-adapter.pl"), path.join(dir, "MediaRemoteAdapter.framework"), "send", String(command)];
  return new Promise((resolve) => execFile("/usr/bin/perl", args, { timeout: 4000 }, () => resolve()));
}
const toggleSystem = () => sendSystem(2);
const skipSystem = (dir) => sendSystem(dir > 0 ? 4 : 5);

function stopSystem() {
  stopped = true;
  child?.kill("SIGTERM");
}

module.exports = { startSystem: start, readSystem, toggleSystem, skipSystem, stopSystem };
