import { vistaPrevia, VISTAS, PERFILES_PRUEBA, abrirVistaPrevia } from './vista-previa.js'; // LA PRIMERA: ver el archivo
import * as D from './datos.js';
import { responder, SUGERENCIAS } from './agente.js';
import { perfil, guardarPerfil, historialTrasCambio, relevoEn, pingDiario, enviar, limpiarV1 } from './usuario.js';
import { VERSION, LIMITES } from './config.js';
import { TIPOS, ZONAS } from './zonas.js';
import * as C from './copia.js';
import * as R from './recorrido.js';
import * as P from './personal.js';
import * as VO from './vista-oficina.js';
import * as B from './bajas.js';
import * as VB from './vista-bajas.js';
import * as CV from './convenio.js';
import * as O from './oficina.js';
import * as E from './eventual.js';
import * as ER from './eventual-reglas.js';
import * as AP from './agente-personal.js';
import * as VE from './vista-eventual.js';
import { pintarNomina, tarjetaNominaAjustes, leerNomina, revisarNomina, calcularConContexto } from './vista-nomina.js';
import * as AG from './agente-datos.js';
import { pintarContactos } from './vista-contactos.js';
import { pintarSugerencias, sincronizarSugerencias } from './vista-sugerencias.js';
import { borrarTodas as borrarSugerencias } from './sugerencias.js';
import * as CO from './contactos.js';
import { gestoAdmin } from './admin.js';
import * as AD from './admin-datos.js';
import { camposEconomicos } from './campos-economicos.js';
import * as X from './economico.js';
import { cargarPuestos } from './puestos.js';
import * as Q from './equipo.js';
import * as SV from './servidor.js';
import * as SO from './solicitudes.js';
import { seccionPedir, panelSolicitudes, seccionTurno, panelTurnos } from './vista-solicitudes.js';
import { tarjetaConexion, AVISO as AVISO_CONEXION } from './vista-conexion.js';
import { pintarEquipo } from './vista-equipo.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, IC, ICO, vibrar, cap1, seg, activarSeg, centrarChip, bajarA, comportamiento, rueda } from './ui.js';


// ================= Tema =================
function aplicarTema(t) {
  document.documentElement.dataset.tema = t;
  localStorage.setItem('gsw.tema', t);
  const oscuro = t === 'oscuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = oscuro ? '#000000' : '#ffffff'; m.removeAttribute('media'); });
}


// ================= Navegación: menú lateral =================
// El menú se abre con el botón de 3 rayas o deslizando desde el borde izquierdo (móvil).
// Ya no se pasa de una sección a otra deslizando por la pantalla.
const PANELES = ['calendario', 'equipo', 'nomina', 'agente', 'documentacion', 'contactos', 'sugerencias', 'ajustes'];
let actual = 0;
const esEscritorio = () => matchMedia('(hover: hover) and (pointer: fine) and (min-width: 900px)').matches;
/** La marca del menú cuenta solo las secciones que se ven */
function posicionarIndicador() {
  const tabs = [...document.querySelectorAll('.tab')];
  $('#tabbar').style.setProperty('--tab-i', tabs.slice(0, actual).filter((t) => !t.hidden).length);
}
function irA(i, animar = true) {
  actual = Math.max(0, Math.min(PANELES.length - 1, i));
  if (PANELES[actual] === 'equipo' && !Q.quienMira(perfil())) actual = 0;
  const track = $('#track');
  $('#viewport').scrollLeft = 0;
  document.querySelectorAll('.panel').forEach((pn, j) => { pn.inert = j !== actual; pn.classList.toggle('entra', false); });
  if (animar) { const pa = document.querySelectorAll('.panel')[actual]; void pa.offsetWidth; pa.classList.add('entra'); }
  track.classList.toggle('arrastrando', !animar);
  track.style.transform = `translateX(${-actual * 100}%)`;
  document.querySelectorAll('.tab').forEach((t, j) => t.classList.toggle('activo', j === actual));
  posicionarIndicador();
  const titulo = $('#titulo-seccion');
  titulo.style.opacity = 0;
  setTimeout(() => { titulo.textContent = document.querySelectorAll('.panel')[actual].dataset.titulo; titulo.style.opacity = 1; }, 120);
  localStorage.setItem('gsw.sec', PANELES[actual]);
  SV.contarSeccion(PANELES[actual]);
  if (PANELES[actual] === 'equipo') { pintarEquipo(); SO.refrescar(); }
  if (PANELES[actual] === 'nomina') pintarNomina();
  if (PANELES[actual] === 'contactos') pintarContactos();
  if (PANELES[actual] === 'sugerencias') pintarSugerencias();
  if (PANELES[actual] === 'agente') setTimeout(() => $('#panel-agente').scrollTo({ top: 1e6 }), 50);
  // Ayuda guiada: sale sola la primera vez en cada sección
  const sec = PANELES[actual];
  clearTimeout(irA.t);
  irA.t = setTimeout(() => { if (PANELES[actual] === sec) R.lanzarSeccion(sec); }, 650);
}

const menuAbierto = () => $('#tabbar').classList.contains('abierto');
function menu(abrir, enfocar = true) {
  if (esEscritorio()) return;
  const nav = $('#tabbar'), fondo = $('#menu-fondo'), btn = $('#menu-btn');
  nav.classList.remove('arrastrando'); nav.style.removeProperty('--menu-x'); fondo.style.opacity = '';
  nav.classList.toggle('abierto', abrir);
  btn.setAttribute('aria-expanded', String(abrir));
  btn.setAttribute('aria-label', abrir ? 'Cerrar el menú' : 'Abrir el menú');
  if (abrir) { fondo.hidden = false; requestAnimationFrame(() => fondo.classList.add('visible')); if (enfocar) (nav.querySelector('.tab.activo') || nav.querySelector('.tab'))?.focus(); }
  else { fondo.classList.remove('visible'); setTimeout(() => { if (!menuAbierto()) fondo.hidden = true; }, 320); if (enfocar) btn.focus(); }
}

function activarMenu() {
  const vp = $('#viewport'), nav = $('#tabbar'), fondo = $('#menu-fondo');
  vp.addEventListener('scroll', () => { if (vp.scrollLeft) vp.scrollLeft = 0; });
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { irA(+t.dataset.i); if (menuAbierto()) menu(false, false); }));
  document.addEventListener('gsw-ir', (e) => { irA(PANELES.indexOf(e.detail.seccion)); if (e.detail.abrir) setTimeout(() => { const d = document.querySelector(`[data-id="${e.detail.abrir}"]`); if (d) { d.open = true; bajarA(d, '#panel-' + e.detail.seccion); } }, 450); });
  document.addEventListener('gsw-ajustes', (e) => { pintarAjustes(); if (e.detail?.abrir) { const d = document.querySelector(`[data-id="${e.detail.abrir}"]`); if (d) d.open = true; } });
  $('#menu-btn').addEventListener('click', () => { vibrar(); menu(!menuAbierto()); });
  fondo.addEventListener('click', () => menu(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menuAbierto()) menu(false); });
  matchMedia('(hover: hover) and (pointer: fine) and (min-width: 900px)').addEventListener('change', () => menu(false, false));
  $('#ayuda-btn').addEventListener('click', () => { vibrar(); if (!R.lanzarSeccion(PANELES[actual], true)) toast('Cierra la ventana abierta para ver la ayuda'); });
  // Ordenador: rueda horizontal del panel táctil desactivada para no mover el carrusel
  vp.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) e.preventDefault(); }, { passive: false });

  // Gesto: abrir desde el borde izquierdo y cerrar deslizando hacia la izquierda
  let modo = null, x0 = 0, y0 = 0, ancho = 0, decidido = false, horizontal = false, prog = 0;
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  document.addEventListener('touchstart', (e) => {
    modo = null;
    if (esEscritorio() || e.touches.length !== 1 || document.querySelector('.bienvenida, .visor') || !document.getElementById('hoja').hidden) return;
    const t = e.touches[0];
    if (menuAbierto()) modo = 'cerrar';
    else if (t.clientX <= rem() * 1.6) modo = 'abrir';
    else return;
    x0 = t.clientX; y0 = t.clientY; ancho = nav.offsetWidth; decidido = false; horizontal = false; prog = menuAbierto() ? 1 : 0;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!modo) return;
    const t = e.touches[0], mx = t.clientX - x0, my = t.clientY - y0;
    if (!decidido && (Math.abs(mx) > 8 || Math.abs(my) > 8)) {
      decidido = true; horizontal = Math.abs(mx) > Math.abs(my) * 1.2 && (modo === 'abrir' ? mx > 0 : mx < 0);
      if (horizontal) { nav.classList.add('arrastrando'); fondo.hidden = false; }
    }
    if (!horizontal) return;
    prog = Math.max(0, Math.min(1, (modo === 'abrir' ? 0 : 1) + mx / ancho));
    nav.style.setProperty('--menu-x', `${(prog - 1) * 100}%`);
    fondo.style.opacity = prog;
  }, { passive: true });
  const fin = () => {
    if (!modo) return;
    const m = modo; modo = null;
    if (!horizontal) return;
    const abrir = m === 'abrir' ? prog > 0.35 : prog > 0.65;
    menu(abrir, false);
  };
  document.addEventListener('touchend', fin);
  document.addEventListener('touchcancel', fin);
}

// ================= Calendario =================
const estadoCal = { relevo: null, mes: null, vista: localStorage.getItem('gsw.vista') || 'mes', modo: localStorage.getItem('gsw2.modoCal') || 'mio' };
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function mesesDisponibles() {
  const out = [];
  for (const a of D.ANIOS) for (let m = 0; m < 12; m++) out.push({ a, m, k: `${a}-${m}` });
  return out;
}
function mesInicial() {
  const t = D.hoy();
  const k = `${t.getFullYear()}-${t.getMonth()}`;
  return mesesDisponibles().some((x) => x.k === k) ? k : mesesDisponibles()[0].k;
}


function pintarCalendario() {
  const p = perfil();
  const tipo = p?.tipo || 'relevos';
  if (!estadoCal.relevo) estadoCal.relevo = p?.relevo || 'todos';
  if (!estadoCal.mes || (estadoCal.mes !== 'todos' && !mesesDisponibles().some((x) => x.k === estadoCal.mes))) estadoCal.mes = mesInicial();
  const propio = tipo !== 'relevos' && estadoCal.modo === 'mio';
  const panel = $('#panel-calendario');
  panel.innerHTML = '';
  const filtros = h(`<div class="tarjeta filtros" data-id="cal-filtros">
      ${tipo !== 'relevos' ? `<div class="segmentado modo-cal" id="f-modo" data-id="cal-modo">
        <button data-m="mio" class="${propio ? 'on' : ''}">${tipo === 'eventual' ? 'Mis días' : 'Mi calendario'}</button>
        <button data-m="relevos" class="${propio ? '' : 'on'}">Relevos</button></div>` : ''}
      <div class="filtros-cab"><b>Filtros</b></div>
      <div class="filtros-cajas">
        <button type="button" class="filtro-caja" id="f-relevos" data-id="cal-relevos" aria-haspopup="dialog" ${propio ? 'hidden' : ''}><span class="filtro-etq">Relevo</span><b class="filtro-valor"></b><svg class="flecha" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
        <button type="button" class="filtro-caja" id="f-meses" data-id="cal-meses" aria-haspopup="dialog"><span class="filtro-etq">Mes</span><b class="filtro-valor"></b><svg class="flecha" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
      </div>
      <div class="segmentado" id="f-vista" data-id="cal-vista">
        <button data-v="mes" class="${estadoCal.vista === 'mes' ? 'on' : ''}">Calendario</button>
        <button data-v="lista" class="${estadoCal.vista === 'lista' ? 'on' : ''}">Lista</button>
      </div>
    </div>`);
  const contenido = h('<div id="cal-contenido"></div>');
  const extras = h('<div id="cal-extras"></div>');
  panel.append(filtros);
  if (tipo === 'eventual') panel.append(VE.accionesEventual(refrescarCal, p));
  if (tipo === 'oficina') panel.append(VO.accionesOficina(refrescarCal));
  panel.append(contenido, extras);
  if (tipo !== 'relevos') activarSeg($('#f-modo', filtros), (b) => {
    estadoCal.modo = b.dataset.m; localStorage.setItem('gsw2.modoCal', b.dataset.m);
    $('#f-relevos', filtros).hidden = b.dataset.m === 'mio';
    pintarMeses();
  });

  const etqRelevo = () => (estadoCal.relevo === 'todos' ? 'Todos' : estadoCal.relevo);
  const etqMes = () => {
    if (estadoCal.mes === 'todos') return 'Todos';
    const x = mesesDisponibles().find((q) => q.k === estadoCal.mes) || mesesDisponibles()[0];
    return MESES_CORTOS[x.m] + (D.ANIOS.length > 1 ? ' ' + x.a : '');
  };
  const pintarCajas = () => { $('#f-relevos .filtro-valor', filtros).textContent = etqRelevo(); $('#f-meses .filtro-valor', filtros).textContent = etqMes(); };
  pintarCajas();
  const abrirRuedas = (cual) => {
    const solo = $('#f-relevos', filtros).hidden;
    const rRel = rueda([...D.RELEVOS.map((r) => ({ v: r, t: r })), { v: 'todos', t: 'Todos' }], estadoCal.relevo, (v) => { estadoCal.relevo = v; pintarCajas(); pintarMeses(); }, 'Relevo');
    const rMes = rueda([...mesesDisponibles().map((x) => ({ v: x.k, t: MESES_CORTOS[x.m] + (D.ANIOS.length > 1 ? ' ' + x.a : '') })), { v: 'todos', t: 'Todos' }], estadoCal.mes, (v) => { estadoCal.mes = v; pintarCajas(); pintarMeses(); }, 'Mes');
    const c = h(`<div class="hoja-ruedas"><h3>Filtros</h3>
      <div class="ruedas ${solo ? 'una' : ''}">${solo ? '' : '<div class="rueda-col" data-col="r"><span class="filtro-etq">Relevo</span></div>'}<div class="rueda-col" data-col="m"><span class="filtro-etq">Mes</span></div></div>
      <button class="boton" id="r-listo">Listo</button></div>`);
    if (!solo) $('[data-col="r"]', c).append(rRel);
    $('[data-col="m"]', c).append(rMes);
    $('#r-listo', c).onclick = cerrarHoja;
    abrirHoja(c);
    requestAnimationFrame(() => (cual === 'r' && !solo ? rRel : rMes).focus({ preventScroll: true }));
  };
  $('#f-relevos', filtros).onclick = () => abrirRuedas('r');
  $('#f-meses', filtros).onclick = () => abrirRuedas('m');
  activarSeg($('#f-vista', filtros), (b) => { estadoCal.vista = b.dataset.v; localStorage.setItem('gsw.vista', b.dataset.v); pintarMeses(); });
  pintarMeses();
  pintarExtrasCal();
}

