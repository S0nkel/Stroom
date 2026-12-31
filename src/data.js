// Verkeersgegevens uit OpenStreetMap, vooraf verpakt: lichten, borden, zebra's, rotondes, limieten, flitspalen, parkings.
import { TILE } from './geo.js';
let D = null; export const extra = { traj: [], cam: [], tank: [] };
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function laadData() {
  try {
    const el = document.getElementById('data'); const src = el?.textContent.length > 100 ? new Blob([b64(el.textContent.trim())]) : await (await fetch('./belgie.bin')).blob();
    const buf = await new Response(src.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), v = new DataView(buf), n = v.getUint32(0, true), j = v.getUint32(4, true); const m = new Map();
    for (let i = 0, o = 8; i < n; i++, o += 12) m.set(v.getUint16(o, true) + '/' + v.getUint16(o + 2, true), [v.getUint32(o + 4, true), v.getUint32(o + 8, true)]);
    const base = 8 + n * 12, js = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, buf.byteLength - j, j))); D = { v, m, base }; Object.assign(extra, js);
  } catch (e) { console.warn('verkeersgegevens', e); }
}
// punten van één tegel: [soort, x, z, waarde] in meter t.o.v. de hoek van de tegel; parkings apart
export function punten(tx, ty, rand = 0) {
  const uit = []; if (!D) return uit; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!rand && (a || b)) continue; const q = D.m.get((tx + a) + '/' + (ty + b)); if (!q) continue; let o = D.base + q[0]; const e = o + q[1]; while (o < e) { const t = D.v.getUint8(o); if (t === 12) { const k = D.v.getUint8(o + 1); o += 2 + k * 4; continue; } const x = D.v.getUint16(o + 1, true) / 65536 * TILE + a * TILE, z = D.v.getUint16(o + 3, true) / 65536 * TILE + b * TILE; if (!(a || b) || (x > -rand && z > -rand && x < TILE + rand && z < TILE + rand)) uit.push([t, x, z, D.v.getUint8(o + 5)]); o += 6; } } return uit;
}
export function parkings(tx, ty) {
  const uit = [], q = D?.m.get(tx + '/' + ty); if (!q) return uit; let o = D.base + q[0]; const e = o + q[1]; while (o < e) { if (D.v.getUint8(o) !== 12) { o += 6; continue; } const k = D.v.getUint8(o + 1), p = []; o += 2; for (let i = 0; i < k; i++, o += 4) p.push([(D.v.getUint16(o, true) / 65536 * 3 - 1) * TILE, (D.v.getUint16(o + 2, true) / 65536 * 3 - 1) * TILE]); uit.push(p); } return uit;
}
