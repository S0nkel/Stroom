// Wegennet uit de kaarttegels: opzoeken, volgen, snelheidsadvies, verkeerslichten.
import { TILE, EXT, Q, toLL, wrap, hdg, gewest, clamp } from './geo.js';

const CELL = 64, B = 2 ** 26;
export const nodes = new Map(), tiles = new Map(), lights = new Map();
const near2 = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];

function node(gx, gy, border) {
  let k = gx * B + gy, n = nodes.get(k); if (n) return n;
  if (border) for (const [a, b] of near2) { n = nodes.get((gx + a) * B + gy + b); if (n) return n; }
  n = { k, x: gx * Q, z: gy * Q, e: [] }; nodes.set(k, n); return n;
}
export function limit(cls, rank, one, ramp, urban, reg) {
  if (cls === 'motorway') return ramp ? 70 : 120;
  if (cls === 'trunk') return ramp ? 70 : urban ? 70 : one ? 120 : 90;
  if (rank <= 2) return cls === 'track' ? 30 : 20;
  if (reg === 'brussel') return rank >= 7 ? 50 : 30;
  if (urban) return rank === 4 ? 30 : 50;
  return reg === 'vlaanderen' ? 70 : 90;
}
export function addTile(key, tx, ty, o, pts = []) {
  const t = { key, tx, ty, hash: new Map(), names: new Map(), rings: new Map(), places: o.places.map(p => ({ ...p, x: p.x + tx * TILE, z: p.z + ty * TILE })), edges: [], hgt: o.hgt, lights: [], speed: [] };
  const [lon, lat] = toLL((tx + .5) * TILE, (ty + .5) * TILE), reg = gewest(lon, lat);
  const put = (m, x0, z0, x1, z1, v) => { for (let a = Math.floor(Math.min(x0, x1) / CELL); a <= Math.floor(Math.max(x0, x1) / CELL); a++) for (let b = Math.floor(Math.min(z0, z1) / CELL); b <= Math.floor(Math.max(z0, z1) / CELL); b++) { const k = a * B + b; let l = m.get(k); if (!l) m.set(k, l = []); l.push(v); } };
  for (const l of o.lines) {
    let prev = null;
    for (let i = 0; i < l.p.length; i += 2) {
      const px = l.p[i], py = l.p[i + 1], n = node(tx * EXT + px, ty * EXT + py, px <= 0 || py <= 0 || px >= EXT || py >= EXT), k = i / 2;
      if (prev && prev !== n) {
        const e = { a: prev, b: n, len: Math.hypot(n.x - prev.x, n.z - prev.z), h: hdg(n.x - prev.x, n.z - prev.z), w: l.w, n: l.n, one: l.one, rank: l.rank, ramp: l.ramp, cls: l.cls, tun: l.tun, v: l.rd ? Math.min(30, limit(l.cls, l.rank, l.one, l.ramp, 1, reg)) : limit(l.cls, l.rank, l.one, l.ramp, l.ur[k], reg), l, br: l.br, rd: l.rd, u: l.ur[k], ya: l.y[k - 1], yb: l.y[k], ra: l.r[k - 1], rb: l.r[k], t };
        prev.e.push(e); n.e.push(e); t.edges.push(e); put(t.hash, prev.x, prev.z, n.x, n.z, e);
      }
      prev = n;
    }
  }
  for (const l of o.names) for (let i = 2; i < l.p.length; i += 2) {
    const s = { x0: tx * TILE + l.p[i - 2] * Q, z0: ty * TILE + l.p[i - 1] * Q, x1: tx * TILE + l.p[i] * Q, z1: ty * TILE + l.p[i + 1] * Q, name: l.name, ref: l.ref, cls: l.cls };
    s.h = hdg(s.x1 - s.x0, s.z1 - s.z0); put(t.names, s.x0, s.z0, s.x1, s.z1, s);
  }
  for (const r of o.rings) { const g = new Float64Array(r.length); let x0 = 1e18, x1 = -1e18, z0 = 1e18, z1 = -1e18; for (let i = 0; i < r.length; i += 2) { g[i] = r[i] + tx * TILE; g[i + 1] = r[i + 1] + ty * TILE; x0 = Math.min(x0, g[i]); x1 = Math.max(x1, g[i]); z0 = Math.min(z0, g[i + 1]); z1 = Math.max(z1, g[i + 1]); } put(t.rings, x0, z0, x1, z1, g); }
  tiles.set(key, t); verkeer(t, pts); lightsDirty = true; return t;
}
export function dropTile(key) {
  const t = tiles.get(key); if (!t) return; tiles.delete(key);
  for (const e of t.edges) { e.dead = true; for (const n of [e.a, e.b]) { n.e = n.e.filter(q => q !== e); if (!n.e.length) nodes.delete(n.k); } }
  lightsDirty = true;
}
const tk = (x, z) => Math.floor(x / TILE) + '/' + Math.floor(z / TILE);
function* around(field, x, z, r) {
  const seen = new Set();
  for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) {
    for (const k of new Set([tk(a * CELL, b * CELL), tk((a + 1) * CELL, (b + 1) * CELL), tk(a * CELL, (b + 1) * CELL), tk((a + 1) * CELL, b * CELL)])) {
      const l = tiles.get(k)?.[field].get(a * B + b); if (l) for (const v of l) if (!seen.has(v)) { seen.add(v); yield v; }
    }
  }
}
export function proj(x, z, x0, z0, x1, z1) { const dx = x1 - x0, dz = z1 - z0, l = dx * dx + dz * dz || 1; let t = ((x - x0) * dx + (z - z0) * dz) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = x0 + dx * t, pz = z0 + dz * t; return { t, x: px, z: pz, d: Math.hypot(x - px, z - pz) }; }

