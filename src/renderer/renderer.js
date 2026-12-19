const deck = document.getElementById("deck");
const platter = document.getElementById("platter");
const art = document.getElementById("art");
const initial = document.getElementById("initial");
const title = document.getElementById("title");
const artist = document.getElementById("artist");

let shownId = null;
let peekPending = false;
let shownArt = null;
const HOLD_MS = 2000;
let holdUntil = 0;
let heldPlaying = false;

window.lp.onNowPlaying((track) => {
  if (!track) {
    deck.classList.add("away");
    window.lp.setClickable(false);
    lastTrack = null;
    updateHoliday();
    return;
  }
  deck.classList.remove("away");

  const holding = Date.now() < holdUntil;
  deck.classList.toggle("playing", holding ? heldPlaying : track.playing);

  deck.style.setProperty("--progress", track.progress ?? 0);

  const nextHsl = track.color || null;
  if (JSON.stringify(nextHsl) !== JSON.stringify(coverHsl)) {
    coverHsl = nextHsl;
    if (discMode === "auto") applyDisc();
  }
  title.textContent = track.title;
  lastTrack = track;
  updateHoliday();
  artist.textContent = track.artist;

  if (track.id !== shownId) {
    shownId = track.id;
    if (peekPending) {
      peekPending = false;
      peek();
    }

    initial.textContent = [...(track.title || "♪").normalize("NFKC")][0];
  }

  if ((track.art || null) !== shownArt) {
    shownArt = track.art || null;
    clearTimeout(fallbackTimer);
    if (shownArt) {
      const want = shownArt;
      const img = new Image();
      img.onload = () => {
        if (want === shownArt) art.src = want;
      };
      img.onerror = () => {
        if (want === shownArt) art.classList.remove("ready");
      };
      img.src = want;
    } else {
      fallbackTimer = setTimeout(() => {
        art.classList.remove("ready");
        art.removeAttribute("src");
      }, 1500);
    }
  }
});
let fallbackTimer = null;

let discMode = "auto";
let coverHsl = null;

const PATTERNS = ["marble", "evergreen", "cranberry"];
const PRESETS = {
  black: { va: "#141414", vb: "#1d1d1d", ring: "rgba(255, 255, 255, 0.06)" },
  white: { va: "#e4e0d8", vb: "#eeebe4", ring: "rgba(0, 0, 0, 0.1)" },

  marble: { va: "#141414", vb: "#1d1d1d", ring: "rgba(0, 0, 0, 0.18)" },

  evergreen: { va: "hsl(152 32% 17%)", vb: "hsl(152 32% 20%)", ring: "rgba(233, 199, 123, 0.16)" },
  cranberry: { va: "hsl(350 42% 21%)", vb: "hsl(350 42% 24%)", ring: "rgba(233, 199, 123, 0.16)" },
};
function applyDisc() {
  let mode = discMode;

  if (mode === "auto" && holidayOn) mode = hash(shownId || "") % 2 ? "cranberry" : "evergreen";
  let tone = PRESETS[mode];
  if (mode === "auto") tone = coverHsl ? vinylFrom(coverHsl) : PRESETS.black;
  deck.style.setProperty("--va", tone.va);
  deck.style.setProperty("--vb", tone.vb);
  deck.style.setProperty("--ring", tone.ring);
  if (PATTERNS.includes(mode)) deck.dataset.pattern = mode;
  else delete deck.dataset.pattern;
}

deck.style.setProperty("--glitter", `url(${glitter()})`);
function glitter() {
  const N = 320;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d");
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    const r = Math.sqrt(rand()) * N * 0.5;
    const t = rand() * Math.PI * 2;
    g.globalAlpha = 0.25 + rand() * 0.55;
    g.fillStyle = rand() < 0.8 ? "#e9c77b" : "#fff4dc";
    g.beginPath();
    g.arc(N / 2 + Math.cos(t) * r, N / 2 + Math.sin(t) * r, 0.4 + rand() * 0.9, 0, Math.PI * 2);
    g.fill();
  }
  return c.toDataURL();
}

