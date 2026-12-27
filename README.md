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
- Ejecución cada 30 minutos: `.github/workflows/noticias.yml` solo se lanza a mano (`workflow_dispatch`).
- Clave de despliegue: sin configurar. Hasta entonces, el workflow lee los canales pero falla al guardar si hay cambios.

Cuando se decida activarlo, para que pueda escribir en `main` protegida:

1. Crea un par de claves solo para esto: `ssh-keygen -t ed25519 -N "" -C noticias -f noticias_key`.
2. En *Settings > Deploy keys*, añade `noticias_key.pub` con *Allow write access*.
3. En *Settings > Environments*, crea `noticias`, limítalo a la rama `main` y guarda la clave privada como secreto `NOTICIAS_DEPLOY_KEY`. Borra después los dos archivos de tu ordenador.
4. Protege `main` con un conjunto de reglas (*Settings > Rules > Rulesets*) y pon *Deploy keys* en la lista de excepciones. La excepción vale para todas las claves de despliegue con escritura del repositorio: no añadas otras.

## Cómo proponer un cambio

1. Crea una rama, haz el cambio y pruébalo en local.
2. Abre una propuesta de cambio (pull request o merge request) explicando qué cambia y de dónde sale el dato.
3. Se publica cuando el propietario la aprueba.

Las carteras y alarmas que cada persona guarda se quedan en su navegador; no van al repositorio.
