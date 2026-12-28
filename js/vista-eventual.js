// Pantallas del perfil Eventual: mis días (apuntados o asignados), contador y próximos días
import * as D from './datos.js';
import * as E from './eventual.js';
import * as X from './economico.js';
import * as PU from './puestos.js';
import * as ER from './eventual-reglas.js';
import { conEscalon } from './eventual-nomina.js';
import { ZONAS } from './zonas.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, IC, ICO, vibrar, cap1 } from './ui.js';
import { LIMITES } from './config.js';

const anioActual = () => (D.ANIOS.includes(D.hoy().getFullYear()) ? D.hoy().getFullYear() : D.ANIOS[0]);
const minFecha = () => `${D.ANIOS[0]}-01-01`;
const maxFecha = () => `${D.ANIOS[D.ANIOS.length - 1]}-12-31`;
const TURNO = { M: 'Mañana', T: 'Tarde', N: 'Noche' };
const relevoTxt = (x) => (x.relevos.length ? `Relevo ${x.relevos.join(' y ')}` : 'Sin relevo ese turno');
const estadoTxt = (x) => ({ trabajado: 'Trabajado', pendiente: 'Pendiente', anulado: 'Anulado (no fuiste)' }[x.estado]);
const num = (n) => String(n).replace('.', ',');
/** Todas las jornadas con el calendario y el escalón que corresponde a cada una */
const todasConEscalon = (lista = E.jornadas(), hoy = D.hoy()) => conEscalon(lista.map((j) => E.detalle(j, hoy)), ER.config());
const escTxt = (x) => (x.escalonCalc ? `escalón ${x.escalonCalc}` : '');

function statsEventual(a, m) {
  const c = E.contador(a, m);
  return `<div class="stats" data-id="ev-stats">
    <span class="stat"><i class="i-lab">${IC.maletin}</i><b>${c.total}</b> días</span>
    <span class="stat"><i>${IC.luna}</i><b>${c.N}</b> noches</span>
    <span class="stat"><i class="i-fest">${IC.estrella}</i><b>${c.festivos}</b> festivos</span></div>`;
}

/** Mis días (vista mes o lista) */
export function pintarMisDias(cont, meses, vista, marcarFest, conNota) {
  const hoyD = D.hoy();
  const porDia = {};
  todasConEscalon(E.jornadas(), hoyD).forEach((j) => { (porDia[j.fecha] ||= []).push(j); });
  cont.append(h(`<div class="leyenda">${['M', 'T', 'N'].map((t) => `<span><i class="turno ${t}"></i>${TURNO[t]}</span>`).join('')}<span><i class="ev-trab"></i>Trabajado</span><span><i class="ev-pend"></i>Pendiente</span>${marcarFest ? '<span><i class="F"></i>Festivo</span>' : ''}<span><i class="Nt"></i>Nota</span></div>`));
  for (const { a, m } of meses) {
    const bloque = h(`<section class="mes" data-k="${a}-${m}"><div class="mes-cab"><h3>${cap1(D.MESES[m])} <span>${a}</span></h3></div></section>`);
    const ultimo = new Date(a, m + 1, 0).getDate();
    if (vista === 'mes') {
      let celdas = '';
      const primero = (new Date(a, m, 1).getDay() + 6) % 7;
      for (let i = 0; i < primero; i++) celdas += '<div class="dia vacio"></div>';
      for (let d = 1; d <= ultimo; d++) {
        const f = new Date(a, m, d), k = D.iso(f), js = porDia[k] || [];
        const x = js.find((j) => j.estado !== 'anulado') || js[0];
        const clase = x ? (x.estado === 'anulado' ? 'turno L anulado' : `turno ${x.turno} ev ${x.estado === 'pendiente' ? 'pendiente' : 'trabajado'}${js.filter((j) => j.estado !== 'anulado').length > 1 ? ' doble' : ''}`) : 'turno L';
        const letra = js.map((j) => (j.estado === 'anulado' ? '✕' : j.turno)).join('·');
        const marca = x && x.relevos.length === 1 ? `<span class="marca m-relevo">${x.relevos[0]}</span>` : '';
        celdas += `<button class="dia ${clase}${marcarFest && D.festivo(f) ? ' festivo' : ''}${D.mismoDia(f, hoyD) ? ' hoy' : ''}${conNota.has(k) ? ' con-nota' : ''}" style="--i:${d}" data-f="${k}"><span class="num">${d}</span><span class="letra">${letra}</span>${x?.escalonCalc && x.estado !== 'anulado' ? `<span class="ev-esc" aria-label="escalón ${x.escalonCalc}">E${x.escalonCalc}</span>` : ''}${marca}</button>`;
      }
      bloque.append(h(`<div class="relevo-mes mio" data-id="ev-mes"><div class="rm-cab"><span class="badge-relevo">${IC.usuario}</span><span class="rm-nombre">Mis días<small>Eventual</small></span></div>
        ${statsEventual(a, m)}
        <div class="dias-semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => `<div>${x}</div>`).join('')}</div>
        <div class="rejilla">${celdas}</div></div>`));
    } else {
      bloque.append(h(`<div class="relevo-mes solo-stats mio">${statsEventual(a, m)}</div>`));
      const caja = h('<div class="tarjeta lista"></div>');
      for (let d = 1; d <= ultimo; d++) {
        const f = new Date(a, m, d), k = D.iso(f), js = porDia[k] || [];
        const finde = f.getDay() === 0 || f.getDay() === 6;
        caja.append(h(`<div class="lista-dia${finde ? ' finde' : ''}${D.mismoDia(f, hoyD) ? ' hoy' : ''}" data-f="${k}">
          <div class="fecha"><b>${d}</b><small>${D.DIAS[f.getDay()].slice(0, 3)}</small></div>
          <div><div class="pildoras">${js.length ? js.map((x) => `<span class="pildora turno ${x.turno} ev ${x.estado}">${TURNO[x.turno]}${x.relevo ? ' · ' + x.relevo : ''}${x.escalonCalc ? ' · E' + x.escalonCalc : ''}${x.estado === 'pendiente' ? ' · pendiente' : x.estado === 'anulado' ? ' · anulado' : ''}</span>`).join('') : '<span class="pildora turno L">—</span>'}</div>
          ${D.festivo(f) && marcarFest ? `<span class="tag-festivo">${D.TIPO_FESTIVO[D.festivo(f)]}</span>` : ''}</div></div>`));
      }
      bloque.append(caja);
    }
    cont.append(bloque);
  }
}

