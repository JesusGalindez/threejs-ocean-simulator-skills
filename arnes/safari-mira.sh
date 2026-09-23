#!/bin/bash
# Sirve el ORIGINAL sin modificar y lo abre en Safari (GPU real). Uso: safari-mira.sh [segundos]
PORT=8903
DIR="/Users/albertogalindez/Documents/Simulacion del Mar"
cd "$DIR" || exit 1
python3 -m http.server $PORT >/dev/null 2>&1 &
SRV=$!
sleep 1
open -a Safari "http://127.0.0.1:$PORT/oceano-fft-threejs.html"
echo "servidor pid $SRV, esperando ${1:-40} s..."
sleep "${1:-40}"
osascript -e 'tell application "Safari" to activate'
sleep 1
screencapture -x /tmp/oceano-safari-manual.png
echo "captura en /tmp/oceano-safari-manual.png"
kill $SRV
