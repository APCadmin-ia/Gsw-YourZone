// Pantalla «Mis contratos» del eventual: de aquí salen el escalón (art. 24) y la antigüedad (art. 20).
import * as D from './datos.js';
import * as X from './economico.js';
import * as E from './eventual.js';
import * as R from './eventual-reglas.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, vibrar, ICO, IC } from './ui.js';

const fechaEs = (k) => k.split('-').reverse().join('/');
const num = (n) => String(Math.round(n * 10) / 10).replace('.', ',');

/** Tramo de hoy (o null si faltan datos) */
export function tramoHoy(cfg = R.config()) {
  return R.tramoEn(D.iso(D.hoy()), cfg, E.jornadas().filter((j) => !j.anulado).map((j) => j.fecha));
}

export function resumenEventual(cfg = R.config()) {
  const t = tramoHoy(cfg);
  if (!t) return 'Sin completar';
  const x = R.TRAMOS[t.tramo - 1];
  return `${x.nombre}: ${x.regla}`;
}

/** Explicación corta de dónde está en la escala */
function progreso(cfg) {
  const t = tramoHoy(cfg);
  if (!t) return 'Apunta cuándo empezaste para saber qué escalón te corresponde.';
  const x = R.TRAMOS[t.tramo - 1];
  const falta = t.tramo >= 5 ? '' : ` Llevas en este tramo ${num(t.meses)} de ${R.MESES_TRAMO} meses y ${t.dias} de ${R.DIAS_TRAMO} días trabajados apuntados: pasas al siguiente con lo que llegue antes.`;
  return `Ahora: ${x.nombre.toLowerCase()} (${x.regla}).${falta}`;
}

export function hojaContratos(alGuardar, previa = '') {
  const datos = X.datosEconomicos();
  if (!datos) { toast('Los datos económicos no están disponibles ahora mismo.'); return; }
  const cfg = R.config();
  const cats = datos.tablas[datos.tablas.length - 1].quinquenios.map((x) => x.categoria);
  let filas = cfg.contratos.length ? cfg.contratos.map((c) => ({ ...c })) : [{ desde: previa, hasta: '' }];
  const hoy = D.iso(D.hoy());
  const v = h(`<div class="form-hoja"><h3>Mis contratos</h3>
    <div class="sub">De aquí salen tu escalón y tu antigüedad. Apunta cada contrato; si sigues trabajando, deja «Hasta» vacío. Si te fuiste por tu voluntad o te sancionaron, apunta solo desde que volviste. Se guarda solo en este móvil.</div>
    <div class="ev-contratos"></div>
    <button class="mini" data-a="mas">${IC.mas} Añadir contrato</button>
    <label><span class="etiqueta-mini">Mi categoría (para los quinquenios)</span><select class="campo" id="c-cat">${cats.map((c) => `<option${c === cfg.categoria ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label><span class="etiqueta-mini">Mi tramo de escalón</span><select class="campo" id="c-tramo"><option value="">Automático, según mis contratos (recomendado)</option>
      ${R.TRAMOS.map((t) => `<option value="${t.n}">Lo pongo yo: ${esc(t.nombre.toLowerCase())} (${esc(t.regla)})</option>`).join('')}</select></label>
    <label class="c-desde-fila" hidden><span class="etiqueta-mini">Estoy en ese tramo desde</span><input type="date" class="campo" id="c-desde" value="${cfg.tramoManual?.desde || hoy}"></label>
    <p class="ayuda" id="c-progreso"></p>
    <button class="boton" id="c-ok">Guardar</button></div>`);
  const caja = $('.ev-contratos', v), tramo = $('#c-tramo', v), desde = $('#c-desde', v);
  tramo.value = cfg.tramoManual ? String(cfg.tramoManual.tramo) : '';
  const leer = () => R.limpiarConfig({
    contratos: filas.filter((c) => c.desde), categoria: $('#c-cat', v).value,
    tramoManual: tramo.value ? { tramo: +tramo.value, desde: desde.value } : null,
  });
  const vista = () => { $('.c-desde-fila', v).hidden = !tramo.value; $('#c-progreso', v).textContent = progreso(leer()); };
  const pintar = () => {
    caja.innerHTML = filas.map((c, i) => `<div class="ev-contrato" data-i="${i}">
      <label><span class="etiqueta-mini">Desde</span><input type="date" class="campo" data-c="desde" value="${c.desde}"></label>
      <label><span class="etiqueta-mini">Hasta</span><input type="date" class="campo" data-c="hasta" value="${c.hasta}"></label>
      <button class="icono-btn" data-a="quitar" aria-label="Quitar contrato">✕</button></div>`).join('');
    vista();
  };
  v.addEventListener('change', (e) => {
    const f = e.target.closest('.ev-contrato');
    if (f && e.target.dataset.c) filas[+f.dataset.i][e.target.dataset.c] = e.target.value;
    vista();
  });
  v.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'mas') {
      if (filas.length >= R.MAX_CONTRATOS) { toast('Has llegado al máximo de contratos'); return; } filas.push({ desde: '', hasta: '' }); pintar(); }
    if (a === 'quitar') { filas.splice(+e.target.closest('.ev-contrato').dataset.i, 1); pintar(); }
  });
  $('#c-ok', v).onclick = () => {
    const mal = filas.find((c) => (c.hasta && !c.desde) || (c.hasta && c.hasta < c.desde));
    if (mal) { toast('Revisa las fechas: «Hasta» no puede ser antes que «Desde»'); return; }
    if (tramo.value && !desde.value) { toast('Pon desde cuándo estás en ese tramo'); return; }
    R.guardarConfig(leer());
    cerrarHoja(); vibrar(); toast('Contratos guardados'); alGuardar?.();
  };
  pintar();
  abrirHoja(v);
}

/** Desplegable de Ajustes para el eventual (sustituye a «Mis datos de nómina») */
export function tarjetaContratos(alGuardar, previa = '') {
  const cfg = R.config(), antig = R.fechaAntiguedad(cfg);
  const filas = cfg.contratos.map((c) => `<div class="cambio-item"><span class="fila-texto"><b>${fechaEs(c.desde)} – ${c.hasta ? fechaEs(c.hasta) : 'sigo'}</b></span></div>`).join('');
  const det = h(`<details class="grupo" id="g-nomina-datos" data-id="aj-nomina">
    <summary><span class="ico">${ICO.nomina}</span><span><b>Mis contratos y escalón</b><small>${esc(resumenEventual(cfg))}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <div class="lista-cambios">${filas || '<div class="grupo-vacio">Aún no has apuntado ningún contrato.</div>'}</div>
      <p class="ayuda">${esc(progreso(cfg))}${antig ? ` Antigüedad desde el ${fechaEs(antig)}.` : ''}</p>
      <button class="boton secundario pequeno" data-a="contratos">${cfg.contratos.length ? 'Cambiar mis contratos' : 'Poner mis contratos'}</button>
    </div></details>`);
  det.onclick = (e) => { if (e.target.closest('[data-a="contratos"]')) { vibrar(); hojaContratos(alGuardar, previa); } };
  return det;
}