/** Paneles plegables bajo el calendario: Mi contador y Próximos días */
export function panelesEventual(refrescar) {
  return [panelContador(refrescar), panelProximos(refrescar)];
}

function panelContador(refrescar) {
  const anio = anioActual();
  const sel = +(sessionStorage.getItem('gsw2.mesContador') ?? D.hoy().getMonth());
  const mes = Number.isInteger(sel) && sel >= -1 && sel <= 11 ? sel : D.hoy().getMonth();
  const c = E.contador(anio, mes === -1 ? null : mes);
  const caja = (n, t, cls = '') => `<div class="cuenta ${cls}"><b>${n}</b><span>${t}</span></div>`;
  const porEsc = {};
  todasConEscalon().filter((x) => x.estado === 'trabajado' && x.fecha.startsWith(mes === -1 ? `${anio}-` : `${anio}-${String(mes + 1).padStart(2, '0')}-`))
    .forEach((x) => { const k = x.escalonCalc ? `Escalón ${x.escalonCalc}` : 'Sin escalón (falta el puesto o tus contratos)'; porEsc[k] = (porEsc[k] || 0) + 1; });
  const escalones = Object.entries(porEsc).map(([k, n]) => `${esc(k)}: <b>${n}</b> ${n === 1 ? 'día' : 'días'}`).join(' · ');
  const det = h(`<details class="grupo" id="g-contador" data-id="ev-contador">
    <summary><span class="ico">${IC.contador}</span><span><b>Mi contador</b><small><strong>${c.total}</strong> ${c.total === 1 ? 'día' : 'días'} en ${mes === -1 ? anio : D.MESES[mes]}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <select class="campo selector-mes" aria-label="Periodo">${D.MESES.map((n, i) => `<option value="${i}" ${i === mes ? 'selected' : ''}>${cap1(n)} ${anio}</option>`).join('')}<option value="-1" ${mes === -1 ? 'selected' : ''}>Todo ${anio}</option></select>
      <div class="cuentas">
        ${caja(c.total, 'Días en total', 'grande')}${caja(c.trabajados, 'Trabajados')}${caja(c.pendientes, 'Pendientes')}${caja(c.festivos, 'Festivos', 'c-F')}
        ${caja(c.M, 'Mañanas', 'c-M')}${caja(c.T, 'Tardes', 'c-T')}${caja(c.N, 'Noches', 'c-N')}
      </div>
      <p class="ayuda" style="margin-top:0">Ya hechos: <b>${c.nochesTrabajadas}</b> ${c.nochesTrabajadas === 1 ? 'noche' : 'noches'} y <b>${c.festivosTrabajados}</b> ${c.festivosTrabajados === 1 ? 'festivo' : 'festivos'}.</p>
      ${escalones ? `<p class="ayuda">Días trabajados por escalón. ${escalones}</p>` : ''}
    </div></details>`);
  $('select', det).onchange = (e) => { sessionStorage.setItem('gsw2.mesContador', e.target.value); refrescar(); };
  return det;
}

