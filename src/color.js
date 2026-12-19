const { nativeImage } = require("electron");

const cache = new Map();
const MAX_CACHE = 50;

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
      const small = image.resize({ width: 32, height: 32 });
      color = pickColor(small.toBitmap(), 32 * 32);
    }
  } catch {
  }
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(url, color);
  return color;
}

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
    if (bgra[i * 4 + 3] < 128) continue;
    const { h, s, l } = rgbToHsl(r, g, b);
    pixels++;
    grayL += l;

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
