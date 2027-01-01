// Echte grondplannen rond Beersel (OpenStreetMap). Laadt pas als een tegel ze nodig heeft.
let D = null, L = null; const erin = (x, y) => x >= 8384 && x <= 8390 && y >= 5499 && y <= 5505;
async function laad() {
  const el = document.getElementById('huizen'), src = el?.textContent.length > 100 ? new Blob([Uint8Array.from(atob(el.textContent.trim()), c => c.charCodeAt(0))]) : await (await fetch('./huizen.bin')).blob();
  const b = await new Response(src.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), v = new DataView(b), n = v.getUint16(0, true); let o = 2 + n * 8; D = new Map();
  for (let i = 0; i < n; i++) { const l = v.getUint32(6 + i * 8, true); D.set(v.getUint16(2 + i * 8, true) + '/' + v.getUint16(4 + i * 8, true), b.slice(o, o + l)); o += l; }
}
export async function huizen(x, y) { if (!erin(x, y)) return null; try { await (L ||= laad()); return D.get(x + '/' + y)?.slice(0) || null; } catch (e) { L = null; console.warn('huizen', e); return null; } }
