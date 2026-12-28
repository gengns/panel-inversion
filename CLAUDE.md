# Instrucciones para Claude en este repositorio

Página estática sin paso de compilación. Para probar: `python3 -m http.server 8000` en la raíz.

## Reglas

- Todo texto nuevo se añade en español e inglés a la vez, en lenguaje llano. Español de España (1.234,5 €; 23 dic 2026) e inglés de EE. UU. (€1,234.5; Dec 23, 2026). README y documentación, en español.
- `node scripts/idiomas.mjs` tiene que pasar: falla si falta una clave, un dato en un idioma o hay texto escrito en el código. El workflow lo ejecuta antes de publicar.
- Los titulares automáticos no se traducen; «Análisis» sí, a mano.
- No es asesoramiento financiero: no escribas recomendaciones de compra o venta ni quites el aviso de la cabecera.
- Los supuestos (`data/supuestos.json`, `data/escenarios.json`, `data/reparto.json`) son inventados y deben seguir presentándose como supuestos («assumptions» en inglés), nunca como previsiones.
- Cada dato real nuevo lleva su fuente y su fecha en el propio archivo de datos. No inventes cifras de mercado: si no hay fuente, no entra.
- Los textos de `data/` no copian cifras de `mercado.json`: usan `{id}` (`{us10y}`, `{brent}`…), que la página cambia por el valor actual.
- Los enlaces de `noticias.json` deben empezar por `https://`.
- Mientras se use `data/jst.json` (CC BY-NC-SA 4.0), la web no puede tener uso comercial: ni publicidad, ni cobros, ni enlaces de afiliado. No quites su cita ni su licencia.
- No añadas datos personales de nadie (posiciones reales, órdenes, nombres).
- Los valores de los datos se pintan con `textContent`, nunca con `innerHTML`.

## Arquitectura