function stats(r, a, m, mio) {
  const p = perfil();
  const s = P.resumenMes(mio ? (d) => relevoEn(p, D.iso(d)) : r, a, m, mio, mio ? B.bajas() : []);
  const n = P.fmtNum;
  return `<div class="stats">
    <span class="stat"><i>${IC.luna}</i><b>${n(s.noches)}</b> noches</span>
    <span class="stat"><i>${IC.estrella}</i><b>${n(s.festivos)}</b> festivos</span>
    ${mio && s.baja ? `<span class="stat"><i>${IC.baja}</i><b>${s.baja}</b> de baja</span>` : ''}
    ${mio ? `<span class="stat ${s.salidas >= P.MAX_SALIDAS ? 'lleno' : ''}"><i>${IC.salida}</i><b>${s.salidas}/${P.MAX_SALIDAS}</b> salidas</span>` : `<span class="stat"><i>${IC.maletin}</i><b>${n(s.trabajados)}</b> días</span>`}
  </div>`;
}

/** Vuelve a pintar el calendario y los paneles (tras guardar algo) */
function refrescarCal() { pintarMeses(); pintarExtrasCal(); }

function pintarMeses() {
  const cont = $('#cal-contenido');
  cont.innerHTML = '';
  const p = perfil();
  const propio = p && p.tipo !== 'relevos' && estadoCal.modo === 'mio';
  cont.classList.toggle('varios-relevos', !propio && estadoCal.relevo === 'todos');
  cont.classList.toggle('varios-meses', estadoCal.mes === 'todos');
  cont.onclick = (e) => {
    const c = e.target.closest('[data-f]'); if (!c) return;
    vibrar(6);
    detalleDia(D.deIso(c.dataset.f));
  };
  if (propio) {
    const meses = mesesDisponibles().filter((x) => estadoCal.mes === 'todos' || x.k === estadoCal.mes);
    const marcarFest = true;
    const conNota = new Set(P.notas().filter((x) => x.fecha && x.texto.trim()).map((x) => x.fecha));
    (p.tipo === 'oficina' ? VO.pintarMiCalendario : VE.pintarMisDias)(cont, meses, estadoCal.vista, marcarFest, conNota);
    if (estadoCal.mes === 'todos') requestAnimationFrame(() => cont.querySelector(`.mes[data-k="${mesInicial()}"]`) && bajarA(cont.querySelector(`.mes[data-k="${mesInicial()}"]`)));
    return;
  }
  const mio = p?.tipo === 'relevos' ? p.relevo : null;
  const rels = estadoCal.relevo === 'todos' ? D.RELEVOS : [estadoCal.relevo];
  const meses = mesesDisponibles().filter((x) => estadoCal.mes === 'todos' || x.k === estadoCal.mes);
  const hoyD = D.hoy();
  const marcarFest = true;
  const conNota = new Set(P.notas().filter((x) => x.fecha && x.texto.trim()).map((x) => x.fecha));
  cont.append(h(`<div class="leyenda">${['M', 'T', 'N', 'V'].map((t) => `<span><i class="turno ${t}"></i>${D.NOMBRE_TURNO[t]}</span>`).join('')}<span><i class="L"></i>Libre</span>${marcarFest ? '<span><i class="F"></i>Festivo</span>' : ''}<span><i class="Nt"></i>Nota</span></div>`));
  for (const { a, m } of meses) {
    const bloque = h(`<section class="mes" data-k="${a}-${m}"><div class="mes-cab"><h3>${cap1(D.MESES[m])} <span>${a}</span></h3></div></section>`);
    const ultimo = new Date(a, m + 1, 0).getDate();
    // si cambiaste de relevo, cada día se marca en el que estabas entonces
    const suyo = (r, f) => !!mio && r === relevoEn(p, D.iso(f));
    if (estadoCal.vista === 'mes') {
      for (const r of rels) {
        const esMio = suyo(r, new Date(a, m, ultimo));
        let celdas = '';
        const primero = (new Date(a, m, 1).getDay() + 6) % 7;
        for (let i = 0; i < primero; i++) celdas += '<div class="dia vacio"></div>';
        for (let d = 1; d <= ultimo; d++) {
          const f = new Date(a, m, d), k = D.iso(f);
          const miDia = suyo(r, f);
          const c = miDia ? P.cambio(r, f) : null;
          const t = miDia ? P.turnoReal(r, f) : D.turno(r, f);
          const baja = miDia && D.trabaja(D.turno(r, f)) && B.enBaja(f);
          const marca = baja ? '<span class="marca m-baja">B</span>' : c ? `<span class="marca m-${c.tipo}">${c.tipo === 'libre' ? 'DL' : c.tipo === 'cambio' ? '⇄' : '½'}</span>` : '';
          celdas += `<button class="dia turno ${t}${marcarFest && D.festivo(f) ? ' festivo' : ''}${D.mismoDia(f, hoyD) ? ' hoy' : ''}${conNota.has(k) ? ' con-nota' : ''}${c ? ' cambiado' : ''}${baja ? ' en-baja' : ''}" style="--i:${d}" data-f="${k}" data-r="${r}"><span class="num">${d}</span><span class="letra">${t === 'L' ? '' : t}</span>${marca}</button>`;
        }
        bloque.append(h(`<div class="relevo-mes${esMio ? ' mio' : ''}"${esMio ? ' data-id="rel-mes"' : ''}><div class="rm-cab"><span class="badge-relevo">${r}</span><span class="rm-nombre">Relevo ${r}${esMio ? '<small>Tu relevo</small>' : ''}</span></div>
          ${stats(r, a, m, esMio)}
          <div class="dias-semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => `<div>${x}</div>`).join('')}</div>
          <div class="rejilla">${celdas}</div></div>`));
      }
    } else {
      // misma regla que en la vista de mes: el relevo es «tuyo» si lo era al acabar el mes
      const mias = suyo(rels[0], new Date(a, m, ultimo));
      if (rels.length === 1) bloque.append(h(`<div class="relevo-mes solo-stats${mias ? ' mio' : ''}">${stats(rels[0], a, m, mias)}</div>`));
      const caja = h('<div class="tarjeta lista"></div>');
      for (let d = 1; d <= ultimo; d++) {
        const f = new Date(a, m, d), fest = D.festivo(f), finde = f.getDay() === 0 || f.getDay() === 6, k = D.iso(f);
        caja.append(h(`<div class="lista-dia${finde ? ' finde' : ''}${D.mismoDia(f, hoyD) ? ' hoy' : ''}" data-f="${k}">
          <div class="fecha"><b>${d}</b><small>${D.DIAS[f.getDay()].slice(0, 3)}</small></div>
          <div><div class="pildoras">${rels.map((r) => {
            const miDia = !!mio && r === relevoEn(p, k);
            const c = miDia ? P.cambio(r, f) : null;
            const t = miDia ? P.turnoReal(r, f) : D.turno(r, f);
            return `<span class="pildora turno ${t}">${rels.length > 1 ? r + ' · ' : ''}${D.NOMBRE_TURNO[t]}${c ? ' · ' + P.TIPOS_CAMBIO[c.tipo].corto : ''}${miDia && D.trabaja(D.turno(r, f)) && B.enBaja(f) ? ' · De baja' : ''}</span>`;
          }).join('')}</div>
          ${fest && marcarFest ? `<span class="tag-festivo">${D.TIPO_FESTIVO[fest]}</span>` : ''}
          ${P.notasDia(f).map((n) => `<span class="tag-nota">${esc(n.texto.split('\n')[0])}</span>`).join('')}</div></div>`));
      }
      bloque.append(caja);
    }
    cont.append(bloque);
  }
  // Con "Todos" los meses, lleva al mes actual
  if (estadoCal.mes === 'todos') requestAnimationFrame(() => cont.querySelector(`.mes[data-k="${mesInicial()}"]`) && bajarA(cont.querySelector(`.mes[data-k="${mesInicial()}"]`)));
}

// ---------- Paneles plegables bajo el calendario: Mis días libres y Mis notas ----------
function pintarExtrasCal() {
  const cont = $('#cal-extras');
  if (!cont) return;
  const abiertos = new Set([...cont.querySelectorAll('details[open]')].map((x) => x.id));
  cont.innerHTML = '';
  const p = perfil();
  if (p?.tipo === 'relevos') cont.append(...[panelSolicitudes(), panelDiasLibres(p.relevo), VB.panelBajas(refrescarCal, p)].filter(Boolean));
  if (p?.tipo === 'oficina') cont.append(...[panelSolicitudes(), ...VO.panelesOficina(refrescarCal), VB.panelBajas(refrescarCal, p)].filter(Boolean));
  if (p?.tipo === 'eventual') cont.append(...[panelTurnos(), ...VE.panelesEventual(refrescarCal)].filter(Boolean));
  cont.append(panelNotas());
  abiertos.forEach((id) => { const d = document.getElementById(id); if (d) d.open = true; });
}

function panelDiasLibres(r) {
  const anio = D.ANIOS.includes(D.hoy().getFullYear()) ? D.hoy().getFullYear() : D.ANIOS[0];
  const suyo = (k) => relevoEn(perfil(), k);
  const x = P.diasLibresAnio(r, anio, suyo);
  const pct = x.total ? Math.min(100, (x.usados / x.total) * 100) : 0;
  const todos = Object.entries(P.cambios()).filter(([k, c]) => c.relevo === suyo(k) && k.startsWith(String(anio))).sort(([a], [b]) => a.localeCompare(b));
  const det = h(`<details class="grupo" id="g-libres" data-id="rel-libres">
    <summary><span class="ico">${IC.libre}</span><span><b>Mis días libres</b><small>Te quedan <strong>${P.fmtNum(x.quedan)}</strong> de ${P.fmtNum(x.total)} · ${anio}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <div class="progreso"><span style="width:${pct}%"></span></div>
      <div class="lista-cambios">${todos.length ? todos.map(([k, c]) => {
        const f = D.deIso(k);
        return `<div class="cambio-item"><span class="ci-ico m-${c.tipo}">${IC[c.tipo === 'salida' ? 'salida' : c.tipo]}</span>
          <span class="fila-texto"><b>${cap1(D.fechaLarga(f))}</b><small>${P.TIPOS_CAMBIO[c.tipo].nombre}${c.tipo === 'cambio' ? ' a ' + D.NOMBRE_TURNO[c.turno].toLowerCase() : ''}${c.nota ? ' · ' + esc(c.nota) : ''}</small></span>
          <button class="icono-btn" data-quitar="${k}" aria-label="Quitar">${IC.basura}</button></div>`;
      }).join('') : '<div class="grupo-vacio">Aún no has marcado ningún cambio.</div>'}</div>
    </div></details>`);
  det.onclick = (e) => {
    const b = e.target.closest('[data-quitar]'); if (!b) return;
    if (SO.activa() && P.cambios()[b.dataset.quitar]?.sol) { toast('Lo concedido se anula desde «Mis solicitudes»'); return; }
    P.guardarCambio(r, D.deIso(b.dataset.quitar), null);
    vibrar(); toast('Cambio quitado'); pintarMeses(); pintarExtrasCal();
  };
  return det;
}

