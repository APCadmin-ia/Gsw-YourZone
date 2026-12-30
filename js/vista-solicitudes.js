// Parte del empleado: pedir un día desde el calendario y ver cómo va
import * as SO from './solicitudes.js';
import * as D from './datos.js';
import { h, esc, toast, vibrar, cap1, IC } from './ui.js';

export const NOMBRE = { libre: 'Día libre', medio: 'Medio día libre', salida: 'Salida' };
const ESTADO = { 'sin-enviar': 'Sin enviar: saldrá cuando haya conexión', pendiente: 'Pendiente de respuesta', aceptada: 'Aceptada', apuntada: 'Apuntada', rechazada: 'Rechazada' };
const viva = (s) => ['sin-enviar', 'pendiente', 'aceptada', 'apuntada'].includes(s.estado);
const texto = (s) => `${ESTADO[s.estado]}${s.por && s.estado !== 'apuntada' ? ` por ${s.por}` : ''}`;

async function anular(b, id) {
  b.disabled = true;
  try { await SO.anular(id); toast('Solicitud anulada'); return true; } catch (e) { toast(e.message); b.disabled = false; return false; }
}

/** Sección de la ventana de un día. `repintar` vuelve a abrirla. Devuelve null si no toca. */
export function seccionPedir(f, trabaja, repintar, titulo = 'Pedir al mando') {
  if (!SO.activa()) return null;
  const fecha = D.iso(f), s = SO.delDia(fecha), pasado = fecha < D.iso(D.hoy());
  const puedePedir = !pasado && trabaja && !(s && viva(s));
  if (!s && !puedePedir) return null;
  const v = h(`<div class="mis-cambios"><div class="seccion-titulo">${titulo}</div>
    ${s ? `<div class="cambio-actual"><span class="ci-ico m-${s.tipo}">${IC[s.tipo]}</span><span class="fila-texto"><b>${NOMBRE[s.tipo]}</b><small>${esc(texto(s))}</small></span>${!pasado && viva(s) ? '<button type="button" class="mini" data-anular>Anular</button>' : ''}</div>` : ''}
    ${puedePedir ? `<div class="opciones-cambio">${Object.entries(NOMBRE).map(([k, n]) => `<button type="button" class="opcion" data-pedir="${k}"><span class="ci-ico m-${k}">${IC[k]}</span><b>${n}</b><small>${titulo === 'Pedir al mando' ? 'Pedirlo' : 'Apuntarlo'}</small></button>`).join('')}</div>` : ''}</div>`);
  v.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.anular !== undefined) { if (await anular(b, s.id)) repintar(); return; }
    b.disabled = true; vibrar();
    try {
      const enviada = await SO.pedirDia(b.dataset.pedir, fecha);
      const aviso = SO.recogerAvisos();
      toast(aviso[0] || (enviada ? (SO.delDia(fecha)?.estado === 'apuntada' ? 'Apuntada' : 'Solicitud enviada') : 'Guardada: se enviará cuando haya conexión'));
      repintar();
    } catch (err) { toast(err.message); b.disabled = false; }
  };
  return v;
}

// ---------- Eventual: turnos que le asignan y días que no puede ----------
const TURNO = { M: 'Mañana', T: 'Tarde', N: 'Noche' };
const porContestar = () => SO.turnos().mias.filter((t) => t.estado === 'pendiente' && t.fecha >= D.iso(D.hoy()));
const botones = (t) => `<button type="button" class="mini principal" data-turno="${t.id}" data-d="aceptada">De acuerdo</button><button type="button" class="mini" data-turno="${t.id}" data-d="rechazada">No puedo</button>`;

/** Contesta o cambia la disponibilidad según el botón tocado */
async function atender(b, despues) {
  b.disabled = true; vibrar();
  try {
    if (b.dataset.turno) {
      const t = SO.turnos().mias.find((x) => String(x.id) === b.dataset.turno);
      if (!t) return;
      await SO.responderTurno(t.id, b.dataset.d, t.version);
      toast(b.dataset.d === 'aceptada' ? 'Anotado: de acuerdo' : 'Avisado: no puedes');
    } else {
      await SO.marcarDisponible(b.dataset.dia, b.dataset.puedo === 'si');
      toast('Anotado');
    }
    despues?.();
  } catch (e) { toast(e.message); b.disabled = false; }
}

