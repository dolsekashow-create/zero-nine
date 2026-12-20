// Zero-Nine 3D tour: a lightweight walk-through built only from flat boxes/planes wearing images.
// Layout (metres, y up): the facade stands on z = 0, the courtyard is z > 0, the hall is z < 0.
import * as THREE from 'three';
import propInfo from '../data/tour-props.json';

type Station = { id: string; x: number; z: number; r: number; label: string; face: number };
type Data = { frames: string[]; packages: { name: string; price: string; featured: boolean }[] };

const data: Data = JSON.parse(document.getElementById('tz-data')!.textContent || '{}');
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
document.documentElement.classList.toggle('tz-is-touch', isTouch);

// ---------- renderer / scene ----------
const canvas = document.getElementById('tz-scene') as HTMLCanvasElement;
// Sharp on phones too: smoothed edges and the screen's real resolution (up to 2x). If a phone
// cannot keep up, the resolution steps down a little at a time (see frame()).
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const PR_STEPS = [2, 1.75, 1.5, 1.25, 1].filter((p) => p <= Math.max(1, devicePixelRatio));
let prStep = 0;
renderer.setPixelRatio(PR_STEPS[0]);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0a0907');
scene.fog = new THREE.Fog('#2b1d10', 30, 115);
const camera = new THREE.PerspectiveCamera(isTouch ? 70 : 62, 1, 0.1, 250);

// ---------- loading ----------
const manager = new THREE.LoadingManager();
const bar = document.getElementById('tz-progress')!;
manager.onProgress = (_u, done, total) => { bar.style.width = `${(done / total) * 100}%`; };
manager.onLoad = () => startIntro();
const loader = new THREE.TextureLoader(manager);
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const tex = (name: string, repeat?: [number, number]) => {
  const t = loader.load(name.startsWith('/') ? name : `/tour/${name}.webp`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, maxAniso);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
};
// Art is pre-lit, so unlit materials look right and cost almost nothing.
// cut-out pictures (people, statues, the facade) get soft smoothed edges instead of jagged ones
const mat = (map: THREE.Texture, o: THREE.MeshBasicMaterialParameters = {}) =>
  new THREE.MeshBasicMaterial(o.alphaTest ? { map, ...o, transparent: false, alphaTest: 0.04, alphaToCoverage: true } : { map, ...o });

const plane = (w: number, h: number, m: THREE.Material) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o; };

// ---------- collision ----------
const circles: { x: number; z: number; r: number }[] = [];
const boxes: { x0: number; x1: number; z0: number; z1: number }[] = [];
const block = (x: number, z: number, w: number, d: number) => boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });

// ---------- world ----------
const HALL = { x: 11, z0: -34, h: 7.5 };
const DOOR = { x0: -1.465, x1: 1.5625, top: 5.35 };
const doorMid = (DOOR.x0 + DOOR.x1) / 2;

