// Pantallas de «Mi equipo» (mandos)
import * as D from './datos.js';
import * as Q from './equipo.js';
import * as SO from './solicitudes.js';
import { perfil } from './usuario.js';
import { puestosDeZona, puestoPorId } from './puestos.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, IC, vibrar, cap1 } from './ui.js';

const SECCIONES = [['hoy', 'Hoy'], ['solicitudes', 'Solicitudes'], ['eventuales', 'Eventuales'], ['empleados', 'Empleados']];
export const PULSACION = 450; // ms que hay que mantener pulsado un día para empezar a seleccionar
const vista = { quien: '', pestana: 'hoy', dia: null, mes: null, sel: new Set(), zona: null, turno: null, zonaEv: null, puesto: '', borrador: '', abiertos: new Set(), zonaSol: null };
const TIPO = { libre: 'Día libre', medio: 'Medio día', salida: 'Salida', cambio: 'Aviso' };
const TURNOS = ['M', 'T', 'N'];
const larga = (k) => cap1(D.fechaLarga(D.deIso(k)));
const corta = (k) => { const d = D.deIso(k); return `${D.DIAS[d.getDay()].slice(0, 3)} ${d.getDate()} ${D.MESES[d.getMonth()].slice(0, 3)}`; };
const fila = (titulo, sub, extra = '') => `<div class="fila"><span class="fila-texto"><b>${esc(titulo)}</b><small>${esc(sub)}</small></span>${extra}</div>`;
const etq = (texto, clase = '') => `<span class="eq-etq ${clase}">${esc(texto)}</span>`;
const turnoEtq = (t) => `<span class="pildora turno ${t}">${D.NOMBRE_TURNO[t]}</span>`;
const nombreEv = (id) => Q.eventuales().find((x) => x.id === id)?.nombre || '';
const RESPUESTA = { pendiente: 'sin contestar', aceptada: 'de acuerdo' };
const nombrePuesto = (a) => puestoPorId(a.puesto)?.nombre || 'Puesto sin concretar';
const flecha = '<svg class="flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

/** Quién falta ese día, según las solicitudes aceptadas */
const faltas = (lista, dia) => new Map(lista.filter((s) => s.fecha === dia && s.tipo !== 'cambio' && s.respuesta?.decision === 'aceptada').map((s) => [Q.clave(s), TIPO[s.tipo]]));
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
  const antes = vista.quien;
  if (vista.quien !== quien) Object.assign(vista, { quien, pestana: 'hoy', dia: null, mes: null, sel: new Set(), zona: m.rol === 'adjunto' ? m.zona : 'Todas', turno: null, zonaEv: null, puesto: '', borrador: '', zonaSol: m.rol === 'adjunto' ? m.zona : 'Todas' });
  if (vista.quien !== antes) vista.abiertos.clear();
  const e = Q.estado();
  const hoy = D.iso(Q.diaBase());
  if (!vista.dia || !Q.asignable(vista.dia)) vista.dia = hoy;
  for (const k of [...vista.sel]) if (!Q.asignable(k)) vista.sel.delete(k);
  const repintar = () => { const y = panel.scrollTop; pintarEquipo(); panel.scrollTop = y; };
  const c = { panel, m, e, hoy, repintar, por: `${m.nombre} (${Q.nombreMando(m)})`, mias: Q.deMiAlcance(m, solicitudesVivas(m, e)) };

  panel.append(h('<div class="cabecera-seccion"><h2>Mi equipo</h2></div>'));
  panel.append(h(`<p class="eq-sub">${esc(Q.nombreMando(m))} · Relevo ${m.relevo}</p>`));
  if (Q.real() && !SO.activa()?.yo.rol) panel.append(h('<p class="ayuda">Tu puesto de mando aún no está aprobado.</p>'));
  panel.append(menuSecciones(c));
  ({ hoy: pintarHoy, solicitudes: pintarSolicitudes, eventuales: pintarEventuales, empleados: pintarEmpleados })[vista.pestana](c);
}

function ir(c, pestana) { vista.pestana = pestana; vista.sel.clear(); vista.abiertos.clear(); c.repintar(); c.panel.scrollTop = 0; }

