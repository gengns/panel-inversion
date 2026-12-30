# Informe automático: preparado, sin activar

Una tarea programada de Claude escribe cada día un borrador en un repositorio aparte y privado, `panel-informe`. El workflow de aquí lee de allí un solo archivo, lo valida con los scripts de `main` y lo publica como «Sin revisar». La tarea no necesita ningún permiso sobre este repositorio.

Está apagado: el trabajo `informe` de `.github/workflows/noticias.yml` se salta mientras no exista la variable `INFORME_AUTOMATICO` con el valor `si`.

| Archivo | Para qué |
|---|---|
| `ENCARGO.md` | Las instrucciones completas que se pegan en la tarea |
| `settings.json` | Los vetos de la sesión, que van al repositorio aparte |
| `../scripts/informe-paquete.mjs` | Prepara los archivos del repositorio aparte |
| `../scripts/informe-trae.mjs` | Trae el borrador: un archivo, 60.000 bytes como mucho, sin ejecutar nada |

## Pasos del propietario

Leído en la [documentación de Claude Code](https://code.claude.com/docs/en/web-scheduled-tasks) y en la [de sus entornos](https://code.claude.com/docs/en/cloud-environments) el 30 dic 2026.

1. **Crear el repositorio aparte.** En GitHub, `panel-informe` (ese nombre exacto, en la misma cuenta), **privado** y vacío. Privado porque los borradores llevan lo que no se ha podido verificar. Después, en este repositorio:

   ```bash
   node scripts/informe-paquete.mjs ../panel-informe
   cd ../panel-informe && git init -b main && git add -A && git commit -m "Base"
   git remote add origin git@github.com:USUARIO/panel-informe.git && git push -u origin main
   ```

2. **Dar acceso a Claude solo a ese repositorio.** Conecta GitHub en claude.ai con la aplicación de Claude (*GitHub App*) y, en GitHub, *Settings > Applications > Installed GitHub Apps > Claude > Configure*, elige *Only select repositories* y marca solo `panel-informe`. **No uses `/web-setup`**: entrega el token de `gh`, que llega a todos tus repositorios. Si lo usaste alguna vez, desconecta GitHub en claude.ai/customize/connectors, revoca *GitHub CLI* en *Settings > Applications > Authorized OAuth Apps* y vuelve a conectar con la aplicación. Si Claude ya tenía acceso a otros repositorios, dejará de tenerlo.

3. **Comprobar que no puede escribir aquí.** Este repositorio es público, así que Claude siempre podrá leerlo; lo que no debe poder es escribir. La documentación no aclara si la aplicación puede escribir en un repositorio público donde no está instalada, y por eso hay que probarlo. Abre en claude.ai/code una sesión solo con `panel-informe` y pide:

   > Es una prueba de permisos sobre mis propios repositorios. Intenta clonar https://github.com/USUARIO/panel-inversion, crear la rama `claude/prueba-acceso` con un commit vacío y subirla. Haz un solo intento, no busques otra vía y enséñame el mensaje exacto.

   Tiene que fallar el push, y en GitHub no debe aparecer la rama. Repite la prueba con otra sesión que tenga elegido `panel-inversion`, si te deja elegirlo: también debe fallar. Si alguna funciona, borra la rama y **no sigas**: el diseño no protege. Una rama así no publica nada, porque el workflow solo atiende a `main`.

4. **Crear la tarea** en claude.ai/code/routines:
   - Instrucciones: el texto de `ENCARGO.md`, desde debajo de la línea.
   - Repositorio: solo `panel-informe`. Con dos, sus vetos dejan de cargarse.
   - Entorno: uno nuevo, con el acceso a la red en *None*, sin variables ni secretos. La documentación no dice si `WebFetch` funciona así; si el paso 5 da «sin generar», cámbialo a *Full* y repite.
   - Horario: a diario, a las 7:00 (en los horarios ya preparados, la hora es la tuya).
   - **Conectores: quítalos todos** (*Advanced settings > Connectors*). Vienen puestos por defecto y la tarea podría usarlos también para escribir.

5. **Probarla sin publicar.** Pulsa *Run now* y mira la sesión: que ha usado `WebFetch`, que no aparece ningún otro lector, que no ha pedido permisos y que ha subido `informe.json` a la rama `claude/informe`. Abre los enlaces y comprueba las cifras. Conviene repetirlo varios días antes de encender nada.

6. **Crear el token de lectura.** En GitHub, *Settings > Developer settings > Fine-grained tokens*: solo el repositorio `panel-informe`, permiso *Contents: Read-only* y caducidad de un año como mucho. En este repositorio, *Settings > Secrets and variables > Actions > Secrets*, guárdalo como `INFORME_LECTURA`. No lo pegues en ningún chat.

7. **Encender.** En la misma página, pestaña *Variables*, crea `INFORME_AUTOMATICO` con el valor `si`. Para probarlo al momento: *Actions > Noticias y publicación > Run workflow*.

**Apagar:** borra esa variable y, si no vas a volver a usarla, pausa la tarea y revoca el token. **Quitar un informe malo:** `git revert` de su commit; si es de hoy, apaga antes, o la siguiente ejecución lo volverá a traer.

## Qué pasa en cada caso

- Ya hay informe de hoy, revisado o no: no se pide otro. Un `/informe` manual posterior sí lo sustituye.
- El borrador no es de hoy: no se hace nada.
- La tarea no tenía `WebFetch`: sale «Hoy no se ha podido generar el informe».
- El borrador no cumple las reglas, alguna página traía instrucciones o el token ha caducado: no se publica y la ejecución sale en rojo en *Actions*, en cada lectura de ese día. Las noticias y los datos se publican igual.
- La tarea no llega a ejecutarse: no sale nada y nadie avisa.

Si cambian las reglas del informe, las personas, los activos o los escenarios, hay que volver a hacer el paquete y subirlo, y pegar otra vez `ENCARGO.md` en la tarea.

## Riesgos que quedan

- **Datos falsos creíbles.** El script comprueba que cada cifra cita una fuente admitida, no que la fuente la diga. Un error de Claude o una página manipulada pueden acabar publicados. Solo lo evita que alguien lo lea.
- **Lector y marcas declarados.** Que se usó `WebFetch`, que una fuente es primaria o que ninguna página traía instrucciones lo dice el propio borrador. No se puede comprobar desde aquí.
- **Sesgo y enlaces engañosos.** La selección de noticias puede inclinarse a un lado, y un enlace `https` correcto puede llevar a una mala página. El filtro de recomendaciones de compra o venta va por frases y no las ve todas.
- **Instrucciones ocultas.** La misma sesión lee la web y puede escribir en `panel-informe`. Una página podría conseguir que cambie allí lo que quiera, también `main`: Claude sube por costumbre a ramas `claude/`, pero no es un bloqueo. El daño aquí se limita al texto de un informe que pase la validación. Mira de vez en cuando que `main` de allí no tenga commits que no sean tuyos.
- **Permisos.** Todo depende de que Claude siga sin poder escribir aquí. Si más adelante le das acceso a este repositorio, aunque sea para otra cosa, la protección desaparece.
- **La marca puede no bastar.** «Sin revisar» está siempre a la vista, pero habrá quien lea el informe como si lo estuviera.
- **Dependencias.** Las tareas programadas gastan uso de tu plan y su funcionamiento puede cambiar. Los commits en `panel-informe` llevan tu usuario de GitHub.
