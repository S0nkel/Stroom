O=/tmp/claude-0/s/445207567874/scratchpad; cd /home/user/stroom/test
D="__.cfg.licht='dag';__.cfg.weer='droog';S.cloud=.3;S.wet=false;__.licht();"; NN="__.cfg.licht='nacht';__.cfg.weer='droog';__.licht();"
run(){ timeout 110 node shot.cjs $O/$1.png "${@:2}" 2>&1 | grep -v -e GPU -e 429 | sed "s/^/$1: /"; }
