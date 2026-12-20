// Sculpts a smooth closed mesh from the silhouettes of an object's front/back and side views.
// Every horizontal slice of the body is a rounded shape (superellipse) that fills the width seen
// from the front and the depth seen from the side; the surface is pulled out with "surface nets"
// and relaxed so it reads as one carved piece. Units: height = 1, the object faces +z.
//
// views: { front, back?, px?, nx? } each { w, h, mask: Uint8Array (1 = solid), row-major, top row first }
// opts:  { rows: grid cells over the height, round: superellipse power (2 = round, 8+ = boxy),
//          limbs: if > 0, a part seen narrow from the front (an arm held out) is no deeper than
//          limbs × its width, instead of taking the whole body's depth from the side view }
export function sculpt(views, { rows = 96, round = 2.4, limbs = 0 } = {}) {
  const F = views.front, S = views.px || views.nx;
  const W = F.w / F.h, D = S.w / S.h;
  const s = 1 / rows; // cell size
  const pad = 2;
  const gx = Math.ceil(W / s) + pad * 2, gy = rows + pad * 2, gz = Math.ceil(D / s) + pad * 2;
  const X = (i) => (i - pad) * s - (gx - pad * 2) * s / 2;
  const Y = (j) => (j - pad) * s;
  const Z = (k) => (k - pad) * s - (gz - pad * 2) * s / 2;

  const at = (v, u, t) => { // u,t in 0..1 (t = height from the bottom)
    if (!v || u < 0 || u >= 1 || t < 0 || t >= 1) return 0;
    return v.mask[Math.floor((1 - t) * v.h) * v.w + Math.floor(u * v.w)];
  };
  // solid along x (front ∩ mirrored back) and along z (+x side ∩ -x side) at a height
  const solidX = (x, t) => at(F, (x + W / 2) / W, t) && (!views.back || at(views.back, (W / 2 - x) / W, t));
  const solidZ = (z, t) => (!views.px || at(views.px, (D / 2 - z) / D, t)) && (!views.nx || at(views.nx, (z + D / 2) / D, t));

  // per grid row: the run (segment) each column belongs to
  const segX = [], segZ = [];
  const runs = (n, pos, solid) => {
    const seg = new Array(n).fill(null);
    let start = -1;
    for (let i = 0; i <= n; i++) {
      const on = i < n && solid(pos(i));
      if (on && start < 0) start = i;
      if (!on && start >= 0) {
        const a = pos(start) - s / 2, b = pos(i - 1) + s / 2;
        for (let q = start; q < i; q++) seg[q] = [a, b];
        start = -1;
      }
    }
    return seg;
  };
  for (let j = 0; j < gy; j++) {
    const t = Y(j);
    segX.push(runs(gx, X, (x) => solidX(x, t)));
    segZ.push(runs(gz, Z, (z) => solidZ(z, t)));
  }
  // density: > 0 inside
  const field = new Float32Array(gx * gy * gz);
  const id = (i, j, k) => (k * gy + j) * gx + i;
  for (let k = 0; k < gz; k++) for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const a = segX[j][i], c = segZ[j][k];
    let f = -0.6;
    if (a && c) {
      const ux = Math.abs((2 * X(i) - a[0] - a[1]) / (a[1] - a[0]));
      let zc = (c[0] + c[1]) / 2, zh = (c[1] - c[0]) / 2;
      if (limbs) zh = Math.min(zh, ((a[1] - a[0]) / 2) * limbs);
      const uz = Math.abs((Z(k) - zc) / zh);
      f = 1 - (round >= 8 ? Math.max(ux, uz) : Math.pow(Math.pow(ux, round) + Math.pow(uz, round), 1 / round));
    }
    field[id(i, j, k)] = f;
  }

  // surface nets: one vertex per cell that the surface crosses, quads across sign-changing edges
  const verts = [], cellVert = new Int32Array(gx * gy * gz).fill(-1);
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < gz - 1; k++) for (let j = 0; j < gy - 1; j++) for (let i = 0; i < gx - 1; i++) {
    const v = corner.map(([a, b, c]) => field[id(i + a, j + b, k + c)]);
    let pos = 0, neg = 0;
    for (const x of v) x > 0 ? pos++ : neg++;
    if (!pos || !neg) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [e0, e1] of edges) {
      const a = v[e0], b = v[e1];
      if ((a > 0) === (b > 0)) continue;
      const t = a / (a - b);
      const p0 = corner[e0], p1 = corner[e1];
      sx += p0[0] + (p1[0] - p0[0]) * t; sy += p0[1] + (p1[1] - p0[1]) * t; sz += p0[2] + (p1[2] - p0[2]) * t; n++;
    }
    cellVert[id(i, j, k)] = verts.length / 3;
    verts.push(X(i) + (sx / n) * s, Y(j) + (sy / n) * s, Z(k) + (sz / n) * s);
  }
  const tris = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) tris.push(a, c, b, a, d, c); else tris.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < gz - 1; k++) for (let j = 1; j < gy - 1; j++) for (let i = 1; i < gx - 1; i++) {
    const inside = field[id(i, j, k)] > 0;
    if (inside !== (field[id(i + 1, j, k)] > 0)) // x edge: cells around it in y,z
      quad(cellVert[id(i, j - 1, k - 1)], cellVert[id(i, j, k - 1)], cellVert[id(i, j, k)], cellVert[id(i, j - 1, k)], !inside);
    if (inside !== (field[id(i, j + 1, k)] > 0)) // y edge
      quad(cellVert[id(i - 1, j, k - 1)], cellVert[id(i - 1, j, k)], cellVert[id(i, j, k)], cellVert[id(i, j, k - 1)], !inside);
    if (inside !== (field[id(i, j, k + 1)] > 0)) // z edge
      quad(cellVert[id(i - 1, j - 1, k)], cellVert[id(i, j - 1, k)], cellVert[id(i, j, k)], cellVert[id(i - 1, j, k)], !inside);
  }

  // relax: a few Laplacian passes smooth the voxel steps away
  const nV = verts.length / 3;
  const nbr = Array.from({ length: nV }, () => new Set());
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
    nbr[a].add(b).add(c); nbr[b].add(a).add(c); nbr[c].add(a).add(b);
  }
  let P = Float32Array.from(verts);
  for (let it = 0; it < 4; it++) {
    const Q = new Float32Array(P.length);
    for (let v = 0; v < nV; v++) {
      let x = 0, y = 0, z = 0;
      for (const q of nbr[v]) { x += P[q * 3]; y += P[q * 3 + 1]; z += P[q * 3 + 2]; }
      const n = nbr[v].size || 1;
      Q[v * 3] = P[v * 3] * 0.5 + (x / n) * 0.5; Q[v * 3 + 1] = P[v * 3 + 1] * 0.5 + (y / n) * 0.5; Q[v * 3 + 2] = P[v * 3 + 2] * 0.5 + (z / n) * 0.5;
    }
    P = Q;
  }
  // keep it standing on the ground
  let minY = Infinity;
  for (let v = 0; v < nV; v++) minY = Math.min(minY, P[v * 3 + 1]);
  for (let v = 0; v < nV; v++) P[v * 3 + 1] -= minY;
  return { W, D, positions: P, indices: nV < 65536 ? Uint16Array.from(tris) : Uint32Array.from(tris) };
}