// ---- hoogte ----
const GN = 64, GS = TILE / GN;
export function ground(x, z) { // zelfde driehoeken als het getekende terrein
  const t = tiles.get(tk(x, z)); if (!t?.hgt) return ground.l || 0; let u = clamp(x / GS - t.tx * GN, 0, GN - .0001), v = clamp(z / GS - t.ty * GN, 0, GN - .0001); const i = u | 0, j = v | 0; u -= i; v -= j; const k = i + j * (GN + 1), h = t.hgt, a = h[k], b = h[k + 1], c = h[k + GN + 1], d = h[k + GN + 2]; return ground.l = u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export const edgeY = (e, t, x, z) => e.br ? e.ya + (e.yb - e.ya) * t : ground(x, z) + e.ra + (e.rb - e.ra) * t;
export function yOn(e, x, z) { if (!e) return ground(x, z); const p = proj(x, z, e.a.x, e.a.z, e.b.x, e.b.z); return edgeY(e, p.t, x, z); }
// hoogte waar een wiel op rust: rijbaan, stoep (hoger) of terrein; y = huidige hoogte om niveaus uit elkaar te houden
export function wielY(x, z, y) {
  let s = 1e9, best = null; for (const e of around('hash', x, z, 13)) { if (e.rank < 1) continue; const p = proj(x, z, e.a.x, e.a.z, e.b.x, e.b.z), q = p.d - e.w / 2; if (q > 2.6) continue; const h = edgeY(e, p.t, x, z); if (Math.abs(h - y) > 2.6) continue; if (e.rank > 2) s = s > 1e8 ? q : -Math.log(Math.exp(-s * 1.1) + Math.exp(-q * 1.1)) / 1.1; if (!best || q < best.q) best = { q, h, e }; }
  if (!best) return { y: ground(x, z), kerb: 0, los: 1 }; const k = best.e.rank > 2 && best.e.rank < 8 && best.e.u && !best.e.br && s > .02 && s < 2.2 ? .15 : 0; return { y: best.h + .05 + k, kerb: k, los: best.q > .3 && !k };
}
// Dichtstbijzijnde weg die past bij de rijrichting
export function match(x, z, h, o = {}) {
  let best = null; const r = o.r || 24;
  for (const e of around('hash', x, z, r)) {
    if (o.min && e.rank < o.min) continue; if (e.tun && !o.tun && o.min) continue;
    const p = proj(x, z, e.a.x, e.a.z, e.b.x, e.b.z); if (p.d > r) continue; const hy = o.y == null ? 0 : Math.abs(edgeY(e, p.t, p.x, p.z) - o.y); if (hy > 3.2) continue;
    let da = h == null ? 0 : wrap(h - e.h), fwd = Math.abs(da) <= Math.PI / 2; if (h == null) fwd = e.one >= 0;
    if (!fwd) da = wrap(da + Math.PI);
    let s = p.d + hy * 1.5 + (h == null ? 0 : Math.abs(da) * 9) + (e.rank < 3 ? 4 : e.rank < 4 ? 2 : 0);
    if ((e.one === 1 && !fwd) || (e.one === -1 && fwd)) s += 7;
    if (o.keep && o.keep.has(e)) s -= 5;
    if (!best || s < best.s) best = { s, e, fwd, t: p.t, x: p.x, z: p.z, d: p.d, da };
  }
  return best;
}
export function nameAt(x, z, h) {
  let best = null; for (const s of around('names', x, z, 26)) { const p = proj(x, z, s.x0, s.z0, s.x1, s.z1); let da = Math.abs(wrap(h - s.h)); if (da > Math.PI / 2) da = Math.PI - da; const c = p.d + da * 14; if (p.d < 24 && (!best || c < best.c)) best = { c, name: s.name, ref: s.ref, cls: s.cls }; } return best;
}
export function placeAt(x, z) { let b = null; const w = { city: .55, town: .8, village: 1, suburb: 1.1, quarter: 1.5 }; for (const t of tiles.values()) for (const p of t.places) { const d = Math.hypot(p.x - x, p.z - z) * (w[p.cls] || 1); if (!b || d < b.d) b = { d, name: p.name }; } return b?.name; }
export function inBuilding(x, z) { for (const g of around('rings', x, z, .5)) { let c = false; for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) if ((g[i + 1] > z) !== (g[j + 1] > z) && x < (g[j] - g[i]) * (z - g[i + 1]) / (g[j + 1] - g[i + 1]) + g[i]) c = !c; if (c) return true; } return false; }

