// Pantallas del perfil H. oficina: mi calendario (L-V), vacaciones y horas extra
import * as D from './datos.js';
import * as O from './oficina.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, IC, ICO, vibrar, cap1 } from './ui.js';
import { perfil } from './usuario.js';
import * as B from './bajas.js';
import { HORAS_EXTRA, VACACIONES_OFICINA, LIMITES } from './config.js';

const anioActual = () => (D.ANIOS.includes(D.hoy().getFullYear()) ? D.hoy().getFullYear() : D.ANIOS[0]);
const minFecha = () => `${D.ANIOS[0]}-01-01`;
const maxFecha = () => `${D.ANIOS[D.ANIOS.length - 1]}-12-31`;
const num = (n) => String(n).replace('.', ',');
const textoComputo = () => (VACACIONES_OFICINA.computo === 'naturales' ? 'naturales' : 'laborables');

function estadoDia(d, vac, horas) {
  const baja = B.enBaja(d);
  if (baja && O.laborable(d)) return { clase: 'of-lab en-baja', letra: '', texto: 'De baja', baja: true };
  if (vac.includes(D.iso(d))) return { clase: 'turno V', letra: 'V', texto: 'Vacaciones' };
  if (O.laborable(d)) return { clase: 'of-lab', letra: '', texto: `Laborable · ${O.horarioDia(d, perfil()).texto}` };
  return { clase: 'turno L', letra: '', texto: D.festivo(d) ? D.TIPO_FESTIVO[D.festivo(d)] : 'Fin de semana' };
}

function statsOficina(a, m) {
  const s = O.resumenMesOficina(a, m);
  return `<div class="stats" data-id="of-stats">
    <span class="stat"><i class="i-lab">${IC.maletin}</i><b>${s.trabajo}</b> laborables</span>
    <span class="stat"><i class="i-vac">${IC.sol}</i><b>${s.vacaciones}</b> vacaciones</span>
    ${s.baja ? `<span class="stat"><i class="i-baja">${IC.baja}</i><b>${s.baja}</b> de baja</span>` : ''}
    <span class="stat"><i class="i-hor">${IC.reloj}</i><b>${num(s.horas)}</b> h extra</span></div>`;
}

/** Mi calendario de oficina (vista mes o lista) */
export function pintarMiCalendario(cont, meses, vista, marcarFest, conNota) {
  const hoyD = D.hoy();
  const vac = O.vacaciones(), horas = O.horasExtra();
  cont.append(h(`<div class="leyenda"><span><i class="of-lab"></i>Laborable</span><span><i class="turno V"></i>Vacaciones</span><span><i class="L"></i>Libre</span>${marcarFest ? '<span><i class="F"></i>Festivo</span>' : ''}<span><i class="of-lab en-baja"></i>Baja</span><span><i class="Hx">+h</i>Horas extra</span><span><i class="Nt"></i>Nota</span></div>`));
  for (const { a, m } of meses) {
    const bloque = h(`<section class="mes" data-k="${a}-${m}"><div class="mes-cab"><h3>${cap1(D.MESES[m])} <span>${a}</span></h3></div></section>`);
    const ultimo = new Date(a, m + 1, 0).getDate();
    if (vista === 'mes') {
      let celdas = '';
      const primero = (new Date(a, m, 1).getDay() + 6) % 7;
      for (let i = 0; i < primero; i++) celdas += '<div class="dia vacio"></div>';
      for (let d = 1; d <= ultimo; d++) {
        const f = new Date(a, m, d), k = D.iso(f), e = estadoDia(f, vac, horas), hx = horas[k];
        celdas += `<button class="dia ${e.clase}${marcarFest && D.festivo(f) ? ' festivo' : ''}${D.mismoDia(f, hoyD) ? ' hoy' : ''}${conNota.has(k) ? ' con-nota' : ''}" style="--i:${d}" data-f="${k}"><span class="num">${d}</span><span class="letra">${e.letra}</span>${hx ? `<span class="marca m-horas">+${num(hx.horas)}</span>` : ''}</button>`;
      }
      bloque.append(h(`<div class="relevo-mes mio" data-id="of-mes"><div class="rm-cab"><span class="badge-relevo">${IC.usuario}</span><span class="rm-nombre">Mi calendario<small>${esc(O.horarioResumen(perfil()))}</small></span></div>
        ${statsOficina(a, m)}
        <div class="dias-semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => `<div>${x}</div>`).join('')}</div>
        <div class="rejilla">${celdas}</div></div>`));
    } else {
      bloque.append(h(`<div class="relevo-mes solo-stats mio">${statsOficina(a, m)}</div>`));
      const caja = h('<div class="tarjeta lista"></div>');
      for (let d = 1; d <= ultimo; d++) {
        const f = new Date(a, m, d), k = D.iso(f), e = estadoDia(f, vac, horas), hx = horas[k];
        const finde = f.getDay() === 0 || f.getDay() === 6;
        caja.append(h(`<div class="lista-dia${finde ? ' finde' : ''}${D.mismoDia(f, hoyD) ? ' hoy' : ''}" data-f="${k}">
          <div class="fecha"><b>${d}</b><small>${D.DIAS[f.getDay()].slice(0, 3)}</small></div>
          <div><div class="pildoras"><span class="pildora ${e.clase}">${esc(e.texto)}</span>${hx ? `<span class="pildora p-horas">+${esc(O.fmtHoras(hx.horas))}</span>` : ''}</div></div></div>`));
      }
      bloque.append(caja);
    }
    cont.append(bloque);
  }
}

