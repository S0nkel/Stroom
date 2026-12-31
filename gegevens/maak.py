# Verpakt de OSM-gegevens tot één klein bestand voor de app.
import json,glob,math,struct,gzip,collections,os,sys
N=2**14
def T(lon,lat):
    s=math.sin(math.radians(lat)); return (lon+180)/360*N,(0.5-math.log((1+s)/(1-s))/(4*math.pi))*N
TILE=40075016.686*math.cos(math.radians(50.5))/N
rec=collections.defaultdict(list); seen=set(); C=collections.Counter()
def pt(t,lon,lat,v=0,dd=None):
    x,y=T(lon,lat); tx,ty=int(x),int(y); k=(t,int(x*65536),int(y*65536))
    if k in seen: return
    seen.add(k); C[t]+=1; rec[tx,ty].append(struct.pack('<BHHB',t,int((x-tx)*65536),int((y-ty)*65536),max(0,min(255,int(v)))))
for f in glob.glob('raw/punt*.json'):
    for e in json.load(open(f))['elements']:
        t=e.get('tags',{}); h=t.get('highway')
        if h=='traffic_signals': pt(1,e['lon'],e['lat'],{'forward':1,'backward':2}.get(t.get('traffic_signals:direction'),0))
        elif h=='stop': pt(2,e['lon'],e['lat'])
        elif h=='give_way': pt(3,e['lon'],e['lat'])
        elif h=='crossing' and (t.get('crossing') in ('marked','zebra','uncontrolled','traffic_signals') or 'crossing_ref' in t or t.get('crossing:markings') not in (None,'no')) and t.get('crossing:markings')!='no': pt(4,e['lon'],e['lat'])
ways={}
for f in glob.glob('raw/weg*.json'):
    for w in json.load(open(f))['elements']: ways[w['id']]=w
