// Bajas (incapacidad temporal): panel «Mis bajas», hoja para crearlas y parte del detalle de un día.
// Sirve para Relevos y H. oficina. Todo se guarda solo en este móvil.
import * as D from './datos.js';
import * as B from './bajas.js';
import * as O from './oficina.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, IC, ICO, vibrar, cap1 } from './ui.js';

const anioActual = () => (D.ANIOS.includes(D.hoy().getFullYear()) ? D.hoy().getFullYear() : D.ANIOS[0]);
const minFecha = () => `${D.ANIOS[0]}-01-01`;
const maxFecha = () => `${D.ANIOS[D.ANIOS.length - 1]}-12-31`;

/** Dice si ese día tocaba trabajar según el perfil */
export const laborableDe = (p) => (p?.tipo === 'relevos' ? (d) => D.trabaja(D.turno(p.relevo, d)) : (d) => O.laborable(d));

const horasTxt = (n) => `${String(n).replace('.', ',')} h`;

export function panelBajas(refrescar, p) {
  const anio = anioActual();
  const lista = B.bajas();
  const r = B.resumenBajas(anio, laborableDe(p), lista);
  const det = h(`<details class="grupo" id="g-bajas" data-id="bajas">
    <summary><span class="ico">${IC.baja}</span><span><b>Mis bajas</b><small>${r.dias ? `<strong>${r.dias}</strong> ${r.dias === 1 ? 'día' : 'días'} de baja en ${anio}` : `Sin bajas en ${anio}`}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      ${r.dias ? `<div class="total-horas"><b>${r.jornadas}</b><span>${r.jornadas === 1 ? 'jornada' : 'jornadas'} de trabajo (≈ ${horasTxt(r.horas)})</span></div>` : ''}
      <button class="boton secundario pequeno" data-a="nueva">${IC.mas} Añadir baja</button>
      <div class="lista-cambios">${lista.length ? lista.map((b) => `<div class="cambio-item"><span class="ci-ico m-baja">${IC.baja}</span>
        <span class="fila-texto"><b>${esc(B.periodoTexto(b))}</b><small>${esc(B.TIPOS_BAJA[b.tipo].corto)}</small></span>
        <button class="icono-btn" data-editar="${b.id}" aria-label="Editar">${IC.lapiz}</button></div>`).join('') : '<div class="grupo-vacio">No has apuntado ninguna baja.</div>'}</div>
      <p class="ayuda">Los días de baja no cuentan como trabajados (ni noches, festivos o pluses) y no gastan vacaciones. Si sigues de baja, deja «Sigue de baja» marcado y cuando te den el alta pon la fecha. Es un apunte personal: lo que cuenta es el parte oficial. Convenio (art. 86): el complemento depende de las horas de baja y del absentismo de la fábrica; pregunta al agente.</p>
    </div></details>`);
  det.onclick = (e) => {
    if (e.target.closest('[data-a="nueva"]')) { hojaBaja(null, refrescar, p); return; }
    const b = e.target.closest('[data-editar]'); if (b) hojaBaja(lista.find((x) => x.id === b.dataset.editar), refrescar, p);
  };
  return det;
}