/** Cuadro desplegable, cerrado al entrar en la sección; recuerda si lo has abierto mientras sigas en ella */
function grupo(clave, icono, titulo, sub, cuerpo) {
  const d = h(`<details class="grupo eq-grupo" data-id="eq-${clave}" ${vista.abiertos.has(clave) ? 'open' : ''}>
    <summary><span class="ico">${icono}</span><span><b>${esc(titulo)}</b><small>${esc(sub)}</small></span>${flecha}</summary>
    <div class="grupo-cuerpo">${cuerpo}</div></details>`);
  d.addEventListener('toggle', () => { if (d.open) vista.abiertos.add(clave); else vista.abiertos.delete(clave); });
  return d;
}
const zonaSelector = (valor) => `<label class="eq-filtro"><span class="etiqueta-mini">Zona</span><select class="campo">${['Todas', ...Q.ZONAS_ADJUNTO].map((z) => `<option value="${esc(z)}" ${z === valor ? 'selected' : ''}>${z === 'Todas' ? 'Todas las zonas' : esc(z)}</option>`).join('')}</select></label>`;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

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
  const equipo = Q.deMiAlcance(m, Q.empleados());
  const fuera = faltas(mias, dia);
  const vienen = D.trabaja(turno) ? equipo.filter((x) => !fuera.has(Q.clave(x))) : [];
  const porResponder = Q.pendientes(mias).length;
  const ayer = D.iso(D.sumarDias(D.deIso(dia), -1)), manana = D.iso(D.sumarDias(D.deIso(dia), 1));

  const nav = h(`<div class="eq-nav" data-id="eq-dia">
    <button type="button" data-ir="${ayer}" aria-label="Día anterior" ${Q.asignable(ayer) ? '' : 'disabled'}>‹</button>
    <button type="button" class="eq-nav-titulo" data-ir="${hoy}"><b>${larga(dia)}</b>${dia === D.iso(D.hoy()) ? '<small>Hoy</small>' : ''}</button>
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
  const filas = (l) => l.map((a) => fila(nombreEv(a.eventual), `${nombrePuesto(a)} · ${a.zona}${a.estado ? ` · ${RESPUESTA[a.estado]}` : ''}`, turnoEtq(a.turno))).join('');
  const propios = deDia.filter((a) => a.turno === turno), otros = deDia.filter((a) => a.turno !== turno);
  const ev = grupo('eventuales', IC.maletin, `Eventuales ${dia === D.iso(D.hoy()) ? 'hoy' : 'ese día'}`, deDia.length ? plural(deDia.length, 'asignado', 'asignados') : 'Ninguno',
    `${propios.length ? filas(propios) : `<p class="ayuda">${D.trabaja(turno) ? 'Ninguno en tu turno.' : 'Tu relevo no trabaja ese día.'}</p>`}
    ${otros.length ? `<span class="etiqueta-mini">En otros turnos</span>${filas(otros)}` : ''}
    <button type="button" class="boton secundario pequeno">Asignar en el calendario</button>`);
  $('button', ev).onclick = () => { vista.mes = dia.slice(0, 7); ir(c, 'eventuales'); };
  panel.append(ev);

  panel.append(grupoNotas(c));
}

function hojaLista(titulo, sub, cuerpo, extra = '') {
  const v = h(`<div class="form-hoja"><h3>${esc(titulo)}</h3><div class="sub">${esc(sub)}</div>${cuerpo}${extra}<button type="button" class="boton" data-cerrar>Cerrar</button></div>`);
  $('[data-cerrar]', v).onclick = cerrarHoja;
  abrirHoja(v);
  return v;
}
const porZonas = (lista, extra) => [...new Set([...Q.ZONAS_ADJUNTO, ...lista.map((x) => x.zona)])].filter((z) => lista.some((x) => x.zona === z))
  .map((z) => `<div class="tarjeta"><h2>${esc(z)}</h2>${lista.filter((x) => x.zona === z).map((x) => fila(x.nombre, z, extra(x))).join('')}</div>`).join('');

function hojaTrabajan(c, dia, turno, vienen) {
  const v = hojaLista(`Trabajan ${vienen.length}`, `${larga(dia)} · ${D.trabaja(turno) ? D.NOMBRE_TURNO[turno] : 'tu relevo no trabaja'}`,
    vienen.length ? porZonas(vienen, () => '') : '<p class="ayuda">Nadie trabaja ese día.</p>',
    '<button type="button" class="boton secundario" data-todos>Ver todos los empleados</button>');
  $('[data-todos]', v).onclick = () => { cerrarHoja(); ir(c, 'empleados'); };
}
function hojaFaltan(c, dia, turno, fuera) {
  const lista = Q.empleados().filter((x) => fuera.has(Q.clave(x)));
  hojaLista(lista.length === 1 ? 'Falta 1 persona' : `Faltan ${lista.length}`, larga(dia),
    lista.length ? `<div class="tarjeta">${lista.map((x) => fila(x.nombre, x.zona, etq(fuera.get(Q.clave(x)), 'verde'))).join('')}</div>`
      : `<p class="ayuda">${D.trabaja(turno) ? 'No falta nadie.' : 'Tu relevo no trabaja ese día.'}</p>`);
}

function grupoNotas(c) {
  const { m, e } = c;
  const quien = (n) => `${n.rol === 'jefe' ? 'Jefe de relevo' : `Adjunto de ${n.zona}`} · Relevo ${n.relevo}`;
  const cuando = (n) => { const d = new Date(n.creada); return `${d.getDate()} ${D.MESES[d.getMonth()].slice(0, 3)}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const todas = Q.notas(e);
  const v = grupo('notas', IC.nota, 'Notas', plural(todas.length, 'nota', 'notas'),
    `<textarea class="campo" rows="2" maxlength="${Q.MAX_NOTA}" aria-label="Escribir una nota" placeholder="Nueva nota…"></textarea>
    <button type="button" class="boton pequeno" data-poner>Dejar nota</button>
    <div>${todas.map((n) => `<div class="eq-nota"><div class="eq-nota-cab"><span><b>${esc(n.autor)}</b><small>${esc(quien(n))} · ${cuando(n)}</small></span>
      ${(Q.real() ? n.mia : n.id.startsWith('u') && n.autor === m.nombre) ? `<button type="button" class="chip" data-borrar="${esc(n.id)}">Borrar</button>` : ''}</div><p>${esc(n.texto)}</p></div>`).join('')}</div>`);
  const area = $('textarea', v);
  area.value = vista.borrador;
  area.oninput = () => { vista.borrador = area.value; };
  v.onclick = async (ev) => {
    const poner = ev.target.closest('[data-poner]');
    if (poner) {
      if (poner.disabled) return;
      if (!area.value.trim()) { toast('Escribe algo primero'); area.focus(); return; }
      poner.disabled = true;
      const texto = area.value;
      try { await Q.ponerNota(m, texto); } catch (e) { toast(e.message); poner.disabled = false; return; }
      // si mientras se enviaba ha empezado otra nota, no se le borra
      if (vista.borrador !== texto && vista.borrador) { toast('Nota guardada'); c.repintar(); return; }
      vista.borrador = ''; vibrar(); toast('Nota guardada'); c.repintar();
    }
    const b = ev.target.closest('[data-borrar]');
    if (b) {
      b.disabled = true;
      try { await Q.borrarNota(b.dataset.borrar, m.nombre); toast('Nota borrada'); } catch (e) { toast(e.message); }
      c.repintar();
    }
  };
  return v;
}

