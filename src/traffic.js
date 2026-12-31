// Ander verkeer: vloeiende bochten, voorrang van rechts, rondpunten, ritsen, inhalen en stoppen voor rood.
import * as R from './roads.js';
import { wrap, hdg, clamp } from './geo.js';
export const cars = [], G = Object.assign([], { ver: 0 }); // G = obstakels op de weg
let id = 1; const TYPES = ['sedan', 'hatch', 'suv', 'hatch', 'suv', 'van', 'sedan', 'truck'], LEN = { truck: 10.5, van: 5.6 };
export const X = { druk: 18, agr: 1 };
// ---------- rijmodel (IDM): versnelling uit snelheid, wens en hindernissen ----------
export function idm(v, v0, st, a = 1.6, b = 2.2, T = 1.3) {
  let f = v < v0 ? a * (1 - (v / Math.max(.1, v0)) ** 4) : Math.max(-3.4, (v0 - v) * 1.7), r = f;
  for (const s of st) { const g = s.gap; if (g < .15) { r = Math.min(r, v > .3 ? -8 : -1); continue; } const ss = (s.s0 ?? 1.8) + Math.max(0, v * (s.T ?? T) + v * (v - s.v) / (2 * Math.sqrt(a * b))); r = Math.min(r, Math.min(f, a) - a * (ss / g) ** 2); } return clamp(r, -8.5, a);
}
// eerste hindernis op een pad; me.s = eigen plaats op het pad
export function gapPath(me, pts, list, ver = 80, lat = 0) {
  let gap = 1e9, w = null; const L = (me.len || 4.2) / 2, i0 = Math.max(0, Math.floor((me.s + L * .4) / R.STAP)), i1 = Math.min(pts.length - 1, Math.ceil((me.s + ver) / R.STAP));
  for (const o of list) { if (o === me || o.weg || (me.langs && o === me.langs)) continue; const dx = o.x - me.x, dz = o.z - me.z; if (o.zone && dx * dx + dz * dz < 81) continue; if (dx * dx + dz * dz > (ver + 12) ** 2) continue; if (o.y != null && me.y != null && Math.abs(o.y - me.y) > 4.2) continue; const hl = Math.max(0, (o.len || 4.6) / 2 - .8), s = Math.sin(o.h || 0) * hl, k = -Math.cos(o.h || 0) * hl, th = o.mens ? 1.45 : me.smal ? 1.5 : 1.78;
    for (let i = i0; i <= i1; i++) { const p = pts[i], D = p.d - me.s; if (D > gap + L + 2) break; const q = lat * Math.max(0, 1 - D / 22), px = p.x + Math.cos(p.h) * q, pz = p.z + Math.sin(p.h) * q; let hit = 0; for (const e of [-1, 0, 1]) if ((o.x + s * e - px) ** 2 + (o.z + k * e - pz) ** 2 < th * th) { hit = 1; break; } if (hit) { const g = D - L - 1.5; if (g < gap) { gap = g; w = o; } break; } } }
  return { gap, w, v: w ? Math.max(0, (w.v || 0) * Math.cos(wrap((w.h || 0) - me.h))) : 0 };
}
// ---------- voorrang ----------
const kruis = (j, q) => { // snijden twee bewegingen op hetzelfde kruispunt?
  if (j.in === q.in) return false; if (j.out === q.out) return true; const n = a => (a % 6.2832 + 6.2832) % 6.2832, E = .12, a = n(j.hi - E), b = n(j.ho + E - a), c = n(q.hi - E - a), d = n(q.ho + E - a); return (c < b) !== (d < b); };
