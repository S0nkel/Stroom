. /home/user/stroom/test/multi.sh
run j 1440 860 20 "$NN __.layout('rijden');__.pilot(true);1" 24 &
run k 1440 860 20 "$D __.cfg.beeld='scherm';__.licht();__.pilot(true);__.panel('nav');1" 24 &
(cd /home/user/stroom/test; timeout 112 node rit.cjs 4.4185 51.2175 4.700 50.879 Antwerpen-Leuven 70) &
wait