export function hojaBaja(baja, refrescar, p, fechaIni = null) {
  const hoy = D.iso(D.hoy());
  const ini = baja?.desde || (fechaIni ? D.iso(fechaIni) : hoy);
  const abierta = baja ? baja.hasta === '' : true;
  const v = h(`<div class="form-hoja"><h3>${baja ? 'Cambiar baja' : 'Añadir baja'}</h3><div class="sub">Apunta cuándo empieza y cuándo termina (o marca que sigue).</div>
    <div class="dos-campos"><label><span class="etiqueta-mini">Desde</span><input type="date" class="campo" id="b-desde" min="${minFecha()}" max="${maxFecha()}" value="${ini}"></label>
    <label><span class="etiqueta-mini">Hasta</span><input type="date" class="campo" id="b-hasta" min="${minFecha()}" max="${maxFecha()}" value="${baja?.hasta || ''}" ${abierta ? 'disabled' : ''}></label></div>
    <label class="check-fila"><input type="checkbox" id="b-abierta" ${abierta ? 'checked' : ''}> Sigue de baja (todavía no tengo el alta)</label>
    <label><span class="etiqueta-mini">Motivo</span><select class="campo" id="b-tipo">${Object.entries(B.TIPOS_BAJA).map(([k, t]) => `<option value="${k}" ${(baja?.tipo || 'comun') === k ? 'selected' : ''}>${esc(t.nombre)}</option>`).join('')}</select></label>
    <div class="previo" id="b-previo"></div>
    <button class="boton" id="b-ok">Guardar baja</button>
    ${baja ? `<button class="boton secundario" id="b-quitar">${IC.basura} Quitar esta baja</button>` : ''}</div>`);
  const desde = $('#b-desde', v), hasta = $('#b-hasta', v), abierto = $('#b-abierta', v), previo = $('#b-previo', v), ok = $('#b-ok', v);
  const actual = () => ({ id: baja?.id, desde: desde.value, hasta: abierto.checked ? '' : hasta.value, tipo: $('#b-tipo', v).value });
  const calc = () => {
    const b = actual();
    if (!abierto.checked && !b.hasta) { previo.textContent = 'Elige la fecha de fin, o marca «Sigue de baja».'; ok.disabled = true; return null; }
    const res = B.guardarBaja(b);
    if (!res.ok) { previo.innerHTML = `<span class="mal">${esc(res.msg)}</span>`; ok.disabled = true; return null; }
    ok.disabled = false;
    let txt = '';
    if (p?.tipo === 'oficina') {
      const vac = O.vacaciones();
      const fin = D.deIso(b.hasta || hoy), ini2 = D.deIso(b.desde);
      const n = fin >= ini2 ? [...D.dias(ini2, fin)].filter((d) => vac.includes(D.iso(d))).length : 0;
      if (n) txt = `Ojo: ${n} ${n === 1 ? 'día de vacaciones coincide' : 'días de vacaciones coinciden'} con la baja; no se descontarán.`;
    }
    previo.innerHTML = esc(txt);
    return res;
  };
  desde.onchange = () => { if (hasta.value && hasta.value < desde.value) hasta.value = ''; hasta.min = desde.value || minFecha(); calc(); };
  hasta.onchange = calc;
  $('#b-tipo', v).onchange = calc;
  abierto.onchange = () => { hasta.disabled = abierto.checked; if (abierto.checked) hasta.value = ''; calc(); };
  ok.onclick = () => { const res = calc(); if (!res) return; B.guardarBajas(res.lista); cerrarHoja(); vibrar(); toast('Baja guardada'); refrescar(); };
  $('#b-quitar', v)?.addEventListener('click', () => { B.guardarBajas(B.quitarBaja(baja.id)); cerrarHoja(); vibrar(); toast('Baja quitada'); refrescar(); });
  abrirHoja(v);
  calc();
}

/** Parte del detalle de un día: si estás de baja ese día, o botón para empezar una baja */
export function seccionBajaDia(f, refrescar, p) {
  const b = B.enBaja(f);
  const caja = h(`<div class="mis-cambios" data-id="dia-baja"><div class="seccion-titulo">Baja</div>
    ${b ? `<div class="cambio-actual"><span class="ci-ico m-baja">${IC.baja}</span><span class="fila-texto"><b>De baja ese día</b><small>${esc(B.periodoTexto(b))} · ${esc(B.TIPOS_BAJA[b.tipo].corto)}</small></span><button class="mini" data-a="editar">Cambiar</button></div>`
      : `<div class="opciones-cambio"><button class="opcion" data-a="nueva"><span class="ci-ico m-baja">${IC.baja}</span><b>Empezar una baja</b><small>Desde este día</small></button></div>`}</div>`);
  caja.onclick = (e) => {
    const x = e.target.closest('[data-a]'); if (!x) return;
    if (x.dataset.a === 'editar') hojaBaja(b, refrescar, p); else hojaBaja(null, refrescar, p, f);
  };
  return caja;
}