// ---------- Calendario de un mes (solicitudes y eventuales) ----------
function mesVisible(min, max) {
  if (!vista.mes || vista.mes < min || vista.mes > max) vista.mes = min;
  const [a, m] = vista.mes.split('-').map(Number);
  return { a, m: m - 1, nombre: D.MESES[m - 1] };
}
/** `celda(fecha, k)` devuelve { marcas, clases, voz } de cada día */
function calendarioMes(c, celda) {
  const min = c.hoy.slice(0, 7), max = D.iso(D.rango().hasta).slice(0, 7);
  const { a, m, nombre } = mesVisible(min, max);
  const otro = (n) => D.iso(new Date(a, m + n, 1)).slice(0, 7);
  const dias = new Date(a, m + 1, 0).getDate(), hueco = (new Date(a, m, 1).getDay() + 6) % 7;
  let celdas = '<div class="dia vacio"></div>'.repeat(hueco);
  for (let n = 1; n <= dias; n++) {
    const fecha = new Date(a, m, n), k = D.iso(fecha);
    const x = celda(fecha, k);
    const clases = ['dia', D.trabaja(D.turno(c.m.relevo, fecha)) ? '' : 'descansa', k < c.hoy ? 'pasado' : '', k === D.iso(D.hoy()) ? 'hoy' : '', ...(x.clases || [])].filter(Boolean).join(' ');
    celdas += `<button type="button" class="${clases}" data-d="${k}" ${x.pulsado === undefined ? '' : `aria-pressed="${x.pulsado}"`} aria-label="${esc(D.fechaLarga(fecha) + (x.voz ? `, ${x.voz}` : ''))}"><span class="num">${n}</span><span class="eq-marcas">${x.marcas}</span></button>`;
  }
  const cal = h(`<div class="tarjeta eq-cal" data-id="eq-cal">
    <div class="eq-nav"><button type="button" data-mes="${otro(-1)}" aria-label="Mes anterior" ${vista.mes > min ? '' : 'disabled'}>‹</button>
      <b class="eq-nav-titulo">${cap1(nombre)} ${a}</b>
      <button type="button" data-mes="${otro(1)}" aria-label="Mes siguiente" ${vista.mes < max ? '' : 'disabled'}>›</button></div>
    <div class="dias-semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => `<div>${x}</div>`).join('')}</div>
    <div class="rejilla no-swipe">${celdas}</div></div>`);
  cal.querySelector('.eq-nav').onclick = (ev) => { const b = ev.target.closest('[data-mes]'); if (!b || b.disabled) return; vista.mes = b.dataset.mes; vibrar(5); c.repintar(); };
  return cal;
}