// sky panorama (outside only)
{
  const t = tex('sky'); t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1);
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(120, 120, 130, 48, 1, true), mat(t, { side: THREE.BackSide, fog: false }));
  add(sky, 0, 65 - 0.4 * 130 + 1, 0); // the picture's horizon sits on the ground line
  // the open top of the sky: the starry zenith picture, seen from below
  const top = new THREE.Mesh(new THREE.CircleGeometry(120, 48), mat(tex('sky-top', [2, 2]), { fog: false }));
  top.rotation.x = Math.PI / 2; add(top, 0, sky.position.y + 65, 0);
}
// courtyard ground + path
add(new THREE.Mesh(new THREE.CircleGeometry(119, 64), mat(tex('sand', [40, 40]), { color: '#8a6a48' })), 0, -0.02, 0).rotation.x = -Math.PI / 2;
{
  const path = plane(5, 26, mat(tex('floor', [2, 10]), { color: '#8a8070' }));
  path.rotation.x = -Math.PI / 2; add(path, doorMid, 0, 13);
}
// building block behind the facade
{
  const wallTex = tex('wall', [6, 3]);
  const m = mat(wallTex, { color: '#8a8070' });
  const w = HALL.x * 2 + 1, d = -HALL.z0 + 1, h = 10;
  for (const [x, z, ry, len] of [[-w / 2, HALL.z0 / 2, -Math.PI / 2, d], [w / 2, HALL.z0 / 2, Math.PI / 2, d], [0, HALL.z0 - 0.5, Math.PI, w]] as const) {
    add(plane(len, h, m), x, h / 2 - 0.82, z, ry);
  }
  // outer front face, mostly hidden by the facade art
  // front face, mostly hidden by the facade art; the doorway stays open
  const hole = (x0: number, x1: number, y0: number, y1: number) => add(plane(x1 - x0, y1 - y0, m), (x0 + x1) / 2, (y0 + y1) / 2, -0.06);
  hole(-w / 2, DOOR.x0, 0, h - 0.82); hole(DOOR.x1, w / 2, 0, h - 0.82); hole(DOOR.x0, DOOR.x1, DOOR.top, h - 0.82);
}
// facade art (white background removed, doorway cut out)
add(plane(15, 10, mat(tex('facade'), { transparent: true, alphaTest: 0.5 })), 0, 5 - 0.82, 0.02);
// sliding glass doors
const doorL = add(plane(doorMid - DOOR.x0, DOOR.top, mat(tex('door-l'))), (DOOR.x0 + doorMid) / 2, DOOR.top / 2, -0.02);
const doorR = add(plane(DOOR.x1 - doorMid, DOOR.top, mat(tex('door-r'))), (doorMid + DOOR.x1) / 2, DOOR.top / 2, -0.02);
// their inner side, seen from inside the hall: the same stone as the inner walls, so once the doors
// close behind you the entrance wall looks whole, outlined by a thin gold frame
const innerLeaf = (x0: number, x1: number) => {
  const w = x1 - x0;
  return add(plane(w, DOOR.top, mat(tex('wall', [w / 4.5, DOOR.top / 3]), { color: '#b0a690' })), (x0 + x1) / 2, DOOR.top / 2, -0.08, Math.PI);
};
const innerL = innerLeaf(DOOR.x0, doorMid), innerR = innerLeaf(doorMid, DOOR.x1);
let doorSeam: THREE.Mesh;
{
  const gold = new THREE.MeshBasicMaterial({ color: '#c9a23a' }), t = 0.12;
  const bar = (w: number, h: number, x: number, y: number) => add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), gold), x, y, -0.12);
  bar(t, DOOR.top + t, DOOR.x0 - t / 2, (DOOR.top + t) / 2);
  bar(t, DOOR.top + t, DOOR.x1 + t / 2, (DOOR.top + t) / 2);
  bar(DOOR.x1 - DOOR.x0 + 2 * t, t, doorMid, DOOR.top + t / 2);
  doorSeam = bar(0.03, DOOR.top, doorMid, DOOR.top / 2); // the seam where the leaves meet
}
const doorClosedX = [doorL.position.x, doorR.position.x];
let doorOpen = 0;

// hall: floor, ceiling, walls
{
  const W = HALL.x * 2, D = -HALL.z0;
  const floor = plane(W, D, mat(tex('floor', [W / 4, D / 4]), { color: '#8a8070' }));
  floor.rotation.x = -Math.PI / 2; add(floor, 0, 0.001, HALL.z0 / 2);
  const ceil = plane(W, D, mat(tex('ceiling', [W / 5.5, D / 5.5]), { color: '#d8d0c0' }));
  ceil.rotation.x = Math.PI / 2; add(ceil, 0, HALL.h, HALL.z0 / 2);
  const wm = mat(tex('wall', [D / 4.5, HALL.h / 3]), { color: '#b0a690' });
  add(plane(D, HALL.h, wm), -HALL.x, HALL.h / 2, HALL.z0 / 2, Math.PI / 2);
  add(plane(D, HALL.h, wm), HALL.x, HALL.h / 2, HALL.z0 / 2, -Math.PI / 2);
  const bm = mat(tex('wall', [W / 4.5, HALL.h / 3]), { color: '#b0a690' });
  add(plane(W, HALL.h, bm), 0, HALL.h / 2, HALL.z0, 0);
  // inner side of the entrance wall, with the doorway left open
  const fm = (w: number, h: number) => mat(tex('wall', [w / 4.5, h / 3]), { color: '#b0a690' });
  const piece = (x0: number, x1: number, y0: number, y1: number) => add(plane(x1 - x0, y1 - y0, fm(x1 - x0, y1 - y0)), (x0 + x1) / 2, (y0 + y1) / 2, -0.1, Math.PI);
  piece(-HALL.x, DOOR.x0, 0, HALL.h); piece(DOOR.x1, HALL.x, 0, HALL.h); piece(DOOR.x0, DOOR.x1, DOOR.top, HALL.h);
  // gold trim along the floor
  const trim = new THREE.MeshBasicMaterial({ color: '#b8902c' });
  for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, D), trim), s * (HALL.x - 0.04), 0.06, HALL.z0 / 2);
}

// columns
{
  const ct = tex('column', [2, 3]);
  const geo = new THREE.CylinderGeometry(0.6, 0.6, HALL.h, 20, 1, true);
  const capGeo = new THREE.CylinderGeometry(0.9, 0.62, 0.6, 20);
  const capM = new THREE.MeshBasicMaterial({ color: '#c9a23a' });
  for (const x of [-6.2, 6.2]) for (const z of [-3.5, -15, -27]) {
    add(new THREE.Mesh(geo, mat(ct)), x, HALL.h / 2, z);
    add(new THREE.Mesh(capGeo, capM), x, HALL.h - 0.3, z);
    circles.push({ x, z, r: 0.75 });
  }
}

