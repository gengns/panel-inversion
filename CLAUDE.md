# Instrucciones para Claude en este repositorio

Página estática sin paso de compilación. Para probar: `python3 -m http.server 8000` en la raíz.

## Reglas

- Todo en español de España, en lenguaje llano. Formato numérico español (1.234,5).
- No es asesoramiento financiero: no escribas recomendaciones de compra o venta ni quites el aviso de la cabecera.
- Los supuestos (`data/supuestos.json`, `data/reparto.json`) son inventados y deben seguir presentándose como supuestos, nunca como previsiones.
- Cada dato real nuevo lleva su fuente y su fecha en el propio archivo de datos. No inventes cifras de mercado: si no hay fuente, no entra.
- Los enlaces de `noticias.json` deben empezar por `https://`.
- No añadas datos personales de nadie (posiciones reales, órdenes, nombres).
- Los valores de los datos se pintan con `textContent`, nunca con `innerHTML`.

## Arquitectura

- `motor.js` define `dash` (datos, cálculos, dibujos) y un sustituto de `claude.use('db')` que guarda en `localStorage`. Carga `data/*.json` y después `app.js`.
- `app.js` registra cálculos con `dash.calc` y dibujos con `dash.draw(nombre, fn)`. Cada elemento con `data-draw="nombre"` en `index.html` lo pinta su dibujo. El texto fijo vive en `index.html`; lo que depende de datos lo escribe el dibujo.
- Los siete bloques de la cartera están en `BLOQUES` (`app.js`), en las filas `.p27-blk` de `index.html` y en los `bloque_id` de `data/supuestos.json`: si añades o quitas uno, cambia los tres sitios.
- Los cinco escenarios están en `ESCS` (`app.js`), en la cabecera de la tabla `#t-heat` y en `data/supuestos.json`.
- Las claves de `data/mercado.json` que usan las alarmas están en el desplegable `#al-ind`.

## Forma de trabajar

- Los cambios van directos a `main`: enseña el diff en local, espera el «vale» del propietario y entonces haz commit y push. Sin ramas ni pull requests salvo que los pida.
- Antes de subir, `git pull --rebase`: el workflow guarda noticias en `main` cada 30 minutos.
- «Deshaz el último cambio» significa `git revert` y push, sin reescribir el historial. Se refiere al último cambio del propietario, no a los commits «Actualiza las noticias».
- Si añades un archivo a la raíz que la página necesite, añádelo también a la lista que copian `.github/workflows/noticias.yml` y `.gitlab-ci.yml`.

## Antes de enseñar un cambio

- `node --check app.js motor.js`
- Abre la página en local y comprueba las cuatro pestañas, mover el plazo y guardar y borrar una cartera.
