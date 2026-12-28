// Pantallas de «Mi equipo» (mandos)
import * as D from './datos.js';
import * as Q from './equipo.js';
import { perfil } from './usuario.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, IC, vibrar, cap1 } from './ui.js';

const PESTANAS = [['hoy', 'Hoy'], ['solicitudes', 'Solicitudes'], ['eventuales', 'Eventuales'], ['empleados', 'Empleados']];
const vista = { pestana: 'hoy', fechas: [], turno: null, zona: 'Todas' };
const TIPO = { libre: 'Día libre', salida: 'Salida', cambio: 'Aviso' };
const corta = (k) => { const d = D.deIso(k); return `${D.DIAS[d.getDay()].slice(0, 3)} ${d.getDate()}`; };
const larga = (k) => cap1(D.fechaLarga(D.deIso(k)));
const fila = (titulo, sub, extra = '') => `<div class="fila"><span class="fila-texto"><b>${esc(titulo)}</b><small>${esc(sub)}</small></span>${extra}</div>`;
const etq = (texto, clase = '') => `<span class="eq-etq ${clase}">${esc(texto)}</span>`;
const turnoEtq = (t) => `<span class="pildora turno ${t}">${D.NOMBRE_TURNO[t]}</span>`;

/** Qué falta a cada persona hoy, según las solicitudes aceptadas */
const faltas = (lista, hoy) => new Map(lista.filter((s) => s.fecha === hoy && s.tipo !== 'cambio' && s.respuesta?.decision === 'aceptada').map((s) => [s.nombre, TIPO[s.tipo]]));