// billboards: flat sprites that turn to the camera around the vertical axis
const billboards: THREE.Mesh[] = [];
const sprite = (name: string, h: number, aspect: number, x: number, z: number, collide = 0) => {
  const m = plane(h * aspect, h, mat(tex(name), { transparent: true, alphaTest: 0.4 }));
  m.geometry.translate(0, h / 2, 0);
  add(m, x, 0, z); billboards.push(m);
  if (collide) circles.push({ x, z, r: collide });
  return m;
};
const glows: THREE.Sprite[] = [];
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!; const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,210,120,.9)'); r.addColorStop(.35, 'rgba(255,170,60,.35)'); r.addColorStop(1, 'rgba(255,150,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
// props: a smooth body carved from the object's silhouettes (scripts/sculpt.mjs), painted by
// projecting each of its pictures onto the side it faces and blending them where the surface turns.
type Face = 'front' | 'back' | 'px' | 'nx' | 'top';
type PropMeta = { W: number; D: number; lo: number[]; hi: number[]; verts: number; tris: number; idx32: boolean; faces: Face[]; cut?: Partial<Record<Face, [number, number]>> };
const PROPS = propInfo as unknown as Record<string, PropMeta>;
const propGeos: Record<string, THREE.BufferGeometry> = {};
const propMats: Record<string, THREE.ShaderMaterial> = {};
// name tags over the props, created once the label helper below exists
const tags: { text: string; x: number; y: number; z: number }[] = [];
const TAG_NAMES: Record<string, string> = { guide: 'المرشد' };

const paintVert = `
  varying vec3 vP; varying vec3 vN;
  void main() {
    vP = position; vN = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const paintFrag = `
  uniform sampler2D tF, tB, tP, tN, tT; uniform vec2 dims; // (W, D), height = 1
  varying vec3 vP; varying vec3 vN;
  void main() {
    vec3 n = normalize(vN);
    float W = dims.x, D = dims.y, y = clamp(vP.y, 0.0, 1.0);
    vec3 f = texture2D(tF, vec2((vP.x + W * 0.5) / W, y)).rgb;
    vec3 b = texture2D(tB, vec2((W * 0.5 - vP.x) / W, y)).rgb;
    vec3 p = texture2D(tP, vec2((D * 0.5 - vP.z) / D, y)).rgb;
    vec3 q = texture2D(tN, vec2((vP.z + D * 0.5) / D, y)).rgb;
    vec3 t = texture2D(tT, vec2((vP.x + W * 0.5) / W, (D * 0.5 - vP.z) / D)).rgb;
    // the side a picture was taken from paints the surface that faces it; soft blend between
    float k = 4.0;
    float wf = pow(max(n.z, 0.0), k), wb = pow(max(-n.z, 0.0), k);
    float wp = pow(max(n.x, 0.0), k), wn = pow(max(-n.x, 0.0), k);
    float wt = pow(max(n.y, 0.0), k) * 0.8, wd = pow(max(-n.y, 0.0), k);
    vec3 col = (f * (wf + wd * 0.5) + b * (wb + wd * 0.5) + p * wp + q * wn + t * wt) / max(wf + wb + wp + wn + wt + wd, 1e-4);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

function propGeometry(name: string, meta: PropMeta) {
  const g = new THREE.BufferGeometry();
  manager.itemStart(name);
  fetch(`/tour/props/${name}.bin`).then((r) => r.arrayBuffer()).then((buf) => {
    const q = new Uint16Array(buf, 0, meta.verts * 3), pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) { const c = i % 3; pos[i] = meta.lo[c] + (q[i] / 65535) * (meta.hi[c] - meta.lo[c]); }
    const off = meta.verts * 6 + ((meta.verts * 6) % 4); // index data stays 4-byte aligned
    const idx = meta.idx32 ? new Uint32Array(buf, off, meta.tris * 3) : new Uint16Array(buf, off, meta.tris * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
  }).finally(() => manager.itemEnd(name));
  return g;
}

const prop = (name: string, size: { h?: number; w?: number }, x: number, z: number, ry = 0, collide = 0) => {
  const meta = PROPS[name];
  const h = size.h ?? size.w! / meta.W;
  const w = meta.W * h, d = meta.D * h;
  propGeos[name] ??= propGeometry(name, meta);
  const t = (k: Face) => tex(`/tour/props/${name}-${meta.faces.includes(k) ? k : 'front'}.webp`);
  propMats[name] ??= new THREE.ShaderMaterial({
    uniforms: { tF: { value: t('front') }, tB: { value: t('back') }, tP: { value: t('px') }, tN: { value: t('nx') }, tT: { value: t('top') }, dims: { value: new THREE.Vector2(meta.W, meta.D) } },
    vertexShader: paintVert, fragmentShader: paintFrag,
  });
  const m = new THREE.Mesh(propGeos[name], propMats[name]);
  m.scale.setScalar(h);
  add(m, x, 0, z, ry);
  if (collide) circles.push({ x, z, r: collide });
  if (TAG_NAMES[name]) tags.push({ text: TAG_NAMES[name], x, y: h + 0.35, z });
  return { mesh: m, w, h, d };
};

const brazier = (x: number, z: number) => {
  prop('brazier', { h: 1.9 }, x, z, 0, 0.35);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(2.6); s.position.set(x, 1.7, z); scene.add(s); glows.push(s);
};

// outside decor
prop('anubis', { h: 3.2 }, -4.6, 4.5, 0, 0.8);
prop('anubis', { h: 3.2 }, 4.6, 4.5, 0, 0.8);
brazier(-2.6, 9); brazier(2.6, 9);

// text labels drawn on canvas with the site's fonts
const label = (text: string, sub = '', w = 4) => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = sub ? 320 : 220;
  const g = c.getContext('2d')!;
  const draw = () => {
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(10,9,7,.78)'; g.strokeStyle = 'rgba(244,212,124,.8)'; g.lineWidth = 6;
    g.beginPath(); g.roundRect(12, 12, c.width - 24, c.height - 24, 40); g.fill(); g.stroke();
    const grad = g.createLinearGradient(0, 0, c.width, 0);
    grad.addColorStop(0, '#b8902c'); grad.addColorStop(.4, '#f4d47c'); grad.addColorStop(.7, '#fff1c1'); grad.addColorStop(1, '#d4af37');
    g.fillStyle = grad; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.font = `700 ${sub ? 120 : 130}px "El Messiri", "Cairo Variable", serif`;
    g.fillText(text, c.width / 2, sub ? 120 : c.height / 2 + 6);
    if (sub) { g.fillStyle = '#f1e9d4'; g.font = '700 84px "Cairo Variable", sans-serif'; g.fillText(sub, c.width / 2, 236); }
    t.needsUpdate = true;
  };
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  draw(); document.fonts.ready.then(draw);
  return plane(w, (w * c.height) / c.width, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
};

// ---------- people ----------
// A person is one cut-out picture standing upright and always turned to you, from every side.
const people: { mesh: THREE.Mesh; h: number; w: number; phase: number }[] = [];
function person(name: string, h: number, x: number, z: number, title = TAG_NAMES[name] ?? '') {
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
  const mesh = new THREE.Mesh(g, mat(tex(name), { transparent: true, alphaTest: 0.45 }));
  add(mesh, x, 0, z);
  circles.push({ x, z, r: 0.35 });
  tags.push({ text: title, x, y: h + 0.35, z });
  people.push({ mesh, h, w: h * (484 / 1024), phase: Math.random() * 6 });
}

// ---------- stations ----------
// each corner's guide has their own title, so you can tell from afar who to talk to about what
const GUIDE_TITLES: Record<string, string> = {
  about: 'موظف الاستقبال', services: 'مستشار الخدمات', work: 'مرشد المعرض', pricing: 'مسؤول الباقات', contact: 'خدمة العملاء',
};
const stations: Station[] = [];
const station = (s: Station, labelY: number) => {
  stations.push(s);
  const l = label(s.label);
  l.position.set(s.x, labelY, s.z); l.rotation.y = s.face; scene.add(l);
  person('guide', 1.85, s.x + Math.cos(s.face) * 1.6, s.z - Math.sin(s.face) * 1.6, GUIDE_TITLES[s.id] ?? 'المرشد');
};

// work: the gallery stands first, facing the entrance, with real projects in its frames
{
  const W = 10.5 * 0.85, H = 3.94 * 0.85, Z = -12, T = 0.3, Y = H / 2 + 0.15; // stands on the floor
  const back = new THREE.MeshBasicMaterial({ color: '#15120d' });
  const gold = new THREE.MeshBasicMaterial({ color: '#b8922f' });
  // its back, seen from deeper in the hall, is the same carved stone as the temple walls
  const stone = mat(tex('wall', [(W + 0.3) / 4.5, (H + 0.3) / 3]), { color: '#b0a690' });
  add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, H + 0.3, T), [gold, gold, gold, back, back, stone]), 0, Y, Z);
  add(plane(W, H, mat(tex('portfolio'))), 0, Y, Z + T / 2 + 0.01);
  block(0, Z, W + 0.4, T + 0.3);
  const cx = [0.138, 0.317, 0.501, 0.685, 0.863];
  data.frames.forEach((src, i) => {
    const fw = 0.128 * W, fh = 0.55 * H;
    // portrait frame: cover-fit, keeping the top of the screenshot
    const t = loader.load(src, (t) => {
      const im = t.image as HTMLImageElement;
      const ia = im.width / im.height, fa = fw / fh;
      if (ia > fa) { t.repeat.set(fa / ia, 1); t.offset.set((1 - fa / ia) / 2, 0); } else { t.repeat.set(1, ia / fa); t.offset.set(0, 1 - ia / fa); }
    });
    t.colorSpace = THREE.SRGBColorSpace;
    add(plane(fw, fh, mat(t)), (cx[i] - 0.5) * W, Y + (0.5 - 0.512) * H, Z + T / 2 + 0.03);
  });
  station({ id: 'work', x: 0, z: -10.2, r: 3.8, label: 'أعمالنا', face: 0 }, H + 1.1);
  brazier(-5.2, -11.6); brazier(5.2, -11.6);
}
// services: frieze on the left wall
add(plane(8, 4, mat(tex('services'))), -HALL.x + 0.05, 3.1, -8, Math.PI / 2);
station({ id: 'services', x: -8.6, z: -8, r: 3.4, label: 'خدماتنا', face: Math.PI / 2 }, 5.6);
// about: the reception desk on the left wall, where the gallery used to be
{
  const desk = prop('desk', { w: 3.6 }, -8.9, -22, Math.PI / 2);
  block(-8.9, -22, desk.d + 0.2, desk.w + 0.2);
  station({ id: 'about', x: -6.9, z: -22, r: 3.4, label: 'من نحن', face: Math.PI / 2 }, 3.9);
  brazier(-9.6, -25); brazier(-9.6, -19);
}
// pricing: three altars along the right wall, each with its price
{
  data.packages.forEach((p, i) => {
    const z = -4.5 - i * 3.5;
    const altar = prop('altar', { w: 2 }, 8.8, z, -Math.PI / 2);
    block(8.8, z, altar.d + 0.2, altar.w + 0.2);
    const l = label(p.name, `${p.price} ج.م`, p.featured ? 2.8 : 2.4);
    l.position.set(8.8, altar.h + (p.featured ? 0.95 : 0.8), z); l.rotation.y = -Math.PI / 2; scene.add(l);
  });
  add(plane(10, 2.5, mat(tex('column'))), HALL.x - 0.05, 4.6, -8, -Math.PI / 2);
  station({ id: 'pricing', x: 6.6, z: -8, r: 4, label: 'الباقات', face: -Math.PI / 2 }, 6.4);
}
// contact: scribe relief on the right wall
add(plane(8, 4, mat(tex('contact'))), HALL.x - 0.05, 3.1, -22, -Math.PI / 2);
station({ id: 'contact', x: 8.6, z: -22, r: 3.4, label: 'تواصل معانا', face: -Math.PI / 2 }, 5.6);
// gate: the ankh doors on the back wall
{
  add(plane(12, 8, mat(tex('gate'))), 0, 4, HALL.z0 + 0.05);
  prop('anubis', { h: 3.4 }, -7.4, HALL.z0 + 1.6, 0, 0.8);
  prop('anubis', { h: 3.4 }, 7.4, HALL.z0 + 1.6, 0, 0.8);
  brazier(-5, HALL.z0 + 2.2); brazier(5, HALL.z0 + 2.2);
  stations.push({ id: 'gate', x: 0, z: HALL.z0 + 3, r: 3.5, label: '', face: 0 });
}