function panelNotas() {
  const ns = P.notas();
  const det = h(`<details class="grupo" id="g-notas" data-id="cal-notas">
    <summary><span class="ico">${IC.nota}</span><span><b>Mis notas</b><small>${ns.length ? ns.length + (ns.length === 1 ? ' nota' : ' notas') : 'Apuntes y recordatorios'}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <button class="boton secundario pequeno" id="nota-nueva">${IC.mas} Nueva nota</button>
      <div class="notas"></div>
    </div></details>`);
  const lista = $('.notas', det);
  ns.forEach((n) => lista.append(tarjetaNota(n)));
  $('#nota-nueva', det).onclick = () => {
    const n = { id: P.nuevaIdNota(), fecha: '', texto: '' };
    const t = tarjetaNota(n, true);
    lista.prepend(t);
    $('textarea', t).focus();
  };
  return det;
}

function tarjetaNota(n, nueva = false) {
  const anios = D.ANIOS;
  const t = h(`<div class="nota${nueva ? ' nueva' : ''}">
    <div class="nota-cab"><input type="date" class="nota-fecha" value="${n.fecha || ''}" min="${anios[0]}-01-01" max="${anios[anios.length - 1]}-12-31" aria-label="Fecha (opcional)">
      ${n.fecha ? '' : '<span class="nota-sinfecha">Sin fecha</span>'}</div>
    <textarea rows="2" maxlength="${LIMITES.nota}" placeholder="Escribe tu nota…">${esc(n.texto || '')}</textarea>
    <div class="nota-acciones">
      <button class="mini principal" data-a="guardar" ${nueva ? '' : 'disabled'}>${nueva ? 'Guardar' : IC.check + ' Guardada'}</button>
      <button class="mini" data-a="borrar">${IC.basura} Borrar</button></div></div>`);
  const g = $('[data-a="guardar"]', t), fecha = $('.nota-fecha', t), txt = $('textarea', t);
  const sucio = () => { g.disabled = false; g.innerHTML = 'Guardar'; const s = $('.nota-sinfecha', t); if (s) s.hidden = !!fecha.value; };
  txt.oninput = () => { sucio(); txt.style.height = 'auto'; txt.style.height = txt.scrollHeight + 'px'; };
  fecha.onchange = sucio;
  g.onclick = () => {
    if (!txt.value.trim()) { toast('Escribe algo en la nota'); return; }
    if (!P.guardarNota({ id: n.id, fecha: fecha.value, texto: txt.value.trim() })) { toast(`Máximo ${LIMITES.notas} notas: borra alguna`); return; }
    n.fecha = fecha.value;
    t.classList.remove('nueva');
    g.disabled = true; g.innerHTML = IC.check + ' Guardada';
    vibrar(); toast('Nota guardada');
    pintarMeses();
    $('#g-notas small').textContent = `${P.notas().length} ${P.notas().length === 1 ? 'nota' : 'notas'}`;
  };
  $('[data-a="borrar"]', t).onclick = () => {
    P.borrarNota(n.id);
    t.classList.add('saliendo');
    setTimeout(() => { t.remove(); pintarMeses(); const k = P.notas().length; $('#g-notas small').textContent = k ? `${k} ${k === 1 ? 'nota' : 'notas'}` : 'Apuntes y recordatorios'; }, 280);
    vibrar(); toast('Nota borrada');
  };
  requestAnimationFrame(() => { txt.style.height = 'auto'; txt.style.height = Math.max(txt.scrollHeight, 40) + 'px'; });
  return t;
}

/** Ha llegado algo nuevo del servidor: se repinta solo lo que depende de ello (sin borrar lo que se esté escribiendo) */
function alCambiarSolicitudes() {
  const panel = $('#panel-calendario');
  if ($('#cal-contenido')) {
    const y = panel.scrollTop;
    pintarMeses();
    const p = perfil();
    const eventual = p?.tipo === 'eventual' ? VE.panelesEventual(refrescarCal) : [];
    for (const [id, nuevo] of [['g-solicitudes', () => (p?.tipo === 'relevos' ? panelSolicitudes() : null)], ['g-libres', () => (p?.tipo === 'relevos' ? panelDiasLibres(p.relevo) : null)],
      ['g-turnos', () => (p?.tipo === 'eventual' ? panelTurnos() : null)], ['g-contador', () => eventual[0]], ['g-proximos', () => eventual[1]]]) {
      const viejo = document.getElementById(id), n = nuevo();
      if (n && viejo) { n.open = viejo.open || n.open; viejo.replaceWith(n); }
      else if (n) $('#cal-extras')?.prepend(n); // aún no estaba: el alta se acaba de aprobar
    }
    requestAnimationFrame(() => requestAnimationFrame(() => { panel.scrollTop = y; }));
  }
  if (PANELES[actual] === 'equipo') { const e = $('#panel-equipo'), y = e.scrollTop; pintarEquipo(); e.scrollTop = y; }
  const [aviso, ...resto] = SO.recogerAvisos();
  if (aviso) toast(resto.length ? `${aviso} (y ${resto.length} más)` : aviso);
}

// ---------- Aviso de notas al abrir la app ----------
function mostrarAvisos() {
  const av = P.avisosPendientes();
  if (!av.length) return;
  const b = h(`<div class="aviso" role="status"><span class="aviso-ico">${IC.nota}</span>
    <div class="aviso-texto">${av.map((x) => `<div><b>${x.cuando}:</b> ${esc(x.texto.split('\n')[0])}</div>`).join('')}</div>
    <button class="aviso-cerrar" aria-label="Cerrar">✕</button></div>`);
  $('.aviso-cerrar', b).onclick = () => { P.marcarVistas(av.map((x) => x.id)); b.classList.add('saliendo'); setTimeout(() => b.remove(), 300); };
  b.onclick = (e) => { if (e.target.closest('.aviso-cerrar')) return; irA(0); setTimeout(() => { const d = document.getElementById('g-notas'); if (d) { d.open = true; bajarA(d); } }, 450); };
  document.body.append(b);
  vibrar(20);
}

// ---------- Detalle de un día ----------
function detalleDia(f) {
  const fest = D.festivo(f);
  const p = perfil();
  const mio = p?.tipo === 'relevos' ? relevoEn(p, D.iso(f)) : null;
  const oficial = mio ? D.turno(mio, f) : null;
  const c = mio ? P.cambio(mio, f) : null;
  const plus = D.diaPlus(f);
  const cont = h(`<div class="detalle"><h3>${cap1(D.fechaLarga(f))}</h3>
    <div class="sub">${fest ? D.TIPO_FESTIVO[fest] : plus ? 'Fin de semana' : f.getFullYear()}</div>
    ${mio ? '' : '<div class="seccion-titulo titulo-relevos">Turnos de los relevos</div>'}
    <div class="relevos-dia" data-id="dia-relevos">${D.RELEVOS.map((r) => {
      const t = r === mio ? P.turnoReal(r, f) : D.turno(r, f);
      const hr = D.trabaja(t) ? D.horario(t, f.getFullYear()).join('–') : '';
      return `<div class="fila${r === mio ? ' mia' : ''}"><span class="fila-izq"><span class="badge-relevo">${r}</span>${r === mio ? '<span class="sub">Tú</span>' : ''}</span>
        <span class="fila-der">${hr ? `<small>${esc(hr)}</small>` : ''}<span class="pildora turno ${t}">${D.NOMBRE_TURNO[t]}</span></span></div>`;
    }).join('')}</div></div>`);

  if (p?.tipo === 'oficina') $('.sub', cont).after(VO.seccionDia(f, refrescarCal));
  if (p?.tipo === 'oficina') $('[data-id="dia-mio"]', cont).after(VB.seccionBajaDia(f, refrescarCal, p));
  if (p?.tipo === 'oficina') {
    const pedir = seccionPedir(f, O.laborable(f) && !O.esVacacion(f) && !B.enBaja(f), () => { pintarMeses(); pintarExtrasCal(); detalleDia(f); }, 'Pedir día');
    if (pedir) $('[data-id="dia-mio"]', cont).after(pedir);
  }
  if (p?.tipo === 'eventual') {
    $('.sub', cont).after(VE.seccionDia(f, refrescarCal, p));
    const mando = seccionTurno(f, () => { pintarMeses(); pintarExtrasCal(); detalleDia(f); });
    if (mando) $('.sub', cont).after(mando);
  }
  if (mio && oficial) {
    const pedir = seccionPedir(f, D.trabaja(oficial), () => { pintarMeses(); pintarExtrasCal(); detalleDia(f); });
    if (pedir) cont.append(pedir);
    const caja = h(`<div class="mis-cambios"><div class="seccion-titulo">${pedir ? 'Apuntar solo en mi calendario' : 'Mis cambios este día'}</div>
      ${c ? `<div class="cambio-actual"><span class="ci-ico m-${c.tipo}">${IC[c.tipo]}</span><span class="fila-texto"><b>${P.TIPOS_CAMBIO[c.tipo].nombre}${c.tipo === 'cambio' ? ': ' + D.NOMBRE_TURNO[c.turno].toLowerCase() : ''}</b><small>Turno oficial: ${D.NOMBRE_TURNO[oficial].toLowerCase()}${c.nota ? ' · ' + esc(c.nota) : ''}</small></span>${c.sol && SO.activa() ? '' : '<button class="mini" data-q>Quitar</button>'}</div>` : ''}
      <div class="opciones-cambio">${Object.entries(P.TIPOS_CAMBIO).map(([k, v]) => `<button class="opcion${c?.tipo === k ? ' on' : ''}" data-t="${k}"><span class="ci-ico m-${k}">${IC[k]}</span><b>${v.nombre}</b><small>${v.desc}</small></button>`).join('')}</div>
      <div class="form-cambio" hidden>
        <div class="seccion-titulo">Nuevo turno</div>
        <div class="selector-turno">${['M', 'T', 'N', 'L'].map((t) => `<button data-n="${t}" class="turno ${t}${(c?.turno || '') === t ? ' on' : ''}">${D.NOMBRE_TURNO[t]}</button>`).join('')}</div>
        <p class="aviso-norma">Convenio, art. 31: el cambio de turno entre compañeros necesita la conformidad por escrito de ambos y del mando. El sueldo lo cobra el titular del turno y los pluses (nocturnidad, sábados, domingos y festivos) quien lo trabaja.</p>
        <input class="campo" id="cambio-nota" maxlength="${LIMITES.texto}" placeholder="Nota (opcional), p. ej.: con José" value="${esc(c?.nota || '')}">
        <button class="boton" id="cambio-ok">Guardar cambio</button></div></div>`);
    cont.append(caja);
    if (D.trabaja(oficial)) cont.append(VB.seccionBajaDia(f, refrescarCal, p));
    const rehacer = (msg) => { vibrar(); cerrarHoja(); toast(msg); pintarMeses(); pintarExtrasCal(); };
    // se mira en el momento de tocar: la respuesta del mando puede haber llegado con la ventana abierta
    const concedido = () => !!SO.activa() && !!P.cambio(mio, f)?.sol;
    $('[data-q]', caja)?.addEventListener('click', () => { if (concedido()) { rehacer('Ese día ya lo tienes concedido'); return; } P.guardarCambio(mio, f, null); rehacer('Cambio quitado'); });
    $('.opciones-cambio', caja).onclick = (e) => {
      const b = e.target.closest('.opcion'); if (!b) return;
      const tipo = b.dataset.t;
      if (concedido()) { toast('Ese día ya lo tienes concedido: anúlalo arriba'); return; }
      if (tipo === 'cambio') { $('.form-cambio', caja).hidden = false; const fc = $('.form-cambio', caja), hj = $('#hoja'); setTimeout(() => hj.scrollTo({ top: hj.scrollHeight, behavior: comportamiento() }), 50); return; }
      if (!D.trabaja(oficial)) { toast('Ese día no tienes turno'); return; }
      const anio = f.getFullYear();
      const lib = P.diasLibresAnio(p.relevo, anio, (k) => relevoEn(p, k));
      const yaUsado = c?.tipo === 'libre' ? 1 : c?.tipo === 'medio' ? 0.5 : 0;
      const coste = tipo === 'libre' ? 1 : tipo === 'medio' ? 0.5 : 0;
      if (coste && lib.quedan + yaUsado < coste) { toast(lib.quedan + yaUsado > 0 ? `Solo te queda ${P.fmtNum(lib.quedan + yaUsado)} día` : 'No te quedan días libres este año'); return; }
      if (tipo === 'salida' && c?.tipo !== 'salida' && P.salidasMes((k) => relevoEn(p, k), anio, f.getMonth()) >= P.MAX_SALIDAS) { toast('Ya tienes 2 salidas este mes'); return; }
      P.guardarCambio(mio, f, { tipo });
      rehacer(`${P.TIPOS_CAMBIO[tipo].nombre} guardado`);
    };
    let nuevo = c?.turno || null;
    $('.selector-turno', caja).onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      nuevo = b.dataset.n; caja.querySelectorAll('.selector-turno button').forEach((x) => x.classList.toggle('on', x === b)); vibrar(5);
    };
    $('#cambio-ok', caja).onclick = () => {
      if (!nuevo) { toast('Elige el nuevo turno'); return; }
      if (concedido()) { toast('Ese día ya lo tienes concedido: anúlalo arriba'); return; }
      P.guardarCambio(mio, f, { tipo: 'cambio', turno: nuevo, nota: $('#cambio-nota', caja).value.trim() });
      rehacer('Cambio de turno guardado');
    };
  }

  // Notas del día
  const nd = P.notasDia(f);
  const notasBox = h(`<div class="notas-dia"><div class="seccion-titulo">Notas</div>
    ${nd.map((n) => `<div class="nota-linea">${IC.nota}<span>${esc(n.texto)}</span></div>`).join('')}
    <div class="nota-rapida"><input class="campo" maxlength="${LIMITES.nota}" placeholder="Añadir una nota a este día…"><button class="enviar" aria-label="Guardar nota">${IC.mas}</button></div></div>`);
  $('.nota-rapida button', notasBox).onclick = () => {
    const i = $('.nota-rapida input', notasBox);
    if (!i.value.trim()) { i.focus(); return; }
    if (!P.guardarNota({ id: P.nuevaIdNota(), fecha: D.iso(f), texto: i.value.trim() })) { toast(`Máximo ${LIMITES.notas} notas: borra alguna`); return; }
    vibrar(); toast('Nota guardada'); pintarMeses(); pintarExtrasCal(); detalleDia(f);
  };
  cont.append(notasBox);
  abrirHoja(cont);
}

