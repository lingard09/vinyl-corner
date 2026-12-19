// 화면: 곡 정보를 받아서 LP 모양을 바꾼다
const deck = document.getElementById("deck");
const platter = document.getElementById("platter");
const art = document.getElementById("art");
const initial = document.getElementById("initial");
const title = document.getElementById("title");
const artist = document.getElementById("artist");

let shownId = null;
let peekPending = false; // 넘긴 뒤 새 곡이 오면 제목을 잠깐 보여준다
let shownArt = null;
const HOLD_MS = 2000;
let holdUntil = 0;
let heldPlaying = false;

window.lp.onNowPlaying((track) => {
  if (!track) {
    deck.classList.add("away"); // 재생 중인 곡이 없으면 숨긴다
    window.lp.setClickable(false);
    lastTrack = null;
    updateHoliday();
    return;
  }
  deck.classList.remove("away");
  // 클릭 직후에는 음악 앱이 옛 상태를 섞어 보내도 누른 상태를 유지한다 (main.js의 HOLD_MS)
  const holding = Date.now() < holdUntil;
  deck.classList.toggle("playing", holding ? heldPlaying : track.playing);
  // 곡이 진행될수록 톤암이 판 안쪽으로 들어간다
  deck.style.setProperty("--progress", track.progress ?? 0);
  // 커버 색이 바뀌었을 때만 판 색을 다시 칠한다
  const nextHsl = track.color || null;
  if (JSON.stringify(nextHsl) !== JSON.stringify(coverHsl)) {
    coverHsl = nextHsl;
    if (discMode === "auto") applyDisc();
  }
  title.textContent = track.title;
  lastTrack = track;
  updateHoliday();
  artist.textContent = track.artist;

  // 곡이나 커버가 바뀌었을 때만 라벨을 바꾼다 (브라우저는 커버가 제목보다 늦게 오기도 한다)
  if (track.id !== shownId) {
    shownId = track.id;
    if (peekPending) {
      peekPending = false;
      peek();
    }
    // 𝐏 같은 꾸밈 글자는 보통 글자로 (NFKC)
    initial.textContent = [...(track.title || "♪").normalize("NFKC")][0];
  }
  // 새 커버는 다 받은 뒤에 바꿔서, 그 사이 연두색 기본 라벨이 번쩍이지 않게 한다.
  // 커버가 없어졌을 때도 곧 새 커버가 오는 경우가 많아서 1.5초 기다린 뒤에 기본 라벨로
  if ((track.art || null) !== shownArt) {
    shownArt = track.art || null;
    clearTimeout(fallbackTimer);
    if (shownArt) {
      const want = shownArt;
      const img = new Image();
      img.onload = () => {
        if (want === shownArt) art.src = want; // 그 사이 또 바뀌었으면 버린다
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

// 판 색. "auto"면 지금 곡의 커버 색(main.js가 track.color로 보내줌)을 따라간다
let discMode = "auto";
let coverHsl = null;
// 무늬 판: 색 대신 style.css의 #deck[data-pattern] 무늬를 쓴다
const PATTERNS = ["marble", "evergreen", "cranberry"];
const PRESETS = {
  black: { va: "#141414", vb: "#1d1d1d", ring: "rgba(255, 255, 255, 0.06)" },
  white: { va: "#e4e0d8", vb: "#eeebe4", ring: "rgba(0, 0, 0, 0.1)" },
  // 마블은 무늬(style.css의 #disc::before)가 덮으니 바탕은 검정
  marble: { va: "#141414", vb: "#1d1d1d", ring: "rgba(0, 0, 0, 0.18)" },
  // 홀리데이: 앨범 커버 따라와 같은 정도로 차분한 깊은 초록·와인색
  evergreen: { va: "hsl(152 32% 17%)", vb: "hsl(152 32% 20%)", ring: "rgba(233, 199, 123, 0.16)" },
  cranberry: { va: "hsl(350 42% 21%)", vb: "hsl(350 42% 24%)", ring: "rgba(233, 199, 123, 0.16)" },
};
function applyDisc() {
  let mode = discMode;
  // "앨범 커버 따라"일 때 캐롤이 나오면 홀리데이 판으로 (곡마다 에버그린·크랜베리 중 하나로 고정)
  if (mode === "auto" && holidayOn) mode = hash(shownId || "") % 2 ? "cranberry" : "evergreen";
  let tone = PRESETS[mode];
  if (mode === "auto") tone = coverHsl ? vinylFrom(coverHsl) : PRESETS.black;
  deck.style.setProperty("--va", tone.va);
  deck.style.setProperty("--vb", tone.vb);
  deck.style.setProperty("--ring", tone.ring);
  if (PATTERNS.includes(mode)) deck.dataset.pattern = mode;
  else delete deck.dataset.pattern;
}
// 홀리데이 판의 금빛 반짝이: 작은 점을 흩뿌린 그림을 한 번만 만든다 (판과 같이 돌아서 빛이 흐른다)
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

// 전구 15개를 판 둘레에 고르게. 숨 쉬는 박자는 제각각이라 줄지어 깜빡이지 않는다.
// 색은 오른쪽 클릭 → 크리스마스 → 전구 색에서 고른다. 원색은 장난감 같아서 채도를 조금 낮춘 색
const BULB_COLORS = {
  christmas: ["#e66a5e", "#f1c56a", "#6fbf8a"], // 빨강·금색·초록
  warm: ["#ffe2b4"], // 따뜻한 전구색
  rainbow: ["#e66a5e", "#f0a35e", "#f1d36a", "#6fbf8a", "#6aa8e6", "#a98be0"], // 알록달록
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

// ---- 크리스마스: 캐롤이 나오면 눈, 전구와 촛불빛, 홀리데이 판 ----
// 제목·가수·앨범에 이 단어가 있으면 캐롤로 본다
const CAROL = /christmas|xmas|x-mas|jingle|santa|sleigh|mistletoe|rudolph|let it snow|feliz navidad|noel|noël|holly jolly|silent night|frosty|캐롤|캐럴|크리스마스|성탄|산타|징글|루돌프|고요한 밤/i;
let holidaySetting = "carol"; // "carol"(캐롤 나올 때) | "off" — main.js 메뉴에서 바꾼다
let holidayOn = false;
let lastTrack = null;
// 작업하는 데 거슬리지 않게: 캐롤이 시작되면 12초만 눈이 내리고 전구가 반짝인 뒤,
// 눈은 그치고 전구는 은은하게 켜진 채로 멈춘다(settled). 다른 캐롤로 넘어가면 다시 12초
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

// 눈: 창 안에서만 내리는 작은 입자. 꺼져 있을 땐 그리기를 멈춰 CPU를 쓰지 않는다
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
    // z: 0(멀리)~1(가까이). 가까운 눈일수록 크고, 빠르고, 진하다
    const z = Math.random() ** 1.6;
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -6,
      z,
      r: 0.6 + z * 1.6,
      vy: 7 + z * 16, // px/초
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
      // 테두리가 흐린 눈송이: 옅은 큰 원 + 진한 작은 원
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
      // 화면에서 사라지는(1.2초) 동안은 계속 그리고, 그 뒤에 멈춘다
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
// 커버 색 → 컬러 바이닐 색. 너무 밝거나 어두우면 판처럼 안 보여서 밝기를 가운데로 모은다
const SAT_MAX = 0.35; // 판 색 채도·밝기 상한
const LIGHT_MAX = 0.26;
function vinylFrom({ h, s, l }) {
  // 원색 그대로면 판이 장난감처럼 보여서, 채도와 밝기를 눌러 검은 판에 색이 은은하게 비치는 정도로
  const sat = s < 0.12 ? 0 : Math.min(SAT_MAX, s * 0.6); // 흑백 커버는 회색 판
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

// 화면 배율이 작으면 말풍선 글자를 되돌려 키운다 (실제 크기로 12px 안팎 유지, 최대 1.4배)
window.lp.onScale((scale) => {
  document.documentElement.style.setProperty("--text", Math.min(1.4, 1 / scale));
});

window.lp.onRpm((rpm) => {
  // 한 바퀴 걸리는 시간. 33⅓·45는 실제 LP 속도, 기본은 어지럽지 않게 느리게
  document.documentElement.style.setProperty("--rev", rpm === 45 ? "1.333s" : rpm === 33 ? "1.8s" : "4s");
});

// LP 위에서만 클릭을 받는다. 나머지 영역은 뒤 창으로 클릭이 통과한다
platter.addEventListener("mouseenter", () => window.lp.setClickable(true));
platter.addEventListener("mouseleave", () => window.lp.setClickable(false));
// 재생/일시정지. 음악 앱의 응답(최대 1초)을 기다리지 않고 판·톤암을 먼저 바꾼다
// (실제 상태는 main이 바로 다시 보내서 맞춘다)
platter.addEventListener("click", () => {
  heldPlaying = !deck.classList.contains("playing");
  holdUntil = Date.now() + HOLD_MS;
  deck.classList.toggle("playing", heldPlaying);
  platter.classList.remove("tap");
  void platter.offsetWidth; // 연달아 눌러도 링 애니메이션이 다시 시작되게
  platter.classList.add("tap");
  window.lp.toggle();
});
// ---- 두 손가락으로 판 문지르기 → 곡 넘기기 ----
// 트랙패드 가로 스와이프(wheel의 deltaX)만큼 판을 더 돌리다가, 충분히 돌리면 곡을 넘긴다.
// 왼쪽으로 쓸면 다음 곡, 오른쪽은 이전 곡 (사진 넘기기처럼). 여러 곡은 여러 번 쓸면 그만큼 넘어간다
const spin = document.getElementById("spin");
const DEG_PER_PX = 0.6; // 손가락 1px당 판이 도는 각도
const SKIP_DEG = 110; // 이만큼 돌리면 넘긴다 (트랙패드로 손가락 한 번 쓸 정도)
const IDLE_MS = 180; // 이 시간 동안 스와이프가 없으면 손을 뗀 것으로 본다
let scrub = 0;
let skipped = false; // 이번 스와이프에서 이미 넘겼으면, 관성으로 오는 나머지는 무시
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
    // 가로로 쓴 것만 (세로 스크롤은 무시)
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      idleTimer = null;
      endScrub();
    }, IDLE_MS);
    if (skipped || deck.classList.contains("away")) return;
    // 앞 곡에서 휙 도는 중에 새로 쓸기 시작하면, 기다리지 않고 거기서부터 이어서 돌린다 (연달아 넘기기)
    if (spin.classList.contains("fling")) setScrub(0);
    // 맥의 "자연스러운 스크롤"에서는 손가락을 왼쪽으로 쓸면 deltaX가 양수 → 판이 시계 방향(+)으로
    setScrub(scrub + e.deltaX * DEG_PER_PX);
    if (Math.abs(scrub) >= SKIP_DEG) {
      skipped = true;
      const dir = Math.sign(scrub); // 시계 방향(왼쪽으로 쓸기) = 다음 곡
      // 같은 방향으로 두 바퀴 더 휙. 360의 배수에서 멈추니, 끝나고 0으로 돌려도 티가 안 난다
      setScrub((Math.ceil(Math.abs(scrub) / 360) + 1) * 360 * dir, "fling");
      window.lp.skip(dir);
      peekPending = true;
    }
  },
  { passive: false },
);
// 넘긴 뒤에는 손가락과 관성이 멈춰야(IDLE_MS) 다음 스와이프를 받는다.
// 관성으로 오는 나머지 때문에 한 번 쓸었는데 두 곡씩 넘어가지 않게. 손을 떼고 다시 쓸면 바로 또 넘어간다
function endScrub() {
  if (skipped) {
    skipped = false;
    return;
  }
  if (scrub !== 0) setScrub(0, "settle"); // 덜 돌렸으면 제자리로
}
spin.addEventListener("transitionend", () => {
  if (spin.classList.contains("fling")) setScrub(0); // 360의 배수라 보이는 모습은 그대로
});

// 곡을 넘기면 새 곡 제목을 잠깐 보여준다 (여러 곡 넘길 때 어디까지 왔는지 보이게)
let peekTimer = null;
function peek() {
  deck.classList.add("peek");
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => deck.classList.remove("peek"), 1800);
}

platter.addEventListener("animationend", () => platter.classList.remove("tap"));
platter.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  window.lp.menu(); // 속도, 판 색, 크기, 끄기
});
