# Dónde invertir según tu plazo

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
- `noticias.json`: titulares, con fecha, fuente y enlace
- `calendario.json`: fechas de 2027
- `supuestos.json`: rentabilidad supuesta de cada bloque en cada escenario
- `reparto.json`: las tres plantillas

Si añades un archivo nuevo en `data/`, añade su nombre a la lista `DATOS` al principio de `motor.js`.

## Cómo se hace un cambio

1. Se prepara y se prueba en local.
2. El propietario revisa el diff y da el visto bueno.
3. Se sube directamente a `main`. Ramas y pull requests, solo si el propietario los pide.

Para deshacer el último cambio: `git revert HEAD` y `git push`.

Las carteras y alarmas que cada persona guarda se quedan en su navegador; no van al repositorio.
