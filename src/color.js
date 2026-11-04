// 앨범 커버에서 판 색을 뽑는다 (판 색 "앨범 커버 따라")
//
// 화면(renderer)에서 canvas로 읽으면 다른 사이트 이미지는 CORS 때문에 막히니,
// main에서 이미지를 받아 nativeImage로 열고 픽셀을 직접 센다.

const { nativeImage } = require("electron");

const cache = new Map(); // 같은 커버는 한 번만 계산
const MAX_CACHE = 50;

/** 커버 URL(https 또는 data:) → { h, s, l } (0~360, 0~1, 0~1). 못 읽으면 null */
async function coverColor(url) {
  if (!url) return null;
  if (cache.has(url)) return cache.get(url);
  let color = null;
  try {
    const buf = url.startsWith("data:")
      ? Buffer.from(url.slice(url.indexOf(",") + 1), "base64")
      : Buffer.from(await (await fetch(url)).arrayBuffer());
    const image = nativeImage.createFromBuffer(buf);
    if (!image.isEmpty()) {
      const small = image.resize({ width: 32, height: 32 }); // 1024칸이면 색 고르기엔 충분
      color = pickColor(small.toBitmap(), 32 * 32);
    }
  } catch {
    // 못 받으면 기본 판(검정)으로
  }
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(url, color);
  return color;
}

/**
 * 픽셀(BGRA)에서 "커버를 대표하는 색"을 고른다.
 * 평균을 내면 여러 색이 섞여 탁한 갈색이 되니, 색상(hue)을 12칸으로 나눠
 * 채도가 높은 픽셀일수록 표를 많이 주고, 표를 가장 많이 받은 칸의 색을 쓴다.
 * 흑백에 가까운 커버는 회색 계열로 돌려준다.
 */
function pickColor(bgra, count) {
  const BINS = 12;
  const bins = Array.from({ length: BINS }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  let total = 0;
  let grayL = 0;
  let pixels = 0;
  for (let i = 0; i < count; i++) {
    const b = bgra[i * 4] / 255;
    const g = bgra[i * 4 + 1] / 255;
    const r = bgra[i * 4 + 2] / 255;
    if (bgra[i * 4 + 3] < 128) continue; // 투명한 곳은 건너뜀
    const { h, s, l } = rgbToHsl(r, g, b);
    pixels++;
    grayL += l;
    // 너무 어둡거나 밝은 픽셀은 색이 잘 안 보이니 표를 덜 준다
    const weight = s * (1 - Math.abs(2 * l - 1));
    if (weight < 0.08) continue;
    const bin = bins[Math.floor(h / (360 / BINS)) % BINS];
    bin.w += weight;
    bin.r += r * weight;
    bin.g += g * weight;
    bin.b += b * weight;
    total += weight;
  }
  if (!pixels) return null;
  // 색이 있는 픽셀이 거의 없으면 흑백 커버
  if (total / pixels < 0.04) return { h: 0, s: 0, l: grayL / pixels };
  const best = bins.reduce((a, b) => (b.w > a.w ? b : a));
  return rgbToHsl(best.r / best.w, best.g / best.w, best.b / best.w);
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: Math.min(1, s), l };
}

module.exports = { coverColor, pickColor };
