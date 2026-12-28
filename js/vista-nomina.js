// Sección «Mi nómina»: elige un mes y ves lo que te correspondería cobrar, concepto a concepto y con una frase que lo explica.
// Sirve para los tres tipos de trabajador (el cálculo es común; solo cambian los datos de entrada).
import * as D from './datos.js';
import * as P from './personal.js';
import * as B from './bajas.js';
import * as O from './oficina.js';
import * as E from './eventual.js';
import * as X from './economico.js';
import * as ER from './eventual-reglas.js';
import { calcularEventual, conEscalon } from './eventual-nomina.js';
import { tarjetaContratos, resumenEventual, hojaContratos } from './eventual-contratos.js';
import * as NP from './nomina-pdf.js';
import { perfil, relevoEn } from './usuario.js';
import { crearPdf } from './pdf.js';
import { bloquesInforme, guardarComparacion, comparacionDe } from './informe.js';
import * as PU from './puestos.js';
import { camposEconomicos } from './campos-economicos.js';
import { guardarPerfil } from './usuario.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, vibrar, ICO } from './ui.js';

let mesSel = null; // 'AAAA-MM'

/** Meses que se pueden consultar: los del calendario cargado */
const mesesLista = () => D.ANIOS.flatMap((a) => Array.from({ length: 12 }, (_, m) => X.ymDe(a, m)));
const mesPorDefecto = () => {
  const lista = mesesLista(), hoy = D.hoy(), ym = X.ymDe(hoy.getFullYear(), hoy.getMonth());
  return lista.includes(ym) ? ym : lista[0];
};

/** Datos del mes según el tipo de trabajador */
/** Bajas que recortan la nómina: en accidente de trabajo se cobra como trabajando (art. 86) */
const bajasQueDescuentan = () => B.bajas().filter((x) => x.tipo !== 'accidente');

export function usoDelMes(p, ym, { sinBajas = false } = {}) {
  const bajas = sinBajas ? [] : bajasQueDescuentan(), a = +ym.slice(0, 4), m = +ym.slice(5) - 1;
  const hoy = D.hoy();
  const futuro = new Date(a, m, 1) > hoy;
  const accidente = B.diasITMes(a, m, B.bajas().filter((x) => x.tipo === 'accidente')).naturales;
  if (p.tipo === 'relevos') {
    // una salida apuntada en un día de baja por accidente no descuenta: ese día se cobra entero
    const deAccidente = B.bajas().filter((x) => x.tipo === 'accidente');
    const de = (d) => relevoEn(p, D.iso(d));
    const r = P.resumenMes(de, a, m, true, bajas, (d) => !!B.enBaja(d, deAccidente));
    // El calendario marca más días «V» que jornadas de vacaciones se pagan (200 h al año, art. 33): se reparten.
    // Si una baja cae sobre días de vacaciones, esas jornadas se descuentan como cualquier otra de baja.
    // Se reparte con redondeo acumulado: así los doce meses suman justo las 25 jornadas
    const deBaja = bajas.length ? (d) => !!B.enBaja(d, bajas) : () => false;
    // La cuota de cada mes no depende de las bajas; de ella se descuentan solo los días de baja de ese mismo mes
    let totalV = 0, antes = 0, hasta = 0, enBajaMes = 0;
    for (let d = new Date(a, 0, 1); d.getFullYear() === a; d = D.sumarDias(d, 1)) {
      if (P.turnoReal(de(d), d) !== 'V') continue;
      totalV++;
      if (d.getMonth() < m) antes++;
      if (d.getMonth() <= m) hasta++;
      if (d.getMonth() === m && deBaja(d)) enBajaMes++;
    }
    const pagadas = totalV > 25 ? 25 / totalV : 1, medios = (x) => Math.round(x * pagadas * 2) / 2;
    // mismo redondeo para la cuota y para lo perdido: un mes entero de baja no deja medias jornadas sueltas
    const cuota = medios(hasta) - medios(antes);
    r.vacaciones = medios(hasta) - medios(antes + enBajaMes);
    r.baja += cuota - r.vacaciones;
    return { tipo: 'relevos', trabajados: r.trabajados, noches: r.noches, festivos: r.festivos, salidas: r.salidas, bajas: r.baja, vacaciones: r.vacaciones, diasTpp: r.trabajados + r.vacaciones, it: B.diasITMes(a, m, bajas), accidente, horasExtra: 0, futuro };
  }
  if (p.tipo === 'oficina') {
    const r = O.resumenMesOficina(a, m, O.vacaciones(), O.horasExtra(), bajas);
    // Las horas apuntadas en un día de baja no se pagan: ese día no se ha trabajado
    const todas = O.horasPeriodo(a, m).dias, dias = todas.filter((x) => !B.enBaja(x.fecha));
    const horas = dias.reduce((s, x) => s + x.horas, 0), horasEnBaja = todas.reduce((s, x) => s + x.horas, 0) - horas;
    // Horas extra en sábado, domingo o festivo: llevan además el plus SDF (art. 18); se paga por las horas trabajadas y 1 h o menos no lo genera
    const horasSdfExtra = dias.filter((x) => D.diaPlus(x.fecha)).reduce((s, x) => s + (x.horas > 1 ? x.horas : 0), 0);
    return { tipo: 'oficina', trabajados: r.trabajo, diasTpp: r.trabajo + r.vacaciones, noches: 0, festivos: 0, salidas: 0, bajas: r.baja, it: B.diasITMes(a, m, bajas), accidente, horasExtra: horas, horasEnBaja, horasSdfExtra, futuro };
  }
  const c = E.contador(a, m);
  return { tipo: 'eventual', trabajados: c.trabajados, noches: c.nochesTrabajadas,
    // el plus de sábado, domingo y festivo es uno por día, aunque se doblen dos turnos (art. 18)
    festivos: new Set(c.dias.filter((x) => x.festivo && x.estado === 'trabajado').map((x) => x.fecha)).size, salidas: 0, bajas: 0, horasExtra: 0, pendientes: c.pendientes, futuro };
}

