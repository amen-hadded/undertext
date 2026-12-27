#!/bin/sh
# Runs the engine on a whole set in several light processes:  sh measure/run_set.sh C:/.../bouclier-data test 6
D=$1; W=$2; N=${3:-6}; H=$(dirname "$0"); mkdir -p "$D/out"; rm -f "$D/out/$W"-*.json; i=0
while [ $i -lt $N ]; do
  ls "$D/$W"/*.png | awk "NR%$N==$i" | xargs node "$H/run.mjs" --json "$D/out/$W-$i.json" > /dev/null & i=$((i+1))
done; wait
