// Haalt één kaarttegel (z14) op en maakt er kant-en-klare 3D-geometrie + een wegennet van.
import PbfReader from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';
import earcut from 'earcut';
import CL from 'clipper-lib';
import { TILE, EXT, Q, clamp } from './geo.js';

const lin = h => [16, 8, 0].map(s => Math.round(255 * (((h >> s) & 255) / 255) ** 2.2));
const rnd = s => { s = Math.sin(s * 12.9898) * 43758.5453; return s - Math.floor(s); };

// w = wegbreedte (m), n = rijstroken, rank = belangrijkheid
const WEG = {
  motorway: { w: 14.5, n: 3, rank: 9 }, trunk: { w: 9, n: 2, rank: 8 }, primary: { w: 8.6, n: 2, rank: 7 },
  secondary: { w: 7.6, n: 2, rank: 6 }, tertiary: { w: 6.8, n: 2, rank: 5 }, minor: { w: 5.8, n: 2, rank: 4 },
  service: { w: 4, n: 1, rank: 2 }, track: { w: 3, n: 1, rank: 1 }
};
const PAD = { path: 1.9, pier: 3 };
const LAND = { wood: 0x6d8f5a, grass: 0x93b06f, farmland: 0xb9bd84, sand: 0xe0d2a4, wetland: 0x86a583, ice: 0xf2f5f7, rock: 0xb3b0a8 };
const GEBRUIK = { residential: 0xb9b7ad, commercial: 0xb5b3ae, retail: 0xbab2aa, industrial: 0xacaca9, cemetery: 0x9cb285, pitch: 0x7fae6b, track: 0xb5684e,
  school: 0xbdb7a4, university: 0xbdb7a4, hospital: 0xc4b6b0, railway: 0x9c9a95, stadium: 0xa9b59a, playground: 0xa9c08c, military: 0xa8ab93, quarry: 0xb6ada0 };
const GEVEL = [0xa87c69, 0x97705f, 0xb78c77, 0xa07a69, 0xc9b19a, 0xe2ddd2, 0xd6cfc2, 0xebe8e1, 0xb99b87, 0x8a6a5d];
const HOOG = [0xd3d5d6, 0xb8bfc4, 0xc9c2b6, 0xa9b3ba, 0xdedbd2, 0xbcae9f];
const DAK = [0x98604d, 0x86564a, 0x4f5257, 0x5b5d62, 0x44474c, 0x9d6a56];


