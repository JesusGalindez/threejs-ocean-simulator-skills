#!/bin/bash
# Pruebas físicas de la simulación local (ángulo de Kelvin, longitud de onda
# transversal, anillos y dependencia de los fps). Uso: ./mide-fluido.sh [html]
cd "$(dirname "$0")"
python3 -c "
import json; e=json.load(open('escenas-fluido.json')); e[0]['antes']=open('mide-fluido.js').read()
json.dump(e,open('/tmp/escenas-fluido-listas.json','w'))"
node safari-sonda.mjs /tmp/escenas-fluido-listas.json "${1:-}" fluido
