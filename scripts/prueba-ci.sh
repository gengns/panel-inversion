#!/usr/bin/env bash
# Pasa una prueba de navegador en el workflow: bash scripts/prueba-ci.sh cartera
# Si falla, deja en el resumen de la ejecución el nombre de cada comprobación que ha fallado.
set -uo pipefail
cd "$(dirname "$0")/.."
f="$1-prueba.mjs"; salida=$(mktemp)
timeout 150 node "scripts/$f" >"$salida" 2>&1; r=$?
cat "$salida"
[ $r -eq 0 ] && { echo "✅ \`$f\`: $(tail -1 "$salida")" >>"${GITHUB_STEP_SUMMARY:-/dev/null}"; exit 0; }
[ $r -eq 124 ] && echo "FALLO  $f: ha pasado de 150 segundos" >>"$salida"
grep -q '^FALLO' "$salida" || sed -i '1i FALLO  la prueba se ha parado antes de terminar:' "$salida"
{ echo "### ❌ No se publica: falla \`$f\`"; echo '```'; if grep -q 'se ha parado antes' "$salida"; then tail -20 "$salida"; else grep '^FALLO' "$salida" | cut -c1-400; fi; echo '```'; } >>"${GITHUB_STEP_SUMMARY:-/dev/null}"
echo "::error title=No se publica: falla $f::$(grep -m1 '^FALLO' "$salida" | cut -c1-300)"
exit 1