- Los textos están en `i18n/es.json` e `i18n/en.json`. En `index.html` se ponen con `data-i18n`, `data-i18n-aria` y `data-i18n-placeholder`; `{1}`, `{2}` son los elementos hijos en orden. En `app.js`, con `T('clave', {valores})`.
- Los datos en inglés están en `data/en/`, con los mismos ids, campos y números. Los de `COMPARTIDOS` (`motor.js`) valen para los dos. Los códigos (`tipo`, `postura`, `perfil`…) no se traducen: su texto está en `i18n/`.
- `motor.js` elige el idioma (`?lang=`, elección guardada, navegador) y define `dash` (datos, cálculos, dibujos) y un sustituto de `claude.use('db')` que guarda en `localStorage`. Carga `data/*.json` y después `app.js`.
- `app.js` registra cálculos con `dash.calc` y dibujos con `dash.draw(nombre, fn)`. Cada elemento con `data-draw="nombre"` en `index.html` lo pinta su dibujo. Lo que depende de datos lo escribe el dibujo.
- El catálogo de activos está en `data/activos.json` (y `data/en/`), con sus rentabilidades en `data/supuestos.json` (`bloque_id`): añadir uno es solo editar esos archivos. Su `icono` es un dibujo propio de `data/iconos.json`, sin logotipos. Los grupos están en `GRUPOS` (`app.js`), en `grupo.*` de `i18n/` y en los colores `--grupo-*` de `base.css`.
- `state.pesos` tiene solo los activos de la cartera y suma siempre 100 en puntos enteros, o está vacío: cámbialo con `mueveActivo`, `anadeActivo`, `quitaActivo` o `ponReparto` (`app.js`). Su último parámetro dice qué cartera cambian: la de la página (`state`, por defecto) o la copia de la partida (`state.juego.mesa`).
- «Comparar carteras» (`comp*`, en `app.js`): hasta cuatro guardadas, con el plazo y el importe de la página. Siempre en el orden en que se guardaron: no las ordenes por resultado ni destaques ninguna. Cada una tiene su color `--cartera-1` a `--cartera-4` (`base.css`), distinto de los de grupo, y su trazo. «Típico» es el escenario del medio de los cinco.
- «Modo partida» (`juego*`, en `app.js`): se juega con una copia y nunca cambia la cartera de la página. `state.juego` guarda solo el punto de partida, el escenario y los cambios de reparto; las cifras se calculan con los supuestos exactos, sin azar, y «sin tocar nada» tiene que dar lo mismo que «Mi cartera». El escenario no se enseña hasta el final, salvo si se eligió a mano. Sin puntos, premios ni frases que juzguen, y las referencias del final, en color neutro y sin ▲▼. El aviso `juego.aviso` se queda siempre a la vista. «Abandonar» y, con la partida a medias, «Salir del modo partida» (siempre a la vista, arriba) piden confirmación. Titulares: `juego.tit.<escenario>.1` a `.5` y `.largo` (del año 6 en adelante); no nombran el escenario ni llevan cifras, y si cambian los supuestos hay que comprobar que siguen siendo ciertos, con y sin inflación.
- «Comparar partidas» (`part*`, en `app.js`): cada partida se guarda al terminar en `partidas` (navegador), hasta `MAX_PARTIDAS` (20); al llegar al tope se elige cuál quitar, nunca se borra una sola. El resultado queda congelado, con y sin inflación: no lo recalcules. Si con los supuestos actuales daría otra cifra, lleva la marca `part.antes` y su frase. Hasta cuatro en el gráfico, en el orden en que se jugaron: sin ordenar por resultado ni destacar ninguna, y con cifras en color neutro. Con importes distintos, el gráfico va a base 100, con aviso; la tabla, siempre en euros. «Repetir» usa la misma cartera, plazo e importe, y un escenario al azar.
- «Restablecer» borra también las partidas guardadas: si hay alguna, pide confirmación diciendo cuántas se pierden y que las carteras se quedan; si no hay, no pregunta.
- Acciones de «Mi cartera» (`accion`, en `app.js`): la que no se puede usar no se esconde; se ve desactivada (`aria-disabled`) y dice qué falta.
- Los activos propios se guardan en el navegador (`propios`) y siempre se muestran como estimación del usuario.
- Los cinco escenarios están en `ESCS` (`app.js`), en la cabecera de la tabla `#t-heat`, en las claves `esc.*` y `escnota.*` de `i18n/`, en `data/supuestos.json` y en `data/escenarios.json` (su inflación). Se ajustaron el 28 dic 2026 mirando el histórico: el aviso `escnota.ajuste` se queda siempre a la vista.
- `data/historico.json` lo escribe `scripts/historico.mjs`, a mano y una vez al año. Solo guarda resultados calculados: las series de French no se suben nunca, porque no deja redistribuirlas. Cada cifra está dos veces: descontada la inflación y, en los campos `sin_`, sin descontar (el peor periodo puede ser otro).
- «Descontar la inflación» (`state.real`) manda en «Mi cartera», el plazo y el gráfico «Histórico»; las correlaciones no cambian. Toda cifra en euros de un escenario pasa por `real(v, años, escenario)` una sola vez y lleva cerca `moneda()` («euros de hoy» o «euros sin descontar»). Los textos que cambian son `data-nota="clave"`, con `clave.hoy` y `clave.sin`. Cada escenario lleva su inflación (`data/escenarios.json`), que se presenta siempre como supuesto; el peor y el mejor se eligen después de descontarla, no antes. Valor inicial: `REAL_INICIAL`.
- «Abanico del pasado» (`abanico*`, en `app.js`): describe los periodos que caben en el tramo elegido. No lo llames nunca predicción, pronóstico ni previsión, no quites sus dos avisos fijos, no lo conectes con «Mi cartera» ni sugieras repartos con él. Solo usa los años de `comprobado`, no se dibuja con menos de tres periodos sin solaparse y las series de precios no lo llevan.
- El mismo script escribe `data/series.json` y `data/jst.json`, las series del gráfico «Histórico» (`graf*`, en `app.js`): en euros y a base 100, nunca como precios. French no entra en el gráfico. En `jst.json`, `medias` son los años con precios medios (se marcan en el gráfico y no se quita la marca) y `comprobado`, los que encajan con cierres; salen de `REVISADO` (script). Un valor `null` es un hueco y corta la línea: no lo interpoles. El tramo visible (`state.graf.desde` y `hasta`, y los de `state.cor`) son siempre años enteros, para que las series mensuales y las anuales partan del mismo diciembre; `conZoom` (`app.js`) pone ratón, rueda, dedos y teclado a los dos gráficos. Los países están en `PAISES` (script) y `pais.*` (`i18n/`).
- Series del gráfico (`trazadas`, en `app.js`): con «Base 100 al inicio del tramo visible», todas valen 100 en la primera fecha en que todas las elegidas tienen dato (`comun`) y se dibujan desde ahí; las ocultas también cuentan. Si se ve cada una desde su inicio, el aviso de que no son comparables se queda a la vista. La nota fija de que el resultado depende del año de inicio (`graf-depende`) se calcula con los datos: no escribas cifras en `i18n/`.
- Colores de las series: las que son un activo del catálogo llevan el suyo (`SERIE_ACTIVO`); las demás, `--serie-*` en `base.css`, en los dos temas. Como mucho `MAX_GRAF` (8) a la vez. Las que comparten trazo deben distinguirse bien (ΔE en OKLab ≥ 15, y ≥ 8 con daltonismo) y llegar a 3:1 con el fondo.
- También escribe `data/correlaciones.json` (`cor*`, en `app.js`): solo resultados, y ahí sí entra French. No publiques nunca las rentabilidades de las que salen. El aviso de que una correlación pasada no garantiza nada ni implica causa se queda siempre a la vista.
- Las claves de `data/mercado.json` que usan las alarmas están en el desplegable `#al-ind`.
- `scripts/mercado.mjs` corre en cada ejecución del workflow, pero lee bien cada fuente una vez al día como mucho, con tres intentos (`scripts/mercado-estado.json`, lo escribe el script). La Letra solo pasa a manual si el BOE falla tres días seguidos, y preguntando antes al propietario. Actualiza los datos con `modo: "auto"` en los dos idiomas y conserva el anterior si el nuevo no es fiable. Los de `modo: "manual"` se cambian a mano, con `fuente`, `url` y `fecha`.
- Maquetación (al final de `estilo.css`): una columna en móvil, dos desde 700 px, tres desde 1100 y cuatro desde 1600 en `.p27-rejilla`; en «Mi cartera», el resultado queda fijo a la derecha desde 900 px.
- Los colores de los dos temas están en `base.css`: los claros en `:root` y los oscuros en `:root[data-tema="oscuro"]`. El tema elegido (claro, oscuro o auto) lo aplica el script de la cabecera de `index.html` y se guarda en `panel-inversion:tema`. Contraste mínimo: 4,5:1 en textos y 3:1 en iconos, barras y líneas, en los dos temas.
- El color siempre va con texto o icono: usa `frente` (`app.js`) para ▲ verde y ▼ rojo, `.p27-perdida` (rayado rojo) para los tramos de pérdida, `colorActivo` para cada activo y las marcas «Supuesto» y «Dato antiguo».
- Plazo, importe, pestaña, reparto en curso, partida en curso y vista de las tarjetas (orden, filtro, escenario marcado) se guardan en `panel-inversion:sesion` (`recuerda` y `recupera`).