// ---------- Solicitudes ----------
const enAlcance = (m, s) => s.puedo ?? (m.rol === 'jefe' || s.zona === m.zona); // con servidor lo decide él

/** Una solicitud: quién, qué pide y aceptar o rechazar */
function filaSolicitud(c, s, alCambiar) {
  const r = s.respuesta;
  const botones = s.tipo === 'cambio' ? '' : s.apuntada ? fila('Apuntada', r.por || 'Sin aprobación') : r
    ? fila(r.decision === 'aceptada' ? 'Aceptada' : 'Rechazada', `Por ${r.por}`, enAlcance(c.m, s) ? '<button type="button" class="chip" data-d="">Deshacer</button>' : '')
    : enAlcance(c.m, s) ? '<div class="eq-dos"><button type="button" class="boton pequeno" data-d="aceptada">Aceptar</button><button type="button" class="boton secundario pequeno" data-d="rechazada">Rechazar</button></div>'
      : `<div class="eq-fecha">${etq('Por responder', 'ambar')}</div>`;
  const v = h(`<div class="eq-sol">${fila(s.nombre, s.zona, etq(TIPO[s.tipo], s.tipo === 'libre' ? 'verde' : ''))}<p class="ayuda">${esc(s.dato)}</p>${botones}</div>`);
  v.onclick = async (ev) => {
    const b = ev.target.closest('[data-d]'); if (!b || b.disabled) return;
    v.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    try { await Q.responder(s.id, b.dataset.d, c.por, s.revision); } catch (e) { toast(e.message); alCambiar(); return; }
    vibrar();
    if (b.dataset.d) toast(b.dataset.d === 'aceptada' ? 'Solicitud aceptada' : 'Solicitud rechazada');
    alCambiar();
  };
  return v;
}

const deLaZona = (lista) => lista.filter((s) => vista.zonaSol === 'Todas' || s.zona === vista.zonaSol);
const cuantas = (lista) => { const n = lista.filter((s) => s.tipo !== 'cambio').length; return n ? etq(n === 1 ? '1 persona lo pide' : `${n} personas lo piden`, n > 1 ? 'ambar' : '') : ''; };

function pintarSolicitudes(c) {
  const { panel, m, e } = c;
  const todas = solicitudesVivas(m, e);
  const lista = deLaZona(todas);
  const sel = h(zonaSelector(vista.zonaSol));
  $('select', sel).onchange = (ev) => { vista.zonaSol = ev.target.value; c.repintar(); };
  panel.append(sel);

  const cal = calendarioMes(c, (fecha, k) => {
    const del = lista.filter((s) => s.fecha === k), piden = del.filter((s) => s.tipo !== 'cambio');
    const pend = piden.some((s) => !s.respuesta);
    return {
      marcas: piden.length ? `<i class="eq-cuenta">${piden.length}</i>` : del.length ? '<i class="eq-aviso"></i>' : '',
      clases: piden.length ? [pend ? 'pide' : 'respondido'] : [],
      voz: piden.length ? `${plural(piden.length, 'solicitud', 'solicitudes')}${pend ? ' por responder' : ' respondidas'}` : del.length ? 'un aviso' : '',
    };
  });
  cal.append(h('<div class="eq-clave"><span class="pide">Por responder</span><span class="respondido">Respondido</span></div>'));
  $('.rejilla', cal).onclick = (ev) => { const b = ev.target.closest('[data-d]'); if (b) hojaSolicitudes(c, b.dataset.d); };
  panel.append(cal);

  const g = grupo('solicitudes', IC.usuario, 'Lista de solicitudes', lista.length ? plural(lista.length, 'solicitud', 'solicitudes') : 'Ninguna', '');
  const cuerpo = $('.grupo-cuerpo', g);
  if (!lista.length) cuerpo.append(h('<p class="ayuda">No hay solicitudes.</p>'));
  for (const f of [...new Set(lista.map((s) => s.fecha))].sort()) {
    cuerpo.append(h(`<div class="eq-fecha"><b>${larga(f)}</b>${cuantas(todas.filter((s) => s.fecha === f))}</div>`));
    for (const s of lista.filter((x) => x.fecha === f)) cuerpo.append(filaSolicitud(c, s, c.repintar));
  }
  panel.append(g);
}

