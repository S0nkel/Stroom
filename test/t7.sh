. /home/user/stroom/test/multi.sh
timeout 105 node ui.cjs &
run r 1440 860 14 "$D (async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms));while(!window.K||S.snap)await w(300);await __.goTo([4.7085,50.8805],'Leuven');const r=__.rt;let i=r.pts.findIndex(p=>p.d>r.len*.62);const p=r.pts[i],q=r.pts[i+1];S.x=p.x;S.z=p.z;S.h=Math.atan2(q.x-p.x,-(q.z-p.z));r.i=i+1;r.d=p.d;r.re=1e9;W.snap=true;__.V.cars.length=0;await w(26000);S.gear='D';S.v=30;__.pilot(true)})();1" 52 &
wait
