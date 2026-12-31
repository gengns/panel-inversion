// Comprueba «Mi cartera» y el catálogo en un Chromium sin ventana: node scripts/cartera-prueba.mjs
import {recorre, acaba} from './navegador.mjs';

const uso = async (o) => {
  await o.ve('#cartera'); const pesos = () => o.js('JSON.stringify([state.pesos, Array.from(state.candados)])');
  o.espera('una fila por activo', await o.js('document.querySelectorAll("#constructor .p27-blk").length === Object.keys(state.pesos).length'));
  await o.pulsa('#constructor .p27-blk[data-b="oro"] [data-candado]'); await o.pulsa('#constructor .p27-blk[data-b="global"] [data-paso="5"]');
  o.espera('el botón «+» y el candado funcionan', await o.js('state.candados.has("oro") && state.pesos.global === 30'), await pesos());
  o.espera('mover el deslizador no rehace la fila', await o.js('(() => { const c = document.querySelector("#constructor .p27-blk[data-b=ia]"), r = c.querySelector("input"); r.value = 20; r.dispatchEvent(new Event("input", {bubbles: true})); return c.isConnected && state.pesos.ia === 20; })()'));
  await o.recarga(); o.espera('al recargar sigue el reparto', await o.js('state.pesos.ia === 20 && state.candados.has("oro")'));
  await o.js('document.getElementById("cartera-nombre").value = "Prueba"'); await o.js('document.getElementById("cartera-guardar").click()'); await o.js('new Promise((r) => setTimeout(r, 100))');
  o.espera('guardar una cartera la guarda, con su nombre', await o.js('guardadas("carteras").length === 1 && guardadas("carteras")[0].nombre === "Prueba" && guardadas("carteras")[0].w_ia === state.pesos.ia')); await o.recarga(); o.espera('y sigue ahí al recargar', await o.js('guardadas("carteras").length === 1 && document.querySelectorAll("[data-cartera]").length === 1'));
  await o.pulsa('#catalogo-abrir'); await o.js('document.querySelector("#catalogo [data-b=bitcoin] [data-anade]").focus()'); await o.pulsa('#catalogo [data-b="bitcoin"] [data-anade]');
  o.espera('añadir desde el catálogo', await o.js('state.pesos.bitcoin === 5 && document.activeElement.matches("#catalogo [data-b=bitcoin] [data-quitar]")')); await o.pulsa('#catalogo [data-b="bitcoin"] [data-quitar]'); o.espera('quitar', await o.js('!("bitcoin" in state.pesos)'));
  await o.js('guarda("propios", "propio_1", {nombre: "Mi piso", bien: 5, normal: 2, mal: -3}).then(() => { dialogo.close(); anadeActivo("propio_1"); })');
  o.espera('el activo propio dice que es una estimación', await o.js('document.querySelector("#constructor .p27-blk[data-b=propio_1]").textContent.includes(T("propio.marca"))'));
  o.espera('con la cartera vacía no quedan filas', await o.js('(() => { state.pesos = {}; redibuja(); return !document.querySelector("#constructor .p27-blk") && !document.getElementById("cartera-vacia").hidden; })()'));
};
await Promise.all([recorre('uso', 1366, 'es', uso)]);
acaba('Cartera');
