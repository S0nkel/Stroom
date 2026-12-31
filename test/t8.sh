. /home/user/stroom/test/multi.sh
run x1 1440 860 6 "$D __.teleport(3.7215,51.0535,'Gent');__.layout('rijden');setTimeout(()=>__.pilot(true),20000);1" 46 &
run x2 1440 860 20 "$NN __.cfg.beeld='scherm';__.licht();__.goTo([4.3413,50.8949],'Atomium').then(()=>setTimeout(()=>__.pilot(true),1500));1" 34 &
wait