/** Ventana de un día: quién ha pedido qué */
function hojaSolicitudes(c, k) {
  const todas = solicitudesVivas(c.m, Q.estado()).filter((s) => s.fecha === k);
  const lista = deLaZona(todas);
  const v = h(`<div class="form-hoja"><h3>${esc(larga(k))}</h3><div class="eq-fecha">${cuantas(todas)}</div>
    <div class="eq-hoja-lista">${lista.length ? '' : '<p class="ayuda">No hay solicitudes este día.</p>'}</div>
    <button type="button" class="boton secundario" data-cerrar>Cerrar</button></div>`);
  for (const s of lista) $('.eq-hoja-lista', v).append(filaSolicitud(c, s, () => { c.repintar(); hojaSolicitudes(c, k); }));
  $('[data-cerrar]', v).onclick = cerrarHoja;
  abrirHoja(v);
}

// ---------- Empleados ----------
const estadoDe = (fuera, turno) => (x) => (fuera.has(Q.clave(x)) ? etq(fuera.get(Q.clave(x)), 'verde') : D.trabaja(turno) ? etq('Trabaja') : etq(turno === 'V' ? 'Vacaciones' : 'Libra'));

function pintarEmpleados(c) {
  const { panel, m, e, hoy } = c;
  const dia = vista.dia, turno = D.turno(m.relevo, D.deIso(dia));
  const fuera = faltas(solicitudesVivas(m, e), dia);
  const sel = h(zonaSelector(vista.zona));
  $('select', sel).onchange = (ev) => { vista.zona = ev.target.value; c.repintar(); };
  panel.append(sel);
  if (dia !== hoy) panel.append(h(`<div class="eq-fecha"><b>${larga(dia)}</b></div>`));
  const lista = Q.empleados().filter((x) => vista.zona === 'Todas' || x.zona === vista.zona);
  const cont = h(`<div>${porZonas(lista, estadoDe(fuera, turno))}</div>`);
  // las filas salen en el mismo orden que la lista agrupada por zonas
  const enOrden = [...new Set([...Q.ZONAS_ADJUNTO, ...lista.map((x) => x.zona)])].flatMap((z) => lista.filter((x) => x.zona === z));
  cont.querySelectorAll('.fila').forEach((f, i) => {
    const quien = Q.clave(enOrden[i]);
    const b = h(`<button type="button" class="fila eq-persona">${f.innerHTML}<span class="eq-mas" aria-hidden="true">›</span></button>`);
    b.onclick = () => hojaEmpleado(c, quien, dia);
    f.replaceWith(b);
  });
  panel.append(...cont.children);
}