function panelProximos(refrescar) {
  const ps = todasConEscalon().filter((x) => x.estado === 'pendiente').slice(0, 10);
  const det = h(`<details class="grupo" id="g-proximos" data-id="ev-proximos">
    <summary><span class="ico">${IC.lista}</span><span><b>Próximos días</b><small>${ps.length ? `Siguiente: ${D.fechaCorta(ps[0].d)} · ${TURNO[ps[0].turno].toLowerCase()}` : 'No tienes días pendientes'}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <div class="lista-cambios">${ps.length ? ps.map((x) => filaJornada(x)).join('') : '<div class="grupo-vacio">Cuando te asignen días, apúntalos con «Añadir día trabajado».</div>'}</div>
    </div></details>`);
  det.onclick = (e) => { const b = e.target.closest('[data-editar]'); if (b) hojaJornada({ id: b.dataset.editar }, refrescar); };
  return det;
}

const filaJornada = (x, conFecha = true) => `<div class="cambio-item"><span class="ci-ico turno ${x.turno} ev ${x.estado}">${x.turno}</span>
  <span class="fila-texto"><b>${conFecha ? cap1(D.fechaLarga(x.d)) : TURNO[x.turno]}</b><small>${conFecha ? TURNO[x.turno] + ' · ' : ''}${relevoTxt(x)}${x.noche ? ' · noche' : ''}${x.festivo ? ' · festivo' : ''} · ${estadoTxt(x)}${x.puesto ? ' · ' + esc(x.puesto) : ''}${x.escalonCalc ? ' · ' + escTxt(x) : ''}${x.tpp ? ' · TPP ' + num(x.tpp) : ''}${x.horas !== 8 ? ' · ' + num(x.horas) + ' h' : ''}${x.extra ? ' · ' + num(x.extra) + ' h extra' : ''}</small></span>
  <button class="icono-btn" data-editar="${esc(x.id)}" aria-label="Editar">${IC.lapiz}</button></div>`;

/**
 * Hoja para apuntar días (uno o varios a la vez) o editar uno.
 * datos = { id } para editar, o { fecha } para empezar con un día.
 */
