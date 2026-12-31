import { toXZ, toLL, hdg } from './geo.js';
import { cleanRef } from './map.js';
const BB = '2.5,49.45,6.45,51.55';
const label = p => { const q = p.properties, street = q.name || [q.street, q.housenumber].filter(Boolean).join(' '); const a = [q.name && q.street ? [q.street, q.housenumber].filter(Boolean).join(' ') : '', [q.postcode, q.city || q.town || q.village || q.county].filter(Boolean).join(' ')].filter(Boolean).join(', '); return { t: street || q.city || '?', s: a || q.state || 'België', ll: p.geometry.coordinates }; };
const wacht = ms => new Promise(r => setTimeout(r, ms));
async function photon(u, signal) { for (let i = 0; ; i++) try { const r = await fetch('https://photon.komoot.io/' + u, { signal: AbortSignal.any([signal, AbortSignal.timeout(4500)].filter(Boolean)) }); if (!r.ok) throw Error(r.status); return await r.json(); } catch (e) { if (signal?.aborted || i > 0) throw e; await wacht(300); } }
let laatste = 0, stil = 0; // Nominatim: hoogstens één vraag per seconde, en enkel als Photon niet antwoordt
async function nominatim(q, signal) {
  const w = laatste + 1100 - Date.now(); if (w > 0) await wacht(w); if (signal?.aborted) throw new DOMException('', 'AbortError'); laatste = Date.now();
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=be&addressdetails=1&limit=7&accept-language=nl&q=${encodeURIComponent(q)}`, { signal }); if (!r.ok) throw Error('Zoeken lukt nu niet');
  return (await r.json()).map(p => { const a = p.address || {}, d = p.display_name.split(', '), st = [a.road, a.house_number].filter(Boolean).join(' '); const t = p.name || st || d[0]; return { t, s: [st !== t ? st : '', [a.postcode, a.city || a.town || a.village || a.municipality].filter(Boolean).join(' ')].filter(Boolean).join(', ') || 'België', ll: [+p.lon, +p.lat] }; });
}
export async function search(q, near, signal) {
  let l; if (Date.now() < stil) l = await nominatim(q, signal);
  else try { const j = await photon(`api/?q=${encodeURIComponent(q)}&limit=12&bbox=${BB}&lat=${near[1].toFixed(2)}&lon=${near[0].toFixed(2)}`, signal); l = j.features.filter(f => f.properties.countrycode === 'BE').map(label); } catch (e) { if (signal?.aborted) throw new DOMException('', 'AbortError'); stil = Date.now() + 12e4; l = await nominatim(q, signal); }
  const seen = new Set(); return l.filter(l => { const k = l.t + l.s; return !seen.has(k) && seen.add(k); }).slice(0, 7);
}
export async function chargers(near) { const j = await photon(`reverse?lat=${near[1].toFixed(4)}&lon=${near[0].toFixed(4)}&osm_tag=amenity:charging_station&radius=15&limit=12`); const A = toXZ(...near); return j.features.map(f => { const l = label(f), B = toXZ(...l.ll); return { ...l, t: f.properties.name || 'Laadpaal', s: [f.properties.street, f.properties.city].filter(Boolean).join(', '), d: Math.hypot(A[0] - B[0], A[1] - B[1]) }; }).sort((a, b) => a.d - b.d); }
const RI = { left: 'links', right: 'rechts', 'slight left': 'links', 'slight right': 'rechts', 'sharp left': 'links', 'sharp right': 'rechts' };
function tekst(s) {
  const m = s.maneuver, d = RI[m.modifier], n = s.name || '', ref = cleanRef(s.ref), op = n ? `, ${n}` : ref ? `, ${ref}` : '', to = s.destinations ? ` richting ${s.destinations.replace(/^[^:]*: /, '').split(',')[0]}` : '';
  switch (m.type) {
    case 'depart': return ['recht', `Vertrek${n ? ' op ' + n : ''}`]; case 'arrive': return ['vlag', 'Bestemming bereikt'];
    case 'roundabout': case 'rotary': return ['rond', `Rotonde, neem de ${m.exit || 1}e afslag${op}`]; case 'exit roundabout': case 'exit rotary': return null;
    case 'on ramp': return [d || 'recht', `Neem de oprit${ref ? ' ' + ref : ''}${to}`]; case 'off ramp': return [d || 'rechts', `Neem de afrit${to}`];
    case 'merge': return [d || 'recht', `Voeg in${ref ? ' op de ' + ref : ''}`]; case 'fork': return [d || 'recht', `Houd ${d || 'rechtdoor'} aan${ref ? ', ' + ref : ''}${to}`];
    case 'new name': case 'notification': return null; case 'continue': if (!d) return m.modifier === 'uturn' ? ['keer', 'Keer om'] : null;
  }
  if (m.modifier === 'uturn') return ['keer', 'Keer om']; if (!d) return m.type === 'turn' ? ['recht', `Rijd rechtdoor${op}`] : null;
  return [d, (/slight/.test(m.modifier) ? `Houd ${d} aan` : /sharp/.test(m.modifier) ? `Scherpe bocht naar ${d}` : `Sla ${d}af`) + op];
}
export async function route(from, to, h) {
  const b = Math.round(((h * 180 / Math.PI) % 360 + 360) % 360), u = br => `https://router.project-osrm.org/route/v1/driving/${from.map(v => v.toFixed(6))};${to.map(v => v.toFixed(6))}?overview=full&geometries=geojson&steps=true${br ? `&bearings=${b},75;` : ''}`;
  const T = () => ({ signal: AbortSignal.timeout(12000) }); let r = await fetch(u(true), T()), j = await r.json().catch(() => ({})); if (j.code !== 'Ok') { r = await fetch(u(false), T()); j = await r.json().catch(() => ({})); } if (j.code !== 'Ok') throw Error('Geen route gevonden');
  const q = j.routes[0], co = q.geometry.coordinates, pts = []; for (const c of co) { const [x, z] = toXZ(...c), l = pts.at(-1); if (!l || Math.hypot(l.x - x, l.z - z) > .15) pts.push({ x, z }); } let d = 0; pts.forEach((p, i) => { if (i) d += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); p.d = d; });
  const st = []; let k = 0; for (const s of q.legs[0].steps) { const [x, z] = toXZ(...s.maneuver.location); let best = 1e9, bi = k; for (let i = k; i < pts.length; i++) { const e = Math.hypot(pts[i].x - x, pts[i].z - z); if (e < best) { best = e; bi = i; } if (best < 3 && pts[i].d - pts[bi].d > 60) break; } k = bi; const t = s.maneuver.type === 'arrive' ? ['vlag', 'Bestemming bereikt'] : tekst(s); if (t) st.push({ at: pts[bi].d, ic: t[0], t: t[1], k: stemKey(t[1], s.maneuver.exit), said: 0 }); }
  return { pts, len: d, dur: q.duration, st, ll: co, i: 0, d: 0, off: 0, to };
}
export function track(r, x, z) { // voortgang langs de route
  let b = { d: 1e9 }; for (let i = Math.max(1, r.i - 4); i < Math.min(r.pts.length, r.i + 70); i++) { const a = r.pts[i - 1], c = r.pts[i], dx = c.x - a.x, dz = c.z - a.z, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l)), e = Math.hypot(x - a.x - dx * t, z - a.z - dz * t); if (e < b.d - (i > r.i + 12 ? 6 : 0)) b = { d: e, i, t, D: a.d + (c.d - a.d) * t }; }
  if (b.i) { r.i = b.i; r.off = b.d; r.d = b.D; r.t = b.t; } return r.off;
}
export function ahead(r, dist) { const a = r.pts[r.i - 1] || r.pts[0], b = r.pts[r.i] || a, o = [{ x: a.x + (b.x - a.x) * (r.t || 0), z: a.z + (b.z - a.z) * (r.t || 0) }]; for (let i = r.i; i < r.pts.length && r.pts[i].d < r.d + dist; i++) if (r.pts[i].d > r.d + .3) o.push({ x: r.pts[i].x, z: r.pts[i].z }); const l = r.pts.findIndex((q, i) => i >= r.i && q.d >= r.d + dist); if (l > 0) { const c = r.pts[l], a = r.pts[l - 1], D = Math.max(a.d, r.d), u = (r.d + dist - a.d) / (c.d - a.d || 1); if (r.d + dist > D + .3) o.push({ x: a.x + (c.x - a.x) * u, z: a.z + (c.z - a.z) * u }); } else if (o.length < 2 && b) o.push({ x: b.x, z: b.z }); return o; }

export function stemKey(t, exit) { const r = [[/^Rotonde/, 'rond' + Math.min(5, exit || 1)], [/oprit/, 'oprit'], [/afrit/, 'afrit'], [/^Voeg/, 'voeg'], [/^Houd links/, 'hlinks'], [/^Houd rechts/, 'hrechts'], [/^Houd recht/, 'hrecht'], [/^Scherpe bocht naar links/, 'slinks'], [/^Scherpe/, 'srechts'], [/linksaf/, 'links'], [/rechtsaf/, 'rechts'], [/^Rijd recht/, 'recht'], [/^Keer/, 'keer'], [/^Bestemming/, 'best'], [/^Vertrek/, 'vertrek']].find(q => q[0].test(t)); return r?.[1]; }
