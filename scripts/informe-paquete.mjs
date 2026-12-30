// Prepara los archivos del repositorio aparte del informe automático: el validador, las listas que usa y los vetos de la sesión.
// Es una copia: si aquí cambian las reglas, las personas, los activos o los escenarios, hay que volver a hacerla y subirla. La validación que cuenta es siempre la de este repositorio.
// Uso: node scripts/informe-paquete.mjs <carpeta nueva>
import {cp, mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url)), destino = process.argv[2];
if (!destino) { console.error('Uso: node scripts/informe-paquete.mjs <carpeta nueva>'); process.exit(1); }
await mkdir(destino); // si ya existe, falla: no pisa nada
for (const f of ['scripts/informe.mjs', 'scripts/informe-cifras.mjs', 'scripts/registro.mjs', 'data/activos.json', 'data/escenarios.json', '.claude/skills/informe/personas.json']) await cp(raiz + f, destino + '/' + f);
await cp(raiz + 'informe-automatico/settings.json', destino + '/.claude/settings.json');
await cp(raiz + 'informe-automatico/ENCARGO.md', destino + '/ENCARGO.md');
await writeFile(destino + '/data/informes.json', '[]\n');
await writeFile(destino + '/README.md', `# Borradores del informe automático

Aquí escribe una tarea programada de Claude, en la rama \`claude/informe\`, un solo archivo: \`informe.json\`. Son borradores sin validar ni revisar.

La rama \`main\` solo la cambia una persona. \`ENCARGO.md\` es una copia de consulta: el que vale es el que está pegado en la tarea.
`);
console.log('Listo en ' + destino);
