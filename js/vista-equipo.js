// Pantallas de «Mi equipo» (mandos)
import * as D from './datos.js';
import * as Q from './equipo.js';
import { perfil } from './usuario.js';
import { puestosDeZona, puestoPorId } from './puestos.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, IC, vibrar, cap1 } from './ui.js';

const SECCIONES = [['hoy', 'Hoy'], ['solicitudes', 'Solicitudes'], ['eventuales', 'Eventuales'], ['empleados', 'Empleados']];
export const PULSACION = 450; // ms que hay que mantener pulsado un día para empezar a seleccionar
const vista = { quien: '', pestana: 'hoy', dia: null, mes: null, sel: new Set(), zona: null, turno: null, zonaEv: null, puesto: '', borrador: '' };
const TIPO = { libre: 'Día libre', salida: 'Salida', cambio: 'Aviso' };
const TURNOS = ['M', 'T', 'N'];
const larga = (k) => cap1(D.fechaLarga(D.deIso(k)));
const corta = (k) => { const d = D.deIso(k); return `${D.DIAS[d.getDay()].slice(0, 3)} ${d.getDate()} ${D.MESES[d.getMonth()].slice(0, 3)}`; };
const fila = (titulo, sub, extra = '') => `<div class="fila"><span class="fila-texto"><b>${esc(titulo)}</b><small>${esc(sub)}</small></span>${extra}</div>`;
const etq = (texto, clase = '') => `<span class="eq-etq ${clase}">${esc(texto)}</span>`;
const turnoEtq = (t) => `<span class="pildora turno ${t}">${D.NOMBRE_TURNO[t]}</span>`;
const nombreEv = (id) => Q.EVENTUALES.find((x) => x.id === id)?.nombre || '';
const nombrePuesto = (a) => puestoPorId(a.puesto)?.nombre || 'Puesto sin concretar';
const flecha = '<svg class="flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

/** Quién falta ese día, según las solicitudes aceptadas */
const faltas = (lista, dia) => new Map(lista.filter((s) => s.fecha === dia && s.tipo !== 'cambio' && s.respuesta?.decision === 'aceptada').map((s) => [s.nombre, TIPO[s.tipo]]));
const solicitudesVivas = (m, e) => Q.solicitudes(m.relevo, e).filter((s) => s.fecha >= D.iso(Q.diaBase()));

let cerrarMenu = null; // quita la escucha de «tocar fuera» del desplegable

export function pintarEquipo() {
  const panel = $('#panel-equipo');
  if (!panel) return;
  cerrarMenu?.();
  panel.innerHTML = '';
  const m = Q.quienMira(perfil());
  if (!m) return;
  // otra persona, otro rol u otra zona: se empieza sin selecciones ni filtros anteriores
  const quien = `${m.nombre}|${m.rol}|${m.zona}|${m.relevo}`;
  if (vista.quien !== quien) Object.assign(vista, { quien, pestana: 'hoy', dia: null, mes: null, sel: new Set(), zona: m.rol === 'adjunto' ? m.zona : 'Todas', turno: null, zonaEv: null, puesto: '', borrador: '' });
  const e = Q.estado();
  const hoy = D.iso(Q.diaBase());
  if (!vista.dia || !Q.asignable(vista.dia)) vista.dia = hoy;
  for (const k of [...vista.sel]) if (!Q.asignable(k)) vista.sel.delete(k);
  const repintar = () => { const y = panel.scrollTop; pintarEquipo(); panel.scrollTop = y; };
  const c = { panel, m, e, hoy, repintar, por: `${m.nombre} (${Q.nombreMando(m)})`, mias: Q.deMiAlcance(m, solicitudesVivas(m, e)) };

  panel.append(h('<div class="cabecera-seccion"><h2>Mi equipo</h2></div>'));
  panel.append(h(`<p class="eq-sub">${esc(Q.nombreMando(m))} · Relevo ${m.relevo}</p>`));
  panel.append(menuSecciones(c));
  ({ hoy: pintarHoy, solicitudes: pintarSolicitudes, eventuales: pintarEventuales, empleados: pintarEmpleados })[vista.pestana](c);
  panel.append(h('<p class="ayuda eq-pie">Personas de ejemplo: todavía no se envía nada a otros móviles.</p>'));
}

function ir(c, pestana) { vista.pestana = pestana; vista.sel.clear(); c.repintar(); c.panel.scrollTop = 0; }