// ---------- player ----------
// name tags: small gold-on-black plates that always turn to the visitor
for (const t of tags) {
  const l = label(t.text, '', t.text.length > 8 ? 1.7 : 1.1);
  l.geometry.translate(0, 0, 0);
  add(l, t.x, t.y, t.z); billboards.push(l);
}

// first person: the camera is the visitor's eyes
const EYE = 1.65;
camera.rotation.order = 'YXZ';
const player = { x: doorMid, z: 17, yaw: 0, pitch: 0, speed: 0, bob: 0 };
if (import.meta.env.DEV) (window as any).__tz = { player, endIntro: () => endIntro() };
const RADIUS = 0.38;

function collide(nx: number, nz: number, ox: number, oz: number): [number, number] {
  // facade line: only the doorway lets you through
  const inDoor = (x: number) => doorOpen > 0.6 && x > DOOR.x0 + 0.45 && x < DOOR.x1 - 0.45;
  if (nz < 0.4 && nz > -0.4 && !inDoor(nx)) {
    if (Math.abs(oz) < 0.4) nx = THREE.MathUtils.clamp(nx, DOOR.x0 + 0.46, DOOR.x1 - 0.46);
    else nz = oz > 0 ? 0.4 : -0.4;
  }
  if (nz < 0) { // inside the hall
    nx = THREE.MathUtils.clamp(nx, -HALL.x + 0.5, HALL.x - 0.5);
    nz = Math.max(nz, HALL.z0 + 0.6);
  } else { // courtyard
    nx = THREE.MathUtils.clamp(nx, -24, 24); nz = Math.min(nz, 26);
  }
  for (const c of circles) {
    const dx = nx - c.x, dz = nz - c.z, d = Math.hypot(dx, dz), min = c.r + RADIUS;
    if (d < min && d > 1e-4) { nx = c.x + (dx / d) * min; nz = c.z + (dz / d) * min; }
  }
  for (const b of boxes) {
    const cx = THREE.MathUtils.clamp(nx, b.x0, b.x1), cz = THREE.MathUtils.clamp(nz, b.z0, b.z1);
    const dx = nx - cx, dz = nz - cz, d = Math.hypot(dx, dz);
    if (d < RADIUS) {
      if (d > 1e-4) { nx = cx + (dx / d) * RADIUS; nz = cz + (dz / d) * RADIUS; } else { nx = ox; nz = oz; }
    }
  }
  return [nx, nz];
}