## Forma de trabajar

- Los cambios van directos a `main`: enseña el diff en local, con capturas en claro y oscuro si cambia algo a la vista, espera el «vale» del propietario y entonces haz commit y push. Sin ramas ni pull requests salvo que los pida.
- Cuando fusiones o descartes una rama, bórrala también en GitHub y en local (`git fetch --prune`).
- Antes de subir, `git pull --rebase`: el workflow guarda noticias en `main` cada 30 minutos y datos de mercado una vez al día.
- Después de cada push, comprueba la publicación: espera un minuto, descarga con `curl` los archivos cambiados que publica el workflow (no `README.md`, `CLAUDE.md` ni `scripts/`) desde `https://gengns.github.io/panel-inversion/`, con `?v=<commit>` para evitar la caché, y compáralos con los del commit (`git show <commit>:<archivo>`). Si alguno no coincide, espera otro minuto y repite; si a los cinco sigue igual, avisa al propietario. Di siempre el resultado.
- «Deshaz el último cambio» significa `git revert` y push, sin reescribir el historial. Se refiere al último cambio del propietario, no a los commits «Actualiza las noticias», «Actualiza los datos de mercado» o «Anota la lectura de los datos de mercado».
- Si añades un archivo a la raíz que la página necesite, añádelo también a la lista que copian `.github/workflows/noticias.yml` y `.gitlab-ci.yml`.

## Antes de enseñar un cambio

- `node --check app.js motor.js` y `node scripts/idiomas.mjs`
- Abre la página en local y comprueba, en los dos idiomas, las cuatro pestañas, mover el plazo y guardar y borrar una cartera, a 380, 1366 y 1920 px.
