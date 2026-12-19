const { execFile } = require("node:child_process");
const { readSystem, toggleSystem, skipSystem } = require("./system");

const READ_SCRIPT = `
function read(name) {
  try {
    const app = Application(name);
    if (!app.running()) return null;
    const state = String(app.playerState());
    if (state === "stopped") return null;
    const t = app.currentTrack;
    const info = {
      app: name,
      playing: state === "playing",
      title: t.name(),
      artist: t.artist(),
      album: t.album(),
      id: name === "Spotify" ? t.id() : t.persistentID(),
      art: name === "Spotify" ? t.artworkUrl() : null,
      progress: 0,
    };
    try {
      const duration = name === "Spotify" ? t.duration() / 1000 : t.duration();
      if (duration > 0) info.progress = Math.min(1, Math.max(0, app.playerPosition() / duration));
    } catch (e) {}
    return info.title ? info : null;
  } catch (e) {
    return null;
  }
}
const found = ["Spotify", "Music"].map(read).filter(Boolean);
JSON.stringify(found.find((x) => x.playing) || found[0] || null);
`;

function osascript(script) {
  return new Promise((resolve, reject) => {
    execFile("osascript", ["-l", "JavaScript", "-e", script], { timeout: 4000 }, (err, stdout) => {
      if (err) reject(err);
      else resolve(stdout.trim());
    });
  });
}

let lastActive = null;

async function readNowPlaying() {
  let app = null;
  try {
    const out = await osascript(READ_SCRIPT);
    app = out ? JSON.parse(out) : null;
  } catch {
  }
  const sys = readSystem();

  const playing = [app, sys].find((t) => t?.playing);
  if (playing) lastActive = playing.app;
  const track = playing || [app, sys].find((t) => t && t.app === lastActive) || app || sys || null;
  if (!track) return null;
  track.progress = Math.round(track.progress * 1000) / 1000;
  if (!track.art && track.album) track.art = await findArtwork(track.artist, track.album);
  return track;
}

function togglePlay(appName) {
  if (appName === "system") return toggleSystem();
  if (appName !== "Spotify" && appName !== "Music") return Promise.resolve();
  return osascript(`Application(${JSON.stringify(appName)}).playpause()`).catch(() => {});
}

function skipTrack(appName, dir) {
  if (appName === "system") return skipSystem(dir);
  if (appName !== "Spotify" && appName !== "Music") return Promise.resolve();
  const command = dir > 0 ? "nextTrack" : "previousTrack";
  return osascript(`Application(${JSON.stringify(appName)}).${command}()`).catch(() => {});
}

const artCache = new Map();

async function findArtwork(artist, album) {
  const key = `${artist}\u0000${album}`;
  if (artCache.has(key)) return artCache.get(key);
  let url = null;
  for (const country of ["KR", "US"]) {
    try {
      const term = encodeURIComponent(`${artist} ${album}`);
      const res = await fetch(`https://itunes.apple.com/search?term=${term}&entity=album&limit=1&country=${country}`);
      const hit = (await res.json()).results?.[0]?.artworkUrl100;
      if (hit) {
        url = hit.replace("100x100bb", "600x600bb");
        break;
      }
    } catch {
    }
  }
  artCache.set(key, url);
  return url;
}

module.exports = { readNowPlaying, togglePlay, skipTrack };