const rang = e => e.rank < 3 ? 2 : e.rank === 3 ? 4 : e.rank;
function eerst(j, q, lit) { // moet de ander eerst?
  if (j.in.rd) return false; if (q.in.rd) return true; const ang = wrap(q.h - j.h);
  if (lit) return Math.abs(ang) > 2.3 && j.da < -.5 && q.da > -.5; if (j.in.ramp && !q.in.ramp) return true; if (q.in.ramp && !j.in.ramp) return false;
  const a = rang(j.in), b = rang(q.in); if (a !== b) return a < b; if (Math.abs(ang) > 2.35) return j.da < -.5 && q.da > -.5; return ang < -.45;
}
let NM = new Map(); // knoop → naderende auto's
export function voorrang(me, tijd) { // afstand tot waar je moet wachten, of null
  for (const j of me.J || []) { const D = j.d - me.s, r = j.r + (j.in.ramp ? 5 : 0), L = (me.len || 4.2) / 2, stop = D - r - L - (j.in.rd ? 0 : .6); if (D < -1) continue; if (D > 14 + me.v * 4) break; if (stop < -1.4) continue;
    const lit = me.Lq?.some(q => q.l.g && !q.l.g.ped && q.d > j.d - 26 && q.d < j.d + 6), tA = Math.max(0, D - r - L) / Math.max(me.v, 2.5), tC = (D + r + L) / Math.max(me.v * .6 + 2, 3.2); let wie = null;
    for (const [o, q] of NM.get(j.n) || []) { if (o === me) continue; const d = q.d - o.s, ro = r + (o.len || 4.5) / 2; if (d < -ro || d > 95) continue; if (!kruis(j, q)) continue; const erin = d < ro - .5; if (!erin) { if (!eerst(j, q, lit)) continue; if (o.rood && d > ro + 1) continue; if (!q.in.rd && o.v < .7 && d > ro && (me.wt || 0) > 1 + (me.id || 0) % 5 * .5) continue; } else if (o.v < .3 && (me.wt || 0) > (q.in.rd ? 14 : 6)) continue;
      const to = Math.max(0, d - ro) / Math.max(o.v, erin ? 2.5 : 3); if (erin ? D - r > 3 || d > -2 : to < tC + 1.1 && to + 9 > tA) { wie = o; break; } }
    if (wie) return { gap: Math.max(.05, stop), v: 0, s0: .6, T: .5, wie, j }; }
  return null;
}
export function kaartKnopen(ego) { NM = new Map(); for (const c of ego ? [...cars, ego] : cars) for (const j of c.J || []) { const d = j.d - c.s; if (d < -18 || d > 100) continue; let l = NM.get(j.n); if (!l) NM.set(j.n, l = []); l.push([c, j]); } }
// ---------- om een obstakel heen ----------
export function omzeil(pts, zones = []) {
  for (const g of G) { if (g.weg || !g.breed) continue; const q = R.plek(pts, g.x, g.z); if (Math.abs(q.lat) > 5.5 || q.d < -24 || (q.i && q.off > 6) || (q.i > pts.length - 3 && q.off > 6) || Math.abs(wrap(pts[q.i].h - g.h)) > 1.2) continue; const n = g.breed + 1.25, hx = Math.sin(g.h), hz = -Math.cos(g.h), HL = Math.max(0, (g.len || 4) / 2 - 1), lat = p => { const t = clamp((p.x - g.x) * hx + (p.z - g.z) * hz, -HL, HL); return (g.x + hx * t - p.x) * Math.cos(p.h) + (g.z + hz * t - p.z) * Math.sin(p.h); }, re = q.lat > -.3, hl = (g.len || 4) / 2 + 3.5, rmp = 22; if (Math.abs(q.lat) >= n && !(HL > 4 && pts.some(p => Math.abs(p.d - q.d) < hl - 2 && Math.abs(lat(p)) < n))) continue; const vast = re ? q.lat - n : q.lat + n; let i0 = 1e9, i1 = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], d = Math.abs(p.d - q.d), u = d < hl ? 1 : d < hl + rmp ? .5 + .5 * Math.cos((d - hl) / rmp * Math.PI) : 0; if (!u) continue; const la = HL > 4 && lat(p), sh = HL > 4 ? (re ? Math.min(0, la - n) : Math.max(0, la + n)) : vast; p.x += Math.cos(p.h) * sh * u; p.z += Math.sin(p.h) * sh * u; p.v = Math.min(p.v, 5.5 + 9 * (1 - u)); i0 = Math.min(i0, i); i1 = i; } if (i1) { const e = pts[q.i].e; zones.push({ d0: q.d - hl - rmp * .75, d1: q.d + hl, vol: q.d - hl, g, over: !(e?.one) }); } }
  if (zones.length) { let d = 0; pts.forEach((p, i) => { if (i) d += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); p.d = d; }); for (let i = pts.length - 2; i >= 0; i--) pts[i].v = Math.min(pts[i].v, Math.sqrt(pts[i + 1].v ** 2 + 3.2 * (pts[i + 1].d - pts[i].d))); } return zones;
}
export function tegenligger(me, list) { for (const z of me.Z || []) { if (!z.over || me.s > z.d0 + 1 || me.s < z.d0 - 45) continue; for (const o of list) { if (o === me || o.mens || o.vast) continue; const dx = z.g.x - o.x, dz = z.g.z - o.z, D = Math.hypot(dx, dz), al = dx * Math.sin(o.h) - dz * Math.cos(o.h); if (Math.cos(wrap(o.h - me.h)) < -.4 && D < 26 + o.v * 3.5 && al > -9 && (o.v > .8 || D < 14)) return { gap: Math.max(.05, z.d0 - me.s - 2), v: 0, s0: .5, T: .5 }; } } return null; }
// ---------- auto's ----------
const bouw = c => { c.pts = R.baan(c.raw, p => p.e ? R.laneOff(p.e, c.lane) : 1.5, { lim: q => Math.min(q.e ? q.e.v / 3.6 * c.k : 8, c.type === 'truck' ? 24.5 : 99, q.e?.rank < 3 ? 5 : 99), a: c.type === 'truck' ? 1.3 : 1.9, r: c.type === 'truck' ? 12 : 9 }); if (c.pts.length < 3) return false; c.Z = omzeil(c.pts); c.J = R.kruisen(c.pts); c.Lq = R.lichtenOp(c.pts); c.gv = G.ver; c.lv = R.lights.size; return true; };
function herplan(c, more) {
  const p = R.op(c.pts, c.s), j = c.raw.findIndex((q, i) => i && q.e === p.e && q.fwd === p.fwd), k = Math.max(0, (j < 0 ? 1 : j) - 2); if (more) c.raw = Object.assign(c.raw.slice(k).concat(more), { end: more.end }); else { const e = c.raw.end; c.raw = Object.assign(c.raw.slice(k), { end: e }); } const x = p.x + Math.cos(p.h) * c.lat, z = p.z + Math.sin(p.h) * c.lat; if (!bouw(c)) { c.weg = true; return; } const q = R.plek(c.pts, x, z, 140); c.s = clamp(q.d, 0, c.pts.at(-1).d); c.lat = clamp(q.lat, -5, 5);
}
export function nieuw(m, o = {}) { const type = o.type || 'hatch', c = { id: id++, type, col: Math.random(), lane: o.lane || 0, k: .86 + Math.random() * .18, v: o.v ?? 0, s: 0, lat: 0, wt: 0, blink: 0, len: LEN[type] || 4.5, ...o }; c.raw = R.walk(m.e, m.fwd, m.t, 110, null, Math.random); if (c.raw.length < 2 || !bouw(c)) return null; pose(c, 0); cars.push(c); return c; }
function spawn(ego, first) {
  for (let k = 0; k < 14; k++) {
    const a = Math.random() * 6.283, d = first ? 30 + Math.random() * 200 : 130 + Math.random() * 140, x = ego.x + Math.cos(a) * d, z = ego.z + Math.sin(a) * d, m = R.match(x, z, Math.random() * 6.283, { r: 40, min: 4 });
    if (!m || m.e.tun || m.e.rd || (m.e.one > 0 && !m.fwd) || (m.e.one < 0 && m.fwd) || cars.some(c => Math.hypot(c.x - m.x, c.z - m.z) < 18) || Math.hypot(ego.x - m.x, ego.z - m.z) < 28 || G.some(g => Math.hypot(g.x - m.x, g.z - m.z) < 40)) continue;
    if (m.e.rank === 4 && Math.random() < .5) continue; const big = m.e.rank > 7, type = big && Math.random() < .3 ? 'truck' : TYPES[Math.random() * (m.e.rank > 5 ? 8 : 7) | 0];
    nieuw(m, { type, lane: type === 'truck' ? 0 : Math.random() * Math.min(R.stroken(m.e), 3) | 0, v: m.e.v / 3.6 * .7 }); return;
  }
}
function pose(c, dt) {
  const L = c.len * .29, a = R.op(c.pts, c.s - L), b = R.op(c.pts, c.s + L), m = R.op(c.pts, c.s), q = p => [p.x + Math.cos(p.h) * c.lat, p.z + Math.sin(p.h) * c.lat], A = q(a), B = q(b); const h = c.s < L ? m.h : hdg(B[0] - A[0], B[1] - A[1]); c.x = (A[0] + B[0]) / 2; c.z = (A[1] + B[1]) / 2; if (c.s < L) [c.x, c.z] = q(m); c.h = c.h == null || !dt ? h : wrap(c.h + clamp(wrap(h - c.h), -dt * 1.6, dt * 1.6)); c.e = m.e; c.fwd = m.fwd;
  const y = R.yOn(m.e, c.x, c.z), yb = R.yOn(b.e, B[0], B[1]), ya = R.yOn(a.e, A[0], A[1]); c.y = c.y == null || Math.abs(c.y - y) > 3 ? y : c.y + ((ya + yb) / 2 - c.y) * Math.min(1, (dt || 1) * 14); c.pitch = Math.atan2(yb - ya, 2 * L); c.stuur = clamp(wrap(R.op(c.pts, c.s + 3).h - m.h) * .9, -.55, .55); return m;
}
export const vrijeStrook = (me, dLat, list) => { const s = Math.sin(me.h), k = -Math.cos(me.h); for (const o of list) { if (o === me || o.mens) continue; const dx = o.x - me.x, dz = o.z - me.z, al = dx * s + dz * k, la = -dx * k + dz * s; if (Math.abs(la - dLat) > 2.1) continue; const dv = (o.v || 0) * Math.cos(wrap((o.h || 0) - me.h)) - me.v; if (al > -(8 + (o.len || 4.5) / 2 + Math.max(0, dv) * 3.2) && al < 9 + (o.len || 4.5) / 2 + Math.max(0, -dv) * 3.2) return false; } return true; };
const strook = (c, n, all) => { const e = c.e; if (!e || n < 0 || n >= R.stroken(e) || (c.wissel || 0) > 0) return false; const d = R.laneOff(e, n) - R.laneOff(e, c.lane); if (!vrijeStrook(c, d, all)) return false; c.lane = n; c.wissel = 5; c.bl = Math.sign(d); herplan(c); return true; };
export function update(dt, ego, want, time, extra = []) {
  for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (Math.hypot(c.x - ego.x, c.z - ego.z) > 340 || c.weg || c.e?.dead) cars.splice(i, 1); }
  const n = cars.filter(c => !c.lokaal).length; if (n > want) { let w = null; for (const c of cars) if (!c.lokaal && (!w || Math.hypot(c.x - ego.x, c.z - ego.z) > Math.hypot(w.x - ego.x, w.z - ego.z))) w = c; if (Math.hypot(w.x - ego.x, w.z - ego.z) > 110) w.weg = true; } else if (n < want && R.tiles.size) spawn(ego, time < 6);
  const all = [...cars, ego, ...extra, ...G.filter(g => g.breed && !g.weg)]; kaartKnopen(ego); const P = ego.pk, zicht = P?.zone && (P.fase || P.pts.at(-1).d - P.s < 40) ? [...all, P.zone] : all; // hou afstand van wie inparkeert
  for (const c of cars) {
    if (c.script) { c.script(dt, c, zicht); continue; }
    let left = c.pts.at(-1).d - c.s; if (left < 75 + c.v && !c.raw.end) { const l = c.raw.at(-1), more = R.walk(l.e, l.fwd, l.fwd ? 1 : 0, 100, null, Math.random); if (more.length < 3) c.raw.end = true; else { const m = more.slice(2); m.end = more.end; herplan(c, m); if (c.weg) continue; } left = c.pts.at(-1).d - c.s; } if (c.gv !== G.ver || c.lv !== R.lights.size) { herplan(c); if (c.weg) continue; }
    if (left < 6 && c.raw.end) { if (c.einde) c.einde(c); else c.weg = true; continue; }
    const p = R.op(c.pts, c.s), st = []; let v0 = p.v; c.smal = p.e?.rank < 3; const g = gapPath(c, c.pts, zicht, 18 + c.v * 3.6, c.lat); if (g.w) st.push({ gap: g.gap, v: g.v, s0: g.w.mens ? 2.4 : 1.8 });
    c.rood = false; for (const q of c.Lq) { const d = q.d - c.s - c.len / 2 - .8; if (d < -1 || d > 90) continue; const s = R.signal(q.l, q.h, time); if (s === 2 || (s === 1 && c.v * c.v / 5.6 < d)) { st.push({ gap: Math.max(.1, d), v: 0, s0: .6, T: .4 }); c.rood = true; break; } }
    const vr = voorrang(c, time); if (vr) st.push(vr); c.wacht = !!vr; c.gw = g.w && g.gap < 8 ? g.w : null; c.vw = vr?.wie; c.vj = vr?.j; const tg = tegenligger(c, all); if (tg) st.push(tg); c.wt = c.v < .6 && (vr || tg) ? c.wt + dt : c.v > 2 ? 0 : c.wt;
    c.a = idm(c.v, v0, st, c.type === 'truck' ? .9 : 1.55 * c.k, 2, 1.25); c.v = Math.max(0, c.v + c.a * dt); if (c.v < .04 && c.a <= 0) c.v = 0; c.brake = c.a < -.6 || c.v < .2;
    // inhalen en terug naar rechts
    c.wissel = Math.max(0, (c.wissel || 0) - dt); if (!c.wissel) c.bl = 0; if (R.stroken(c.e) > 1 && c.v > 9 && (c.tw = (c.tw || Math.random() * 3) - dt) < 0) { c.tw = 1.5 + Math.random() * 2; if (g.w && g.gap < 45 && g.v < v0 - 2.5 && c.type !== 'truck') strook(c, c.lane + 1, all); else if (c.lane > 0 && (!g.w || g.gap > 70) && Math.random() < .4) strook(c, c.lane - 1, all); else if (c.lane === 0 && c.J.some(j => j.d > c.s && j.d < c.s + 140 && j.rampen !== 0 && j.n.e.some(e => e.ramp && e.b === j.n))) strook(c, 1, all); if (c.weg) continue; }
    c.lat -= clamp(c.lat, -dt * Math.min(1.15, .2 + c.v * .12), dt * Math.min(1.15, .2 + c.v * .12)); const s0 = c.s, ox = c.x, oz = c.z; c.s += c.v * dt; pose(c, dt);
    // nooit door iemand heen
    { const fx = Math.sin(c.h), fz = -Math.cos(c.h); for (const o of all) { if (o === c || o.weg || o === c.langs) continue; const dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 150) continue; const al = dx * fx + dz * fz; if (al < .5) continue; const hl = Math.max(0, (o.len || 4.5) / 2 - .9), X = c.x + fx * (c.len / 2 - .8), Z = c.z + fz * (c.len / 2 - .8); let raak = false; for (const e of [-1, 0, 1]) if (Math.hypot(o.x + Math.sin(o.h || 0) * hl * e - X, o.z - Math.cos(o.h || 0) * hl * e - Z) < 1.62) raak = true; if (raak) { c.s = s0; c.v = 0; c.x = ox; c.z = oz; break; } } }
    const nj = c.J.find(j => j.d > c.s - 1 && j.d < c.s + 32); c.blink = c.bl || (nj && !(nj.rd && !nj.out.rd ? 0 : 0) && Math.abs(nj.da) > .5 ? Math.sign(nj.da) : 0); if (nj?.in.rd && !nj.out.rd) c.blink = 1;
    if (c.langs && ((c.lt -= dt) < 0 || c.langs.weg)) c.langs = null; if (!c.langs && c.stuck > 3 && c.gw && !c.gw.mens && c.gw !== ego) { let o = c.gw, n = 0; while (o && o !== c && o !== ego && n++ < 7) o = o.gw || o.vw; if (o === c && c.gw.langs !== c) { c.langs = c.gw; c.lt = 5; } } if (c.gw === ego && c.v < .1 && Math.abs(ego.v) < .1 && (ego.gw === c || c.e?.rank < 3) && c.stuck > (P?.zone ? 1 : 4)) { const as = Math.sin(c.h), ac = -Math.cos(c.h); if (c.stuck % 24 > (P?.zone ? 1 : 4) && c.stuck % 24 < 14 && (P?.zone || Math.abs(wrap(c.h - ego.h)) > .9) && !cars.some(o => { if (o === c) return false; const dx = o.x - c.x, dz = o.z - c.z, al = dx * as + dz * ac; return al < 0 && al > -(c.len + 3) && Math.abs(-dx * ac + dz * as) < 2; })) { c.s = Math.max(0, c.s - 1.3 * dt); pose(c, dt); } if (c.stuck > 50 && ego.ap && ego.gw === c) c.weg = true; } if (c.v < .25 && !c.rood) { c.stuck = (c.stuck || 0) + dt; if (c.stuck > 22 && !g.w?.zone && Math.hypot(c.x - ego.x, c.z - ego.z) > 55) c.weg = true; if (c.stuck > 45 && g.w !== ego && !g.w?.zone) c.weg = true; } else c.stuck = 0;
  }
}