/** Sección de la ventana de un día para un eventual */
export function seccionTurno(f, repintar) {
  if (!SO.activa()) return null;
  const fecha = D.iso(f);
  if (fecha < D.iso(D.hoy())) return null;
  const t = SO.turnos().mias.find((x) => x.fecha === fecha && (x.estado === 'pendiente' || x.estado === 'aceptada'));
  const noPuedo = SO.turnos().noPuedo.includes(fecha);
  const v = h(`<div class="mis-cambios"><div class="seccion-titulo">Mi mando</div>${t
    ? `<div class="cambio-actual"><span class="ci-ico turno ${t.turno}">${t.turno}</span><span class="fila-texto"><b>Turno asignado: ${TURNO[t.turno].toLowerCase()}</b><small>${esc(t.zona)}${t.estado === 'aceptada' ? ' · de acuerdo' : ''}</small></span></div><div class="nota-acciones">${t.estado === 'pendiente' ? botones(t) : `<button type="button" class="mini" data-turno="${t.id}" data-d="rechazada">Al final no puedo</button>`}</div>`
    : `<button type="button" class="boton secundario pequeno" data-dia="${fecha}" data-puedo="${noPuedo ? 'si' : 'no'}">${noPuedo ? 'Sí puedo trabajar este día' : 'No puedo trabajar este día'}</button>`}</div>`);
  v.onclick = (e) => { const b = e.target.closest('button'); if (b) atender(b, repintar); };
  return v;
}

/** Cuadro «Por contestar» bajo el calendario del eventual */
export function panelTurnos() {
  if (!SO.activa()) return null;
  const lista = porContestar();
  const det = h(`<details class="grupo" id="g-turnos" data-id="cal-turnos" ${lista.length ? 'open' : ''}>
    <summary><span class="ico">${IC.maletin}</span><span><b>Días asignados por contestar</b><small>${lista.length ? `${lista.length} por contestar` : 'Ninguno'}</small></span><svg class="flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary>
    <div class="grupo-cuerpo"><div class="lista-cambios">${lista.length ? lista.map((t) => `<div class="cambio-item"><span class="ci-ico turno ${t.turno}">${t.turno}</span>
      <span class="fila-texto"><b>${cap1(D.fechaLarga(D.deIso(t.fecha)))}</b><small>${TURNO[t.turno]} · ${esc(t.zona)}</small></span></div><div class="nota-acciones">${botones(t)}</div>`).join('') : '<div class="grupo-vacio">Cuando te asignen un día saldrá aquí.</div>'}</div></div></details>`);
  det.onclick = (e) => { const b = e.target.closest('button'); if (b) atender(b); };
  return det;
}

/** Cuadro «Mis solicitudes» bajo el calendario */
export function panelSolicitudes() {
  if (!SO.activa()) return null;
  const hoy = D.iso(D.hoy());
  const lista = SO.mias().filter((s) => s.fecha >= hoy && s.estado !== 'cancelada').sort((a, b) => a.fecha.localeCompare(b.fecha));
  const espera = lista.filter((s) => s.estado === 'pendiente' || s.estado === 'sin-enviar').length;
  const det = h(`<details class="grupo" id="g-solicitudes" data-id="cal-solicitudes">
    <summary><span class="ico">${IC.libre}</span><span><b>Mis solicitudes</b><small>${espera ? `${espera} por responder` : lista.length ? `${lista.length} en total` : 'Ninguna'}</small></span><svg class="flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary>
    <div class="grupo-cuerpo"><div class="lista-cambios">${lista.length ? lista.map((s) => `<div class="cambio-item"><span class="ci-ico m-${s.tipo}">${IC[s.tipo]}</span>
      <span class="fila-texto"><b>${cap1(D.fechaLarga(D.deIso(s.fecha)))}</b><small>${NOMBRE[s.tipo]} · ${esc(texto(s))}</small></span>
      ${viva(s) ? `<button type="button" class="chip" data-anular="${esc(s.id)}">Anular</button>` : ''}</div>`).join('') : '<div class="grupo-vacio">Pide un día tocándolo en el calendario.</div>'}</div></div></details>`);
  det.onclick = (e) => { const b = e.target.closest('[data-anular]'); if (b) anular(b, b.dataset.anular); };
  return det;
}
