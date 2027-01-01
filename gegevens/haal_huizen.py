# haalt alle gebouwen rond Beersel op uit OpenStreetMap: python3 haal_huizen.py <map>
import sys,json,subprocess,os,math
from concurrent.futures import ThreadPoolExecutor as P
D=sys.argv[1]; n=2**14
T=lambda lon,lat:(int((lon+180)/360*n),int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n))
LL=lambda x,y:(x/n*360-180,math.degrees(math.atan(math.sinh(math.pi*(1-2*y/n)))))
x0,y0=T(4.235,50.795); x1,y1=T(4.365,50.715); print(x0,x1,y0,y1)
H=['overpass.private.coffee','overpass-api.de','overpass.kumi.systems']
def g(q):
    x,k=q; f=f'{D}/h_{x}_{k}.json'
    if os.path.exists(f): return 1
    w,b=LL(x,k+2)[0],LL(x,k+2)[1]; e,t=LL(x+2,k); s=f'{b},{w},{t},{e}'
    for i in range(6):
        subprocess.run(['curl','-sS','-m','55','-A','Mozilla/5.0','--data-urlencode',f'data=[out:json][timeout:50];(way[building]({s});relation[building]({s}););out tags geom;','-o',f+'.t',f'https://{H[i%3]}/api/interpreter'],stderr=subprocess.DEVNULL)
        try: json.load(open(f+'.t'))['elements']; os.rename(f+'.t',f); return 1
        except Exception: pass
    return 0
L=[(x,y) for x in range(x0,x1+1,2) for y in range(y0,y1+1,2)]
with P(3) as p: print(sum(p.map(g,L)),'van',len(L))