function menuSecciones(c) {
  const pend = Q.pendientes(c.mias).length;
  const punto = (k) => (k === 'solicitudes' && pend ? `<span class="eq-num">${pend}</span>` : '');
  const v = h(`<div class="eq-menu" data-id="eq-menu">
    <button type="button" class="eq-menu-btn" aria-haspopup="true" aria-expanded="false"><b>${SECCIONES.find((s) => s[0] === vista.pestana)[1]}</b>${pend && vista.pestana !== 'solicitudes' ? `<span class="eq-num" title="Solicitudes por responder">${pend}</span>` : ''}${flecha}</button>
    <div class="eq-menu-lista" hidden>${SECCIONES.map(([k, n]) => `<button type="button" data-p="${k}" class="${vista.pestana === k ? 'on' : ''}" aria-current="${vista.pestana === k}"><span>${n}</span>${punto(k)}</button>`).join('')}</div></div>`);
  const btn = $('.eq-menu-btn', v), lista = $('.eq-menu-lista', v);
  // tocar fuera solo cierra el menú: ese toque no pulsa lo que haya debajo
  const tragar = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
  const fuera = (ev) => {
    if (v.contains(ev.target)) return;
    poner(false);
    document.addEventListener('click', tragar, { capture: true, once: true });
    document.addEventListener('pointerup', () => setTimeout(() => document.removeEventListener('click', tragar, true), 50), { once: true });
  };
  const tecla = (ev) => { if (ev.key === 'Escape') { poner(false); btn.focus(); } };
  const poner = (si) => {
    lista.hidden = !si; btn.setAttribute('aria-expanded', String(si));
    document.removeEventListener('pointerdown', fuera, true); document.removeEventListener('keydown', tecla);
    cerrarMenu = null;
    if (si) { document.addEventListener('pointerdown', fuera, true); document.addEventListener('keydown', tecla); cerrarMenu = () => poner(false); }
  };
  btn.onclick = () => { vibrar(5); poner(lista.hidden); };
  lista.onclick = (ev) => { const b = ev.target.closest('[data-p]'); if (!b) return; poner(false); ir(c, b.dataset.p); };
  return v;
}

// ---------- Hoy ----------
function pintarHoy(c) {
  const { panel, m, e, hoy, mias } = c;
  const dia = vista.dia, turno = D.turno(m.relevo, D.deIso(dia));
  const equipo = Q.deMiAlcance(m, Q.EMPLEADOS);
  const fuera = faltas(mias, dia);
  const vienen = D.trabaja(turno) ? equipo.filter((x) => !fuera.has(x.nombre)) : [];
  const porResponder = Q.pendientes(mias).length;
  const ayer = D.iso(D.sumarDias(D.deIso(dia), -1)), manana = D.iso(D.sumarDias(D.deIso(dia), 1));

  const nav = h(`<div class="eq-nav" data-id="eq-dia">
    <button type="button" data-ir="${ayer}" aria-label="Día anterior" ${Q.asignable(ayer) ? '' : 'disabled'}>‹</button>
    <button type="button" class="eq-nav-titulo" data-ir="${hoy}"><b>${larga(dia)}</b><small>${dia === D.iso(D.hoy()) ? 'Hoy' : dia === hoy ? 'Primer día del calendario' : 'Tocar para volver al principio'}</small></button>
    <button type="button" data-ir="${manana}" aria-label="Día siguiente" ${Q.asignable(manana) ? '' : 'disabled'}>›</button></div>`);
  nav.onclick = (ev) => { const b = ev.target.closest('[data-ir]'); if (!b || b.disabled) return; vista.dia = b.dataset.ir; vibrar(5); c.repintar(); };
  panel.append(nav);

  const cifras = h(`<div class="eq-cifras" data-id="eq-cifras">
    <button type="button" class="stat" data-c="trabajan"><b>${vienen.length}</b> trabajan</button>
    <button type="button" class="stat" data-c="faltan"><b>${fuera.size}</b> faltan</button>
    <button type="button" class="stat" data-c="responder"><b>${porResponder}</b> por responder</button></div>`);
  cifras.onclick = (ev) => {
    const b = ev.target.closest('[data-c]'); if (!b) return;
    if (b.dataset.c === 'responder') ir(c, 'solicitudes');
    else if (b.dataset.c === 'faltan') hojaFaltan(c, dia, turno, fuera);
    else hojaTrabajan(c, dia, turno, vienen);
  };
  panel.append(cifras);

  // Eventuales que vienen ese día: primero los del turno del relevo
  const deDia = Q.deMiAlcance(m, e.asignaciones.filter((a) => a.fecha === dia)).sort((a, b) => TURNOS.indexOf(a.turno) - TURNOS.indexOf(b.turno));
  const filas = (l) => l.map((a) => fila(nombreEv(a.eventual), `${nombrePuesto(a)} · ${a.zona}`, turnoEtq(a.turno))).join('');
  const propios = deDia.filter((a) => a.turno === turno), otros = deDia.filter((a) => a.turno !== turno);
  const ev = h(`<div class="tarjeta"><h2>Eventuales${dia === D.iso(D.hoy()) ? ' hoy' : ' ese día'}</h2>
    ${propios.length ? filas(propios) : `<p class="ayuda">${D.trabaja(turno) ? 'Ninguno asignado a tu turno.' : 'Tu relevo no trabaja ese día.'}</p>`}
    ${otros.length ? `<span class="etiqueta-mini eq-otros">En otros turnos</span>${filas(otros)}` : ''}
    <button type="button" class="boton secundario pequeno eq-abajo">Asignar en el calendario</button></div>`);
  $('button', ev).onclick = () => { vista.mes = dia.slice(0, 7); ir(c, 'eventuales'); };
  panel.append(ev);

  panel.append(tarjetaNotas(c));
}

