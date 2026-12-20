// Cuts multi-view reference sheets (white background) into one image per side and measures each
// side's silhouette row by row. The tour stacks thin slabs that follow those silhouettes into ONE
// closed solid and wraps the pictures around it. Also converts the desert sand texture.
// Usage: node scripts/tour-props.mjs "<folder with *-sheet images and sand>"
//
// Face names follow the box the tour builds (the object looks toward +z):
//   front (+z), back (-z), px (+x: figure faces LEFT in the picture), nx (-x: faces RIGHT), top (+y)
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const src = process.argv[2];
if (!src) { console.error('pass the source folder'); process.exit(1); }
const out = path.resolve('public/tour/props');
fs.mkdirSync(out, { recursive: true });

// order of the views in each sheet: row by row, left to right
const sheets = {
  anubis: { file: 'anubis-sheet', order: ['front', 'nx', 'back', 'px', 'top'], h: 900 },
  brazier: { file: 'brazier-sheet', order: ['front', 'nx', 'back', 'px', 'top'], h: 640 },
  guide: { file: 'guide-sheet', order: ['front', 'nx', 'back', 'px', 'top'], h: 900 },
  desk: { file: 'desk-sheet', order: ['front', 'back', 'nx', 'px', 'top'], h: 520 },
};
const find = (base) => fs.readdirSync(src).find((f) => path.parse(f).name === base);

const ROWS = 72;
const info = {};
for (const [name, cfg] of Object.entries(sheets)) {
  const file = find(cfg.file);
  if (!file) { console.warn('missing', cfg.file); continue; }
  const { data, info: im } = await sharp(path.join(src, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = im.width, H = im.height;
  // 1) background: near-white pixels reachable from the border become transparent
  const bg = new Uint8Array(W * H);
  const white = (p) => data[p * 4] > 226 && data[p * 4 + 1] > 226 && data[p * 4 + 2] > 222;
  const stack = [];
  for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const p = stack.pop();
    if (bg[p] || !white(p)) continue;
    bg[p] = 1;
    const x = p % W;
    if (x > 0) stack.push(p - 1); if (x < W - 1) stack.push(p + 1);
    if (p >= W) stack.push(p - W); if (p < W * (H - 1)) stack.push(p + W);
  }
  // soften the halo: pixels next to the background that are still very light fade out
  for (let p = 0; p < W * H; p++) {
    if (bg[p]) { data[p * 4 + 3] = 0; continue; }
    const l = (data[p * 4] + data[p * 4 + 1] + data[p * 4 + 2]) / 3;
    const x = p % W;
    const edge = (x > 0 && bg[p - 1]) || (x < W - 1 && bg[p + 1]) || (p >= W && bg[p - W]) || (p < W * (H - 1) && bg[p + W]);
    if (edge && l > 200) data[p * 4 + 3] = Math.max(0, 255 - (l - 200) * 4.6);
  }
  // 2) blobs: connected opaque regions
  const lab = new Int32Array(W * H).fill(-1);
  const boxes = [];
  for (let p0 = 0; p0 < W * H; p0++) {
    if (bg[p0] || lab[p0] >= 0) continue;
    const id = boxes.length; const b = { x0: W, y0: H, x1: 0, y1: 0, n: 0 };
    stack.push(p0); lab[p0] = id;
    while (stack.length) {
      const p = stack.pop(); const x = p % W, y = (p / W) | 0;
      b.n++; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
      const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1];
      for (const q of nb) if (q >= 0 && !bg[q] && lab[q] < 0) { lab[q] = id; stack.push(q); }
    }
    boxes.push(b);
  }
  // keep the big ones, then merge blobs whose boxes overlap (a view split by a white seam)
  let views = boxes.filter((b) => b.n > W * H * 0.004);
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < views.length; i++) for (let j = i + 1; j < views.length; j++) {
      const a = views[i], c = views[j];
      if (a.x0 <= c.x1 && c.x0 <= a.x1 && a.y0 <= c.y1 && c.y0 <= a.y1) {
        views[i] = { x0: Math.min(a.x0, c.x0), y0: Math.min(a.y0, c.y0), x1: Math.max(a.x1, c.x1), y1: Math.max(a.y1, c.y1), n: a.n + c.n };
        views.splice(j, 1); merged = true; break outer;
      }
    }
  }
  // row by row (rows = vertical centres within a third of the tallest view), left to right
  const tall = Math.max(...views.map((b) => b.y1 - b.y0));
  views.sort((a, b) => {
    const ca = (a.y0 + a.y1) / 2, cb = (b.y0 + b.y1) / 2;
    return Math.abs(ca - cb) > tall / 3 ? ca - cb : a.x0 - b.x0;
  });
  if (views.length !== cfg.order.length) console.warn(`${name}: found ${views.length} views, expected ${cfg.order.length}`);
  const raw = { raw: { width: W, height: H, channels: 4 } };
  info[name] = {};
  for (let i = 0; i < Math.min(views.length, cfg.order.length); i++) {
    const b = views[i], face = cfg.order[i];
    const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1;
    const crop = await sharp(Buffer.from(data), raw).extract({ left: b.x0, top: b.y0, width: w, height: h }).raw().toBuffer();
    // silhouette per row band, bottom band first: [u0, u1] across the picture, or null
    const bands = [];
    for (let i = 0; i < ROWS; i++) {
      const yA = Math.floor(h * (1 - (i + 1) / ROWS)), yB = Math.ceil(h * (1 - i / ROWS));
      let u0 = w, u1 = -1;
      for (let y = yA; y < yB; y++) for (let x = 0; x < w; x++) if (crop[(y * w + x) * 4 + 3] > 140) { if (x < u0) u0 = x; if (x > u1) u1 = x; }
      bands.push(u1 < 0 ? null : [+(u0 / w).toFixed(4), +((u1 + 1) / w).toFixed(4)]);
    }
    // the solid is opaque: fill the see-through gaps with the dark stone colour
    const scale = Math.min(1, cfg.h / Math.max(w, h));
    await sharp(crop, { raw: { width: w, height: h, channels: 4 } })
      .flatten({ background: '#14110d' })
      .resize(Math.round(w * scale), Math.round(h * scale))
      .webp({ quality: 82 }).toFile(path.join(out, `${name}-${face}.webp`));
    info[name][face] = { size: [w, h], bands };
  }
  console.log(name, Object.entries(info[name]).map(([k, v]) => k + ':' + v.size.join('x')).join(' '));
}
fs.writeFileSync(path.resolve('src/data/tour-props.json'), JSON.stringify(info) + '\n');

// sand texture (tiles)
const sand = find('sand');
if (sand) {
  await sharp(path.join(src, sand)).resize(1024, 1024).webp({ quality: 80 }).toFile(path.resolve('public/tour/sand.webp'));
  console.log('sand ok');
}
for (const f of fs.readdirSync(out)) console.log(f, Math.round(fs.statSync(path.join(out, f)).size / 1024) + 'KB');
