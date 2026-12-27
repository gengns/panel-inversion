# Dónde invertir según tu plazo

Página pública: <https://gengns.github.io/panel-inversion/>

> **In English:** a tool to compare how a split of money might turn out over 1–10 years in five scenarios, with a calendar, headlines and analysis. It is information, not financial advice: templates and scenario returns are made-up assumptions, not forecasts. Open it in English at <https://gengns.github.io/panel-inversion/?lang=en>. The rest of this README is in Spanish.

Herramienta para comparar cómo quedaría un reparto de dinero a 1–10 años en cinco escenarios, con calendario, noticias y análisis de fondo.

**No es asesoramiento financiero.** Las plantillas y las rentabilidades de los escenarios son supuestos inventados para comparar historias, no previsiones. Los datos de mercado son una foto del 23–27 de diciembre de 2026 y no se actualizan solos.

## Verlo en tu ordenador

Los datos se cargan desde la carpeta `data/`, así que hay que servir la carpeta (abrir `index.html` con doble clic no funciona):

```
python3 -m http.server 8000
```

y abre <http://localhost:8000>.

## Qué es cada cosa

| Archivo | Para qué |
|---|---|
| `index.html` | Estructura de la página, sin textos |
| `i18n/es.json`, `i18n/en.json` | Todos los textos fijos y los formatos de números y fechas |
| `estilo.css`, `base.css` | Aspecto; los colores están en `base.css` |
| `app.js` | Cálculos y dibujo de gráficos |
| `motor.js` | Carga de datos y guardado en el navegador; rara vez hay que tocarlo |
| `data/*.json` | Los datos en español, un archivo por tema |
| `data/en/*.json` | Los mismos datos con los textos en inglés |

Lo más habitual es tocar solo `data/`:

- `mercado.json`: precios y tipos (también alimentan las alarmas)
- `analisis.json`: noticias elegidas y comentadas a mano, con fecha, fuente y enlace; el script no lo toca
- `noticias.json`: titulares automáticos; lo escribe `scripts/noticias.mjs`, no lo edites a mano
- `fuentes.json`: canales RSS de los que salen las noticias; los de inglés están en `data/en/fuentes.json`
- `calendario.json`: fechas de 2027
- `supuestos.json`: rentabilidad supuesta de cada bloque en cada escenario
- `reparto.json`: las tres plantillas

Los cambios de texto o de datos se hacen a la vez en español y en inglés. `node scripts/idiomas.mjs` avisa si falta algo, y la página no se publica si falla. `supuestos.json` y `objetivos.json` valen para los dos idiomas.

Si añades un archivo nuevo en `data/`, añade su nombre a la lista `DATOS` al principio de `motor.js`.

## Noticias automáticas

`node scripts/noticias.mjs` (Node 20 o posterior, sin instalar nada) lee los canales de cada idioma (`data/fuentes.json` y `data/en/fuentes.json`) y reescribe `data/noticias.json` y `data/en/noticias.json` con los titulares de los últimos 7 días que encajan en algún bloque de la cartera, 10 por medio como máximo. Si un canal falla, sigue con los demás y conserva lo que ya había.

Los titulares no se traducen: en español salen de prensa económica y en inglés, de organismos oficiales. Solo se publican titular, medio, fecha y enlace. La descripción que manda el medio se usa para clasificar y no se guarda. «Afecta a» sale de una tabla de palabras clave que está al principio del script: es orientativo.

En GitHub, `.github/workflows/noticias.yml` lo ejecuta cada 30 minutos, guarda los titulares en `main` si cambian y publica la página. También publica con cada push a `main`. Necesita *Settings > Pages > Source: GitHub Actions*.

### Condiciones de uso de cada medio

| Medio | Condiciones | Estado |
|---|---|---|
| Expansión | [Términos y condiciones de uso](https://www.expansion.com/corporativo/terminos-condiciones-uso.html) y [página de RSS](https://www.expansion.com/rss.html) | sin revisar |
| El Mundo | [Términos y condiciones de uso](https://www.elmundo.es/registro/avisolegal.html) | sin revisar |
| Europa Press | [Aviso legal](https://www.europapress.es/avisolegal.html) | sin revisar |
| El País | [Página de RSS](https://elpais.com/info/rss/) (enlace sin comprobar) | sin revisar |
| Cinco Días | [Aviso legal](https://cincodias.elpais.com/estaticos/aviso-legal/) (enlace sin comprobar) | sin revisar |
| Federal Reserve | [Disclaimer](https://www.federalreserve.gov/disclaimer.htm) | sin revisar |
| ECB | [Disclaimer & copyright](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html) | sin revisar |
| Bank of England | [Legal](https://www.bankofengland.co.uk/legal) | sin revisar |
| BEA | [Policies and information](https://www.bea.gov/about/policies-and-information) | sin revisar |

El País y Cinco Días rechazan las visitas automáticas (error 403), así que sus enlaces hay que abrirlos en el navegador. Si no funcionan, busca el aviso legal al pie de su portada.

## Cómo se hace un cambio

1. Se prepara y se prueba en local.
2. El propietario revisa el diff y da el visto bueno.
3. Se trae lo último (`git pull --rebase`, porque las noticias se guardan solas) y se sube directamente a `main`. Ramas y pull requests, solo si el propietario los pide.

Para deshacer un cambio: `git revert <commit>` y `git push`. El último commit puede ser de las noticias automáticas: míralo antes con `git log`.

Las carteras y alarmas que cada persona guarda se quedan en su navegador; no van al repositorio.