/** Paneles plegables bajo el calendario: Mis vacaciones y Horas extra */
export function panelesOficina(refrescar) {
  return [panelVacaciones(refrescar), panelHoras(refrescar)];
}

function panelVacaciones(refrescar) {
  const anio = anioActual();
  const r = O.resumenVacaciones(anio);
  const pct = Math.min(100, (r.usados / r.total) * 100);
  const det = h(`<details class="grupo" id="g-vacaciones" data-id="of-vacaciones">
    <summary><span class="ico">${IC.sol}</span><span><b>Mis vacaciones</b><small>Te quedan <strong>${r.quedan}</strong> de ${r.total} días · ${anio}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <div class="progreso"><span style="width:${pct}%"></span></div>
      <button class="boton secundario pequeno" data-a="nueva">${IC.mas} Añadir vacaciones</button>
      <div class="lista-cambios">${r.bloques.length ? r.bloques.map((b) => `<div class="cambio-item"><span class="ci-ico m-vac">${IC.sol}</span>
        <span class="fila-texto"><b>${cap1(D.rangoTexto(b))}</b><small>${b.n} ${b.n === 1 ? 'día' : 'días'}</small></span>
        <button class="icono-btn" data-quitar="${D.iso(b.desde)}|${D.iso(b.hasta)}" aria-label="Quitar">${IC.basura}</button></div>`).join('') : '<div class="grupo-vacio">Aún no has elegido vacaciones este año.</div>'}</div>
      <p class="ayuda">Tienes ${r.total} días ${textoComputo()} por año natural. ${VACACIONES_OFICINA.computo === 'naturales' ? '' : 'Los fines de semana y festivos no se descuentan. '}También puedes tocar un día en el calendario para marcarlo.</p>
    </div></details>`);
  det.onclick = (e) => {
    if (e.target.closest('[data-a="nueva"]')) { hojaVacaciones(refrescar); return; }
    const b = e.target.closest('[data-quitar]'); if (!b) return;
    const [x, y] = b.dataset.quitar.split('|').map(D.deIso);
    O.guardarVacaciones(O.quitarVacaciones(x, y));
    vibrar(); toast('Vacaciones quitadas'); refrescar();
  };
  return det;
}

function panelHoras(refrescar) {
  const anio = anioActual();
  const sel = +(sessionStorage.getItem('gsw2.mesHoras') ?? D.hoy().getMonth());
  const mes = Number.isInteger(sel) && sel >= -1 && sel <= 11 ? sel : D.hoy().getMonth();
  const r = O.horasPeriodo(anio, mes === -1 ? null : mes);
  const det = h(`<details class="grupo" id="g-horas" data-id="of-horas">
    <summary><span class="ico">${IC.reloj}</span><span><b>Horas extra</b><small><strong>${num(r.total)}</strong> h en ${mes === -1 ? anio : D.MESES[mes]}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <select class="campo selector-mes" aria-label="Mes">${D.MESES.map((n, i) => `<option value="${i}" ${i === mes ? 'selected' : ''}>${cap1(n)} ${anio}</option>`).join('')}<option value="-1" ${mes === -1 ? 'selected' : ''}>Todo ${anio}</option></select>
      <div class="total-horas"><b>${num(r.total)}</b><span>${r.total === 1 ? 'hora extra' : 'horas extra'}</span></div>
      <button class="boton secundario pequeno" data-a="nueva">${IC.mas} Añadir horas extra</button>
      <div class="lista-cambios">${r.dias.length ? r.dias.map((x) => `<div class="cambio-item"><span class="ci-ico m-horas">${IC.reloj}</span>
        <span class="fila-texto"><b>${cap1(D.fechaLarga(x.fecha))}</b><small>${esc(O.fmtHoras(x.horas))}${x.nota ? ' · ' + esc(x.nota) : ''}</small></span>
        <button class="icono-btn" data-editar="${D.iso(x.fecha)}" aria-label="Editar">${IC.lapiz}</button></div>`).join('') : '<div class="grupo-vacio">No hay horas extra apuntadas en este periodo.</div>'}</div>
      <p class="ayuda">Apunta las horas (enteras o medias) del día que las hiciste. Solo se cuentan horas, no importes.</p>
    </div></details>`);
  $('select', det).onchange = (e) => { sessionStorage.setItem('gsw2.mesHoras', e.target.value); refrescar(); };
  det.onclick = (e) => {
    if (e.target.closest('[data-a="nueva"]')) { hojaHoras(null, refrescar); return; }
    const b = e.target.closest('[data-editar]'); if (b) hojaHoras(D.deIso(b.dataset.editar), refrescar);
  };
  return det;
}

