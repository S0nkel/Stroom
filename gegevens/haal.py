# Haalt OSM-gegevens van België in blokken op, één vraag tegelijk, met pauze ertussen.
import json,os,time,urllib.request,urllib.parse
H=['https://overpass.private.coffee/api/interpreter','https://overpass.kumi.systems/api/interpreter']
B=[]
for i in range(8):
    for j in range(5):
        w,s=2.5+i*.5,49.45+j*.42
        # blokken die volledig buiten België vallen overslaan
        if (s+.42<50.0 and w+.5<5.0) or (s+.42<50.3 and w+.5<4.0) or (s+.42<50.72 and w+.5<3.05): continue
        B.append((round(s,3),round(w,3),round(s+.42,3),round(w+.5,3)))
print(len(B),'blokken',flush=True)
def q(t,n,k):
    f=f'raw/{n}.json'
    if os.path.exists(f): return
    for a in range(14):
        try:
            r=urllib.request.Request(H[(k+a)%2],data=urllib.parse.urlencode({'data':t}).encode(),headers={'User-Agent':'stroom-map-build/1.0'})
            d=urllib.request.urlopen(r,timeout=240).read(); j=json.loads(d)
            if j.get('remark'): raise Exception(j['remark'][:80])
            open(f,'wb').write(d); print(n,len(j['elements']),len(d)//1024,'kB',flush=True); time.sleep(2); return
        except Exception as e: print(n,'opnieuw',str(e)[:90],flush=True); time.sleep(4+4*a)
    print(n,'MISLUKT',flush=True)
bb='49.45,2.5,51.55,6.45'
q(f'[out:json][timeout:50][maxsize:200000000];(node[highway=speed_camera]({bb});rel[type=enforcement]({bb}););out body;node(r);out skel;','flits',0)
for k,b in enumerate(B):
    s=','.join(map(str,b))
    q(f'[out:json][timeout:50][maxsize:200000000];node[highway~"^(traffic_signals|stop|give_way|crossing|motorway_junction)$"]({s});out body qt;',f'punt{k}',k)
    q(f'[out:json][timeout:50][maxsize:200000000];(way[highway~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$"]({s});way[highway][junction~"roundabout|circular"]({s}););out tags geom qt;',f'weg{k}',k)
print('KLAAR',flush=True)
