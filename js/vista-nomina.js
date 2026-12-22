// Sección «Mi nómina»: elige un mes y ves lo que te correspondería cobrar, concepto a concepto y con una frase que lo explica.
// Sirve para los tres tipos de trabajador (el cálculo es común; solo cambian los datos de entrada).
import * as D from './datos.js';
import * as P from './personal.js';
import * as B from './bajas.js';
import * as O from './oficina.js';
import * as E from './eventual.js';
import * as X from './economico.js';
import { perfil } from './usuario.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, vibrar } from './ui.js';

let mesSel = null; // 'AAAA-MM'

/** Meses que se pueden consultar: los del calendario cargado */
const mesesLista = () => D.ANIOS.flatMap((a) => Array.from({ length: 12 }, (_, m) => X.ymDe(a, m)));
const mesPorDefecto = () => {
  const lista = mesesLista(), hoy = D.hoy(), ym = X.ymDe(hoy.getFullYear(), hoy.getMonth());
  return lista.includes(ym) ? ym : lista[0];
};

/** Datos del mes según el tipo de trabajador */
export function usoDelMes(p, ym) {
  const a = +ym.slice(0, 4), m = +ym.slice(5) - 1;
  const hoy = D.hoy();
  const futuro = new Date(a, m, 1) > hoy;
  if (p.tipo === 'relevos') {
    const r = P.resumenMes(p.relevo, a, m, true, B.bajas());
    return { tipo: 'relevos', trabajados: r.trabajados, noches: r.noches, festivos: r.festivos, salidas: r.salidas, bajas: r.baja, horasExtra: 0, futuro };
  }
  if (p.tipo === 'oficina') {
    const r = O.resumenMesOficina(a, m);
    return { tipo: 'oficina', trabajados: r.trabajo, noches: 0, festivos: 0, salidas: 0, bajas: r.baja, horasExtra: r.horas, futuro };
  }
  const c = E.contador(a, m);
  return { tipo: 'eventual', trabajados: c.trabajados, noches: c.nochesTrabajadas, festivos: c.festivosTrabajados, salidas: 0, bajas: 0, horasExtra: 0, pendientes: c.pendientes, futuro };
}

const eur = X.euros;
const pctTxt = (n) => String(n).replace('.', ',');

export function pintarNomina() {
  const panel = $('#panel-nomina');
  if (!panel) return;
  const p = perfil();
  const datos = X.datosEconomicos();
  panel.innerHTML = '';
  panel.append(h('<div class="cabecera-seccion"><h2>Mi nómina</h2><p>Lo que te correspondería cobrar cada mes y por qué. Es una ayuda para que lo compruebes con tu nómina.</p></div>'));
  if (!p || !datos) { panel.append(h('<div class="tarjeta"><p class="ayuda">Los datos económicos no están disponibles ahora mismo.</p></div>')); return; }
  const u = X.usuario();
  const lista = mesesLista();
  if (!mesSel || !lista.includes(mesSel)) mesSel = mesPorDefecto();

  // Selector de mes
  const sel = h(`<div class="tarjeta" data-id="nom-mes"><label><span class="etiqueta-mini">Mes</span>
    <select class="campo" id="nom-mes">${lista.map((ym) => `<option value="${ym}" ${ym === mesSel ? 'selected' : ''}>${esc(X.nombreMes(ym).replace(/^./, (c) => c.toUpperCase()))}</option>`).join('')}</select></label></div>`);
  sel.querySelector('select').onchange = (e) => { mesSel = e.target.value; pintarNomina(); };
  panel.append(sel);

  if (!X.vigente(u.params, mesSel) && !u.params.length) {
    panel.append(h(`<div class="tarjeta" data-id="nom-datos"><h2>Primero, tus datos</h2>
      <p class="ayuda">Para calcular tu nómina necesito tu escalón y, si tienes antigüedad, la categoría de tus quinquenios y la fecha desde la que cuentan. Los encuentras en tu nómina. Se guardan solo en este móvil.</p>
      <button class="boton" data-a="datos">Poner mis datos</button></div>`));
  } else {
    const r = X.calcularMes(mesSel, usoDelMes(p, mesSel), u, datos);
    panel.append(tarjetaResultado(r, u, datos));
    panel.append(tarjetaDatos(u, datos));
  }
  panel.onclick = (e) => { if (e.target.closest('[data-a="datos"]')) { vibrar(); hojaDatos(); } };
}

