// Eén vlak coördinatenstelsel voor heel België: Web Mercator, geschaald zodat 1 eenheid ≈ 1 meter
// rond 50,5° N. x = oost, z = zuid (zoals in three.js), koers h = 0 noord, met de klok mee.
export const W = 40075016.686 * Math.cos(50.5 * Math.PI / 180);
export const Z = 14, N = 2 ** Z, TILE = W / N, EXT = 4096, Q = TILE / EXT;
export const toXZ = (lon, lat) => {
  const s = Math.sin(lat * Math.PI / 180);
  return [(lon + 180) / 360 * W, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * W];
};
export const toLL = (x, z) => [x / W * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * z / W))) * 180 / Math.PI];
export const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const hdg = (dx, dz) => Math.atan2(dx, -dz);

// Taalgrens, vereenvoudigd (lon, lat). Alleen gebruikt voor de richtsnelheid en temperatuurnaam.
const GRENS = [[2.5, 50.75], [2.85, 50.74], [3.02, 50.77], [3.2, 50.72], [3.32, 50.72], [3.55, 50.75], [3.8, 50.75], [4.0, 50.7], [4.1, 50.7],
  [4.3, 50.73], [4.5, 50.74], [4.75, 50.77], [5.0, 50.76], [5.2, 50.72], [5.45, 50.74], [5.7, 50.76], [6.4, 50.76]];
export function gewest(lon, lat) {
  const dx = (lon - 4.367) * 70.5, dy = (lat - 50.838) * 111.2;
  if (dx * dx / 49 + dy * dy / 60 < 1) return 'brussel';
  for (let i = 1; i < GRENS.length; i++) {
    const [a, b] = GRENS[i - 1], [c, d] = GRENS[i];
    if (lon <= c) return lat > b + (d - b) * (lon - a) / (c - a) ? 'vlaanderen' : 'wallonie';
  }
  return 'wallonie';
}