// ================= Agente =================
const ICONO_AGENTE = '<svg viewBox="0 0 24 24"><path d="M20 12.5a7.5 7.5 0 0 1-11.2 6.5L4 20.5l1.6-4.3A7.5 7.5 0 1 1 20 12.5Z"/><path d="M9 11h6M9 14h4"/></svg>';
function pintarAgente() {
  const panel = $('#panel-agente');
  panel.innerHTML = '';
  const intro = h(`<div class="agente-intro"><span class="agente-avatar">${ICONO_AGENTE}</span>
      <span><b>Agente</b><small>Pregunta con tus palabras: calendario, tus días o cómo usar la app.</small></span></div>`);
  const chat = h('<div class="chat" id="chat"></div>');
  const entrada = h(`<form class="entrada no-swipe" autocomplete="off" data-id="ag-entrada">
      <input class="campo" id="pregunta" placeholder="Escribe tu pregunta…" enterkeyhint="send">
      <button class="enviar" aria-label="Enviar"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
    </form>`);
  panel.append(intro, chat, entrada);
  const p = perfil();
  const intros = { relevos: 'Pregúntame por tus turnos, libres, vacaciones, festivos o quién trabaja cada día.', oficina: 'Pregúntame por tus vacaciones, tus horas extra, los turnos de los relevos o cómo usar la app.', eventual: 'Pregúntame cuántos días, noches o festivos llevas, cuándo trabajas o qué turno hace cada relevo.' };
  burbujaBot({ texto: `Hola${p?.nombre ? ', ' + p.nombre.split(' ')[0] : ''} 👋 ${intros[p?.tipo] || intros.relevos} Por ejemplo:`, sugerencias: sugerencias().slice(0, 4) }, false);
  $('.sugerencias', chat)?.setAttribute('data-id', 'ag-sugerencias');
  entrada.onsubmit = (e) => {
    e.preventDefault();
    const q = $('#pregunta').value.trim(); if (!q) return;
    $('#pregunta').value = '';
    preguntar(q);
  };
}
function burbujaBot(r, animar = true) {
  const chat = $('#chat');
  const b = h(`<div class="burbuja bot"></div>`);
  b.append(document.createTextNode(r.texto));
  if (r.items?.length) b.append(h(`<div class="pildoras">${r.items.map((i) => `<span class="pildora turno ${i.turno}">${esc(i.etiqueta)}</span>`).join('')}</div>`));
  chat.append(b);
  if (r.paraMejorar) {
    const e = h('<div class="sugerencias"><button class="sugerencia">Enviar mi pregunta para mejorar el agente</button></div>');
    // solo el botón envía (no el hueco de al lado), y una sola vez
    $('button', e).onclick = (ev) => { ev.currentTarget.disabled = true; enviar('pregunta_no_entendida', perfil(), { texto: r.paraMejorar, pedida: true }); e.replaceChildren(document.createTextNode('Enviada. ¡Gracias!')); };
    chat.append(e);
  }
  if (r.sugerencias) {
    const s = h(`<div class="sugerencias">${r.sugerencias.map((x) => `<button class="sugerencia">${esc(x)}</button>`).join('')}</div>`);
    s.onclick = (e) => { const x = e.target.closest('.sugerencia'); if (x) preguntar(x.textContent); };
    chat.append(s);
  }
  if (animar) $('#panel-agente').scrollTo({ top: 1e6, behavior: comportamiento() });
}
const sugerencias = () => AP.SUGERENCIAS_PERFIL[perfil()?.tipo] || SUGERENCIAS;
/** Lo que el agente necesita para hablar de tu nómina */
/** Un eventual no tiene datos fijos: al agente se le dan los de hoy (escalón del último puesto apuntado) */
function usuarioDe(p) {
  const u = X.usuario();
  if (p?.tipo !== 'eventual') return u;
  const cfg = ER.config(), js = E.jornadas().filter((j) => !j.anulado), ult = js.filter((j) => j.fecha <= D.iso(D.hoy())).pop();
  const t = ER.tramoEn(D.iso(D.hoy()), cfg, js.map((j) => j.fecha));
  const escalon = ult?.escalon || (t ? ER.escalonDe(ult?.nivel ?? null, t.tramo) : null);
  const params = escalon ? [{ desde: '2026-01', escalon, categoria: cfg.categoria, antiguedad: ER.fechaAntiguedad(cfg), tpp: ult?.tpp || 0, puestoId: ult?.puestoId || '' }] : [];
  return { ...u, params };
}
const contextoNomina = (p) => ({ datos: X.datosEconomicos(), usuario: usuarioDe(p), anios: D.ANIOS, ref: D.hoy(), tipo: p?.tipo, calcular: (ym) => calcularConContexto(p, ym, X.usuario(), X.datosEconomicos()) });
/** Datos del móvil que el agente necesita para responder sobre la persona */
const datosAgente = () => ({ cambios: P.cambios(), vacaciones: O.vacaciones(), horas: O.horasExtra(), jornadas: E.jornadas().filter((j) => !j.anulado), bajas: B.bajas() });

/** Palabras que indican que se pregunta por lo que dice el convenio y no por los datos personales */
const NORMATIVA = / (convenio|pagan|paga|pago|recargo|cobr\w*|compens\w*|derecho|corresponden|da el|dan) /;

function preguntar(q) {
  const chat = $('#chat');
  chat.append(h(`<div class="burbuja yo">${esc(q)}</div>`));
  const esc2 = h('<div class="burbuja bot"><span class="escribiendo"><i></i><i></i><i></i></span></div>');
  chat.append(esc2);
  $('#panel-agente').scrollTo({ top: 1e6, behavior: comportamiento() });
  setTimeout(async () => {
    let r = null;
    const p = perfil();
    try {
      const s = CV.sinTildes(q);
      if (/ (articulo|art) \d/.test(` ${s} `)) r = await CV.buscar(q, { forzar: true });
      else r = CV.permisos(s) || AG.contactos(q) || AG.nomina(q, contextoNomina(p)) || (NORMATIVA.test(` ${s} `) && CV.tema(s)) || AP.responderPersonal(q, p, datosAgente()) || CV.tema(s) || responder(q, p) || AP.ayudaFinal(q, p) || await CV.buscar(q, { forzar: CV.pideConvenio(s) });
    } catch (err) { console.error(err); r = null; }
    esc2.remove();
    if (!r) {
      // Nada de lo que escribes sale del móvil por sí solo: la pregunta se envía solo si pulsas el botón
      r = { paraMejorar: String(q).slice(0, LIMITES.texto), texto: `No he entendido bien la pregunta. ${AP.textoAyuda(p)} Prueba con alguna de estas:`, sugerencias: sugerencias().slice(0, 5) };
    }
    burbujaBot(r);
  }, 420);
}

