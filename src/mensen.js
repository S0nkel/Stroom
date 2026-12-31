// Voetgangers: op stoepen, op parkings en op zebrapaden.
import * as R from './roads.js'; import { clamp, wrap } from './geo.js'; import * as V from './traffic.js';
export const L = []; let id = 1; const rnd = Math.random;
export const obst = []; // wie op de weg loopt of wil oversteken
export function update(dt, ego, max, W) {
  for (let i = L.length - 1; i >= 0; i--) { const m = L[i]; if (m.weg || Math.hypot(m.x - ego.x, m.z - ego.z) > 190) L.splice(i, 1); }
  if (L.length < max && rnd() < dt * 6) nieuw(ego, W); obst.length = 0;
  for (const m of L) { m.t += dt;
    if (m.soort === 'zebra') { const q = m.p, al = Math.min(1, m.s / q.len); if (m.st === 'wacht') { obst.push({ x: q.x0 + (q.x1 - q.x0) * .5, z: q.z0 + (q.z1 - q.z0) * .5, h: q.h, len: q.len * .62, v: 0, mens: 1, wil: 1, y: m.y }); let vrij = m.t > .7; for (const c of [...V.cars, ego]) { const dx = q.cx - c.x, dz = q.cz - c.z, d = Math.hypot(dx, dz), al = dx * Math.sin(c.h) - dz * Math.cos(c.h); if (d < 3.5 || (al > -1 && al < 45 && Math.abs(dx * Math.cos(c.h) + dz * Math.sin(c.h)) < 5 && c.v > 1 && al / c.v < 5.5)) vrij = false; } if (vrij) m.st = 'loop'; m.v = 0; if (m.t > 40) m.weg = 1; }
      else { m.v = 1.45; m.s += m.v * dt; if (m.s > q.len + 1.5) { m.soort = 'vrij'; m.doel = null; } else obst.push({ x: m.x, z: m.z, h: m.h, len: 1.4, v: 0, mens: 1, y: m.y }); } m.x = q.x0 + (q.x1 - q.x0) * al; m.z = q.z0 + (q.z1 - q.z0) * al; m.h = q.h; }
    else if (m.soort === 'stoep') { const e = m.e; if (e.dead) { m.weg = 1; continue; } m.v = m.sn; m.s += m.v * dt * m.r; if (m.s < 4 || m.s > e.len - 4) { m.r *= -1; m.s = clamp(m.s, 4, e.len - 4); m.o += m.r * .3; } const t = m.s / e.len, o = (e.w / 2 + m.b) * m.kant; m.x = e.a.x + (e.b.x - e.a.x) * t + Math.cos(e.h) * o; m.z = e.a.z + (e.b.z - e.a.z) * t + Math.sin(e.h) * o; m.h = m.r > 0 ? e.h : wrap(e.h + Math.PI); }
    else { // parking: van auto naar winkel en terug
      if (!m.doel || Math.hypot(m.doel[0] - m.x, m.doel[1] - m.z) < 1) { const a = rnd() * 6.283, d = 12 + rnd() * 25, v = m.lijst?.[rnd() * m.lijst.length | 0], k = v ? [v.x - Math.sin(v.h) * 3.4, v.z + Math.cos(v.h) * 3.4] : [m.x + Math.sin(a) * d, m.z - Math.cos(a) * d]; m.doel = k; if (R.inBuilding(...k)) { m.doel = null; continue; } }
      const h = Math.atan2(m.doel[0] - m.x, -(m.doel[1] - m.z)); m.h = wrap(m.h + clamp(wrap(h - m.h), -dt * 4, dt * 4)); m.v = m.sn; for (const c of [...V.cars, ego]) { const dx = c.x - m.x, dz = c.z - m.z, d = Math.hypot(dx, dz), al = dx * Math.sin(m.h) - dz * Math.cos(m.h); if (d < 5 && al > 0 && c.v > .5) m.v = 0; if (d < 2.6 && al > 0) m.h += dt * 3; } const x = m.x + Math.sin(m.h) * m.v * dt, z = m.z - Math.cos(m.h) * m.v * dt; if (R.inBuilding(x, z)) m.doel = null; else { m.x = x; m.z = z; } if (m.lijst) obst.push({ x: m.x, z: m.z, h: m.h, len: 1, v: 0, mens: 1, y: m.y }); else if (m.t > 25) m.weg = 1; }
    m.y = R.wielY(m.x, m.z, m.y ?? R.ground(m.x, m.z)).y; }
}
function nieuw(ego, W) {
  const o = { id: id++, t: 0, s: 0, v: 0, h: 0, o: 0, sn: 1.1 + rnd() * .5, k: rnd(), b: .9 + rnd() * .8 }, k = rnd();
  if (k < .3 && W.vakken?.length) { const l = W.vakken[rnd() * W.vakken.length | 0], v = l[rnd() * l.length | 0]; if (v && Math.hypot(v.x - ego.x, v.z - ego.z) < 130) L.push(Object.assign(o, { soort: 'parking', lijst: l, x: v.x - Math.sin(v.h) * 3.4, z: v.z + Math.cos(v.h) * 3.4 })); return; }
  if (k < .42) { const Z = W.zebras?.filter(q => { const d = Math.hypot(q.x - ego.x, q.z - ego.z); return d > 25 && d < 130; }) || []; const q = Z[rnd() * Z.length | 0]; if (!q || L.some(m => m.p?.cx === q.x)) return; const e = q.e, w = e.w / 2 + 1.1, c = Math.cos(e.h), s = Math.sin(e.h), f = rnd() < .5 ? 1 : -1, x0 = q.x + c * w * f, z0 = q.z + s * w * f, x1 = q.x - c * w * f, z1 = q.z - s * w * f; L.push(Object.assign(o, { soort: 'zebra', st: 'wacht', x: x0, z: z0, p: { x0, z0, x1, z1, cx: q.x, cz: q.z, len: w * 2, h: Math.atan2(x1 - x0, -(z1 - z0)) } })); return; }
  const a = rnd() * 6.283, d = 25 + rnd() * 110, m = R.match(ego.x + Math.cos(a) * d, ego.z + Math.sin(a) * d, null, { r: 25, min: 3 }); if (!m || !m.e.u || m.e.rank > 6 || m.e.br || m.e.tun || m.e.rd || m.e.len < 14) return; L.push(Object.assign(o, { soort: 'stoep', e: m.e, s: m.e.len * m.t, r: rnd() < .5 ? 1 : -1, kant: rnd() < .5 ? 1 : -1, x: m.x, z: m.z }));
}
