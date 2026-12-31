. /home/user/stroom/test/multi.sh
(timeout 105 node dbg.cjs | cut -c1-1500) &
(timeout 105 node rit.cjs 4.3594 50.8424 4.4 50.86 Brussel 60) &
run m 390 844 18 "$D __.cfg.beeld='echt';__.licht();__.goTo([4.4,50.86],'Schaarbeek');setTimeout(()=>__.pilot(true),3000);1" 22 1 &
wait
