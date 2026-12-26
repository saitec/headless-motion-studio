#!/bin/bash
# packages/render/sheet.sh <object> '<shots json array>' [samples] ['"extra":json'] [name] : quick contact sheet of several shots, W/H/OUT from env
cd "$(dirname "$0")/../.." ; export NODE_PATH=$(npm root -g); O=$1; T=${5:-$1}; D=${OUT:-out}; mkdir -p "$D"
timeout ${TO:-118} node packages/render/shot.mjs $O "$D/$T.jpg" "{\"samples\":${3:-6},\"w\":${W:-540},\"h\":${H:-960},\"shots\":$2${4:+,$4}}" 2>&1 | cut -c1-900
n=$(node -p "JSON.parse(process.argv[1]).length" "$2"); [ $n -gt 1 ] && ffmpeg -loglevel error -y $(for i in $(seq 0 $((n-1))); do echo -i "$D/${T}_$i.jpg"; done) -filter_complex hstack=$n "$D/$T.jpg"; true
