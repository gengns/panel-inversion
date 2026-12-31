#!/usr/bin/env bash
# Huella de lo que publica la página, sin los datos que escriben solas las lecturas programadas.
# El workflow la guarda cuando pasan las pruebas de navegador: una lectura programada solo publica si la huella es la misma.
# Si una lectura escribe un archivo de datos nuevo, hay que añadirlo aquí.
set -euo pipefail
cd "$(dirname "$0")/.."
git ls-files -s -- index.html favicon.svg app.js motor.js base.css estilo.css data i18n vendor \
  ':!data/noticias.json' ':!data/en/noticias.json' ':!data/archivo.json' ':!data/en/archivo.json' ':!data/lectura.json' \
  ':!data/mercado.json' ':!data/en/mercado.json' ':!data/tension.json' ':!data/termometro.json' ':!data/termo-historia.json' ':!data/seguimiento.json' ':!data/bolsa.json' ':!data/curva.json' ':!data/informes.json' | sha256sum | cut -c1-40