const BULB_COLORS = {
  christmas: ["#e66a5e", "#f1c56a", "#6fbf8a"],
  warm: ["#ffe2b4"],
  rainbow: ["#e66a5e", "#f0a35e", "#f1d36a", "#6fbf8a", "#6aa8e6", "#a98be0"],
};
function paintBulbs(name) {
  const colors = BULB_COLORS[name] || BULB_COLORS.christmas;
  document.querySelectorAll("#lights i").forEach((bulb, i) => bulb.style.setProperty("--c", colors[i % colors.length]));
}
window.lp.onBulbs(paintBulbs);
(() => {
  const box = document.getElementById("lights");
  const N = 15;
  for (let i = 0; i < N; i++) {
    const bulb = document.createElement("i");
    bulb.style.setProperty("--a", `${(360 / N) * i + 6}deg`);
    bulb.style.setProperty("--d", `${-((i * 5) % N) * 0.37}s`);
    box.append(bulb);
  }
  paintBulbs("christmas");
})();
function hash(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

const CAROL = /christmas|xmas|x-mas|jingle|santa|sleigh|mistletoe|rudolph|let it snow|feliz navidad|noel|noël|holly jolly|silent night|frosty|캐롤|캐럴|크리스마스|성탄|산타|징글|루돌프|고요한 밤/i;
let holidaySetting = "carol";
let holidayOn = false;
let lastTrack = null;

const SHOW_MS = 12000;
let settleTimer = null;
let holidayTrackId = null;
function updateHoliday() {
  const t = lastTrack;
  const carol = !!t && CAROL.test(`${t.title} ${t.artist} ${t.album || ""}`);
  const on = holidaySetting === "carol" && carol;
  const newCarol = on && t.id !== holidayTrackId;
  if (on === holidayOn && !newCarol) return;
  holidayOn = on;
  holidayTrackId = on ? t.id : null;
  document.body.classList.toggle("holiday", on);
  clearTimeout(settleTimer);
  document.body.classList.remove("settled");
  applyDisc();
  if (on) {
    snow.start();
    settleTimer = setTimeout(() => {
      snow.stop();
      document.body.classList.add("settled");
    }, SHOW_MS);
  } else {
    snow.stop();
  }
}
window.lp.onHoliday((value) => {
  holidaySetting = value;
  updateHoliday();
});

const snow = (() => {
  const canvas = document.getElementById("snow");
  const ctx = canvas.getContext("2d");
  const FLAKES = matchMedia("(prefers-reduced-motion: reduce)").matches ? 8 : 16;
  let flakes = [];
  let frame = null;
  let stopping = null;
  function fit() {
    const r = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvas.clientWidth * r);
    canvas.height = Math.round(canvas.clientHeight * r);
    ctx.setTransform(r, 0, 0, r, 0, 0);
  }
  function flake(anywhere) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;

    const z = Math.random() ** 1.6;
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -6,
      z,
      r: 0.6 + z * 1.6,
      vy: 7 + z * 16,
      sway: Math.random() * Math.PI * 2,
      a: 0.3 + z * 0.55,
    };
  }
  let last = 0;
  function draw(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.vy * dt;
      f.sway += dt * 1.2;
      const x = f.x + Math.sin(f.sway) * (3 + f.z * 5);

      ctx.fillStyle = "#fff";
      ctx.globalAlpha = f.a * 0.3;
      ctx.beginPath();
      ctx.arc(x, f.y, f.r * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = f.a;
      ctx.beginPath();
      ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
      if (f.y > h + 4) Object.assign(f, flake(false));
    }
    frame = requestAnimationFrame(draw);
  }
  return {
    start() {
      clearTimeout(stopping);
      if (frame) return;
      fit();
      flakes = Array.from({ length: FLAKES }, () => flake(true));
      last = 0;
      frame = requestAnimationFrame(draw);
    },
    stop() {
      clearTimeout(stopping);
      stopping = setTimeout(() => {
        cancelAnimationFrame(frame);
        frame = null;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }, 1300);
    },
    fit,
  };
})();
window.addEventListener("resize", () => snow.fit());

const SAT_MAX = 0.35;
const LIGHT_MAX = 0.26;
function vinylFrom({ h, s, l }) {
  const sat = s < 0.12 ? 0 : Math.min(SAT_MAX, s * 0.6);
  const light = Math.min(LIGHT_MAX, Math.max(0.14, l * 0.6));
  const hsl = (dl) => `hsl(${Math.round(h)} ${Math.round(sat * 100)}% ${Math.round((light + dl) * 100)}%)`;
  return { va: hsl(0), vb: hsl(0.03), ring: "rgba(255, 255, 255, 0.1)" };
}
window.lp.onDisc((mode) => {
  discMode = mode;
  applyDisc();
});

art.addEventListener("load", () => art.classList.add("ready"));
art.addEventListener("error", () => art.classList.remove("ready"));

window.lp.onScale((scale) => {
  document.documentElement.style.setProperty("--text", Math.min(1.4, 1 / scale));
});

window.lp.onRpm((rpm) => {
  document.documentElement.style.setProperty("--rev", rpm === 45 ? "1.333s" : rpm === 33 ? "1.8s" : "4s");
});

platter.addEventListener("mouseenter", () => window.lp.setClickable(true));
platter.addEventListener("mouseleave", () => window.lp.setClickable(false));

platter.addEventListener("click", () => {
  heldPlaying = !deck.classList.contains("playing");
  holdUntil = Date.now() + HOLD_MS;
  deck.classList.toggle("playing", heldPlaying);
  platter.classList.remove("tap");
  void platter.offsetWidth;
  platter.classList.add("tap");
  window.lp.toggle();
});

const spin = document.getElementById("spin");
const DEG_PER_PX = 0.6;
const SKIP_DEG = 110;
const IDLE_MS = 180;
let scrub = 0;
let skipped = false;
let idleTimer = null;
function setScrub(deg, mode) {
  spin.classList.remove("settle", "fling");
  if (mode) spin.classList.add(mode);
  scrub = deg;
  spin.style.setProperty("--scrub", `${deg}deg`);
}
platter.addEventListener(
  "wheel",
  (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      idleTimer = null;
      endScrub();
    }, IDLE_MS);
    if (skipped || deck.classList.contains("away")) return;

    if (spin.classList.contains("fling")) setScrub(0);

    setScrub(scrub + e.deltaX * DEG_PER_PX);
    if (Math.abs(scrub) >= SKIP_DEG) {
      skipped = true;
      const dir = Math.sign(scrub);

      setScrub((Math.ceil(Math.abs(scrub) / 360) + 1) * 360 * dir, "fling");
      window.lp.skip(dir);
      peekPending = true;
    }
  },
  { passive: false },
);

function endScrub() {
  if (skipped) {
    skipped = false;
    return;
  }
  if (scrub !== 0) setScrub(0, "settle");
}
spin.addEventListener("transitionend", () => {
  if (spin.classList.contains("fling")) setScrub(0);
});

let peekTimer = null;
function peek() {
  deck.classList.add("peek");
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => deck.classList.remove("peek"), 1800);
}

platter.addEventListener("animationend", () => platter.classList.remove("tap"));
platter.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  window.lp.menu();
});
