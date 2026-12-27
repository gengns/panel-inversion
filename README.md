# Dónde invertir según tu plazo

Página pública: <https://gengns.github.io/panel-inversion/>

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
| `index.html` | Textos y estructura de la página |
| `estilo.css`, `base.css` | Aspecto; los colores están en `base.css` |
| `app.js` | Cálculos y dibujo de gráficos |
| `motor.js` | Carga de datos y guardado en el navegador; rara vez hay que tocarlo |
| `data/*.json` | Los datos, un archivo por tema |

Lo más habitual es tocar solo `data/`:

- `mercado.json`: precios y tipos (también alimentan las alarmas)
- `analisis.json`: noticias elegidas y comentadas a mano, con fecha, fuente y enlace; el script no lo toca
- `noticias.json`: titulares automáticos; lo escribe `scripts/noticias.mjs`, no lo edites a mano
- `fuentes.json`: canales RSS de los que salen las noticias
- `calendario.json`: fechas de 2027
- `supuestos.json`: rentabilidad supuesta de cada bloque en cada escenario
- `reparto.json`: las tres plantillas

Si añades un archivo nuevo en `data/`, añade su nombre a la lista `DATOS` al principio de `motor.js`.

## Noticias automáticas

`node scripts/noticias.mjs` (Node 20 o posterior, sin instalar nada) lee los canales de `data/fuentes.json` y reescribe `data/noticias.json` con los titulares de los últimos 7 días que encajan en algún bloque de la cartera, 10 por medio como máximo. Si un canal falla, sigue con los demás y conserva lo que ya había.

Solo se publican titular, medio, fecha y enlace. La descripción que manda el medio se usa para clasificar y no se guarda. «Afecta a» sale de una tabla de palabras clave que está al principio del script: es orientativo.

En GitHub, `.github/workflows/noticias.yml` lo ejecuta cada 30 minutos, guarda el archivo en `main` si cambia y publica la página. También publica con cada push a `main`. Necesita *Settings > Pages > Source: GitHub Actions*.

### Condiciones de uso de cada medio

| Medio | Condiciones | Estado |
|---|---|---|
| Expansión | [Términos y condiciones de uso](https://www.expansion.com/corporativo/terminos-condiciones-uso.html) y [página de RSS](https://www.expansion.com/rss.html) | sin revisar |
| El Mundo | [Términos y condiciones de uso](https://www.elmundo.es/registro/avisolegal.html) | sin revisar |
| Europa Press | [Aviso legal](https://www.europapress.es/avisolegal.html) | sin revisar |
| El País | [Página de RSS](https://elpais.com/info/rss/) (enlace sin comprobar) | sin revisar |
| Cinco Días | [Aviso legal](https://cincodias.elpais.com/estaticos/aviso-legal/) (enlace sin comprobar) | sin revisar |

El País y Cinco Días rechazan las visitas automáticas (error 403), así que sus enlaces hay que abrirlos en el navegador. Si no funcionan, busca el aviso legal al pie de su portada.

### Pendiente

- Reserva Federal y BCE: fuera de `fuentes.json` por ahora porque sus canales llegan en inglés.

## Cómo se hace un cambio

1. Se prepara y se prueba en local.
2. El propietario revisa el diff y da el visto bueno.
3. Se trae lo último (`git pull --rebase`, porque las noticias se guardan solas) y se sube directamente a `main`. Ramas y pull requests, solo si el propietario los pide.

Para deshacer un cambio: `git revert <commit>` y `git push`. El último commit puede ser de las noticias automáticas: míralo antes con `git log`.

Las carteras y alarmas que cada persona guarda se quedan en su navegador; no van al repositorio.