export const canGo = (e, from) => { const fwd = e.a === from; return !(e.one === 1 && !fwd) && !(e.one === -1 && fwd); };
export const head = (e, fwd) => fwd ? e.h : wrap(e.h + Math.PI);
export function options(n, from, h, minRank = 2) {
  const out = []; for (const e of n.e) if (e !== from && canGo(e, n) && e.rank >= minRank) { const fwd = e.a === n; out.push({ e, fwd, da: wrap(head(e, fwd) - h) }); } return out;
}
// Overbrug kleine gaten in de kaart: een weg die net voor het kruispunt ophoudt
function bridge(n, e, h) {
  if (n.br || e.rank < 3) return []; n.br = true; let b = null;
  for (const q of around('hash', n.x + Math.sin(h) * 7, n.z - Math.cos(h) * 7, 16)) if (q !== e && q.rank > 2) for (const c of [q.a, q.b]) {
    if (Math.abs((q.a === c ? q.ya : q.yb) - (e.b === n ? e.yb : e.ya)) > 2.5) continue; if (c === n || c === e.a || c === e.b) continue; const d = Math.hypot(c.x - n.x, c.z - n.z), da = Math.abs(wrap(hdg(c.x - n.x, c.z - n.z) - h)); if (d > 18 || (da > 1.5 && d > 2)) continue;
    if (!c.e.some(o => canGo(o, c) && Math.abs(wrap(head(o, o.a === c) - h)) < 2.3)) continue; if (!b || d + da * 5 < b.s) b = { s: d + da * 5, d, c };
  }
  if (!b) return []; const v = { ...e, L: null, ya: e.b === n ? e.yb : e.ya, yb: (q => q ? (q.a === b.c ? q.ya : q.yb) : e.yb)(b.c.e[0]), ra: e.b === n ? e.rb : e.ra, rb: (q => q ? (q.a === b.c ? q.ra : q.rb) : 0)(b.c.e[0]), a: n, b: b.c, len: Math.max(.1, b.d), h: b.d > .3 ? hdg(b.c.x - n.x, b.c.z - n.z) : h, one: 1, dead: false }; n.e.push(v); b.c.e.push(v);
  tiles.get(tk(n.x, n.z))?.edges.push(v); return options(n, e, h, 1);
}
// Volg de weg vooruit; intent = 'L' | 'R' | null
export function walk(e, fwd, t, dist, intent, rnd) {
  const s = fwd ? t : 1 - t, A = fwd ? e.a : e.b, C = fwd ? e.b : e.a;
  const out = [{ x: A.x + (C.x - A.x) * s, z: A.z + (C.z - A.z) * s, e, fwd }]; let left = dist - e.len * (1 - s), n = C, h = head(e, fwd), used = false, gone = e.len * (1 - s), hin = h, rl = 0;
  for (let i = 0; i < 160; i++) {
    out.push({ x: n.x, z: n.z, e, fwd, n }); if (left <= 0) break;
    let op = options(n, e, h, Math.min(2, e.rank)); if (!op.length) { op = options(n, e, h, 1); if (!op.length) op = bridge(n, e, h); if (!op.length) { out.end = true; break; } }
    const want = intent && !used && gone > 5 ? op.filter(o => intent === 'L' ? o.da < -.35 && o.da > -2.5 : o.da > .35 && o.da < 2.5).concat(e.rank > 7 ? op.filter(o => o.e.ramp && !e.ramp && (intent === 'R') === (o.da > 0)) : []) : [];
    let best; const uit = e.rd ? op.filter(o => !o.e.rd && o.e.rank > 2) : []; if (!e.rd) { hin = h; rl = 0; } else rl += e.len; // op een rondpunt: kies je afslag
    if (e.rd && op.some(o => o.e.rd)) { const ring = op.find(o => o.e.rd), doel = intent === 'R' ? 1.57 : intent === 'L' ? -1.57 : 0, goed = uit.length && (rl > 170 || (rnd ? rnd() < .45 : Math.abs(wrap(uit[0].e.h + (uit[0].fwd ? 0 : Math.PI) - hin - doel)) < .75)); if (!rnd && intent) used = true; best = goed ? uit[0] : ring; }
    else if (want.length) { used = true; best = want.reduce((a, b) => Math.abs(Math.abs(a.da) - 1.4) < Math.abs(Math.abs(b.da) - 1.4) ? a : b); }
    else {
      const cost = o => Math.abs(o.da) + (o.e.rank < 3 && e.rank > 2 ? .9 : 0) + (o.e.ramp && !e.ramp ? .5 : 0) + (o.e.l === e.l ? -.12 : 0) + (rnd ? (rnd() - .5) * 1.7 * (op.length > 1 ? 1 : 0) + (Math.abs(o.da) > 2.4 ? 3 : 0) : 0) - (o.e.rank - e.rank) * .04;
      best = op.map(o => [cost(o), o]).reduce((a, b) => a[0] <= b[0] ? a : b)[1];
    }
    e = best.e; fwd = best.fwd; h = head(e, fwd); n = fwd ? e.b : e.a; left -= e.len; gone += e.len;
  }
  return out;
}
export const stroken = e => !e ? 1 : e.one ? Math.max(1, e.n) : e.n > 3 ? e.n >> 1 : 1; // rijstroken in één richting
export const laneOff = (e, lane = 0) => e.one ? (e.n > 1 ? (e.n - 1) / 2 * (e.w / e.n) - Math.min(lane, e.n - 1) * (e.w / e.n) : 0) : e.n > 2 ? e.w / 2 - e.w / e.n * (.5 + (e.n > 3 ? Math.min(lane, (e.n >> 1) - 1) : 0)) : e.w >= 5 ? e.w / 4 : e.w > 3.5 ? 1.3 : .9;
export function shift(pts, off) { // verschuif een pad naar rechts
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], p = pts[i]; let d1 = [p.x - a.x, p.z - a.z], d2 = [b.x - p.x, b.z - p.z]; const n = v => { const l = Math.hypot(...v); return l > 1e-6 ? [v[0] / l, v[1] / l] : null; };
    d1 = n(d1); d2 = n(d2); d1 ||= d2; d2 ||= d1; if (!d1) { out.push({ ...p }); continue; }
    let tx = d1[0] + d2[0], tz = d1[1] + d2[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const o = off(p, i) / Math.max(.5, tx * d1[0] + tz * d1[1]);
    out.push({ ...p, x: p.x - tz * o, z: p.z + tx * o });
  }
  return out;
}

