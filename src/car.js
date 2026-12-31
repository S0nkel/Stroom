// Eigen automodel: een gladde romp uit dwarsdoorsnedes, met glas, naden en lampen in de shader getekend.
import * as T from 'three';
import { LIFT } from './stof.js';
const S = {
  stad: { L: 4.02, w: .9, whl: 1.27, r: .35, bx: 1, top: [[0, .7], [.012, .93], [.04, 1.0], [.12, 1.05], [.2, 1.08], [.258, 1.11], [.35, 1.47], [.42, 1.56], [.55, 1.585], [.76, 1.575], [.89, 1.52], [.95, 1.2], [.985, 1.0], [1, .74]], belt: [[0, .62], [.04, .9], [.2, .99], [.6, 1.04], [.9, 1.1], [.985, .93], [1, .7]], g0: .25, g1: .965, gw: .73 },
  sedan: { L: 4.72, w: .925, whl: 1.43, r: .35, top: [[0, .6], [.02, .72], [.08, .81], [.2, .92], [.27, .98], [.39, 1.3], [.49, 1.43], [.57, 1.445], [.69, 1.36], [.81, 1.16], [.88, 1.08], [.965, 1.05], [1, .9]], belt: [[0, .57], [.08, .74], [.27, .88], [.6, .94], [.85, .98], [.965, .98], [1, .84]], g0: .27, g1: .86, gw: .64 },
  hatch: { L: 4.15, w: .89, whl: 1.27, r: .33, top: [[0, .52], [.03, .7], [.12, .85], [.21, .96], [.27, 1.03], [.4, 1.42], [.5, 1.52], [.7, 1.51], [.87, 1.42], [.95, 1.18], [.985, 1.02], [1, .8]], belt: [[0, .5], [.12, .78], [.28, .95], [.6, 1.0], [.9, 1.05], [.985, .98], [1, .75]], g0: .26, g1: .96, gw: .66 },
  suv: { L: 4.68, w: .95, whl: 1.4, r: .38, top: [[0, .6], [.025, .85], [.1, 1.0], [.22, 1.09], [.28, 1.15], [.39, 1.56], [.49, 1.68], [.7, 1.68], [.87, 1.58], [.95, 1.3], [.985, 1.12], [1, .9]], belt: [[0, .58], [.1, .92], [.28, 1.05], [.6, 1.11], [.9, 1.16], [.985, 1.08], [1, .85]], g0: .27, g1: .96, gw: .7 },
  van: { L: 5.4, w: 1.0, whl: 1.68, r: .36, top: [[0, .6], [.02, .95], [.07, 1.12], [.13, 1.3], [.2, 1.85], [.27, 2.1], [.5, 2.16], [.9, 2.14], [.975, 2.08], [.99, 1.5], [1, .7]], belt: [[0, .58], [.08, 1.05], [.2, 1.18], [.6, 1.2], [.97, 1.2], [1, .65]], g0: .12, g1: .34, gw: .86 }
};
const key = (k, u) => { let i = 1; while (i < k.length - 1 && k[i][0] < u) i++; const a = k[Math.max(0, i - 2)], b = k[i - 1], c = k[i], d = k[Math.min(k.length - 1, i + 1)], h = c[0] - b[0], t = Math.min(1, Math.max(0, (u - b[0]) / h)); let m0 = (c[1] - a[1]) / (c[0] - a[0] || 1), m1 = (d[1] - b[1]) / (d[0] - b[0] || 1); const s = (c[1] - b[1]) / h; if (s * m0 <= 0) m0 = 0; if (s * m1 <= 0) m1 = 0; m0 = Math.sign(s) * Math.min(Math.abs(m0), 3 * Math.abs(s)); m1 = Math.sign(s) * Math.min(Math.abs(m1), 3 * Math.abs(s)); const t2 = t * t, t3 = t2 * t; return b[1] * (2 * t3 - 3 * t2 + 1) + c[1] * (3 * t2 - 2 * t3) + h * (m0 * (t3 - 2 * t2 + t) + m1 * (t3 - t2)); };
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const geos = {};
export const laagGeo = t => geo(t, 0, 1);
function geo(type, hi, laag) {
  const id = type + hi + (laag || ''); if (geos[id]) return geos[id];
  const s = S[type], NU = hi ? 150 : laag ? 40 : 72, NV = hi ? 36 : laag ? 14 : 22, p = [], b = [], idx = [];
  for (let i = 0; i <= NU; i++) {
    let u = i / NU; u = .5 - .5 * Math.cos(Math.PI * u) * .35 - (.5 - u) * .65; // fijner aan de uiteinden
    const top = key(s.top, u), belt = Math.min(key(s.belt, u), top - .03), front = Math.sqrt(1 - (1 - smooth(0, .12, u)) ** 2), back = Math.sqrt(1 - (1 - smooth(1, .86, u)) ** 2);
    const bx = s.bx ? .88 : .8, hw = s.w * (bx + (1 - bx) * Math.min(front, 1)) * (bx + (1 - bx) * back), yb = .2 + .1 * (1 - smooth(0, .06, u)) + .12 * smooth(.9, 1, u);
    const cab = smooth(s.g0 - .02, s.g0 + .16, u) * (1 - smooth(s.g1 - .1, s.g1 + .05, u) * .5), tw = hw * (.86 - (.86 - s.gw) * cab);
    const C = [[0, yb], [hw * .6, yb], [hw * .95, yb + .01], [hw * 1.0, yb + .2], [hw * 1.015, belt * .72], [hw * .995, belt - .03], [hw * .945, belt + .035 * cab], [tw + (hw * .93 - tw) * .45, belt + (top - belt) * .55], [tw, top - .055 * cab - .015], [tw * .55, top], [0, top + .012]];
    const n = C.length - 1;
    for (let j = 0; j <= NV; j++) { // B-spline door de controlepunten
      const v = j / NV * n, k = Math.min(n - 1, v | 0), t = v - k, P = q => q < 0 ? [-C[-q][0], C[-q][1]] : q > n ? [-C[2 * n - q][0], C[2 * n - q][1]] : C[q], [A, B, D, E] = [P(k - 1), P(k), P(k + 1), P(k + 2)], w = [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
      p.push([A[0] * w[0] + B[0] * w[1] + D[0] * w[2] + E[0] * w[3], A[1] * w[0] + B[1] * w[1] + D[1] * w[2] + E[1] * w[3], (u - .5) * s.L]); b.push([belt, u]);
    }
  }
  const pos = [], att = [], row = NV + 1; // beide helften
  for (const m of [1, -1]) { const o = m === 1 ? 0 : p.length; p.forEach((q, i) => { pos.push(q[0] * m, q[1], q[2]); att.push(...b[i]); }); for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = o + i * row + j, c = a + row; m === 1 ? idx.push(a, a + 1, c, a + 1, c + 1, c) : idx.push(a, c, a + 1, a + 1, c, c + 1); } }
  for (const [ring, f] of [[0, -1], [NU, 1]]) { const c = pos.length / 3; let y = 0; for (let j = 0; j <= NV; j++) y += p[ring * row + j][1]; pos.push(0, y / (NV + 1), (ring / NU - .5) * s.L + f * .03); att.push(...b[ring * row]); for (const m of [0, 1]) for (let j = 0; j < NV; j++) { const a = m * p.length + ring * row + j; (m === 0) === (f < 0) ? idx.push(c, a + 1, a) : idx.push(c, a, a + 1); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aB', new T.Float32BufferAttribute(att, 2)); g.setIndex(idx); g.computeVertexNormals();
  // naad in het midden gladstrijken
  const N = g.attributes.normal; for (let i = 0; i < p.length; i++) if (Math.abs(p[i][0]) < 1e-4) for (const k of [i, i + p.length]) { const l = Math.hypot(N.getY(k), N.getZ(k)) || 1; N.setXYZ(k, 0, N.getY(k) / l, N.getZ(k) / l); }
  return geos[id] = g;
}
export const envTex = { t: null, i: 1 };
const FRAG = `
 if(uTT>.5){ // zwart dak en bekleding
   if(vP.y>vB.x+.26&&vNo.y>.35){diffuseColor.rgb=vec3(.004);gDak=1.;}
   float bk=0.;for(int i=0;i<2;i++){vec2 d=vec2(vP.z-(i==0?-uWh.x:uWh.x),vP.y-uWh.y);vec2 q=abs(d);float r2=pow(pow(q.x,3.)+pow(max(d.y,0.),3.),1./3.);if(r2<uWh.y+.15&&abs(vNo.x)>.35)bk=1.;}if(vP.y<.42)bk=1.;if(vP.y<.36&&abs(vP.x)<uWh.z*.8)bk=1.;
   if(bk>.5)diffuseColor.rgb=vec3(.022,.023,.025);
   if(vB.y>.86&&vB.y<.9&&vP.y>vB.x+.03&&abs(vNo.x)>.6)diffuseColor.rgb=vec3(.012);
 }
 float U=vB.y, ay=vP.y-vB.x, ax=abs(vP.x), na=abs(vNo.x);
 for(int i=0;i<2;i++){vec2 d=vec2(vP.z-(i==0?-uWh.x:uWh.x),vP.y-uWh.y-.01); float r=length(d); if(r<uWh.y+.075&&ax>uWh.z*.62)discard; if(r<uWh.y+.1&&ax>uWh.z*.62)diffuseColor.rgb*=.35;}
 float inG=step(uG.x,U)*step(U,uG.y), glass=0.;
 float fw=fwidth(vP.y)+.002;
 if(inG>.5&&ay>.02){ float side=smoothstep(.66,.68,na), topp=1.-smoothstep(.47,.49,na); float f=(U-uG.x)/(uG.y-uG.x);
   side*=smoothstep(.02,.045,ay)*smoothstep(.1,.14,f)*(1.-smoothstep(.9,.93,f)); side*=1.-smoothstep(.012,.006,abs(f-uG.z))*.0; float pil=smoothstep(.022,.016,abs(f-uG.z));
   glass=max(side,topp*smoothstep(.03,.06,ay)); if(pil>.5&&side>.5){diffuseColor.rgb=vec3(.012);glass=0.;} }
 if(glass>.5){diffuseColor.rgb=vec3(.012,.016,.02);gGl=1.;}
 float side2=step(.8,na)*step(.3,vP.y)*(1.-step(.0,ay));
 float ln=0.; for(int i=0;i<3;i++){float z=(i==0?-.2:i==1?.13:.36)*uL*.5*1.15; ln=max(ln,1.-smoothstep(.004,.004+fwidth(vP.z)*1.2,abs(vP.z-z+(vP.y-.6)*.06)));} diffuseColor.rgb*=1.-ln*side2*.75;
 float hd=step(abs(vP.y-(vB.x-.13)),.014)*side2*step(min(abs(vP.z-uL*.06),abs(vP.z-uL*.195)),.1); diffuseColor.rgb*=1.-hd*.55;
 if(vP.y<.33-fw)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02),.92);
 if(U<.16&&vNo.y<.93){float y=uF; if(uTT>.5){y=.86;float ys=vP.y-.80;float kap=step(.36,ax)*step(abs(ys),.085);float rst=step(ax,.36)*step(abs(ys-.03),.045);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.015),max(kap,rst));
     float gl=step(.41,ax)*step(abs(ys-.058),.013)+step(.41,ax)*step(ax,.45)*step(abs(ys),.07)+step(ax,.3)*step(abs(ys-.03),.006);gl=min(gl,1.);float bol=smoothstep(.034,.028,length(vec2(ax-.545,ys+.012)))+smoothstep(.034,.028,length(vec2(ax-.65,ys+.012)));gEm+=vec3(1.,.97,.9)*(gl*(1.1+uLt*1.6)+bol*kap*(.12+uLt*4.));diffuseColor.rgb+=bol*kap*.3;
     if((uBl!=0.&&sign(vP.x)==sign(uBl)||uBl==2.)&&kap>.5&&abs(ys-.058)<.02)gEm=vec3(2.8,.95,.05);
     float gr=step(ax,.55)*step(abs(vP.y-.55),.075);if(gr>.5){diffuseColor.rgb=vec3(.012+.02*step(.5,fract(vP.y*42.))); }if(ax<.26&&abs(vP.y-.565)<.056){diffuseColor.rgb=vec3(.86,.85,.82);if(ax<.215&&abs(vP.y-.565)<.03&&fract(vP.x*13.)>.32)diffuseColor.rgb=vec3(.5,.06,.08);}if(abs(vP.y-.44)<.02&&ax<.6)diffuseColor.rgb=vec3(.42);}
   else{ float bar=smoothstep(.028,.02,abs(vP.y-y-ax*.07)); float a=bar*smoothstep(.34,.36,ax); float thin=smoothstep(.008,.004,abs(vP.y-y-ax*.07))*step(ax,.36); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.7,.75,.8),max(a,thin)); gEm+=vec3(1.,.97,.9)*(a*(.7+uLt*3.)+thin*(.15+uLt*.8));
   if(uBl!=0.&&ax>uWh.z*.72&&sign(vP.x)==sign(uBl)||uBl==2.&&ax>uWh.z*.72)if(abs(vP.y-y-ax*.07+.05)<.012)gEm+=vec3(2.6,.9,.05);
   {vec2 q=vec2(max(ax-.42,0.),vP.y-(y-.235));if(length(q)<.055)diffuseColor.rgb=vec3(.02);}}}
 if(uTT>.5&&U>.9&&vNo.y<.8){float y=.93;float ys=vP.y-y;float kap=step(.4,ax)*step(abs(ys),.1);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),max(kap,step(ax,.4)*step(abs(ys+.01),.05)));float l=step(.45,ax)*(step(abs(ys-.062),.018)+step(abs(ys+.045),.018))+step(.45,ax)*step(ax,.5)*step(abs(ys),.08);l=min(l,1.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.005,.01),l);gEm+=vec3(1.,.02,.03)*l*(.22+uLt*.9+uBr*2.8);float lt=step(ax,.17)*step(abs(ys+.01),.009);diffuseColor.rgb+=vec3(.5)*lt;
   if((uBl!=0.&&sign(vP.x)==sign(uBl)||uBl==2.)&&kap>.5&&abs(ys-.008)<.026&&ax>.52)gEm=vec3(2.6,.75,.03);
   if(ax<.27&&abs(vP.y-.66)<.058){diffuseColor.rgb=vec3(.85,.83,.78);gEm+=vec3(.12)*uLt;if(ax<.215&&abs(vP.y-.66)<.03&&fract(vP.x*13.)>.32)diffuseColor.rgb=vec3(.5,.06,.08);}if(vP.y<.5)diffuseColor.rgb=vec3(.022);if(vP.y<.5&&ax<.42&&abs(vP.y-.4)<.05)diffuseColor.rgb=vec3(.3);}
 else if(U>.9&&vNo.y<.8){float y=uR; float bar=smoothstep(.026,.02,abs(vP.y-y)); float dbl=smoothstep(.01,.006,abs(vP.y-y+.055))*step(.42,ax); float m=max(bar,dbl); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.005,.01),m); gEm+=vec3(1.,.02,.03)*m*(.18+uLt*.9+uBr*2.6);
   if((uBl!=0.&&sign(vP.x)==sign(uBl)||uBl==2.)&&ax>uWh.z*.6&&m>.5)gEm=vec3(2.6,.75,.03);
   if(ax<.27&&abs(vP.y-y+.2)<.055){diffuseColor.rgb=vec3(.85,.83,.78);gEm+=vec3(.12)*uLt; if(ax<.2&&abs(vP.y-y+.2)<.03&&fract(vP.x*14.)>.35)diffuseColor.rgb=vec3(.5,.06,.08);}
   if(vP.y<y-.36)diffuseColor.rgb=vec3(.03);}
`;
export function paint(type, color, hi, gedeeld) {
  const s = S[type], m = hi ? new T.MeshPhysicalMaterial({ color, metalness: .35, roughness: .38, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1 }) : new T.MeshStandardMaterial({ color, metalness: .3, roughness: .42 });
  const u = m.userData.u = { uWh: { value: new T.Vector3(s.whl, s.r, s.w) }, uG: { value: new T.Vector3(s.g0, s.g1, type === 'van' ? .95 : .49) }, uL: { value: s.L }, uF: { value: key(s.belt, .04) - .0 }, uR: { value: key(s.belt, .97) - .1 }, uLt: { value: 0 }, uBr: { value: 0 }, uBl: { value: 0 }, uTT: { value: s.bx ? 1 : 0 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute vec2 aB;varying vec2 vB;varying vec3 vP,vNo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=aB;vP=position;vNo=normal;');
    sh.fragmentShader = 'varying vec2 vB;varying vec3 vP,vNo;uniform vec3 uWh,uG;uniform float uL,uF,uR,uLt,uBr,uBl,uTT;vec3 gEm;float gGl,gDak;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\ngEm=vec3(0.);gGl=0.;gDak=0.;' + FRAG)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(roughness,.55,gDak),.06,gGl);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*(1.-gGl)*(1.-gDak);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-gDak*.86;\n#endif\nmaterial.specularColor*=1.-gDak*.75;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gEm;');
  };
  m.envMap = envTex.t; m.envMapIntensity = envTex.i;
  m.customProgramCacheKey = () => 'lak' + hi + (gedeeld || ''); return m;
}
let rim, tyre, rimGeo;
function wheel(r) {
  if (!rim) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#121315'; g.fillRect(0, 0, 256, 256); g.translate(128, 128);
    const bg = g.createRadialGradient(0, 0, 10, 0, 0, 100); bg.addColorStop(0, '#26282b'); bg.addColorStop(1, '#0c0d0e'); g.fillStyle = bg; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.fill(); g.strokeStyle = '#3c3f43'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 52, 0, 7); g.stroke();
    for (let i = 0; i < 5; i++) { g.save(); g.rotate(i * Math.PI * 2 / 5); for (const q of [1, -1]) { g.save(); g.scale(q, 1); g.fillStyle = '#b9bdc2'; g.beginPath(); g.moveTo(1, -20); g.lineTo(5, -58); g.lineTo(25, -95); g.lineTo(38, -90); g.lineTo(17, -52); g.lineTo(12, -16); g.fill(); g.fillStyle = '#5c6167'; g.beginPath(); g.moveTo(12, -16); g.lineTo(17, -52); g.lineTo(38, -90); g.lineTo(41, -88); g.lineTo(21, -50); g.lineTo(16, -14); g.fill(); g.restore(); } g.restore(); }
    g.strokeStyle = '#c4c8cc'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 98, 0, 7); g.stroke(); g.fillStyle = '#c9cdd1'; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fill(); g.fillStyle = '#1c1e20'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill();
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    rim = new T.MeshStandardMaterial({ map: t, roughness: .4, metalness: .4 }); tyre = new T.MeshStandardMaterial({ color: 0x121315, roughness: .9 }); rimGeo = new T.CylinderGeometry(1, 1, .24, 28); rimGeo.rotateZ(Math.PI / 2);
  }
  const m = new T.Mesh(rimGeo, [tyre, rim, rim]); m.scale.set(1, r, r); return m;
}
const dark = new T.MeshBasicMaterial({ color: 0x050506 }), box = new T.BoxGeometry(1, 1, 1);
const SH = () => shm ||= new T.ShaderMaterial({ depthWrite: false, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;vec4 mvPosition=modelViewMatrix*vec4(position,1.);' + LIFT + '}', fragmentShader: 'varying vec2 v;void main(){vec2 q=max(abs(v)-vec2(.5,.62),0.)/vec2(.5,.38);float a=1.-smoothstep(0.,1.,length(q));gl_FragColor=vec4(0.,0.,0.,a*a*.7);}' }); let shm;
export function makeCar(type, color, hi = false) {
  const g = new T.Group(); g.userData = { wheels: [], front: [] };
  const sh = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), SH()); sh.renderOrder = -10; sh.position.y = .01;
  if (type === 'truck') {
    const cab = new T.MeshStandardMaterial({ color, roughness: .5 }), tr = new T.MeshStandardMaterial({ color: 0xe9e9e6, roughness: .7 }), gl = new T.MeshStandardMaterial({ color: 0x0c1013, roughness: .1 }), red = new T.MeshBasicMaterial({ color: 0xaa0a10 });
    const add = (m, x, y, z, a, b, c) => { const q = new T.Mesh(box, m); q.position.set(x, y, z); q.scale.set(a, b, c); g.add(q); return q; };
    add(cab, 0, 1.75, -4.2, 2.4, 2.6, 2); add(gl, 0, 2.2, -5.21, 2.15, .95, .06); add(gl, 0, 2.25, -4.6, 2.43, .75, .9); add(tr, 0, 2.25, 1.1, 2.5, 2.9, 8.2); add(dark, 0, .75, .4, 2, .4, 9.5); for (const x of [-1, 1]) { add(red, x, .95, 5.22, .35, .16, .05); add(new T.MeshBasicMaterial({ color: 0xfff4dc }), x * .95, .85, -5.22, .34, .16, .05); }
    for (const z of [-4.2, 2.6, 3.8]) for (const x of [-1.08, 1.08]) { const w = wheel(.5); w.position.set(x, .5, z); g.add(w); g.userData.wheels.push(w); }
    sh.scale.set(4, 1, 13); g.add(sh); g.userData.u = { uBr: {}, uBl: {}, uLt: {} }; g.userData.red = red; return g;
  }
  const s = S[type], m = paint(type, color, hi), body = new T.Mesh(geo(type, hi), m); g.add(body); g.userData.u = m.userData.u; g.userData.mat = m;
  const inner = new T.Mesh(box, dark); inner.scale.set(s.w * 1.4, .38, s.L * .78); inner.position.y = .42; g.add(inner);
  for (const z of [-s.whl, s.whl]) for (const x of [-1, 1]) { const w = wheel(s.r), p = new T.Group(); p.position.set(x * (s.w - .155), s.r, z); p.add(w); g.add(p); g.userData.wheels.push(w); if (z < 0) g.userData.front.push(p); }
  if (hi) { const zw = new T.MeshStandardMaterial({ color: 0x0c0d0e, roughness: .5 });
    for (const x of [-1, 1]) { const k = new T.Mesh(new T.SphereGeometry(1, 20, 12), new T.MeshPhysicalMaterial({ color: 0x0d0e10, metalness: .2, roughness: .3, clearcoat: 1 })); k.scale.set(.13, .085, .09); k.position.set(x * (s.w + .08), 1.13, -s.L * .165); g.add(k); (g.userData.mir ||= []).push(k); const v = new T.Mesh(box, zw); v.scale.set(.14, .03, .05); v.position.set(x * (s.w - .03), 1.08, -s.L * .165); g.add(v);
      const r = new T.Mesh(box, zw); r.scale.set(.035, .035, 1.7); r.position.set(x * .6, 1.6, .35); g.add(r); for (const z of [-.45, 1.15]) { const p = new T.Mesh(box, zw); p.scale.set(.035, .07, .1); p.position.set(x * .6, 1.565, z); g.add(p); } }
    const a = new T.Mesh(new T.CylinderGeometry(.006, .01, .32, 6), zw); a.position.set(0, 1.71, 1.35); a.rotation.x = .5; g.add(a); const sp = new T.Mesh(box, zw); sp.scale.set(1.15, .035, .2); sp.position.set(0, 1.53, 1.72); sp.rotation.x = .12; g.add(sp); }
  sh.scale.set(s.w * 3.1, 1, s.L * 1.36); g.add(sh); g.userData.sh = sh; g.userData.body = body; return g;
}
// ---------- interieur van de eigen auto ----------
export function interieur(lak) {
  const g = new T.Group(), M = (c, r = .85, m = 0) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), zw = M(0x2b2f33), pad = M(0x3a3f44, .95), stof = M(0x6f706c, 1), al = M(0x9aa0a5, .35, .7), gl = M(0x050607, .15, .2);
  const st = document.createElement('canvas'); st.width = st.height = 64; { const q = st.getContext('2d'); q.fillStyle = '#8a8a86'; q.fillRect(0, 0, 64, 64); for (let y = 0; y < 64; y += 4) for (let x = 0; x < 64; x += 4) { const v = 110 + ((x * 7 + y * 13) % 5) * 12; q.fillStyle = `rgb(${v},${v},${v - 5})`; q.fillRect(x, y, 3, 3); } } const stt = new T.CanvasTexture(st); stt.wrapS = stt.wrapT = T.RepeatWrapping; stt.repeat.set(16, 2); stt.colorSpace = T.SRGBColorSpace; stof.map = stt;
  const rb = (w, h, d, r, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const s = new T.Shape(), a = w / 2 - r, b = h / 2 - r; s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2); const q = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -d / 2), o = new T.Mesh(q, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  rb(1.66, .1, .5, .045, pad, 0, .945, -.92, .05); rb(1.6, .035, .05, .015, al, 0, .872, -.655); rb(1.62, .13, .3, .05, stof, 0, .79, -.77, -.12); rb(1.6, .32, .3, .05, zw, 0, .57, -.82); // dashboard
  for (const x of [-.8, .8]) { rb(.1, .19, .08, .045, gl, x * .97, .87, -.66); rb(.045, .15, .03, .02, al, x * .97, .87, -.617); }
  rb(.3, .07, .04, .015, gl, 0, .725, -.62); for (let i = 0; i < 4; i++) rb(.27, .006, .02, .002, al, 0, .705 + i * .014, -.6);
  rb(.26, .34, .5, .04, zw, 0, .42, -.55); rb(.25, .06, .95, .025, pad, 0, .56, .1); // middenconsole
  // hoog en smal instrument achter het stuur
  const ic = document.createElement('canvas'); ic.width = 512; ic.height = 112; const it = new T.CanvasTexture(ic); it.colorSpace = T.SRGBColorSpace; rb(.52, .115, .04, .02, gl, -.38, 1.075, -.9, -.12); const ip = new T.Mesh(new T.PlaneGeometry(.47, .103), new T.MeshBasicMaterial({ map: it, toneMapped: false })); ip.position.set(-.38, 1.079, -.868); ip.rotation.x = -.12; g.add(ip);
  // centraal scherm
  const sc = document.createElement('canvas'); sc.width = 640; sc.height = 368; const tx = new T.CanvasTexture(sc); tx.colorSpace = T.SRGBColorSpace; rb(.4, .24, .022, .018, gl, .055, 1.05, -.61, -.1, -.1); const sp = new T.Mesh(new T.PlaneGeometry(.377, .217), new T.MeshBasicMaterial({ map: tx, toneMapped: false })); sp.position.set(.0535, 1.0515, -.5885); sp.rotation.set(-.1, -.1, 0); g.add(sp);
  // stuur: afgeplat, draait echt mee
  const sw = new T.Group(), kr = new T.CatmullRomCurve3(Array.from({ length: 28 }, (_, i) => { const a = i / 28 * 6.2832, c = Math.cos(a), s = Math.sin(a), n = 3.1, r = .182 / Math.pow(Math.abs(c) ** n + Math.abs(s * 1.07) ** n, 1 / n); return new T.Vector3(c * r, s * r, 0); }), true), leer = M(0x101214, .7); sw.add(new T.Mesh(new T.TubeGeometry(kr, 84, .0165, 12, true), leer));
  const hub = new T.Mesh(new T.CylinderGeometry(.058, .066, .035, 28).rotateX(Math.PI / 2), zw); hub.scale.y = .86; sw.add(hub); const golf = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[-.026, -.008], [-.012, -.008], [0, .009], [.012, -.008], [.026, -.008]].map(p => new T.Vector3(p[0], p[1], .019))), 24, .0024, 6), al); sw.add(golf); // Stroom-golfje, geen automerk
  for (const x of [-1, 1]) { const s = new T.Mesh(box, zw); s.scale.set(.115, .05, .02); s.position.set(x * .11, 0, 0); sw.add(s); const k = new T.Mesh(box, gl); k.scale.set(.05, .04, .008); k.position.set(x * .1, 0, .013); sw.add(k); const e = new T.Mesh(box, al); e.scale.set(.004, .046, .008); e.position.set(x * .13, 0, .013); sw.add(e); } { const s = new T.Mesh(box, zw); s.scale.set(.05, .12, .018); s.position.set(0, -.1, -.003); sw.add(s); }
  const kol = new T.Group(); kol.position.set(-.38, .9, -.5); kol.rotation.x = -.36; kol.add(sw); g.add(kol); { const c = new T.Mesh(new T.CylinderGeometry(.035, .05, .3, 12).rotateX(Math.PI / 2), zw); c.position.z = -.16; kol.add(c); for (const x of [-1, 1]) { const h = new T.Mesh(box, zw); h.scale.set(.13, .014, .018); h.position.set(x * .11, .03, -.06); h.rotation.z = x * .15; kol.add(h); } }
  // stijlen, dakhemel, deuren
  const balk = (a, b, r, m) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), o = new T.Mesh(new T.CylinderGeometry(r, r, A.distanceTo(B), 8), m); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); o.scale.z = .65; g.add(o); }, hemel = M(0xb9b7b0, 1);
  for (const x of [-1, 1]) { balk([x * .83, 1.0, -1.02], [x * .63, 1.52, -.42], .034, hemel); balk([x * .63, 1.53, -.44], [x * .63, 1.55, 1.2], .035, hemel); balk([x * .84, .98, .28], [x * .66, 1.54, .3], .055, pad); rb(.07, .34, 1.7, .03, zw, x * .86, .83, -.1); rb(.075, .05, 1.7, .02, stof, x * .845, 1.0, -.1); }
  balk([-.63, 1.53, -.43], [.63, 1.53, -.43], .035, hemel); const dk = new T.Mesh(new T.PlaneGeometry(1.4, 1.8), new T.MeshStandardMaterial({ color: 0x8d8c88, roughness: 1, side: T.DoubleSide })); dk.rotation.x = Math.PI / 2; dk.position.set(0, 1.565, .45); g.add(dk);
  rb(.24, .065, .02, .025, gl, .02, 1.455, -.5, .12, -.2); balk([.02, 1.49, -.5], [.02, 1.54, -.46], .012, zw);
  // eigen motorkap door de voorruit
  const body = geo('stad', 1), src = body.index.array, NV = 36, ix = []; const U = body.attributes.aB; for (let i = 0; i < src.length; i += 3) if (U.getY(src[i]) < .262 && U.getY(src[i + 1]) < .262 && U.getY(src[i + 2]) < .262) ix.push(src[i], src[i + 1], src[i + 2]); const hg = new T.BufferGeometry(); for (const k of ['position', 'normal', 'aB']) hg.setAttribute(k, body.attributes[k]); hg.setIndex(ix); const kap = new T.Mesh(hg, lak); g.add(kap);
  g.userData = { stuur: sw, scherm: sc, stex: tx, inst: ic, itex: it }; g.traverse(o => { if (o.material) o.renderOrder = 5; }); return g;
}
export function wielen4(t) { // vier wielen in één geometrie, voor geparkeerde auto's
  const s = S[t], L = []; const P = [], N = [], C = [], add = (g, k) => { const q = g.index ? g.toNonIndexed() : g; P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) C.push(...k); }; for (const z of [-s.whl, s.whl]) for (const x of [-1, 1]) { const X = x * (s.w - .125), o = x * .108; add(new T.CylinderGeometry(s.r, s.r, .21, 20).rotateZ(Math.PI / 2).translate(X, s.r, z), [.012, .012, .013]); add(new T.CylinderGeometry(s.r * .66, s.r * .66, .012, 20).rotateZ(Math.PI / 2).translate(X + o, s.r, z), [.1, .105, .11]); for (let k = 0; k < 5; k++) add(new T.BoxGeometry(.012, s.r * 1.2, s.r * .17).rotateX(k * Math.PI / 5).translate(X + o + x * .006, s.r, z), [.36, .37, .39]); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); return g;
}
export function platen() { const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d'); g.fillStyle = '#e9e7e1'; g.beginPath(); g.roundRect(0, 0, 512, 112, 14); g.fill(); g.strokeStyle = '#8f1d25'; g.lineWidth = 6; g.beginPath(); g.roundRect(6, 6, 500, 100, 10); g.stroke(); g.fillStyle = '#8f1d25'; g.font = '700 84px Figtree,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1-STR-024', 256, 60); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const m = new T.MeshLambertMaterial({ map: t, transparent: true }), a = new T.Mesh(new T.PlaneGeometry(.54, .118).rotateY(Math.PI), m), b = new T.Mesh(new T.PlaneGeometry(.54, .118), m); a.position.set(0, .565, -S.stad.L / 2 - .05); b.position.set(0, .66, S.stad.L / 2 + .045); return [a, b]; }
// ---------- kofferklep en motorkap die open kunnen ----------
export function kleppen(kleur) {
  const s = S.stad, strook = (P, w, off) => { const v = [], ix = []; P.forEach(([t, y], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dz = (b[0] - a[0]) * s.L, dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1; for (const x of [-1, -.96, .96, 1]) v.push(x * w, y - Math.abs(x) ** 8 * .035 + dz / l * off, (t - .5) * s.L - dy / l * off); if (i) for (let k = 0; k < 3; k++) { const q = (i - 1) * 4 + k; ix.push(q, q + 4, q + 1, q + 1, q + 4, q + 5); } }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const lak = new T.MeshStandardMaterial({ color: kleur, roughness: .3, metalness: .25, side: T.DoubleSide }), diep = new T.MeshStandardMaterial({ color: 0x121416, roughness: 1, side: T.DoubleSide }), uit = [];
  for (const [P, sch, w] of [[[[.9, 1.5], [.95, 1.2], [.985, 1.0], [.998, .8]], 0, .68], [[[.05, 1.0], [.12, 1.05], [.2, 1.08], [.25, 1.1]], 3, .66]]) { const g = new T.Group(), h = P[sch], hz = (h[0] - .5) * s.L, hy = h[1]; g.position.set(0, hy, hz); const d = new T.Mesh(strook(P, w, .012).translate(0, -hy, -hz), diep), k = new T.Mesh(strook(P, w, .03).translate(0, -hy, -hz), lak); k.castShadow = true; g.add(d, k); g.userData = { k, lak }; g.visible = false; uit.push(g); }
  return uit;
}