/** Ficha de una persona */
function hojaEmpleado(c, quien, dia) {
  const { m, e } = c;
  const x = Q.empleados().find((p) => Q.clave(p) === quien);
  if (!x) return;
  const nombre = x.nombre;
  const puestos = puestosDeZona(x.zona);
  const puesto = (Q.real() ? x.puesto : puestos[Q.EMPLEADOS.filter((p) => p.zona === x.zona).indexOf(x) % (puestos.length || 1)]?.nombre) || 'Sin indicar';
  const turno = D.turno(m.relevo, D.deIso(dia));
  const sols = solicitudesVivas(m, e).filter((s) => Q.clave(s) === quien);
  const falta = faltas(sols, dia).get(quien);
  const q = Q.saldo(quien, m.relevo, dia.slice(0, 7), e);
  const n = (v) => String(v).replace('.', ',');
  const dato = (t, v) => fila(v, t);
  const v = h(`<div class="form-hoja"><h3>${esc(nombre)}</h3><div class="sub">${esc(x.zona)} · Relevo ${m.relevo}</div>
    <div class="eq-cifras"><div class="stat"><b>${n(q.libres)}</b> días libres le quedan</div><div class="stat"><b>${q.salidas}</b> salidas le quedan en ${D.MESES[+dia.slice(5, 7) - 1]}</div></div>
    <div class="tarjeta">${dato('Puesto', puesto)}${dato(larga(dia), falta || (D.trabaja(turno) ? `Trabaja de ${D.NOMBRE_TURNO[turno].toLowerCase()}` : turno === 'V' ? 'Vacaciones' : 'Libra'))}${dato('Días libres del año', `${n(q.total - q.libres)} gastados de ${n(q.total)}`)}</div>
    ${sols.length ? `<span class="etiqueta-mini">Solicitudes</span><div class="tarjeta">${sols.map((s) => fila(larga(s.fecha), TIPO[s.tipo], s.tipo === 'cambio' ? '' : etq(s.respuesta ? cap1(s.respuesta.decision) : 'Pendiente', !s.respuesta ? 'ambar' : s.respuesta.decision === 'aceptada' ? 'verde' : 'rojo'))).join('')}</div>` : ''}
    <button type="button" class="boton" data-cerrar>Cerrar</button></div>`);
  $('[data-cerrar]', v).onclick = cerrarHoja;
  abrirHoja(v);
}

