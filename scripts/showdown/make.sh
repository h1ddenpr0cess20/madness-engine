#!/bin/bash
# The showdown from start to finish: make.sh <folder> <font> [python with bpy]. What is there already is not made again.
set -e
here=$(cd "$(dirname "$0")" && pwd) out=$1 font=$2 python=${3:-python3} parts=${PARTS:-3}
node "$here/render.mjs" "$out" --workers "${WORKERS:-4}"
for i in $(seq 0 $((parts - 1))); do "$python" "$here/post.py" "$out" --font "$font" --part "$i/$parts" & done
wait
"$python" "$here/score.py" "$out/film.json" "$out/score.wav"
ffmpeg -y -framerate 24 -i "$out/final/%04d.jpg" -i "$out/score.wav" -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -c:a aac -b:a 256k -movflags +faststart -shortest "$out/showdown.mp4"