// ---------- hoogtekaart ----------
const GN = 64, GS = TILE / GN, GM = 14, GW = GN + 2 * GM + 1; // rooster van 24 m met rand rond de tegel
const dems = new Map();
function dem(px, py) { // z12-tegel uit de open hoogtekaart
  const k = px + '/' + py; if (!dems.has(k)) dems.set(k, (async () => {
    for (let i = 0; i < 3; i++) try {
      const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/${px}/${py}.png`); if (!r.ok) throw Error(r.status);
      const bm = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(256, 256), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0);
      const d = g.getImageData(0, 0, 256, 256).data, o = new Float32Array(65536); for (let j = 0; j < 65536; j++) o[j] = d[j * 4] * 256 + d[j * 4 + 1] + d[j * 4 + 2] / 256 - 32768; return o;
    } catch { await new Promise(r => setTimeout(r, 500)); }
    dems.delete(k); return null;
  })()); if (dems.size > 30) dems.delete(dems.keys().next().value); return dems.get(k);
}
async function heights(tx, ty) { // knopen vallen op de pixelhoeken; 4×4-gewogen gemiddelde haalt de ruis weg
  const X0 = tx * 64 - GM - 2, Y0 = ty * 64 - GM - 2, n = GW + 4, T = {}; const jobs = [];
  for (let a = X0 >> 8; a <= (X0 + n) >> 8; a++) for (let b = Y0 >> 8; b <= (Y0 + n) >> 8; b++) jobs.push(dem(a, b).then(o => T[a + '/' + b] = o)); await Promise.all(jobs);
  const at = (x, y) => { const o = T[(x >> 8) + '/' + (y >> 8)]; return o ? Math.max(-3, o[(x & 255) + (y & 255) * 256]) : 0; }, w = [1, 3, 3, 1], o = new Float32Array(GW * GW);
  for (let j = 0; j < GW; j++) for (let i = 0; i < GW; i++) { let s = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) s += w[a] * w[b] * at(X0 + i + a, Y0 + j + b); o[i + j * GW] = s / 64; } return o;
}
let HG; // hoogte op een punt, exact op de driehoeken van het terrein
function H(x, z) { let u = clamp(x / GS + GM, 0, GW - 1.001), v = clamp(z / GS + GM, 0, GW - 1.001); const i = u | 0, j = v | 0; u -= i; v -= j; const k = i + j * GW, a = HG[k], b = HG[k + 1], c = HG[k + GW], d = HG[k + GW + 1]; return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); }

// ---------- buffers ----------
class Buf { // platte, op het terrein gelegde vlakken
  constructor() { this.p = []; this.c = []; this.i = []; this.n = 0; }
  v(x, y, z, c) { this.p.push(x, y, z); if (c) this.c.push(c[0], c[1], c[2], 255); return this.n++; }
  out() { const p = this.p, q = this.i; for (let k = 0; k < q.length; k += 3) { const a = q[k] * 3, b = q[k + 1] * 3, c = q[k + 2] * 3; if ((p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]) < 0) { const t = q[k + 1]; q[k + 1] = q[k + 2]; q[k + 2] = t; } } return { p: new Float32Array(p), c: new Uint8Array(this.c), i: new Uint32Array(q) }; }
}
class Sol { // echte vlakken met normalen: stoepranden, bruggen, muren
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.k = 0; }
  v(x, y, z, nx, ny, nz, c, m = 0) { this.p.push(x, y, z); this.n.push(nx * 127, ny * 127, nz * 127, 0); this.c.push(c[0], c[1], c[2], m); return this.k++; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  face(A, B, C, D, c, m = 0) { const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; this.quad(this.v(...A, x, y, z, c, m), this.v(...B, x, y, z, c, m), this.v(...C, x, y, z, c, m), this.v(...D, x, y, z, c, m)); }
  out() { fix(this); return { p: new Float32Array(this.p), n: new Int8Array(this.n), c: new Uint8Array(this.c), i: new Uint32Array(this.i) }; }
}
function fix(o) { // draairichting laten kloppen met de normaal
  const p = o.p, n = o.n, q = o.i; for (let k = 0; k < q.length; k += 3) { const a = q[k] * 3, b = q[k + 1] * 3, c = q[k + 2] * 3, m = q[k] * 4, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2]; if ((y * w - z * v) * n[m] + (z * u - x * w) * n[m + 1] + (x * v - y * u) * n[m + 2] < 0) { const t = q[k + 1]; q[k + 1] = q[k + 2]; q[k + 2] = t; } }
}
class Bld { // gebouwen: aW = (meter langs de muur, meter boven de vloer, muurlengte, muurhoogte), s = zaad + soort
  constructor() { this.p = []; this.n = []; this.c = []; this.w = []; this.s = []; this.i = []; this.k = 0; }
  v(x, y, z, nx, ny, nz, c, a, b, l, h, s, t) { this.p.push(x, y, z); this.n.push(nx * 127, ny * 127, nz * 127, 0); this.c.push(c[0], c[1], c[2], 255); this.w.push(a, b, l, h); this.s.push(s, t); return this.k++; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  wall(ax, az, bx, bz, y, y0, y1, col, seed, t) { // t: 1 huis, 2 straatkant huis, 3 winkel, 4 hoogbouw, 5 loods, 6 effen
    const l = Math.hypot(bx - ax, bz - az); if (l < .15) return; const nx = -(bz - az) / l, nz = (bx - ax) / l, h = y1;
    this.quad(this.v(ax, y + y0, az, nx, 0, nz, col, 0, y0, l, h, seed, t), this.v(bx, y + y0, bz, nx, 0, nz, col, l, y0, l, h, seed, t), this.v(bx, y + y1, bz, nx, 0, nz, col, l, y1, l, h, seed, t), this.v(ax, y + y1, az, nx, 0, nz, col, 0, y1, l, h, seed, t));
  }
  box(cx, cz, ux, uz, a, b, y0, y1, col, t) { const P = (s, r) => [cx + ux * a * s - uz * b * r, cz + uz * a * s + ux * b * r], C = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)]; for (let i = 0; i < 4; i++) { const p = C[(i + 1) % 4], q = C[i]; this.wall(p[0], p[1], q[0], q[1], 0, y0, y1, col, 1, t); } this.quad(...C.map(c => this.v(c[0], y1, c[1], 0, 1, 0, col, 0, 0, 0, 0, 1, 0))); }
  out() { fix(this); return { p: new Float32Array(this.p), n: new Int8Array(this.n), c: new Uint8Array(this.c), w: new Float32Array(this.w), s: new Float32Array(this.s), i: new Uint32Array(this.i) }; }
}
const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j].x - r[i].x) * (r[i].y + r[j].y); return a / 2; };
function polys(g) {
  const out = []; let sign = 0;
  for (const r of g) {
    if (r.length < 4) continue;
    const a = area(r); if (!a) continue;
    if (!sign) sign = Math.sign(a);
    if (Math.sign(a) === sign) out.push([r]); else out.at(-1)?.push(r);
  }
  return out;
}
// lint langs een lijn; geeft per punt links/rechts met verstekhoek
function ribbon(pts, half, cb) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], p = pts[i];
    let d1x = p[0] - a[0], d1z = p[1] - a[1], d2x = b[0] - p[0], d2z = b[1] - p[1];
    let l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
    if (!l1) { d1x = d2x; d1z = d2z; l1 = l2; } if (!l2) { d2x = d1x; d2z = d1z; l2 = l1; }
    d1x /= l1 || 1; d1z /= l1 || 1; d2x /= l2 || 1; d2z /= l2 || 1;
    let tx = d1x + d2x, tz = d1z + d2z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const m = Math.min(1 / Math.max(0.35, tx * d1x + tz * d1z), 1.8) * half;
    cb(i, p[0], p[1], -tz * m, tx * m, tx, tz);
  }
}
function clip(line) { // knip op de tegelrand zodat tegels naadloos aansluiten
  const runs = []; let cur = null;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y; let t0 = 0, t1 = 1, ok = dx || dy;
    for (const [p, q] of [[-dx, a.x], [dx, EXT - a.x], [-dy, a.y], [dy, EXT - a.y]]) {
      if (!p) { if (q < 0) ok = false; } else { const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); }
    }
    if (!ok || t0 >= t1) { cur = null; continue; }
    const P = t => [Math.round(a.x + dx * t), Math.round(a.y + dy * t)];
    if (!cur || t0 > 0) runs.push(cur = [P(t0)]);
    const e = P(t1), l = cur.at(-1); if (e[0] !== l[0] || e[1] !== l[1]) cur.push(e);
    if (t1 < 1) cur = null;
  }
  return runs.filter(r => r.length > 1);
}
function sub(pts, cum, a, b) { // deel van een lijn tussen afstand a en b
  const at = d => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; };
  const r = [at(a)]; for (let i = 0; i < pts.length; i++) if (cum[i] > a + .1 && cum[i] < b - .1) r.push(pts[i]); r.push(at(b)); return r;
}
function obb(r) {
  let best = null;
  for (let i = 1; i < r.length; i++) {
    const dx = r[i][0] - r[i - 1][0], dz = r[i][1] - r[i - 1][1], l = Math.hypot(dx, dz); if (l < 1) continue;
    const ux = dx / l, uz = dz / l; let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (const p of r) { const u = p[0] * ux + p[1] * uz, v = -p[0] * uz + p[1] * ux; a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, v); d = Math.max(d, v); }
    const A = (b - a) * (d - c); if (!best || A < best.A) best = { A, ux, uz, a, b, c, d };
  }
  return best;
}

// strook over het terrein; hy(i, x, z, kant) geeft de hoogte
function band(b, pts, half, col, hy, caps = true) {
  const base = b.n;
  ribbon(pts, half, (i, x, z, rx, rz) => { b.v(x - rx, hy(i, x - rx, z - rz), z - rz, col); b.v(x + rx, hy(i, x + rx, z + rz), z + rz, col); if (i) { const k = base + i * 2; b.i.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
  if (caps) for (const [e, p, q] of [[0, pts[0], pts[1]], [pts.length - 1, pts.at(-1), pts.at(-2)]]) {
    const a = Math.atan2(p[1] - q[1], p[0] - q[0]), c = b.v(p[0], hy(e, p[0], p[1]), p[1], col); let last = 0;
    for (let k = 0; k <= 6; k++) { const t = a - Math.PI / 2 + k * Math.PI / 6, x = p[0] + Math.cos(t) * half, z = p[1] + Math.sin(t) * half, v = b.v(x, hy(e, x, z), z, col); if (k) b.i.push(c, last, v); last = v; }
  }
}
const cumOf = pts => { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; };

// ---------- lijnen van een tegel, ook gebruikt door de buren ----------
const URL = { t: '' }, laag = new Map();
async function get(tx, ty) {
  const k = tx + '/' + ty; if (!laag.has(k)) laag.set(k, (async () => {
    for (let i = 0; ; i++) try { const r = await fetch(URL.t.replace('{x}', tx).replace('{y}', ty)); if (r.status === 404 || r.status === 204) return lees(null, tx, ty); if (!r.ok) throw Error(r.status); return lees(new VectorTile(new PbfReader(new Uint8Array(await r.arrayBuffer()))).layers, tx, ty); } catch (e) { if (i > 2) { laag.delete(k); throw e; } await new Promise(r => setTimeout(r, 600 * 2 ** i)); }
  })()); if (laag.size > 40) for (const q of laag.keys()) { if (q !== k) { laag.delete(q); break; } } return laag.get(k);
}
function lees(L, tx, ty) {
  const ways = [], dens = new Uint16Array(256); if (!L) return { L: {}, ways, dens };
  const each = (n, f) => { const l = L[n]; if (l) for (let i = 0; i < l.length; i++) f(l.feature(i)); };
  each('building', f => { if (f.type !== 3) return; for (const p of polys(f.loadGeometry())) { const q = p[0][0], a = Math.abs(area(p[0])) * Q * Q; if (a < 25 || q.x < 0 || q.y < 0 || q.x >= EXT || q.y >= EXT) continue; dens[(q.x / 256 | 0) + 16 * (q.y / 256 | 0)] += a > 900 ? 3 : 1; } });
  each('transportation', f => {
    if (f.type !== 2) return; const p = f.properties, cls = p.class, rail = cls === 'rail' || cls === 'transit', w = rail ? { w: 3.4, n: 1, rank: 0 } : WEG[cls], pad = PAD[cls]; if (!w && !pad) return;
    let one = +p.oneway || 0, W = w?.w || pad, n = w?.n || 0; const rk = pad ? -1 : w.rank;
    if (!pad && !rail) { if (p.ramp && rk > 4) { W = 5.6; n = 1; } else if (cls === 'motorway' && !one) one = 1; else if (one && rk < 7 && rk > 3) { W = Math.min(W, 5); n = 1; } }
    let tu = p.brunnel === 'tunnel' ? 1 : 0; if (tu && !pad && !rail && rk < 5) { if (rk < 3 && +p.layer < 0) return; if (rk < 3 || !(+p.layer < 0)) tu = 0; } const o = { W, n, one, rank: rk, ramp: p.ramp ? 1 : 0, cls, sub: p.subclass, rail, tun: tu, br: p.brunnel === 'bridge' ? Math.max(1, +p.layer || 1) : 0 };
    for (const l of f.loadGeometry()) for (const r of clip(l)) ways.push({ ...o, r });
  });
  each('waterway', f => { if (f.type !== 2 || f.properties.brunnel === 'tunnel') return; const c = f.properties.class; for (const l of f.loadGeometry()) for (const r of clip(l)) ways.push({ r, water: c === 'river' || c === 'canal' ? 3.2 : 1.2, W: { river: 14, canal: 16, stream: 2 }[c] || 1.4, rank: -2, cls: c }); });
  return { L, ways, dens };
}

// ---------- hoogte van bruggen, tunnels en opritten ----------
function grade(ways) { // ways: r in tegelpixels (kan buiten de tegel vallen)
  const key = (x, y) => (x + 8192) * 65536 + y + 8192, nodes = new Map(), list = [], seg = [];
  const node = (x, y) => { let n = nodes.get(key(x, y)); if (n) return n; const bx = x % EXT === 0, by = y % EXT === 0; if (bx || by) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) if ((n = nodes.get(key(x + a, y + b)))) return n; n = { x: x * Q, z: y * Q, e: [], r: 0 }; n.h = H(n.x, n.z); nodes.set(key(x, y), n); return n; };
  // lange stukken in en naast tunnels opdelen zodat ze echt kunnen dalen
  const mond = new Set(); for (const w of ways) if (w.tun && w.rank > 1) for (const q of [w.r[0], w.r.at(-1)]) mond.add(key(q[0], q[1]));
  for (const w of ways) if (w.rank > 1 && (w.tun || mond.has(key(...w.r[0])) || mond.has(key(...w.r.at(-1))))) { const o = [w.r[0]]; for (let i = 1; i < w.r.length; i++) { const a = w.r[i - 1], b = w.r[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * Q / 25); for (let k = 1; k < n; k++) o.push([Math.round(a[0] + (b[0] - a[0]) * k / n), Math.round(a[1] + (b[1] - a[1]) * k / n)]); o.push(b); } w.r = o; }
  for (const w of ways) {
    w.N = w.r.map(q => w.water ? { x: q[0] * Q, z: q[1] * Q, h: H(q[0] * Q, q[1] * Q), r: 0, e: [] } : node(q[0], q[1]));
    for (let i = 1; i < w.N.length; i++) { const a = w.N[i - 1], b = w.N[i], e = { a, b, len: Math.hypot(b.x - a.x, b.z - a.z), w }; if (e.len < .01) continue; if (!w.water && w.rank !== -1) { a.e.push(e); b.e.push(e); } else if (w.rank === -1) { (a.p ||= []).push(e); (b.p ||= []).push(e); } seg.push(e); }
  }
  // tunnels
  const tn = new Set(); for (const w of ways) if (w.tun && w.rank > 1) { let l = 0; for (let i = 1; i < w.N.length; i++) l += Math.hypot(w.N[i].x - w.N[i - 1].x, w.N[i].z - w.N[i - 1].z); w.tl = l; w.N.forEach((n, i) => { n.t = n.t === undefined ? 1 : n.t; tn.add(n); if (i && i < w.N.length - 1) n.ti = 1; }); }
  const flood = (start, step, max, ok) => { const d = new Map(start.map(n => [n, 0])), q = [...start]; while (q.length) { const n = q.shift(), v = d.get(n); for (const e of n.e) { if (!ok(e)) continue; const m = e.a === n ? e.b : e.a, k = v + e.len * step; if (k < max && k < (d.get(m) ?? 1e9)) { d.set(m, k); q.push(m); } } } return d; };
  if (tn.size) {
    const road = e => e.w.rank > 1, near = flood([...tn], 1, 130, road), J = []; for (const n of near.keys()) { const s = n.e.filter(e => !e.w.tun && e.w.rank > 1); if (s.length > 2 || (s.length && s.length + n.e.filter(e => e.w.tun).length > 2) || (n.e.length === 1)) J.push(n); }
    const dS = flood(J, 1, 400, e => road(e) && (near.has(e.a) || near.has(e.b))); for (const [n, dt] of near) { const s = dS.get(n) ?? 400, k = Math.min(.075 * s, tn.has(n) ? 6 : Math.max(0, 6 - .075 * dt)); n.r = -k; }
  }
  // kruisingen zoeken
  const C = 60, hash = new Map(); const cells = (e, f) => { for (let a = Math.floor(Math.min(e.a.x, e.b.x) / C); a <= Math.floor(Math.max(e.a.x, e.b.x) / C); a++) for (let b = Math.floor(Math.min(e.a.z, e.b.z) / C); b <= Math.floor(Math.max(e.a.z, e.b.z) / C); b++) f(a * 1000 + b); };
  const B = seg.filter(e => e.w.br); if (B.length) for (const e of seg) cells(e, k => { let l = hash.get(k); if (!l) hash.set(k, l = []); l.push(e); });
  const cross = []; for (const e of B) { const seen = new Set(); cells(e, k => { for (const o of hash.get(k) || []) { if (o === e || seen.has(o) || (o.w.br || 0) >= e.w.br || o.w.tun || o.a === e.a || o.a === e.b || o.b === e.a || o.b === e.b) continue; seen.add(o); const rx = e.b.x - e.a.x, rz = e.b.z - e.a.z, sx = o.b.x - o.a.x, sz = o.b.z - o.a.z, D = rx * sz - rz * sx; if (Math.abs(D) < 1e-6) continue; const t = ((o.a.x - e.a.x) * sz - (o.a.z - e.a.z) * sx) / D, u = ((o.a.x - e.a.x) * rz - (o.a.z - e.a.z) * rx) / D; if (t < -.02 || t > 1.02 || u < -.02 || u > 1.02) continue; cross.push({ e, o, t: clamp(t, 0, 1), u: clamp(u, 0, 1) }); if (!o.w.br && o.w.rank !== -1 && !o.w.water) o.a.pin = o.b.pin = 1; } }); }
  for (const e of B) { e.a.pin = e.b.pin = 0; }
  const top = B.reduce((m, e) => Math.max(m, e.w.br), 0), up = new Set();
  for (let l = 1; l <= top; l++) {
    for (const e of B) if (e.w.br === l) for (const n of [e.a, e.b]) if (n.r < .5 && n.r >= 0) { n.r = Math.max(n.r, e.w.rank === -1 ? 0 : .5); up.add(n); }
    for (let it = 0; it < 3; it++) for (const c of cross) if (c.e.w.br === l) { const y = (c.o.a.h + c.o.a.r) * (1 - c.u) + (c.o.b.h + c.o.b.r) * c.u + (c.o.w.water || (c.o.w.rank === -1 ? 3.2 : c.o.w.rail ? 6.6 : c.o.w.rank < 3 ? 4.6 : 5.9)), d = (c.e.a.h + c.e.a.r) * (1 - c.t) + (c.e.b.h + c.e.b.r) * c.t, m = y - d; if (m > 0) { const k = m / Math.max(.5, (1 - c.t) ** 2 + c.t ** 2) / 1; c.e.a.r += k * (1 - c.t); c.e.b.r += k * c.t; up.add(c.e.a); up.add(c.e.b); } }
    const q = [...up]; while (q.length) { const n = q.shift(); for (const e of [...n.e, ...(n.p || [])]) { if (e.w.tun) continue; const m = e.a === n ? e.b : e.a, s = e.w.rail ? .03 : e.w.rank === -1 ? .09 : e.w.rank > 7 && !e.w.ramp ? .04 : .06, k = n.r - s * e.len; if (k > .15 && k > m.r + .02 && !m.pin && m.r >= 0) { m.r = k; up.add(m); q.push(m); } } }
  }
}

// ---------- omtrek van de rijbaan: samenvoegen en binnenhoeken afronden ----------
const SC = 100;
function outline(list) { // list: [{pts:[[x,z]], half}] → { rings, fill }
  const byW = new Map(); for (const l of list) { let a = byW.get(l.half); if (!a) byW.set(l.half, a = []); a.push(l.pts.map(p => ({ X: Math.round(p[0] * SC), Y: Math.round(p[1] * SC) }))); }
  const all = []; for (const [h, paths] of byW) { const o = new CL.ClipperOffset(2, 6), s = []; o.AddPaths(paths, CL.JoinType.jtRound, CL.EndType.etOpenRound); o.Execute(s, h * SC); all.push(...s); }
  const op = (type, A, B) => { const c = new CL.Clipper(), s = []; c.AddPaths(A, CL.PolyType.ptSubject, true); if (B?.length) c.AddPaths(B, CL.PolyType.ptClip, true); c.Execute(type, s, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero); return s; };
  const off = (A, d) => { const o = new CL.ClipperOffset(2, 5), s = []; o.AddPaths(A, CL.JoinType.jtRound, CL.EndType.etClosedPolygon); o.Execute(s, d * SC); return s; };
  const U = op(CL.ClipType.ctUnion, all), closed = off(off(U, 5), -5), fill = op(CL.ClipType.ctDifference, closed, U).filter(p => { const a = Math.abs(CL.Clipper.Area(p)) / SC / SC; return a > .25 && a < 34; });
  return { rings: op(CL.ClipType.ctUnion, U, off(fill, .03)).map(p => p.map(q => [q.X / SC, q.Y / SC])), fill: fill.map(p => p.map(q => [q.X / SC, q.Y / SC])) };
}
const VERF = lin(0xf0f0ec), BETON = lin(0xa9a8a2), STAAL = lin(0x8d9498), GRAS = lin(0x6f8250);

// echte rijstroken uit OpenStreetMap: elke weg krijgt per stuk het aantal van het dichtste meetpunt
const BR = { motorway: 3.75, trunk: 3.5 };
function stroken(ways, L) {
  if (!L.length) return ways; const C = 90, idx = new Map(); for (const p of L) { const k = Math.floor(p[1] / C) * 4096 + Math.floor(p[2] / C); let l = idx.get(k); if (!l) idx.set(k, l = []); l.push(p); } const uit = [];
  const zet = (w, n) => { if (!n) return w; const b = BR[w.cls] || 3.25, o = { ...w }; if (w.one) { o.n = n; o.W = Math.max(n === 1 ? (w.ramp ? 5.4 : 4.6) : 0, n * b + (w.rank > 7 && !w.ramp ? 2 : .5)); } else if (n >= 3) { o.n = n; o.W = n * 3.15 + .5; } else if (n === 1) o.W = Math.min(w.W, 4.8); return o; };
  for (const w of ways) { if (w.rank < 5 || w.round || w.rail) { uit.push(w); continue; } const hit = []; let c = 0; const r = w.r, S = [0]; for (let i = 1; i < r.length; i++) { const a = [r[i - 1][0] * Q, r[i - 1][1] * Q], b = [r[i][0] * Q, r[i][1] * Q], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; const seen = new Set(); for (let x = Math.floor((Math.min(a[0], b[0]) - 6) / C); x <= Math.floor((Math.max(a[0], b[0]) + 6) / C); x++) for (let z = Math.floor((Math.min(a[1], b[1]) - 6) / C); z <= Math.floor((Math.max(a[1], b[1]) + 6) / C); z++) for (const p of idx.get(x * 4096 + z) || []) { if (seen.has(p)) continue; seen.add(p); const t = ((p[1] - a[0]) * dx + (p[2] - a[1]) * dz) / l / l; if (t < 0 || t > 1) continue; const d = Math.abs((p[1] - a[0]) * dz - (p[2] - a[1]) * dx) / l; if (d < 3.2) hit.push([c + t * l, p[3] >> 5]); } c += l; S.push(c); }
    if (!hit.length) { uit.push(w); continue; } hit.sort((a, b) => a[0] - b[0]); const bij = d => { let b = hit[0]; for (const h of hit) if (Math.abs(h[0] - d) < Math.abs(b[0] - d)) b = h; return b[1]; }; let run = null; for (let i = 1; i < r.length; i++) { const n = bij((S[i - 1] + S[i]) / 2); if (!run || run.n !== n) { run = { n, r: [r[i - 1]] }; uit.push(zet({ ...w, r: run.r }, n)); } run.r.push(r[i]); } }
  return uit;
}
// losse stompjes weg, en wegen die net niet raken aan elkaar maken
function opkuis(ways, rotondes) {
  const key = q => (q[0] + 8192) * 65536 + q[1] + 8192, cnt = new Map(), W = ways.filter(w => w.rank > 1); for (const w of W) w.r.forEach((q, i) => cnt.set(key(q), (cnt.get(key(q)) || 0) + (i && i < w.r.length - 1 ? 2 : 1)));
  const rand = q => q[0] % EXT === 0 || q[1] % EXT === 0; const C = 80, idx = new Map(); W.forEach(w => { if (w.rank < 2) return; for (let i = 1; i < w.r.length; i++) { const a = w.r[i - 1], b = w.r[i], o = [w, a, b]; for (let x = Math.floor((Math.min(a[0], b[0]) - 24) / C); x <= Math.floor((Math.max(a[0], b[0]) + 24) / C); x++) for (let z = Math.floor((Math.min(a[1], b[1]) - 24) / C); z <= Math.floor((Math.max(a[1], b[1]) + 24) / C); z++) { const k = x * 8192 + z; let l = idx.get(k); if (!l) idx.set(k, l = []); l.push(o); } } });
  for (const w of W) { if (w.tun || w.br || w.round) continue; let len = 0; for (let i = 1; i < w.r.length; i++) len += Math.hypot(w.r[i][0] - w.r[i - 1][0], w.r[i][1] - w.r[i - 1][1]) * Q;
    for (const e of [0, 1]) { const q = e ? w.r.at(-1) : w.r[0], v = e ? w.r.at(-2) : w.r[1]; if (cnt.get(key(q)) !== 1 || rand(q)) continue; let best = null; const l0 = Math.hypot(q[0] - v[0], q[1] - v[1]) || 1, hx = (q[0] - v[0]) / l0, hz = (q[1] - v[1]) / l0;
      if (w.rank > 1) for (const [o, a, b] of idx.get(Math.floor(q[0] / C) * 8192 + Math.floor(q[1] / C)) || []) { if (o === w || o.br !== w.br || o.tun || (w.rank > 2 && o.rank < 3)) continue; const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = clamp(((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / l, 0, 1), p = [Math.round(a[0] + dx * t), Math.round(a[1] + dz * t)], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d * Q > (w.rank > 4 ? 16 : 9) || (d * Q > 3 && ((p[0] - q[0]) * hx + (p[1] - q[1]) * hz) / d < .45)) continue; if (!best || d < best.d) best = { d, p, o, a, b }; }
      if (best) { const { p, o } = best; let i = o.r.findIndex((s, i) => i && ((s === best.b && o.r[i - 1] === best.a))); if (i < 0) for (let k = 1, bd = 1e9; k < o.r.length; k++) { const a = o.r[k - 1], b = o.r[k], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l, 0, 1), d = Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]); if (d < bd) { bd = d; i = k; } } const dicht = [best.a, best.b].find(s => Math.hypot(s[0] - p[0], s[1] - p[1]) * Q < 2.5), P = dicht || p; if (!dicht && i > 0) o.r.splice(i, 0, P); if (P[0] !== q[0] || P[1] !== q[1]) { if (e) w.r.push(P); else w.r.unshift(P); } cnt.set(key(P), 3); cnt.set(key(q), 2); }
      else if (len < (w.rank > 3 ? 16 : 11)) w.weg = 1; } }
}

async function build(tx, ty, pts8, store) {
  const T9 = await Promise.all([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => get(tx + i % 3 - 1, ty + (i / 3 | 0) - 1).catch(e => { if (i === 4) throw e; return { L: {}, ways: [], dens: new Uint16Array(256) }; })));
  HG = await heights(tx, ty); const hg = HG, L = T9[4].L;
  const each = (name, f) => { const l = L[name]; if (l) for (let i = 0; i < l.length; i++) f(l.feature(i)); };
  const urban = (x, z) => { let n = 0; const cx = Math.floor(x / TILE * 16), cz = Math.floor(z / TILE * 16); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const X = cx + a + 16, Y = cz + b + 16; if (X < 0 || Y < 0 || X > 47 || Y > 47) continue; n += T9[(X >> 4) + 3 * (Y >> 4)].dens[(X & 15) + 16 * (Y & 15)]; } return n >= 14 ? n > 95 ? 2 : 1 : 0; };
  const P = pts8 || []; // [soort, x, z, waarde] in meter t.o.v. de tegel
  const rotondes = P.filter(p => p[0] === 8).map(p => [8, p[1], p[2], p[3] / 4]);

  // ---- wegen verzamelen, rotondes afsplitsen ----
  let ways = []; const M = 1150;
  T9.forEach((t, i) => { const ox = (i % 3 - 1) * EXT, oy = ((i / 3 | 0) - 1) * EXT, own = i === 4; for (const w of t.ways) { let r = w.r.map(q => [q[0] + ox, q[1] + oy]); if (!own && !r.some(q => q[0] > -M && q[1] > -M && q[0] < EXT + M && q[1] < EXT + M)) continue;
    if (w.rank < 2 || w.rank > 7 || w.tun || w.br) { ways.push({ ...w, r, own }); continue; }
    let cur = null; const inR = (a, b) => { for (const R of rotondes) { const c = p => Math.abs(Math.hypot(p[0] * Q - R[1], p[1] * Q - R[2]) - R[3]) < Math.max(2.5, R[3] * .28); if (c(a) && c(b)) { const m = [(a[0] + b[0]) / 2 * Q - R[1], (a[1] + b[1]) / 2 * Q - R[2]], d = m[0] * (b[1] - a[1]) - m[1] * (b[0] - a[0]); if (Math.abs(d) * Q > R[3] * Math.hypot(b[0] - a[0], b[1] - a[1]) * Q * .55) return d < 0 ? 1 : -1; } } return 0; };
    for (let i = 1; i < r.length; i++) { const k = inR(r[i - 1], r[i]); if (!cur || cur.rd !== k) { cur = { rd: k, r: [r[i - 1]] }; ways.push({ ...w, own, r: cur.r, ...(k ? { round: 1, one: k, n: 1, W: Math.max(5.6, Math.min(w.W, 6.4)) } : {}) }); } cur.r.push(r[i]); }
  } });
  opkuis(ways, rotondes); ways = stroken(ways, P.filter(p => p[0] === 9 && p[3] >> 5)); ways = ways.filter(w => !w.weg);
  grade(ways);

  // fijne punten met hoogtes
  const fijn = w => { if (w.f) return w.f; const f = { p: [], r: [], s: [], t: [] }, N = w.N, st = w.br ? 9 : 6; for (let i = 0; i < N.length; i++) { if (i) { const a = N[i - 1], b = N[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / st); for (let k = 1; k < n; k++) { const t = k / n; f.p.push([a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t]); f.r.push(a.r + (b.r - a.r) * t); f.t.push(w.br ? (a.h + a.r) * (1 - t) + (b.h + b.r) * t : null); } } f.p.push([w.r[i][0] * Q, w.r[i][1] * Q]); f.r.push(N[i].r); f.t.push(w.br ? N[i].h + N[i].r : null); }
    f.y = (i, x, z) => f.t[i] ?? H(x, z) + f.r[i]; f.c = cumOf(f.p); return w.f = f; };
  const near = ways.filter(w => w.rank !== -2 && (w.own || w.r.some(q => q[0] > -140 && q[1] > -140 && q[0] < EXT + 140 && q[1] < EXT + 140)));
  // opzoeken: afstand tot de dichtste rijbaan
  const CE = 24, idx = new Map(); near.forEach(w => { if (w.rank < 3) return; const f = fijn(w); for (let i = 1; i < f.p.length; i++) { const a = f.p[i - 1], b = f.p[i], R = w.W / 2 + 4, o = [a, b, w, i]; for (let x = Math.floor((Math.min(a[0], b[0]) - R) / CE); x <= Math.floor((Math.max(a[0], b[0]) + R) / CE); x++) for (let z = Math.floor((Math.min(a[1], b[1]) - R) / CE); z <= Math.floor((Math.max(a[1], b[1]) + R) / CE); z++) { const k = x * 4096 + z; let l = idx.get(k); if (!l) idx.set(k, l = []); l.push(o); } } });
  const pd = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t]; };
  const dicht = (x, z, skip) => { let best = null; for (const o of idx.get(Math.floor(x / CE) * 4096 + Math.floor(z / CE)) || []) { if (skip && skip(o[2])) continue; const [d, t] = pd(x, z, o[0], o[1]), s = d - o[2].W / 2; if (!best || s < best.s) best = { s, d, w: o[2], i: o[3], t, a: o[0], b: o[1] }; } return best; };

  // ---- ondergrond als kleurkaart, met water (halve dekking) en gaten (geen dekking) ----
  const mask = { water: [], lines: [], holes: [] }; each('water', f => { if (f.type === 3 && f.properties.brunnel !== 'tunnel') for (const p of polys(f.loadGeometry())) mask.water.push(p.map(r => r.flatMap(q => [q.x / EXT, q.y / EXT]))); });
  each('waterway', f => { if (f.type === 2 && f.properties.brunnel !== 'tunnel') for (const l of f.loadGeometry()) mask.lines.push([({ river: 8, canal: 12, stream: 2 }[f.properties.class] || 1.4) / TILE, l.flatMap(q => [q.x / EXT, q.y / EXT])]); });
  const land = [], woods = [], greens = [];
  each('landuse', f => { const c = GEBRUIK[f.properties.class]; if (c && f.type === 3) for (const p of polys(f.loadGeometry())) land.push([c, p]); });
  each('park', f => { if (f.type === 3 && f.properties.class !== 'protected_area') for (const p of polys(f.loadGeometry())) if (Math.abs(area(p[0])) < EXT * EXT * .5) land.push([0x9db981, p]); });
  each('landcover', f => { const k = f.properties.class; if (f.type === 3) for (const p of polys(f.loadGeometry())) { land.push([LAND[k] || 0x9db981, p]); if (k === 'wood') woods.push(p); else if (k === 'grass') greens.push(p); } });

  // ---- gebouwen ----
  const chunks = Array.from({ length: 16 }, () => new Bld()), rings = [], shops = [];
  each('landuse', f => { if (f.type === 3 && /retail|commercial/.test(f.properties.class)) for (const p of polys(f.loadGeometry())) shops.push(p[0]); });
  const indus = []; each('landuse', f => { if (f.type === 3 && /industrial/.test(f.properties.class)) for (const p of polys(f.loadGeometry())) indus.push(p[0]); });
  const pip = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i].y > y) !== (r[j].y > y) && x < (r[j].x - r[i].x) * (y - r[i].y) / (r[j].y - r[i].y) + r[i].x) c = !c; return c; };
  const tanks = P.filter(p => p[0] === 13); each('building', f => {
    const pr = f.properties; if (f.type !== 3 || pr.hide_3d) return;
    for (const poly of polys(f.loadGeometry())) {
      let r = poly[0].slice(0, -1), cx = 0, cy = 0; for (const p of r) { cx += p.x; cy += p.y; } cx /= r.length; cy /= r.length; if (cx < 0 || cy < 0 || cx >= EXT || cy >= EXT) continue;
      const A = Math.abs(area(poly[0])) * Q * Q; if (A < 8) continue; if (A < 900 && tanks.some(t => Math.hypot(t[1] - cx * Q, t[2] - cy * Q) < 13 || pip(poly[0], t[1] / Q, t[2] / Q))) continue;
      const seed = 1 + Math.floor(rnd((tx % 97) * 4096 + cx + cy * 1.37) * 900), h0 = +pr.render_height || 5, min = +pr.render_min_height || 0, X = cx * Q, Zz = cy * Q, ch = chunks[Math.min(3, X / TILE * 4 | 0) + 4 * Math.min(3, Zz / TILE * 4 | 0)];
      let pts = r.map(p => [p.x * Q, p.y * Q]); if (area(poly[0]) > 0) pts.reverse(); rings.push(pts.flat());
      const ub = urban(X, Zz), hs = pts.map(p => H(p[0], p[1])), lo = Math.min(...hs), hi = Math.max(...hs), y = min ? H(X, Zz) : lo + Math.min(1.2, (hi - lo) * .6), y0 = min || lo - y - 1.2;
      let h = h0 <= 5 ? (A < 35 ? 2.7 : ub === 2 ? 8.6 + rnd(seed) * 3 : 5.7 + rnd(seed) * 1.4) : h0; const ind = indus.some(q => pip(q, cx, cy)), loods = A > 500 && h < 15 && (ind || (A > 1100 && h0 <= 5 && ub < 2)), house = !loods && (h < 14.5 || (ub && h < 27 && rnd(seed + 21) < .8)), shed = A < 35 && h < 4;
      if (loods && h0 <= 5) h = 7 + rnd(seed) * 2; const zin = shops.some(q => pip(q, cx, cy)); const col = lin(loods ? [0xb9bcbd, 0x8f969b, 0xc7c4bb, 0x7f8a92][seed % 4] : house ? GEVEL[seed % GEVEL.length] : HOOG[seed % HOOG.length]);
      // straatkant: muur die naar een weg kijkt
      const soort = (p, q) => { if (shed) return 6; if (loods) return 5; if (!house) return 4; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 2.6) return 1; const nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l, mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; for (const k of [3, 8, 14]) { const e = dicht(mx + nx * k, mz + nz * k); if (e && e.s < 3) return l > 4 && ((zin && rnd(seed + 5) < .75) || (ub === 2 && e.w.rank > 4 && rnd(seed + 5) < .5)) ? 3 : 2; } return 1; };
      const o = A > 24 && A < 460 && (house || shed) && !min ? obb([...pts, pts[0]]) : null;
      if (o && A / o.A > .78 && Math.min(o.b - o.a, o.d - o.c) < 16 && !(shed && seed % 3)) {
        let { ux, uz, a, b, c, d } = o; const U = (u, v) => [u * ux - v * uz, u * uz + v * ux]; let along = b - a >= d - c; const asp = Math.max(b - a, d - c) / Math.min(b - a, d - c); if (asp > 1.3 && A < 130 && ub) along = !along;
        let C = along ? [U(a, c), U(b, c), U(b, d), U(a, d)] : [U(b, c), U(b, d), U(a, d), U(a, c)]; const span = along ? d - c : b - a, lang = along ? b - a : d - c, rise = Math.min(span * (.36 + rnd(seed + 2) * .14), shed ? 1.2 : 4.8), roof = lin(DAK[(seed >> 3) % DAK.length]);
        const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], R1 = mid(C[1], C[2]), R0 = mid(C[3], C[0]), s = Math.sign((C[1][0] - C[0][0]) * (C[2][1] - C[1][1]) - (C[1][1] - C[0][1]) * (C[2][0] - C[1][0])) || 1;
        for (let i = 0; i < 4; i++) { let p = C[i], q = C[(i + 1) % 4]; if (s > 0) [p, q] = [q, p]; ch.wall(p[0], p[1], q[0], q[1], y, y0, h, col, seed, soort(p, q)); }
        const wit = lin(seed % 3 ? 0xe4e2dc : 0x3a3d40);
        for (const [p, q, ra, rb] of [[C[0], C[1], R0, R1], [C[2], C[3], R1, R0]]) {
          let nx = p[0] - ra[0], nz = p[1] - ra[1]; const l = Math.hypot(nx, nz) || 1, k = Math.hypot(rise, l), hx = nx / l, hz = nz / l, ny = l / k; nx = hx * rise / k; nz = hz * rise / k; const ov = shed ? .15 : .38, dy = ov * rise / l, ex = v => [v[0] + hx * ov, v[1] + hz * ov], A1 = ex(p), S = ex(q), ln = Math.hypot(q[0] - p[0], q[1] - p[1]);
          ch.quad(ch.v(A1[0], y + h - dy, A1[1], nx, ny, nz, roof, 0, 0, X, Zz, seed, 7), ch.v(S[0], y + h - dy, S[1], nx, ny, nz, roof, ln, 0, X, Zz, seed, 7), ch.v(rb[0], y + h + rise, rb[1], nx, ny, nz, roof, ln, k + ov, X, Zz, seed, 7), ch.v(ra[0], y + h + rise, ra[1], nx, ny, nz, roof, 0, k + ov, X, Zz, seed, 7));
          if (!shed) { ch.quad(ch.v(A1[0], y + h - dy - .24, A1[1], hx, 0, hz, wit, 0, 0, 0, 0, seed, 0), ch.v(S[0], y + h - dy - .24, S[1], hx, 0, hz, wit, 0, 0, 0, 0, seed, 0), ch.v(S[0], y + h - dy, S[1], hx, 0, hz, wit, 0, 0, 0, 0, seed, 0), ch.v(A1[0], y + h - dy, A1[1], hx, 0, hz, wit, 0, 0, 0, 0, seed, 0)); ch.quad(ch.v(A1[0], y + h - dy - .24, A1[1], 0, -1, 0, wit, 0, 0, 0, 0, seed, 0), ch.v(S[0], y + h - dy - .24, S[1], 0, -1, 0, wit, 0, 0, 0, 0, seed, 0), ch.v(q[0], y + h - .24, q[1], 0, -1, 0, wit, 0, 0, 0, 0, seed, 0), ch.v(p[0], y + h - .24, p[1], 0, -1, 0, wit, 0, 0, 0, 0, seed, 0)); }
        }
        for (const [p, q, t] of [[C[1], C[2], R1], [C[3], C[0], R0]]) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, m = mid(C[0], C[2]); let nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l; if (nx * (t[0] - m[0]) + nz * (t[1] - m[1]) < 0) { nx = -nx; nz = -nz; } ch.i.push(ch.v(p[0], y + h, p[1], nx, 0, nz, col, 0, h, 0, 0, seed, 6), ch.v(q[0], y + h, q[1], nx, 0, nz, col, l, h, 0, 0, seed, 6), ch.v(t[0], y + h + rise, t[1], nx, 0, nz, col, l / 2, h + rise, 0, 0, seed, 6)); }
        if (!shed && rnd(seed + 9) < .8) { const k = .7 / (lang || 1), e = rnd(seed + 11) < .5 ? k : 1 - k, x = R0[0] + (R1[0] - R0[0]) * e, z = R0[1] + (R1[1] - R0[1]) * e; ch.box(x, z, ux, uz, .34, .5, y + h + rise - .7, y + h + rise + .85, col.map(v => v * .8), 6); }
        if (!shed && rise > 2.6 && rnd(seed + 14) < .34 && lang > 5) { const sd = rnd(seed + 15) < .5 ? [C[0], C[1]] : [C[2], C[3]], m = mid(...sd), g = mid(R0, R1), k = .55, x = m[0] + (g[0] - m[0]) * k * .72, z = m[1] + (g[1] - m[1]) * k * .72; const al = along; ch.box(x, z, al ? ux : -uz, al ? uz : ux, 1.05, span * .5 * .36, y + h + rise * .3, y + h + rise * .3 + 1.75, wit, 8); }
      } else {
        for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; ch.wall(p[0], p[1], q[0], q[1], y, y0, h + (house || loods ? .35 : .9), col, seed, soort(p, q)); }
        const hol = poly.slice(1).map(g => g.slice(0, -1).map(p => [p.x * Q, p.y * Q])); for (const g of hol) for (let i = 0; i < g.length; i++) { const p = g[i], q = g[(i + 1) % g.length]; ch.wall(p[0], p[1], q[0], q[1], y, y0, h, col, seed, loods ? 5 : house ? 1 : 4); }
        const fl = [], ho = [], base = ch.k, rc = lin(house ? 0x74726f : 0x8f9294); [pts, ...hol].forEach((g, k) => { if (k) ho.push(fl.length / 2); for (const p of g) { fl.push(p[0], p[1]); ch.v(p[0], y + h, p[1], 0, 1, 0, rc, 0, 0, X, Zz, seed, 9); } }); for (const q of earcut(fl, ho)) ch.i.push(base + q);
        if (!house && !min && A > 180) { const n = 1 + seed % 3; for (let k = 0; k < n; k++) { const e = pts[(seed + k * 3) % pts.length], x = X + (e[0] - X) * .45, z = Zz + (e[1] - Zz) * .45; if (pip(poly[0], x / Q, z / Q)) ch.box(x, z, 1, 0, 1.2 + k * .5, 1.6, y + h, y + h + 1.6 + k * .4, lin(0x9ba0a3), 6); } }
      }
    }
  });

  // ---- linten: berm, asfalt, markering ----
  const casing = new Buf(), surf = new Buf(), rail = new Buf(), paint = new Buf(), sol = new Sol(), mark = { p: [], a: [], i: [], n: 0 }, lines = [], lamps = [], signs = [], props = [];
  const deg = new Map(); for (const w of near) if (w.rank > 1) w.N.forEach((n, i) => { const d = deg.get(n) || { n: 0, w: 0, r: 0, W: [] }; d.n += i && i < w.N.length - 1 ? 2 : 1; d.w = Math.max(d.w, w.W); d.r = Math.max(d.r, w.rank); d.W.push(w); if (w.round) d.rd = 1; deg.set(n, d); });
  const G = 1024, gc = TILE / G, bit = new Uint8Array(G * G); const own = ways.filter(w => w.own && w.rank !== -2); own.sort((a, b) => a.br - b.br || a.rank - b.rank);
  const inside = (x, z) => x >= 0 && z >= 0 && x <= TILE && z <= TILE;
  for (const y of own) {
    const f = fijn(y), Hf = y.W / 2, len = f.c.at(-1), hy = f.y; if (len < .05) continue;
    if (y.rail) { if (!y.tun) { band(rail, f.p, 1.7, lin(0x8b857b), (i, x, z) => hy(i, x, z) + .1); for (const s of [-.72, .72]) { const o = []; ribbon(f.p, s, (i, x, z, rx, rz) => o.push([x + rx, z + rz])); band(rail, o, .05, lin(0x5b5550), (i, x, z) => hy(i, x, z) + .24, false); } if (Math.max(...f.r) > .35) body(y, f, 2.1); } continue; }
    if (y.rank === -1) { if (!y.tun) { band(casing, f.p, (y.sub === 'pedestrian' ? 4 : y.W) / 2, lin(y.sub === 'cycleway' ? 0x9a6152 : 0xb7b1a5), (i, x, z) => hy(i, x, z) + .03); if (y.br || Math.max(...f.r) > .5) body(y, f, 1.3); } continue; }
    const ur = y.N.map(n => urban(n.x, n.z)); const deep = Math.min(...f.r) < -.3, hoog = y.br || Math.max(...f.r) > .35;
    if (y.rank < 8 && y.rank > 1 && !y.br) band(casing, f.p, Hf + .35, lin(y.rank === 2 ? 0x8f8c84 : 0x7d7a70), (i, x, z) => hy(i, x, z) + .02); else if (y.rank > 7) band(casing, f.p, Hf + 1.1, lin(0x77766f), (i, x, z) => hy(i, x, z) + .02);
    band(surf, f.p, Hf, lin(y.rank === 1 ? 0x9c8f74 : y.rank === 2 ? 0x7d7d7c : y.rank > 7 ? 0x5a5a59 : 0x646362), (i, x, z) => hy(i, x, z) + .05);
    for (const p of f.p) { const R = Math.ceil((Hf + 1.5) / gc) + 1, cx = p[0] / gc | 0, cz = p[1] / gc | 0; for (let a = -R - 1; a <= R + 1; a++) for (let b = -R - 1; b <= R + 1; b++) if (Math.hypot(a, b) * gc < Hf + 3.6) { const X = cx + a, Y = cz + b; if (X >= 0 && Y >= 0 && X < G && Y < G) bit[X + Y * G] = 1; } }
    if (hoog && y.rank > 1) body(y, f, Hf + (y.rank > 7 ? 1.3 : y.rank > 3 ? 1.6 : .7)); if (deep && y.rank > 1) sleuf(y, f, Hf + (y.rank > 7 ? .9 : .55));
    if (y.rank > 3 && !y.round) { // markering tussen de kruispunten
      let from = 0; const cuts = []; { let c = 0; y.N.forEach((n, i) => { if (i) c += Math.hypot(n.x - y.N[i - 1].x, n.z - y.N[i - 1].z); const d = deg.get(n); if (d.n > 2) { const g = d.w / 2 + 2.6; cuts.push([c - g, c + g]); } }); } cuts.push([len, len]);
      for (const [a, b] of cuts) { if (a - from > 5) { const e = Math.min(a, len), s = sub(f.p, f.c, from, e), base = mark.n; let d = from, lx = 0, lz = 0, k = 0; const n = y.one ? y.n : y.n >= 3 ? -y.n : (y.rank >= 5 && y.W > 5 ? -2 : 0);
          ribbon(s, Hf, (i, x, z, rx, rz) => { if (i) d += Math.hypot(x - lx, z - lz); lx = x; lz = z; while (k < f.c.length - 2 && f.c[k + 1] < d) k++; const t = clamp((d - f.c[k]) / (f.c[k + 1] - f.c[k] || 1), 0, 1), R = f.r[k] + (f.r[k + 1] - f.r[k]) * t; for (const q of [-1, 1]) { const X = x + rx * q, Z = z + rz * q; mark.p.push(X, (y.br ? f.t[k] + (f.t[k + 1] - f.t[k]) * t : H(X, Z) + R) + .06, Z); mark.a.push(q * Hf, d, n, y.rank >= 6 || y.cls === 'motorway' ? Hf : -Hf); mark.n++; } if (i) { const q = base + i * 2; mark.i.push(q - 2, q - 1, q, q - 1, q + 1, q); } }); } from = Math.max(from, b); }
    }
    const step = y.rank > 7 ? 48 : 34, at = d => { let i = 1; while (i < f.c.length - 1 && f.c[i] < d) i++; const t = (d - f.c[i - 1]) / (f.c[i] - f.c[i - 1] || 1), a = f.p[i - 1], b = f.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, i, r: f.r[i - 1] + (f.r[i] - f.r[i - 1]) * t, y: f.t[i] == null ? null : f.t[i - 1] + (f.t[i] - f.t[i - 1]) * t }; };
    if (!deep && y.rank > 3 && !y.ramp && (y.rank > 5 || ur[0]) && lamps.length < 7000) for (let d = step / 2; d < len; d += step) { const q = at(d), o = Hf + 1.1, x = q.x - q.dz * o, z = q.z + q.dx * o; if (!inside(x, z)) continue; const e = dicht(x, z, w => w === y); if (e && e.s < .6) continue; lamps.push(x, z, Math.atan2(q.dz, -q.dx), y.rank > 7 ? 1.4 : 1, q.y ?? H(x, z) + q.r); }
    // vangrails langs snelwegen
    if (y.rank > 7 && !deep) for (const sd of y.one ? [1, -1] : [1]) { let run = [], lst = null; const flush = () => { if (run.length > 2) rel(run); run = []; }; ribbon(f.p, (Hf + 1.0) * sd, (i, x, z, rx, rz) => { const X = x + rx, Z = z + rz, e = dicht(X, Z, w => w === y); if (y.br || (e && e.s < .5)) return flush(); run.push([X, hy(i, X, Z), Z, rx, rz]); }); flush(); }
    // borden: eenrichting en verboden toegang, rotonde
    const zet = (soort, n, v, o = 3) => { // bord rechts van wie vanaf punt n in richting v kijkt
      const l = Math.hypot(...v) || 1, dx = v[0] / l, dz = v[1] / l, x = n.x - dx * o - dz * (Hf + .75), z = n.z - dz * o + dx * (Hf + .75); if (inside(n.x, n.z)) signs.push(soort, x, z, H(x, z) + n.r, Math.atan2(dx, -dz)); };
    const N = y.N, n0 = N[0], n1 = N.at(-1), d0 = deg.get(n0), d1 = deg.get(n1), v0 = [N[1].x - n0.x, N[1].z - n0.z], v1 = [n1.x - N.at(-2).x, n1.z - N.at(-2).z];
    if (y.one && !y.round && y.rank > 2 && y.rank < 7 && !y.ramp && len > 25) { const s = y.one > 0, A = s ? n0 : n1, B = s ? n1 : n0, va = s ? v0 : v1.map(q => -q), vb = s ? v1 : v0.map(q => -q), los = n => { const d = deg.get(n); return d.n > 2 && !d.rd && d.W.some(w => w !== y && w.rank > 2 && !w.one); }; if (los(A)) zet(1, A, va, -(deg.get(A).w / 2 + 2)); if (los(B)) zet(2, B, vb.map(q => -q), -(deg.get(B).w / 2 + 1.5)); }
    if (!y.round && y.rank > 2) for (const [n, d, v] of [[n0, d0, v0.map(q => -q)], [n1, d1, v1]]) if (d.rd && len > 12 && !(y.one > 0 && n === n0) && !(y.one < 0 && n === n1)) { zet(3, n, v, 6.5); const l = Math.hypot(...v) || 1; tanden(n.x - v[0] / l * (3 + 1), n.z - v[1] / l * (3 + 1), v[0] / l, v[1] / l, y); }
    lines.push({ p: y.r.flat(), y: N.map(n => n.h + n.r), r: N.map(n => n.r), cls: y.cls, w: y.W, n: y.n, one: y.one, rank: y.rank, ramp: y.ramp, tun: deep && y.tun ? 1 : 0, br: y.br ? 1 : 0, rd: y.round || 0, ur });
  }
  function quad(b, x, z, dx, dz, a0, a1, s0, s1, c, dy) { const y = (X, Z) => { const e = dicht(X, Z); return (e && e.s < 1 ? fijn(e.w).y(e.t < .5 ? e.i - 1 : e.i, X, Z) : H(X, Z)) + dy; }, P = (a, s) => { const X = x + dx * a - dz * s, Z = z + dz * a + dx * s; return b.v(X, y(X, Z), Z, c); }, k = [P(a0, s0), P(a1, s0), P(a1, s1), P(a0, s1)]; b.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); }
  function tanden(x, z, dx, dz, w) { const Hf = w.W / 2, s0 = w.one ? -Hf + .3 : .15; for (let s = s0; s < Hf - .35; s += .62) { const P = (a, q) => { const X = x + dx * a - dz * q, Z = z + dz * a + dx * q; return paint.v(X, H(X, Z) + .08, Z, VERF); }; paint.i.push(P(0, s), P(0, s + .46), P(-.62, s + .23)); } }
  function rel(run) { // vangrail
    for (let i = 1; i < run.length; i++) { const a = run[i - 1], b = run[i]; if (Math.hypot(b[0] - a[0], b[2] - a[2]) > 14) continue; sol.face([a[0], a[1] + .45, a[2]], [b[0], b[1] + .45, b[2]], [b[0], b[1] + .78, b[2]], [a[0], a[1] + .78, a[2]], STAAL, 3); sol.face([b[0], b[1] + .45, b[2]], [a[0], a[1] + .45, a[2]], [a[0], a[1] + .78, a[2]], [b[0], b[1] + .78, b[2]], STAAL, 3); if (i % 1 === 0) { const s = .05; sol.face([a[0] - s, a[1] - .1, a[2]], [a[0] + s, a[1] - .1, a[2] + s], [a[0] + s, a[1] + .7, a[2] + s], [a[0] - s, a[1] + .7, a[2]], STAAL, 3); } }
  }
  function body(w, f, half) { // brugdek of talud
    const E = []; ribbon(f.p, half, (i, x, z, rx, rz, tx, tz) => { const l = Math.hypot(rx, rz) || 1; E.push([x - rx, z - rz, x + rx, z + rz, rx / l, rz / l, i, x, z]); }); const Y = (i, x, z) => f.y(i, x, z) - .03, st = w.rail ? lin(0x9a9790) : BETON;
    for (let k = 1; k < E.length; k++) { const a = E[k - 1], b = E[k], ia = a[6], ib = b[6]; if (!w.br && f.r[ia] < .3 && f.r[ib] < .3) continue;
      const al = [a[0], Y(ia, a[0], a[1]), a[1]], ar = [a[2], Y(ia, a[2], a[3]), a[3]], bl = [b[0], Y(ib, b[0], b[1]), b[1]], br = [b[2], Y(ib, b[2], b[3]), b[3]]; sol.face(al, bl, br, ar, w.br ? st : lin(0x8a8878));
      if (w.br) { const D = w.rank > 5 || w.rail ? 1.15 : .75, dn = p => [p[0], p[1] - D, p[2]], ho = (p, h) => [p[0], p[1] + h, p[2]]; sol.face(dn(al), al, bl, dn(bl), st); sol.face(al, dn(al), dn(bl), bl, st); sol.face(ar, dn(ar), dn(br), br, st); sol.face(dn(ar), ar, br, dn(br), st); sol.face(dn(al), dn(bl), dn(br), dn(ar), lin(0x77766f)); sol.face(dn(ar), dn(br), dn(bl), dn(al), lin(0x77766f));
        for (const [p, q, s] of [[al, bl, 1], [ar, br, -1]]) { const nx = a[4] * s * .22, nz = a[5] * s * .22, p2 = [p[0] + nx, p[1], p[2] + nz], q2 = [q[0] + nx, q[1], q[2] + nz], h = w.rank === -1 ? .1 : .38; const F = (A, B, C, D, c, m) => { sol.face(A, B, C, D, c, m); sol.face(D, C, B, A, c, m); }; F(p2, q2, ho(q2, h), ho(p2, h), st); F(ho(p, h), ho(q, h), ho(q2, h), ho(p2, h), st); F(p, q, ho(q, h), ho(p, h), st); if (!w.rail) for (const y of [.62, .86, 1.08]) F(ho(p, y), ho(q, y), ho(q, y + .05), ho(p, y + .05), STAAL, 3); if (!w.rail) F(ho(p, 0), [p[0] + (q[0] - p[0]) * .02, p[1], p[2] + (q[2] - p[2]) * .02], [p[0] + (q[0] - p[0]) * .02, p[1] + 1.1, p[2] + (q[2] - p[2]) * .02], ho(p, 1.1), STAAL, 3); }
      } else for (const [p, q, s] of [[al, bl, -1], [ar, br, 1]]) { const c = w.rail || !urban(p[0], p[2]), W1 = (i) => c ? Math.max(.2, f.r[i] * 1.55) : .06, o1 = [p[0] + a[4] * s * W1(ia), 0, p[2] + a[5] * s * W1(ia)], o2 = [q[0] + b[4] * s * W1(ib), 0, q[2] + b[5] * s * W1(ib)]; o1[1] = H(o1[0], o1[2]) - .4; o2[1] = H(o2[0], o2[2]) - .4; const m = dicht((o1[0] + o2[0]) / 2, (o1[2] + o2[2]) / 2, v => v === w); if (m && m.s < 0 && (fijn(m.w).r[m.i] > f.r[ia] - .8)) continue; s < 0 ? sol.face(p, o1, o2, q, c ? GRAS : BETON, c ? 2 : 0) : sol.face(o1, p, q, o2, c ? GRAS : BETON, c ? 2 : 0); if (f.r[ia] > 1.4 && !w.rail && w.rank > 3 && w.rank < 8) rel([[p[0], p[1], p[2]], [q[0], q[1], q[2]]]); }
    }
    if (w.br) { // pijlers en landhoofden
      const clear = (x, z) => { const e = dicht(x, z, v => v.br >= w.br); return !(e && e.s < 1.6); }; const kol = (i, dikte) => { const e = E.find(q => q[6] === i); if (!e) return; const top = f.y(i, e[7], e[8]) - 1, bot = H(e[7], e[8]) - 1; if (top - bot < 1.6) return; const tx = -e[5], tz = e[4], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [e[7] + tx * a * dikte + e[4] * b * half * .82, e[8] + tz * a * dikte + e[5] * b * half * .82]); for (let k = 0; k < 4; k++) { const p = c[k], q = c[(k + 1) % 4]; sol.face([p[0], bot, p[1]], [q[0], bot, q[1]], [q[0], top, q[1]], [p[0], top, p[1]], BETON); sol.face([q[0], bot, q[1]], [p[0], bot, p[1]], [p[0], top, p[1]], [q[0], top, q[1]], BETON); } };
      if (!w.N[0].e.some(e => e.w !== w && e.w.br)) kol(0, .5); if (!w.N.at(-1).e.some(e => e.w !== w && e.w.br)) kol(f.p.length - 1, .5); let last = 0; for (let i = 1; i < f.p.length - 1; i++) if (f.c[i] - last > 22 && f.c.at(-1) - f.c[i] > 12 && clear(f.p[i][0], f.p[i][1])) { kol(i, .45); last = f.c[i]; }
    }
  }
  function sleuf(w, f, half) { // open bak of overdekte tunnel
    const E = []; ribbon(f.p, half, (i, x, z, rx, rz) => E.push([x - rx, z - rz, x + rx, z + rz])); const dk = i => w.tun && f.r[i] < -5.2; const muur = lin(0x8d8b85);
    for (let k = 1; k < E.length; k++) { const a = E[k - 1], b = E[k]; if (f.r[k] > -.25 && f.r[k - 1] > -.25) continue; const cov = dk(k) && dk(k - 1), ya = f.r[k - 1], yb = f.r[k];
      if (!cov) mask.holes.push([a[0], a[1], b[0], b[1], b[2], b[3], a[2], a[3]].map(v => v / TILE));
      sol.face([a[0], H(a[0], a[1]) + ya - .02, a[1]], [b[0], H(b[0], b[1]) + yb - .02, b[1]], [b[2], H(b[2], b[3]) + yb - .02, b[3]], [a[2], H(a[2], a[3]) + ya - .02, a[3]], lin(0x55544f));
      for (const [x1, z1, x2, z2, s] of [[a[0], a[1], b[0], b[1], 1], [a[2], a[3], b[2], b[3], -1]]) { const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, e = dicht(mx, mz, v => v === w || Math.min(...fijn(v).r) > -.3); if (e && e.s < -.2 && Math.abs(fijn(e.w).r[e.i] - (ya + yb) / 2) < 2) continue; const h1 = H(x1, z1), h2 = H(x2, z2), t1 = cov ? h1 + ya + 4.9 : h1 + .85, t2 = cov ? h2 + yb + 4.9 : h2 + .85; const A = [x1, h1 + ya - .1, z1], B = [x2, h2 + yb - .1, z2], C = [x2, t2, z2], D = [x1, t1, z1]; s > 0 ? sol.face(A, B, C, D, muur) : sol.face(B, A, D, C, muur); if (!cov) { const o = s * -.28, dx = (z2 - z1), dz = -(x2 - x1), l = Math.hypot(dx, dz) || 1, X = dx / l * -o, Z = dz / l * -o; const s2 = [[x1 + X, t1, z1 + Z], [x2 + X, t2, z2 + Z]]; const F = (...q) => { sol.face(...q, BETON); sol.face(q[3], q[2], q[1], q[0], BETON); }; F(D, C, s2[1], s2[0]); F([x1 + X, h1 - .3, z1 + Z], [x2 + X, h2 - .3, z2 + Z], s2[1], s2[0]); } }
      if (cov) { const t = (x, z, r) => [x, H(x, z) + r + 4.9, z]; sol.face(t(a[2], a[3], ya), t(b[2], b[3], yb), t(b[0], b[1], yb), t(a[0], a[1], ya), lin(0x6b6a66)); if ((k & 1)) { const c = (p, q, v) => [p[0] + (q[0] - p[0]) * v, H(p[0] + (q[0] - p[0]) * v, p[1] + (q[1] - p[1]) * v), p[1] + (q[1] - p[1]) * v], g = (e, r, v) => { const q = c([e[0], e[1]], [e[2], e[3]], v); q[1] += r + 4.84; return q; }; sol.face(g(a, ya, .56), g(b, yb, .56), g(b, yb, .44), g(a, ya, .44), [255, 244, 214], 4); } }
      for (const [i, j, e] of [[k - 1, k, a], [k, k - 1, b]]) if (dk(i) && dk(j) && (i === 0 || i === E.length - 1 ? !w.N[i ? w.N.length - 1 : 0].e.some(q => q.w !== w && q.w.tun) : !dk(i + (i - j)))) { const r = f.r[i], A = [e[0], H(e[0], e[1]) + r + 4.9, e[1]], B = [e[2], H(e[2], e[3]) + r + 4.9, e[3]], C = [e[2], H(e[2], e[3]) + .9, e[3]], D = [e[0], H(e[0], e[1]) + .9, e[1]]; sol.face(A, B, C, D, BETON); sol.face(D, C, B, A, BETON); }
    }
  }

  // ---- stoepen met afgeronde hoeken ----
  { const list = []; for (const w of near) { if (w.rank < 3 || w.rank > 7 || w.br || w.cls === 'trunk') continue; const f = fijn(w); let run = []; const push = () => { if (run.length > 1) list.push({ pts: run, half: w.W / 2 }); run = []; }; f.p.forEach((p, i) => { if (f.r[i] > .3 || f.r[i] < -.25 || p[0] < -45 || p[1] < -45 || p[0] > TILE + 45 || p[1] > TILE + 45) push(); else run.push(p); }); push(); }
    const { rings: R, fill } = list.length ? outline(list) : { rings: [], fill: [] };
    for (const p of fill) { if (!inside(...p[0])) continue; const b = surf.n; for (const q of p) surf.v(q[0], H(...q) + .05, q[1], lin(0x646362)); for (const t of earcut(p.flat())) surf.i.push(b + t); }
    const tegel = lin([0xa3a19b, 0xada59b, 0x9c9d9d][Math.abs(tx + ty) % 3]), band1 = lin(0xb9b8b2);
    for (const ring of R) { let A = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) A += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]; const eiland = A < 0 && Math.abs(A / 2) < 900 && Math.abs(A / 2) > 6;
      const q = []; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 7); for (let k = 0; k < n; k++) q.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } const n = q.length; if (n < 3) continue;
      const rij = q.map((p, i) => { const a = q[(i + n - 1) % n], b = q[(i + 1) % n]; let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; return [tz / l, -tx / l]; }); let prev = null, eerste = null;
      const maak = i => { const p = q[i], [nx, nz] = rij[i]; if (!inside(p[0], p[1])) return null; const e = dicht(p[0], p[1]); if (e && e.s < -.3) return null; const u = urban(p[0], p[1]); if (!u && !eiland) return null; const r = e ? fijn(e.w).r[e.i] : 0, sm = eiland ? .5 : u > 1 ? 2.3 : 1.7, hh = (x, z) => H(x, z) + r, x1 = p[0] + nx * .16, z1 = p[1] + nz * .16, x2 = p[0] + nx * sm, z2 = p[1] + nz * sm, y = hh(p[0], p[1]), k = .15, y2 = hh(x2, z2) + k + .02;
        return [sol.v(p[0], y - .1, p[1], -nx, 0, -nz, band1), sol.v(p[0], y + k, p[1], -nx, 0, -nz, band1), sol.v(p[0], y + k, p[1], 0, 1, 0, band1), sol.v(x1, y + k, z1, 0, 1, 0, band1), sol.v(x1, y + k, z1, 0, 1, 0, tegel, 1), sol.v(x2, y2, z2, 0, 1, 0, tegel, 1), sol.v(x2, y2, z2, nx, 0, nz, band1), sol.v(x2, y2 - .5, z2, nx, 0, nz, band1)]; };
      for (let i = 0; i <= n; i++) { const c = i === n ? eerste : maak(i); if (i === 0) eerste = c; if (c && prev) for (const k of [0, 2, 4, 6]) sol.i.push(prev[k], prev[k + 1], c[k + 1], prev[k], c[k + 1], c[k]); prev = c; }
      if (eiland && Math.abs(A / 2) > 60) { let x = 0, z = 0; for (const p of q) { x += p[0]; z += p[1]; } x /= n; z /= n; if (inside(x, z) && !(dicht(x, z)?.s < 2)) { const b = sol.k; sol.v(x, H(x, z) + .7, z, 0, 1, 0, GRAS, 2); q.forEach((p, i) => { const X = p[0] + rij[i][0] * .45, Z = p[1] + rij[i][1] * .45; sol.v(X, H(X, Z) + .17, Z, 0, 1, 0, GRAS, 2); }); for (let i = 0; i < n; i++) sol.i.push(b, b + 1 + i, b + 1 + (i + 1) % n); props.push(1, x, z, H(x, z) + .6, 0); } }
    } }
  // ---- punten uit OpenStreetMap: zebra's, stopstrepen, haaientanden ----
  const lichten = P.filter(p => p[0] === 1);
  for (const [t, x, z, v] of P) { if (t > 4 || t < 2 || !inside(x, z)) continue; const e = dicht(x, z); if (!e || e.d > 3 || e.w.rank < 3) continue; const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1, dx = (e.b[0] - e.a[0]) / l, dz = (e.b[1] - e.a[1]) / l, W = e.w.W / 2, px = e.a[0] + (e.b[0] - e.a[0]) * e.t, pz = e.a[1] + (e.b[1] - e.a[1]) * e.t;
    if (t === 4) { for (let s = -W + .35; s < W - .4; s += 1) quad(paint, px, pz, dx, dz, -1.6, 1.6, s, s + .5, VERF, .08); if (!lichten.some(q => Math.hypot(q[1] - x, q[2] - z) < 25)) for (const d of [1, -1]) { const X = px - dx * d * 2.4 - dz * d * (W + .7), Z = pz - dz * d * 2.4 + dx * d * (W + .7); signs.push(6, X, Z, H(X, Z), Math.atan2(dx * d, -dz * d)); } }
    else { let best = 1e9, sg = 1; const f = fijn(e.w); for (const [i, n] of e.w.N.entries()) { if (deg.get(n)?.n < 3) continue; const d = Math.hypot(n.x - px, n.z - pz); if (d < best) { best = d; sg = Math.sign((n.x - px) * dx + (n.z - pz) * dz) || 1; if (d < 1) sg = i === 0 ? -1 : 1; } } if (best > 40 && e.w.one) sg = e.w.one; const n = e.w.N.reduce((a, q) => Math.hypot(q.x - px, q.z - pz) < Math.hypot(a.x - px, a.z - pz) ? q : a); if (deg.get(n)?.rd) continue; const DX = dx * sg, DZ = dz * sg, o = best < 6 ? 6 - best : 0, X = px - DX * o, Z = pz - DZ * o; if (t === 2) quad(paint, X, Z, DX, DZ, -.25, .25, e.w.one ? -W + .2 : .1, W - .2, VERF, .08); else tanden(X, Z, DX, DZ, e.w); const sx = X - DX - DZ * (W + .7), sz = Z - DZ + DX * (W + .7); signs.push(t === 2 ? 4 : 5, sx, sz, H(sx, sz), Math.atan2(DX, -DZ)); } }
  for (const [t, x, z, v] of P) if (t === 1 && inside(x, z)) { const e = dicht(x, z); if (e && e.d < 3 && e.w.rank > 2 && !e.w.br) { const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1, dx = (e.b[0] - e.a[0]) / l, dz = (e.b[1] - e.a[1]) / l; let best = 1e9, sg = 0; for (const n of e.w.N) if (deg.get(n)?.n > 2) { const d = Math.hypot(n.x - x, n.z - z); if (d > 4 && d < best && d < 35) { best = d; sg = Math.sign((n.x - x) * dx + (n.z - z) * dz); } } if (sg) quad(paint, x - dx * sg * 1.2, z - dz * sg * 1.2, dx * sg, dz * sg, -.2, .2, e.w.one ? -e.w.W / 2 + .2 : .1, e.w.W / 2 - .2, VERF, .08); } }

  // ---- bomen ----
  const free = (x, z) => x > 0 && z > 0 && x < TILE && z < TILE && !bit[(x / gc | 0) + (z / gc | 0) * G]; const trees = [];
  for (const [set, per, cap] of [[woods, 150, 5200], [greens, 1000, 1300]]) { let tot = 0; for (const p of set) tot += Math.abs(area(p[0])) * Q * Q; const k = Math.min(1 / per, cap / (tot || 1)); let s = 1; for (const p of set) { const xs = p[0].map(q => q.x), ys = p[0].map(q => q.y), x0 = Math.max(0, Math.min(...xs)), x1 = Math.min(EXT, Math.max(...xs)), y0 = Math.max(0, Math.min(...ys)), y1 = Math.min(EXT, Math.max(...ys)), n = (x1 - x0) * (y1 - y0) * Q * Q * k; for (let i = 0; i < n; i++) { const x = x0 + rnd(s++ + tx) * (x1 - x0), y = y0 + rnd(s++ + ty) * (y1 - y0); if (pip(p[0], x, y) && !p.slice(1).some(h => pip(h, x, y)) && free(x * Q, y * Q)) trees.push(x * Q, y * Q, .75 + rnd(s++) * .65, H(x * Q, y * Q)); } } }
  for (const w of own) if (w.rank > 3 && w.rank < 7 && !w.ramp && !w.br && !w.round && rnd(w.r[0][0] + w.r[0][1] * 3) < .3) { const f = fijn(w); for (let d = 12; d < f.c.at(-1) - 10; d += 14) { let i = 1; while (f.c[i] < d) i++; const a = f.p[i - 1], b = f.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = urban(...a), o = w.W / 2 + (u ? 1.35 : 3.2); if (Math.abs(f.r[i]) > .3) continue; for (const s of u ? [1] : [1, -1]) { const x = a[0] - (b[1] - a[1]) / l * o * s, z = a[1] + (b[0] - a[0]) / l * o * s, e = dicht(x, z, v => v === w); if (inside(x, z) && !(e && e.s < 1.5) && !rings.some(r => Math.abs(r[0] - x) < 25 && Math.abs(r[1] - z) < 25 && ((c) => { for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; })(false))) trees.push(x, z, u ? .62 + rnd(d) * .2 : .8 + rnd(d) * .4, H(x, z)); } } }

  const names = [], places = [];
  each('transportation_name', f => { const p = f.properties; if (f.type !== 2 || !(p.name || p.ref)) return; for (const l of f.loadGeometry()) for (const r of clip(l)) names.push({ p: r.flat(), name: p.name || '', ref: p.ref || '', cls: p.class }); });
  each('place', f => { const p = f.properties, g = f.loadGeometry()[0][0]; if (/city|town|village|suburb|quarter/.test(p.class)) places.push({ x: g.x * Q, z: g.y * Q, name: p['name:nl'] || p.name, cls: p.class }); });
  store.set(tx + '/' + ty, { mask, land }); if (store.size > 14) store.delete(store.keys().next().value);
  const hgt = new Float32Array((GN + 1) ** 2); for (let j = 0; j <= GN; j++) for (let i = 0; i <= GN; i++) hgt[i + j * (GN + 1)] = hg[i + GM + (j + GM) * GW];
  return { hgt, casing: casing.out(), surf: surf.out(), rail: rail.out(), paint: paint.out(), sol: sol.out(), mark: { p: new Float32Array(mark.p), a: new Float32Array(mark.a), i: new Uint32Array(mark.i) }, blds: chunks.map(c => c.out()), trees: new Float32Array(trees), lamps: new Float32Array(lamps), signs: new Float32Array(signs), props: new Float32Array(props), lines, names, places, rings };
}

// ---------- grondbeeld: luchtfoto of kleurkaart ----------
async function beeld(tx, ty, d, z, foto) {
  const n = 2 ** (z - 14), S = Math.max(1024, n * 256), c = new OffscreenCanvas(S, S), g = c.getContext('2d'); g.fillStyle = '#a9b48c'; g.fillRect(0, 0, S, S); const css = h => '#' + h.toString(16).padStart(6, '0'), P = (r) => { for (let i = 0; i < r.length; i += 2) i ? g.lineTo(r[i] * S, r[i + 1] * S) : g.moveTo(r[0] * S, r[1] * S); };
  for (const [col, p] of d.land) { g.fillStyle = css(col); g.beginPath(); for (const r of p) P(r.flatMap(q => [q.x / EXT, q.y / EXT])); g.fill('evenodd'); }
  let goed = 0; if (foto) { const jobs = []; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) jobs.push([a, b]); await Promise.all(Array.from({ length: 8 }, async () => { while (jobs.length) { const [a, b] = jobs.pop(); for (let k = 0; k < 2; k++) try { const r = await fetch(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty * n + b}/${tx * n + a}`); if (!r.ok) throw 0; g.drawImage(await createImageBitmap(await r.blob()), a * 256 * S / n / 256, b * S / n, S / n, S / n); goed++; break; } catch { await new Promise(r => setTimeout(r, 400)); } } })); }
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = g.strokeStyle = 'rgba(0,0,0,.5)'; g.beginPath(); for (const p of d.mask.water) { for (const r of p) P(r); } g.fill('evenodd'); g.lineCap = 'butt'; for (const [w, l] of d.mask.lines) { g.lineWidth = Math.max(1.2, w * S); g.beginPath(); P(l); g.stroke(); } g.fillStyle = '#000'; for (const h of d.mask.holes) { g.beginPath(); P(h); g.fill(); }
  return { bm: c.transferToImageBitmap(), foto: goed > n * n * .6, S };
}
const store = new Map(); let rij = Promise.resolve();
onmessage = ({ data: q }) => { rij = rij.then(async () => {
  const { id, tx, ty } = q; try {
    if (q.img) { const d = store.get(id); if (!d) return postMessage({ id, img: 1, err: 'weg' }); const r = await beeld(tx, ty, d, q.z, q.foto); return postMessage({ id, img: 1, z: q.z, ...r }, [r.bm]); }
    URL.t = q.url; const o = await build(tx, ty, q.pts, store), tr = []; const walk = v => { if (ArrayBuffer.isView(v)) tr.push(v.buffer); else if (v && typeof v === 'object' && v !== o.lines && v !== o.names && v !== o.rings) Object.values(v).forEach(walk); }; walk(o); postMessage({ id, o }, tr);
  } catch (e) { postMessage({ id, img: q.img, err: String(e && e.stack || e) }); } }); };