rd=[]
for w in ways.values():
    t=w['tags']; g=[(p['lon'],p['lat']) for p in w.get('geometry',[]) if p]
    if len(g)<2: continue
    if t.get('junction') in('roundabout','circular'): rd.append(g); continue
    ms=t.get('maxspeed',''); ms={'BE:urban':'50','BE:rural':'70','BE:motorway':'120','BE:zone30':'30','BE-VLG:rural':'70','BE-WAL:rural':'90','BE-BRU:urban':'30'}.get(ms,ms)
    try: ln=min(7,int(t.get('lanes','0')))
    except: ln=0
    ms=ms if ms.isdigit() and 5<=int(ms)<=130 else '0'
    if ms!='0' or ln:
        P=[T(*q) for q in g]; L=[0]
        for a,b in zip(P,P[1:]): L.append(L[-1]+math.hypot(b[0]-a[0],b[1]-a[1])*TILE)
        n=max(1,round(L[-1]/260))
        for i in range(n):
            d=(i+.5)*L[-1]/n; k=next(k for k in range(1,len(L)) if L[k]>=d-1e-6); u=(d-L[k-1])/((L[k]-L[k-1]) or 1)
            pt(9,g[k-1][0]+(g[k][0]-g[k-1][0])*u,g[k-1][1]+(g[k][1]-g[k-1][1])*u,int(ms)//5|ln<<5)
# rotondes: stukken met gedeelde eindpunten samennemen
par=list(range(len(rd)))
def fi(a):
    while par[a]!=a: par[a]=par[par[a]]; a=par[a]
    return a
E={}
for i,g in enumerate(rd):
    for q in g:
        if q in E: par[fi(i)]=fi(E[q])
        else: E[q]=i
gr=collections.defaultdict(list)
for i,g in enumerate(rd): gr[fi(i)]+=g
for g in gr.values():
    P=[T(*q) for q in set(g)]; x0,x1=min(p[0] for p in P),max(p[0] for p in P); y0,y1=min(p[1] for p in P),max(p[1] for p in P); r=(x1-x0+y1-y0)/4*TILE
    if r<3 or r>62 or abs((x1-x0)-(y1-y0))*TILE>r*.9: continue
    lons=[q[0] for q in g]; lats=[q[1] for q in g]; pt(8,(min(lons)+max(lons))/2,(min(lats)+max(lats))/2,r*4)
j=json.load(open('raw/flits.json')); NN={e['id']:e for e in j['elements'] if e['type']=='node'}
def XZ(e): x,y=T(e['lon'],e['lat']); return [round(x*TILE,1),round(y*TILE,1)]
def inB(e): return 2.5<e['lon']<6.45 and 49.45<e['lat']<51.52
traj=[]; cam={}
for r in j['elements']:
    if r['type']!='relation': continue
    t=r['tags']; k=t.get('enforcement',''); ms=t.get('maxspeed','0'); ms=int(ms) if ms.isdigit() else 0; m=[(q['role'],NN[q['ref']]) for q in r['members'] if q['type']=='node' and q['ref'] in NN]
    if not m or not inB(m[0][1]): continue
    if k=='average_speed':
        fr=[n for ro,n in m if ro=='from'] ; to=[n for ro,n in m if ro=='to']; dv=[n for ro,n in m if ro=='device'] or [n for _,n in m]
        d=lambda a,b: math.dist(XZ(a),XZ(b)); far=max(((d(a,b),i,k2) for i,a in enumerate([n for _,n in m]) for k2,b in enumerate([n for _,n in m])),default=(0,0,0)); al=[n for _,n in m]
        if far[0]<150: continue
        a,b=al[far[1]],al[far[2]]
        if fr and d(fr[0],a)>d(fr[0],b): a,b=b,a
        q=XZ(a)+XZ(b)
        if any((math.dist(q[:2],o['p'][:2])<70 and math.dist(q[2:],o['p'][2:])<70) or (math.dist(q[:2],o['p'][2:])<70 and math.dist(q[2:],o['p'][:2])<70) for o in traj): continue
        traj.append({'p':q,'v':ms or 70,'n':t.get('name','Trajectcontrole')})
    else:
        for ro,n in m:
            if ro=='device': cam[n['id']]=XZ(n)+[ms, 2 if 'traffic_signals' in k and 'maxspeed' not in k else 1]
for n in NN.values():
    if n.get('tags',{}).get('highway')=='speed_camera' and n['id'] not in cam and inB(n):
        ms=n['tags'].get('maxspeed','0'); cam[n['id']]=XZ(n)+[int(ms) if ms.isdigit() else 0,1]
tank=[]
if os.path.exists('raw/tank.json'):
    for e in json.load(open('raw/tank.json'))['elements']:
        c=e.get('center',e)
        if inB(c): tank.append(XZ(c))
np=0
for f in glob.glob('raw/park*.json'):
    for w in json.load(open(f))['elements']:
        if ('p',w['id']) in seen: continue
        seen.add(('p',w['id'])); g=[T(q['lon'],q['lat']) for q in w.get('geometry',[]) if q]
        if len(g)<4 or g[0]!=g[-1]: continue
        g=g[:-1]; A=abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(g,g[1:]+g[:1])))/2*TILE*TILE
        if A<350 or A>90000: continue
        if len(g)>24: st=len(g)/24; g=[g[int(i*st)] for i in range(24)]
        cx=sum(p[0] for p in g)/len(g); cy=sum(p[1] for p in g)/len(g); tx,ty=int(cx),int(cy); b=struct.pack('<BB',12,len(g))
        for p in g: b+=struct.pack('<HH',max(0,min(65535,int((p[0]-tx+1)/3*65536))),max(0,min(65535,int((p[1]-ty+1)/3*65536))))
        rec[tx,ty].append(b); np+=1
idx=b'';pay=[];o=0
for (x,y),l in sorted(rec.items()): b=b''.join(l); idx+=struct.pack('<HHII',x,y,o,len(b)); pay.append(b); o+=len(b)
js=json.dumps({'traj':traj,'cam':[v for v in cam.values()],'tank':tank},separators=(',',':')).encode()
out=struct.pack('<II',len(rec),len(js))+idx+b''.join(pay)+js; z=gzip.compress(out,9)
open(sys.argv[1] if len(sys.argv)>1 else 'belgie.bin','wb').write(z); print(dict(C),'parkings',np,'traject',len(traj),'flits',len(cam),'tank',len(tank),'ruw',len(out)//1024,'kB, verpakt',len(z)//1024,'kB')