// ---------- input ----------
const keys = new Set<string>();
let paused = true; // until the intro is dismissed
let dialogOpen = false;
addEventListener('keydown', (e) => {
  if (!running) return;
  if (dialogOpen) { if (e.key === 'Escape') closeDialog(); return; }
  const k = e.code;
  keys.add(k);
  if (k === 'KeyE' || k === 'Enter') { if (near) openDialog(near.id); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// mouse look: pointer lock when available, drag otherwise
function lockPointer() {
  try { (canvas.requestPointerLock?.() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* drag still works */ }
}
let dragging = false, lastX = 0, lastY = 0;
const look = (dx: number, dy: number, k: number) => {
  player.yaw -= dx * k;
  player.pitch = THREE.MathUtils.clamp(player.pitch - dy * k * 0.8, -1.1, 1.0);
};
if (!isTouch) {
  canvas.addEventListener('click', () => { if (!paused && !dialogOpen && document.pointerLockElement !== canvas) lockPointer(); });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas) look(e.movementX, e.movementY, 0.0028);
    else if (dragging) { look(e.clientX - lastX, e.clientY - lastY, 0.005); lastX = e.clientX; lastY = e.clientY; }
  });
  canvas.addEventListener('mousedown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
  addEventListener('mouseup', () => (dragging = false));
}

// touch: left half = joystick, right half = look
const stickEl = document.getElementById('tz-stick')!;
const knob = stickEl.firstElementChild as HTMLElement;
const stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
const lookTouch = { id: -1, x: 0, y: 0 };
const STICK_R = 50;
canvas.addEventListener('touchstart', (e) => {
  if (paused || dialogOpen) return;
  for (const t of Array.from(e.changedTouches)) {
    if (t.clientX < innerWidth * 0.45 && stick.id < 0) {
      stick.id = t.identifier; stick.ox = t.clientX; stick.oy = t.clientY; stick.x = stick.y = 0;
      stickEl.hidden = false; stickEl.style.left = `${t.clientX}px`; stickEl.style.top = `${t.clientY}px`; knob.style.transform = '';
    } else if (lookTouch.id < 0) { lookTouch.id = t.identifier; lookTouch.x = t.clientX; lookTouch.y = t.clientY; }
  }
}, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  for (const t of Array.from(e.changedTouches)) {
    if (t.identifier === stick.id) {
      let dx = t.clientX - stick.ox, dy = t.clientY - stick.oy;
      const d = Math.hypot(dx, dy); if (d > STICK_R) { dx *= STICK_R / d; dy *= STICK_R / d; }
      stick.x = dx / STICK_R; stick.y = dy / STICK_R;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (t.identifier === lookTouch.id) {
      look(t.clientX - lookTouch.x, t.clientY - lookTouch.y, 0.006); lookTouch.x = t.clientX; lookTouch.y = t.clientY;
    }
  }
}, { passive: true });
const endTouch = (e: TouchEvent) => {
  for (const t of Array.from(e.changedTouches)) {
    if (t.identifier === stick.id) { stick.id = -1; stick.x = stick.y = 0; stickEl.hidden = true; }
    if (t.identifier === lookTouch.id) lookTouch.id = -1;
  }
};
canvas.addEventListener('touchend', endTouch);
canvas.addEventListener('touchcancel', endTouch);

// ---------- HUD / dialog ----------
const hint = document.getElementById('tz-hint')!;
const talkBtn = document.getElementById('tz-talk') as HTMLButtonElement;
const dialog = document.getElementById('tz-dialog')!;
const dTitle = document.getElementById('tz-title')!;
const dBody = document.getElementById('tz-body')!;
const speech = document.getElementById('tz-say')!;
const mapBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#tz-map button'));
let near: Station | null = null;
let typing = 0;

function openDialog(id: string) {
  const tpl = document.querySelector<HTMLTemplateElement>(`template[data-station="${id}"]`);
  if (!tpl) return;
  dialogOpen = true; keys.clear(); stick.id = -1; stickEl.hidden = true;
  if (document.pointerLockElement) document.exitPointerLock();
  dTitle.textContent = tpl.dataset.title || '';
  dBody.replaceChildren(tpl.content.cloneNode(true));
  dialog.hidden = false; talkBtn.hidden = true; hint.hidden = true;
  (dialog.querySelector('.tz-card') as HTMLElement).scrollTop = 0;
  // the guide "speaks": typewriter
  const say = tpl.dataset.say || '';
  clearInterval(typing); speech.textContent = '';
  const words = say.split(' '); let i = 0;
  typing = window.setInterval(() => { speech.textContent = words.slice(0, ++i).join(' '); if (i >= words.length) clearInterval(typing); }, 70);
}
function closeDialog() {
  dialog.hidden = true; dialogOpen = false; clearInterval(typing);
  near = null; // re-show the prompt on the next frame
}
document.getElementById('tz-close')!.addEventListener('click', closeDialog);
dialog.addEventListener('click', (e) => { if (e.target === dialog) closeDialog(); });
talkBtn.addEventListener('click', () => near && openDialog(near.id));

// quick travel from the section chips
for (const b of mapBtns) b.addEventListener('click', () => {
  const s = stations.find((x) => x.id === b.dataset.go); if (!s) return;
  // stand a step back from the station, looking at it
  player.x = s.x + Math.sin(s.face) * 1.6; player.z = s.z + Math.cos(s.face) * 1.6;
  player.yaw = s.face; player.pitch = 0.05;
  if (cine.phase < 2) endIntro();
  b.blur();
});

// ---------- entry animation ----------
// phase 0: camera glides from the desert down to eye level at the gate; phase 1: walk in to reception; phase 2: free play
const loaderEl = document.getElementById('tz-loader')!;
const toast = document.getElementById('tz-toast')!;
const skipNote = document.getElementById('tz-skipnote')!;
const cine = { phase: -1, t: 0 };
const START_Z = 9, WALK_TO = -7.4;
const camFrom = new THREE.Vector3(0, 14, 46), lookFrom = new THREE.Vector3(0, 6, 0);
function startIntro() {
  loaderEl.classList.add('gone');
  player.x = doorMid; player.z = START_Z; player.yaw = 0; player.pitch = 0;
  cine.phase = 0; cine.t = performance.now(); paused = true;
  skipNote.hidden = false;
}
let toastTimer = 0;
function showToast(ms = 6000) {
  toast.hidden = false; toast.classList.remove('fade');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.classList.add('fade'); setTimeout(() => (toast.hidden = true), 700); }, ms);
}
function endIntro() {
  if (cine.phase === 2) return;
  if (cine.phase < 1 || player.z > WALK_TO) { player.x = doorMid; player.z = WALK_TO; player.yaw = 0; player.pitch = 0; }
  cine.phase = 2; paused = false; skipNote.hidden = true;
  showToast();
}
const skipIntro = () => { if (cine.phase === 0 || cine.phase === 1) endIntro(); };
addEventListener('keydown', skipIntro);
canvas.addEventListener('pointerdown', skipIntro);
document.getElementById('tz-help')!.addEventListener('click', () => showToast(8000));