// ---- Verkeerslichten en limieten: echte plaatsen uit OpenStreetMap ----
let lightsDirty = false, LID = 1;
function verkeer(t, pts) {
  const X = t.tx * TILE, Z = t.ty * TILE;
  for (const [k, x, z, v] of pts) {
    if (k === 1) { let b = null; for (const e of around('hash', x + X, z + Z, 5)) { if (e.rank < 3 || e.tun) continue; const p = proj(x + X, z + Z, e.a.x, e.a.z, e.b.x, e.b.z); if (p.d < 4.5 && (!b || p.d < b.p.d)) b = { p, e }; } if (b) t.lights.push({ id: LID++, e: b.e, t: b.p.t, x: b.p.x, z: b.p.z, h: b.e.h, tag: v }); }
    if (k === 9) { let b = null; for (const e of t.edges) { if (e.rank < 5 || e.rd || Math.abs(e.a.x - x - X) > 700) continue; const p = proj(x + X, z + Z, e.a.x, e.a.z, e.b.x, e.b.z); if (p.d < 7 && (!b || p.d < b.d)) b = { d: p.d, e }; } if (b) t.speed.push([b.e, (v & 31) * 5, v >> 5]); }
  }
  // limiet uitsmeren over het wegvak: tot het volgende meetpunt of een ander wegtype
  const v0 = new Map(), q = []; for (const [e, v] of t.speed) { if (!v) continue; e.v = v; e.vz = 1; v0.set(e, 0); q.push(e); } while (q.length) { const e = q.shift(), d = v0.get(e); if (d > 420) continue; for (const n of [e.a, e.b]) for (const o of n.e) if (!v0.has(o) && !o.vz && o.t === t && o.rank === e.rank && o.ramp === e.ramp && !o.rd && Math.abs(Math.sin(o.h - e.h)) < .6) { o.v = e.v; v0.set(o, d + o.len); q.push(o); } }
}
export const wantLights = () => { };
export function placeLights() {
  if (!lightsDirty) return false; lightsDirty = false; lights.clear(); for (const t of tiles.values()) for (const e of t.edges) e.L = null;
  const ruw = []; for (const t of tiles.values()) for (const l of t.lights) { if (l.e.dead) continue; const e = l.e, n = e.len * l.t < 5 ? e.a : e.len * (1 - l.t) < 5 ? e.b : null, K = n?.e.filter(q => q.rank > 2);
    if (K?.length > 2) for (const q of K) { const naar = q.b === n; if ((q.one > 0 && !naar) || (q.one < 0 && naar) || q.v0) continue; const b = Math.min(6.5, q.len * .7) / q.len, tt = naar ? 1 - b : b; ruw.push({ id: l.id + '/' + q.h.toFixed(3), e: q, t: tt, x: q.a.x + (q.b.x - q.a.x) * tt, z: q.a.z + (q.b.z - q.a.z) * tt, h: q.h, vast: naar ? 1 : -1 }); } else ruw.push(l); }
  const L = []; for (const l of ruw) { L.push(l); l.g = null; (l.e.L ||= []).push(l); lights.set(l.id, l); l.y = edgeY(l.e, l.t, l.x, l.z); }
  for (const l of L) { // rijrichting waarvoor het licht geldt: naar het dichtste kruispunt toe
    l.sg = 0; let b = 34; for (const f of [1, -1]) { let e = l.e, d = f > 0 ? e.len * (1 - l.t) : e.len * l.t, n = f > 0 ? e.b : e.a; for (let i = 0; i < 8 && d < b; i++) { if (n.e.filter(q => q.rank > 2).length > 2) { if (d < b) { b = d; l.sg = d < 4 ? 0 : f; } break; } const o = n.e.find(q => q !== e && q.rank > 2); if (!o) break; n = o.a === n ? o.b : o.a; d += o.len; e = o; } } if (l.vast) { l.sg = l.vast; l.kr = true; continue; } if (l.tag && b > 33) l.sg = l.tag === 1 ? 1 : -1; l.kr = b < 34; if (l.e.one) l.sg = l.e.one > 0 ? 1 : -1;
  }
  for (const l of L) if (!l.g) { const g = { l: [] }, st = [l]; l.g = g; while (st.length) { const a = st.pop(); g.l.push(a); for (const b of L) if (!b.g && Math.hypot(a.x - b.x, a.z - b.z) < 38 && Math.abs(a.y - b.y) < 4) { b.g = g; st.push(b); } }
    const m = g.l.reduce((a, b) => a.e.rank >= b.e.rank ? a : b); g.h = m.h; g.x = g.l.reduce((s, q) => s + q.x, 0) / g.l.length; g.z = g.l.reduce((s, q) => s + q.z, 0) / g.l.length; g.o = (Math.round(g.x / 8) * 7 + Math.round(g.z / 8) * 13) % 40; g.ped = !g.l.some(q => q.kr); }
  return true;
}
// lichten op een pad (punten met e en fwd): afstand tot de stopstreep vanaf punt 0
export function lichtOpPad(path, s, range, voorbij) {
  let d = -s, a = path[0]; for (let i = 1; i < path.length; i++) { const b = path[i], l = Math.hypot(b.x - a.x, b.z - a.z); if (b.e?.L) for (const q of b.e.L) { const D = q.e.b.x - q.e.a.x, E = q.e.b.z - q.e.a.z, f = D * (b.x - a.x) + E * (b.z - a.z) >= 0; if (q.sg && (q.sg > 0) !== f) continue; if (q.g === voorbij) continue; const t = l ? ((q.x - a.x) * (b.x - a.x) + (q.z - a.z) * (b.z - a.z)) / l : 0; if (t < -.01 || t > l) continue; if (d + t > -4 && d + t < range) return { d: d + t, l: q, h: hdg(b.x - a.x, b.z - a.z) }; } d += l; if (d > range) break; a = b; } return null;
}
// 0 groen, 1 oranje, 2 rood; twee fasen haaks op elkaar
export function signal(l, h, time) { if (l.g.ped) { const t = (time + l.g.o) % 46; return t < 34 ? 0 : t < 36.5 ? 1 : 2; } const a = Math.abs(Math.sin(wrap(h - l.g.h))) > .71 ? 1 : 0, T = 40, t = (time + l.g.o + a * T / 2) % T; return t < 15.5 ? 0 : t < 18 ? 1 : 2; }

