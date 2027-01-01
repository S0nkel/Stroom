# maakt huizen.bin: echte grondplannen rond Beersel met soort: python3 huizen.py <map> huizen.bin
import sys,json,glob,math,struct,gzip,collections
D=sys.argv[1]; n=2**14; X0,X1,Y0,Y1=8384,8390,5499,5505; S={}
for f in glob.glob(D+'/h_*.json'):
    for e in json.load(open(f))['elements']: S[e['type'],e['id']]=e
K={'house':1,'detached':1,'semidetached_house':1,'terrace':1,'residential':1,'bungalow':1,'farm':1,'shed':2,'garage':3,'garages':3,'carport':4,'roof':4,'apartments':5,'industrial':6,'warehouse':6,'farm_auxiliary':7,'barn':7,'stable':7,'greenhouse':8,'church':9,'chapel':9,'retail':10,'commercial':10,'supermarket':10,'office':11,'school':11,'hospital':11,'civic':11}
rec=collections.defaultdict(list); c=collections.Counter()
for e in S.values():
    t=e['tags']; b=t.get('building')
    if b in('no','construction','ruins') or t.get('location')=='underground': continue
    G=[e['geometry']] if 'geometry' in e else [m['geometry'] for m in e.get('members',[]) if m.get('role')=='outer' and 'geometry' in m]
    for g in G:
        p=[((q['lon']+180)/360*n,(1-math.asinh(math.tan(math.radians(q['lat'])))/math.pi)/2*n) for q in g]
        if len(p)<4 or p[0]!=p[-1]: continue
        p=p[:-1]; cx=sum(a for a,_ in p)/len(p); cy=sum(a for _,a in p)/len(p); tx,ty=int(cx),int(cy)
        if not(X0<=tx<=X1 and Y0<=ty<=Y1): continue
        q=[(round((a-tx)*16384),round((b2-ty)*16384)) for a,b2 in p]; r=[]
        for i,v in enumerate(q):
            a,w=q[i-1],q[(i+1)%len(q)]; l=math.hypot(w[0]-a[0],w[1]-a[1]) or 1
            if v!=a and abs((v[0]-a[0])*(w[1]-a[1])-(v[1]-a[1])*(w[0]-a[0]))/l>1.6: r.append(v)
        if len(r)<3 or len(r)>250: continue
        try: lv=int(float(t.get('building:levels',0)))
        except: lv=0
        k=K.get(b,0); c[k]+=1; rec[tx,ty].append(struct.pack('<BBB',k,min(lv,40),len(r))+b''.join(struct.pack('<hh',max(-32000,min(32000,a)),max(-32000,min(32000,b2))) for a,b2 in r))
o=struct.pack('<H',len(rec))
for (x,y),l in sorted(rec.items()): b=b''.join(l); o+=struct.pack('<HHI',x,y,len(b))
for _,l in sorted(rec.items()): o+=b''.join(l)
z=gzip.compress(o,9); open(sys.argv[2],'wb').write(z); print(len(rec),'tegels',dict(c),len(z)//1024,'kB')