function tarjetaResultado(r, u, datos) {
  const nombre = X.nombreMes(r.ym);
  if (r.faltan === 'tabla') return h(`<div class="tarjeta"><p class="ayuda">Todavía no tengo las tablas de sueldos de ${esc(nombre)}.</p></div>`);
  if (r.faltan === 'datos') return h(`<div class="tarjeta" data-id="nom-total"><p class="ayuda">Para ${esc(nombre)} no tengo tus datos: los que has guardado empiezan en un mes posterior. Añade tus datos «desde» un mes anterior.</p><button class="boton secundario" data-a="datos">Cambiar mis datos</button></div>`);
  const filas = r.lineas.map((x) => `<div class="nom-linea"><div class="nom-linea-cab"><b>${esc(x.concepto)}</b>${x.estimado ? '<span class="nom-est">estimación</span>' : ''}<span class="nom-imp">${x.importe === null ? '—' : eur(x.importe)}</span></div><small>${esc(x.texto)}</small></div>`).join('');
  const net = r.neto !== null
    ? `<div class="nom-linea nom-desc"><div class="nom-linea-cab"><b>IRPF (${pctTxt(r.pctIrpf)} %)</b><span class="nom-imp">− ${eur(r.irpf)}</span></div></div>
       ${r.ss !== null ? `<div class="nom-linea nom-desc"><div class="nom-linea-cab"><b>Seguridad Social (${pctTxt(r.pctSs)} %)</b><span class="nom-imp">− ${eur(r.ss)}</span></div></div>` : ''}
       <div class="nom-total nom-neto"><span>Neto aproximado</span><b>${eur(r.neto)}</b></div>
       <small class="nom-nota">Neto orientativo con los porcentajes que has escrito${r.ss === null ? ' (sin descontar Seguridad Social)' : ''}. Tu nómina real puede variar.</small>` : '';
  const card = h(`<div class="tarjeta" data-id="nom-total"><h2>${esc(nombre.replace(/^./, (c) => c.toUpperCase()))}</h2>
    ${filas}
    <div class="nom-total"><span>Total bruto</span><b>${eur(r.bruto)}</b></div>
    ${net}
    ${r.avisos.map((a) => `<p class="ayuda nom-aviso">${esc(a)}</p>`).join('')}
    <div class="nom-impuestos" data-id="nom-irpf"><span class="etiqueta-mini">Para ver el neto (opcional): lo que te retienen, desde ${esc(nombre)}</span>
      <div class="dos-campos"><label><span class="etiqueta-mini">IRPF %</span><input class="campo" id="nom-irpf" inputmode="decimal" placeholder="Ej. 15,5" value="${X.vigente(u.irpf, r.ym) ? pctTxt(X.vigente(u.irpf, r.ym).pct) : ''}"></label>
      <label><span class="etiqueta-mini">Seg. Social %</span><input class="campo" id="nom-ss" inputmode="decimal" placeholder="Ej. 6,5" value="${X.vigente(u.ss, r.ym) ? pctTxt(X.vigente(u.ss, r.ym).pct) : ''}"></label></div>
      <small class="nom-nota">Lo escribes tú, tal como aparece en tu nómina. Solo es una ayuda orientativa.</small></div>
    </div>`);
  const guardar = (clave, el) => {
    const t = el.value.trim();
    let nuevo = X.limpiarUsuario(X.usuario());
    nuevo[clave] = nuevo[clave].filter((x) => x.desde !== r.ym);
    if (t) {
      const n = Number(t.replace(',', '.'));
      if (!(n >= 0 && n <= 60)) { toast('Escribe un porcentaje entre 0 y 60'); return; }
      nuevo = X.ponerDato(nuevo, clave, { desde: r.ym, pct: n });
    }
    X.guardarUsuario(nuevo); pintarNomina();
  };
  card.querySelector('#nom-irpf').onchange = (e) => guardar('irpf', e.target);
  card.querySelector('#nom-ss').onchange = (e) => guardar('ss', e.target);
  return card;
}