// ---- Vloeiend rijstrookpad: afgeronde bochten, punten om de 2 m, met snelheid die op tijd zakt ----
export const STAP = 2;
export function baan(raw, off, o = {}) {
  const O = raw.map(off); for (let i = 0; i < raw.length - 1; i++) { const a = raw[i].e, b = raw[i + 1].e; if (!a || !b || a === b || a.rd || b.rd) continue; const ea = a.one && a.n < 2 && !b.one, eb = b.one && b.n < 2 && !a.one; if (!(ea || eb) || Math.abs(wrap(head(a, raw[i].fwd) - head(b, raw[i + 1].fwd))) > .9) continue; O[i] = ea ? off(raw[i + 1]) : off(raw[i]); }
  const p = []; for (const q of shift(raw, (q, i) => O[i])) { const l = p.at(-1); if (!l || Math.hypot(q.x - l.x, q.z - l.z) > .3) p.push(q); else if (q.n) l.n ||= q.n; } if (p.length < 2) return [];
  const g = [p[0]]; for (let i = 1; i < p.length - 1; i++) { const a = p[i - 1], b = p[i], c = p[i + 1], l1 = Math.hypot(b.x - a.x, b.z - a.z), l2 = Math.hypot(c.x - b.x, c.z - b.z), th = Math.abs(wrap(hdg(c.x - b.x, c.z - b.z) - hdg(b.x - a.x, b.z - a.z))); if (th < .1) { g.push(b); continue; }
    const t = Math.min(l1 * .5, l2 * .5, 12, (o.r || 9) * Math.tan(Math.min(th, 2.5) / 2)), ax = b.x + (a.x - b.x) / l1 * t, az = b.z + (a.z - b.z) / l1 * t, cx = b.x + (c.x - b.x) / l2 * t, cz = b.z + (c.z - b.z) / l2 * t, n = Math.max(2, Math.ceil(th / .22)); for (let k = 0; k <= n; k++) { const u = k / n, v = 1 - u; g.push({ e: u < .5 ? b.e : c.e, fwd: u < .5 ? b.fwd : c.fwd, x: v * v * ax + 2 * u * v * b.x + u * u * cx, z: v * v * az + 2 * u * v * b.z + u * u * cz }); } } g.push(p.at(-1));
  const r = [{ x: g[0].x, z: g[0].z, e: g[1].e, fwd: g[1].fwd }]; let left = STAP; for (let i = 1; i < g.length && r.length < 420; i++) { const a = g[i - 1], b = g[i], l = Math.hypot(b.x - a.x, b.z - a.z); let d = left; while (d <= l) { r.push({ x: a.x + (b.x - a.x) * d / l, z: a.z + (b.z - a.z) * d / l, e: b.e, fwd: b.fwd }); d += STAP; } left = d - l; }
  if (r.length < 2) { const b = g.at(-1); r.push({ x: b.x, z: b.z, e: b.e, fwd: b.fwd }); }
  for (let k = 0; k < 2; k++) { let x = r[0].x, z = r[0].z; for (let i = 1; i < r.length - 1; i++) { const X = r[i].x, Z = r[i].z; r[i].x = X * .5 + (x + r[i + 1].x) * .25; r[i].z = Z * .5 + (z + r[i + 1].z) * .25; x = X; z = Z; } }
  return meet(r, o, raw.end);
}
export function meet(r, o = {}, end) { // afstand, richting, bochtsnelheid
  let d = 0; r.forEach((q, i) => { if (i) d += Math.hypot(q.x - r[i - 1].x, q.z - r[i - 1].z); q.d = d; const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)]; q.h = hdg(b.x - a.x, b.z - a.z); });
  const A = o.a || 2, B = o.dec || 1.5; r.forEach((q, i) => { const a = r[Math.max(0, i - 2)], b = r[Math.min(r.length - 1, i + 2)], k = Math.abs(wrap(b.h - a.h)) / Math.max(2, b.d - a.d); q.k = k; q.v = Math.min(o.lim ? o.lim(q) : 14, Math.max(1.6, Math.sqrt(A / Math.max(k, 1e-4)))); });
  if (end) r.at(-1).v = 0; for (let i = r.length - 2; i >= 0; i--) r[i].v = Math.min(r[i].v, Math.sqrt(r[i + 1].v ** 2 + 2 * B * (r[i + 1].d - r[i].d))); return r;
}
export function op(pts, s) { if (s <= 0) return pts[0]; let i = Math.min(pts.length - 1, Math.max(1, Math.round(s / STAP))); while (i < pts.length - 1 && pts[i].d < s) i++; while (i > 1 && pts[i - 1].d > s) i--; const a = pts[i - 1], b = pts[i], t = clamp((s - a.d) / (b.d - a.d || 1), 0, 1); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: wrap(a.h + wrap(b.h - a.h) * t), v: a.v + (b.v - a.v) * t, k: b.k, e: b.e, fwd: b.fwd, i }; }
export function plek(pts, x, z, max = 1e9, van = 0) { van = Math.min(van, pts.length - 1); let b = 1e9, j = van; for (let i = van; i < pts.length && pts[i].d < max; i++) { const q = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2; if (q < b) { b = q; j = i; } } const p = pts[j], s = Math.sin(p.h), c = -Math.cos(p.h), dx = x - p.x, dz = z - p.z; return { i: j, d: p.d + dx * s + dz * c, lat: -dx * c + dz * s, off: Math.sqrt(b) }; }
// kruispunten op het pad: knoop, afstand, weg in en uit
export function kruisen(pts) {
  const uit = [], seen = new Map(); let vorig = null; for (let i = 0; i < pts.length; i++) { const e = pts[i].e; if (!e || e === vorig) continue; const V = vorig || e; vorig = e; // enkel dicht bij de overgang zoeken: een pad kan twee keer over hetzelfde kruispunt gaan
    for (const n of new Set([V.a, V.b, e.a, e.b])) { if (n.e.length < 3 || i - (seen.get(n) ?? -99) < 14) continue; const W = n.e.filter(q => q.rank > 1 && !q.dead); if (W.length < 3) continue; const i0 = Math.max(0, i - 7), i1 = Math.min(pts.length, i + 8), q = plek(pts.slice(0, i1), n.x, n.z, 1e9, i0); if (q.off > 5 + e.w / 2 || (q.i === i0 && i0 > 0) || (q.i === i1 - 1 && q.off > 2.5) || (q.i === 0 && q.d < -3) || q.i === pts.length - 1) continue; seen.set(n, i);
      const a = pts[Math.max(0, q.i - 4)], b = pts[Math.min(pts.length - 1, q.i + 5)]; const kies = (h, inw) => { let r = null; for (const w of W) { const uitw = w.a === n ? w.h : wrap(w.h + Math.PI), dh = Math.abs(wrap(uitw - (inw ? h + Math.PI : h))) + (w === (inw ? a.e : b.e) ? -.35 : 0); if (!r || dh < r.dh) r = { dh, w, uitw }; } return r; }; const I = kies(a.h, 1), O = kies(b.h, 0);
      uit.push({ n, d: pts[q.i].d, in: I.w, out: O.w, hi: I.uitw, ho: O.uitw, h: a.h, da: wrap(b.h - a.h), r: Math.max(...W.map(w => w.w)) / 2 + 1.2, rd: O.w.rd || I.w.rd }); } }
  return uit.sort((a, b) => a.d - b.d);
}
export function lichtenOp(pts) { // alle lichten die voor dit pad gelden
  const E = new Set(pts.map(p => p.e?.l)), uit = []; if (!lights.size) return uit; const a = pts[0], z = pts[pts.length >> 1], R0 = pts.at(-1).d; for (const l of lights.values()) { if (Math.hypot(l.x - z.x, l.z - z.z) > R0 * .62 + 30 || !E.has(l.e.l)) continue; const q = plek(pts, l.x, l.z); if (q.off > l.e.w / 2 + 2.2 || (q.i === 0 && q.d < -1)) continue; const p = pts[q.i]; const h = l.e.h + (l.sg < 0 ? Math.PI : 0), dh = Math.abs(wrap(p.h - h)); if (l.sg ? dh > .8 : Math.min(dh, Math.PI - dh) > .8) continue; if (Math.abs(edgeY(l.e, l.t, l.x, l.z) - (p.e ? yOn(p.e, p.x, p.z) : l.y)) > 3) continue; uit.push({ l, d: q.d, h: p.h }); } return uit.sort((a, b) => a.d - b.d);
}
// kortste weg over het net (voor parkeren en korte ritjes)
export function vind(van, doel, max = 900, min = 2) { // van: {e,fwd,t}, doel: knoop of kant e → lijst knopen
  const D = new Map(), Q = [], doelN = doel.a ? [doel.a, doel.b] : [doel]; const zet = (n, d, p, e) => { const o = D.get(n); if (o && o.d <= d) return; D.set(n, { d, p, e }); Q.push([d, n]); };
  const l = van.e.len; if (van.e.one >= 0 || !van.fwd) { } if (van.fwd) zet(van.e.b, l * (1 - van.t), null, van.e); else zet(van.e.a, l * van.t, null, van.e); let uit = null;
  while (Q.length) { Q.sort((a, b) => a[0] - b[0]); const [d, n] = Q.shift(); if (D.get(n).d < d) continue; if (doelN.includes(n)) { uit = n; break; } if (d > max) break; for (const e of n.e) { if (e.rank < min || e === D.get(n).e || !canGo(e, n)) continue; const m = e.a === n ? e.b : e.a; zet(m, d + e.len * (e.rank < 3 ? 1.05 : 1), n, e); } }
  if (!uit) return null; const r = []; for (let n = uit; n; n = D.get(n).p) r.push({ n, e: D.get(n).e }); return r.reverse();
}