export function hojaJornada(datos, refrescar, perfil) {
  const lista = E.jornadas();
  const editando = datos.id ? lista.find((j) => j.id === datos.id) : null;
  const hoyD = D.hoy();
  const defecto = hoyD < D.rango().desde || hoyD > D.rango().hasta ? D.rango().desde : hoyD;
  let fechas = editando ? [editando.fecha] : [D.iso(datos.fecha || defecto)];
  let turno = editando?.turno || null;
  const ultimo = editando || [...lista].sort((x, y) => (x.editado || x.creado).localeCompare(y.editado || y.creado)).pop();
  const zonaIni = ZONAS.includes(ultimo?.zona) ? ultimo.zona : (perfil?.zona || ZONAS[0]);
  const idPuesto = (j, zona) => j?.puestoId || PU.puestosDeZona(zona).find((p) => p.nombre === j?.puesto)?.id || '';
  const niveles = X.datosEconomicos()?.tablas.at(-1).escalones.map((x) => x.escalon) || Array.from({ length: 16 }, (_, i) => i + 6);
  const opciones = (lista, sel) => lista.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(sel ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const v = h(`<div class="form-hoja"><h3>${editando ? 'Editar día' : 'Añadir día trabajado'}</h3>
    <div class="sub">${editando ? 'Cambia lo que haga falta de ese día.' : 'Apunta dónde has trabajado. El escalón, el relevo, la noche y el festivo se ponen solos.'}</div>
    <span class="etiqueta-mini">${editando ? 'Fecha' : 'Fechas'}</span>
    <div class="fechas" data-id="ev-fechas"></div>
    ${editando ? '' : `<div class="nueva-fecha"><input type="date" class="campo" id="j-otra" min="${minFecha()}" max="${maxFecha()}" aria-label="Otra fecha"><button class="mini" id="j-mas">${IC.mas} Añadir fecha</button></div>`}
    <span class="etiqueta-mini">Turno</span>
    <div class="selector-turno tres" data-id="ev-turno">${['M', 'T', 'N'].map((t) => `<button data-n="${t}" class="turno ${t}${turno === t ? ' on' : ''}"><b>${TURNO[t]}</b><small data-rel="${t}"></small></button>`).join('')}</div>
    <label><span class="etiqueta-mini">Zona</span><select class="campo" id="j-zona">${opciones(ZONAS.map((z) => [z, z]), zonaIni)}</select></label>
    <label><span class="etiqueta-mini">Puesto que cubres</span><select class="campo" id="j-puesto"></select></label>
    <div class="j-otro" hidden><label><span class="etiqueta-mini">Nombre del puesto</span><input class="campo" id="j-otro-nombre" maxlength="${LIMITES.puesto}" placeholder="Ej.: ayudante de colada"></label>
      <label><span class="etiqueta-mini">Escalón del puesto</span><select class="campo" id="j-nivel">${opciones([['', 'No lo sé'], ...niveles.map((n) => [n, n])], editando?.nivel)}</select></label></div>
    <div class="dos-campos">
      <label><span class="etiqueta-mini">Puntos TPP</span><select class="campo" id="j-tpp">${opciones([['', 'No lo sé'], [0, 'No tiene'], [1, '1'], [1.5, '1,5'], [2, '2'], [2.5, '2,5'], [3, '3']], editando?.tpp)}</select></label>
      <label><span class="etiqueta-mini">Escalón que cobras</span><select class="campo" id="j-esc">${opciones([['', 'Automático'], ...niveles.map((n) => [n, n])], editando?.escalon)}</select></label>
      <label><span class="etiqueta-mini">Horas de jornada</span><input class="campo" id="j-horas" type="number" inputmode="decimal" min="0.5" max="12" step="0.5" value="${editando?.horas ?? 8}"></label>
      <label><span class="etiqueta-mini">Horas extra</span><input class="campo" id="j-extra" type="number" inputmode="decimal" min="0" max="16" step="0.5" value="${editando?.extra || 0}"></label>
    </div>
    <div class="previo" id="j-previo"></div>
    <button class="boton" id="j-ok">${editando ? 'Guardar cambios' : 'Guardar'}</button>
    ${editando ? `<button class="boton secundario" id="j-anular">${editando.anulado ? 'Sí que fui: recuperar el día' : 'Al final no fui'}</button>
    <button class="boton secundario" id="j-borrar">${IC.basura} Borrar este día</button>` : ''}</div>`);
  const cajaF = $('.fechas', v), previo = $('#j-previo', v);
  const selZona = $('#j-zona', v), selPuesto = $('#j-puesto', v), selTpp = $('#j-tpp', v);
  const OTRO = '__otro';
  const ponerPuestos = (sel) => {
    selPuesto.innerHTML = opciones([['', 'Elige el puesto…'], ...PU.puestosDeZona(selZona.value).map((p) => [p.id, p.nombre]), [OTRO, 'Otro puesto (no sale en la lista)']], sel);
    $('.j-otro', v).hidden = selPuesto.value !== OTRO;
  };
  const inicial = idPuesto(ultimo, zonaIni) || (ultimo?.puesto && ultimo.zona === zonaIni ? OTRO : '');
  ponerPuestos(inicial);
  if (inicial === OTRO) { $('#j-otro-nombre', v).value = ultimo.puesto; if (ultimo.nivel) $('#j-nivel', v).value = String(ultimo.nivel); }
  /** Lo que se ha elegido para ese día */
  const leerDia = () => {
    const p = PU.puestoPorId(selPuesto.value);
    const horas = Number($('#j-horas', v).value), extra = Number($('#j-extra', v).value || 0);
    return {
      zona: selZona.value, puestoId: p ? p.id : '',
      puesto: p ? p.nombre : selPuesto.value === OTRO ? $('#j-otro-nombre', v).value.trim() : '',
      nivel: p ? p.nivel : selPuesto.value === OTRO ? (+$('#j-nivel', v).value || null) : null,
      tpp: selTpp.value === '' ? null : Number(selTpp.value),
      horas, extra, escalon: +$('#j-esc', v).value || null,
    };
  };
  /** Los puntos TPP que pusiste la última vez en ese puesto */
  const recordarTpp = () => {
    const d = leerDia();
    const antes = [...lista].reverse().find((j) => j.tpp !== null && (d.puestoId ? j.puestoId === d.puestoId : d.puesto && j.puesto === d.puesto && j.zona === d.zona));
    selTpp.value = antes ? String(antes.tpp) : '';
  };
  if (!editando) recordarTpp();
  selZona.onchange = () => { ponerPuestos(''); recordarTpp(); pintarRelevos(); };
  selPuesto.onchange = () => { $('.j-otro', v).hidden = selPuesto.value !== OTRO; recordarTpp(); pintarRelevos(); };
  for (const id of ['#j-nivel', '#j-esc', '#j-otro-nombre']) $(id, v).addEventListener('change', () => pintarRelevos());
  /** Escalón que saldrá en cada fecha elegida */
  const escalonesDe = () => {
    const d = leerDia(), otras = lista.filter((j) => j.id !== editando?.id);
    const nuevas = fechas.map((k) => ({ ...d, fecha: k, turno, horas: 8, anulado: false }));
    return conEscalon([...otras, ...nuevas], ER.config()).slice(otras.length);
  };
  const pintar = () => {
    cajaF.innerHTML = editando
      ? `<input type="date" class="campo" id="j-fecha" min="${minFecha()}" max="${maxFecha()}" value="${fechas[0]}">`
      : fechas.map((k) => `<span class="chip-fecha">${D.fechaCorta(D.deIso(k))} ${D.DIAS[D.deIso(k).getDay()].slice(0, 3)}${fechas.length > 1 ? `<button data-quitar="${k}" aria-label="Quitar">✕</button>` : ''}</span>`).join('');
    if (editando) $('#j-fecha', v).onchange = (e) => { if (e.target.value) fechas = [e.target.value]; pintarRelevos(); };
    pintarRelevos();
  };
  const pintarRelevos = () => {
    for (const t of ['M', 'T', 'N']) {
      const rs = fechas.length === 1 && D.hayDatos(D.deIso(fechas[0])) ? E.relevosDe(D.deIso(fechas[0]), t) : [];
      $(`[data-rel="${t}"]`, v).textContent = fechas.length === 1 ? (rs.length ? `Relevo ${rs.join(' y ')}` : '—') : '';
    }
    if (!turno) { previo.textContent = ''; return; }
    const escs = escalonesDe(), distintos = [...new Set(escs.map((x) => x.escalonCalc).filter(Boolean))];
    const txtEsc = distintos.length ? `Escalón ${distintos.join(' y ')}` : ER.config().contratos.length || ER.config().tramoManual ? 'Elige el puesto para saber el escalón' : 'Pon tus contratos en «Mi nómina» para saber el escalón';
    if (fechas.length === 1) {
      const x = E.detalle({ fecha: fechas[0], turno }, hoyD);
      previo.innerHTML = `<b>${relevoTxt(x)}</b> · ${TURNO[turno]}${x.noche ? ' · noche' : ''}${x.festivo ? ' · festivo' : ''} · ${estadoTxt(x).toLowerCase()}<br><b>${txtEsc}</b>`;
    } else {
      const xs = fechas.map((k) => E.detalle({ fecha: k, turno }, hoyD));
      previo.innerHTML = `<b>${fechas.length} días</b> de ${TURNO[turno].toLowerCase()} · ${xs.filter((x) => x.festivo).length} festivos · ${xs.filter((x) => x.estado === 'pendiente').length} pendientes<br><b>${txtEsc}</b>`;
    }
  };
  pintar();
  cajaF.onclick = (e) => { const b = e.target.closest('[data-quitar]'); if (!b) return; fechas = fechas.filter((k) => k !== b.dataset.quitar); pintar(); };
  $('#j-mas', v)?.addEventListener('click', () => {
    const i = $('#j-otra', v);
    if (!i.value) { i.focus(); return; }
    if (!fechas.includes(i.value)) fechas = [...fechas, i.value].sort();
    if (fechas.length > 31) { fechas = fechas.slice(0, 31); toast('Máximo 31 días de una vez'); }
    i.value = ''; vibrar(5); pintar();
  });
  $('.selector-turno', v).onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    turno = b.dataset.n; v.querySelectorAll('.selector-turno button').forEach((x) => x.classList.toggle('on', x === b)); vibrar(5); pintarRelevos();
  };
  $('#j-ok', v).onclick = () => {
    if (!turno) { toast('Elige el turno'); return; }
    if (!fechas.length || fechas.some((k) => !k)) { toast('Elige la fecha'); return; }
    const dia = leerDia();
    if (!(dia.horas >= 0.5 && dia.horas <= 12)) { toast('Las horas de jornada van de 0,5 a 12'); return; }
    if (!(dia.extra >= 0 && dia.extra <= 16)) { toast('Las horas extra van de 0 a 16'); return; }
    if (!Number.isInteger(dia.horas * 2) || !Number.isInteger(dia.extra * 2)) { toast('Las horas van de media en media'); return; }
    let l = E.jornadas(), n = 0, repetidos = 0;
    for (const k of fechas) {
      const r = E.guardarJornada({ ...dia, id: editando?.id, fecha: k, turno }, l);
      if (r.ok) { l = r.lista; n++; } else if (!editando && /Ya tienes/.test(r.msg)) repetidos++; else { toast(r.imposible && fechas.length > 1 ? `${D.fechaCorta(D.deIso(k))}: ${r.msg}` : r.msg); return; }
    }
    if (!n) { toast('Ese turno ya estaba apuntado'); return; }
    E.guardarTodas(l);
    cerrarHoja(); vibrar();
    toast(editando ? 'Día actualizado' : `${n} ${n === 1 ? 'día guardado' : 'días guardados'}${repetidos ? ` (${repetidos} ya estaban)` : ''}`);
    refrescar();
  };
  $('#j-anular', v)?.addEventListener('click', () => {
    const nueva = E.anularJornada(editando.id, !editando.anulado);
    if (!nueva) { toast('No se puede recuperar: ese día saldrían demasiadas horas'); return; }
    E.guardarTodas(nueva);
    cerrarHoja(); vibrar(); toast(editando.anulado ? 'Día recuperado' : 'Anulado: ya no cuenta'); refrescar();
  });
  $('#j-borrar', v)?.addEventListener('click', (e) => {
    const b = e.currentTarget;
    if (b.dataset.confirmar !== 'si') { b.dataset.confirmar = 'si'; b.classList.add('peligro'); b.innerHTML = `${IC.basura} Pulsa otra vez para borrar`; return; }
    E.guardarTodas(E.borrarJornada(editando.id));
    cerrarHoja(); vibrar(); toast('Día borrado'); refrescar();
  });
  abrirHoja(v);
}

