#!/bin/sh
# Runs collect.mjs over a set in several light processes:  sh measure/collect.sh C:/.../bouclier-data train 6
D=$1; W=$2; N=${3:-6}; mkdir -p "$D/cand"; rm -f "$D/cand/$W"-*.json; i=0
while [ $i -lt $N ]; do node "$(dirname "$0")/collect.mjs" "$D/$W" $i $N "$D/cand/$W-$i.json" & i=$((i+1)); done; wait
