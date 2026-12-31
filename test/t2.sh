. /home/user/stroom/test/multi.sh
run g 1440 860 22 "$D __.layout('rijden');__.pilot(true);1" 22 &
run h 1440 860 22 "$NN __.cfg.beeld='scherm';__.licht();__.pilot(true);1" 22 &
run i 1440 860 22 "$D __.layout('rijden');W.orbit.a=2.4;W.orbit.e=-.08;W.orbit.t=99;1" 6 &
wait
