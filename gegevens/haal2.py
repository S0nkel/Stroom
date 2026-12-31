import json,time,urllib.request,urllib.parse
bb='49.45,2.5,51.55,6.45'
for n,t in [('tank',f'nwr[amenity=fuel]({bb});out center tags;')]:
    for a in range(6):
        try:
            r=urllib.request.Request('https://overpass.private.coffee/api/interpreter',data=urllib.parse.urlencode({'data':'[out:json][timeout:120];'+t}).encode(),headers={'User-Agent':'stroom-map-build/1.0'})
            d=urllib.request.urlopen(r,timeout=200).read(); j=json.loads(d); open(f'/home/user/data/raw/{n}.json','wb').write(d); print(n,len(j['elements'])); break
        except Exception as e: print(str(e)[:90]); time.sleep(10)
