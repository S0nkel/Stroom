import os,time
src=open('/home/user/data/haal.py').read().split("bb='49.45")[0]; exec(src)
while 'KLAAR' not in open('haal.log').read(): time.sleep(5)
for k,b in enumerate(B):
    s=','.join(map(str,b)); q(f'[out:json][timeout:50][maxsize:200000000];way[amenity=parking][parking!~"underground|multi-storey|rooftop"][access!~"private|no"]({s});out tags geom qt;',f'park{k}',k)
print('KLAAR3',flush=True)
