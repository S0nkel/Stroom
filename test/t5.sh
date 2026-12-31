. /home/user/stroom/test/multi.sh
timeout 110 node ui.cjs &
run o 1440 860 8 "$D __.teleport(4.5535,50.9075);__.cfg.druk=30;setTimeout(()=>__.pilot(true),16000);1" 50 &
run q 1440 860 8 "$D __.teleport(5.4565,50.3525,'Durbuy');document.querySelector('[data-a=sat]').click();setTimeout(()=>{__.cam();__.pilot(true)},22000);1" 45 &
wait