export function pintarEquipo() {
  const panel = $('#panel-equipo');
  if (!panel) return;
  panel.innerHTML = '';
  const m = Q.quienMira(perfil());
  if (!m) return;
  const e = Q.estado();
  const todas = Q.solicitudes(m.relevo, e);
  const mias = Q.deMiAlcance(m, todas);
  const por = `${m.nombre} (${Q.nombreMando(m)})`;
  const repintar = () => { const y = panel.scrollTop; pintarEquipo(); panel.scrollTop = y; };

  panel.append(h('<div class="cabecera-seccion"><h2>Mi equipo</h2></div>'));
  panel.append(h(`<p class="eq-sub">${esc(Q.nombreMando(m))} · Relevo ${m.relevo}</p>`));
  panel.append(h(`<div class="aviso-suave">${IC.nota}<span><b>En pruebas:</b> las personas son inventadas y todavía no se envía nada a otros móviles.</span></div>`));
  if (m.prueba) {
    const t = h(`<div class="tarjeta"><span class="etiqueta-mini">Probar como</span>
      <div class="eq-chips">${Object.entries(Q.ROLES_MANDO).map(([k, n]) => `<button class="chip${m.rol === k ? ' on' : ''}" data-rol="${k}">${n}</button>`).join('')}</div>
      ${m.rol === 'adjunto' ? `<label><span class="etiqueta-mini">Zona</span><select class="campo" id="eq-zona">${Q.ZONAS_ADJUNTO.map((z) => `<option ${z === m.zona ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></label>` : ''}
      <button class="boton secundario pequeno" id="eq-salir">Salir del acceso de pruebas</button></div>`);
    t.onclick = (ev) => {
      const b = ev.target.closest('[data-rol]');
      if (b) { Q.ponerPruebas({ rol: b.dataset.rol, zona: m.zona }); repintar(); }
      if (ev.target.closest('#eq-salir')) { Q.ponerPruebas(null); document.dispatchEvent(new CustomEvent('gsw-equipo-salir')); }
    };
    $('#eq-zona', t)?.addEventListener('change', (ev) => { Q.ponerPruebas({ rol: m.rol, zona: ev.target.value }); repintar(); });
    panel.append(t);
  }
  const tabs = h(`<div class="eq-tabs" role="tablist">${PESTANAS.map(([k, n]) => `<button role="tab" aria-selected="${vista.pestana === k}" class="${vista.pestana === k ? 'on' : ''}" data-p="${k}">${n}</button>`).join('')}</div>`);
  tabs.onclick = (ev) => { const b = ev.target.closest('[data-p]'); if (!b) return; vista.pestana = b.dataset.p; vibrar(5); repintar(); };
  panel.append(tabs);

  const hoy = e.base, deHoy = D.deIso(hoy), turnoHoy = D.turno(m.relevo, deHoy);
  const equipo = Q.deMiAlcance(m, Q.EMPLEADOS);
  const fuera = faltas(mias, hoy);

  if (vista.pestana === 'hoy') {
    const porResponder = Q.pendientes(mias).length;
    const trabajan = D.trabaja(turnoHoy) ? equipo.length - fuera.size : 0;
    panel.append(h(`<div class="tarjeta">${fila(larga(hoy), D.trabaja(turnoHoy) ? 'Tu relevo trabaja' : 'Tu relevo no trabaja', turnoEtq(turnoHoy))}</div>`));
    panel.append(h(`<div class="eq-cifras"><div class="stat"><b>${trabajan}</b> trabajan</div><div class="stat"><b>${fuera.size}</b> faltan</div><div class="stat"><b>${porResponder}</b> por responder</div></div>`));
    if (fuera.size) panel.append(h(`<div class="tarjeta"><h2>Faltan hoy</h2>${[...fuera].map(([n, t]) => fila(n, Q.EMPLEADOS.find((x) => x.nombre === n).zona, etq(t, 'verde'))).join('')}</div>`));
    const hoyEv = e.asignaciones.filter((a) => a.fecha === hoy);
    panel.append(h(`<div class="tarjeta"><h2>Eventuales hoy</h2>${hoyEv.length ? hoyEv.map((a) => fila(Q.EVENTUALES.find((x) => x.id === a.eventual)?.nombre || '', D.NOMBRE_TURNO[a.turno], etq(a.rechazada ? 'No puede ir' : 'Asignado', a.rechazada ? 'rojo' : ''))).join('') : '<p class="ayuda">Ninguno asignado.</p>'}</div>`));
    const ir = h(`<button class="boton">${porResponder ? `Ver las solicitudes (${porResponder})` : 'Ver las solicitudes'}</button>`);
    ir.onclick = () => { vista.pestana = 'solicitudes'; repintar(); };
    panel.append(ir);
  }

  if (vista.pestana === 'solicitudes') {
    const fechas = [...new Set(mias.map((s) => s.fecha))].sort();
    if (!fechas.length) panel.append(h('<div class="tarjeta"><p class="ayuda">No hay solicitudes en tu zona.</p></div>'));
    for (const f of fechas) {
      const deDia = mias.filter((s) => s.fecha === f);
      // cuántas personas lo han pedido ese día en TODO el relevo (aún no hay límite)
      const n = todas.filter((s) => s.fecha === f && s.tipo !== 'cambio').length;
      panel.append(h(`<div class="eq-fecha"><b>${larga(f)}</b>${n ? etq(n === 1 ? '1 persona lo pide' : `${n} personas lo piden`, n > 1 ? 'ambar' : '') : ''}</div>`));
      for (const s of deDia) {
        const r = s.respuesta;
        const card = h(`<div class="tarjeta">${fila(s.nombre, s.zona, etq(TIPO[s.tipo], s.tipo === 'libre' ? 'verde' : ''))}
          <p class="ayuda">${esc(s.dato)}</p>
          ${s.tipo === 'cambio' ? '' : r ? `${fila(r.decision === 'aceptada' ? 'Aceptada' : 'Rechazada', `Respondió ${r.por}`, '<button class="chip" data-d="">Deshacer</button>')}`
    : '<div class="eq-dos"><button class="boton" data-d="aceptada">Aceptar</button><button class="boton secundario" data-d="rechazada">Rechazar</button></div>'}</div>`);
        card.onclick = (ev) => {
          const b = ev.target.closest('[data-d]'); if (!b) return;
          Q.responder(s.id, b.dataset.d, por); vibrar();
          if (b.dataset.d) toast(b.dataset.d === 'aceptada' ? 'Solicitud aceptada' : 'Solicitud rechazada');
          repintar();
        };
        panel.append(card);
      }
    }
  }

  if (vista.pestana === 'eventuales') {
    const dias = Q.proximosDias(e.base);
    vista.fechas = vista.fechas.filter((k) => dias.includes(k));
    if (!vista.fechas.length) vista.fechas = [dias[0]];
    const sugerido = D.turno(m.relevo, D.deIso(vista.fechas[0]));
    const turno = vista.turno || (D.trabaja(sugerido) ? sugerido : 'M');
    const sel = h(`<div class="tarjeta"><span class="etiqueta-mini">Días a cubrir</span>
      <div class="eq-chips">${dias.map((k) => `<button class="chip${vista.fechas.includes(k) ? ' on' : ''}" aria-pressed="${vista.fechas.includes(k)}" data-f="${k}">${corta(k)}</button>`).join('')}</div>
      <span class="etiqueta-mini">Turno</span>
      <div class="eq-chips">${['M', 'T', 'N'].map((t) => `<button class="chip${turno === t ? ' on' : ''}" aria-pressed="${turno === t}" data-t="${t}">${D.NOMBRE_TURNO[t]}</button>`).join('')}</div></div>`);
    sel.onclick = (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.f) vista.fechas = vista.fechas.includes(b.dataset.f) ? vista.fechas.filter((x) => x !== b.dataset.f) : [...vista.fechas, b.dataset.f].sort();
      if (b.dataset.t) vista.turno = b.dataset.t;
      repintar();
    };
    panel.append(sel);
    const lista = h('<div class="tarjeta"><h2>Eventuales</h2></div>');
    for (const ev of Q.EVENTUALES) {
      const d = Q.disponibilidad(ev, vista.fechas, e);
      lista.append(h(fila(ev.nombre, d === 'libre' ? 'Libre esos días' : d === 'parte' ? 'Libre solo algún día' : 'Ya tiene turno',
        d === 'no' ? etq('No disponible') : `<button class="chip on" data-ev="${ev.id}">Asignar</button>`)));
    }
    lista.onclick = (x) => {
      const b = x.target.closest('[data-ev]'); if (!b) return;
      const n = Q.asignar(b.dataset.ev, vista.fechas, turno, por);
      vibrar(); toast(n === 1 ? '1 día asignado' : `${n} días asignados`); repintar();
    };
    panel.append(lista);
    if (e.asignaciones.length) {
      const hechas = h('<div class="tarjeta"><h2>Días asignados</h2></div>');
      for (const a of [...e.asignaciones].sort((x, y) => x.fecha.localeCompare(y.fecha))) {
        hechas.append(h(fila(Q.EVENTUALES.find((x) => x.id === a.eventual)?.nombre || '', `${corta(a.fecha)} · ${D.NOMBRE_TURNO[a.turno]}${a.rechazada ? ' · No puede ir' : ''}`,
          `<button class="chip" data-q="${esc(a.eventual)}" data-f="${esc(a.fecha)}">Quitar</button>`)));
      }
      hechas.onclick = (x) => { const b = x.target.closest('[data-q]'); if (!b) return; Q.quitarAsignacion(b.dataset.q, b.dataset.f); toast('Día quitado'); repintar(); };
      panel.append(hechas);
    }
  }

  if (vista.pestana === 'empleados') {
    const zonas = [...new Set(equipo.map((x) => x.zona))];
    if (!zonas.includes(vista.zona)) vista.zona = 'Todas';
    if (zonas.length > 1) {
      const f = h(`<div class="eq-chips">${['Todas', ...zonas].map((z) => `<button class="chip${vista.zona === z ? ' on' : ''}" data-z="${esc(z)}">${esc(z)}</button>`).join('')}</div>`);
      f.onclick = (ev) => { const b = ev.target.closest('[data-z]'); if (b) { vista.zona = b.dataset.z; repintar(); } };
      panel.append(f);
    }
    for (const z of zonas.filter((x) => vista.zona === 'Todas' || x === vista.zona)) {
      panel.append(h(`<div class="tarjeta"><h2>${esc(z)}</h2>${equipo.filter((x) => x.zona === z).map((x) => fila(x.nombre, x.zona,
        fuera.has(x.nombre) ? etq(fuera.get(x.nombre), 'verde') : D.trabaja(turnoHoy) ? etq('Trabaja') : etq(turnoHoy === 'V' ? 'Vacaciones' : 'Libra'))).join('')}</div>`));
    }
  }

  const persona = h('<button class="boton secundario">Ver lo que ve la persona</button>');
  persona.onclick = () => hojaPersona(m, repintar);
  panel.append(persona);
}

/** Simulación de las pantallas del empleado y del eventual, para probar el recorrido completo */
function hojaPersona(m, repintar) {
  const e = Q.estado();
  const sols = Q.solicitudes(m.relevo, e).filter((s) => s.tipo !== 'cambio').slice(0, 3);
  const v = h(`<div class="form-hoja"><h3>Lo que ve la persona</h3><div class="sub">Simulación con personas inventadas.</div>
    <span class="etiqueta-mini">Empleado: sus solicitudes</span>
    <div class="tarjeta">${sols.map((s) => fila(`${s.nombre} · ${TIPO[s.tipo]}`, `${larga(s.fecha)}${s.respuesta ? ` · respondió ${s.respuesta.por}` : ''}`,
    etq(s.respuesta ? cap1(s.respuesta.decision) : 'Pendiente', !s.respuesta ? 'ambar' : s.respuesta.decision === 'aceptada' ? 'verde' : 'rojo'))).join('')}</div>
    <span class="etiqueta-mini">Eventual: días asignados</span>
    <div class="tarjeta">${e.asignaciones.length ? e.asignaciones.map((a) => fila(Q.EVENTUALES.find((x) => x.id === a.eventual)?.nombre || '', `Te han asignado ${corta(a.fecha)} · ${D.NOMBRE_TURNO[a.turno]}`,
    a.rechazada ? etq('No puede ir', 'rojo') : `<button class="chip" data-no="${esc(a.eventual)}" data-f="${esc(a.fecha)}">No puedo ir</button>`)).join('') : '<p class="ayuda">Asigna un día en «Eventuales» para verlo aquí.</p>'}</div>
    <button class="boton" id="eq-cerrar">Cerrar</button></div>`);
  v.onclick = (ev) => {
    const b = ev.target.closest('[data-no]');
    if (b) { Q.rechazarAsignacion(b.dataset.no, b.dataset.f); repintar(); hojaPersona(m, repintar); toast('Avisado a tu mando (simulado)'); }
    if (ev.target.closest('#eq-cerrar')) cerrarHoja();
  };
  abrirHoja(v);
}