// ================= Documentación =================
// Para añadir documentos: añade una entrada a la categoría que corresponda (o una categoría nueva).
const DOCUMENTACION = [
  { categoria: 'Calendarios', desc: 'Calendarios oficiales de relevos', icono: 'calendario', docs: [
    { titulo: 'Calendario de relevos 2027', desc: 'PDF · Relevos A–E · UGT-FICA', vista: 'docs/calendario_2027_vista.jpg', imagen: 'docs/calendario_2027.jpg', pdf: 'docs/calendario_relevos_2027.pdf' },
  ] },
  { categoria: 'Convenio colectivo', desc: 'IX Convenio de Global Steel Wire', icono: 'convenio', docs: [
    { titulo: 'IX Convenio colectivo de Global Steel Wire', desc: 'PDF · BOC 30-01-2025 · 65 páginas', vista: 'docs/convenio_vista.jpg', pdf: 'docs/convenio_colectivo_gsw_2024_2026.pdf' },
  ] },
];
/** Documentos publicados después (data/documentos.json) */
let DOCS_PUBLICADOS = [];
async function cargarDocumentos() {
  try {
    const d = await (await fetch('data/documentos.json', { cache: 'no-cache' })).json();
    DOCS_PUBLICADOS = (d.documentos || []).filter((x) => typeof x.titulo === 'string' && /^docs\/[\w.-]+$/.test(x.archivo));
  } catch { DOCS_PUBLICADOS = []; }
}
/** Apartado con los documentos añadidos: los publicados y, en el móvil del administrador, los que aún no lo están */
function panelDocumentosNuevos() {
  const det = h(`<details class="grupo" data-id="doc-nuevos" hidden><summary><span class="ico">${ICO.convenio}</span><span><b>Otros documentos</b><small></small></span>${ICO.flecha}</summary><div class="grupo-cuerpo"></div></details>`);
  const cuerpo = $('.grupo-cuerpo', det);
  const fila = (titulo, sub, href, nombre) => {
    const f = h(`<div class="fila"><span class="fila-texto"><b>${esc(titulo)}</b><small>${esc(sub)}</small></span><a class="chip" target="_blank" rel="noopener">Abrir</a></div>`);
    const a = $('a', f); a.href = href; if (nombre) a.download = nombre;
    return f;
  };
  (async () => {
    let locales = [];
    try { locales = await P.listarDocumentos(); } catch (e) { console.warn(e); }
    for (const d of DOCS_PUBLICADOS) cuerpo.append(fila(d.titulo, 'Documento de la empresa', d.archivo));
    for (const d of locales) {
      const tipo = await P.tipoSeguro(d.archivo);
      if (tipo) cuerpo.append(fila(d.titulo, 'Solo en este móvil (sin publicar)', URL.createObjectURL(new Blob([d.archivo], { type: tipo })), d.nombre));
    }
    const n = DOCS_PUBLICADOS.length + locales.length;
    $('small', det).textContent = `${n} ${n === 1 ? 'documento' : 'documentos'}`;
    det.hidden = !n;
  })();
  return det;
}
function pintarDocumentacion() {
  const panel = $('#panel-documentacion');
  panel.innerHTML = '';
  panel.append(h(`<div class="cabecera-seccion"><h2>Documentación</h2></div>`));
  for (const g of DOCUMENTACION) {
    const n = g.docs.length;
    const det = h(`<details class="grupo" ${g.abierta ? 'open' : ''} data-id="doc-${g.icono === 'calendario' ? 'calendarios' : g.icono}">
        <summary><span class="ico">${ICO[g.icono]}</span><span><b>${esc(g.categoria)}</b><small>${n ? n + (n === 1 ? ' documento' : ' documentos') : esc(g.desc)}</small></span>${ICO.flecha}</summary>
        <div class="grupo-cuerpo"></div></details>`);
    const cuerpo = $('.grupo-cuerpo', det);
    if (!n) cuerpo.append(h('<div class="grupo-vacio">Aún no hay documentos en este apartado.</div>'));
    for (const d of g.docs) {
      const c = h(`<div class="doc">
          <button class="doc-vista" aria-label="Ampliar"><img src="${d.vista}" alt="" loading="lazy"></button>
          <div class="doc-info"><b>${esc(d.titulo)}</b><small>${esc(d.desc)}</small></div>
          <div class="doc-acciones">
            <button class="doc-accion principal" data-a="ver">${ICO.ver} Ver</button>
            <a class="doc-accion" href="${d.pdf}" download target="_blank" rel="noopener">${ICO.pdf} PDF</a>
          </div></div>`);
      const ver = () => (d.imagen ? abrirVisor(d) : window.open(d.pdf, '_blank', 'noopener'));
      $('.doc-vista', c).onclick = ver;
      $('[data-a="ver"]', c).onclick = ver;
      cuerpo.append(c);
    }
    panel.append(det);
  }
  panel.append(panelDocumentosNuevos(), panelNominas());
}
// ---------- Mis nóminas (solo en este móvil) ----------
function panelNominas() {
  const det = h(`<details class="grupo" id="g-nominas" data-id="doc-nominas">
    <summary><span class="ico">${ICO.nomina}</span><span><b>Mis nóminas</b><small>Solo en este móvil</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <div class="aviso-suave">${ICO.candado}<span>Sube el PDF original de tu nómina: la app la guarda solo en este móvil, la lee sola y te dice si los precios coinciden con las tablas. Nadie más puede verla. Si cambias de móvil o borras la app, se pierde: descárgala antes.</span></div>
      <label class="boton pequeno subir">${ICO.subir} Subir nómina<input type="file" class="solo-lectores" accept="application/pdf,image/*"></label>
      <div class="nominas"></div>
    </div></details>`);
  const lista = $('.nominas', det);
  const pintar = async () => {
    let ns = [];
    try { ns = await P.listarNominas(); } catch (e) {
      console.warn(e);
      // no se puede abrir el almacén (otra ventana con la versión antigua): que no parezca que se han perdido
      lista.innerHTML = '<div class="grupo-vacio">No puedo abrir tus nóminas ahora mismo. No se han borrado: cierra las otras ventanas de la app y reintenta.<br><button class="boton pequeno">Reintentar</button></div>';
      $('button', lista).onclick = pintar;
      return;
    }
    $('small', det).textContent = ns.length ? `${ns.length} ${ns.length === 1 ? 'nómina' : 'nóminas'} · solo en este móvil` : 'Solo en este móvil';
    lista.innerHTML = ns.length ? '' : '<div class="grupo-vacio">Aún no has añadido ninguna nómina.</div>';
    for (const n of ns) {
      const [a, m] = n.mes.split('-').map(Number);
      const el = h(`<div class="nomina"><span class="ci-ico">${n.tipo.startsWith('image') ? ICO.ver : ICO.convenio}</span>
        <span class="fila-texto"><b>${cap1(D.MESES[m - 1] || 'mes sin fecha')} ${a || ''}</b><small>${esc(n.nombre)} · ${Math.max(1, Math.round(n.tam / 1024))} KB</small></span>
        <span class="nomina-acc">${n.tipo.startsWith('image') ? '' : `<button class="icono-btn" data-a="revisar" aria-label="Comprobar">${IC.check}</button>`}<button class="icono-btn" data-a="ver" aria-label="Ver">${ICO.ver}</button><button class="icono-btn" data-a="bajar" aria-label="Descargar">${ICO.pdf}</button><button class="icono-btn" data-a="borrar" aria-label="Borrar">${IC.basura}</button></span></div>`);
      el.onclick = async (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        if (b.dataset.a === 'revisar') {
          toast('Leyendo la nómina…');
          try {
            const leida = await leerNomina(n.archivo);
            if (leida) revisarNomina(leida); else toast('No reconozco este PDF como una nómina de la empresa.');
          } catch { toast('No he podido abrir ese archivo.'); }
          return;
        }
        // También los guardados antes: solo se abre si de verdad es un PDF o una foto
        const tipo = await P.tipoSeguro(n.archivo);
        if (!tipo && b.dataset.a === 'ver') { toast('Este archivo no es un PDF ni una foto: no se abre'); return; }
        const url = URL.createObjectURL(new Blob([n.archivo], { type: tipo || 'application/octet-stream' }));
        if (b.dataset.a === 'ver') {
          if (n.tipo.startsWith('image')) abrirVisor({ titulo: `Nómina ${D.MESES[m - 1]} ${a}`, imagen: url });
          else window.open(url, '_blank');
        } else if (b.dataset.a === 'bajar') {
          const l = document.createElement('a'); l.href = url; l.download = n.nombre; document.body.append(l); l.click(); l.remove();
        } else {
          if (b.dataset.confirmar !== 'si') { b.dataset.confirmar = 'si'; b.classList.add('peligro'); toast('Pulsa otra vez para borrar'); setTimeout(() => { b.dataset.confirmar = ''; b.classList.remove('peligro'); }, 3000); return; }
          await P.borrarNomina(n.id); el.classList.add('saliendo'); vibrar(); toast('Nómina borrada'); setTimeout(pintar, 280);
        }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      };
      lista.append(el);
    }
  };
  const guardar = async (file, mes) => {
    const tipo = await P.tipoSeguro(file);
    const bytes = async (b) => new Uint8Array(await b.arrayBuffer());
    let ya = false;
    for (const n of await P.listarNominas()) {
      if (n.mes !== mes || n.tam !== file.size) continue;
      const [x, y] = [await bytes(n.archivo), await bytes(file)];
      if (x.length === y.length && x.every((v, i) => v === y[i])) { ya = true; break; }
    }
    if (!ya) await P.guardarNomina({ id: 'nom' + Date.now(), mes, nombre: file.name, tipo, tam: file.size, creada: Date.now(), archivo: file });
    navigator.storage?.persist?.();
    await pintar();
    return ya;
  };
  const pedirMes = (file) => {
    const hoyD = D.hoy();
    const hoja = h(`<div><h3>¿De qué mes es?</h3><div class="sub">${esc(file.name)}: no he podido leerlo como nómina, así que solo se guarda.</div>
      <input type="month" class="campo" id="doc-nom-mes" value="${hoyD.getFullYear()}-${String(hoyD.getMonth() + 1).padStart(2, '0')}">
      <button class="boton" id="nom-ok" style="margin-top:1rem">Guardar en este móvil</button></div>`);
    abrirHoja(hoja);
    $('#nom-ok').onclick = async () => {
      const mes = $('#doc-nom-mes').value; if (!mes) return;
      try { await guardar(file, mes); cerrarHoja(); vibrar(); toast('Nómina guardada'); } catch (err) { console.error(err); toast('No se ha podido guardar'); }
    };
  };
  $('input[type=file]', det).onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    if (!(await P.tipoSeguro(file))) { toast('Solo se pueden guardar el PDF o una foto de la nómina'); return; }
    let leida = null;
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      toast('Leyendo la nómina…');
      try { leida = await leerNomina(file); } catch (err) { console.warn(err); }
    }
    if (!leida) { pedirMes(file); return; }
    try {
      const ya = await guardar(file, leida.ym);
      vibrar(); toast(ya ? 'Esa nómina ya estaba guardada' : `Nómina de ${X.nombreMes(leida.ym)} guardada`);
      revisarNomina(leida, { guardada: true });
    } catch (err) { console.error(err); toast('No se ha podido guardar'); }
  };
  pintar();
  return det;
}

function abrirVisor(d) {
  const v = h(`<div class="visor"><div class="visor-cab"><b>${esc(d.titulo)}</b><button>Cerrar</button></div>
    <div class="visor-cuerpo"><img src="${d.imagen}" alt="${esc(d.titulo)}"></div></div>`);
  $('button', v).onclick = () => { v.remove(); history.back(); };
  document.body.append(v);
  history.pushState({ visor: true }, '');
  window.addEventListener('popstate', () => v.remove(), { once: true });
}

// ================= Ajustes =================
/** Qué apartados de Ajustes están abiertos (cerrados al entrar; se recuerdan si la sección se repinta) */
const abiertosAj = new Set();
/** Convierte una tarjeta en un apartado desplegable: fuera solo el título, al abrir salen los datos */
function plegable(id, icono, titulo, sub, tarjeta) {
  const d = h(`<details class="grupo ajuste" data-id="${id}" ${abiertosAj.has(id) ? 'open' : ''}>
    <summary><span class="ico">${icono}</span><span><b>${esc(titulo)}</b><small>${esc(sub)}</small></span>${ICO.flecha}</summary><div class="grupo-cuerpo"></div></details>`);
  tarjeta.className = 'grupo-interior';
  tarjeta.removeAttribute('data-id');
  tarjeta.querySelector(':scope > h2')?.remove();
  $('.grupo-cuerpo', d).append(tarjeta);
  d.addEventListener('toggle', () => { if (d.open) abiertosAj.add(id); else abiertosAj.delete(id); });
  return d;
}
const TAMANOS = { pequeno: 0.9, mediano: 1, grande: 1.12 };
function aplicarTamano(t) {
  localStorage.setItem('gsw.texto', t);
  document.documentElement.style.setProperty('--esc', TAMANOS[t] || 1);
}
function pintarAjustes() {
  const p = perfil();
  const tema = localStorage.getItem('gsw.tema') || 'auto';
  const tam = localStorage.getItem('gsw.texto') || 'mediano';
  const panel = $('#panel-ajustes');
  panel.innerHTML = '';
  panel.append(h(`<div class="cabecera-seccion"><h2>Ajustes</h2></div>`));

  const perfilCard = tarjetaPerfil(p);
  const datosCard = tarjetaDatos(p);
  const aparienciaCard = h(`<div class="tarjeta"><h2>Apariencia</h2>
      <div class="fila-texto" style="margin-bottom:.55rem"><b>Tema</b><small>Automático sigue el modo de tu teléfono</small></div>
      <div class="segmentado" id="aj-tema">
        <button data-t="auto" class="${tema === 'auto' ? 'on' : ''}">Automático</button>
        <button data-t="claro" class="${tema === 'claro' ? 'on' : ''}">Claro</button>
        <button data-t="oscuro" class="${tema === 'oscuro' ? 'on' : ''}">Oscuro</button></div>
      <div class="fila-texto" style="margin:1.1rem 0 .55rem"><b>Tamaño del texto</b><small>Afecta a toda la app</small></div>
      <div class="segmentado" id="aj-texto">
        <button data-t="pequeno" class="${tam === 'pequeno' ? 'on' : ''}" style="font-size:.85rem">Pequeño</button>
        <button data-t="mediano" class="${tam === 'mediano' ? 'on' : ''}">Mediano</button>
        <button data-t="grande" class="${tam === 'grande' ? 'on' : ''}" style="font-size:1.08rem">Grande</button></div></div>`);
  const instalada = esInstalada();
  const appCard = h(`<div class="tarjeta"><h2>Aplicación</h2>
      ${instalada ? '' : `<div class="fila"><span class="fila-texto"><b>Instalar en el teléfono</b><small>Ábrela como una app desde tu pantalla de inicio</small></span><button class="chip on" id="aj-instalar">Instalar</button></div>`}
      <div class="fila"><span class="fila-texto"><b>Borrar conversación del agente</b></span><button class="chip" id="aj-borrar">Borrar</button></div>
      <div class="fila"><span class="fila-texto"><b>Buscar actualizaciones</b><small>Versión ${VERSION}</small></span><button class="chip" id="aj-actualizar">Buscar</button></div>
      <div class="fila"><span class="fila-texto"><b>Calendario cargado</b><small>Año ${D.ANIOS.join(', ')}</small></span></div></div>`);
  const sugCard = h(`<div class="tarjeta"><h2>Errores y mejoras de la app</h2>
      <div class="segmentado" id="sug-tipo"><button data-t="sugerencia" class="on">Sugerencia</button><button data-t="error">Error</button></div>
      <textarea class="campo" id="sug-texto" rows="4" placeholder="Escribe aquí…" style="margin-top:.75rem;resize:none"></textarea>
      <button class="boton" id="sug-enviar" style="margin-top:.75rem" disabled>Enviar</button></div>`);
  const version = h(`<p class="version" data-id="aj-version"><img class="logo logo-claro" src="img/logo_azul.png" alt=""><img class="logo logo-oscuro" src="img/logo_blanco.png" alt="">GSW YourZone · versión ${VERSION}</p>`);
  gestoAdmin(version, opcionesAdmin);
  const conCard = tarjetaConexion();
  panel.append(
    ...(conCard ? [plegable('aj-conexion', IC.usuario, 'Conexión', SV.conexion() ? 'Tu móvil y el administrador' : 'Conectar con un código', conCard)] : []),
    plegable('aj-perfil', IC.usuario, 'Mi perfil', [p?.nombre, TIPOS[p?.tipo]?.corto].filter(Boolean).join(' · ') || 'Nombre, zona y puesto', perfilCard),
    tarjetaNominaAjustes(),
    plegable('aj-datos', IC.descargar, 'Mis datos', 'Copia de seguridad en Excel', datosCard),
    plegable('aj-apariencia', IC.sol, 'Apariencia', 'Tema y tamaño del texto', aparienciaCard),
    plegable('aj-sugerencias', IC.nota, 'Errores y mejoras de la app', 'Sobre la aplicación', sugCard),
    plegable('aj-app', IC.estrella, 'Aplicación', `Versión ${VERSION}`, appCard),
    version);
  let sugTipo = 'sugerencia';
  activarSeg($('#sug-tipo', sugCard), (b) => { sugTipo = b.dataset.t; $('#sug-texto', sugCard).placeholder = sugTipo === 'error' ? '¿Qué ha fallado? ¿En qué pantalla?' : 'Escribe aquí…'; });
  const sugTxt = $('#sug-texto', sugCard), sugBtn = $('#sug-enviar', sugCard);
  sugTxt.oninput = () => { sugBtn.disabled = sugTxt.value.trim().length < 3; };
  sugBtn.onclick = () => {
    enviar('sugerencia', perfil(), { subtipo: sugTipo, texto: sugTxt.value.trim() });
    sugTxt.value = ''; sugBtn.disabled = true; vibrar();
    sugBtn.classList.add('enviado'); sugBtn.innerHTML = `${IC.check} ¡Gracias! Enviado`;
    setTimeout(() => { sugBtn.classList.remove('enviado'); sugBtn.textContent = 'Enviar'; }, 2500);
  };

  activarSeg($('#aj-tema', aparienciaCard), (b) => aplicarTema(b.dataset.t));
  activarSeg($('#aj-texto', aparienciaCard), (b) => { aplicarTamano(b.dataset.t); requestAnimationFrame(() => document.querySelectorAll('.segmentado').forEach(seg)); });
  if (!instalada) $('#aj-instalar', appCard).onclick = instalar;
  $('#aj-borrar', appCard).onclick = () => { pintarAgente(); toast('Conversación borrada'); };
  $('#aj-actualizar', appCard).onclick = async () => {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) { await reg.update(); toast(reg.installing || reg.waiting ? 'Descargando la nueva versión…' : 'Ya tienes la última versión'); }
    else toast('Ya tienes la última versión');
  };
}

