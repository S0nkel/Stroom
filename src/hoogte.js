// Hoogtekaart: elk stuk wordt maar één keer opgehaald en door alle werkers gedeeld, zodat buurtegels altijd op elkaar passen.
// Komt een stuk niet door, dan neemt de meegeleverde grove kaart van België het over. Nooit terugvallen op hoogte 0.
let G = null, mis = 0; const T = new Map(); export const staat = { fijn: 0, grof: 0 };
export async function laadHoogte() {
  try {
    const el = document.getElementById('hoogte'), src = el?.textContent.length > 100 ? new Blob([Uint8Array.from(atob(el.textContent.trim()), c => c.charCodeAt(0))]) : await (await fetch('./hoogte.bin')).blob();
    const b = new Uint8Array(await new Response(src.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), v = new DataView(b.buffer), x0 = v.getUint16(0, true) * 128, y0 = v.getUint16(2, true) * 128, w = v.getUint16(4, true), h = v.getUint16(6, true), n = w * h, d = new Int16Array(n);
    for (let j = 0; j < h; j++) { let s = 0; for (let i = 0; i < w; i++) { const k = j * w + i; s = (s + (b[8 + k] | b[8 + n + k] << 8)) << 16 >> 16; d[k] = s; } } G = { x0, y0, w, h, d };
  } catch (e) { console.warn('hoogte', e); }
}
function grof(px, py) { // z12-tegel uit het grove rooster
  const o = new Float32Array(65536); if (!G) return o; const { x0, y0, w, h, d } = G, k = (a, m) => Math.max(0, Math.min(m - 1.001, a));
  for (let j = 0; j < 256; j++) { const v = k((py * 256 + j + .5) / 8 - .5 - y0, h), b = v | 0, fv = v - b; for (let i = 0; i < 256; i++) { const u = k((px * 256 + i + .5) / 8 - .5 - x0, w), a = u | 0, fu = u - a, q = b * w + a; o[j * 256 + i] = ((d[q] * (1 - fu) + d[q + 1] * fu) * (1 - fv) + (d[q + w] * (1 - fu) + d[q + w + 1] * fu) * fv) / 2; } } return o;
}
// Zelf uitpakken in plaats van via een canvas: sommige browsers veranderen canvaspixels tegen tracking, en één tikje rood is hier 256 meter.
async function png(b) {
  const v = new DataView(b.buffer), D = []; let w = 0, h = 0, t = 0; for (let o = 8; o < b.length;) { const n = v.getUint32(o), k = String.fromCharCode(...b.subarray(o + 4, o + 8)); if (k === 'IHDR') { w = v.getUint32(o + 8); h = v.getUint32(o + 12); t = b[o + 17]; if (b[o + 16] !== 8 || b[o + 20] || (t !== 2 && t !== 6)) throw Error('png-soort'); } else if (k === 'IDAT') D.push(b.subarray(o + 8, o + 8 + n)); o += 12 + n; }
  if (w !== 256 || h !== 256) throw Error('png-maat'); const d = new Uint8Array(await new Response(new Blob(D).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), c = t === 6 ? 4 : 3, L = w * c, uit = new Float32Array(65536); let vo = new Uint8Array(L);
  for (let y = 0; y < h; y++) { const f = d[y * (L + 1)], r = d.subarray(y * (L + 1) + 1, (y + 1) * (L + 1)); for (let i = 0; i < L; i++) { const a = i < c ? 0 : r[i - c], q = vo[i]; if (f === 1) r[i] += a; else if (f === 2) r[i] += q; else if (f === 3) r[i] += a + q >> 1; else if (f === 4) { const e = i < c ? 0 : vo[i - c], p = a + q - e, x = Math.abs(p - a), z = Math.abs(p - q), u = Math.abs(p - e); r[i] += x <= z && x <= u ? a : z <= u ? q : e; } } vo = r; for (let x = 0; x < w; x++) uit[y * w + x] = r[x * c] * 256 + r[x * c + 1] + r[x * c + 2] / 256 - 32768; } return uit;
}
async function haal(px, py) {
  const n = mis > 1 ? 1 : 4; for (let i = 0; i < n; i++) try {
    const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/${px}/${py}.png`, { signal: AbortSignal.timeout(mis ? 3000 : 6000) }); if (!r.ok) throw Error(r.status);
    const o = await png(new Uint8Array(await r.arrayBuffer())); if (G) { const q = grof(px, py); for (let j = 0; j < 65536; j++) if (!(Math.abs(o[j] - q[j]) < 130)) o[j] = q[j]; } mis = 0; staat.fijn++; return o;
  } catch { if (i < n - 1) await new Promise(r => setTimeout(r, 300 * 2 ** i)); }
  mis++; staat.grof++; return grof(px, py);
}
const tegel = (a, b) => { const k = a + '/' + b; let t = T.get(k); if (!t) { T.set(k, t = haal(a, b)); if (T.size > 24) T.delete(T.keys().next().value); } else { T.delete(k); T.set(k, t); } return t; };
export async function voor(tx, ty, X0, Y0, n) { // alle z12-tegels die deze kaarttegel met zijn rand raakt
  const D = {}, L = []; for (let a = X0 >> 8; a <= (X0 + n) >> 8; a++) for (let b = Y0 >> 8; b <= (Y0 + n) >> 8; b++) L.push(tegel(a, b).then(o => D[a + '/' + b] = o)); await Promise.all(L); return D;
}