/** Hoja para añadir vacaciones: un día o un periodo */
export function hojaVacaciones(refrescar, desdeIni = null) {
  const anio = anioActual();
  const ini = desdeIni ? D.iso(desdeIni) : '';
  const v = h(`<div class="form-hoja"><h3>Añadir vacaciones</h3><div class="sub">Elige un día o un periodo. Solo se descuentan los días ${textoComputo()}.</div>
    <div class="dos-campos"><label><span class="etiqueta-mini">Desde</span><input type="date" class="campo" id="v-desde" min="${minFecha()}" max="${maxFecha()}" value="${ini}"></label>
    <label><span class="etiqueta-mini">Hasta (opcional)</span><input type="date" class="campo" id="v-hasta" min="${minFecha()}" max="${maxFecha()}"></label></div>
    <div class="previo" id="v-previo"></div>
    <button class="boton" id="v-ok" disabled>Guardar vacaciones</button></div>`);
  const desde = $('#v-desde', v), hasta = $('#v-hasta', v), previo = $('#v-previo', v), ok = $('#v-ok', v);
  const calc = () => {
    if (!desde.value) { previo.textContent = ''; ok.disabled = true; return null; }
    const a = D.deIso(desde.value), b = hasta.value ? D.deIso(hasta.value) : a;
    const res = O.añadirVacaciones(a, b);
    if (!res.ok) { previo.innerHTML = `<span class="mal">${esc(res.msg)}</span>`; ok.disabled = true; return null; }
    const y = a.getFullYear();
    const quedan = O.resumenVacaciones(y, res.lista).quedan;
    previo.innerHTML = `Se descuentan <b>${res.añadidos}</b> ${res.añadidos === 1 ? 'día' : 'días'}. Te quedarán <b>${quedan}</b> en ${y}.`;
    ok.disabled = false;
    return res;
  };
  desde.onchange = () => { if (hasta.value && hasta.value < desde.value) hasta.value = ''; hasta.min = desde.value || minFecha(); calc(); };
  hasta.onchange = calc;
  ok.onclick = () => { const res = calc(); if (!res) return; O.guardarVacaciones(res.lista); cerrarHoja(); vibrar(); toast(`${res.añadidos} ${res.añadidos === 1 ? 'día' : 'días'} de vacaciones guardados`); refrescar(); };
  abrirHoja(v);
  calc();
  return anio;
}