// ================= Registro y perfil =================
// Adjunto y jefe de relevo se eligen como un tipo más; por dentro son «relevos» con mando
const TIPOS_MANDO = {
  adjunto: { nombre: 'Adjunto (maestro)', desc: 'Mando de tu zona, a relevos. Con la sección «Mi equipo»' },
  jefe: { nombre: 'Jefe de relevo', desc: 'Mando de todo el relevo. Con la sección «Mi equipo»' },
};
const opcionesTipo = (sel, excluir = null) => Object.entries({ ...TIPOS, ...TIPOS_MANDO }).filter(([k]) => k !== excluir && !(excluir === 'relevos' && TIPOS_MANDO[k]))
  .map(([k, t]) => `<button class="opcion-tipo${sel === k ? ' on' : ''}" data-tipo="${k}"><span class="ci-ico">${{ relevos: IC.cambio, oficina: IC.maletin, eventual: IC.mas, adjunto: IC.usuario, jefe: IC.usuario }[k]}</span><span class="fila-texto"><b>${t.nombre}</b><small>${t.desc}</small></span></button>`).join('');
const nombreTipo = (p) => (p?.mando ? Q.ROLES_MANDO[p.mando.rol] : TIPOS[p?.tipo]?.nombre);
const selectorZona = (id, sel) => `<select class="campo" id="${id}"><option value="">Elige tu zona…</option>${ZONAS.map((z) => `<option ${z === sel ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select>`;
// En «Mi perfil»: quien trabaja a relevos puede pasar a mando (o dejarlo) sin perder sus datos
const camposMando = (m) => `<label class="check-fila"><input type="checkbox" class="m-si" ${m ? 'checked' : ''}> Soy adjunto o jefe de relevo (activa «Mi equipo»)</label>
  <div class="m-rol eq-chips" ${m ? '' : 'hidden'}>${Object.entries(Q.ROLES_MANDO).map(([k, n]) => `<button type="button" class="chip${m?.rol === k ? ' on' : ''}" data-rol="${k}" aria-pressed="${m?.rol === k}">${n}</button>`).join('')}</div>
  <p class="ayuda m-aviso" hidden></p>`;
function activarMando(v, zona, alCambiar, actualM = null) {
  let rol = actualM?.rol || null;
  const si = $('.m-si', v), roles = $('.m-rol', v), aviso = $('.m-aviso', v);
  const sinAdjunto = () => rol === 'adjunto' && !Q.ZONAS_ADJUNTO.includes(zona());
  const refrescar = () => {
    roles.hidden = !si.checked;
    aviso.hidden = !(si.checked && sinAdjunto());
    aviso.textContent = `En ${zona() || 'esa zona'} no hay adjunto. Hay en: ${Q.ZONAS_ADJUNTO.join(', ')}.`;
    roles.querySelectorAll('[data-rol]').forEach((x) => { x.classList.toggle('on', x.dataset.rol === rol); x.setAttribute('aria-pressed', x.dataset.rol === rol); });
  };
  si.onchange = () => { refrescar(); alCambiar(); };
  roles.onclick = (e) => { const b = e.target.closest('[data-rol]'); if (!b) return; e.preventDefault(); rol = b.dataset.rol; vibrar(5); refrescar(); alCambiar(); };
  refrescar();
  return { refrescar, valido: () => !si.checked || (!!rol && !sinAdjunto()), leer: () => (si.checked && rol && !sinAdjunto() ? { rol } : null), marcado: () => si.checked };
}
const selectorRelevo = (sel) => `<div class="selector-relevo">${D.RELEVOS.map((r) => `<button data-r="${r}" class="${r === sel ? 'on' : ''}">${r}</button>`).join('')}</div>`;

function pantallaRegistro() {
  let tipo = null, rol = null, relevo = null;
  const v = h(`<div class="bienvenida">
      <img class="logo logo-claro" src="img/logo_azul.png" alt="Celsa Global Steel Wire">
      <img class="logo logo-oscuro" src="img/logo_blanco.png" alt="Celsa Global Steel Wire">
      <div class="cuerpo">
        <h2><span>Bienvenido a</span>GSW YourZone</h2>
        <p>Tu calendario de trabajo, siempre a mano. Para empezar, dinos quién eres.</p>
        <label class="etiqueta" for="r-nombre">Nombre y apellidos</label>
        <input class="campo" id="r-nombre" autocomplete="name" autocapitalize="words" maxlength="${LIMITES.nombre}" placeholder="Ej.: Juan García López">
        <label class="etiqueta">Tipo de trabajador</label>
        <div class="tipos">${opcionesTipo(null)}</div>
        <div class="r-relevo" hidden><label class="etiqueta">Tu relevo</label>${selectorRelevo(null)}</div>
        <label class="etiqueta" for="r-zona">Zona de trabajo <small class="r-zona-ev" hidden>(donde sueles estar)</small></label>
        ${selectorZona('r-zona', '')}
        <div class="r-fijo"><label class="etiqueta">Tus datos de nómina <small>(opcional, se piden una sola vez)</small></label>
        <div id="r-eco"></div></div>
        <div class="r-eventual" hidden><label class="etiqueta" for="r-inicio">¿Cuándo empezaste en la fábrica? <small>(opcional)</small></label>
        <input type="date" class="campo" id="r-inicio" min="1970-01-01">
        <p class="ayuda">El puesto y el escalón los apuntas en cada día que trabajes. Si has tenido varios contratos, ponlos luego en «Mi nómina».</p></div>
        ${SV.hayServidor() ? `<label class="etiqueta" for="r-codigo">Código de invitación <small>(si te lo han dado)</small></label>
        <input class="campo" id="r-codigo" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false">
        <p class="ayuda">${AVISO_CONEXION} Tus nóminas y notas no salen del móvil.</p>` : ''}
      </div>
      <div class="pie"><button class="boton" id="r-ok" disabled>Empezar</button></div>
    </div>`);
  const ok = $('#r-ok', v), nombre = $('#r-nombre', v), zona = $('#r-zona', v);
  const eco = X.datosEconomicos() ? camposEconomicos({ tipo: null, zona: '', mostrarAnt: true }) : null;
  if (eco) $('#r-eco', v).append(eco.el); else $('.r-fijo', v).remove();
  $('#r-inicio', v).max = D.iso(D.hoy());
  const validar = () => { ok.disabled = !(nombre.value.trim().split(/\s+/).length >= 2 && tipo && zona.value && (tipo !== 'relevos' || relevo)); };
  nombre.oninput = validar; zona.onchange = () => { eco?.setZona(zona.value); validar(); };
  // un adjunto solo puede ser de una zona con adjunto: solo salen esas
  const zonasDe = () => {
    const lista = rol === 'adjunto' ? Q.ZONAS_ADJUNTO : ZONAS, antes = zona.value;
    zona.innerHTML = `<option value="">Elige tu zona…</option>${lista.map((z) => `<option>${esc(z)}</option>`).join('')}`;
    zona.value = lista.includes(antes) ? antes : '';
    if (zona.value !== antes) eco?.setZona(zona.value);
  };
  $('.tipos', v).onclick = (e) => {
    const b = e.target.closest('[data-tipo]'); if (!b) return;
    rol = TIPOS_MANDO[b.dataset.tipo] ? b.dataset.tipo : null;
    tipo = rol ? 'relevos' : b.dataset.tipo; vibrar(5);
    v.querySelectorAll('.opcion-tipo').forEach((x) => x.classList.toggle('on', x === b));
    eco?.setTipo(tipo);
    $('.r-relevo', v).hidden = tipo !== 'relevos';
    zonasDe();
    // el eventual no tiene puesto ni escalón fijos: solo se le pregunta cuándo empezó
    if ($('.r-fijo', v)) $('.r-fijo', v).hidden = tipo === 'eventual';
    $('.r-eventual', v).hidden = tipo !== 'eventual';
    $('.r-zona-ev', v).hidden = tipo !== 'eventual';
    validar();
  };
  $('.selector-relevo', v).onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    relevo = b.dataset.r;
    v.querySelectorAll('.selector-relevo button').forEach((x) => x.classList.toggle('on', x === b));
    validar();
  };
  ok.onclick = () => {
    const lec = eco && tipo !== 'eventual' ? eco.leer() : { puestoNombre: '', entrada: null };
    const inicio = tipo === 'eventual' ? $('#r-inicio', v).value : '';
    try { guardarPerfil({ nombre: nombre.value, tipo, zona: zona.value, relevo: tipo === 'relevos' ? relevo : null, puesto: lec.puestoNombre, mando: rol ? { rol } : null }); } catch { toast('Revisa los datos'); return; }
    C.borrarDatosTipo(); // un registro nuevo nunca tiene datos de trabajo
    let eco0 = lec.entrada ? X.ponerDato(null, 'params', lec.entrada) : null; // datos de nómina nuevos (o vacíos)
    if (lec.delMes) eco0 = X.ponerDato(eco0, 'params', lec.delMes);
    if (lec.irpf) eco0 = X.ponerDato(eco0, 'irpf', lec.irpf);
    X.guardarUsuario(eco0);
    if (inicio && inicio <= D.iso(D.hoy())) ER.guardarConfig({ contratos: [{ desde: inicio, hasta: '' }] });
    const codigo = $('#r-codigo', v)?.value.trim();
    // si el código falla, la app queda igual de útil y se puede volver a probar en Ajustes
    if (codigo) SV.conectar(codigo).then(() => toast('Conectado. Falta que te aprueben.'), (err) => toast(`${err.message}. Puedes repetirlo en Ajustes.`)).finally(pintarAjustes);
    v.style.transition = 'opacity .3s'; v.style.opacity = 0;
    setTimeout(() => v.remove(), 300);
    empezarDeCero(esInstalada() ? null : () => setTimeout(ofrecerInstalacion, 500));
    toast(`¡Hola, ${perfil().nombre.split(' ')[0]}!`);
  };
  document.body.append(v);
}

/** Tras registrarse o cambiar de tipo: calendario desde cero y ayuda de bienvenida */
function empezarDeCero(despues = null) {
  estadoCal.relevo = null; estadoCal.modo = 'mio'; localStorage.setItem('gsw2.modoCal', 'mio');
  R.repetirTodo();
  pintarTodo();
  irA(0, false);
  setTimeout(() => {
    R.lanzar('inicio', () => R.lanzarSeccion('calendario'));
    if (despues) R.alTerminar(despues);
  }, 450);
}

function tarjetaPerfil(p) {
  const fila = (t, v, extra = '') => `<div class="fila"><span class="fila-texto"><b>${esc(v || '—')}</b><small>${t}</small></span>${extra}</div>`;
  const hz = p?.historialZonas || [];
  const card = h(`<div class="tarjeta" data-id="aj-perfil"><h2>Mi perfil</h2>
      ${fila('Nombre y apellidos', p?.nombre, '<button class="chip" id="editar-nombre">Editar</button>')}
      ${fila('Tipo de trabajador', nombreTipo(p))}
      ${p?.tipo === 'relevos' ? fila('Relevo', p.relevo ? 'Relevo ' + p.relevo : '') : ''}
      ${fila('Zona' + (hz.length > 1 ? ` · desde el ${D.fechaCorta(D.deIso(hz[hz.length - 1].desde))}` : ''), p?.zona)}
      ${p?.tipo === 'eventual' ? '' : fila('Puesto', p?.puesto || 'Sin indicar')}
      ${p?.tipo === 'oficina' ? fila('Horario de oficina', (p.horario ? O.HORARIOS_NOMBRE[p.horario] : 'Según tu zona (' + O.HORARIOS_NOMBRE[O.grupoHorario(p)] + ')'), '<button class="chip" id="editar-horario">Cambiar</button>') : ''}
      <details class="cambio-puesto" data-id="aj-cambio">
        <summary><span><b>Cambio de puesto</b><small>Relevo, puesto, zona o tipo de trabajador</small></span>${ICO.flecha}</summary>
        <div class="opciones-lista">
          ${p?.tipo === 'relevos' ? `<button class="fila-boton" data-a="relevo">${IC.cambio}<span class="fila-texto"><b>Cambiar de relevo</b><small>Tus datos se mantienen</small></span></button>` : ''}
          ${p?.tipo === 'relevos' ? `<button class="fila-boton" data-a="mando">${IC.usuario}<span class="fila-texto"><b>Adjunto o jefe de relevo</b><small>Activa o quita «Mi equipo»</small></span></button>` : ''}
          <button class="fila-boton" data-a="zona">${IC.maletin}<span class="fila-texto"><b>${p?.tipo === 'eventual' ? 'Cambiar de zona habitual' : 'Cambiar de puesto o zona'}</b><small>${p?.tipo === 'eventual' ? 'El puesto de cada día se pone al apuntarlo' : 'Tus datos se mantienen'}</small></span></button>
          <button class="fila-boton" data-a="tipo">${IC.usuario}<span class="fila-texto"><b>Cambiar tipo de trabajador</b><small>Relevos, oficina, eventual, adjunto o jefe. Empiezas de cero</small></span></button>
        </div></details></div>`);
  $('#editar-nombre', card).onclick = hojaNombre;
  if ($('#editar-horario', card)) $('#editar-horario', card).onclick = hojaHorario;
  $('.opciones-lista', card).onclick = (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    ({ relevo: hojaRelevo, mando: hojaMando, zona: hojaZona, tipo: hojaTipo })[b.dataset.a]();
  };
  return card;
}

function tarjetaDatos(p) {
  const card = h(`<div class="tarjeta" data-id="aj-datos"><h2>Mis datos</h2>
      <div class="dos-botones"><button class="boton secundario pequeno" id="aj-descargar">${IC.descargar} Descargar</button>
      <label class="boton secundario pequeno subir">${IC.cargar} Cargar<input type="file" class="solo-lectores" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label></div></div>`);
  $('#aj-descargar', card).onclick = () => descargarCopia();
  $('input[type=file]', card).onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try { hojaCargar(await C.leerCopia(file)); } catch (err) { toast(err.message || 'No se ha podido leer el archivo'); }
  };
  return card;
}

function descargarCopia() {
  const p = perfil(); if (!p) return;
  try { C.descargar(C.crearCopia(p), C.nombreArchivo(p)); localStorage.setItem('gsw2.ultimaCopia', String(Date.now())); vibrar(); toast('Copia descargada'); return true; } catch (err) { console.error(err); toast(err.message || 'No se ha podido crear el Excel'); return false; }
}

function hojaNombre() {
  const p = perfil();
  const v = h(`<div class="form-hoja"><h3>Tu nombre</h3><input class="campo" id="n-nombre" maxlength="${LIMITES.nombre}" autocapitalize="words" value="${esc(p.nombre)}"><button class="boton" id="n-ok">Guardar</button></div>`);
  $('#n-ok', v).onclick = () => {
    const n = $('#n-nombre', v).value.trim();
    if (n.split(/\s+/).length < 2) { toast('Escribe nombre y apellidos'); return; }
    guardarPerfil({ ...perfil(), nombre: n }); cerrarHoja(); pintarAjustes(); pintarAgente(); toast('Nombre guardado');
  };
  abrirHoja(v);
}

function hojaHorario() {
  const p = perfil();
  const op = [['', 'Automático según tu zona', `Zona «${p.zona}»: ${O.HORARIOS_NOMBRE[O.grupoHorario({ ...p, horario: null })]}`], ['fabrica', O.HORARIOS_NOMBRE.fabrica, 'Partida de 8:00 a 13:30 y de 14:30 a 17:00'], ['generales', O.HORARIOS_NOMBRE.generales, 'Partida de 8:00 a 13:30 y de 15:30 a 18:00']];
  const v = h(`<div class="form-hoja"><h3>Horario de oficina</h3><div class="sub">Con verano y agosto automáticos (convenio, art. 29). Es informativo: si tu horario real es otro, consulta con tu responsable.</div>
    <div class="opciones-lista">${op.map(([k, n, d]) => `<button class="fila-boton${(p.horario || '') === k ? ' on' : ''}" data-k="${k}"><span class="fila-texto"><b>${esc(n)}</b><small>${esc(d)}</small></span></button>`).join('')}</div></div>`);
  v.onclick = (e) => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    guardarPerfil({ ...perfil(), horario: b.dataset.k || null });
    cerrarHoja(); vibrar(); toast('Horario guardado'); pintarAjustes(); pintarCalendario();
  };
  abrirHoja(v);
}

function hojaRelevo() {
  const p = perfil();
  const v = h(`<div class="form-hoja"><h3>Cambiar de relevo</h3><div class="sub">Tus cambios de días ya guardados se mantienen. Los meses anteriores a la fecha se siguen calculando con tu relevo de antes.</div>
    <label><span class="etiqueta-mini">Desde qué día</span><input type="date" class="campo" id="r-desde" value="${D.iso(D.hoy())}"></label>
    <label class="check-fila"><input type="checkbox" id="r-error"> Me equivoqué al elegirlo: siempre he estado en el nuevo</label>
    <span class="etiqueta-mini">Tu relevo nuevo</span>${selectorRelevo(p.relevo)}</div>`);
  $('.selector-relevo', v).onclick = (e) => {
    const b = e.target.closest('button'); if (!b || b.dataset.r === p.relevo) return;
    const desde = $('#r-error', v).checked ? '' : $('#r-desde', v).value;
    if (!desde && !$('#r-error', v).checked) { toast('Pon desde qué día'); return; }
    guardarPerfil({ ...perfil(), relevo: b.dataset.r, historialRelevos: historialTrasCambio(perfil(), b.dataset.r, desde) });
    estadoCal.relevo = null; cerrarHoja(); vibrar(); pintarCalendario(); pintarAjustes();
    toast(`Ahora estás en el relevo ${b.dataset.r}`);
  };
  abrirHoja(v);
}

function hojaMando() {
  const p = perfil();
  const v = h(`<div class="form-hoja"><h3>Adjunto o jefe de relevo</h3><div class="sub">Añade la sección «Mi equipo». El resto de tu app no cambia.</div>
    ${camposMando(p.mando)}<button class="boton" id="m-ok">Guardar</button></div>`);
  const mando = activarMando(v, () => p.zona, () => { $('#m-ok', v).disabled = !mando.valido(); }, p.mando);
  $('#m-ok', v).disabled = !mando.valido();
  $('#m-ok', v).onclick = () => {
    guardarPerfil({ ...perfil(), mando: mando.leer() });
    cerrarHoja(); vibrar(); mostrarPestanaEquipo(); pintarAjustes(); pintarEquipo();
    toast(perfil().mando ? 'Ya tienes «Mi equipo» en el menú' : 'Guardado');
  };
  abrirHoja(v);
}

function hojaZona() {
  const p = perfil();
  const hoy = D.hoy(), ahora = X.ymDe(hoy.getFullYear(), hoy.getMonth());
  const desde = ahora < '2026-01' ? '2026-01' : ahora;
  const base = X.vigente(X.usuario().params, desde) || {};
  const v = h(`<div class="form-hoja"><h3>${p.tipo === 'eventual' ? 'Cambiar de zona habitual' : 'Cambiar de puesto o zona'}</h3>
    <div class="sub">${p.tipo === 'eventual' ? 'Es la zona que sale por defecto al apuntar un día. Tus días se conservan.' : 'El resto de tus datos se mantiene. Los datos de nómina del puesto nuevo valdrán desde este mes.'}</div>
    <label><span class="etiqueta-mini">Zona</span>${selectorZona('z-zona', p.zona)}</label>
    <div id="z-eco"></div>
    <button class="boton" id="z-ok">Guardar</button></div>`);
  const eco = p.tipo !== 'eventual' && X.datosEconomicos() ? camposEconomicos({ tipo: p.tipo, zona: p.zona, base, mostrarAnt: false, desde, puestoTexto: p.puesto }) : null;
  if (eco) $('#z-eco', v).append(eco.el);
  $('#z-zona', v).onchange = (e) => eco?.setZona(e.target.value);
  $('#z-ok', v).onclick = () => {
    const zona = $('#z-zona', v).value;
    if (!zona) { toast('Elige la zona'); return; }
    const cambiaZona = zona !== p.zona;
    const lec = eco ? eco.leer() : { puestoNombre: p.puesto, entrada: null };
    guardarPerfil({ ...perfil(), zona, puesto: lec.puestoNombre });
    if (lec.entrada) {
      let nuevo = X.ponerDato(X.usuario(), 'params', { ...lec.entrada, antiguedad: base.antiguedad || lec.entrada.antiguedad });
      if (lec.irpf) nuevo = X.ponerDato(nuevo, 'irpf', lec.irpf);
      X.guardarUsuario(nuevo);
    }
    cerrarHoja(); vibrar(); mostrarPestanaEquipo(); pintarAjustes(); pintarNomina(); pintarEquipo();
    if (p.mando && !perfil().mando) { toast('En esa zona no hay adjunto: se ha quitado «Mi equipo»'); return; }
    toast(cambiaZona ? `Zona cambiada a ${zona}` : p.tipo === 'eventual' ? 'Zona guardada' : 'Puesto guardado');
  };
  abrirHoja(v);
}

function hojaTipo() {
  const p = perfil();
  let tipo = null, rol = null, relevo = null, descargada = false;
  const v = h(`<div class="form-hoja"><h3>Cambiar tipo de trabajador</h3>
    <div class="aviso-suave">${IC.descargar}<span>Ahora eres <b>${TIPOS[p.tipo].nombre}</b>. Al cambiar empezarás de cero: ${p.tipo === 'eventual' ? 'no se borra lo que has apuntado' : `se borrarán ${p.tipo === 'relevos' ? 'tus días libres, salidas y cambios de turno' : 'tus vacaciones y horas extra'}`}. Tus notas, tus bajas y tus días y contratos de eventual se conservan. Descarga antes una copia por si la necesitas.</span></div>
    <button class="boton secundario pequeno" id="t-descargar">${IC.descargar} Descargar mis datos (Excel)</button>
    <span class="etiqueta-mini">Nuevo tipo</span>
    <div class="tipos">${opcionesTipo(null, p.tipo)}</div>
    <div class="t-relevo" hidden><span class="etiqueta-mini">Tu relevo</span>${selectorRelevo(null)}</div>
    <button class="boton peligro" id="t-ok" disabled>Cambiar y empezar de cero</button></div>`);
  const ok = $('#t-ok', v);
  const sinAdjunto = () => rol === 'adjunto' && !Q.ZONAS_ADJUNTO.includes(p.zona);
  const validar = () => { ok.disabled = !(tipo && (tipo !== 'relevos' || relevo) && !sinAdjunto()); };
  $('#t-descargar', v).onclick = (e) => { if (descargarCopia()) { descargada = true; e.currentTarget.innerHTML = `${IC.check} Copia descargada`; } };
  $('.tipos', v).onclick = (e) => {
    const b = e.target.closest('[data-tipo]'); if (!b) return;
    rol = TIPOS_MANDO[b.dataset.tipo] ? b.dataset.tipo : null;
    tipo = rol ? 'relevos' : b.dataset.tipo; vibrar(5);
    v.querySelectorAll('.opcion-tipo').forEach((x) => x.classList.toggle('on', x === b));
    $('.t-relevo', v).hidden = tipo !== 'relevos';
    if (sinAdjunto()) toast(`En ${p.zona} no hay adjunto. Cambia primero de zona.`);
    validar();
  };
  $('.selector-relevo', v).onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    relevo = b.dataset.r; v.querySelectorAll('.selector-relevo button').forEach((x) => x.classList.toggle('on', x === b)); validar();
  };
  ok.onclick = () => {
    if (!descargada && ok.dataset.confirmar !== 'si') { ok.dataset.confirmar = 'si'; ok.textContent = 'No has descargado la copia. Pulsa otra vez para seguir'; return; }
    // Primero se guarda el perfil nuevo; solo si sale bien se borran los datos (si algo falla, todo vuelve como estaba)
    try { C.transaccion(() => { guardarPerfil({ ...perfil(), tipo, relevo: tipo === 'relevos' ? relevo : null, mando: rol ? { rol } : null }); C.borrarDatosTipo(['gsw2.bajas', 'gsw2.jornadas', 'gsw2.eventual']); }); } // las bajas y la trayectoria de eventual son de la persona
    catch (err) { console.error(err); toast(err instanceof C.ErrorRecuperacion ? 'No se ha podido cambiar y faltan datos por recuperar: carga tu copia de Excel' : 'No se ha podido cambiar: no se ha borrado nada'); return; }
    cerrarHoja();
    empezarDeCero();
    toast(`Ahora eres ${TIPOS[tipo].nombre}`);
  };
  abrirHoja(v);
}

function hojaCargar(copia) {
  const p = perfil();
  const cambiaTipo = copia.perfil.tipo !== p.tipo;
  const fecha = copia.exportado ? new Date(copia.exportado) : null;
  const v = h(`<div class="form-hoja"><h3>Cargar datos</h3>
    <div class="sub">Copia de <b>${esc(copia.perfil.nombre)}</b> · ${TIPOS[copia.perfil.tipo].nombre} · ${esc(copia.perfil.zona)}${fecha && !isNaN(fecha) ? ` · ${D.fechaCorta(fecha)} ${fecha.getFullYear()}` : ''}</div>
    <div class="aviso-suave">${IC.cargar}<span>Contiene ${esc(C.resumenCopia(copia))}. ${cambiaTipo ? `Tu perfil pasará de <b>${TIPOS[p.tipo].nombre}</b> a <b>${TIPOS[copia.perfil.tipo].nombre}</b> y` : 'Tus datos actuales'} se sustituirán por los de la copia. Las notas y los contactos se suman a los que ya tienes.</span></div>
    <button class="boton" id="c-ok">Cargar datos</button><button class="boton secundario" id="c-no">Cancelar</button></div>`);
  $('#c-no', v).onclick = cerrarHoja;
  $('#c-ok', v).onclick = () => {
    const cp = copia.perfil;
    try { C.transaccion(() => { guardarPerfil({ nombre: perfil().nombre, tipo: cp.tipo, zona: cp.zona, relevo: cp.relevo, puesto: cp.puesto, horario: cp.horario || null, historialZonas: cp.historialZonas, historialRelevos: cp.historialRelevos, mando: cp.mando || null }); C.aplicarCopia(copia); }); }
    catch (err) {
      console.error(err);
      if (err instanceof C.ErrorCopia) toast(err.message);
      else if (err instanceof C.ErrorRecuperacion) toast('No se han podido cargar y faltan datos por recuperar: vuelve a cargar tu copia anterior');
      else toast('No se han podido cargar: tus datos siguen como estaban');
      return;
    }
    cerrarHoja(); vibrar();
    estadoCal.relevo = null;
    pintarTodo();
    toast('Datos cargados');
  };
  abrirHoja(v);
}

function confirmarReinicio() {
  const v = h(`<div class="form-hoja"><h3>Reiniciar la app</h3>
    <div class="aviso-suave">${IC.reiniciar}<span>Se borrará <b>todo</b> lo guardado en este móvil: perfil, días, vacaciones, notas, nóminas y ajustes. Tendrás que registrarte de nuevo. No se puede deshacer.</span></div>
    ${perfil() ? `<button class="boton secundario" id="re-copia">${IC.descargar} Descargar antes mis datos (Excel)</button>` : ''}
    <button class="boton peligro" id="re-ok">Reiniciar ahora</button><button class="boton secundario" id="re-no">Cancelar</button></div>`);
  $('#re-no', v).onclick = cerrarHoja;
  $('#re-copia', v)?.addEventListener('click', (e) => { if (descargarCopia()) e.currentTarget.innerHTML = `${IC.check} Copia descargada`; });
  $('#re-ok', v).onclick = async (ev) => {
    ev.currentTarget.disabled = true; $('#re-no', v).disabled = true;
    // primero los archivos (nóminas y documentos): si no se pueden borrar, no se toca nada y se avisa
    try { await borrarSugerencias();
      await P.borrarTodo(() => toast('Cierra las otras ventanas de la app para terminar de borrar')); }
    catch { toast('No he podido borrar todos tus archivos. Vuelve a intentarlo.'); cerrarHoja(); return; }
    if (!vistaPrevia) for (const t of Object.keys(VISTAS)) for (const b of ['gsw-yourzone', 'gsw-sugerencias']) indexedDB.deleteDatabase(`${b}-vp-${t}`);
    try { localStorage.clear(); sessionStorage.clear(); } catch { /* nada */ }
    location.reload();
  };
  abrirHoja(v);
}

// ================= Novedades y recordatorio de copia =================
const NOVEDADES = [
  'Si eres adjunto o jefe de relevo: «Solicitudes» tiene ahora calendario.',
  'En «Empleados», toca una persona para ver su ficha.',
  '«Hoy» y las listas van en cuadros desplegables.',
];
function mostrarNovedades() {
  const vista = localStorage.getItem('gsw2.versionVista');
  if (vista === VERSION) return false;
  // Si hay otra cosa abierta, no se marca como visto: saldrá la próxima vez.
  if (!$('#hoja').hidden || document.querySelector('.recorrido')) return false;
  localStorage.setItem('gsw2.versionVista', VERSION);
  const v = h(`<div class="form-hoja novedades"><h3>Qué hay de nuevo</h3><ul>${NOVEDADES.map((n, i) => `<li style="--i:${i}">${esc(n)}</li>`).join('')}</ul><button class="boton" id="nv-ok">Entendido</button></div>`);
  $('#nv-ok', v).onclick = cerrarHoja;
  abrirHoja(v);
  return true;
}
const DIA = 864e5;
/** Una vez por semana como mucho, si hace más de un mes de la última copia y ya hay cosas apuntadas */
function recordarCopia() {
  const p = perfil(), ahora = Date.now();
  if (!p || !(ahora - Date.parse(p.alta || '') > 14 * DIA)) return;
  if (ahora - +(localStorage.getItem('gsw2.ultimaCopia') || 0) < 30 * DIA || ahora - +(localStorage.getItem('gsw2.avisoCopia') || 0) < 7 * DIA) return;
  const hayDatos = E.jornadas().length || P.notas().length || Object.keys(P.cambios()).length || O.vacaciones().length || Object.keys(O.horasExtra()).length || B.bajas().length || X.usuario().params.length;
  if (!hayDatos) return;
  localStorage.setItem('gsw2.avisoCopia', String(ahora));
  toast('Guarda una copia de tus datos', { texto: 'Guardar', fn: () => { $('#toast').classList.remove('visible'); descargarCopia(); } });
}

// ================= Instalación =================
let eventoInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); eventoInstalar = e; });
const esIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const esInstalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function ofrecerInstalacion() {
  abrirHoja(h(`<div><h3>Instala GSW YourZone</h3><div class="sub">Tenla en tu pantalla de inicio y ábrela como cualquier app, incluso sin conexión.</div>
    <button class="boton" id="h-instalar">Instalar</button><button class="boton secundario" style="margin-top:10px" id="h-luego">Ahora no</button></div>`));
  $('#h-instalar').onclick = () => { cerrarHoja(); instalar(); };
  $('#h-luego').onclick = cerrarHoja;
}
async function instalar() {
  if (eventoInstalar) {
    eventoInstalar.prompt();
    const r = await eventoInstalar.userChoice;
    eventoInstalar = null;
    if (r.outcome === 'accepted') toast('¡Instalada!');
    return;
  }
  if (esIOS()) {
    const flecha = h('<div class="flecha-ios">⬇︎</div>');
    abrirHoja(h(`<div class="guia-ios"><h3>Instalar en iPhone</h3><div class="sub">Solo se puede hacer desde Safari. Son tres toques:</div>
      <ol><li>Pulsa el botón <b>Compartir</b> <svg class="icono-compartir" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg> de la barra de Safari (abajo).</li>
      <li>Desliza y elige <b>Añadir a pantalla de inicio</b>.</li><li>Pulsa <b>Añadir</b>.</li></ol>
      <button class="boton secundario" id="g-ok">Entendido</button></div>`));
    document.body.append(flecha);
    const quitar = () => { flecha.remove(); cerrarHoja(); };
    $('#g-ok').onclick = quitar; $('#hoja-fondo').onclick = quitar;
    setTimeout(() => flecha.remove(), 12000);
    return;
  }
  abrirHoja(h(`<div><h3>Instalar</h3><div class="sub">Abre el menú del navegador (⋮) y elige <b>Instalar aplicación</b> o <b>Añadir a pantalla de inicio</b>.</div><button class="boton secundario" id="g-ok">Entendido</button></div>`));
  $('#g-ok').onclick = cerrarHoja;
}

// ================= Actualizaciones automáticas =================
function registrarSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    setInterval(() => reg.update(), 60 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update(); });
  });
  let recargando = false;
  const habiaControlador = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habiaControlador || recargando) return;
    recargando = true;
    toast('App actualizada', { texto: 'Recargar', fn: () => location.reload() });
    setTimeout(() => { if (document.visibilityState === 'hidden') location.reload(); }, 500);
  });
}

// ================= Administrador =================
let publicadoEco = null, publicadosContactos = [];
/** Usa encima de lo publicado lo que el administrador ha cargado en este móvil (y olvida lo que ya se publicó) */
function aplicarCambiosAdmin() {
  publicadoEco = X.datosEconomicos(); publicadosContactos = CO.oficiales();
  const c = AD.cambios();
  let limpiar = false;
  const eco = publicadoEco ? AD.vigente(c.economico, publicadoEco) : { datos: null };
  if (eco.datos) X.ponerDatos(eco.datos); else if (eco.descartar) { c.economico = null; limpiar = true; }
  const con = CO.oficialCargada() ? AD.vigente(c.contactos, publicadosContactos) : { datos: c.contactos?.datos || null };
  if (con.datos) CO.ponerOficiales(con.datos); else if (con.descartar) { c.contactos = null; limpiar = true; }
  if (limpiar) AD.guardar(c);
}
const opcionesAdmin = {
  refrescar: () => pintarTodo(),
  vista: (v) => abrirVistaPrevia(v),
  // en una vista de prueba, el gesto del administrador ofrece cambiar de vista o volver
  enVez: vistaPrevia ? () => hojaVistaPrevia() : null,
  reiniciar: () => confirmarReinicio(),
  economicoPublicado: () => publicadoEco,
  contactosPublicados: () => publicadosContactos,
};

// ================= Mi equipo (mandos) =================
/** La sección solo sale en el menú a los mandos */
function mostrarPestanaEquipo() {
  const si = !!Q.quienMira(perfil());
  document.querySelector(`.tab[data-i="${PANELES.indexOf('equipo')}"]`).hidden = !si;
  // si ya no lo eres y estabas en la sección, vuelve al calendario
  if (!si && PANELES[actual] === 'equipo') irA(0, false); else posicionarIndicador();
}

// ================= App por tipo de registro (administrador) =================
/** Aviso flotante mientras se mira la app como otra persona */
function marcaVistaPrevia() {
  const b = h(`<button type="button" class="vp-marca">Prueba: ${esc(VISTAS[vistaPrevia])} ▾</button>`);
  b.onclick = hojaVistaPrevia;
  document.body.append(b);
}
function hojaVistaPrevia() {
  const v = h(`<div class="form-hoja"><h3>App por tipo de registro</h3><div class="sub">Lo que hagas aquí va aparte: no toca tus datos ni se envía.</div>
    <button type="button" class="boton" data-v="">Volver a mi app</button>
    <div class="opciones-lista">${Object.entries(VISTAS).map(([k, n]) => `<button type="button" class="fila-boton" data-v="${k}">${IC.usuario}<span class="fila-texto"><b>${n}</b><small>${k === vistaPrevia ? 'La estás viendo' : 'Ver como esta persona'}</small></span></button>`).join('')}</div></div>`);
  v.onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) abrirVistaPrevia(b.dataset.v || null); };
  abrirHoja(v);
}

// ================= Inicio =================
function pintarTodo() { mostrarPestanaEquipo(); pintarCalendario(); pintarEquipo(); pintarNomina(); pintarAgente(); pintarDocumentacion(); pintarContactos(); pintarSugerencias(); pintarAjustes(); }

async function iniciar() {
  limpiarV1();
  aplicarTema(localStorage.getItem('gsw.tema') || 'auto');
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => aplicarTema(localStorage.getItem('gsw.tema') || 'auto'));
  const errores = await D.cargar();
  try { await X.cargarEconomico(); await cargarPuestos(); } catch (e) { console.warn(e); }
  await CO.cargarOficiales();
  aplicarCambiosAdmin();
  await cargarDocumentos();
  if (errores.length) { console.warn(errores); toast('Revisa el archivo del calendario: ' + errores[0]); }
  // primera vez en una vista de prueba: se entra ya registrado
  if (vistaPrevia && !perfil()) {
    try { guardarPerfil({ ...PERFILES_PRUEBA[vistaPrevia], puesto: '' }); } catch (e) { console.warn(e); }
    localStorage.setItem('gsw2.versionVista', VERSION);
  }
  pintarTodo();
  activarMenu();
  if (vistaPrevia) marcaVistaPrevia();
  irA(Math.max(0, PANELES.indexOf(localStorage.getItem('gsw.sec') || 'calendario')), false);
  if (!perfil()) { localStorage.setItem('gsw2.versionVista', VERSION); pantallaRegistro(); }
  else if (!vistaPrevia) { pingDiario(); window.addEventListener('gsw-solicitudes', alCambiarSolicitudes);
    // al aprobarse (o perderse) la cuenta cambian las pantallas, aunque no haya nada que traer todavía
    let aprobada = !!SO.activa();
    window.addEventListener('gsw-conexion', () => { if (aprobada !== !!SO.activa()) { aprobada = !aprobada; pintarCalendario(); pintarEquipo(); } });
    SV.sincronizar(); setTimeout(mostrarAvisos, 700); setTimeout(() => { if (!mostrarNovedades()) recordarCopia(); }, 1600); }
  registrarSW();
}
iniciar();
