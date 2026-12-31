import maplibregl from 'maplibre-gl';
import { feature } from 'topojson-client';
import WORLD from 'world-atlas/countries-10m.json';
import { toLL } from './geo.js';
const be = feature(WORLD, WORLD.objects.countries).features.find(f => f.id === '056');
const ring = (be.geometry.type === 'Polygon' ? [be.geometry.coordinates] : be.geometry.coordinates).sort((a, b) => b[0].length - a[0].length)[0][0];
const MASK = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], ring] } }, EDGE = { type: 'Feature', geometry: { type: 'LineString', coordinates: ring } };
const PAL = {
  licht: { bg: '#eceae3', wood: '#c9d9b8', grass: '#d9e4c6', farm: '#efecdc', res: '#e6e3da', ind: '#e2ddd8', water: '#a9cfe2', bld: '#d8d4ca', b3: '#dcd8ce', road: '#ffffff', case: '#cfcabd', mid: '#fbe9b4', midc: '#dcc27a', hw: '#f3b65f', hwc: '#cf8d35', rail: '#b7b2a8', txt: '#3b3f45', halo: '#fbfaf6', sub: '#6a6f76', wtx: '#3d7797', mask: '#f7f6f2', edge: '#b98f2d' },
  donker: { bg: '#171b20', wood: '#1b2a24', grass: '#1d2b26', farm: '#1a1f24', res: '#1d2228', ind: '#20252b', water: '#0f2a3a', bld: '#262c34', b3: '#2c333c', road: '#39424d', case: '#12161a', mid: '#4b5563', midc: '#14181c', hw: '#7c6233', hwc: '#1b1710', rail: '#333a42', txt: '#d6dbe0', halo: '#14181c', sub: '#97a0a9', wtx: '#5d9dbd', mask: '#0e1114', edge: '#b9943e' }
};
export const E = { A1: 'E19', A2: 'E314', A3: 'E40', A4: 'E411', A7: 'E19', A8: 'E429', A10: 'E40', A13: 'E313', A14: 'E17', A15: 'E42', A16: 'E42', A17: 'E403', A18: 'E40', A21: 'E34', A25: 'E25', A26: 'E25', A27: 'E42', A54: 'E420', A602: 'E25' };
export const cleanRef = r => { const a = (r || '').split(/[;/,]/)[0].replace(/\s/g, ''); return E[a] || a; };
const z = (...a) => ['interpolate', ['exponential', 1.5], ['zoom'], ...a], c = (...a) => ['in', ['get', 'class'], ['literal', a]];
function style(P, sat, src) {
  const L = [], line = (id, f, col, w, x = {}) => L.push({ id, type: 'line', source: 'o', 'source-layer': 'transportation', filter: ['all', ['==', ['geometry-type'], 'LineString'], f], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': col, 'line-width': w, ...x } });
  const fill = (id, sl, col, f, x = {}) => L.push({ id, type: 'fill', source: 'o', 'source-layer': sl, ...(f ? { filter: f } : {}), paint: { 'fill-color': col, 'fill-antialias': false, ...x } });
  L.push({ id: 'bg', type: 'background', paint: { 'background-color': P.bg } });
  if (sat) L.push({ id: 'sat', type: 'raster', source: 'sat', paint: P === PAL.donker ? { 'raster-brightness-max': .62, 'raster-saturation': -.25 } : {} });
  else {
    fill('res', 'landuse', P.res, c('residential', 'suburb', 'neighbourhood')); fill('ind', 'landuse', P.ind, c('industrial', 'commercial', 'retail', 'railway'));
    fill('farm', 'landcover', P.farm, c('farmland')); fill('grass', 'landcover', P.grass, c('grass', 'wetland')); fill('wood', 'landcover', P.wood, c('wood')); fill('park', 'park', P.grass, null, { 'fill-opacity': .5 }); fill('water', 'water', P.water);
    L.push({ id: 'ww', type: 'line', source: 'o', 'source-layer': 'waterway', paint: { 'line-color': P.water, 'line-width': z(8, .4, 14, 2, 18, 8) } });
    fill('bld', 'building', P.bld, null, { 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1] });
  }
  const op = sat ? .55 : 1; const o = { 'line-opacity': op };
  line('path', c('path'), P.case, z(14, .5, 18, 2), { 'line-dasharray': [2, 2], ...o }); line('rail', c('rail'), P.rail, z(9, .4, 14, 1.2, 18, 3), o);
  line('mc', c('minor', 'service', 'track'), P.case, z(12, .6, 14, 2.6, 18, 17), o); line('sc', c('primary', 'secondary', 'tertiary'), P.midc, z(8, .8, 12, 2.6, 14, 6, 18, 27), o); line('hc', c('motorway', 'trunk'), P.hwc, z(5, 1, 9, 3, 14, 9, 18, 42), o);
  line('mi', c('minor', 'service', 'track'), P.road, z(12, .3, 14, 1.8, 18, 14), o); line('te', c('tertiary'), P.road, z(10, .3, 12, 1.4, 14, 4, 18, 21), o); line('se', c('primary', 'secondary'), P.mid, z(8, .4, 12, 1.8, 14, 4.8, 18, 24), o); line('hw', c('motorway', 'trunk'), P.hw, z(5, .7, 9, 2, 14, 6.8, 18, 37), o);
  L.push({ id: 'rt0', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': P === PAL.donker ? '#0c2a78' : '#1b49c4', 'line-width': z(6, 5, 12, 8, 16, 15, 18, 26) } }, { id: 'rt', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#3f7bff', 'line-width': z(6, 3.2, 12, 5.5, 16, 11, 18, 21) } });
  if (!sat) L.push({ id: 'b3', type: 'fill-extrusion', source: 'o', 'source-layer': 'building', minzoom: 14.5, filter: ['!=', ['get', 'hide_3d'], true], paint: { 'fill-extrusion-color': P.b3, 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.2, ['coalesce', ['get', 'render_height'], 5]], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': .82 } });
  L.push({ id: 'mask', type: 'fill', source: 'mask', paint: { 'fill-color': P.mask, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, .82, 10.5, 0] } }, { id: 'edge', type: 'line', source: 'edge', paint: { 'line-color': P.edge, 'line-width': 2.4, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 8.5, 1, 11, 0] } });
  const T = (id, sl, f, field, size, x = {}, p = {}) => L.push({ id, type: 'symbol', source: 'o', 'source-layer': sl, filter: f, ...x.top, layout: { 'text-field': field, 'text-font': [x.b ? 'Noto Sans Bold' : 'Noto Sans Regular'], 'text-size': size, 'text-max-width': 8, ...x.l }, paint: { 'text-color': sat ? '#fff' : P.txt, 'text-halo-color': sat ? '#14181c' : P.halo, 'text-halo-width': 1.6, ...p } });
  const nl = ['coalesce', ['get', 'name:nl'], ['get', 'name']];
  T('wn', 'water_name', ['==', ['geometry-type'], 'Point'], nl, 12, {}, { 'text-color': P.wtx });
  T('rn', 'transportation_name', ['has', 'name'], ['get', 'name'], ['interpolate', ['linear'], ['zoom'], 13, 11, 18, 16], { top: { minzoom: 13 }, l: { 'symbol-placement': 'line', 'text-rotation-alignment': 'map', 'symbol-spacing': 320 } });
  L.push({ id: 'ref', type: 'symbol', source: 'o', 'source-layer': 'transportation_name', minzoom: 7, filter: ['all', ['has', 'ref'], ['<', ['length', ['get', 'ref']], 6], c('motorway', 'trunk', 'primary')], layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'icon-image': ['concat', 'ref-', ['get', 'ref']], 'icon-rotation-alignment': 'viewport', 'icon-pitch-alignment': 'viewport' } });
  T('vil', 'place', c('village', 'suburb'), nl, ['interpolate', ['linear'], ['zoom'], 10, 11, 15, 15], { top: { minzoom: 10.5, maxzoom: 16 } }, sat ? {} : { 'text-color': P.sub }); T('town', 'place', c('town'), nl, ['interpolate', ['linear'], ['zoom'], 8, 11, 14, 17], { top: { minzoom: 8 } }); T('city', 'place', c('city'), nl, ['interpolate', ['linear'], ['zoom'], 6, 13, 12, 22], { b: 1 });
  const s = { version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: { o: src, mask: { type: 'geojson', data: MASK }, edge: { type: 'geojson', data: EDGE }, route: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } }, layers: L };
  if (sat) s.sources.sat = { type: 'raster', tileSize: 256, maxzoom: 18, tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], attribution: 'Luchtfoto © Esri, Maxar, Earthstar Geographics' };
  return s;
}
export class Kaart {
  constructor(el, tilejson, start) {
    this.src = tilejson; this.dark = false; this.sat = false; this.mode = 'volg'; this.zoomOff = 0; this.route = null;
    const m = this.m = new maplibregl.Map({ container: el, style: style(PAL.licht, false, this.src), center: [4.6, 50.55], zoom: 7.2, pitch: 0, maxPitch: 70, attributionControl: { compact: true, customAttribution: 'Route: OSRM · Adressen: Photon en Nominatim' }, fadeDuration: 150, dragRotate: true, canvasContextAttributes: { preserveDrawingBuffer: true } });
    m.on('styleimagemissing', e => { if (e.id.startsWith('ref-') && !m.hasImage(e.id)) m.addImage(e.id, shield(cleanRef(e.id.slice(4))), { pixelRatio: 2 }); });
    m.on('style.load', () => this.drawRoute());
    const pin = document.createElement('div'); pin.className = 'mk'; pin.innerHTML = '<svg viewBox="0 0 64 64" width="58" height="58"><circle cx="32" cy="32" r="29" fill="#3f7bff" opacity=".17"/><path d="M32 9c2 0 3.300 1 4.200 2.900L49 44.500c1.500 3.600-1.800 7-5.300 5.300L32 44.300l-11.700 5.500c-3.500 1.700-6.800-1.700-5.300-5.300l12.800-32.600C28.700 10 30 9 32 9z" fill="#fff"/><path d="M32 14.500l12.700 32L32 40.300z" fill="#1d4fd8"/><path d="M32 14.500l-12.700 32L32 40.300z" fill="#3f7bff"/></svg>';
    this.mk = new maplibregl.Marker({ element: pin, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(start).addTo(m);
    const free = e => { if (e.originalEvent && this.mode !== 'vrij') { this.mode = 'vrij'; this.onMode?.(); } }; m.on('dragstart', free); m.on('rotatestart', free); m.on('pitchstart', free); m.on('wheel', e => { if (this.mode !== 'vrij') { e.preventDefault(); this.zoomOff = Math.max(-5, Math.min(2.5, this.zoomOff - e.originalEvent.deltaY * .0022)); } });
    let t; m.on('mousedown', e => { t = setTimeout(() => this.onHold?.(e.lngLat, e.point), 550); }); m.on('touchstart', e => { if (e.points.length === 1) t = setTimeout(() => this.onHold?.(e.lngLat, e.point), 550); else clearTimeout(t); }); for (const n of ['mouseup', 'move', 'touchend', 'touchmove', 'dragstart']) m.on(n, e => { if (n !== 'move' || e.originalEvent) clearTimeout(t); }); m.on('contextmenu', e => this.onHold?.(e.lngLat, e.point));
    this.z = 16.3; if (innerWidth < 1100) m.once('load', () => el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  }
  look(dark, sat) { if (dark === this.dark && sat === this.sat) return; this.dark = dark; this.sat = sat; this.m.setStyle(style(dark ? PAL.donker : PAL.licht, sat, this.src), { diff: false }); }
  setRoute(r) { this.route = r; this.drawRoute(); if (this.dest) { this.dest.remove(); this.dest = null; } if (r) { const e = document.createElement('div'); e.innerHTML = '<svg width="34" height="44" viewBox="0 0 34 44"><path d="M17 2c8.500 0 15 6.400 15 14.700C32 27 17 42 17 42S2 27 2 16.700C2 8.400 8.500 2 17 2z" fill="#e4572e" stroke="#fff" stroke-width="2.500"/><circle cx="17" cy="16.500" r="5.500" fill="#fff"/></svg>'; this.dest = new maplibregl.Marker({ element: e, anchor: 'bottom' }).setLngLat(r.at(-1)).addTo(this.m); } }
  tekens(l, html) { this.tk ||= new Map(); const live = new Set(); for (const q of l) { live.add(q.id); if (this.tk.has(q.id)) continue; const e = document.createElement('div'); e.className = 'tk ' + q.t; e.innerHTML = html(q); this.tk.set(q.id, new maplibregl.Marker({ element: e }).setLngLat(q.ll).addTo(this.m)); } for (const [k, m] of this.tk) if (!live.has(k)) { m.remove(); this.tk.delete(k); } const z = this.m.getZoom(); this.m.getContainer().classList.toggle('ver', z < 12.4); }
  drawRoute() { const s = this.m.getSource('route'); s?.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: this.route || [] }, properties: {} }); }
  fit(coords, pad) { this.mode = 'overzicht'; const b = coords.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(coords[0], coords[0])); this.m.fitBounds(b, { padding: this.m.getContainer().clientHeight < 480 || this.m.getContainer().clientWidth < 480 ? 34 : pad || { top: 150, bottom: 120, left: 60, right: 80 }, pitch: 0, bearing: 0, duration: 1100 }); this.onMode?.(); }
  frame(s, dt, h) {
    const ll = toLL(s.x, s.z); this.mk.setLngLat(ll).setRotation(s.h * 180 / Math.PI); if (this.hold > 0) { this.hold -= dt; return; } if (this.mode === 'vrij' || this.mode === 'overzicht') return;
    const n = this.mode === 'noord', kmh = Math.abs(s.v) * 3.6, tz = (kmh < 35 ? 17 : kmh < 75 ? 16.2 : kmh < 100 ? 15.4 : 14.6) + this.zoomOff - (n ? .8 : 0); this.z += (tz - this.z) * Math.min(1, dt * .9); this.b ??= s.h; let d = s.h - this.b; d = Math.atan2(Math.sin(d), Math.cos(d)); this.b += d * Math.min(1, dt * 3.5);
    this.p = (this.p ?? 0) + ((n ? 0 : 56) - (this.p ?? 0)) * Math.min(1, dt * 2.5); this.m.jumpTo({ center: ll, zoom: this.z, pitch: this.p, bearing: n ? 0 : this.b * 180 / Math.PI, padding: { top: n ? 0 : h * .36, bottom: 0, left: 0, right: 0 } });
  }
}
function shield(t) { const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = '700 22px Figtree,sans-serif'; const w = Math.ceil(g.measureText(t).width) + 18; c.width = w; c.height = 34; g.font = '700 22px Figtree,sans-serif'; g.fillStyle = t[0] === 'E' ? '#12805a' : t[0] === 'R' || t[0] === 'B' ? '#f4f4f1' : '#1c4f9c'; g.strokeStyle = t[0] === 'R' || t[0] === 'B' ? '#22262a' : '#fff'; g.lineWidth = 2.5; g.beginPath(); g.roundRect(2, 2, w - 4, 30, 7); g.fill(); g.stroke(); g.fillStyle = g.strokeStyle; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, 18); return g.getImageData(0, 0, w, 34); }