/** Hoja para apuntar o cambiar las horas extra de un día */
export function hojaHoras(f, refrescar) {
  const actual = f ? O.horasDia(f) : null;
  let horas = actual?.horas || 1;
  const v = h(`<div class="form-hoja"><h3>${actual ? 'Horas extra' : 'Añadir horas extra'}</h3><div class="sub">Horas enteras o medias. La nota es opcional.</div>
    <label><span class="etiqueta-mini">Día</span><input type="date" class="campo" id="h-fecha" min="${minFecha()}" max="${maxFecha()}" value="${f ? D.iso(f) : D.iso(D.hoy() > D.rango().hasta || D.hoy() < D.rango().desde ? D.rango().desde : D.hoy())}"></label>
    <div class="paso-horas" data-id="of-paso"><button class="icono-btn" data-d="-1" aria-label="Menos">−</button><output id="h-valor"></output><button class="icono-btn" data-d="1" aria-label="Más">${IC.mas}</button></div>
    <input class="campo" id="h-nota" maxlength="${LIMITES.texto}" placeholder="Nota (opcional), p. ej.: avería en línea 2" value="${esc(actual?.nota || '')}">
    <p class="aviso-norma">Es un apunte personal: no sustituye al registro de la empresa. Según el convenio (art. 23) las horas extra se pagan con un 75 % de recargo, o se pueden compensar con descanso (1 hora extra = 2 horas de descanso) dentro de los 4 meses siguientes.</p>
    <button class="boton" id="h-ok">Guardar</button>
    ${actual ? `<button class="boton secundario" id="h-quitar">${IC.basura} Quitar horas de este día</button>` : ''}</div>`);
  const valor = $('#h-valor', v);
  const pintar = () => { valor.textContent = O.fmtHoras(horas); };
  pintar();
  $('.paso-horas', v).onclick = (e) => {
    const b = e.target.closest('[data-d]'); if (!b) return;
    horas = Math.min(HORAS_EXTRA.maxDia, Math.max(HORAS_EXTRA.paso, horas + HORAS_EXTRA.paso * +b.dataset.d));
    vibrar(5); pintar();
  };
  $('#h-ok', v).onclick = () => {
    const fe = $('#h-fecha', v).value;
    if (!fe) { toast('Elige el día'); return; }
    const d = D.deIso(fe);
    const hv = O.horasValidas(horas);
    if (hv === null) { toast('Horas no válidas'); return; }
    if (f && D.iso(f) !== fe) O.guardarHoras(f, null);
    O.guardarHoras(d, hv, $('#h-nota', v).value.replace(/\s+/g, ' ').trim().slice(0, LIMITES.texto));
    cerrarHoja(); vibrar(); toast('Horas extra guardadas'); refrescar();
  };
  $('#h-quitar', v)?.addEventListener('click', () => { O.guardarHoras(f, null); cerrarHoja(); vibrar(); toast('Horas extra quitadas'); refrescar(); });
  abrirHoja(v);
}

/** Parte del detalle de un día para el perfil H. oficina */
export function seccionDia(f, refrescar) {
  const vac = O.vacaciones(), e = estadoDia(f, vac, O.horasExtra()), hx = O.horasDia(f);
  const esVac = vac.includes(D.iso(f));
  const caja = h(`<div class="mis-cambios" data-id="dia-mio"><div class="seccion-titulo">Mi día</div>
    <div class="cambio-actual"><span class="ci-ico ${esVac ? 'm-vac' : ''}">${esVac ? IC.sol : IC.maletin}</span><span class="fila-texto"><b>${esc(e.texto)}</b>${hx ? `<small>Horas extra: ${esc(O.fmtHoras(hx.horas))}${hx.nota ? ' · ' + esc(hx.nota) : ''}</small>` : ''}</span></div>
    <div class="opciones-cambio">
      ${esVac ? `<button class="opcion" data-a="quitar-vac"><span class="ci-ico m-vac">${IC.sol}</span><b>Quitar vacaciones</b><small>Vuelve a ser laborable</small></button>`
        : O.cuentaVacacion(f) ? `<button class="opcion" data-a="vac"><span class="ci-ico m-vac">${IC.sol}</span><b>Vacaciones</b><small>Gasta 1 día de ${VACACIONES_OFICINA.dias}</small></button>`
        : `<button class="opcion" disabled><span class="ci-ico">${IC.sol}</span><b>Vacaciones</b><small>Este día ya es libre</small></button>`}
      <button class="opcion" data-a="horas"><span class="ci-ico m-horas">${IC.reloj}</span><b>${hx ? 'Cambiar horas extra' : 'Horas extra'}</b><small>${hx ? esc(O.fmtHoras(hx.horas)) : 'Apunta las horas de más'}</small></button>
    </div>
    ${e.clase.startsWith('of-lab') && !e.baja ? `<p class="aviso-norma">${esc(O.horarioDia(f, perfil()).nota)}</p>` : ''}</div>`);
  caja.onclick = (ev) => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'horas') { hojaHoras(f, refrescar); return; }
    if (b.dataset.a === 'quitar-vac') { O.guardarVacaciones(O.quitarVacaciones(f, f)); cerrarHoja(); vibrar(); toast('Vacaciones quitadas'); refrescar(); return; }
    const res = O.añadirVacaciones(f, f);
    if (!res.ok) { toast(res.msg); return; }
    O.guardarVacaciones(res.lista); cerrarHoja(); vibrar(); toast('Día de vacaciones guardado'); refrescar();
  };
  return caja;
}

/** Botones rápidos bajo los filtros */
export function accionesOficina(refrescar) {
  const a = h(`<div class="acciones-rapidas" data-id="of-acciones">
    <button class="boton pequeno" data-a="vac">${IC.sol} Vacaciones</button>
    <button class="boton secundario pequeno" data-a="horas">${IC.reloj} Horas extra</button></div>`);
  a.onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'vac') hojaVacaciones(refrescar); else hojaHoras(null, refrescar); };
  return a;
}