// leave the tour for the normal site (remembered for this visit)
let running = true;
function leave() {
  running = false; closeDialog();
  if (document.pointerLockElement) document.exitPointerLock();
  try { sessionStorage.setItem('tz-skip', '1'); } catch { /* private mode */ }
  document.documentElement.classList.remove('tour-on');
  renderer.dispose();
}
document.getElementById('tz-exit')!.addEventListener('click', leave);
document.querySelectorAll('[data-tz-leave]').forEach((a) => a.addEventListener('click', leave));
dBody.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('[data-tz-leave]')) leave(); });

// ---------- loop ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < h ? 75 : isTouch ? 68 : 62;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const clock = new THREE.Clock();
const camPos = new THREE.Vector3(), camTarget = new THREE.Vector3();

// film mode (dev only, used to record the promo video): time and camera are driven from outside,
// one frame per step, instead of by the clock and the player
type Film = { t: number; dt: number; cam?: { pos: number[]; look: number[] } };
let film: Film | null = null;
if (import.meta.env.DEV) Object.assign((window as any).__tz, {
  film: (on: boolean) => { film = on ? { t: 0, dt: 1 / 30 } : null; if (!on) requestAnimationFrame(frame); },
  step: (t: number, dt: number, cam?: Film['cam']) => { if (film) { film.t = t; film.dt = dt; film.cam = cam; frame(); } },
  talk: (id: string) => openDialog(id), hush: () => closeDialog(),
});