/** Parte del detalle de un día para el perfil Eventual */
export function seccionDia(f, refrescar, perfil) {
  const js = todasConEscalon().filter((j) => j.fecha === D.iso(f));
  const caja = h(`<div class="mis-cambios" data-id="dia-mio"><div class="seccion-titulo">Mis turnos este día</div>
    <div class="lista-cambios">${js.length ? js.map((x) => filaJornada(x, false)).join('') : '<div class="grupo-vacio">No tienes nada apuntado este día.</div>'}</div>
    <button class="boton secundario pequeno" data-a="nuevo" style="margin-top:.6rem">${IC.mas} ${js.length ? 'Apuntar otro turno' : 'Apuntar turno este día'}</button></div>`);
  caja.onclick = (e) => {
    const b = e.target.closest('[data-editar]');
    if (b) { hojaJornada({ id: b.dataset.editar }, refrescar, perfil); return; }
    if (e.target.closest('[data-a="nuevo"]')) hojaJornada({ fecha: f }, refrescar, perfil);
  };
  return caja;
}

export function accionesEventual(refrescar, perfil) {
  const a = h(`<div class="acciones-rapidas" data-id="ev-anadir"><button class="boton" data-a="nuevo">${IC.mas} Añadir día trabajado</button></div>`);
  a.onclick = (e) => { if (e.target.closest('[data-a]')) hojaJornada({}, refrescar, perfil); };
  return a;
}
