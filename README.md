# Dónde invertir según tu plazo

Página pública: <https://gengns.github.io/panel-inversion/>

> **In English:** a tool to compare how a split of money might turn out over 1–10 years in five scenarios, with a calendar, headlines and analysis. It is information, not financial advice: templates and scenario returns are made-up assumptions, not forecasts. Open it in English at <https://gengns.github.io/panel-inversion/?lang=en>. The rest of this README is in Spanish.

Herramienta para comparar cómo quedaría un reparto de dinero a 1–10 años en cinco escenarios, con calendario, noticias y análisis de fondo.

**La página no puede tener uso comercial** mientras use los datos de bolsa y deuda por países de `data/jst.json`, que tienen licencia CC BY-NC-SA 4.0.

**No es asesoramiento financiero.** Las plantillas y las rentabilidades de los escenarios son supuestos inventados para comparar historias, no previsiones. Seis datos de mercado se actualizan solos una vez al día; el resto de cifras son una foto del 23–27 de diciembre de 2026.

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
| [`PENDIENTES.md`](PENDIENTES.md) | Ideas aparcadas y comprobaciones por hacer: por qué y qué las desbloquearía |

Lo más habitual es tocar solo `data/`:

- `mercado.json`: precios y tipos, con su fuente y su fecha (también alimentan las alarmas); ver «Datos de mercado»
- `analisis.json`: noticias elegidas y comentadas a mano, con fecha, fuente y enlace; el script no lo toca
- `informes.json`: «Informe del día», los últimos 30 días, con sus textos en los dos idiomas; lo escribe `/informe`, ver «Informe del día»
- `noticias.json`: titulares automáticos; lo escribe `scripts/noticias.mjs`, no lo edites a mano
- `archivo.json`: titulares de los últimos 30 días, por temas; lo escribe el mismo script
- `lectura.json`: hora de la última lectura de los canales en cada idioma; lo escribe el mismo script y sale en «Últimos titulares»
- `fuentes.json`: canales RSS de los que salen las noticias; los de inglés están en `data/en/fuentes.json`
- `calendario.json`: fechas de 2027
- `activos.json`: el catálogo de activos; ver «Añadir un activo al catálogo»
- `iconos.json`: los dibujos de los activos
- `supuestos.json`: rentabilidad supuesta de cada activo en cada escenario
- `escenarios.json`: inflación supuesta de cada escenario, año a año
- `reparto.json`: las tres plantillas
- `historico.json`: lo peor, lo típico y lo mejor que ha pasado con cada activo; lo escribe `scripts/historico.mjs`, no lo edites a mano
- `series.json` y `jst.json`: las series del gráfico de la pestaña «Histórico»; los escribe el mismo script
- `bolsa.json`: el índice mensual de bolsa del Banco Mundial, para «Histórico» y «Desde que la creaste»; lo escribe la lectura diaria, no lo edites a mano
- `correlaciones.json`: la tabla de correlaciones, ya calculada; la escribe el mismo script
- `ano2026.json` y `cifrasia.json`: «La cadena de la IA en cifras», en «A fondo»; a mano, cada cifra con su fuente, su fecha, su enlace y el mismo `estado` que en `cadenas.json`. En `ano2026.json`, además, el periodo exacto (`desde`, `hasta`; un mes sin día es la media de ese mes) y la moneda
- `referencias.json`: las fuentes de las demás cifras, con su enlace y su fecha; cada dato las cita en `ref`, y las de mercado llevan además su periodo (`desde`, `hasta`). `node scripts/cifras.mjs` falla si falta algo y avisa de las que tienen más de 30 días
- `cadenas.json`: la pestaña «Cadenas»; ver «Cadenas de dependencia»
- `tablas.json`: tablas de una sola fuente (`casa`), con los dos idiomas dentro: cuatro de McKinsey, el cierre de Ormuz y los minerales de África según el USGS (en la cadena del coche eléctrico). Las de McKinsey las leyó el propietario en su web, que no responde a la lectura automática; lo que solo se ha visto en el buscador va en `buscador` y sale marcado. Se citan cifras, no se reproducen los gráficos; sus condiciones de uso están sin revisar
- `episodios.json`: las crisis marcadas en ese gráfico, con su mes y su fuente

Los cambios de texto o de datos se hacen a la vez en español y en inglés. `node scripts/idiomas.mjs` avisa si falta algo, y la página no se publica si falla. `supuestos.json`, `escenarios.json`, `objetivos.json`, `historico.json`, `series.json`, `jst.json`, `correlaciones.json`, `iconos.json`, `informes.json` y `cadenas.json` valen para los dos idiomas.

Si añades un archivo nuevo en `data/`, añade su nombre a la lista `DATOS` al principio de `motor.js`.

## Informe del día

En Claude Code, dentro del repositorio, `/informe` busca lo de las últimas 24 horas (72 si es lunes), lo verifica, escribe de 1 a 5 puntos y los enseña. Se publica solo con el «vale» de quien lo ejecuta, con su alias. La primera vez pregunta el alias y lo guarda en esa copia del repositorio (`git config panel.alias`); la web es pública, así que mejor que no sea un nombre real.

| Archivo | Para qué |
|---|---|
| `.claude/skills/informe/SKILL.md` | El comando: qué busca, cómo verifica y sus reglas contra instrucciones ocultas en las páginas |
| `.claude/skills/informe/personas.json` | Las personas que se siguen, con su fuente escrita y su posible interés. Con `canal: null` no se leen: se abre su `pagina` o, si no tienen, entran solo si se pega su texto. Con `solo_titular` se usan solo título, fecha y enlace |
| `scripts/personas.mjs` | Enseña lo último de esas personas, por su RSS público. No guarda nada |
| `scripts/cifras.mjs` | Comprueba que cada cifra lleva fuente, fecha y, si es de mercado, periodo; avisa de las que tienen más de 30 días |
| `scripts/selectores.mjs` | Comprueba que cada selector marca su opción elegida igual en toda la página; con `--navegador`, la abre y pulsa todas las opciones |
| `scripts/zonas-prueba.mjs`, `cartera-prueba.mjs`, `visita-prueba.mjs`, `tutorial-prueba.mjs`, `partida-prueba.mjs`, `avisos-prueba.mjs`, `graficos-prueba.mjs`, `explorar-prueba.mjs`, `actualidad-prueba.mjs`, `separa-prueba.mjs` y `recorrido-prueba.mjs` | Abren la página en un Chromium sin ventana y comprueban las tres zonas y sus enlaces, la cartera, el resumen desde la última visita, el tutorial, el recorrido por el panel, la partida, los avisos, los gráficos, las zonas «Explorar» y «Actualidad» y que nada quede pegado, cortado ni solapado en los anchos de tableta; lo común está en `navegador.mjs`. El workflow las pasa solas (`prueba-ci.sh`) tras cada push y al lanzarlo a mano, y si falla alguna no publica |
| `scripts/informe.mjs` | Valida el borrador y lo publica. Rechaza puntos sin fuente primaria ni dos medios, cifras que no digan de qué fuente salen o que solo estén en fuentes indirectas, exclusivas de agencia sin su «según», fechas fuera de plazo, campos de más, un idioma a medias, frases de compra o venta y borradores que no declaren `WebFetch` como lector. Con `sin-lector` apunta solo que hoy no se ha podido generar |
| `scripts/informe-cifras.mjs` | Encuentra las cifras de un texto y tiene las listas de agencias y de webs que siempre son fuente indirecta. No detecta los números pequeños escritos con letras |
| `borrador/informe.json` | El borrador, con lo descartado, lo que no se ha podido verificar y las páginas que traían instrucciones. No se sube |

Cada informe lleva `revisado`. Con `true`, la página dice «Análisis generado con IA y revisado por una persona antes de publicarse»; con `false`, «Generado automáticamente con IA, sin revisión humana. Puede contener errores». Lo decide quien ejecuta `scripts/informe.mjs`, nunca el borrador. Uno sin revisar va sin alias (tarea programada) o con el alias «automático» (`--sin-revisar --alias=automático`, lanzado a mano), que nunca vale para uno revisado. Ninguna tarea programada los publica todavía: el diseño elegido, sin activar, está en `CLAUDE.md` y sus pasos en `PENDIENTES.md`. El script comprueba la forma, no que lo escrito sea verdad.

Cada cifra lleva su propia fuente, que sale en la página bajo el hecho: la primaria o dos medios distintos. Lo que solo publica una agencia con información propia (Reuters, AP, AFP, EFE, Bloomberg o Europa Press) puede entrar con esa única fuente, dicho como «según Reuters» y con la marca «Una sola fuente: Reuters, sin confirmar por otra». Un agregador, un blog de opinión o un medio sin acceso al dato original no basta; si no aparece otra fuente, la cifra no se publica y se enseña en «No he podido verificar» a quien da el «vale». El caso que llevó a esta regla, el índice Case-Shiller leído solo en ZeroHedge, es una de las pruebas de `scripts/informe-prueba.mjs`.

Sin el lector de páginas previsto (`WebFetch`) no hay informe, y no se sustituye por otra vía: leer la web y poder publicar van separados para protegerse de instrucciones ocultas. El borrador declara con qué se leyó y el script rechaza otro lector, pero no puede comprobar que la declaración sea cierta. El informe del 30 dic 2026 se hizo con `curl`, antes de esta regla, y lleva una nota que lo dice.

### Personas y grupos

Cada persona tiene un grupo, que sale junto a su opinión. Si se encuentran opiniones de varios grupos, un informe no recoge solo las de uno (`notas.grupos` del borrador lo declara y `scripts/informe.mjs` lo comprueba). El posible interés de cada una está en `personas.json`, con las páginas de donde sale (`interes_fuentes`), abiertas el 29 dic 2026.

| Grupo | Personas | Cómo se leen |
|---|---|---|
| Dentro de la industria de la IA | Leopold Aschenbrenner, Dario Amodei | Abriendo su web: no tienen RSS con contenido. Aschenbrenner no publica textos en abierto desde junio de 2024 y sus cartas a inversores son confidenciales |
| | Sam Altman | Atom de su blog |
| Analistas | Epoch AI, Dwarkesh Patel | RSS de su boletín, solo el titular; de Epoch AI, además, su web |
| Escépticos del gasto en IA | Paul Kedrosky, Ed Zitron | RSS de su web |
| | Gary Marcus | RSS de su boletín, solo el titular |
| Economía y mercados | Juan Ramón Rallo, Patrick Boyle, Dragón Oro Plata, Daniel Muvdi | Como hasta ahora |