function tarjetaDatos(u, datos) {
  const filas = u.params.map((x) => `<div class="cambio-item"><span class="fila-texto"><b>Desde ${esc(X.nombreMes(x.desde))}</b><small>Escalón ${x.escalon}${x.categoria ? ` · ${esc(x.categoria)}` : ''}${x.antiguedad ? ` · antigüedad ${esc(x.antiguedad.split('-').reverse().join('/'))}` : ''}${x.tpp ? ` · TPP ${String(x.tpp).replace('.', ',')}` : ''}</small></span>
    <button class="icono-btn" data-quitar="${x.desde}" aria-label="Quitar">✕</button></div>`).join('');
  const c = h(`<div class="tarjeta" data-id="nom-datos"><h2>Mis datos</h2><div class="lista-cambios">${filas}</div>
    <button class="boton secundario pequeno" data-a="datos">Cambiar mis datos</button>
    <p class="ayuda">Cada cambio (por ejemplo un nuevo escalón) vale desde el mes que indiques y no altera los meses anteriores.</p></div>`);
  c.onclick = (e) => {
    const q = e.target.closest('[data-quitar]');
    if (q) { const n = X.limpiarUsuario(X.usuario()); n.params = n.params.filter((x) => x.desde !== q.dataset.quitar); X.guardarUsuario(n); vibrar(); pintarNomina(); }
  };
  return c;
}

function hojaDatos() {
  const datos = X.datosEconomicos(), u = X.usuario();
  const base = X.vigente(u.params, mesSel) || u.params[u.params.length - 1] || {};
  const t = X.tablaEn(mesSel, datos) || datos.tablas[datos.tablas.length - 1];
  const meses = ['2026-01', ...mesesLista()].filter((v, i, a) => a.indexOf(v) === i);
  const grupos = [...new Set(t.quinquenios.map((x) => x.grupo))];
  const v = h(`<div class="form-hoja"><h3>Mis datos de nómina</h3><div class="sub">Míralos en tu nómina. Se guardan solo en este móvil.</div>
    <label><span class="etiqueta-mini">Valen desde</span><select class="campo" id="d-desde">${meses.map((ym) => `<option value="${ym}" ${ym === mesSel ? 'selected' : ''}>${esc(X.nombreMes(ym))}</option>`).join('')}</select></label>
    <label><span class="etiqueta-mini">Escalón</span><select class="campo" id="d-esc">${t.escalones.map((x) => `<option value="${x.escalon}" ${x.escalon === base.escalon ? 'selected' : ''}>Escalón ${x.escalon}</option>`).join('')}</select></label>
    <label><span class="etiqueta-mini">Categoría de tus quinquenios (antigüedad)</span><select class="campo" id="d-cat"><option value="">No tengo antigüedad / no lo sé</option>
      ${grupos.map((g) => `<optgroup label="${esc(g)}">${t.quinquenios.filter((x) => x.grupo === g).map((x) => `<option ${x.categoria === base.categoria ? 'selected' : ''}>${esc(x.categoria)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <label><span class="etiqueta-mini">Fecha de antigüedad en la empresa</span><input type="date" class="campo" id="d-ant" min="1960-01-01" max="2030-12-31" value="${esc(base.antiguedad || '')}"></label>
    <label><span class="etiqueta-mini">Puntos del plus TPP (tóxico, penoso, peligroso)</span><select class="campo" id="d-tpp"><option value="0">Ninguno / no lo sé</option>
      ${(t.tpp || []).map((x) => `<option value="${x.puntos}" ${x.puntos === base.tpp ? 'selected' : ''}>${String(x.puntos).replace('.', ',')} ${x.puntos === 1 ? 'punto' : 'puntos'} (${eur(x.euros_hora)} la hora)</option>`).join('')}</select></label>
    <p class="ayuda" id="d-aviso"></p>
    <button class="boton" id="d-ok">Guardar</button></div>`);
  const aviso = $('#d-aviso', v);
  const cat = $('#d-cat', v), ant = $('#d-ant', v);
  const revisa = () => { aviso.textContent = cat.value && !ant.value ? 'Pon también la fecha de antigüedad para contar los quinquenios.' : ''; };
  cat.onchange = revisa; ant.onchange = revisa; revisa();
  $('#d-ok', v).onclick = () => {
    const ent = { desde: $('#d-desde', v).value, escalon: +$('#d-esc', v).value, categoria: cat.value, antiguedad: ant.value, tpp: +$('#d-tpp', v).value };
    X.guardarUsuario(X.ponerDato(X.usuario(), 'params', ent));
    cerrarHoja(); vibrar(); toast('Datos guardados'); pintarNomina();
  };
  abrirHoja(v);
}