const eur = X.euros;

/** Salidas del mes que no coinciden con una baja (las que sí coinciden no se cuentan, igual que en el resumen mensual) */
function salidasEfectivas(p, a, m) {
  const lista = B.bajas(), pref = `${a}-${String(m + 1).padStart(2, '0')}`;
  return Object.entries(P.cambios()).filter(([k, c]) => c.relevo === relevoEn(p, k) && c.tipo === 'salida' && k.startsWith(pref) && !B.enBaja(D.deIso(k), lista)).length;
}

/** Calcula un mes con el contexto que necesita: la cotización del mes anterior (base de las bajas) y las ausencias del período de la paga */
export function calcularConContexto(p, ym, u, datos) {
  // Sin el calendario de ese año no se calcula: saldría un mes sin noches, festivos ni jornadas
  if (!D.hayCalendario(+ym.slice(0, 4))) return { ym, faltan: 'calendario', lineas: [], avisos: [], bruto: 0, irpf: null, ss: null, neto: null };
  if (p.tipo === 'eventual') return calcularEventual(ym, E.jornadas().map((j) => E.detalle(j, D.hoy())), ER.config(), u, datos);
  const uso = usoDelMes(p, ym), opciones = {};
  // Art. 26: horas de festivo por día de vacaciones = 8 × (2/7 + festivos de lunes a viernes del año ÷ días del año)
  const anio = +ym.slice(0, 4);
  const entreSemana = D.listaFestivos().filter((f) => f.fecha.getFullYear() === anio && f.fecha.getDay() > 0 && f.fecha.getDay() < 6).length;
  const diasAnio = (Date.UTC(anio + 1, 0, 1) - Date.UTC(anio, 0, 1)) / 864e5;
  if (entreSemana) uso.horasSdfVacaciones = Math.round(datos.reglas.horas_jornada * (2 / 7 + entreSemana / diasAnio) * 100) / 100;
  const lista = mesesLista();
  if (uso.it && uso.it.d13 + uso.it.d415 > 0) {
    // La base de cada baja es la del mes anterior a su inicio, y no cambia aunque siga en otro mes.
    // Con varias bajas en el mes se usa la media de sus bases según los días pagados de cada una (todas cobran el mismo %).
    const a = +ym.slice(0, 4), m = +ym.slice(5) - 1;
    const bases = []; // { br (null = sin base: se estima), n días pagados }
    for (const baja of bajasQueDescuentan()) {
      const i = B.diasITMes(a, m, [baja]), n = i.d13 + i.d415;
      if (!n) continue;
      const ini = D.deIso(baja.desde), inicio = X.ymDe(ini.getFullYear(), ini.getMonth());
      const antes = new Date(ini.getFullYear(), ini.getMonth() - 1, 1), anterior = X.ymDe(antes.getFullYear(), antes.getMonth());
      // solo vale si es de verdad ese mes (puede faltar el calendario de un año)
      const prev = lista.includes(anterior) ? calcularConContexto(p, anterior, u, datos) : {};
      let br = prev.baseCot ? Math.round((prev.baseCot / (datos.reglas.dias_mes_it ?? 30) + Number.EPSILON) * 100) / 100 : null;
      // sin él, se usa la misma estimación que en el mes en que empezó la baja
      let estimada = false;
      if (!br && inicio < ym && lista.includes(inicio)) { br = calcularConContexto(p, inicio, u, datos).baseRegDia; estimada = true; }
      bases.push({ br, estimada, d13: i.d13, d415: i.d415 });
    }
    if (bases.length) opciones.bases = bases;
    if (bases.some((x) => !x.br)) {
      // sin base anterior se estima con este mismo mes entero, como si no hubiera habido baja
      const r0 = X.calcularMes(ym, { ...usoDelMes(p, ym, { sinBajas: true }), horasSdfVacaciones: uso.horasSdfVacaciones }, u, datos);
      const ausencias = r0.lineas.find((x) => x.id === 'ausencias')?.importe || 0;
      if (r0.baseCot) opciones.brMesCompleto = Math.round(((r0.baseCot - ausencias) / (datos.reglas.dias_mes_it ?? 30) + Number.EPSILON) * 100) / 100;
    }
  }
  const pe = X.pagaExtra(ym, u, datos, 1);
  if (pe) {
    let salidas = 0, diasIT = 0;
    for (let y = +pe.desde.slice(0, 4), m = +pe.desde.slice(5) - 1; X.ymDe(y, m) <= pe.hasta; m++) {
      if (m > 11) { m = 0; y++; }
      diasIT += B.diasITMes(y, m, bajasQueDescuentan()).naturales;
      if (p.tipo === 'relevos') salidas += salidasEfectivas(p, y, m);
    }
    opciones.paga = { salidas, diasIT };
  }
  return X.calcularMes(ym, uso, u, datos, opciones);
}
/** Los totales «cuentan» hasta su valor (solo si no se pide reducir el movimiento) */
function contar(el, hasta) {
  if (!el || !Number.isFinite(hasta) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const t0 = performance.now(), dur = 700;
  const paso = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = eur(hasta * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(paso); else el.textContent = eur(hasta); };
  requestAnimationFrame(paso);
}
const pctTxt = (n) => String(n).replace('.', ',');

export function pintarNomina() {
  const panel = $('#panel-nomina');
  if (!panel) return;
  const p = perfil();
  const datos = X.datosEconomicos();
  panel.innerHTML = '';
  panel.append(h('<div class="cabecera-seccion"><h2>Mi nómina</h2></div>'));
  if (!p || !datos) { panel.append(h('<div class="tarjeta"><p class="ayuda">Los datos económicos no están disponibles ahora mismo.</p></div>')); return; }
  const u = X.usuario();
  const lista = mesesLista();
  if (!mesSel || !lista.includes(mesSel)) mesSel = mesPorDefecto();

  // Selector de mes
  const sel = h(`<div class="tarjeta" data-id="nom-mes"><label><span class="etiqueta-mini">Mes</span>
    <select class="campo" id="nom-mes">${lista.map((ym) => `<option value="${ym}" ${ym === mesSel ? 'selected' : ''}>${esc(X.nombreMes(ym).replace(/^./, (c) => c.toUpperCase()))}</option>`).join('')}</select></label></div>`);
  sel.querySelector('select').onchange = (e) => { mesSel = e.target.value; pintarNomina(); };
  panel.append(sel);

  // Aviso mientras no haya tablas del año consultado (desaparece solo al añadirlas)
  const tabla = X.tablaEn(mesSel, datos);
  if (tabla && mesSel.slice(0, 4) > tabla.desde.slice(0, 4)) panel.append(h(`<p class="nom-tablas">Previsión con las tablas de ${esc(tabla.desde.slice(0, 4))}, hasta que haya convenio nuevo.</p>`));

  if (p.tipo === 'eventual') {
    const r = calcularConContexto(p, mesSel, u, datos);
    if (r.faltan === 'contratos') {
      panel.append(h(`<div class="tarjeta" data-id="nom-datos"><h2>¿Cuándo empezaste?</h2>
        <p class="ayuda">Tu escalón depende del tiempo que llevas. Apunta tus contratos y los días que trabajas, y aquí verás lo que te corresponde.</p>
        <button class="boton" data-a="contratos">Poner mis contratos</button></div>`));
    } else {
      panel.append(tarjetaResultado(r, u, datos));
      panel.append(h(`<div class="tarjeta" data-id="nom-datos"><div class="fila"><span class="fila-texto"><b>Tu escalón de eventual</b><small>${esc(resumenEventual())}</small></span><button class="chip" data-a="contratos">Mis contratos</button></div></div>`));
    }
    if (r.faltan !== 'contratos') panel.append(tarjetaInforme(p, r));
    panel.append(tarjetaSubir(false));
  } else if (!u.params.length) {
    panel.append(tarjetaSubir(true));
    panel.append(h(`<div class="tarjeta" data-id="nom-datos"><h2>Faltan tus datos de nómina</h2>
      <p class="ayuda">¿No tienes la nómina a mano? Rellénalos tú.</p>
      <button class="boton secundario" data-a="datos">Rellenar a mano</button></div>`));
  } else {
    const r = calcularConContexto(p, mesSel, u, datos);
    panel.append(tarjetaResultado(r, u, datos));
    panel.append(tarjetaResumen(u));
    panel.append(tarjetaInforme(p, r));
    panel.append(tarjetaSubir());
  }
  panel.onclick = (e) => {
    if (e.target.closest('[data-a="datos"]')) { vibrar(); hojaDatos(); }
    if (e.target.closest('[data-a="contratos"]')) { vibrar(); hojaContratos(() => refrescarTodo(true), previaContrato()); }
  };
}

/** Si ya había puesto su fecha de antigüedad, sirve de punto de partida para el primer contrato */
const previaContrato = () => X.usuario().params.map((x) => x.antiguedad).filter(Boolean)[0] || '';

/** Lo apuntado en el mes, según el tipo de trabajador, para el informe */
function diasDelInforme(p, ym) {
  const a = +ym.slice(0, 4), m = +ym.slice(5) - 1;
  if (p.tipo === 'eventual') return conEscalon(E.jornadas().map((j) => E.detalle(j, D.hoy())), ER.config()).filter((j) => j.fecha.startsWith(ym));
  if (p.tipo === 'oficina') return Object.entries(O.horasExtra()).filter(([k]) => k.startsWith(ym)).sort(([x], [y]) => x.localeCompare(y)).map(([k, v]) => ({ fecha: k, horas: v.horas, nota: v.nota }));
  if (!D.hayCalendario(a)) return [];
  const out = [];
  for (let d = new Date(a, m, 1); d.getMonth() === m; d = D.sumarDias(d, 1)) {
    const r = relevoEn(p, D.iso(d)), t = P.turnoReal(r, d), c = P.cambio(r, d), baja = B.enBaja(d, B.bajas());
    if (D.trabaja(t) || t === 'V' || c) out.push({ fecha: D.iso(d), turno: t, nota: [baja && D.trabaja(t) ? 'de baja' : '', c ? P.TIPOS_CAMBIO[c.tipo].nombre : '', c?.nota || ''].filter(Boolean).join(', ') });
  }
  return out;
}

async function sacarInforme(p, r) {
  try {
    const bloques = bloquesInforme({ nombre: p.nombre, tipo: p.tipo, zona: p.zona, relevo: relevoEn(p, `${r.ym}-28`), mes: X.nombreMes(r.ym), r, euros: X.euros,
      dias: diasDelInforme(p, r.ym), comparacion: comparacionDe(r.ym, p.tipo), hoy: D.iso(D.hoy()) });
    const nombre = `Informe_${r.ym}.pdf`, archivo = new File([crearPdf(bloques)], nombre, { type: 'application/pdf' });
    // En el móvil se abre el menú de compartir; si no se puede, se descarga
    if (navigator.canShare?.({ files: [archivo] }) && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ files: [archivo], title: nombre }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(archivo), a = document.createElement('a');
    a.href = url; a.download = nombre; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast('Informe descargado');
  } catch (e) { console.error(e); toast('No se ha podido crear el informe'); }
}

function tarjetaInforme(p, r) {
  const c = h(`<div class="tarjeta" data-id="nom-informe"><div class="fila"><span class="fila-texto"><b>Informe del mes</b><small>Un PDF con lo apuntado, el cálculo y las diferencias con tu nómina.</small></span><button class="boton secundario pequeno">Crear PDF</button></div></div>`);
  c.querySelector('button').onclick = () => { vibrar(); sacarInforme(p, r); };
  return c;
}

/** Qué cuadros están abiertos (se recuerda al cambiar de mes; por defecto, cerrados) */
const abierto = { bruto: false, neto: false };

/** Una línea del desglose: el título lleva una flechita que muestra u oculta su explicación (cerrada por defecto) */
function lineaDesglose(titulo, importeTxt, texto, estimado) {
  const est = estimado ? '<span class="nom-est">estimación</span>' : '';
  const imp = `<span class="nom-imp">${importeTxt}</span>`;
  if (!texto) return `<div class="nom-linea"><div class="nom-linea-cab"><b>${esc(titulo)}</b>${est}${imp}</div></div>`;
  return `<details class="nom-linea nom-det"><summary><span class="nom-tit-grupo"><b>${esc(titulo)}</b>${ICO.flecha}</span>${est}${imp}</summary><p class="nom-sub">${esc(texto)}</p></details>`;
}

function cajaPlegable(clave, id, titulo, resumenHtml, cuerpoHtml) {
  const c = h(`<details class="tarjeta nom-caja" data-id="${id}" ${abierto[clave] ? 'open' : ''}>
    <summary><span class="nom-caja-tit">${esc(titulo)}</span>${resumenHtml}${ICO.flecha}</summary>
    <div class="nom-caja-cuerpo">${cuerpoHtml}</div></details>`);
  c.addEventListener('toggle', () => { abierto[clave] = c.open; });
  return c;
}

/** Devuelve los dos cuadros (bruto y neto) y los avisos, ya montados */
function tarjetaResultado(r, u, datos) {
  const nombre = X.nombreMes(r.ym);
  if (r.faltan === 'calendario') return h('<div class="tarjeta"><p class="ayuda">No se ha podido cargar el calendario de ese año. Conéctate y vuelve a abrir la app.</p></div>');
  if (r.faltan === 'tabla') return h(`<div class="tarjeta"><p class="ayuda">Todavía no tengo las tablas de sueldos de ${esc(nombre)}.</p></div>`);
  if (r.faltan === 'datos') return h(`<div class="tarjeta" data-id="nom-total"><p class="ayuda">Para ${esc(nombre)} no tengo tus datos: los que has guardado empiezan en un mes posterior. Añade tus datos «desde» un mes anterior.</p><button class="boton secundario" data-a="datos">Cambiar mis datos</button></div>`);
  const frag = document.createDocumentFragment();

  // 1. Bruto
  const filas = r.lineas.map((x) => lineaDesglose(x.concepto, x.importe === null ? '—' : eur(x.importe), x.texto, x.estimado)).join('');
  const falta = r.incompleto ? `<p class="nom-falta">Sin ${esc(r.incompleto)}: el total está incompleto.</p>` : '';
  const bruto = cajaPlegable('bruto', 'nom-total', r.incompleto ? 'Bruto parcial' : 'Bruto', `<b class="nom-caja-total">${eur(r.bruto)}</b>`,
    `${filas}<div class="nom-total"><span>Total bruto</span><b>${eur(r.bruto)}</b></div>${falta}`);
  frag.append(bruto);
  if (r.generado?.length) frag.append(h(`<details class="tarjeta nom-caja" data-id="nom-generado"><summary><span class="nom-caja-tit">Además vas generando</span><b class="nom-caja-total">${eur(r.generado.reduce((a, x) => a + x.importe, 0))}</b>${ICO.flecha}</summary>
    <div class="nom-caja-cuerpo">${r.generado.map((x) => lineaDesglose(x.concepto, eur(x.importe), x.texto, true)).join('')}<p class="nom-sub">Se cobra aparte: no está sumado en el bruto ni en el neto.</p></div></details>`));

  // 2. Neto: lo que se descuenta y el resultado
  const irpfU = X.vigente(u.irpf, r.ym), ssV = X.vigente(u.ss, r.ym), ssU = ssV?.auto ? null : ssV;
  const filaIrpf = `<div class="nom-linea nom-irpf-fila"><label for="nom-irpf"><b>IRPF</b></label>
      <input class="campo nom-pct" id="nom-irpf" inputmode="decimal" placeholder="Ej. 15,5" aria-label="Porcentaje de IRPF que te retienen" value="${irpfU ? pctTxt(irpfU.pct) : ''}"><span class="nom-pct-sig">%</span>
      <span class="nom-imp">${r.irpf !== null ? '− ' + eur(r.irpf) : '—'}</span></div>
      ${irpfU?.origen === 'nomina' ? `<p class="nom-sub">Tomado de tu nómina de ${esc(X.nombreMes(irpfU.desde))}.</p>` : (irpfU ? '' : '<p class="nom-sub">Si subes tu nómina, se rellena solo.</p>')}`;
  const textoSS = r.ssAuto ? 'Calculada con los porcentajes del año (contingencias, desempleo y formación) sobre la base de cotización del mes.' : 'Es el porcentaje que has puesto tú, aplicado a la base de cotización del mes.';
  const filaSS = r.ss !== null ? lineaDesglose(`Seguridad Social (${pctTxt(r.pctSs)} %)`, '− ' + eur(r.ss), textoSS, r.ssAuto) : '';
  const ajusteSS = `<details class="nom-avanzado"><summary>Cambiar el porcentaje de Seguridad Social</summary>
      <label class="nom-ss-lab"><span class="nom-sub">Déjalo vacío para que se calcule solo.</span>
      <input class="campo" id="nom-ss" inputmode="decimal" placeholder="Automático" aria-label="Porcentaje de Seguridad Social" value="${ssU ? pctTxt(ssU.pct) : ''}"></label></details>`;
  const cierre = r.neto !== null
    ? `<div class="nom-total nom-neto"><span>${r.incompleto ? `Neto parcial (sin ${esc(r.incompleto)})` : 'Neto aproximado'}</span><b>${eur(r.neto)}</b></div><p class="nom-sub">Orientativo: tu nómina real puede variar.</p>`
    : '<p class="nom-sub">Escribe el IRPF que te retienen para ver tu neto aproximado.</p>';
  const neto = cajaPlegable('neto', 'nom-irpf', r.incompleto && r.neto !== null ? 'Neto parcial' : 'Neto',
    r.neto !== null ? `<b class="nom-caja-total">${eur(r.neto)}</b>` : '<span class="nom-caja-total vacio">Pon tu IRPF</span>',
    `${filaIrpf}${filaSS}${ajusteSS}${cierre}`);
  frag.append(neto);

  // 3. Avisos (plegados)
  if (r.avisos.length) frag.append(h(`<details class="nom-avisos"><summary>Avisos (${r.avisos.length})${ICO.flecha}</summary>${r.avisos.map((a) => `<p class="nom-sub">${esc(a)}</p>`).join('')}</details>`));

  contar($('.nom-caja-total:not(.vacio)', bruto), r.bruto);
  contar($('.nom-total b', bruto), r.bruto);
  if (r.neto !== null) { contar($('.nom-caja-total', neto), r.neto); contar($('.nom-neto b', neto), r.neto); }
  const guardar = (clave, el) => {
    const t = el.value.trim();
    let nuevo = X.limpiarUsuario(X.usuario());
    nuevo[clave] = nuevo[clave].filter((x) => x.desde !== r.ym);
    // Al vaciar la Seguridad Social se vuelve al cálculo automático desde este mes, sin tocar los anteriores
    if (clave === 'ss' && !t) { const antes = X.vigente(nuevo.ss, r.ym); if (antes && !antes.auto) nuevo = X.ponerDato(nuevo, 'ss', { desde: r.ym, auto: true }); }
    if (t) {
      const n = Number(t.replace(',', '.'));
      if (!(n >= 0 && n <= 60)) { toast('Escribe un porcentaje entre 0 y 60'); return; }
      nuevo = X.ponerDato(nuevo, clave, { desde: r.ym, pct: n });
    }
    abierto.neto = true; // el cuadro se queda abierto para ver el efecto
    X.guardarUsuario(nuevo); pintarNomina();
  };
  neto.querySelector('#nom-irpf').onchange = (e) => guardar('irpf', e.target);
  neto.querySelector('#nom-ss').onchange = (e) => guardar('ss', e.target);
  return frag;
}

// ---------------------------------------------------------------- Nóminas (se suben en Documentación)

/** Tarjeta que lleva a Documentación, donde se suben las nóminas (se guardan allí y se leen solas) */
function tarjetaSubir(sinDatos = false) {
  const c = h(`<div class="tarjeta" data-id="nom-subir"><div class="fila"><span class="fila-texto"><b>${sinDatos ? 'Empieza con tu nómina' : '¿Tienes una nómina nueva?'}</b><small>Súbela en Documentación: se guarda en tu móvil, se lee sola y se compara con las tablas.</small></span>
    <button class="boton ${sinDatos ? '' : 'secundario '}pequeno" data-a="docs">Ir a Documentación</button></div></div>`);
  c.querySelector('button').onclick = () => { vibrar(); document.dispatchEvent(new CustomEvent('gsw-ir', { detail: { seccion: 'documentacion', abrir: 'doc-nominas' } })); };
  return c;
}

/** Añade a la comprobación las noches y festivos que dice tu calendario (solo si hay calendario de ese año) */
function compararConCalendario(a, c) {
  const p = perfil();
  // una paga extra no lleva el sueldo del mes: no se compara con las jornadas
  if (!p || !a.ym || !D.hayCalendario(+a.ym.slice(0, 4))) return;
  if (p.tipo === 'eventual') { compararConApuntes(a, c); return; }
  if (p.tipo !== 'relevos' || !a.sueldo) return;
  const uso = usoDelMes(p, a.ym), horas = X.datosEconomicos().reglas.horas_jornada;
  const fila = (id, concepto, trio, segun, palabra) => {
    const pagadas = (trio?.unidades || 0) / horas;
    if (!pagadas && !segun) return;
    const igual = pagadas === segun;
    c.filas.push({ id, concepto, nomina: pagadas, calculo: segun, unidad: palabra, estado: igual ? 'verde' : 'amarillo',
      texto: igual ? `Coincide con tu calendario de ${X.nombreMes(a.ym)}.` : `Tu calendario de ${X.nombreMes(a.ym)} tiene ${pctTxt(segun)} ${palabra}. Puede que se paguen el mes siguiente o que falte apuntar algún cambio.` });
  };
  fila('cal-noches', 'Noches pagadas', a.noct, uso.noches, 'noches');
  fila('cal-festivos', 'Sábados, domingos y festivos pagados', a.sdf, uso.festivos, 'días');
}

/** Eventual: contrasta la nómina con los días apuntados (escalón, horas, noches, fines de semana y TPP) */
function compararConApuntes(a, c) {
  const datos = X.datosEconomicos(), t = X.tablaEn(a.ym, datos);
  const dias = conEscalon(E.jornadas().map((j) => E.detalle(j, D.hoy())), ER.config()).filter((j) => j.fecha.startsWith(a.ym) && j.estado === 'trabajado');
  if (!dias.length) { c.avisos.push(`No tienes días apuntados en ${X.nombreMes(a.ym)}: apúntalos en el calendario para compararlos.`); return; }
  const mes = X.nombreMes(a.ym);
  const fila = (id, concepto, nomina, segun, unidad) => {
    if (!nomina && !segun) return;
    const igual = Math.abs(nomina - segun) < 0.01;
    c.filas.push({ id, concepto, nomina, calculo: segun, unidad, estado: igual ? 'verde' : 'amarillo',
      texto: igual ? `Coincide con tus apuntes de ${mes}.` : `Tus apuntes de ${mes} suman ${pctTxt(segun)} ${unidad}. Revisa los días apuntados; también puede que se pague el mes siguiente.` });
  };
  const horasPlus = (lista) => lista.filter((j) => j.horas > 1).reduce((s, j) => s + j.horas, 0);
  const porFecha = new Map();
  for (const j of dias.filter((x) => x.festivo && x.horas > 1)) porFecha.set(j.fecha, Math.max(porFecha.get(j.fecha) || 0, j.horas));
  // las extras de más de 1 h en sábado, domingo o festivo también llevan el plus
  const extrasFestivas = dias.filter((j) => j.festivo && j.extra > 1).reduce((s, j) => s + j.extra, 0);
  // Se compara también lo que la nómina NO trae: si apuntaste noches y no aparecen, hay que verlo.
  // Una nómina que solo es de paga extra no lleva estos conceptos y no se compara.
  if (a.sueldo || a.noct || a.sdf || a.tpp) {
    const horas = dias.reduce((s, j) => s + j.horas, 0), u = a.sueldo?.unidades;
    // por hora si el precio es el de una hora (un día de sueldo pasa de sobra de 40 €)
    if (u > 0 && a.sueldo.precio > 0 && a.sueldo.precio < 40) fila('ev-horas', 'Horas normales', u, horas, 'horas');
    else if (u > 0) fila('ev-dias', 'Días pagados', u, new Set(dias.map((j) => j.fecha)).size, 'días');
    fila('ev-noches', 'Horas de noche', a.noct?.unidades || 0, horasPlus(dias.filter((j) => j.noche)), 'horas');
    fila('ev-sdf', 'Horas de sábado, domingo y festivo', a.sdf?.unidades || 0, [...porFecha.values()].reduce((s, x) => s + x, 0) + extrasFestivas, 'horas');
    fila('ev-tpp', 'Horas con plus tóxico', a.tpp?.unidades || 0, dias.filter((j) => j.tpp > 0).reduce((s, j) => s + j.horas + j.extra, 0), 'horas');
  }
  const escalones = [...new Set(dias.map((j) => j.escalonCalc).filter(Boolean))].sort((x, y) => x - y);
  if (a.escalon && escalones.length) {
    const igual = escalones.length === 1 && escalones[0] === a.escalon;
    const esta = escalones.includes(a.escalon);
    c.filas.push({ id: 'ev-escalon', concepto: 'Escalón', nomina: a.escalon, calculo: escalones[0], unidad: ' ', estado: igual ? 'verde' : 'amarillo',
      texto: igual ? 'Coincide con el que sale de tus apuntes.' : `Según tus apuntes te corresponden los escalones ${escalones.join(', ')}${esta ? ' (la nómina solo nombra uno)' : ''}. Revisa tus contratos y el puesto de cada día; si están bien, pregunta en la empresa.` });
    const esc = t?.escalones.find((x) => x.escalon === a.escalon);
    if (esc && a.sueldo && Math.abs(a.sueldo.precio - esc.salario_hora) > 0.05) c.avisos.push(`El precio del sueldo de la nómina (${X.euros(a.sueldo.precio)}) no es el salario-hora del escalón ${a.escalon} (${X.euros(esc.salario_hora)}). La app calcula a los eventuales por hora: si tu nómina paga por días o meses, dímelo para ajustarlo.`);
  }
}

/** Lee un PDF de nómina y devuelve lo leído, o null si no parece una nómina de la empresa */
export async function leerNomina(archivo) {
  const a = NP.analizarTexto(await NP.textoDePDF(archivo));
  return a.ym && (a.escalon || a.sueldo) ? a : null;
}

/** Abre el resultado de la comprobación de una nómina ya leída */
export function revisarNomina(a, opciones) {
  const datos = X.datosEconomicos();
  if (!datos) { toast('Los datos económicos no están disponibles ahora mismo.'); return; }
  const c = NP.comprobar(a, datos, { eventual: perfil()?.tipo === 'eventual' });
  if (c.tablaOk) {
    compararConCalendario(a, c);
    // se guarda para el informe del mes (una paga extra suelta no pisa la comparación de la nómina)
    if (a.ym && (a.sueldo || a.noct || a.sdf || a.tpp)) guardarComparacion(a.ym, perfil()?.tipo, c.filas);
  }
  hojaNomina(a, c, opciones);
}

const ESTADOS = { verde: ['✓', 'Correcto'], amarillo: ['!', 'Revisa'], rojo: ['✕', 'No coincide'] };
const valorFila = (f) => (f.porcentaje ? `${pctTxt(f.nomina)} %` : f.unidad ? `${pctTxt(f.nomina)} ${f.unidad}` : eur(f.nomina));

/** Hoja con lo que se ha leído, la comprobación y el botón para usar los datos */
function hojaNomina(a, c, { guardada = false } = {}) {
  const datos = X.datosEconomicos(), p = c.propuesta, nombre = X.nombreMes(a.ym);
  const leido = [
    p.escalon ? `Escalón ${p.escalon}` : null,
    p.categoria ? p.categoria : (a.categoria ? `${a.categoria} (no la reconozco en las tablas)` : null),
    p.antiguedad ? `${c.nq !== undefined ? `${c.nq} ${c.nq === 1 ? 'quinquenio' : 'quinquenios'}` : 'Antigüedad leída'}` : null,
    p.tpp ? `TPP ${pctTxt(p.tpp)}` : null,
    p.irpfPct !== null ? `IRPF ${pctTxt(p.irpfPct)} %` : null,
  ].filter(Boolean);
  const filas = c.filas.map((f) => `<div class="nom-comp"><span class="nom-sem ${f.estado}" aria-hidden="true">${ESTADOS[f.estado][0]}</span>
      <span class="fila-texto"><b>${esc(f.concepto)} · ${ESTADOS[f.estado][1]}</b><small>${esc(f.texto)}</small></span><span class="nom-imp">${valorFila(f)}</span></div>`).join('');
  // una nómina normal sin plus tóxico: quizá el puesto nuevo no lo tiene (se pregunta antes de conservar los puntos)
  const quitaTpp = !!(perfil()?.tipo !== 'eventual' && a.sueldo && !a.tpp && !a.hayBaja && X.vigente(X.usuario().params, a.ym)?.tpp > 0);
  const v = h(`<div class="form-hoja"><h3>Tu nómina de ${esc(nombre)}</h3>
    <div class="sub">${guardada ? 'El PDF está guardado en «Mis nóminas», solo en este móvil. Tus datos de cálculo aún no han cambiado.' : 'Esto es lo que he leído. Tus datos de cálculo aún no han cambiado.'}</div>
    <p class="nom-leido">${leido.length ? esc(leido.join(' · ')) : 'No he encontrado tus datos.'}</p>
    ${c.tablaOk ? `<div class="nom-comps">${filas || '<p class="ayuda">No he encontrado importes que comprobar.</p>'}</div>` : `<p class="ayuda">Todavía no tengo las tablas de sueldos de ${esc(nombre.split(' ').pop())}, así que no puedo comprobar los importes. Sí puedo usar tus datos.</p>`}
    ${c.avisos.map((x) => `<p class="ayuda">${esc(x)}</p>`).join('')}
    ${c.filas.length ? '<p class="ayuda">«Correcto» significa que el precio de cada concepto coincide con las tablas. Las horas y los días son los que pone la nómina: compruébalos tú.</p>' : ''}
    ${perfil()?.tipo !== 'eventual' && !X.usuario().params.length && p.escalon && datos?.tablas?.[0] && a.ym > datos.tablas[0].desde ? `<p class="ayuda">Como es tu primer dato, se usará desde ${esc(X.nombreMes(datos.tablas[0].desde))}. Si tu escalón cambió después, corrígelo en Ajustes.</p>` : ''}
    ${quitaTpp ? `<label class="check-fila"><input type="checkbox" id="n-sin-tpp" checked> Esta nómina no lleva plus tóxico: dejar mis puntos TPP a 0 desde ${esc(nombre)}</label>` : ''}
    <button class="boton" id="n-usar">Usar estos datos para calcular</button><button class="boton secundario" id="n-cerrar">Cerrar sin cambiar mis datos</button></div>`);
  $('#n-cerrar', v).onclick = () => cerrarHoja();
  $('#n-usar', v).onclick = () => {
    let nuevo = X.limpiarUsuario(X.usuario());
    // un eventual no tiene escalón fijo: de su nómina solo se toman el IRPF y, si no había contratos, la fecha de inicio
    const eventual = perfil()?.tipo === 'eventual';
    if (eventual && p.antiguedad && !ER.config().contratos.length) ER.guardarConfig({ ...ER.config(), contratos: [{ desde: p.antiguedad, hasta: '' }] });
    if (p.escalon && !eventual) {
      const previo = X.vigente(nuevo.params, a.ym);
      const entrada = { desde: a.ym, escalon: p.escalon, categoria: p.categoria || previo?.categoria || '', puestoId: previo?.puestoId || '', antiguedad: p.antiguedad || previo?.antiguedad || '', tpp: p.tpp ?? ($('#n-sin-tpp', v)?.checked ? 0 : previo?.tpp ?? 0),
        // una paga extra no trae el plus tóxico: esos puntos son copiados, no leídos
        tppHeredado: p.tpp === null && !$('#n-sin-tpp', v)?.checked && !a.sueldo && !nuevo.params.some((x) => x.desde === a.ym && !x.tppHeredado) };
      const inicio = datos?.tablas?.[0]?.desde;
      // sin datos previos valen además desde que empiezan las tablas
      if (!nuevo.params.length && inicio && a.ym > inicio) nuevo = X.ponerDato(nuevo, 'params', { ...entrada, desde: inicio });
      // siempre queda anotado en el mes de la nómina: así subir después una anterior no lo cambia
      nuevo = X.ponerDato(nuevo, 'params', entrada);
    }
    if (p.irpfPct !== null) nuevo = X.ponerDato(nuevo, 'irpf', { desde: a.ym, pct: p.irpfPct, origen: 'nomina' });
    X.guardarUsuario(nuevo); cerrarHoja(); vibrar(); toast('Datos guardados'); refrescarTodo(true);
  };
  abrirHoja(v);
}

/** Frase corta con los datos que se están usando */
export function resumenDatos(u, ym) {
  const x = X.vigente(u.params, ym) || u.params[u.params.length - 1];
  if (!x) return 'Sin datos';
  const datos = X.datosEconomicos(), nq = datos ? X.quinquenios(x.antiguedad, ym, datos.reglas.años_por_quinquenio) : 0;
  const pu = PU.puestoPorId(x.puestoId);
  return [`Escalón ${x.escalon}`, x.categoria ? x.categoria : null, x.categoria && x.antiguedad ? `${nq} ${nq === 1 ? 'quinquenio' : 'quinquenios'}` : null, x.tpp ? `TPP ${String(x.tpp).replace('.', ',')}` : null].filter(Boolean).join(' · ') + (pu ? '' : '');
}

function tarjetaResumen(u) {
  const c = h(`<div class="tarjeta" data-id="nom-datos"><div class="fila"><span class="fila-texto"><b>Calculado con tus datos</b><small>${esc(resumenDatos(u, mesSel))}</small></span><button class="chip" data-a="ajustes">Cambiar en Ajustes</button></div></div>`);
  c.onclick = (e) => { if (e.target.closest('[data-a="ajustes"]')) document.dispatchEvent(new CustomEvent('gsw-ir', { detail: { seccion: 'ajustes', abrir: 'aj-nomina' } })); };
  return c;
}

/** Desplegable de Ajustes: datos de nómina (se piden una vez al registrarse; aquí se cambian) */
export function tarjetaNominaAjustes() {
  const u = X.usuario(), p = perfil();
  if (p?.tipo === 'eventual') return tarjetaContratos(() => refrescarTodo(true), previaContrato());
  const hoy = D.hoy(), ym = X.ymDe(hoy.getFullYear(), hoy.getMonth());
  const filas = u.params.map((x) => `<div class="cambio-item"><span class="fila-texto"><b>Desde ${esc(X.nombreMes(x.desde))}</b><small>Escalón ${x.escalon}${x.categoria ? ` · ${esc(x.categoria)}` : ''}${x.antiguedad ? ` · antigüedad ${esc(x.antiguedad.split('-').reverse().join('/'))}` : ''}${x.tpp ? ` · TPP ${String(x.tpp).replace('.', ',')}` : ''}</small></span>
    <button class="icono-btn" data-quitar="${x.desde}" aria-label="Quitar">✕</button></div>`).join('');
  const irpf = X.vigente(u.irpf, ym), ssV = X.vigente(u.ss, ym), ss = ssV?.auto ? null : ssV;
  const det = h(`<details class="grupo" id="g-nomina-datos" data-id="aj-nomina">
    <summary><span class="ico">${ICO.nomina}</span><span><b>Mis datos de nómina</b><small>${u.params.length ? esc(resumenDatos(u, ym)) : 'Sin completar'}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <div class="lista-cambios">${filas || '<div class="grupo-vacio">Aún no has puesto tus datos.</div>'}</div>
      <button class="boton secundario pequeno" data-a="datos">${u.params.length ? 'Cambiar mis datos' : 'Poner mis datos'}</button>
      ${irpf ? `<p class="ayuda">Retención de IRPF: ${String(irpf.pct).replace('.', ',')} %${ss ? ` · Seguridad Social: ${String(ss.pct).replace('.', ',')} %` : ''}</p>` : ''}
    </div></details>`);
  det.onclick = (e) => {
    if (e.target.closest('[data-a="datos"]')) { vibrar(); hojaDatos(); return; }
    const q = e.target.closest('[data-quitar]');
    if (q) { const n = X.limpiarUsuario(X.usuario()); n.params = n.params.filter((x) => x.desde !== q.dataset.quitar); X.guardarUsuario(n); vibrar(); refrescarTodo(true); }
  };
  return det;
}

const refrescarTodo = (reabrir = false) => {
  pintarNomina();
  document.dispatchEvent(new CustomEvent('gsw-ajustes', { detail: { abrir: reabrir ? 'aj-nomina' : null } }));
};

export function hojaDatos() {
  const datos = X.datosEconomicos(), u = X.usuario(), p = perfil();
  if (!datos || !p) return;
  if (p.tipo === 'eventual') { hojaContratos(() => refrescarTodo(true), previaContrato()); return; }
  const hoy = D.hoy(), ahora = X.ymDe(hoy.getFullYear(), hoy.getMonth());
  const desde = ahora < '2026-01' ? '2026-01' : ahora;
  const base = X.vigente(u.params, desde) || u.params[u.params.length - 1] || {};
  const v = h(`<div class="form-hoja"><h3>Mis datos de nómina</h3><div class="sub">Míralos en tu nómina. Se guardan solo en este móvil.</div>
    <div id="d-eco"></div><p class="ayuda" id="d-aviso"></p><button class="boton" id="d-ok">Guardar</button></div>`);
  const eco = camposEconomicos({ tipo: p.tipo, zona: p.zona, base, mostrarAnt: true, mostrarDesde: true, desde, puestoTexto: p.puesto, sinDatos: !u.params.length });
  $('#d-eco', v).append(eco.el);
  $('#d-ok', v).onclick = () => {
    const lec = eco.leer();
    if (!lec.entrada) { $('#d-aviso', v).textContent = 'Elige tu escalón (o tu puesto) para poder calcular.'; return; }
    let nuevo = X.ponerDato(X.usuario(), 'params', lec.entrada);
    // nunca se pisa lo que ya había en el mes de la nómina o después
    if (lec.delMes && !X.usuario().params.some((x) => x.desde >= lec.delMes.desde)) nuevo = X.ponerDato(nuevo, 'params', lec.delMes);
    if (lec.irpf) nuevo = X.ponerDato(nuevo, 'irpf', lec.irpf);
    X.guardarUsuario(nuevo);
    if (lec.puestoNombre && lec.puestoNombre !== p.puesto) guardarPerfil({ ...perfil(), puesto: lec.puestoNombre });
    cerrarHoja(); vibrar(); toast(lec.avisos[0] || 'Datos guardados'); refrescarTodo(true);
  };
  abrirHoja(v);
}