function hojaLista(titulo, sub, cuerpo, extra = '') {
  const v = h(`<div class="form-hoja"><h3>${esc(titulo)}</h3><div class="sub">${esc(sub)}</div>${cuerpo}${extra}<button type="button" class="boton" data-cerrar>Cerrar</button></div>`);
  $('[data-cerrar]', v).onclick = cerrarHoja;
  abrirHoja(v);
  return v;
}
const porZonas = (lista, extra) => Q.ZONAS_ADJUNTO.filter((z) => lista.some((x) => x.zona === z))
  .map((z) => `<div class="tarjeta"><h2>${esc(z)}</h2>${lista.filter((x) => x.zona === z).map((x) => fila(x.nombre, z, extra(x))).join('')}</div>`).join('');

function hojaTrabajan(c, dia, turno, vienen) {
  const v = hojaLista(`Trabajan ${vienen.length}`, `${larga(dia)} · ${D.trabaja(turno) ? D.NOMBRE_TURNO[turno] : 'tu relevo no trabaja'}`,
    vienen.length ? porZonas(vienen, () => '') : '<p class="ayuda">Nadie trabaja ese día.</p>',
    '<button type="button" class="boton secundario" data-todos>Ver todos los empleados</button>');
  $('[data-todos]', v).onclick = () => { cerrarHoja(); ir(c, 'empleados'); };
}
function hojaFaltan(c, dia, turno, fuera) {
  const lista = Q.EMPLEADOS.filter((x) => fuera.has(x.nombre));
  hojaLista(lista.length === 1 ? 'Falta 1 persona' : `Faltan ${lista.length}`, larga(dia),
    lista.length ? `<div class="tarjeta">${lista.map((x) => fila(x.nombre, x.zona, etq(fuera.get(x.nombre), 'verde'))).join('')}</div>`
      : `<p class="ayuda">${D.trabaja(turno) ? 'No falta nadie.' : 'Tu relevo no trabaja ese día.'}</p>`);
}

