// Converts the source art for the 3D tour into light WebP textures in public/tour/.
// Usage: node scripts/tour-images.mjs "<folder with the original PNGs>"
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const src = process.argv[2];
if (!src) { console.error('pass the source folder'); process.exit(1); }
const out = path.resolve('public/tour');
fs.mkdirSync(out, { recursive: true });

const S = (f) => path.join(src, f);
const files = {
  altar: 'Black Marble Egyptian Altar with Golden Wings.png',
  services: 'Egyptian Gold Tech Temple Frieze.png',
  brazier: 'Egyptian Golden Flame Brazier.png',
  portfolio: 'Egyptian Marble Gallery Wall.png',
  contact: 'Egyptian Scribe with Smartphone.png',
  reception: 'Egyptian Winged Sun Marble Panel.png',
  hero: 'Egyptian-Inspired Black and Gold Avatar (1).png',
  guide: 'Friendly Egyptian-Inspired Gold and Black Presenter.png',
  column: 'Gilded Egyptian Hieroglyphic Relief Panel.png',
  anubis: 'Golden Anubis on Throne.png',
  wall: 'Golden Hieroglyphs on Ancient Basalt.png',
  floor: 'Luxurious Black and Gold Marble Texture.png',
  facade: 'Modern Egyptian Revival Entrance (1).png',
  sky: 'Moonlit Pyramids Over the Desert.png',
  gate: 'Ornate Egyptian Ankh Temple Doors.png',
};

const webp = (img, name, q = 78) => img.webp({ quality: q, alphaQuality: 85 }).toFile(path.join(out, name + '.webp'));

// Opaque panels / textures
for (const [k, w] of [['altar', 1024], ['services', 1600], ['portfolio', 2048], ['contact', 1600], ['reception', 1600], ['wall', 1024], ['floor', 1024], ['sky', 2048], ['gate', 1536], ['column', 1024]]) {
  await webp(sharp(S(files[k])).resize({ width: w }), k);
}

// Cut-out sprites: trim transparent margins
for (const [k, h] of [['hero', 1024], ['guide', 1024], ['brazier', 768], ['anubis', 1024]]) {
  const trimmed = await sharp(S(files[k])).trim().toBuffer();
  await webp(sharp(trimmed).resize({ height: h }), k, 82);
}

// Back view of the hero: mirrored and shaded (until a real back image exists)
{
  const trimmed = await sharp(S(files.hero)).trim().toBuffer();
  await webp(sharp(trimmed).resize({ height: 1024 }).flop().modulate({ brightness: 0.16, saturation: 0.4 }), 'hero-back', 82);
}

// Facade: white background -> transparent, doorway cut out, door leaves saved separately
{
  const img = sharp(S(files.facade));
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  // doorway (glass doors) in source pixels
  const door = { x0: 618, x1: 928, y0: 392, y1: 940 };
  // flood fill near-white from the borders so white details inside the art are kept
  const seen = new Uint8Array(W * H);
  const stack = [];
  const white = (i) => data[i * 4] > 228 && data[i * 4 + 1] > 228 && data[i * 4 + 2] > 228;
  for (let x = 0; x < W; x++) { stack.push(x, (H - 1) * W + x); }
  for (let y = 0; y < H; y++) { stack.push(y * W, y * W + W - 1); }
  while (stack.length) {
    const p = stack.pop();
    if (seen[p] || !white(p)) continue;
    seen[p] = 1; data[p * 4 + 3] = 0;
    const x = p % W, y = (p / W) | 0;
    if (x > 0) stack.push(p - 1); if (x < W - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - W); if (y < H - 1) stack.push(p + W);
  }
  const leaves = Buffer.from(data);
  for (let y = door.y0; y < door.y1; y++) for (let x = door.x0; x < door.x1; x++) data[(y * W + x) * 4 + 3] = 0;
  await webp(sharp(data, { raw: { width: W, height: H, channels: 4 } }).resize({ width: 2048 }), 'facade', 82);
  const mid = Math.round((door.x0 + door.x1) / 2);
  const raw = { raw: { width: W, height: H, channels: 4 } };
  await webp(sharp(leaves, raw).extract({ left: door.x0, top: door.y0, width: mid - door.x0, height: door.y1 - door.y0 }), 'door-l', 80);
  await webp(sharp(leaves, raw).extract({ left: mid, top: door.y0, width: door.x1 - mid, height: door.y1 - door.y0 }), 'door-r', 80);
  console.log('facade', W, H, door);
}

for (const f of fs.readdirSync(out)) console.log(f, Math.round(fs.statSync(path.join(out, f)).size / 1024) + 'KB');
