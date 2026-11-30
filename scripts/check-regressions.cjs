const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'herramientas.html'), 'utf8');
const finiquito = html.slice(html.indexOf('    function calcularFiniquito()'), html.indexOf('    function renderFiniquito('));

const casos = [
  ['2020-01-01', '2026-07-01', 6],
  ['2020-01-01', '2026-07-02', 7],
  ['2020-01-01', '2026-08-01', 7],
  ['2020-01-01', '2026-01-01', 6],
  ['2026-01-01', '2026-08-01', 0],
  ['2020-01-31', '2026-07-31', 6],
  ['2020-01-31', '2026-08-01', 7],
  ['2020-08-31', '2026-02-28', 5],
  ['2020-08-31', '2026-03-01', 6],
  ['2010-01-01', '2026-07-02', 11],
];
for (const [inicio, fin, esperado] of casos) {
  const campos = { sueldoFin: '1000000', fechaIni: inicio, fechaFin: fin, diasFeriado: '' };
  let resultado;
  const contexto = { Date, Math, $: id => ({ value: campos[id] }),
    onlyNum: s => Number(String(s).replace(/[^\d]/g, '')) || 0,
    document: { querySelector: () => ({ value: 'si' }) },
    alert: mensaje => { throw new Error(mensaje); },
    renderFiniquito: r => { resultado = r; } };
  vm.runInNewContext(finiquito + '\ncalcularFiniquito();', contexto);
  assert.equal(resultado.aniosIAS, esperado, `${inicio} a ${fin}`);
  assert.equal(resultado.ias, esperado * 1000000);
}

const carga = html.slice(html.indexOf('    (function cargarIndicadores()'), html.indexOf('    // Mobile Herramientas accordion'));
const datos = JSON.parse(fs.readFileSync(path.join(root, 'assets/indicadores.json'), 'utf8'));
async function comprobarEstado(datosPrueba, clase) {
  const campos = new Map();
  const $ = id => {
    if (!campos.has(id)) campos.set(id, { value: id === 'afp' ? 'Modelo' : '', textContent: '' });
    return campos.get(id);
  };
  const contexto = { $, Date, Math, Number, String, Object,
    comisionAFP: () => 0.58,
    fetch: async () => ({ ok: true, json: async () => datosPrueba }) };
  vm.runInNewContext(carga, contexto);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal($('apiStatus').className, clase);
}
(async () => {
  const ahora = new Date();
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const periodo = `remuneraciones ${meses[ahora.getMonth()]} ${ahora.getFullYear()}`;
  await comprobarEstado({ ...datos, actualizado: ahora.toISOString(), periodo }, 'api-status ok');
  await comprobarEstado({ ...datos, actualizado: new Date(ahora - 8 * 86400000).toISOString(), periodo }, 'api-status err');
  await comprobarEstado({ ...datos, actualizado: ahora.toISOString(), periodo: 'remuneraciones mayo 2026' }, 'api-status err');
  await comprobarEstado({ ...datos, actualizado: 'fecha inválida', periodo }, 'api-status err');
  for (const nombre of ['index.html', 'herramientas.html']) {
    const contenido = fs.readFileSync(path.join(root, nombre), 'utf8');
    for (const [, script] of contenido.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(script);
  }
  console.log('OK: 10 casos de finiquito, 4 estados de indicadores y sintaxis de las páginas modificadas.');
})().catch(error => { console.error(error); process.exitCode = 1; });