function tarjetaNotas(c) {
  const { m, e } = c;
  const quien = (n) => `${n.rol === 'jefe' ? 'Jefe de relevo' : `Adjunto de ${n.zona}`} · Relevo ${n.relevo}`;
  const cuando = (n) => { const d = new Date(n.creada); return `${d.getDate()} ${D.MESES[d.getMonth()].slice(0, 3)}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const v = h(`<div class="tarjeta" data-id="eq-notas"><h2>Notas</h2>
    <textarea class="campo" rows="2" maxlength="${Q.MAX_NOTA}" aria-label="Escribir una nota" placeholder="Escribe una nota para los demás mandos…"></textarea>
    <button type="button" class="boton pequeno eq-abajo" data-poner>Dejar nota</button>
    <div class="eq-notas">${Q.notas(e).map((n) => `<div class="eq-nota"><div class="eq-nota-cab"><span><b>${esc(n.autor)}</b><small>${esc(quien(n))} · ${cuando(n)}</small></span>
      ${n.id.startsWith('u') && n.autor === m.nombre ? `<button type="button" class="chip" data-borrar="${esc(n.id)}">Borrar</button>` : ''}</div><p>${esc(n.texto)}</p></div>`).join('')}</div>
    <p class="ayuda">De momento las notas solo se guardan en este móvil.</p></div>`);
  const area = $('textarea', v);
  area.value = vista.borrador;
  area.oninput = () => { vista.borrador = area.value; };
  v.onclick = (ev) => {
    if (ev.target.closest('[data-poner]')) {
      if (!Q.ponerNota(m, area.value)) { toast('Escribe algo primero'); area.focus(); return; }
      vista.borrador = ''; vibrar(); toast('Nota guardada'); c.repintar();
    }
    const b = ev.target.closest('[data-borrar]');
    if (b) { Q.borrarNota(b.dataset.borrar, m.nombre); toast('Nota borrada'); c.repintar(); }
  };
  return v;
}

// ---------- Solicitudes ----------
function pintarSolicitudes(c) {
  const { panel, m, e, mias, por } = c;
  const todas = solicitudesVivas(m, e);
  const fechas = [...new Set(mias.map((s) => s.fecha))].sort();
  if (!fechas.length) panel.append(h(`<div class="tarjeta"><p class="ayuda">No hay solicitudes${m.rol === 'adjunto' ? ' en tu zona' : ''}.</p></div>`));
  for (const f of fechas) {
    // cuántas personas lo han pedido ese día en TODO el relevo (aún no hay límite)
    const n = todas.filter((s) => s.fecha === f && s.tipo !== 'cambio').length;
    panel.append(h(`<div class="eq-fecha"><b>${larga(f)}</b>${n ? etq(n === 1 ? '1 persona lo pide' : `${n} personas lo piden`, n > 1 ? 'ambar' : '') : ''}</div>`));
    for (const s of mias.filter((x) => x.fecha === f)) {
      const r = s.respuesta;
      const card = h(`<div class="tarjeta">${fila(s.nombre, s.zona, etq(TIPO[s.tipo], s.tipo === 'libre' ? 'verde' : ''))}
        <p class="ayuda">${esc(s.dato)}</p>
        ${s.tipo === 'cambio' ? '' : r ? fila(r.decision === 'aceptada' ? 'Aceptada' : 'Rechazada', `Respondió ${r.por}`, '<button type="button" class="chip" data-d="">Deshacer</button>')
    : '<div class="eq-dos"><button type="button" class="boton" data-d="aceptada">Aceptar</button><button type="button" class="boton secundario" data-d="rechazada">Rechazar</button></div>'}</div>`);
      card.onclick = (ev) => {
        const b = ev.target.closest('[data-d]'); if (!b) return;
        Q.responder(s.id, b.dataset.d, por); vibrar();
        if (b.dataset.d) toast(b.dataset.d === 'aceptada' ? 'Solicitud aceptada' : 'Solicitud rechazada');
        c.repintar();
      };
      panel.append(card);
    }
  }
}

// ---------- Empleados ----------
function pintarEmpleados(c) {
  const { panel, m, e, hoy } = c;
  const dia = vista.dia, turno = D.turno(m.relevo, D.deIso(dia));
  const fuera = faltas(solicitudesVivas(m, e), dia);
  const sel = h(`<label class="eq-filtro"><span class="etiqueta-mini">Zona</span><select class="campo">${['Todas', ...Q.ZONAS_ADJUNTO].map((z) => `<option value="${esc(z)}" ${z === vista.zona ? 'selected' : ''}>${z === 'Todas' ? 'Todas las zonas' : esc(z)}</option>`).join('')}</select></label>`);
  $('select', sel).onchange = (ev) => { vista.zona = ev.target.value; c.repintar(); };
  panel.append(sel);
  panel.append(h(`<p class="ayuda eq-situacion">Situación ${dia === D.iso(D.hoy()) ? 'de hoy' : `del ${D.fechaLarga(D.deIso(dia))}`}${dia === hoy ? '' : ' (el día elegido en «Hoy»)'}.</p>`));
  const estadoDe = (x) => (fuera.has(x.nombre) ? etq(fuera.get(x.nombre), 'verde') : D.trabaja(turno) ? etq('Trabaja') : etq(turno === 'V' ? 'Vacaciones' : 'Libra'));
  const lista = Q.EMPLEADOS.filter((x) => vista.zona === 'Todas' || x.zona === vista.zona);
  panel.append(...[...h(`<div>${porZonas(lista, estadoDe)}</div>`).children]);
}

// ---------- Eventuales: calendario para asignar ----------
function pintarEventuales(c) {
  const { panel, m, e, hoy, repintar } = c;
  const rango = D.rango(), min = hoy.slice(0, 7), max = D.iso(rango.hasta).slice(0, 7);
  if (!vista.mes || vista.mes < min || vista.mes > max) vista.mes = min;
  const [a, mes] = vista.mes.split('-').map(Number);
  const otro = (n) => D.iso(new Date(a, mes - 1 + n, 1)).slice(0, 7);
  const mias = Q.deMiAlcance(m, e.asignaciones);
  const delDia = (k) => mias.filter((x) => x.fecha === k);

  const dias = new Date(a, mes, 0).getDate(), hueco = (new Date(a, mes - 1, 1).getDay() + 6) % 7;
  let celdas = '<div class="dia vacio"></div>'.repeat(hueco);
  for (let n = 1; n <= dias; n++) {
    const fecha = new Date(a, mes - 1, n), k = D.iso(fecha);
    const hay = delDia(k);
    const marcas = TURNOS.map((t) => { const q = hay.filter((x) => x.turno === t).length; return q ? `<i class="turno ${t}">${t}${q > 1 ? q : ''}</i>` : ''; }).join('');
    const voz = `${D.fechaLarga(fecha)}${hay.length ? `, asignados: ${hay.map((x) => D.NOMBRE_TURNO[x.turno]).join(', ')}` : ''}`;
    const clases = ['dia', D.trabaja(D.turno(m.relevo, fecha)) ? '' : 'descansa', k < hoy ? 'pasado' : '', k === D.iso(D.hoy()) ? 'hoy' : '', vista.sel.has(k) ? 'elegido' : ''].filter(Boolean).join(' ');
    celdas += `<button type="button" class="${clases}" data-d="${k}" aria-pressed="${vista.sel.has(k)}" aria-label="${esc(voz)}"><span class="num">${n}</span><span class="eq-marcas">${marcas}</span></button>`;
  }
  const cal = h(`<div class="tarjeta eq-cal" data-id="eq-cal">
    <div class="eq-nav"><button type="button" data-mes="${otro(-1)}" aria-label="Mes anterior" ${vista.mes > min ? '' : 'disabled'}>‹</button>
      <b class="eq-nav-titulo">${cap1(D.MESES[mes - 1])} ${a}</b>
      <button type="button" data-mes="${otro(1)}" aria-label="Mes siguiente" ${vista.mes < max ? '' : 'disabled'}>›</button></div>
    <div class="dias-semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => `<div>${x}</div>`).join('')}</div>
    <div class="rejilla no-swipe">${celdas}</div>
    <p class="ayuda">M mañana · T tarde · N noche. Los días apagados tu relevo no trabaja.</p></div>`);
  cal.querySelector('.eq-nav').onclick = (ev) => { const b = ev.target.closest('[data-mes]'); if (!b || b.disabled) return; vista.mes = b.dataset.mes; vibrar(5); repintar(); };
  panel.append(cal);

  const barra = h(`<div class="eq-barra" role="status"></div>`);
  const pintarBarra = () => {
    const n = vista.sel.size;
    barra.innerHTML = n ? `<b>${n === 1 ? '1 día seleccionado' : `${n} días seleccionados`}</b><div class="eq-dos"><button type="button" class="boton" data-a="asignar">Asignar</button><button type="button" class="boton secundario" data-a="limpiar">Cancelar</button></div>`
      : '<p class="ayuda">Toca un día para asignar. Para varios días, mantén pulsado uno y arrastra. Si mantienes pulsado uno ya seleccionado y arrastras, se quitan.</p>';
  };
  const marcar = () => {
    cal.querySelectorAll('[data-d]').forEach((x) => { const si = vista.sel.has(x.dataset.d); x.classList.toggle('elegido', si); x.setAttribute('aria-pressed', si); });
    pintarBarra();
  };
  barra.onclick = (ev) => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'limpiar') { vista.sel.clear(); marcar(); } else hojaAsignar(c, [...vista.sel].sort());
  };
  pintarBarra();
  panel.append(barra);

  gestosCalendario($('.rejilla', cal), marcar, (k) => {
    if (vista.sel.size) { if (Q.asignable(k)) { if (!vista.sel.delete(k)) vista.sel.add(k); vibrar(5); marcar(); } return; }
    if (Q.asignable(k) || delDia(k).length) hojaAsignar(c, [k]);
  });
}

/** Tocar un día, o mantenerlo pulsado y arrastrar para seleccionar (o quitar) un tramo */
function gestosCalendario(rejilla, marcar, tocar) {
  let espera = null, ancla = null, antes = null, quitar = false, arrastrando = false, x0 = 0, y0 = 0, mudo = 0;
  const celda = (el) => { const b = el?.closest?.('[data-d]'); return b && rejilla.contains(b) ? b : null; };
  const extender = (hasta) => {
    const [desde, fin] = [ancla, hasta].sort();
    vista.sel = new Set(antes);
    for (const d of D.dias(D.deIso(desde), D.deIso(fin))) { const k = D.iso(d); if (!Q.asignable(k)) continue; if (quitar) vista.sel.delete(k); else vista.sel.add(k); }
    marcar();
  };
  const soltar = () => {
    clearTimeout(espera);
    if (!arrastrando) return;
    arrastrando = false; mudo = Date.now() + 500; // el «clic» que llega al soltar no cuenta
    rejilla.classList.remove('arrastrando');
  };
  rejilla.addEventListener('pointerdown', (ev) => {
    const b = celda(ev.target);
    soltar();
    mudo = 0;
    if (!b || ev.button > 0 || !ev.isPrimary || !Q.asignable(b.dataset.d)) return;
    x0 = ev.clientX; y0 = ev.clientY;
    espera = setTimeout(() => {
      if (!rejilla.isConnected) return;
      arrastrando = true; ancla = b.dataset.d; antes = new Set(vista.sel); quitar = antes.has(ancla);
      rejilla.classList.add('arrastrando');
      try { rejilla.setPointerCapture(ev.pointerId); } catch { /* el dedo ya no está */ }
      vibrar(25); extender(ancla);
    }, PULSACION);
  });
  rejilla.addEventListener('pointermove', (ev) => {
    if (!arrastrando) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) clearTimeout(espera); return; }
    const b = celda(document.elementFromPoint(ev.clientX, ev.clientY));
    if (b) extender(b.dataset.d);
  });
  rejilla.addEventListener('pointerup', soltar);
  rejilla.addEventListener('pointercancel', soltar);
  rejilla.addEventListener('pointerleave', () => { if (!arrastrando) clearTimeout(espera); });
  // mientras se arrastra, el dedo no desplaza la pantalla
  rejilla.addEventListener('touchmove', (ev) => { if (arrastrando) ev.preventDefault(); }, { passive: false });
  rejilla.addEventListener('contextmenu', (ev) => ev.preventDefault());
  rejilla.addEventListener('click', (ev) => {
    const b = celda(ev.target);
    if (!b || Date.now() < mudo) return;
    tocar(b.dataset.d);
  });
}

/** Ventana de un día (o de varios): quién está asignado y a quién asignar */
function hojaAsignar(c, fechas) {
  const { m, por, repintar } = c;
  const e = Q.estado();
  const libres = fechas.filter(Q.asignable);
  const turnoRelevo = D.turno(m.relevo, D.deIso(fechas[0]));
  let turno = vista.turno || (D.trabaja(turnoRelevo) ? turnoRelevo : 'M');
  let zona = m.rol === 'adjunto' ? m.zona : (vista.zonaEv || Q.ZONAS_ADJUNTO[0]);
  let elegido = null;
  const hechas = Q.deMiAlcance(m, e.asignaciones.filter((a) => fechas.includes(a.fecha))).sort((x, y) => x.fecha.localeCompare(y.fecha) || TURNOS.indexOf(x.turno) - TURNOS.indexOf(y.turno));
  const titulo = fechas.length === 1 ? larga(fechas[0]) : `${fechas.length} días`;
  const sub = fechas.length === 1 ? (D.trabaja(turnoRelevo) ? `Tu relevo trabaja de ${D.NOMBRE_TURNO[turnoRelevo].toLowerCase()}` : 'Tu relevo no trabaja') : fechas.map(corta).join(' · ');

  const v = h(`<div class="form-hoja"><h3>${esc(titulo)}</h3><div class="sub">${esc(sub)}</div>
    ${hechas.length ? `<span class="etiqueta-mini">Asignados</span><div class="tarjeta">${hechas.map((a) => fila(nombreEv(a.eventual), `${fechas.length > 1 ? corta(a.fecha) + ' · ' : ''}${D.NOMBRE_TURNO[a.turno]} · ${nombrePuesto(a)}${m.rol === 'jefe' ? ` · ${a.zona}` : ''}`,
    `<button type="button" class="chip" data-q="${esc(a.eventual)}" data-f="${a.fecha}">Quitar</button>`)).join('')}</div>` : ''}
    ${libres.length ? `<span class="etiqueta-mini">Turno</span>
    <div class="eq-chips" data-turnos>${TURNOS.map((t) => `<button type="button" class="chip" data-t="${t}">${D.NOMBRE_TURNO[t]}</button>`).join('')}</div>
    ${m.rol === 'jefe' ? `<label><span class="etiqueta-mini">Zona</span><select class="campo" id="eq-z">${Q.ZONAS_ADJUNTO.map((z) => `<option ${z === zona ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></label>` : ''}
    <label><span class="etiqueta-mini">Puesto${m.rol === 'adjunto' ? ` en ${esc(zona)}` : ''}</span><select class="campo" id="eq-p"></select></label>
    <span class="etiqueta-mini">Eventual</span>
    <div class="eq-evs" role="radiogroup" aria-label="Eventual">${Q.EVENTUALES.map((ev) => {
    const n = Q.diasLibresDe(ev, libres, e).length;
    const clase = n === libres.length ? 'si' : n ? 'parte' : 'no';
    const texto = n === libres.length ? 'Disponible' : n ? `Libre ${n} de ${libres.length} días` : libres.length === 1 ? 'Ya tiene turno' : 'No disponible';
    return `<button type="button" role="radio" aria-checked="false" data-ev="${ev.id}" ${n ? '' : 'disabled'}><span class="eq-punto ${clase}" aria-hidden="true"></span><span class="fila-texto"><b>${esc(ev.nombre)}</b><small>${texto}</small></span></button>`;
  }).join('')}</div>
    <button type="button" class="boton" id="eq-ok" disabled>Elige un eventual</button>` : ''}
    <button type="button" class="boton secundario" data-cerrar>Cerrar</button></div>`);

  const puestos = () => {
    const sel = $('#eq-p', v); if (!sel) return;
    const lista = puestosDeZona(zona);
    if (!lista.some((p) => p.id === vista.puesto)) vista.puesto = '';
    sel.innerHTML = `<option value="">Sin concretar</option>${lista.map((p) => `<option value="${esc(p.id)}" ${p.id === vista.puesto ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}`;
  };
  const marcar = () => {
    v.querySelectorAll('[data-t]').forEach((x) => { x.classList.toggle('on', x.dataset.t === turno); x.setAttribute('aria-pressed', x.dataset.t === turno); });
    v.querySelectorAll('[data-ev]').forEach((x) => { x.classList.toggle('on', x.dataset.ev === elegido); x.setAttribute('aria-checked', x.dataset.ev === elegido); });
    const ok = $('#eq-ok', v);
    if (ok) { ok.disabled = !elegido; ok.textContent = elegido ? `Asignar a ${nombreEv(elegido)}` : 'Elige un eventual'; }
  };
  puestos(); marcar();
  $('#eq-z', v)?.addEventListener('change', (ev) => { zona = ev.target.value; vista.zonaEv = zona; puestos(); });
  $('#eq-p', v)?.addEventListener('change', (ev) => { vista.puesto = ev.target.value; });
  v.onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.t) { turno = b.dataset.t; vista.turno = turno; vibrar(5); marcar(); }
    else if (b.dataset.ev) { elegido = b.dataset.ev; vibrar(5); marcar(); }
    else if (b.dataset.q) { Q.quitarAsignacion(b.dataset.q, b.dataset.f); toast('Quitado'); repintar(); hojaAsignar(c, fechas); }
    else if (b.id === 'eq-ok') {
      const n = Q.asignar(elegido, libres, turno, por, { zona, puesto: $('#eq-p', v).value });
      vista.sel.clear(); cerrarHoja(); vibrar(); toast(n === 1 ? '1 día asignado' : `${n} días asignados`); repintar();
    } else if (b.hasAttribute('data-cerrar')) cerrarHoja();
  };
  abrirHoja(v);
}
