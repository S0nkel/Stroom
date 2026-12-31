// Materialen: grond met luchtfoto, asfalt, stoepen, gevels, bomen. Alles met diepte, zodat hellingen en bruggen kloppen.
import * as T from 'three';
export const NO = 'float h2(vec2 q){vec3 p=fract(vec3(q.xyx)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}float n2(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}\n';
// schuift een vlak in diepte iets naar de camera, zonder dat het beeld verandert
export const LIFT = 'float lL=length(mvPosition.xyz);mvPosition.xyz*=1.-(.02+lL*.0065)/lL;gl_Position=projectionMatrix*mvPosition;';
export const U = { flat: { value: 0 }, night: { value: 0 }, wet: { value: 0 }, time: { value: 0 }, top: { value: new T.Color() }, hor: { value: new T.Color() }, FC: {} };
export function grond(kaart) {
  const m = new T.MeshLambertMaterial({ color: 0xffffff }); m.userData.map = { value: kaart }; const FC = U.FC.land ||= { value: new T.Color() };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uG: m.userData.map, uFlat: U.flat, uFC: FC, uTime: U.time, uTop: U.top, uHor: U.hor, uWet: U.wet, uFoto: m.userData.foto });
    s.vertexShader = 'attribute vec2 aU;varying vec2 vU,vQ;varying vec3 vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvU=aU;vQ=position.xz;vWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec2 vU,vQ;varying vec3 vWp;uniform sampler2D uG;uniform float uFlat,uTime,uWet,uFoto;uniform vec3 uFC,uTop,uHor;float gWa;\n' + NO + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {vec4 g=texture2D(uG,vU);if(g.a<.27)discard;gWa=smoothstep(.86,.62,g.a);vec3 c=g.rgb/max(g.a,.5);float d=length(vWp-cameraPosition),nr=1.-smoothstep(12.,70.,d),md=1.-smoothstep(60.,420.,d);float lum=dot(c,vec3(.3,.6,.1));
      c=mix(vec3(lum),c,.92);c=mix(c,pow(c,vec3(.94))*.9,uFoto);vec4 g3=textureLod(uG,vU,3.2);vec3 c3=g3.rgb/max(g3.a,.5);float l3=dot(c3,vec3(.3,.6,.1));float gr=smoothstep(-.02,.10,(c3.g-c3.r*.93)/max(l3,.02))*smoothstep(.29,.44,(c3.g-c3.b)/max(l3,.02));float br=(1.-gr)*smoothstep(.12,.4,(c3.r-c3.b)/max(l3,.02));
      float near=(1.-smoothstep(45.,240.,d));{float v1=n2(vQ*.16),v2=n2(vQ*.55+9.);vec3 gras=mix(vec3(.062,.098,.026),vec3(.125,.150,.048),v1*.7+v2*.3);vec3 aarde=mix(vec3(.19,.145,.095),vec3(.27,.22,.15),v2);vec3 steen_=vec3(.235,.228,.212)*(.86+.28*v2);float kt=step(.5,n2(vQ*.021+4.));vec2 tg=kt>.5?vQ/.6:vQ/vec2(.22,.11);tg.x+=.5*mod(floor(tg.y),2.);vec2 tf=fract(tg);float vo=max(smoothstep(.06,.0,min(tf.x,1.-tf.x)),smoothstep(.08,.0,min(tf.y,1.-tf.y)))*(1.-smoothstep(9.,30.,d));steen_*=(1.-vo*.35)*(.93+.14*h2(floor(tg))*(1.-smoothstep(12.,45.,d)));vec3 nb=mix(steen_,aarde,br);nb=mix(nb,gras,gr);nb*=mix(1.,clamp(.45+l3*2.6,.7,1.35),.5);c=mix(c,nb,near*(uFoto>.5?.9:.55));}
      float a=n2(vQ*1.7)*.5+n2(vQ*5.3)*.3+n2(vQ*13.)*.2,b=n2(vQ*vec2(31.,37.))*.55+n2(vQ*71.)*.45;c*=1.+(a-.5)*.34*md+(b-.5)*mix(.28,.75,gr)*nr;c=mix(c,c*mix(vec3(1.),vec3(.86,1.06,.72),n2(vQ*.7)),gr*.4*md);diffuseColor.rgb=c*(1.-uWet*.25);}`)
      .replace('#include <opaque_fragment>', `if(gWa>.02){vec3 V=normalize(vWp-cameraPosition);float d=length(vWp-cameraPosition),k=1.-smoothstep(20.,300.,d);vec2 q=vWp.xz;vec3 N=normalize(vec3((n2(q*.9+uTime*.35)-n2(q*.9+vec2(1.3,.4)-uTime*.3))*.13*k+.02*(n2(q*3.+uTime)-.5)*k,1.,(n2(q*.8-uTime*.3)-n2(q*.8+vec2(.3,1.4)))*.13*k));vec3 R=reflect(V,N);vec3 sky=mix(uHor,uTop,clamp(R.y*1.3,0.,1.));float fr=.06+.94*pow(1.-max(dot(-V,N),0.),4.);vec3 wc=mix(vec3(.035,.06,.05)*(.4+dot(uHor,vec3(.33))),sky*.9,clamp(fr,0.,.9));outgoingLight=mix(outgoingLight,wc,gWa);}
      if(uFlat>.5)outgoingLight=uFC*(gWa>.5?.93:1.);\n#include <opaque_fragment>`); };
  m.userData.foto = { value: 0 }; m.customProgramCacheKey = () => 'grond'; return m;
}
export function lint(k, order, code, extra = {}) { // gelaagd vlak op de grond
  const m = new T.MeshLambertMaterial({ vertexColors: true, depthWrite: false, side: T.DoubleSide, ...extra }); m.userData.order = order; const FC = U.FC[k] ||= { value: new T.Color() };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uFlat: U.flat, uFC: FC, uWet: U.wet, uTop: U.top, uHor: U.hor }); s.vertexShader = 'varying vec2 vW;varying vec3 vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position.xz;vWp=(modelMatrix*vec4(position,1.)).xyz;').replace('#include <project_vertex>', '#include <project_vertex>\n' + LIFT);
    s.fragmentShader = 'varying vec2 vW;varying vec3 vWp;uniform float uFlat,uWet;uniform vec3 uFC,uTop,uHor;\n' + NO + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{float fw=max(fwidth(vW.x),fwidth(vW.y)),dc=length(vWp-cameraPosition);' + code + '}').replace('#include <opaque_fragment>', (k === 'surf' ? 'if(uWet>.5){vec3 V=normalize(vWp-cameraPosition);float p=smoothstep(.45,.75,n2(vW*.35)*.7+n2(vW*1.9)*.3);vec3 R=reflect(V,vec3(0.,1.,0.));outgoingLight=mix(outgoingLight*.55,mix(uHor,uTop,clamp(R.y,0.,1.)),(.1+.5*p)*pow(1.-max(-V.y,0.),3.));}' : '') + 'if(uFlat>.5)outgoingLight=uFC;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'l' + k; return m;
}
export const ASFALT = 'float nr=1.-smoothstep(8.,45.,dc);float g=n2(vW*46.)*.5+n2(vW*97.)*.5;float s=step(.86,h2(floor(vW*70.)));float b=n2(vW*.21)*.55+n2(vW*1.1)*.45;float patch_=smoothstep(.70,.705,n2(floor(vW*.16)*3.7+.5));float cr=smoothstep(.012,.0,abs(n2(vW*vec2(.31,.33)+n2(vW*3.1)*.22)-.5))*step(.66,n2(vW*.045))*(1.-smoothstep(18.,50.,dc))*.55;diffuseColor.rgb*=(.84+.3*b)*(1.+(g-.5)*.5*nr+s*.22*nr)*(1.-cr*.38);';
export const BERM = 'float nr=1.-smoothstep(10.,60.,dc);diffuseColor.rgb*=(.8+.4*n2(vW*.8))*(1.+(n2(vW*31.)-.5)*.7*nr);';
export function vast() { // stoepranden, tegels, beton, gras op taluds, staal
  const m = new T.MeshLambertMaterial({ vertexColors: true }); const FC = U.FC.sol ||= { value: new T.Color() };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uFlat: U.flat, uFC: FC, uWet: U.wet, uNight: U.night }); s.vertexShader = 'varying vec3 vQ,vNq,vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position;vNq=normal;vWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vQ,vNq,vWp;uniform float uFlat,uWet,uNight;uniform vec3 uFC;float gL;\n' + NO + s.fragmentShader.replace('#include <color_fragment>', `gL=0.;{float k=floor(vColor.a*255.+.5),dc=length(vWp-cameraPosition),nr=1.-smoothstep(10.,55.,dc);diffuseColor.rgb*=vColor.rgb;vec2 q=abs(vNq.y)>.6?vQ.xz:vec2(vQ.x+vQ.z,vQ.y);
      if(k==1.){vec2 t=q/.3;t.x+=.5*mod(floor(t.y),2.);vec2 f=fract(t);float l=max(smoothstep(.05,.0,min(f.x,1.-f.x)),smoothstep(.05,.0,min(f.y,1.-f.y)));diffuseColor.rgb*=mix(1.,(.84+.3*h2(floor(t)))*(1.-l*.42),nr)*(.84+.28*n2(q*.35))*(1.+(n2(q*40.)-.5)*.2*nr);}
      else if(k==2.){diffuseColor.rgb*=(.66+.6*n2(q*1.3))*(1.+(n2(q*vec2(33.,29.))-.5)*.9*nr);}
      else if(k==4.){gL=1.;}
      else if(k==0.){float j=abs(vNq.y)<.3?smoothstep(.012,.0,abs(fract(vQ.y/1.2)-.5)*1.2)*.25*nr:smoothstep(.02,.0,abs(fract((vQ.x+vQ.z)*.7)-.5))*.35*nr;diffuseColor.rgb*=(.8+.32*n2(q*vec2(1.1,.45)))*(1.-j)*(1.+(n2(q*23.)-.5)*.16*nr);}diffuseColor.rgb*=1.-uWet*.22;}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(1.,.93,.78)*gL*.9;').replace('#include <opaque_fragment>', 'if(uFlat>.5)outgoingLight=uFC;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'vast'; return m;
}
export function gevel(map, foto) {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uG: map, uFoto: foto, uNight: U.night, uTop: U.top, uHor: U.hor });
    s.vertexShader = 'attribute vec4 aW;attribute vec2 aS;varying vec4 vA;varying vec2 vS;varying vec3 vQ,vNq,vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=aW;vS=aS;vQ=position;vNq=normal;vWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = `varying vec4 vA;varying vec2 vS;varying vec3 vQ,vNq,vWp;uniform sampler2D uG;uniform float uNight,uFoto;uniform vec3 uTop,uHor;vec3 gE;float gGl;vec3 gGc;\n${NO}
      float bx(vec2 q,vec2 lo,vec2 hi,float w){vec2 a=smoothstep(lo-w,lo+w,q)*(1.-smoothstep(hi-w,hi+w,q));return a.x*a.y;}
      vec3 steen(vec3 b,vec2 m,float sd,float fw){float k=fract(sd*.377);float nr=1.-clamp(fw*9.,0.,1.);
        if(k<.66){vec2 q=vec2(m.x/.215,m.y/.072);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q),i=floor(q);float mo=max(1.-smoothstep(.0,.055,f.x),1.-smoothstep(.0,.15,f.y));vec3 c=b*mix(1.,.72+.52*h2(i+sd),nr);c=mix(c,vec3(.42,.4,.37),mo*.72*nr);return mix(c,mix(b,vec3(.42,.4,.37),.16),1.-nr)*(.86+.24*n2(m*.55+sd));}
        vec3 p=k<.9?mix(b,vec3(.72,.7,.65),.72):b*.9;return p*(.86+.2*n2(m*.5+sd)+.08*(n2(m*17.)-.5)*nr)*(1.-.18*smoothstep(1.2,.0,m.y)*n2(m*vec2(2.,.6)));}
      ` + s.fragmentShader.replace('#include <color_fragment>', `gE=vec3(0.);gGl=0.;gGc=vec3(0.);{vec3 b=vColor.rgb;vec2 m=vA.xy;float t=floor(vS.y+.5),sd=floor(vS.x+.5),fw=max(length(vec2(dFdx(m.x),dFdy(m.x))),length(vec2(dFdx(m.y),dFdy(m.y))))*.7;vec3 c=b;
        if(t==7.){vec2 q=vec2(m.x/.24,m.y/.32);float nr=1.-clamp(fw*5.,0.,1.);q.x+=.5*mod(floor(q.y),2.)*step(.5,fract(sd*.21));vec2 f=fract(q);vec3 ph=textureLod(uG,vA.zw/${1555.8.toFixed(1)},2.).rgb;b=mix(b,ph*1.05,.5*uFoto);float sh=(.62+.5*f.y)*(.8+.35*sin(f.x*3.1416));c=b*mix(1.,sh*(.8+.4*h2(floor(q))),nr)*(.82+.3*n2(m*.4+sd));c*=1.-.25*smoothstep(.55,.8,n2(m*.9+sd*3.));}
        else if(t==9.){vec3 ph=texture2D(uG,vQ.xz/${1555.8.toFixed(1)}).rgb;c=mix(b*(.8+.3*n2(vQ.xz*.6)),ph*1.05+.012,uFoto*.9);}
        else if(t==0.){c=b;}
        else if(t==6.){c=steen(b,m,sd,fw);}
        else if(t==8.){c=b*.9;vec2 q=m-vec2(vA.z*.5,vQ.y);if(vA.z>1.8){float w=bx(vec2(m.x,m.y),vec2(.22,vA.w-1.45),vec2(vA.z-.22,vA.w-.2),fw);c=mix(c,vec3(.03,.04,.05),w);gGl=w;}}
        else {float L=vA.z,Hh=vA.w,nb,nf;vec2 lo,hi;
          if(t<4.){nf=max(1.,floor(Hh/2.75));nb=max(1.,floor(L/(2.5+fract(sd*.31))));}else if(t==4.){nf=max(1.,floor(Hh/3.15));nb=max(1.,floor(L/1.7));}else{nf=1.;nb=max(1.,floor(L/6.));}
          float bw=L/nb,fh=Hh/nf;vec2 id=floor(vec2(m.x/bw,m.y/fh)),q=vec2(m.x-id.x*bw,m.y-id.y*fh);float r=h2(id+sd*1.7),r2=h2(id.yx*3.1+sd);
          if(t<4.){c=steen(b,m,sd,fw);float dk=step(.55,fract(sd*.713));vec3 kz=mix(vec3(.74,.73,.7),vec3(.045,.05,.055),dk);vec3 bs=vec3(.17,.18,.185);
            if(m.y<.42)c=mix(c,bs*(.8+.4*n2(m*3.)),smoothstep(.42+fw,.42-fw,m.y));float klein=step(L,1.7);
            float deur=step(1.5,t)*(1.-step(.5,id.y))*(1.-step(.5,abs(id.x-floor(fract(sd*.571)*nb))));float garage=step(1.5,t)*(1.-step(2.5,t))*step(.68,fract(sd*.291))*(1.-step(.5,id.y))*(1.-step(.5,abs(id.x-floor(fract(sd*.571+.5)*nb))))*step(2.5,bw)*(1.-deur);
            if(t==3.&&id.y<.5&&m.y>0.){float w=bx(q,vec2(.0,.35),vec2(bw,min(2.65,fh-.35)),fw);c=mix(c,kz*.8+.02,bx(q,vec2(-1.),vec2(bw+1.,fh-.02),fw));float ru=bx(vec2(mod(m.x,1.5),q.y),vec2(.05,.4),vec2(1.45,min(2.6,fh-.42)),fw);c=mix(c,mix(vec3(.05),vec3(.25,.2,.14),h2(floor(vec2(m.x*2.,q.y*3.))+sd)*.5),ru);gGl=ru*.8;gE=vec3(1.,.82,.55)*ru*uNight*(.35+.5*h2(floor(m*vec2(1.7,2.3))+sd));float bo=bx(q,vec2(-1.,fh-.4),vec2(bw+1.,fh-.08),fw);vec3 bc=.5+.5*cos(6.28*(fract(sd*.17)+vec3(0.,.33,.67)));c=mix(c,mix(vec3(dot(bc,vec3(.33))),bc,.45)*.42,bo);gE+=bc*bo*uNight*.22;}
            else if(garage>.5&&m.y>0.){float w=bx(q,vec2(bw*.5-1.2,-1.),vec2(bw*.5+1.2,2.15),fw);vec3 gc=mix(vec3(.6),vec3(.07,.08,.09),step(.5,r));c=mix(c,gc*(.82+.22*step(.12,fract(q.y*2.2))),w);}
            else if(deur>.5&&m.y>0.){float ww=.5,cx=bw*.5;float o=bx(q,vec2(cx-ww-.09,-1.),vec2(cx+ww+.09,2.6),fw),w=bx(q,vec2(cx-ww,-1.),vec2(cx+ww,2.12),fw),bl=bx(q,vec2(cx-ww,2.2),vec2(cx+ww,2.5),fw);vec3 dc=mix(vec3(.09,.05,.03),mix(vec3(.03,.06,.09),vec3(.35,.33,.3),step(.7,r)),step(.35,r));c=mix(c,kz,o);c=mix(c,dc*(.85+.3*step(.5,fract(q.x*3.))),w);float rg=bx(q,vec2(cx-.24,1.1),vec2(cx+.24,1.85),fw);c=mix(c,vec3(.03),max(rg,bl));gGl=max(rg,bl)*.8;gE=vec3(1.,.7,.4)*(rg+bl)*uNight*.5*step(r2,.5);}
            else if(m.y>0.&&(t>1.5||r2<.5||L>11.)&&klein<.5){float ww=min(bw*.5-.36,.4+.55*fract(sd*.83))*(r2>.8?.75:1.),cx=bw*.5,y0=.72+.2*fract(sd*.37),y1=min(2.35,fh-.3);if(t>1.5&&r>.7&&id.y<.5)y0=.45;lo=vec2(cx-ww,y0);hi=vec2(cx+ww,y1);
              float lt=bx(q,lo-vec2(.12,-(y1-y0)),hi+vec2(.12,.2),fw);c=mix(c,c*(.7+.4*step(.25,fract(m.x/.075))),lt*(1.-clamp(fw*9.,0.,1.)));float si=bx(q,vec2(lo.x-.07,lo.y-.09),vec2(hi.x+.07,lo.y),fw);c=mix(c,bs*1.5,si);c*=1.-.3*bx(q,vec2(lo.x-.07,lo.y-.2),vec2(hi.x+.07,lo.y-.09),fw+.02);
              float o=bx(q,lo,hi,fw);c=mix(c,kz,o);float gi=bx(q,lo+.075,hi-.075,fw);if(ww>.55)gi*=1.-bx(q,vec2(cx-.035,0.),vec2(cx+.035,9.),fw);if(r2>.45)gi*=1.-bx(q,vec2(0.,y1-.46),vec2(9.,y1-.4),fw);
              float gd=smoothstep(.1,.0,abs(q.x-cx)-ww*mix(.35,.95,r))*.0+step(.62,r)*step(ww*.45,abs(q.x-cx))+step(r,.22)*step(q.y,y0+.55);vec3 bi=mix(vec3(.025,.03,.035),vec3(.4,.39,.36),clamp(gd,0.,1.)*.75);c=mix(c,bi,gi);gGl=gi*mix(1.,.6,clamp(gd,0.,1.));float sch=bx(q,vec2(lo.x,hi.y-.17),hi,fw)+bx(q,lo,vec2(lo.x+.07,hi.y),fw);c*=1.-.55*clamp(sch,0.,1.);float aan=step(r,.38);gE=mix(vec3(1.,.56,.22),vec3(1.,.76,.45),r2)*gi*aan*uNight*(.35+.6*r2);}
          }else if(t==4.){float st=fract(sd*.61);vec2 mg=st<.35?vec2(.06,.1):st<.7?vec2(.28,.75):vec2(.02,1.0);float w=bx(q,vec2(mg.x,mg.y),vec2(bw-mg.x,fh-.38),fw);c=b*(.82+.24*n2(m*.35+sd))*(1.-.12*smoothstep(.05,.0,abs(q.y-.02)));vec3 gl=mix(vec3(.03,.04,.05),vec3(.32,.31,.28),step(.7,r)*.6);float fr=w-bx(q,vec2(mg.x+.06,mg.y+.06),vec2(bw-mg.x-.06,fh-.44),fw);c=mix(c,gl,w);c=mix(c,vec3(.09),clamp(fr,0.,1.));gGl=clamp(w-fr,0.,1.);gE=mix(vec3(1.,.72,.4),vec3(.85,.93,1.),step(.6,fract(sd*.9)))*gGl*step(r,.3)*uNight*(.3+.5*r2);}
          else {float rb=.5+.5*sin(m.x*21.);float nr=1.-clamp(fw*5.,0.,1.);c=b*mix(1.,.78+.3*rb,nr)*(.85+.22*n2(m*.25+sd));c=mix(c,vec3(.24,.245,.25),smoothstep(.7+fw,.7-fw,m.y));if(r>.62&&bw>5.){float p=bx(q,vec2(bw*.5-1.9,-2.),vec2(bw*.5+1.9,4.),fw);c=mix(c,vec3(.5,.52,.53)*(.8+.25*step(.12,fract(q.y*1.9))),p);}else{float w=bx(q,vec2(.8,Hh-2.),vec2(bw-.8,Hh-1.),fw);c=mix(c,vec3(.05,.06,.07),w);gGl=w;}}
        }
        diffuseColor.rgb=c;if(gGl>.01){vec3 V=normalize(vWp-cameraPosition),R=reflect(V,normalize(vNq));vec3 sky=mix(uHor,uTop,clamp(R.y*1.4,0.,1.))*(.75+.35*n2(R.xz*3.+R.y*5.));if(R.y<.03)sky=mix(sky,uHor*.32,smoothstep(.03,-.05,R.y));float f=.12+.7*pow(1.-abs(dot(V,normalize(vNq))),3.);gGc=sky*f;}}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE*1.2+gGc*gGl;'); };
  m.customProgramCacheKey = () => 'gevel'; return m;
}
// ---------- bomen ----------
export function blad() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.scale(2, 2); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 114 * (.78 + .22 * Math.sin(a * 5 + 1)), x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, l = 34 + r() * 46 + (i / 1500) * 14; g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = `rgb(${l * (.8 + r() * .25) | 0},${l * 1.02 | 0},${l * (.55 + r() * .2) | 0})`; g.beginPath(); g.ellipse(0, 0, 2.2 + r() * 3.4, 1.3 + r() * 1.7, 0, 0, 7); g.fill(); g.restore(); }
  const t = new T.CanvasTexture(c); t.premultiplyAlpha = true; t.anisotropy = 4; return t;
}
export function boomGeo(naald, ver) {
  const p = [], n = [], u = [], c = []; let s = naald ? 5 : 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 9; i++) r();
  const tri = (P, N, UV, k) => { for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...P[i]); n.push(...N[i]); u.push(...UV[i]); c.push(k, k, k); } };
  const H = naald ? 1.2 : 2.3; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, b = (i + 1) / 6 * 6.283, q = (w, R, y) => [Math.cos(w) * R, y, Math.sin(w) * R]; if (!ver) tri([q(a, .17, 0), q(b, .17, 0), q(b, .1, H + 1), q(a, .1, H + 1)], [q(a, 1, 0), q(b, 1, 0), q(b, 1, 0), q(a, 1, 0)], [[-1, 0], [-1, 0], [-1, 1], [-1, 1]], 1); }
  const kaart = (x, y, z, sz, cy, k) => { const a = r() * 6.283, e = (r() - .5) * 1.5, X = [Math.cos(a), 0, Math.sin(a)], Y = [-Math.sin(a) * Math.sin(e), Math.cos(e), Math.cos(a) * Math.sin(e)], P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (X[0] * i + Y[0] * j) * sz, y + (X[1] * i + Y[1] * j) * sz, z + (X[2] * i + Y[2] * j) * sz]), N = P.map(q => { const v = [q[0], (q[1] - cy) * .8 + .7, q[2]], l = Math.hypot(...v) || 1; return v.map(w => w / l); }); tri(P, N, [[0, 0], [1, 0], [1, 1], [0, 1]], k); };
  if (naald) for (let i = 0; i < (ver ? 5 : 20); i++) { const t = i / (ver ? 5 : 20), y = 1.4 + t * 7.2, R = (1 - t) * 1.7, a = i * 2.4; kaart(Math.cos(a) * R * .7, y, Math.sin(a) * R * .7, .55 + (1 - t) * (ver ? 1.7 : 1.05), 3, .34 + t * .3); }
  else for (let i = 0; i < (ver ? 6 : 30); i++) { const t = (i + .5) / (ver ? 6 : 30), ph = Math.acos(1 - 2 * t), a = i * 2.39996, R = ver ? 1.0 : 1.35 + r() * .75, y = 4.4 - Math.cos(ph) * R * 1.05; kaart(Math.sin(ph) * Math.cos(a) * R, y, Math.sin(ph) * Math.sin(a) * R, ver ? 1.9 : .85 + r() * .5, 4.2, .5 + (y - 2.6) * .15); }
  const g = new T.BufferGeometry(); for (const [k, a, z] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, z)); return g;
}
export function boomStof(tex) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, map: tex, alphaTest: .42 });
  m.onBeforeCompile = s => { s.uniforms.uTime = U.time; s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat wa=sin(uTime*1.3+instanceMatrix[3].x*.7+position.y*.6)*.02*max(0.,position.y-1.5);transformed.xz+=wa;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'if(vViewPosition.z<4.2)discard;if(vMapUv.x<-.5){diffuseColor=vec4(.12,.095,.07,1.);}else{vec4 tx=texture2D(map,vMapUv);tx.rgb/=max(tx.a,.04);tx.a*=1.+fwidth(vMapUv.x)*22.;diffuseColor*=vec4(tx.rgb*tx.rgb*3.2,tx.a);}').replace('#include <color_fragment>', 'if(vMapUv.x>-.5)diffuseColor.rgb*=vColor.rgb;').replace('faceDirection = gl_FrontFacing ? 1.0 : - 1.0', 'faceDirection = 1.0').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); };
  m.customProgramCacheKey = () => 'boom'; return m;
}