let slowFrames = 0, sampled = 0;
function frame() {
  const raw = film ? film.dt : clock.getDelta(), dt = Math.min(raw, 0.05);
  // frame-rate guard: if most recent frames are slower than ~40 fps, render a little less sharp
  if (!film && !document.hidden && raw < 0.5) {
    sampled++; if (raw > 1 / 40) slowFrames++;
    if (sampled >= 90) {
      if (slowFrames > 45 && prStep < PR_STEPS.length - 1) { renderer.setPixelRatio(PR_STEPS[++prStep]); resize(); }
      sampled = slowFrames = 0;
    }
  }
  const time = film ? film.t : clock.elapsedTime;

  // movement intent (forward = away from camera)
  let fwd = 0, strafe = 0, turn = 0;
  if (cine.phase === 1) { fwd = 1; if (player.z <= WALK_TO) endIntro(); }
  if (!paused && !dialogOpen) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
    if (keys.has('KeyA')) strafe -= 1;
    if (keys.has('KeyD')) strafe += 1;
    if (keys.has('ArrowLeft')) turn += 1;
    if (keys.has('ArrowRight')) turn -= 1;
    if (stick.id >= 0) { fwd -= stick.y; strafe += stick.x; }
  }
  player.yaw += turn * dt * 2.2;
  const mag = Math.min(1, Math.hypot(fwd, strafe));
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1.6 : 1;
  const target = mag * (cine.phase === 1 ? 3 : 3.6) * run;
  player.speed += (target - player.speed) * Math.min(1, dt * 10);
  if (mag > 0.01) {
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    // camera looks toward -z at yaw 0
    const dx = (-sin * fwd + cos * strafe) / Math.max(1, mag);
    const dz = (-cos * fwd - sin * strafe) / Math.max(1, mag);
    const ox = player.x, oz = player.z;
    [player.x, player.z] = collide(ox + dx * player.speed * dt, oz + dz * player.speed * dt, ox, oz);
    player.bob += dt * player.speed * 2.6;
  } else {
    player.bob += (Math.round(player.bob / Math.PI) * Math.PI - player.bob) * Math.min(1, dt * 8);
  }

  // eyes: a light head bob while walking
  const eyeY = EYE + (player.speed > 0.3 ? Math.abs(Math.sin(player.bob)) * 0.045 : 0);
  if (film?.cam) {
    const [x, y, z] = film.cam.pos, [lx, ly, lz] = film.cam.look;
    camera.position.set(x, y, z); camera.lookAt(lx, ly, lz);
    player.x = x; player.z = z; // so doors and corners react to the camera
  } else if (cine.phase === 0) {
    // fly from the desert down to eye level at the gate
    const p = Math.min(1, (performance.now() - cine.t) / 4200);
    const k = 1 - Math.pow(1 - p, 3);
    camPos.lerpVectors(camFrom, new THREE.Vector3(player.x, eyeY, player.z), k);
    camTarget.lerpVectors(lookFrom, new THREE.Vector3(player.x, eyeY, player.z - 10), k);
    camera.position.copy(camPos); camera.lookAt(camTarget);
    if (p >= 1) cine.phase = 1;
  } else {
    camera.position.set(player.x, eyeY, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
  }

  // billboards face the camera (vertical axis only)
  for (const b of billboards) b.rotation.y = Math.atan2(camera.position.x - b.position.x, camera.position.z - b.position.z);
  for (const p of people) {
    const m = p.mesh;
    m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z);
    m.scale.set(p.w, p.h * (1 + Math.sin(time * 1.6 + p.phase) * 0.006), 1);
  }

  for (let i = 0; i < glows.length; i++) glows[i].material.opacity = 0.75 + Math.sin(time * 9 + i * 1.7) * 0.12 + Math.sin(time * 23 + i) * 0.06;

  // doors slide open as you come up from outside and close behind you once you are in;
  // from inside they open again only when you walk right up to them to leave
  const dDoor = Math.hypot(player.x - doorMid, player.z);
  const wantOpen = player.z > -1.2 ? dDoor < 5 : dDoor < 2.2;
  doorOpen += ((wantOpen ? 1 : 0) - doorOpen) * Math.min(1, dt * 4);
  doorL.position.x = innerL.position.x = doorClosedX[0] - doorOpen * 1.45;
  doorR.position.x = innerR.position.x = doorClosedX[1] + doorOpen * 1.45;
  doorSeam.visible = doorOpen < 0.02;

  // nearest station
  let best: Station | null = null, bestD = Infinity;
  for (const s of stations) { const d = Math.hypot(player.x - s.x, player.z - s.z); if (d < s.r && d < bestD) { best = s; bestD = d; } }
  if (best !== near) {
    near = best;
    for (const b of mapBtns) b.classList.toggle('near', !!near && b.dataset.go === near.id);
    if (near && !dialogOpen) {
      if (isTouch) { talkBtn.hidden = false; hint.hidden = true; }
      else { hint.textContent = `اضغط E عشان تتكلم مع ${GUIDE_TITLES[near.id] ?? 'المرشد'}`; hint.hidden = false; }
    } else { talkBtn.hidden = true; hint.hidden = true; }
  }

  if (!running) return;
  renderer.render(scene, camera);
  if (!film) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