// ---------- Eventuales: calendario para asignar ----------
function pintarEventuales(c) {
  const { panel, m, e } = c;
  const mias = Q.deMiAlcance(m, e.asignaciones);
  const delDia = (k) => mias.filter((x) => x.fecha === k);
  const cal = calendarioMes(c, (fecha, k) => {
    const hay = delDia(k);
    return {
      marcas: TURNOS.map((t) => { const q = hay.filter((x) => x.turno === t).length; return q ? `<i class="turno ${t}">${t}${q > 1 ? q : ''}</i>` : ''; }).join(''),
      clases: vista.sel.has(k) ? ['elegido'] : [],
      pulsado: vista.sel.has(k),
      voz: hay.length ? `asignados: ${hay.map((x) => D.NOMBRE_TURNO[x.turno]).join(', ')}` : '',
    };
  });
  panel.append(cal);

  const barra = h('<div class="eq-barra" role="status"></div>');
  const lista = grupo('lista-ev', IC.usuario, 'Lista de eventuales', '', '');
  const pintarBarra = () => {
    const n = vista.sel.size;
    barra.innerHTML = n ? `<b>${n === 1 ? '1 día seleccionado' : `${n} días seleccionados`}</b><div class="eq-dos"><button type="button" class="boton" data-a="asignar">Asignar</button><button type="button" class="boton secundario" data-a="limpiar">Cancelar</button></div>` : '';
    pintarListaEventuales(c, lista);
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
  panel.append(barra, lista);

  gestosCalendario($('.rejilla', cal), marcar, (k) => {
    if (vista.sel.size) { if (Q.asignable(k)) { if (!vista.sel.delete(k)) vista.sel.add(k); vibrar(5); marcar(); } return; }
    if (Q.asignable(k) || delDia(k).length) hojaAsignar(c, [k]);
  });
}

/** Disponibilidad de un eventual para unos días: clase del punto y texto */
function disponible(ev, dias, e) {
  const n = Q.diasLibresDe(ev, dias, e).length;
  if (n === dias.length) return { clase: 'si', texto: 'Disponible', n };
  return { clase: n ? 'parte' : 'no', texto: n ? `Libre ${n} de ${dias.length} días` : dias.length === 1 && !Q.real() ? 'Ya tiene turno' : 'No disponible', n };
}

/** Todos los eventuales: si pueden (hoy, o los días seleccionados) y los días que llevan en el mes que se ve */
function pintarListaEventuales(c, lista) {
  const { e, hoy } = c;
  const dias = vista.sel.size ? [...vista.sel] : [hoy];
  const cuando = vista.sel.size ? 'en los días seleccionados' : hoy === D.iso(D.hoy()) ? 'hoy' : `el ${D.fechaCorta(D.deIso(hoy))}`;
  const mes = D.MESES[+vista.mes.slice(5) - 1];
  $('summary small', lista).textContent = `Disponibilidad ${cuando}`;
  $('.grupo-cuerpo', lista).innerHTML = `<div class="eq-evs">${Q.eventuales().map((ev) => {
    const d = disponible(ev, dias, e), t = Q.trabajoEventual(ev.id, vista.mes, e);
    return `<div class="eq-ev"><span class="eq-punto ${d.clase}" aria-hidden="true"></span><span class="fila-texto"><b>${esc(ev.nombre)}</b><small>${d.texto}</small>
      <small>${cap1(mes)}: ${plural(t.asignados, 'día asignado', 'días asignados')}, ${plural(t.hechos, 'ya trabajado', 'ya trabajados')}</small></span></div>`;
  }).join('')}</div>`;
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
  const noPueden = (e.noPueden || []).filter((a) => fechas.includes(a.fecha));
  const titulo = fechas.length === 1 ? larga(fechas[0]) : `${fechas.length} días`;
  const sub = fechas.length === 1 ? `Relevo ${m.relevo}: ${D.NOMBRE_TURNO[turnoRelevo].toLowerCase()}` : fechas.map(corta).join(' · ');

  const v = h(`<div class="form-hoja"><h3>${esc(titulo)}</h3><div class="sub">${esc(sub)}</div>
    ${hechas.length ? `<span class="etiqueta-mini">Asignados</span><div class="tarjeta">${hechas.map((a) => fila(nombreEv(a.eventual), `${fechas.length > 1 ? corta(a.fecha) + ' · ' : ''}${D.NOMBRE_TURNO[a.turno]} · ${nombrePuesto(a)}${m.rol === 'jefe' ? ` · ${a.zona}` : ''}${a.estado ? ` · ${RESPUESTA[a.estado]}` : ''}`,
    `<button type="button" class="chip" data-q="${esc(a.eventual)}" data-f="${a.fecha}" data-id="${esc(a.id ?? '')}">Quitar</button>`)).join('')}</div>` : ''}
    ${noPueden.length ? `<span class="etiqueta-mini">Han dicho que no pueden</span><div class="tarjeta">${noPueden.map((a) => fila(nombreEv(a.eventual), `${corta(a.fecha)} · ${D.NOMBRE_TURNO[a.turno]} · ${a.zona}`)).join('')}</div>` : ''}
    ${libres.length ? `<span class="etiqueta-mini">Turno</span>
    <div class="eq-chips" data-turnos>${TURNOS.map((t) => `<button type="button" class="chip" data-t="${t}">${D.NOMBRE_TURNO[t]}</button>`).join('')}</div>
    ${m.rol === 'jefe' ? `<label><span class="etiqueta-mini">Zona</span><select class="campo" id="eq-z">${Q.ZONAS_ADJUNTO.map((z) => `<option ${z === zona ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></label>` : ''}
    <label><span class="etiqueta-mini">Puesto${m.rol === 'adjunto' ? ` en ${esc(zona)}` : ''}</span><select class="campo" id="eq-p"></select></label>
    <span class="etiqueta-mini">Eventual</span>
    <div class="eq-evs" role="radiogroup" aria-label="Eventual">${Q.eventuales().map((ev) => {
    const { clase, texto, n } = disponible(ev, libres, e);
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
  v.onclick = async (ev) => {
    const b = ev.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.t) { turno = b.dataset.t; vista.turno = turno; vibrar(5); marcar(); }
    else if (b.dataset.ev) { elegido = b.dataset.ev; vibrar(5); marcar(); }
    else if (b.dataset.q) {
      b.disabled = true;
      try { await Q.quitarAsignacion(b.dataset.q, b.dataset.f, b.dataset.id); toast('Quitado'); } catch (err) { toast(err.message); }
      repintar(); hojaAsignar(c, fechas);
    }
    else if (b.id === 'eq-ok') {
      b.disabled = true;
      let n;
      try { n = await Q.asignar(elegido, libres, turno, por, { zona, puesto: $('#eq-p', v).value }); } catch (err) { toast(err.message); b.disabled = false; return; }
      vista.sel.clear(); cerrarHoja(); vibrar(); toast(n === 1 ? '1 día asignado' : `${n} días asignados`); repintar();
    } else if (b.hasAttribute('data-cerrar')) cerrarHoja();
  };
  abrirHoja(v);
}
