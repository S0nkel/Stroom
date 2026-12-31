. /home/user/stroom/test/multi.sh
timeout 100 node ui2.cjs &
run r 1440 860 6 "$D __.teleport(4.5535,50.9075);(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms));while(__.R.tiles.size<9)await w(300);let b=null;for(const t of __.R.tiles.values())for(const e of t.edges)if(e.cls==='motorway'&&!e.ramp&&e.one===1){const d=Math.hypot(e.a.x-S.x,e.a.z-S.z);if(!b||d<b.d)b={d,e}}if(b){S.x=b.e.a.x;S.z=b.e.a.z;S.h=b.e.h;S.v=30;S.gear='D';W.snap=true;__.V.cars.length=0;await w(500);__.pilot(true)}})();1" 55 &
wait