Cualquier cita de Aschenbrenner lleva una nota fija sobre su fondo, tomada de [Reuters](https://finance.yahoo.com/markets/stocks/articles/citadel-buys-most-situationals-stock-180422112.html) y, para el efecto del apalancamiento, de [TechCrunch](https://techcrunch.com/2026/07/30/ai-hedge-fund-situational-awareness-may-have-sold-its-public-portfolio-but-it-still-has-its-anthropic-shares/). La pone el script al publicar.

### Condiciones de uso de las fuentes de las personas

Leídas el 29 dic 2026. El panel es de uso particular y no comercial. El RSS de cada persona se consulta solo cuando alguien ejecuta `/informe`, no se guarda y se publica con su autor, su fecha y su enlace.

| Fuente | Qué dicen las condiciones | Qué se hace |
|---|---|---|
| Substack (Dragón Oro Plata y, desde el 29 dic 2026, Epoch AI, Dwarkesh Patel y Gary Marcus) | Los [términos](https://substack.com/tos) (6 oct 2026) prohíben rastrear o extraer cualquier parte de Substack, a mano o con programas, y copiar o publicar lo ajeno sin permiso de su autor. No mencionan el RSS, que la propia Substack ofrece en cada boletín, y su `robots.txt` no veta `/feed` | **Con esa duda, se queda** (decisión del propietario). Se usan solo el titular, la fecha y el enlace |
| Acast (Juan Ramón Rallo) | Las [condiciones para creadores](https://www.acast.com/en/legal/terms-and-conditions-for-creators-standard) prohíben entrar en la plataforma con robots u otros medios automáticos, pero son un contrato con quien publica el pódcast. No se han encontrado condiciones para quien lee el RSS. El `robots.txt` de `shows.acast.com` lo permite todo | **Con esa duda.** Se usan el titular, la fecha, el enlace y la descripción del episodio, resumida con palabras propias |
| Spotify for Creators (Patrick Boyle) | Las [condiciones](https://www.spotify.com/us/legal/spotify-for-creators-terms/) (8 dic 2025) dan permiso para un uso personal y no comercial, sin redistribuir, y las [normas de uso](https://www.spotify.com/us/legal/user-guidelines/) de Spotify prohíben recoger información con medios automáticos. En lo leído no se menciona a quien lee el RSS público de un pódcast | **Con esa duda.** Igual que con Acast |
| Web de Epoch AI | Sus trabajos llevan [licencia CC BY](https://epoch.ai/about): se pueden usar citando la fuente y los autores | Se abre su web y se resume con palabras propias, con su enlace |
| Web de Paul Kedrosky | Sus [condiciones](https://paulkedrosky.com/terms-of-service/) dejan ver una copia temporal para uso personal y no comercial, y prohíben copiar o mostrar en público sus materiales. No mencionan el RSS que ofrece la propia web, y su `robots.txt` no lo veta | **Con esa duda.** Se usan el titular, la fecha, el enlace y un resumen con palabras propias, nunca el texto |
| Where's Your Ed At (Ed Zitron) | No se ha encontrado una página de condiciones. Su `robots.txt` no veta el RSS. Parte del boletín es de pago | **Con esa duda.** Igual que con Kedrosky, y solo lo que es gratuito |
| Webs de Dario Amodei y de Leopold Aschenbrenner | No se han encontrado condiciones de uso. Sus `robots.txt` dejan leer las páginas | Se resumen con palabras propias, con su enlace |
| Blog de Sam Altman (Posthaven) | Las condiciones de Posthaven piden entrar con una cuenta y no se han podido leer. El `robots.txt` del blog no veta el canal Atom | **Con esa duda.** Igual que con Kedrosky |

## Cadenas de dependencia

`data/cadenas.json` se escribe a mano, con los dos idiomas dentro. Cada eslabón dice de cuál cuelga, cuánto pesa en su coste y las tres respuestas sobre el riesgo de estrechez; lo que no tiene fuente se queda en `null` y la página pone «sin dato». Cada fuente lleva `estado`: `publica`, `modelo` (estimación con método público), `privada` (sin comprobar) `empresa` (lo dice la propia empresa), `privada_prensa` (estimación privada leída en la prensa), `proyeccion` (estimación privada sobre el futuro), `orientativa` (cuotas orientativas de McKinsey, leídas en la fuente por el propietario), `registro` (citada por varios medios; el original pide registrarse y no se ha leído entero), `prensa` (leído en la prensa) o `copia` (leída en una copia, pendiente de comprobar en el original). `node scripts/idiomas.mjs` comprueba que no falte ninguna.

Cada cadena tiene su `icono` (de `iconos.json`) y sale como tarjeta antes del dibujo, con cuántas respuestas tienen dato («12 de 45 con dato»; son tres por eslabón), sus eslabones y los más estrechos que se conocen, todo calculado a partir de las respuestas. Hay nueve cadenas: el centro de datos de IA, el robot humanoide, el coche eléctrico, la red eléctrica, la energía nuclear, la de fusión, el ordenador cuántico, las baterías para la red (que cita del coche los eslabones de las celdas, el litio y el grafito) y los satélites y lanzadores. Los eslabones que son el mismo en varias se escriben una sola vez y las demás cadenas los citan con `de`. Debajo del dibujo, «Lo que comparten varias cadenas» los reúne por temas (`tema`): cobre, tierras raras e imanes, chips, red eléctrica, baterías y litio, frío extremo y superconductores, galio y germanio, y turbinas de vapor. `activos` dice a qué activos del catálogo toca cada cadena: de ahí salen los enlaces entre la ficha del activo y su cadena, en los dos sentidos. En la primera, el reparto del coste sale de la hoja de cálculo de [Epoch AI](https://epoch.ai/data-insights/ai-datacenter-cost-breakdown), y los porcentajes se calculan aquí a partir de ella. Epoch AI y la Agencia Internacional de la Energía publican estos datos con licencia CC BY (citando la fuente); los del USGS son públicos. De Counterpoint, IDC, TrendForce, Turner & Townsend, BloombergNEF y Global Market Insights solo se citan cifras sueltas ya publicadas en abierto, con su enlace; sus condiciones de uso están sin revisar.

La memoria (HBM y DRAM convencional) y todas las cadenas menos el resto del centro de datos llevan además tres fichas: `fabrica` (cuotas por empresas y por países donde se fabrica, con su medida y su fecha; sin cuota por países, las fábricas conocidas), `comercio` (medidas anotadas a mano, con `efecto`: `vigente`, `confirmar` o `no`, y la fecha en que se revisaron) y `precio`. En lo demás pone que todavía no se ha buscado.

**Robot humanoide.** Los pesos en el coste son de [Bank of America Institute](https://institute.bankofamerica.com/content/dam/transformation/physical-ai-part-2.pdf): una estimación privada y una proyección a 2030, no datos de hoy. De ese informe, de Interact Analysis, TrendForce y Smart Analytics Global (leída en la prensa) solo se citan cifras sueltas, con su enlace; sus condiciones de uso están sin revisar. Las cuotas de capacidad de cuatro piezas de un actuador rotatorio salen de un [gráfico de McKinsey](https://www.mckinsey.com/featured-insights/charts/chinas-humanoid-robot-edge) (10 jun 2026), que las da como orientativas y contrastadas con fuentes de terceros; lo leyó el propietario, porque su web no responde a la lectura automática, y sus condiciones de uso también están sin revisar. El informe de la AIE sobre tierras raras se publica con licencia CC BY.

**Coche eléctrico.** Los pesos de las piezas son un cálculo del [ICCT](https://theicct.org/wp-content/uploads/2022/10/ev-cost-benefits-2035-oct22.pdf) para un coche de unos 400 km de autonomía en EE. UU. en 2022; los porcentajes se calculan aquí. No se mezclan con los de la AIE, que hoy sitúa la batería entre una cuarta y una tercera parte del coste: la página dice las dos cosas. Las cuotas por países son de la AIE ([coches eléctricos](https://iea.blob.core.windows.net/assets/857aa690-2a43-453f-9f12-147cc8f0a1dd/GlobalEVOutlook2026.pdf) y [minerales críticos](https://iea.blob.core.windows.net/assets/19c60aa0-ee07-4a20-a138-33c967ac5008/GlobalCriticalMineralsOutlook2026.pdf), las dos con licencia CC BY) y del USGS (públicas). De BloombergNEF y SNE Research, leídas en la prensa, solo se citan cifras sueltas, con su enlace; las condiciones de uso de estas dos y las del ICCT están sin revisar. Los aranceles de EE. UU. se han comprobado también en su [lista de 2026](https://hts.usitc.gov/). No se ha encontrado una fuente pública con el reparto por países de los motores ni de la electrónica de potencia.

**Red eléctrica, nuclear, ordenador cuántico, baterías para la red, y satélites y lanzadores.** Solo la nuclear lleva un reparto del coste, y son dos cuentas distintas: construir la central y su combustible. En las otras cuatro no se ha encontrado uno que se pueda abrir y pone «sin dato», salvo el acero dentro del transformador. Las fuentes, con su fecha y su marca de fiabilidad, están en cada cadena de `cadenas.json`; lo que falta por comprobar, en `PENDIENTES.md`.

**Energía de fusión.** Va aparte de la nuclear y enlazada con ella (`frente`: la misma frase en las dos, que explica la diferencia). Los tres caminos que compiten (imanes, láser y pulsos) van al mismo nivel. No se ha encontrado un reparto del coste que se pueda abrir: un cálculo citado por la SCSP da un 60 % a los diodos en una central de láser, pero no se ha podido leer y va solo como nota. Casi todo sale del [informe de la SCSP](https://www.scsp.ai/wp-content/uploads/2025/12/Fusion-Supply-Chain-Report.pdf), una fundación de EE. UU. que mira el asunto desde allí; las cuotas son del USGS. La de cinta superconductora no existe: el folleto de Shanghai Superconductor solo dice que dos fabricantes pasan de 1.000 km al año. `aviso` se ve en todas las vistas: no hay centrales comerciales y los plazos son anuncios de las empresas.

**Empresas que cotizan.** Criterios fijados el 1 ene 2027, antes de clasificar ninguna; no se cambian después para que una empresa quede mejor o peor.

- Entrada: una empresa cotizada entra en un eslabón solo si una fuente fiable la sitúa entre sus principales productores. Cuatro como mucho, con «hay más» si las hay (eran seis; el propietario lo bajó el 1 ene 2027, antes de publicar ninguna). Una filial entra por su matriz solo si la matriz la controla.
- Orden: por cuota en ese eslabón si está publicada para todas; si no, alfabético. La página dice cuál.
- Peso: lo que ingresa por esa actividad entre sus ingresos totales, del último ejercicio cerrado y siempre de sus cuentas. «Casi todo su negocio», el 75 % o más; «una parte importante», desde el 20 % y por debajo del 75 %; «una parte pequeña», menos del 20 %.
- Si sus cuentas solo dan un grupo más amplio que el eslabón (`amplio`), ese porcentaje es un techo: por debajo del 20 % es «una parte pequeña»; por encima, «no lo desglosa», y se enseña el dato del grupo. «No lo desglosa» se pone solo si se han leído sus cuentas y no lo dicen; si no se ha encontrado el dato, «sin comprobar». No se estima nunca. Primero va la cifra y después la etiqueta; «no lo desglosa» y «sin comprobar», en gris y sin cifra. El porcentaje es siempre sobre el total de ingresos: si sus cuentas solo lo dan sobre otra cosa (`base`), se dice al lado y no lleva etiqueta. Cuando la web de la empresa no deja abrir sus cuentas, se leen en un medio y la página lo dice (`medio`).
- Se dice también qué fabricantes importantes no cotizan, y cada eslabón lleva su fecha de revisión: a los 12 meses sale «Dato antiguo».
- «Selección con fuente débil» (`debil`, desde el 2 ene 2027): la lleva un eslabón si la fuente que mete a alguna de sus empresas cumple una de estas tres cosas. `metodo`: un informe comercial que no explica cómo elige o mide, o un texto que nombra empresas sin cuota ni explicación. `alcance`: mira solo un país o un proyecto, cuando el eslabón es mundial. `parte`: viene de la propia empresa o de un análisis dedicado solo a ella. No la llevan los organismos públicos, las asociaciones que enumeran todas las plantas ni quien mide ventas o producción de un solo sector de forma periódica. Dice cómo de buena es la fuente, no la empresa. El motivo sale al dejar pulsada la marca y está escrito en «Por qué están estas». Una fuente con un error probado, o que las cuentas de la empresa no respaldan, no vale ni con la marca: por eso salieron Microchip y CASTECH.
- Periodo junto al porcentaje (`cerca`): si la cifra no es de un año entero o es de 2024 o antes.
- Sin precios, rentabilidades, objetivos ni opiniones, y sin botón para añadir a la cartera.
- Los datos están en `data/cotizadas.json`, a mano y con los dos idiomas dentro. Desde el 2 ene 2027 están las nueve cadenas; en un eslabón nuevo sale «sin buscar» hasta que se mire.

**Cuando dos fuentes no coinciden.** Si dos fuentes fiables dejan una respuesta a un lado y a otro del límite, no se elige: se enseñan las dos (`primero.medidas`) y la página pone «Depende de la medida», que no suma al nivel. Es el caso de la minería de tierras raras: 60 % de las de imanes (AIE, 2024) y 69 % de todas (USGS, 2025).

**Precios de la memoria.** Son cifras sueltas del índice de [3DCenter](https://www.3dcenter.org/artikel/speicherkrise-preisindex-dezember-2026), que lo calcula con las ofertas de Geizhals. Las [condiciones de 3DCenter](https://www.3dcenter.org/impressum/copyright), leídas el 29 dic 2026, permiten usar su información sin fin comercial y con un enlace, y prohíben copiar sus artículos, tablas o imágenes: por eso se publican solo los valores de octubre y diciembre, no la serie. **Duda abierta:** las condiciones de Geizhals no se han podido leer, porque su web rechaza la lectura automática, y no se sabe si ponen límites a estas cifras.

## Añadir un activo al catálogo

No hay que tocar código, solo tres archivos de datos:

1. En `data/activos.json`, añade una entrada con `id` (corto, en minúsculas, sin tildes ni guiones), `grupo` (`seguro`, `bolsa` o `apuestas`), `nombre`, `que_es` (una frase), `historico` (por qué no tiene histórico o, si lo tiene, qué mide) y, si quieres, `icono`:

   ```json
   {"id": "agua", "grupo": "apuestas", "icono": "gota", "nombre": "Agua", "que_es": "Empresas de suministro y tratamiento de agua.", "historico": "No se ha buscado todavía una serie de 20 años."}
   ```

2. En `data/en/activos.json`, la misma entrada en el mismo puesto, con `nombre`, `que_es` e `historico` en inglés.
3. En `data/supuestos.json`, cinco filas, una por escenario (`ia_sigue`, `aterrizaje`, `manada`, `estanflacion`, `pinchazo`), con la rentabilidad supuesta en % de cada año y la de largo plazo, desde el sexto:

   ```json
   {"id": "ia_sigue-agua", "escenario_id": "ia_sigue", "bloque_id": "agua", "a2027": 6, "a2028": 6, "a2029": 5, "a2030": 5, "a2031": 5, "largo": 5}
   ```

El icono es uno de `data/iconos.json`: `cartera`, `documento`, `lingote`, `monedas`, `globo`, `edificio`, `brote`, `chip`, `ondas`, `atomo`, `enchufe`, `bloques`, `gota`, `casa`, `fabrica`. Sin `icono` sale el genérico. Para uno nuevo, añade ahí su `id` y su `trazo`: el atributo `d` de un `<path>` SVG de línea, en un cuadro de 24 × 24. Que sea un dibujo propio, sin logotipos de marcas.

`node scripts/idiomas.mjs` avisa si falta algo. Las cifras del ejemplo, como las del resto del catálogo, son supuestos inventados, no previsiones.

Los activos propios que crea cada persona desde la página se quedan en su navegador y salen marcados como «tu estimación».

## Datos de mercado

Cada dato de `mercado.json` lleva `fuente`, `url`, `fecha` y `modo`. La página los enseña todos y marca como «dato antiguo» los manuales con más de 7 días.

| Dato | Modo | Fuente |
|---|---|---|
| Euro/dólar | automático | BCE, tipo de referencia |
| Dólar/yen | automático | cálculo propio: yenes por euro entre dólares por euro, los dos del BCE |
| Bono de EE. UU. a 10 años | automático | Tesoro de EE. UU., curva diaria |
| Bono alemán a 10 años | automático | Bundesbank, bono a 10 años más reciente |
| Letra a 12 meses | automático | BOE, tipo marginal; se publica unas dos semanas después de la subasta |
| Brent | automático | EIA, precio al contado; se publica una vez por semana |
| Oro | automático | cálculo propio: precio medio del día en la Bolsa de Taipéi, en dólares por onza con el cambio del Banco Central de Taiwán (`scripts/oro.mjs`) |
| S&P 500, Nasdaq y mediana de objetivos | manual | la que indique cada dato |
| Tensión de los mercados (`tension.json`) | automático | BCE, CISS de la zona euro, diario |
| Historia de cada lectura (`termo-historia.json`) | automático | Las mismas fuentes que el termómetro, mes a mes; el IPC de EE. UU. desde 1950, del BLS, leído en FRED |
| Termómetro (`termometro.json`) | automático | Tesoro de EE. UU., BCE, Reserva Federal, Eurostat y BLS; ver «Termómetro» |

`node scripts/mercado.mjs` lee las fuentes y cambia los dos `mercado.json` (español e inglés). El workflow lo ejecuta cada vez que lee las noticias, programado o a mano, pero cada fuente se lee bien una vez al día como mucho, en la primera ejecución a partir de las 18:00, hora de España, porque el BCE y el Bundesbank publican por la tarde. Si GitHub no lanza ninguna entre las 18:00 y medianoche, lee la primera del día siguiente, y a las 18:00 empieza otra vez la cuenta. Las que fallan se reintentan en la ejecución siguiente, hasta tres intentos al día. La cuenta está en `scripts/mercado-estado.json`: para forzar otra lectura, borra ahí el contenido de `dia`. El resumen de la ejecución dice si el mercado se leyó, se saltó o falló, y por qué. Si una fuente falla, llega vacía, da un valor imposible o un salto anómalo, se conserva el dato anterior y sale un aviso en la ejecución con la causa. Un salto grande se acepta si la fuente lo mantiene tres días seguidos. Los límites están al principio del script.

La tensión de los mercados es el [indicador compuesto de tensión sistémica del BCE](https://data.ecb.europa.eu/data/datasets/CISS/data-information) (CISS, serie `CISS.D.U2.Z0Z.4F.EC.SS_CIN.IDX`), que va de 0 a 1 y junta 15 medidas de intermediarios financieros, mercado monetario, bolsa, bonos y divisas. Es público y se lee por la misma vía que los tipos de cambio del BCE. Cada día se pide la serie entera desde 1999 y se guardan el último dato, el más alto, qué parte de los días fue menor (`debajo`) y el último dato de cada semana, con tres decimales. El puesto y la selección semanal son cálculos propios y la página lo dice. Si la serie llega incompleta, trae un valor fuera de 0 a 1 o el BCE cambia el pasado (un método nuevo), no se guarda nada y la lectura sale como fallida.

El oro es lo que se paga en Taipéi, no el precio de Londres (LBMA), que pide licencia: el 31 dic 2026 daba 3.549,2 $ por onza. La fuente solo ofrece el último día; si un precio salta más de un 15 % frente al guardado, se conserva el anterior y hay que mirarlo a mano.

Fuentes estudiadas el 31 dic 2026 y no usadas:

| Fuente | Qué hay | Por qué no |
|---|---|---|
| BCE, conjunto FM: [S&P 500](https://data-api.ecb.europa.eu/service/data/FM/M.US.USD.DS.EI.S_PCOMP.HSTA?lastNObservations=3&format=csvdata) y [EURO STOXX](https://data-api.ecb.europa.eu/service/data/FM/M.U2.EUR.DS.EI.DJEURST.HSTA?lastNObservations=3&format=csvdata) | Solo media mensual (desde 1964 y 1986), sin serie diaria ni Nasdaq | Son de DataStream, y el BCE [excluye de la reutilización libre](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html) los datos de terceros sin permiso de quien los origina. Lo decide el propietario |
| Bundesbank, oro (`BBEX3.D.XAU.DEM.EA.AC.C01`) | Fráncfort, en marcos | Acaba en 1998; no hay serie de Londres |
| [Banco Nacional de Ucrania](https://bank.gov.ua/en/open-data), oro | Diario, como dato abierto | Lo calcula con precios de Bloomberg. Lo decide el propietario |
| Banco Nacional de Polonia, oro | Diario | No se ha encontrado una licencia |
| Banco Central de Brasil, Nasdaq y Dow Jones | Series diarias | Acaban en 2019 |

Para cambiar un dato manual, edita `valor`, `fecha` y, si hace falta, `fuente` y `url` en los dos archivos.

En los textos de `data/`, `{us10y}` o `{brent}` se sustituyen por el valor actual de ese dato: no copies cifras de mercado a mano.

### Termómetro

«Hoy» empieza con nueve lecturas del presente: ocho del termómetro, en cuatro grupos, y la tensión en los mercados. Al pulsar una se abre su gráfico, qué mide y su fuente. `scripts/termometro.mjs` las lee una vez al día, desde `mercado.mjs`, y guarda solo números en `data/termometro.json`; las frases las calcula la página (`termoEstado`, en `app.js`). Ninguna fuente pide clave.

`data/termo-historia.json` guarda el valor de cada mes terminado de seis lecturas, para su gráfico y para decir «más alta que el x % de los meses desde…». La historia de las dos curvas es `data/curva.json`. La rehace entera `node scripts/historia.mjs`; entre medias, la lectura diaria añade cada mes nuevo con los datos que ya pide y, si el pasado de una serie cambia mucho, no la toca y lo anota en el registro.

| Lectura | Historia desde | Por qué ahí |
|---|---|---|
| Curva de EE. UU. y de la zona euro | 1953 y 2004 | donde empieza `curva.json` |
| M1 y M3 menos inflación | 1997 | donde empieza la inflación de la zona euro |
| Tipo del BCE | 1999 | nace el euro |
| Tipo de la Fed | 2003 | donde empieza la página de la Fed; con banda, se usa el límite de abajo |
| Inflación de la zona euro y de EE. UU. | 1997 y 1950 | la primera tasa a 12 meses y el inicio del «Histórico». En octubre de 2025 el BLS no publicó índice: faltan ese mes y el de un año después |

| Lectura | Fuente | Qué se hace |
|---|---|---|
| Curva de EE. UU. | Tesoro, curva diaria | 10 años menos 3 meses. Solo se piden dos meses: el último día invertida se guarda y se conserva (el primero, 16 oct 2025, se leyó en el Tesoro el 31 dic 2026) |
| Curva de la zona euro | BCE, curva de la deuda con mejor nota (AAA) | 10 años menos 3 meses, con la serie entera desde 2004 |
| M1 y M3 | BCE, crecimiento en 12 meses, y Eurostat | crecimiento menos inflación, del último mes que tienen los dos |
| Tipo del BCE | BCE, facilidad de depósito | desde cuándo, cuántos cambios en el mismo sentido desde el último contrario y, de su lista de decisiones, la última reunión sin cambio (si no se puede leer, no se dice) |
| Tipo de la Fed | Reserva Federal, tabla de cambios | lo mismo, con el extremo bajo de la banda y su calendario de reuniones |
| Inflación de la zona euro | Eurostat, IPCA | tal cual |
| Inflación de EE. UU. | BLS, índice sin desestacionalizar | variación en 12 meses. Octubre de 2025 no existe: no se rellena |

`node scripts/termometro-prueba.mjs` comprueba los cálculos sin red, y con `--navegador`, las frases y la tarjeta.

#### Reglas de «Qué hizo cada activo otras veces»

La tabla está en «Histórico». Sus datos (`data/veces.json`) los escribe `node scripts/historico.mjs --veces`, a mano y una vez al año, después de `historico.mjs`; los cálculos están en `scripts/veces.mjs`. Solo guarda resultados, nunca las series de French. «Se cumple hoy» lo calcula la página (`vecesHoy`, en `app.js`).

Fijadas el 31 de diciembre de 2026, antes de calcular ningún resultado por activo. Se publican todos los casos, salgan como salgan, y no se cambian después de ver los resultados.

| Caso | Regla, mes a mes | Datos |
|---|---|---|
| Curva invertida | media del mes por debajo de 0 | EE. UU., 10 años menos 3 meses: Reserva Federal (vía FRED) hasta 1989, pasada a rentabilidad, y Tesoro desde 1990: `data/curva.json` |
| Condiciones financieras estrechas | media del mes entre el 20 % más alto desde 1980 | CISS del BCE |
| Tipos bajando y tipos subiendo, zona euro | 0,25 puntos o más, frente a seis meses antes | tipo de descuento del Bundesbank hasta 1998 y facilidad de depósito del BCE desde 1999; no se comparan entre sí, así que no hay dato en la primera mitad de 1999 |
| Tipos bajando y tipos subiendo, EE. UU. | igual | tipo efectivo de los fondos federales, media del mes |
| Inflación por encima del 3 % y del 4 % | variación en 12 meses | Alemania hasta 1995 y zona euro desde 1996, la serie que ya usa el panel |

- **Episodio:** tres meses seguidos o más. Dos separados por menos de 12 meses cuentan como uno.
- **Resultado:** los 12 meses que siguen al final del tercer mes. Si aún no han pasado, el episodio no cuenta.
- **Por activo:** mediana, peor, mejor y número de episodios. Con menos de cinco se dice en la propia casilla.
- **Cambio de presentación, posterior a los resultados** (31 dic 2026, decidido por el propietario): con menos de cinco episodios la casilla no da mediana, peor ni mejor, sino cada episodio con el mes en que empezó y su resultado. Es más prudente y no cambia ni los casos ni las cuentas.
- **«Se cumple hoy»:** la regla se cumple con el último mes disponible. Es una descripción, sin más.

Precisiones, también escritas antes de calcular ningún resultado por activo:

- **Desde cuándo:** cuentan los episodios cuyo tercer mes es de octubre de 1972 o posterior, cuando ya hay datos de todos los activos que no son bolsa; en las bolsas, de enero de 1991 o posterior. Es la base que ya usa el panel, y deja fuera los años en que el precio del oro estaba fijado.
- **Activos:** los del catálogo que tienen serie en `historico.mjs`, en euros, con y sin inflación. «Cobre y metales industriales» usa el índice de metales básicos, como en el resto del panel. Los demás salen «sin dato».
- **CISS:** el 20 % más alto se calcula con todas las medias mensuales desde 1980, también las posteriores a cada episodio.
- **Tipos:** el oficial, a fin de mes; el de los fondos federales, la media del mes.
- **Referencia:** junto a los casos va lo que hizo cada activo en cualquier periodo de 12 meses desde la misma fecha, para no leer como propio del caso lo que era lo habitual.
- **«Se cumple hoy» en la página:** se calcula con las lecturas diarias. En los tipos, el oficial de hoy frente al de hace seis meses (en EE. UU., el extremo bajo de la banda); en el CISS, la media de las cuatro últimas semanas.

#### ¿Va el dinero por delante del crecimiento?

La tabla de adelantos, también en «Histórico», compara M3, M3 y M1 menos inflación y el CISS con el PIB de la zona euro, y M2 menos inflación con el de EE. UU. `node scripts/adelantos.mjs`, a mano y una vez al año, escribe `data/adelantos.json`.

- **Cuenta:** correlación entre la media de tres meses de la lectura (0, 3, 6 y 12 meses antes) y el crecimiento interanual del PIB de cada trimestre, con todos los años y sin 2020 ni 2021.
- **Margen del 95 %:** 2.000 repeticiones con bloques de 8 trimestres al azar, con semilla fija.
- **Límites, dichos en la página:** tres recesiones en la zona euro, datos ya revisados y varias medidas probadas. Se publican también las que no encajan, y se dice cuál falta.
- **Sin publicar:** el índice de condiciones financieras de la Fed de Chicago (NFCI) también se probó. FRED lo marca «Copyrighted: Citation Required» y el aviso legal de la Fed de Chicago prohíbe crear derivados sin permiso; queda fuera hasta que lo decida el propietario.

Las dos tablas se comprueban con `node scripts/veces-prueba.mjs --navegador`.

### Condiciones de uso de cada fuente

| Fuente | Condiciones | Estado |
|---|---|---|
| BCE, tensión de los mercados (CISS) | [Aviso legal](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html): libre, citando la fuente; si se hacen cálculos, hay que decirlo | leído el 30 dic 2026 |
| BCE y Bundesbank | [Reutilización de estadísticas del SEBC](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html): libre, citando la fuente y sin modificar los datos | leído el 27 dic 2026 |
| Eurostat, en el termómetro | [Copyright](https://ec.europa.eu/eurostat/help/copyright-notice): libre, también con fines comerciales, citando la fuente | leído el 28 dic 2026 |
| Reserva Federal (cambios de tipos) | [Aviso](https://www.federalreserve.gov/disclaimer.htm): dominio público, citando a la Junta. Se usa esta página y no la Fed de Nueva York, que obliga a incluir su propio texto legal | leído el 31 dic 2026 |
| BLS (inflación de EE. UU.) | [Dominio público](https://www.bls.gov/bls/linksite.htm), citando la fuente; las [condiciones de su API](https://www.bls.gov/developers/termsOfService.htm) piden la fecha de lectura y una frase que va al pie de la tarjeta | leído el 31 dic 2026 |
| Tipo de descuento del Bundesbank, 1948-1998 (para la tabla por activo) | [Página de la serie](https://www.bundesbank.de/en/statistics/money-and-capital-markets/interest-rates-and-yields/discount-rate-lombard-rate-and-base-rate-651504), `BBIN1.M.DE.BBK.BBKDIS.DEM.ME`; reutilización libre del SEBC, citando la fuente | leído el 31 dic 2026 |
| Fondos federales ([`FEDFUNDS`](https://fred.stlouisfed.org/series/FEDFUNDS)), bono a 10 años ([`GS10`](https://fred.stlouisfed.org/series/GS10)) y letra a 3 meses ([`TB3MS`](https://fred.stlouisfed.org/series/TB3MS)) | Junta de la Reserva Federal, vía FRED: «Public Domain: Citation Requested». Se bajan a mano, una vez al año | leído el 31 dic 2026 |
| BOE | [Aviso legal](https://www.boe.es/informacion/aviso_legal/index.php): permite reutilizar, también con fines comerciales | leído el 27 dic 2026 |
| EIA | [Copyrights and reuse](https://www.eia.gov/about/copyrights_reuse.php): dominio público, citando la fuente y la fecha | leído el 27 dic 2026 |
| Tesoro de EE. UU. | [Avisos del sitio](https://home.treasury.gov/subfooter/site-policies-and-notices): no dice nada expreso; es un dato del Gobierno federal | sin revisar |
| S&P 500 | [Aviso de S&P Dow Jones Indices en FRED](https://fred.stlouisfed.org/series/SP500): prohíbe reproducirlo sin permiso escrito | Se muestra solo el último cierre, copiado a mano y con su fuente; no se publican series. Decisión del propietario: se mantiene mientras la web sea de uso particular y no comercial. La web y el repositorio son públicos, pero el enlace solo se comparte con conocidos. Revisar si eso cambia (más difusión, publicidad o cobro). |
| Nasdaq Composite | [Aviso de Nasdaq en FRED](https://fred.stlouisfed.org/series/NASDAQCOM): exige permiso previo | Se muestra solo el último cierre, copiado a mano y con su fuente; no se publican series. Decisión del propietario: se mantiene mientras la web sea de uso particular y no comercial. La web y el repositorio son públicos, pero el enlace solo se comparte con conocidos. Revisar si eso cambia (más difusión, publicidad o cobro). |
| Oro: Bolsa de Taipéi ([conjunto 32443](https://data.gov.tw/dataset/32443)) y Banco Central de Taiwán ([conjunto 7232](https://data.gov.tw/dataset/7232)) | [Licencia de datos abiertos del Gobierno de Taiwán, 1.0](https://data.gov.tw/en/license): libre para cualquier uso, compatible con CC BY 4.0, con una atribución obligatoria que va en «De dónde sale cada dato»; sin ella, el permiso no vale. Las [condiciones de la web de TPEx](https://www.tpex.org.tw/en-us/gtsm_disclaimer.html) prohíben publicar lo suyo salvo lo que ofrece en ese portal, como esta tabla | leído el 31 dic 2026 |
| Mediana de objetivos (Reuters, en Yahoo Finance) | Cifra suelta citada de una noticia | sin revisar |
| StockAnalysis (Robert Half, Thomson Reuters y la distancia al máximo de ManpowerGroup, en «Sectores») | Cifras sueltas, copiadas a mano, con enlace y la marca «Leído en un agregador»: no se ha podido leer la fuente primaria |
| Nasdaq Emerging Cloud (vía FRED), MSCI Emergentes y Nifty IT (NSE Indices), en «Lo que hizo cada pieza en 2026» | Niveles sueltos, copiados a mano, para calcular la variación: el de partida y el de llegada, y en el de Nasdaq también el del 31 de marzo; no se publica la serie | sin revisar |
| Oro (precio LBMA de la tarde, en la web del Consejo Mundial del Oro) | Dos precios sueltos para calcular la variación. Esa web avisa de que retiró el histórico a petición de ICE Benchmark Administration, que lo administra | sin revisar; no se publica la serie |
| ManpowerGroup (cierres de su web para inversores, en «Sectores») | Dos cierres, para calcular la variación; no se publica la serie | sin revisar |
| Asociación Nuclear Mundial, BryceTech, Wood Mackenzie, War on the Rocks, PwC, Dell'Oro Group, Humanoid.guide, Data Center Knowledge y Modern Materials Handling (en «Cadenas») | Cifras sueltas, con enlace; no se publican series ni tablas enteras | sin revisar |

## Comparar carteras

En «Mi cartera» se pueden comparar hasta cuatro carteras guardadas en ese navegador: un gráfico año a año en el escenario que elijas y una tabla con el peor, el típico (el del medio) y el mejor de los cinco escenarios. Todas usan el plazo y el importe de la página, aunque se guardaran con otros. Van en el orden en que se guardaron, no de mejor a peor. El apartado se abre con «Guardar y comparar carteras», y la comparación sale cuando hay al menos dos.

## Disposición de «Mi cartera»

A la izquierda, la cartera en una sola tarjeta: una fila por activo con su peso, sus euros, el deslizador y el peor y el mejor escenario. A la derecha, lo que quedaría al plazo elegido, los cinco escenarios y los botones para jugar una partida y para guardar y comparar. Lo que se usa menos está a un clic:

- «⋯», en cada fila: bajar o subir de 5 en 5 puntos, fijar el peso y quitar el activo. Un peso fijado enseña su candado en la fila; al pulsarlo se suelta.
- «Plantillas», en la cabecera de la tarjeta.
- «Otro», junto a los plazos de 1, 3, 5 y 10 años: cualquier plazo de 1 a 10. El elegido sale en su orden («7 años», entre 5 y 10).
- Debajo de los botones: el camino año a año, el anillo por grupos, lo peor que ya ha pasado y qué significa cada escenario.

Quien entra sin ninguna cartera, ni en curso ni guardada, la ve vacía, con las cuatro plantillas a la vista. Son ejemplos de reparto puestos a mano, no recomendaciones: lo dice cada una al dejarla pulsada, y también «Advertencias». Quien ya tenía una cartera la conserva.

## Qué ha cambiado desde tu última visita

Un bloque plegable arriba de «Mi cartera». Describe lo que ha cambiado y no dice qué hacer. Todo sale de los datos que la página ya carga.

**Cuándo sale.** En la primera visita no sale: solo se guarda el punto de partida. Después, si no hay cambios, una línea: «Sin cambios desde el (fecha)». Se compara con lo último que se enseñó hace seis horas o más. Así, recargar no borra el resumen; cada cambio sigue a la vista seis horas como poco desde que se enseña por primera vez; y quien entra cada tres horas ve todos los cambios sin que se acumulen. El punto de comparación solo avanza si el resumen ha estado a la vista: entrar por otra pestaña no cuenta. «Visto» lo pliega hasta que haya algo que no estuviera al pulsarlo.

**Qué cuenta como cambio.** Son reglas fijas: un cambio de estado, no cualquier movimiento de una cifra. Salen en este orden, cinco líneas como mucho y las demás en «Ver el resto»:

| Línea | Cuenta como cambio | Fecha que lleva |
|---|---|---|
| Alarma | no se cumplía en la visita anterior y ahora sí. No cuentan la que se crea ya cumplida ni la que deja de cumplirse | la del dato |
| Curva de tipos (EE. UU. y zona euro) | pasa de sin invertir a invertida (por debajo de cero), o al revés | la del dato |
| M1 y M3 menos inflación | pasa de crecer más que los precios a crecer igual o menos, o al revés, con un decimal | el mes del dato |
| Tipos del BCE y de la Fed | cualquier cambio del tipo oficial | desde cuándo rige |
| Inflación (zona euro y EE. UU.) | pasa del 2, del 3 o del 4 %, o deja de pasar, con un decimal. Un 3,0 % justo no pasa del 3 % | el mes del dato |
| Tensión en los mercados | la media de las últimas cuatro semanas pasa del umbral de «Qué hizo cada activo otras veces» (`umbral_ciss`, en `data/veces.json`), o deja de pasar | la del dato |
| Informe del día | hay uno con fecha posterior al último que había. Enseña su marca («Revisado» o «Sin revisar») y los titulares de los puntos que tocan a activos de la cartera | la del informe |
| Titulares | cuántos de los que hay en «Últimos titulares» no estaban en la visita anterior y tocan a activos de la cartera, según el filtro. Se buscan de los doce activos del catálogo (en el de bitcoin entran las criptomonedas en general). De los activos propios no se buscan, y el resumen lo dice | la del más reciente |
| Supuestos | cambia alguna rentabilidad o la inflación de un escenario. Añadir un activo al catálogo no cuenta | `cambio`, en `data/escenarios.json`. `node scripts/escenarios-prueba.mjs` falla si cambian las cifras y no la fecha |

**Un dato que falta o que no se pudo leer no es un cambio:** se conserva su último estado conocido y se compara cuando vuelva. Tampoco lo es un dato que se ve por primera vez. Los titulares se cuentan aparte en cada idioma, porque salen de fuentes distintas.

**Privacidad.** La hora y los estados vistos se guardan solo en el navegador (`panel-inversion:visita`), y «Restablecer» los borra. Si el almacenamiento falla, está vacío o lo guardado no vale, la página actúa como en la primera visita.

Lo comprueba `node scripts/visita-prueba.mjs`.

## «Cómo funciona»: tutorial, recorrido y glosario

«Cómo funciona», en la barra de arriba, abre un menú con tres opciones: «Aprender a invertir» (el tutorial), «Recorrido por el panel» y «Glosario».

### Tutorial y glosario

Ocho pasos cortos para quien nunca ha invertido, cada uno con un dibujo, un título y tres frases, y un glosario con las diez palabras que más salen. Explica, y no recomienda activos ni repartos.

- **La tarjeta** («¿Primera vez?») sale arriba de «Mi cartera» a quien llega sin nada guardado. Se queda hasta que conteste o, al volver, tenga ya una cartera. Terminar, saltar, cerrar o «No, gracias» la quitan para siempre; «Restablecer» la vuelve a ofrecer.
- **«Aprender a invertir»**, en el menú, lo abre desde el primer paso cuando se quiera. El glosario está a un clic en todos los pasos, y el último ofrece el recorrido.
- **El ejemplo** del paso 7 reparte 100 € entre la bolsa mundial y la liquidez, a 5 años. Usa los mismos supuestos y las mismas cuentas que «Mi cartera», lleva la marca «Supuesto» y no toca la cartera de nadie.
- **Para moverse:** los botones, las flechas del teclado, Escape para cerrar y el gesto de «atrás» del móvil, que retrocede un paso y en el primero cierra el tutorial sin salir de la página.
- **Privacidad.** Solo se guarda en el navegador si ya se ha contestado (`panel-inversion:tutorial`). Con el almacenamiento bloqueado, la tarjeta sale en cada visita.

Las explicaciones del glosario (`glos.*.que`, en `i18n/`) son las mismas que salen al dejar pulsada esa palabra en el panel. Lo comprueba `node scripts/tutorial-prueba.mjs`.

### Recorrido por el panel

Nueve pasos sobre la página de verdad: se oscurece todo menos lo que se explica, y un globo al lado (en el móvil, abajo) lo cuenta en dos frases como mucho. Cambia solo de pestaña y se desplaza hasta cada elemento.

- **Ejemplo temporal.** Enseña una cartera de ejemplo a partes iguales (liquidez, deuda pública, oro y bolsa mundial), con 10.000 € a 5 años y la marca «Ejemplo». No es una propuesta.
- **Nada se guarda.** Al terminar o saltar vuelve lo que había: cartera, plazo, importe, pestaña, series y posición. Mientras dura no se escribe nada en el navegador, así que recargar o cerrar a mitad tampoco deja rastro, y no cuenta como visita.
- **Animación.** El foco se desliza en 320 ms; en el paso 4 el deslizador se mueve solo y en el 7 se resalta una línea. Con «Reducir movimiento», todo cambia al instante y sin demostraciones.
- **Para moverse:** los botones, las flechas, Escape para salir y «atrás», que retrocede un paso.
- **Si un elemento no existe o está oculto,** ese paso se salta.

Lo comprueba `node scripts/recorrido-prueba.mjs`.

## Disposición de «Histórico»

A la izquierda, las series con casillas; a la derecha, el gráfico, con la frase que resume el tramo como título. A la vista están metales, bolsa, deuda y liquidez, y las recesiones y la curva de tipos. En «Más opciones» están las demás series (índices de metales, deuda por países, bolsa mensual e inflación), los años, la escala, la base 100 y la zona de las recesiones y de la curva. Debajo del gráfico se despliega el valor final de cada serie, con los botones para ocultarla o dejarla sola.

## Disposición de «Hoy»

Arriba, nueve lecturas en cinco tarjetas; al pulsar una sale su gráfico. Debajo, a la izquierda, el informe del día: de cada punto se ve el titular y la primera frase, y un clic abre el resto, con las fuentes. A la derecha, siete mercados y dos titulares, con los demás a un clic.

## Desde que creaste la cartera

La píldora de «Mi cartera», y la última columna de la comparación, dicen cuánto habría cambiado desde el día en que se creó la parte de la cartera que se puede medir, y qué parte es: «▲ +1,0 % en el 60 % de tu cartera con seguimiento». De lo demás no dicen nada. Si la parte medida es menos de la mitad, la cifra va en texto normal, sin flecha ni color. Al pulsar la píldora sale la lista de activos en tres grupos (con dato, con sus fechas; los que esperan su primer dato; sin seguimiento) y se elige entre porcentaje y euros. Es un cálculo con índices de referencia, no el resultado de ningún producto real. La fecha y los pesos de partida se guardan solo en el navegador; si cambias los pesos, pregunta si la cuenta empieza de nuevo.

| Activo | Serie | Frecuencia |
|---|---|---|
| Liquidez | Índice compuesto del €STR, Banco Central Europeo | diaria |
| Deuda pública a medio plazo | Curva de deuda AAA de la zona euro a 5 años, Banco Central Europeo; el rendimiento de tenerla es un cálculo propio | diaria |
| Oro, plata y cobre | Banco Mundial, medias mensuales pasadas a euros | mensual: no se mueven hasta que sale la media del mes siguiente |
| Bolsa mundial y mercados emergentes | Banco Mundial (GEM), bolsa de los países de renta alta y de los países en desarrollo, en euros. Son índices de referencia, no las bolsas que dice el nombre del activo | mensual, con unos cuatro meses de retraso: hasta que sale un mes posterior al de la creación de la cartera, salen en «Esperan su primer dato» |

Los demás salen en «Sin seguimiento». No tienen serie la bolsa europea (el Banco Mundial solo da países sueltos y no se compone aquí un índice con ellos), la infraestructura de IA, la cuántica, la nuclear ni bitcoin: no se ha encontrado ninguna fuente al día con licencia clara y que permita la lectura automática. `data/seguimiento.json` lo escribe `scripts/mercado.mjs` con `scripts/seguimiento.mjs`, a base 100 y nunca como precios; `node scripts/seguimiento-prueba.mjs` comprueba los cálculos sin red.

## Zonas y pestañas

| Zona | Pestañas |
|---|---|
| Invertir | Mi cartera, Por plazo, Partida |
| Explorar | Histórico, Cadenas, Qué se movió a la vez |
| Actualidad | Hoy, A fondo, Alarmas, Fechas |

El panel abre en «Mi cartera» o en la última pestaña usada, y «atrás» recorre las pestañas. Los enlaces directos (`#hoy`, `#cadenas`…) valen para cualquier pestaña o apartado. El plazo, el importe y «Descontar la inflación» solo salen en «Invertir». Al dejar pulsada una zona, una pestaña o una marca, al pasar el ratón o al llegar con el teclado, sale una frase que la explica. Las advertencias están resumidas en una línea al pie de cada pestaña y completas, por zonas, a un clic («Ver todas las advertencias»); no se abren solas. Al lado está «Restablecer». En cada apartado, el detalle está en «Cómo leer esto».

## Partida

En la pestaña «Partida», o en «Mi cartera», el botón «Jugar una partida» deja avanzar año a año con una copia de una cartera, sin saber cuál de los cinco escenarios ha tocado (o eligiéndolo a mano). En la lista de carteras guardadas, «Jugar» empieza al momento con esa cartera, su importe y su plazo, y un escenario al azar, sin cambiar la que está abierta. Cada año, un solo botón sigue igual y avanza; antes de pulsarlo se puede cambiar el reparto o volver al inicial. Al final se descubre el escenario y se ve qué habría pasado sin tocar nada y el rango entre el peor y el mejor escenario. «Salir del modo partida», arriba, está siempre a la vista; con la partida a medias, pide confirmación.

Las cifras son los mismos supuestos inventados del resto de la página, sin azar: una partida no predice nada ni recomienda ningún reparto. Los cambios de reparto no cuentan comisiones ni impuestos. Los titulares de cada año están en `i18n/`, en las claves `juego.tit.*`.

Al empezar se puede elegir «Un periodo real»: el panel saca al azar un tramo del histórico, no dice cuál y la cartera avanza con lo que ocurrió esos años, descontando (o no) la inflación que hubo. Al final se descubre el periodo, con los episodios de «Histórico» que caían dentro. Usa solo series ya publicadas en `data/series.json` y `data/jst.json`: la bolsa de EE. UU. hace de «mundial» y la alemana, de «europea», porque las de Kenneth French no se pueden redistribuir. Los activos sin serie (emergentes, IA, cuántica, nuclear, bitcoin y los propios) no pueden jugarse y el resto se reescala a 100. Los periodos van de 1973, cuando empieza el bono alemán, a 2015, hasta donde está comprobada la bolsa de EE. UU.: hay 39 de cinco años, y muchos comparten años.

La cartera de la partida se ve en filas, como en «Mi cartera»: cada activo, con su parte, lo que vale y lo que ha cambiado ese año. La decisión va debajo y el aviso, al pie.

### Comparar partidas

Las partidas terminadas se guardan solas en el navegador, hasta 20; con el cupo lleno, se elige cuál quitar. En «Comparar partidas», que se abre con su botón cuando hay al menos dos, se les puede cambiar el nombre, borrarlas una a una, repetirlas (misma cartera, plazo e importe, y un escenario o un periodo al azar) y superponer hasta cuatro, con un ◆ en cada cambio de reparto. Si empezaron con importes distintos, el gráfico va a base 100; la tabla va siempre en euros.

Las cifras son las que se vieron al jugar. Si después cambian los supuestos de ese escenario o los datos de ese periodo, la partida lleva la marca «Supuestos anteriores» o «Datos anteriores». «Restablecer», al pie de cada pestaña, borra las partidas guardadas, tras pedir confirmación; las carteras se quedan.

## Histórico

La pestaña del plazo compara los escenarios con lo que ya ha pasado: el peor, el típico (la mediana) y el mejor resultado del importe que hayas escrito en todos los periodos de esa duración desde 1991, en euros.

El interruptor «Descontar la inflación» vale para la zona «Invertir» y para el gráfico «Histórico», donde está entre sus ajustes. Activado (así empieza la página), todo va en euros de hoy: a cada escenario se le descuenta su propia inflación (`data/escenarios.json`), que es un supuesto, y al histórico, la inflación que hubo. Desactivado, nada se descuenta. `historico.json` guarda las dos versiones, porque el peor periodo puede ser otro (campos `sin_`). Las correlaciones van siempre sin descontar.

Los escenarios se ajustaron el 28 de diciembre de 2026 mirando este histórico: compararlos con él ya no es una prueba independiente. Los cuatro activos sin histórico se ajustaron por analogía. La página lo avisa.

**Regla de los años 6 a 10 (31 de diciembre de 2026).** En «Deuda e inflación» y «Pinchazo de la IA», del año 6 al 10 la rentabilidad real de cada activo es la menor de dos: cero, o la que el escenario ya tenía. Es decir, `largo` nunca pasa de la inflación de ese escenario en `escenarios.json`. Los otros tres escenarios y los cinco primeros años no cambian. Sale de comparar el peor escenario con lo peor del histórico desde 1991: a 7 y 10 años, varios activos se recuperaban demasiado pronto. Al ser la menor de dos, la regla no puede mejorar ningún resultado: la liquidez, que ya rendía menos que la inflación, se queda como estaba. `node scripts/escenarios-prueba.mjs` compara cada activo, escenario y plazo con los supuestos de antes (`scripts/escenarios-antes.json`) y falla si alguno sale mejor. Los activos propios conservan la rentabilidad que puso cada persona. Un activo nuevo del catálogo también debe cumplirla.

Para la liquidez, la deuda y los metales se añade lo peor de toda la serie. El pasado no predice el futuro, y la página lo dice.

| Activo | Serie | Desde |
|---|---|---|
| Liquidez | Bundesbank, dinero a 3 meses en Fráncfort; desde 1999, facilidad de depósito del BCE | 1959 |
| Deuda pública europea | Bundesbank, bono alemán a 5 años, calculado a partir de su tipo | 1972 |
| Oro, plata y metales | Banco Mundial, precios mensuales (metales: índice de metales básicos) | 1960 |
| Bolsa mundial, europea y emergente | Kenneth French, con dividendos (la mundial, solo países desarrollados) | 1991 (base común) |
| IA, cuántica, nuclear y bitcoin | Sin histórico suficiente: se piden 20 años | – |

La inflación es la alemana del Bundesbank hasta 1995 y la de la zona euro de Eurostat desde 1996. Antes de 1999 se usa el marco convertido a euros a 1,95583. No se descuentan comisiones ni impuestos.

### El gráfico

La pestaña «Histórico» superpone series desde 1950, en euros y a base 100 al empezar el tramo elegido. El gráfico empieza y acaba donde las series elegidas, y encima una frase dice en cuánto se quedaron 100 € en la que menos y en la que más.

El tramo son años enteros, uno como mínimo, y se elige con los desplegables, con los botones (últimos 5, 10 o 20 años, o todo), arrastrando sobre el gráfico, con la rueda, con un pellizco o con el teclado. Con el gráfico ampliado, arrastrar lo desplaza. Con «Base 100 al inicio del tramo visible», todas las series valen 100 en la primera fecha en que todas las elegidas tienen dato; si es posterior al inicio del tramo, la página lo avisa y deja ver cada una desde su propio inicio, aunque entonces no son comparables. La base 100 se recalcula al soltar, no durante el movimiento. Sin «Base 100 al inicio del tramo visible», cada serie vale 100 en su primer dato y los valores no cambian al moverse. La línea de la correlación se acerca y se aleja igual.

En la leyenda, un clic oculta o muestra una serie y un doble clic, o «Solo esta», la deja sola. Los valores se leen como 100 € invertidos, como veces lo invertido o como rentabilidad anual media, y el eje vertical cambia con la lectura; la rentabilidad anual es un número por serie, no una línea, así que ahí el eje se queda en veces. Se pueden elegir hasta 8 series, para que los colores se distingan.

Los colores (`--serie-*`, en `base.css`) siguen lo que representa cada serie: oro dorado, plata gris, cobre cobrizo y, en cada país, uno de su bandera; Alemania va en negro en el tema claro y en blanco en el oscuro. La bolsa y la deuda de un país comparten color y marca (círculo, EE. UU.; cuadrado, Alemania; triángulo, España) y se distinguen por el trazo: continuo o a rayas.

| Series | Fuente | Periodo |
|---|---|---|
| Oro, plata, cobre e índices de metales preciosos y básicos | Banco Mundial | mensual, desde 1960 |
| Liquidez y deuda alemana a 5 años | Bundesbank y BCE | mensual, desde 1959 y 1972 |
| Precios en Alemania y en la zona euro | Bundesbank y Eurostat | mensual, desde 1950 y 1996 |
| Bolsa de países de renta alta y de países en desarrollo | Banco Mundial (Global Economic Monitor) | mensual, desde 1990 |
| Bolsa y deuda pública de EE. UU., Alemania y España | JST | anual, de 1950 a 2020 |

#### La bolsa mensual del Banco Mundial

`data/bolsa.json` guarda dos agregados del Global Economic Monitor (`DSTKMKTXD`): «High Income Countries» y «Developing Countries». Es una serie aparte: no se une a la anual de JST. La escribe `scripts/mercado.mjs` con `scripts/bolsa.mjs` una vez al día como mucho, y solo si hay un dato nuevo; `node scripts/bolsa.mjs` la rehace entera y `node scripts/bolsa-prueba.mjs` comprueba los cálculos sin red. Se pasa de dólares a euros con el cambio medio de cada mes (Bundesbank hasta 1998 y BCE después).

- **Qué no se sabe:** la fuente solo dice «World Bank staff calculations based on Datastream and IMF International Finance Statistics data». No dice qué índice usa en cada país, qué países entran en cada grupo ni si es el cierre o la media del mes. La página lo avisa siempre que se elige.
- **Qué se ha comprobado aquí** (31 dic 2026, frente a las bolsas de Kenneth French, en dólares y con dividendos): se parece más a la media del mes (correlación de 0,85 y 0,88) que al cierre (0,70 y 0,75), y sube menos: de enero de 1991 a agosto de 2026, un 6,9 % anual frente a un 9,0 % en los países de renta alta, y un 6,4 % frente a un 9,0 % en los países en desarrollo. Encaja con que una parte de los índices no lleve dividendos.
- **Qué no cubre:** no hay agregado mundial ni europeo. Falta enero de 2018 y no se rellena. El 31 de diciembre de 2026 el último mes era agosto.

#### Recesiones y curva de tipos

Son dos selectores, cada uno con EE. UU., zona euro o «No mostrar». «Recesiones» (EE. UU., al entrar) sombrea las de esa zona; «Curva de tipos» (apagada al entrar) la dibuja en una banda bajo el gráfico, con su propia escala: nunca en un segundo eje. Van siempre con el aviso de que no anuncian lo que viene.

| Dato | Fuente | Detalle |
|---|---|---|
| Recesiones de EE. UU. | [NBER](https://www.nber.org/research/data/us-business-cycle-expansions-and-contractions) | Por meses. «Permission to copy is granted, provided attribution of source is given» |
| Recesiones de la zona euro | Fechas del CEPR en documentos del BCE: [boletín de abril de 2009](https://www.ecb.europa.eu/pub/pdf/other/mb200904_focus06.en.pdf) y [Occasional Paper 354, de 2024](https://www.ecb.europa.eu/pub/pdf/scpops/ecb.op354~c8083b0b57.en.pdf) | Por trimestres, desde 1970. La web del CEPR no admite la lectura automática. De la de 2011 el BCE da el inicio (T4), no el pico; el final de la de 2020 es el que calcula el BCE |
| Curva de EE. UU. | Reserva Federal, vía FRED (`GS10` y `TB3MS`), hasta 1989; Tesoro desde 1990 | Media de cada mes, desde abril de 1953 |
| Curva de la zona euro | BCE, deuda con nota AAA | Media de cada mes, desde septiembre de 2004 |

- `TB3MS` viene al descuento: se pasa a rentabilidad (365·d / (360 − 0,91·d)) para compararla con la del Tesoro. Donde se solapan, desde 1990, las dos curvas difieren 0,01 puntos de media y 0,13 como mucho.
- El sombreado va del final del mes (o trimestre) del pico al final del valle.
- `data/curva.json` lo escribe entero `node scripts/curva.mjs`, a mano y una vez al año. Entre medias, la lectura diaria añade cada mes que termina, con los mismos datos diarios (Tesoro y BCE) y la misma media: antes recalcula el último mes guardado y, si no sale igual, no añade nada. `cifras.mjs` avisa si la curva pasa de 75 días.
- En EE. UU. la fuente cambia en enero de 1990, de la Reserva Federal al Tesoro: lo marca una línea de puntos en la banda.
- Las series de «Histórico» se actualizan una vez al año; con la curva a la vista, el eje llega hasta el último mes de la curva.
- `data/recesiones.json` se actualiza a mano, mirando las dos fuentes.
- Se comprueba con `node scripts/recesiones-prueba.mjs --navegador`.

#### El abanico del pasado

Debajo del gráfico, apagado por defecto. Con el tramo de años elegido y el plazo de la barra de arriba, prueba todos los periodos de esa duración (uno por mes de inicio en las series mensuales y uno por año en las anuales) y dibuja, desde el último dato de cada serie, los percentiles 10, 50 y 90 año a año. No es una previsión y la página lo dice siempre al lado.

- Si caben menos de tres periodos sin solaparse, no se dibuja y se explica.
- En las series de JST solo entran los años de `comprobado`: la bolsa de EE. UU. parte de 2015, no de 2020.
- Las series de precios no llevan abanico. No se conecta con «Mi cartera».
- Se calcula en el navegador con las series ya publicadas: no hay archivos nuevos.

#### Límites conocidos

- La bolsa y la deuda por países son anuales y acaban en 2020: no muestra la caída de 2022, y de 1987 y 2020 solo se ve el resultado del año, no el desplome. La página lo avisa.
- **Bolsa con precios medios:** en EE. UU., de 2016 a 2020 JST usa el precio medio del año y no el de cierre, así que su valor de 2020 sale en torno a un 20 % más bajo que con cierres. En España pasa lo mismo de 1987 a 1992 (por eso 1987 sale en positivo).
- **Deuda alemana de 1958 a 1967:** encaja mucho mejor con los tipos medios del año que con los de diciembre. 1968 y 1969 no quedan claros.
- **Deuda española de 1981 a 1990:** apenas recoge los cambios de precio; se comporta casi como si solo cobrara intereses.
- **Sin comprobar**, por falta de datos mensuales con los que comparar: la bolsa alemana antes de 1961, la española antes de 1986, la deuda alemana antes de 1958 y la española antes de 1981.
- Todo esto se ha visto comparando año a año con Shiller y con los índices y tipos mensuales de la OCDE (28 dic 2026); la documentación de JST no lo dice. Shiller y la OCDE se han usado solo para comprobar: no se publica ningún dato suyo. Los datos se dejan como los publica la fuente. Los tramos con precios medios (`medias`) se marcan en el gráfico con puntos y marcas huecas. Los años comprobados están en `comprobado`. Los dos se escriben en `data/jst.json` desde `REVISADO`, en `scripts/historico.mjs`.
- Si a una serie le falta un año, la línea se corta ahí: no se inventa el hueco.
- **Metales:** se publican a base 100, no como precios en dólares. Los precios de origen son de terceros: si alguno reclama, se retiran.

**Para añadir un país de JST** (Reino Unido `GBR`, Francia `FRA`, Italia `ITA`, Japón `JPN`…): pon su código en `PAISES`, en `scripts/historico.mjs`; añade `pais.GBR` a `i18n/es.json` y `en.json` y su color `--serie-gbr` a `base.css`, en los dos temas, y su marca a `MARCA_PAIS`, en `app.js`, y ejecuta el script.

### Las correlaciones

La tabla de la misma pestaña dice qué activos se han movido a la vez y cuáles al revés, de −1 a 1. Solo se guardan los resultados: ninguna serie. Una correlación pasada no garantiza nada y no implica causa.

- **Mes a mes, desde 1991:** los ocho activos con histórico y los tipos (cuánto sube o baja el de la deuda alemana a 5 años). La línea pequeña resume los 5 años anteriores a cada punto.
- **Por países, año a año, de 1973 a 2020:** bolsa y deuda de JST con los tipos, el oro, los metales y la deuda alemana. La línea resume 15 años, porque 5 serían solo 5 datos. Solo entran los años comprobados (`comprobado` en `REVISADO`, en el script): la bolsa de EE. UU. hasta 2015, la de España desde 1993 y la deuda española desde 1991. La casilla lleva el primer año de cada par, y la página explica por qué.
- Los metales son medias del mes y el resto, datos de fin de mes: su relación con lo demás sale más floja de lo que es (con la bolsa mundial, 0,26 mes a mes y 0,40 por trimestres).
- La página dice «apenas ha habido relación» por debajo de 0,2, o de un límite mayor si hay pocos datos.
- Si añades un país de JST, su bolsa y su deuda no entran en la tabla hasta que compruebes qué años usan cierres y lo apuntes en `REVISADO`; actualiza también los textos `cor.desde.*`.

### Actualizarlo, una vez al año

No es automático a propósito: un mes más apenas cambia el resultado y conviene revisarlo.

1. Relee las condiciones de Kenneth French, del Banco Mundial y de JST (tabla de abajo). Si ya no permiten publicar cálculos, no sigas y quita esos activos de `data/historico.json`.
2. Ejecuta `node scripts/historico.mjs` (Node 20 o posterior, sin instalar nada). Tarda unos segundos y enseña cada cifra al lado de la publicada. Si una fuente falla o un resultado es imposible, no guarda nada. Después, `node scripts/curva.mjs`, `node scripts/historico.mjs --veces` y `node scripts/adelantos.mjs`, en ese orden.
3. Revisa las diferencias: lo peor y lo mejor solo deberían cambiar si el último año fue extremo o la fuente ha corregido datos antiguos.
4. Ejecuta `node scripts/idiomas.mjs`, mira la página en local y sube `data/historico.json`, `data/series.json`, `data/jst.json` y `data/correlaciones.json`.

**No subas nunca las series de Kenneth French**, ni al historial: el script las lee en memoria y no las guarda.

| Fuente | Condiciones | Estado |
|---|---|---|
| Kenneth French | [Data Library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html): permite publicar estadísticas y gráficos, prohíbe redistribuir los datos y avisa de que puede retirar el permiso | leído el 28 dic 2026 |
| Banco Mundial | [Condiciones de los datos](https://www.worldbank.org/ext/en/legal/terms-conditions/datasets): CC BY 4.0, salvo los datos de terceros que lo indiquen. Los precios vienen en parte de terceros: se publican a base 100 y se retiran si alguien reclama | leído el 28 dic 2026 |
| Banco Mundial, índice de bolsa (GEM) | [Ficha del catálogo](https://datacatalog.worldbank.org/search/dataset/0037798/global-economic-monitor): CC BY 4.0. Duda: son cálculos del Banco Mundial hechos en parte con datos de Datastream, un proveedor privado, y la ficha no pone ninguna condición aparte. Se publica en euros y a base 100 | leído el 31 dic 2026; aceptada por el propietario |
| JST | [Base de datos](https://www.macrohistory.net/database/): CC BY-NC-SA 4.0. Obliga a citar el artículo, a compartir con la misma licencia y a no darle uso comercial. `data/jst.json` lleva esa licencia y la cita completa | leído el 28 dic 2026 |
| Bundesbank | [Condiciones de uso](https://www.bundesbank.de/en/homepage/user-information/terms-of-use-642972?index=2): libre, citando la fuente y sin alterar los datos | leído el 28 dic 2026 |
| BCE | [Aviso legal](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html): libre; si se hacen cálculos, hay que decirlo | leído el 28 dic 2026 |
| Eurostat | [Copyright](https://ec.europa.eu/eurostat/help/copyright-notice): libre, también con fines comerciales, citando la fuente | leído el 28 dic 2026 |

## Leer los gráficos

Al acercar el cursor o el dedo a una línea, se engrosa y las demás se atenúan; también se resaltan su botón y su leyenda. En el recuadro de valores sale la primera y en negrita. Un clic la deja fijada; otro clic en ella, o fuera, la suelta. Con el teclado, las flechas arriba y abajo cambian de línea, izquierda y derecha cambian de fecha e Intro la fija.

Si el recuadro no cabe sin tapar la línea resaltada, se hace más pequeño y, si tampoco cabe, enseña solo esa serie.

### Pantalla completa

Cada gráfico de líneas tiene en la esquina un botón «Pantalla completa». El gráfico ocupa toda la pantalla con su leyenda, sus controles y sus avisos, y conserva el tramo y lo elegido. Se sale con el mismo botón, con Escape o con el gesto de atrás del móvil. Si el navegador no permite la pantalla completa real (por ejemplo, Safari en el iPhone), ocupa toda la ventana.

## Noticias automáticas

`node scripts/noticias.mjs` (Node 20 o posterior, sin instalar nada) lee los canales de cada idioma (`data/fuentes.json` y `data/en/fuentes.json`) y reescribe `data/noticias.json` y `data/en/noticias.json` con los titulares de los últimos 7 días que encajan en algún bloque de la cartera, sin repetidos y 10 por medio como máximo. Donde el canal lo permite se piden más titulares por lectura: Europa Press, 25 con `&num=50` en su dirección, y TechCrunch, su segunda página (`?paged=2`). El máximo por medio no cambia. Si un canal falla, sigue con los demás y conserva lo que ya había.

Los titulares no se traducen: en español salen de prensa económica y en inglés, de organismos oficiales y de la sección de IA de TechCrunch. Solo se publican titular, medio, fecha y enlace. «Afecta a» es orientativo: sale de las palabras del titular, con las listas de `scripts/filtro.mjs`. La descripción que manda el medio no se usa, porque traía mucho ruido.

- **Palabras ambiguas** («oro», «cobre», «luz», «chip»…): solo cuentan si otra palabra del titular lo confirma («precio», «onza», «Nvidia»…).
- **Plata, cobre, cuántica, nuclear y bitcoin:** «plata» pide un contexto de mercado y se descarta si el titular habla de medallas o campeonatos; «cobre», que también es del verbo cobrar, pide «el cobre», «mina de cobre» u otro metal; «nuclear» pide energía, centrales o residuos y se descarta si habla de armas, guerra o Irán; «cuántico» pide ordenadores, chips o cifrado, y «cripto» suelto, mercado o plataformas. «Metales», sin decir cuál, no se asigna a ninguno. Los mismos descartes valen para los temas del archivo.
- **Máximo de esos cinco:** dos titulares por activo y día (`MAX_POR_ACTIVO`, en `scripts/filtro.mjs`), en los titulares y en el archivo. Cuenta los que solo hablan de alguno de ellos, que van aparte de los 10 por medio y no quitan sitio a los demás. Los que tocan también otro activo del panel entran siempre. Lo ya guardado tiene preferencia, para que la lista no cambie en cada lectura.
- **Relleno** (`RELLENO`): los que salen a diario solo para dar la cotización de esos activos («El precio del Bitcoin hoy») y las predicciones de su precio no se guardan en ningún sitio.
- **Exclusiones** («regla de oro», «red de cobre», «blue chip»…): esas frases se quitan antes de buscar.
- **Fuentes dedicadas a la IA** (`"dedicada": true` en `fuentes.json`, en todos los canales de ese medio; hoy, TechCrunch): hablar de IA no basta. El titular tiene que tocar además empresas cotizadas, chips y centros de datos, inversión, resultados, empleo, energía o regulación (`COTIZADAS` y `ASUNTOS`, en `scripts/filtro.mjs`). Un país emergente o Amazon solos tampoco bastan: tienen que ir con uno de esos asuntos. En los medios generalistas, «IA» sola basta.
- **Repetidos:** si dos medios publican el mismo titular, o casi, con menos de cuatro días de diferencia, sale una vez.

El mismo script guarda en `data/archivo.json` y `data/en/archivo.json` los titulares de los últimos 30 días que tratan de algún tema del panel: IA y chips, bancos centrales y tipos, energía, metales, emergentes, computación cuántica y bitcoin (`TEMAS`, en `scripts/filtro.mjs`). Plata y cobre van en «Metales», y nuclear, en «Energía». Sin tope por medio, con el máximo por activo y día de los cinco anteriores, y con los de más de 30 días borrados. La página lo descarga solo al abrir «Últimos 30 días, por temas», en «Qué está pasando».

Para corregir un titular mal clasificado, cambia las listas, apunta el titular en `scripts/filtro-ejemplos.json` con lo que debe salir y ejecuta `node scripts/filtro-prueba.mjs`, que falla si alguno de los ejemplos deja de cumplirse. Los que llevan `inventado` no son titulares reales: están para los casos difíciles que aún no han salido. El workflow lo ejecuta antes de publicar.

En GitHub, `.github/workflows/noticias.yml` se ejecuta varias veces al día, cuando GitHub lo lanza: está pedido cada 30 minutos, pero GitHub retrasa o se salta la mayoría (4 de unas 60 entre el 27 y el 29 de diciembre de 2026). Guarda en `main` los titulares (y los datos de mercado, una vez al día, desde las 18:00) si cambian y publica la página. Cada ejecución termina con el paso «Resumen por fuente»: una línea por fuente, `bien` o `FALLO` y el motivo. También publica con cada push a `main`. Necesita *Settings > Pages > Source: GitHub Actions*.

Tras un push o al lanzarlo a mano, antes de publicar pasan las pruebas de zonas, cartera, partida, avisos, gráficos, «Explorar» y «Actualidad» en un navegador fijado por versión y sha256, que se guarda en caché. Si alguna falla, no se publica, la ejecución queda en rojo y el resumen dice qué comprobación ha fallado. Las lecturas programadas no las repiten: solo publican si ese mismo código ya las pasó (`scripts/clave.sh`, que mira el contenido de los archivos de la página y no el commit, sin contar los datos que guardan las propias lecturas). Si no consta, quedan en rojo y hay que corregir el fallo o lanzar el workflow a mano. Aunque se pasen solas, hay que pasarlas también en local antes de subir.

### Condiciones de uso de cada medio

| Medio | Condiciones | Estado |
|---|---|---|
| Expansión (Mercados, Economía y Economía digital) | La [página de RSS](https://www.expansion.com/rss.html) ofrece los titulares y presenta el formato como una forma de usarlos en otras webs, pero los [términos](https://www.expansion.com/corporativo/terminos-condiciones-uso.html) (3.4) prohíben reproducir contenidos sin permiso escrito | leído el 29 dic 2026, con esa duda. Se publican solo titular, medio, fecha y enlace. Decisión del propietario: se mantiene mientras la web sea de uso particular y no comercial. La web y el repositorio son públicos, pero el enlace solo se comparte con conocidos. Revisar si eso cambia (más difusión, publicidad o cobro). |
| TechCrunch (sección de IA) | [Condiciones del RSS](https://techcrunch.com/rss-terms-of-use/): permite mostrar lo que trae el canal citando a TechCrunch y enlazando al artículo; prohíbe añadir publicidad, quitar la cita o los enlaces y modificar el contenido. Puede retirar el permiso cuando quiera | leído el 29 dic 2026 |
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

Para deshacer un cambio: `git revert <commit>` y `git push`. El último commit puede ser de las noticias o los datos automáticos: míralo antes con `git log`.

Las carteras, las alarmas, los activos propios, el reparto, la partida en curso y las partidas guardadas de cada persona se quedan en su navegador; no van al repositorio.
