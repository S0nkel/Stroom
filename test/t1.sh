. /home/user/stroom/test/multi.sh
run d 1440 860 30 "$D __.goTo([4.4,51.2172],'Antwerpen');setTimeout(()=>__.pilot(true),4000);1" 40 &
run e 1440 860 6 "$NN __.teleport(3.7215,51.0535,'Gent');__.layout('rijden');setTimeout(()=>__.pilot(true),22000);1" 45 &
run f 390 844 30 "$D __.pilot(true);1" 20 1 &
wait
