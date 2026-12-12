import * as D from './datos.js';
import { responder, SUGERENCIAS } from './agente.js';
import { perfil, guardarPerfil, pingDiario, enviar } from './usuario.js';
import { VERSION } from './config.js';
import * as P from './personal.js';

const $ = (sel, el = document) => el.querySelector(sel);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ================= Tema =================
function aplicarTema(t) {
  document.documentElement.dataset.tema = t;
  localStorage.setItem('gsw.tema', t);
  const oscuro = t === 'oscuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = oscuro ? '#000000' : '#ffffff'; m.removeAttribute('media'); });
}

// ================= Toast y hoja inferior =================
let toastT;
function toast(msg, accion) {
  const el = $('#toast');
  el.innerHTML = esc(msg);
  if (accion) { const b = h(`<button>${esc(accion.texto)}</button>`); b.onclick = accion.fn; el.append(b); }
  el.classList.add('visible');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('visible'), accion ? 8000 : 2600);
}
function abrirHoja(contenido) {
  const hoja = $('#hoja'), fondo = $('#hoja-fondo');
  hoja.innerHTML = ''; hoja.append(contenido);
  hoja.hidden = false; fondo.hidden = false;
  fondo.onclick = cerrarHoja;
  // arrastrar hacia abajo para cerrar
  let y0 = null;
  hoja.ontouchstart = (e) => { if (hoja.scrollTop <= 0) y0 = e.touches[0].clientY; };
  hoja.ontouchmove = (e) => { if (y0 === null) return; const dy = e.touches[0].clientY - y0; if (dy > 0) hoja.style.transform = `translateY(${dy}px)`; };
  hoja.ontouchend = (e) => { if (y0 === null) return; const dy = e.changedTouches[0].clientY - y0; hoja.style.transform = ''; y0 = null; if (dy > 90) cerrarHoja(); };
}
function cerrarHoja() { $('#hoja').hidden = true; $('#hoja-fondo').hidden = true; }

// ================= Navegación con deslizamiento =================
const PANELES = ['calendario', 'agente', 'documentacion', 'ajustes'];
let actual = 0;
function irA(i, animar = true) {
  actual = Math.max(0, Math.min(PANELES.length - 1, i));
  const track = $('#track');
  $('#viewport').scrollLeft = 0;
  track.classList.toggle('arrastrando', !animar);
  track.style.transform = `translateX(${-actual * 100}%)`;
  document.querySelectorAll('.tab').forEach((t, j) => t.classList.toggle('activo', j === actual));
  $('#tabbar').style.setProperty('--tab-i', actual);
  const titulo = $('#titulo-seccion');
  titulo.style.opacity = 0;
  setTimeout(() => { titulo.textContent = document.querySelectorAll('.panel')[actual].dataset.titulo; titulo.style.opacity = 1; }, 120);
  localStorage.setItem('gsw.seccion', actual);
  if (PANELES[actual] === 'agente') setTimeout(() => $('#panel-agente').scrollTo({ top: 1e6 }), 50);
}
function activarDeslizamiento() {
  const vp = $('#viewport'), track = $('#track');
  vp.addEventListener('scroll', () => { if (vp.scrollLeft) vp.scrollLeft = 0; });
  let x0, y0, dx, decidido, horizontal, ancho;
  vp.addEventListener('touchstart', (e) => {
    if (e.target.closest('.chips, input, .no-swipe')) { x0 = null; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; decidido = false; horizontal = false; ancho = vp.clientWidth;
  }, { passive: true });
  vp.addEventListener('touchmove', (e) => {
    if (x0 == null) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (!decidido && (Math.abs(mx) > 8 || Math.abs(my) > 8)) { decidido = true; horizontal = Math.abs(mx) > Math.abs(my) * 1.2; }
    if (!horizontal) return;
    dx = mx;
    if ((actual === 0 && dx > 0) || (actual === PANELES.length - 1 && dx < 0)) dx /= 3; // resistencia en los extremos
    track.classList.add('arrastrando');
    track.style.transform = `translateX(calc(${-actual * 100}% + ${dx}px))`;
  }, { passive: true });
  vp.addEventListener('touchend', () => {
    if (x0 == null || !horizontal) return;
    const umbral = ancho * 0.22;
    if (dx < -umbral) irA(actual + 1); else if (dx > umbral) irA(actual - 1); else irA(actual);
    x0 = null;
  });
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => irA(+t.dataset.i)));
  // Ordenador: rueda horizontal del panel táctil desactivada para no mover el carrusel
  vp.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) e.preventDefault(); }, { passive: false });
}

// ================= Calendario =================
const estadoCal = { relevo: null, mes: null, vista: localStorage.getItem('gsw.vista') || 'mes' };
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const IC = {
  luna: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg>',
  estrella: '<svg viewBox="0 0 24 24"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/></svg>',
  salida: '<svg viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l4-4-4-4M14 12H4"/></svg>',
  maletin: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg>',
  nota: '<svg viewBox="0 0 24 24"><path d="M5 4h14v11l-5 5H5Z"/><path d="M14 20v-5h5M9 9h6M9 13h3"/></svg>',
  hoja: '<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18"/></svg>',
  libre: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/></svg>',
  cambio: '<svg viewBox="0 0 24 24"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
  medio: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18Z" class="relleno"/></svg>',
  basura: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  mas: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};
const vibrar = (ms = 8) => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(ms); } catch { /* sin vibración */ } };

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
const cap1 = (x) => x.charAt(0).toUpperCase() + x.slice(1);

/** Control segmentado con indicador que se desliza */
function seg(el) {
  const bs = [...el.querySelectorAll('button')];
  el.style.setProperty('--n', bs.length);
  el.style.setProperty('--i', Math.max(0, bs.findIndex((b) => b.classList.contains('on'))));
}
function activarSeg(el, alCambiar) {
  seg(el);
  el.onclick = (e) => {
    const b = e.target.closest('button'); if (!b || b.classList.contains('on')) return;
    el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    seg(el); vibrar(); alCambiar(b);
  };
}

/** Desplazamientos sin mover el carrusel de secciones (scrollIntoView movería también #viewport) */
function centrarChip(b, suave = true) {
  const c = b?.parentElement; if (!c) return;
  c.scrollTo({ left: b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2, behavior: suave ? 'smooth' : 'auto' });
}
function bajarA(el, panelSel = '#panel-calendario') {
  const pn = $(panelSel); if (!el || !pn) return;
  pn.scrollTo({ top: el.getBoundingClientRect().top - pn.getBoundingClientRect().top + pn.scrollTop - 8, behavior: 'smooth' });
}

function pintarCalendario() {
  const p = perfil();
  if (!estadoCal.relevo) estadoCal.relevo = p?.relevo || 'A';
  if (!estadoCal.mes) estadoCal.mes = mesInicial();
  const panel = $('#panel-calendario');
  panel.innerHTML = '';
  const filtros = h(`<div class="tarjeta filtros">
      <div class="filtro-fila"><span class="filtro-etq">Relevo</span>
        <div class="chips" id="f-relevos">${D.RELEVOS.map((r) => `<button class="chip relevo-chip ${estadoCal.relevo === r ? 'on' : ''}" data-r="${r}">${r}</button>`).join('')}
        <button class="chip ${estadoCal.relevo === 'todos' ? 'on' : ''}" data-r="todos">Todos</button></div></div>
      <div class="filtro-fila"><span class="filtro-etq">Mes</span>
        <div class="chips" id="f-meses">${mesesDisponibles().map((x) => `<button class="chip ${estadoCal.mes === x.k ? 'on' : ''}" data-k="${x.k}">${MESES_CORTOS[x.m]}${D.ANIOS.length > 1 ? ' ' + String(x.a).slice(2) : ''}</button>`).join('')}
        <button class="chip ${estadoCal.mes === 'todos' ? 'on' : ''}" data-k="todos">Todos</button></div></div>
      <div class="segmentado" id="f-vista">
        <button data-v="mes" class="${estadoCal.vista === 'mes' ? 'on' : ''}">Calendario</button>
        <button data-v="lista" class="${estadoCal.vista === 'lista' ? 'on' : ''}">Lista</button>
      </div>
    </div>`);
  const contenido = h('<div id="cal-contenido"></div>');
  const extras = h('<div id="cal-extras"></div>');
  panel.append(filtros, contenido, extras);

  const elegir = (cont, attr, clave) => (e) => {
    const b = e.target.closest('.chip'); if (!b || b.classList.contains('on')) return;
    cont.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === b));
    estadoCal[clave] = b.dataset[attr];
    vibrar();
    centrarChip(b);
    pintarMeses();
  };
  $('#f-relevos', filtros).onclick = elegir($('#f-relevos', filtros), 'r', 'relevo');
  $('#f-meses', filtros).onclick = elegir($('#f-meses', filtros), 'k', 'mes');
  activarSeg($('#f-vista', filtros), (b) => { estadoCal.vista = b.dataset.v; localStorage.setItem('gsw.vista', b.dataset.v); pintarMeses(); const av = $('#aj-vista'); if (av) { av.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.v === b.dataset.v)); seg(av); } });
  pintarMeses();
  pintarExtrasCal();
  requestAnimationFrame(() => ['#f-meses', '#f-relevos'].forEach((sel) => {
    const b = $(sel + ' .chip.on'), c = $(sel); if (!b || !c) return;
    if (b.offsetLeft + b.offsetWidth > c.clientWidth + c.scrollLeft) centrarChip(b, false);
  }));
}

function stats(r, a, m, mio) {
  const s = P.resumenMes(r, a, m, mio);
  const n = P.fmtNum;
  return `<div class="stats">
    <span class="stat"><i>${IC.luna}</i><b>${n(s.noches)}</b> noches</span>
    <span class="stat"><i>${IC.estrella}</i><b>${n(s.festivos)}</b> festivos</span>
    ${mio ? `<span class="stat ${s.salidas >= P.MAX_SALIDAS ? 'lleno' : ''}"><i>${IC.salida}</i><b>${s.salidas}/${P.MAX_SALIDAS}</b> salidas</span>` : `<span class="stat"><i>${IC.maletin}</i><b>${n(s.trabajados)}</b> días</span>`}
  </div>`;
}

function pintarMeses() {
  const cont = $('#cal-contenido');
  cont.innerHTML = '';
  cont.classList.toggle('varios-relevos', estadoCal.relevo === 'todos');
  cont.classList.toggle('varios-meses', estadoCal.mes === 'todos');
  const mio = perfil()?.relevo;
  const rels = estadoCal.relevo === 'todos' ? D.RELEVOS : [estadoCal.relevo];
  const meses = mesesDisponibles().filter((x) => estadoCal.mes === 'todos' || x.k === estadoCal.mes);
  const hoyD = D.hoy();
  const marcarFest = localStorage.getItem('gsw.festivos') !== 'no';
  const conNota = new Set(P.notas().filter((x) => x.fecha && x.texto.trim()).map((x) => x.fecha));
  cont.append(h(`<div class="leyenda">${['M', 'T', 'N', 'V'].map((t) => `<span><i class="turno ${t}"></i>${D.NOMBRE_TURNO[t]}</span>`).join('')}<span><i class="L"></i>Libre</span>${marcarFest ? '<span><i class="F"></i>Festivo</span>' : ''}<span><i class="Nt"></i>Nota</span></div>`));
  for (const { a, m } of meses) {
    const bloque = h(`<section class="mes" data-k="${a}-${m}"><div class="mes-cab"><h3>${cap1(D.MESES[m])} <span>${a}</span></h3></div></section>`);
    const ultimo = new Date(a, m + 1, 0).getDate();
    if (estadoCal.vista === 'mes') {
      for (const r of rels) {
        const esMio = r === mio;
        let celdas = '';
        const primero = (new Date(a, m, 1).getDay() + 6) % 7;
        for (let i = 0; i < primero; i++) celdas += '<div class="dia vacio"></div>';
        for (let d = 1; d <= ultimo; d++) {
          const f = new Date(a, m, d), k = D.iso(f);
          const c = esMio ? P.cambio(r, f) : null;
          const t = esMio ? P.turnoReal(r, f) : D.turno(r, f);
          const marca = c ? `<span class="marca m-${c.tipo}">${c.tipo === 'libre' ? 'DL' : c.tipo === 'cambio' ? '⇄' : '½'}</span>` : '';
          celdas += `<button class="dia turno ${t}${marcarFest && D.festivo(f) ? ' festivo' : ''}${D.mismoDia(f, hoyD) ? ' hoy' : ''}${conNota.has(k) ? ' con-nota' : ''}${c ? ' cambiado' : ''}" style="--i:${d}" data-f="${k}" data-r="${r}"><span class="num">${d}</span><span class="letra">${t === 'L' ? '' : t}</span>${marca}</button>`;
        }
        bloque.append(h(`<div class="relevo-mes${esMio ? ' mio' : ''}"><div class="rm-cab"><span class="badge-relevo">${r}</span><span class="rm-nombre">Relevo ${r}${esMio ? '<small>Tu relevo</small>' : ''}</span></div>
          ${stats(r, a, m, esMio)}
          <div class="dias-semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => `<div>${x}</div>`).join('')}</div>
          <div class="rejilla">${celdas}</div></div>`));
      }
    } else {
      if (rels.length === 1) bloque.append(h(`<div class="relevo-mes solo-stats${rels[0] === mio ? ' mio' : ''}">${stats(rels[0], a, m, rels[0] === mio)}</div>`));
      const caja = h('<div class="tarjeta lista"></div>');
      for (let d = 1; d <= ultimo; d++) {
        const f = new Date(a, m, d), fest = D.festivo(f), finde = f.getDay() === 0 || f.getDay() === 6, k = D.iso(f);
        caja.append(h(`<div class="lista-dia${finde ? ' finde' : ''}${D.mismoDia(f, hoyD) ? ' hoy' : ''}" data-f="${k}">
          <div class="fecha"><b>${d}</b><small>${D.DIAS[f.getDay()].slice(0, 3)}</small></div>
          <div><div class="pildoras">${rels.map((r) => {
            const c = r === mio ? P.cambio(r, f) : null;
            const t = r === mio ? P.turnoReal(r, f) : D.turno(r, f);
            return `<span class="pildora turno ${t}">${rels.length > 1 ? r + ' · ' : ''}${D.NOMBRE_TURNO[t]}${c ? ' · ' + P.TIPOS_CAMBIO[c.tipo].corto : ''}</span>`;
          }).join('')}</div>
          ${fest && marcarFest ? `<span class="tag-festivo">${D.TIPO_FESTIVO[fest]}</span>` : ''}
          ${P.notasDia(f).map((n) => `<span class="tag-nota">${esc(n.texto.split('\n')[0])}</span>`).join('')}</div></div>`));
      }
      bloque.append(caja);
    }
    cont.append(bloque);
  }
  cont.onclick = (e) => {
    const c = e.target.closest('[data-f]'); if (!c) return;
    vibrar(6);
    detalleDia(D.deIso(c.dataset.f));
  };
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
  if (p) cont.append(panelDiasLibres(p.relevo));
  cont.append(panelNotas());
  abiertos.forEach((id) => { const d = document.getElementById(id); if (d) d.open = true; });
}

function panelDiasLibres(r) {
  const anio = D.ANIOS.includes(D.hoy().getFullYear()) ? D.hoy().getFullYear() : D.ANIOS[0];
  const x = P.diasLibresAnio(r, anio);
  const pct = x.total ? Math.min(100, (x.usados / x.total) * 100) : 0;
  const todos = Object.entries(P.cambios()).filter(([k, c]) => c.relevo === r && k.startsWith(String(anio))).sort(([a], [b]) => a.localeCompare(b));
  const det = h(`<details class="grupo" id="g-libres">
    <summary><span class="ico">${IC.libre}</span><span><b>Mis días libres</b><small>Te quedan <strong>${P.fmtNum(x.quedan)}</strong> de ${P.fmtNum(x.total)} · ${anio}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <div class="progreso"><span style="width:${pct}%"></span></div>
      <p class="ayuda">Días libres por exceso de jornada del relevo ${r}. Para marcar un día libre, una salida o un cambio de turno, toca ese día en el calendario.</p>
      <div class="lista-cambios">${todos.length ? todos.map(([k, c]) => {
        const f = D.deIso(k);
        return `<div class="cambio-item"><span class="ci-ico m-${c.tipo}">${IC[c.tipo === 'salida' ? 'salida' : c.tipo]}</span>
          <span class="fila-texto"><b>${cap1(D.fechaLarga(f))}</b><small>${P.TIPOS_CAMBIO[c.tipo].nombre}${c.tipo === 'cambio' ? ' a ' + D.NOMBRE_TURNO[c.turno].toLowerCase() : ''}${c.nota ? ' · ' + esc(c.nota) : ''}</small></span>
          <button class="icono-btn" data-quitar="${k}" aria-label="Quitar">${IC.basura}</button></div>`;
      }).join('') : '<div class="grupo-vacio">Aún no has marcado ningún cambio.</div>'}</div>
    </div></details>`);
  det.onclick = (e) => {
    const b = e.target.closest('[data-quitar]'); if (!b) return;
    P.guardarCambio(r, D.deIso(b.dataset.quitar), null);
    vibrar(); toast('Cambio quitado'); pintarMeses(); pintarExtrasCal();
  };
  return det;
}

function panelNotas() {
  const ns = P.notas();
  const det = h(`<details class="grupo" id="g-notas">
    <summary><span class="ico">${IC.nota}</span><span><b>Mis notas</b><small>${ns.length ? ns.length + (ns.length === 1 ? ' nota' : ' notas') : 'Apuntes y recordatorios'}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <button class="boton secundario pequeno" id="nota-nueva">${IC.mas} Nueva nota</button>
      <div class="notas"></div>
      <p class="ayuda">Si pones fecha, el día se marca en el calendario y te avisamos al abrir la app el día antes y ese mismo día. Las notas se guardan solo en este móvil.</p>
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
    <textarea rows="2" placeholder="Escribe tu nota…">${esc(n.texto || '')}</textarea>
    <div class="nota-acciones">
      <button class="mini principal" data-a="guardar" ${nueva ? '' : 'disabled'}>${nueva ? 'Guardar' : IC.check + ' Guardada'}</button>
      <button class="mini" data-a="borrar">${IC.basura} Borrar</button></div></div>`);
  const g = $('[data-a="guardar"]', t), fecha = $('.nota-fecha', t), txt = $('textarea', t);
  const sucio = () => { g.disabled = false; g.innerHTML = 'Guardar'; const s = $('.nota-sinfecha', t); if (s) s.hidden = !!fecha.value; };
  txt.oninput = () => { sucio(); txt.style.height = 'auto'; txt.style.height = txt.scrollHeight + 'px'; };
  fecha.onchange = sucio;
  g.onclick = () => {
    if (!txt.value.trim()) { toast('Escribe algo en la nota'); return; }
    P.guardarNota({ id: n.id, fecha: fecha.value, texto: txt.value.trim() });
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
  const mio = p?.relevo;
  const oficial = mio ? D.turno(mio, f) : null;
  const c = mio ? P.cambio(mio, f) : null;
  const plus = D.diaPlus(f);
  const cont = h(`<div class="detalle"><h3>${cap1(D.fechaLarga(f))}</h3>
    <div class="sub">${fest ? D.TIPO_FESTIVO[fest] : plus ? 'Fin de semana' : f.getFullYear()}</div>
    <div class="relevos-dia">${D.RELEVOS.map((r) => {
      const t = r === mio ? P.turnoReal(r, f) : D.turno(r, f);
      const hr = D.trabaja(t) ? D.horario(t, f.getFullYear()).join('–') : '';
      return `<div class="fila${r === mio ? ' mia' : ''}"><span class="fila-izq"><span class="badge-relevo">${r}</span>${r === mio ? '<span class="sub">Tú</span>' : ''}</span>
        <span class="fila-der">${hr ? `<small>${hr}</small>` : ''}<span class="pildora turno ${t}">${D.NOMBRE_TURNO[t]}</span></span></div>`;
    }).join('')}</div></div>`);

  if (mio && oficial) {
    const caja = h(`<div class="mis-cambios"><div class="seccion-titulo">Mis cambios este día</div>
      ${c ? `<div class="cambio-actual"><span class="ci-ico m-${c.tipo}">${IC[c.tipo]}</span><span class="fila-texto"><b>${P.TIPOS_CAMBIO[c.tipo].nombre}${c.tipo === 'cambio' ? ': ' + D.NOMBRE_TURNO[c.turno].toLowerCase() : ''}</b><small>Turno oficial: ${D.NOMBRE_TURNO[oficial].toLowerCase()}${c.nota ? ' · ' + esc(c.nota) : ''}</small></span><button class="mini" data-q>Quitar</button></div>` : ''}
      <div class="opciones-cambio">${Object.entries(P.TIPOS_CAMBIO).map(([k, v]) => `<button class="opcion${c?.tipo === k ? ' on' : ''}" data-t="${k}"><span class="ci-ico m-${k}">${IC[k]}</span><b>${v.nombre}</b><small>${v.desc}</small></button>`).join('')}</div>
      <div class="form-cambio" hidden>
        <div class="seccion-titulo">Nuevo turno</div>
        <div class="selector-turno">${['M', 'T', 'N', 'L'].map((t) => `<button data-n="${t}" class="turno ${t}${(c?.turno || '') === t ? ' on' : ''}">${D.NOMBRE_TURNO[t]}</button>`).join('')}</div>
        <input class="campo" id="cambio-nota" placeholder="Nota (opcional), p. ej.: con José" value="${esc(c?.nota || '')}">
        <button class="boton" id="cambio-ok">Guardar cambio</button></div></div>`);
    cont.append(caja);
    const rehacer = (msg) => { vibrar(); cerrarHoja(); toast(msg); pintarMeses(); pintarExtrasCal(); };
    $('[data-q]', caja)?.addEventListener('click', () => { P.guardarCambio(mio, f, null); rehacer('Cambio quitado'); });
    $('.opciones-cambio', caja).onclick = (e) => {
      const b = e.target.closest('.opcion'); if (!b) return;
      const tipo = b.dataset.t;
      if (tipo === 'cambio') { $('.form-cambio', caja).hidden = false; const fc = $('.form-cambio', caja), hj = $('#hoja'); setTimeout(() => hj.scrollTo({ top: hj.scrollHeight, behavior: 'smooth' }), 50); return; }
      if (!D.trabaja(oficial)) { toast('Ese día no tienes turno'); return; }
      const anio = f.getFullYear();
      const lib = P.diasLibresAnio(mio, anio);
      const yaUsado = c?.tipo === 'libre' ? 1 : c?.tipo === 'medio' ? 0.5 : 0;
      const coste = tipo === 'libre' ? 1 : tipo === 'medio' ? 0.5 : 0;
      if (coste && lib.quedan + yaUsado < coste) { toast(lib.quedan + yaUsado > 0 ? `Solo te queda ${P.fmtNum(lib.quedan + yaUsado)} día` : 'No te quedan días libres este año'); return; }
      if (tipo === 'salida' && c?.tipo !== 'salida' && P.salidasMes(mio, anio, f.getMonth()) >= P.MAX_SALIDAS) { toast('Ya tienes 2 salidas este mes'); return; }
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
      P.guardarCambio(mio, f, { tipo: 'cambio', turno: nuevo, nota: $('#cambio-nota', caja).value.trim() });
      rehacer('Cambio de turno guardado');
    };
  }

  // Notas del día
  const nd = P.notasDia(f);
  const notasBox = h(`<div class="notas-dia"><div class="seccion-titulo">Notas</div>
    ${nd.map((n) => `<div class="nota-linea">${IC.nota}<span>${esc(n.texto)}</span></div>`).join('')}
    <div class="nota-rapida"><input class="campo" placeholder="Añadir una nota a este día…"><button class="enviar" aria-label="Guardar nota">${IC.mas}</button></div></div>`);
  $('.nota-rapida button', notasBox).onclick = () => {
    const i = $('.nota-rapida input', notasBox);
    if (!i.value.trim()) { i.focus(); return; }
    P.guardarNota({ id: P.nuevaIdNota(), fecha: D.iso(f), texto: i.value.trim() });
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
      <span><b>Agente de relevos</b><small>Pregunta con tus palabras. Responde con el calendario oficial.</small></span></div>`);
  const chat = h('<div class="chat" id="chat"></div>');
  const entrada = h(`<form class="entrada no-swipe" autocomplete="off">
      <input class="campo" id="pregunta" placeholder="Escribe tu pregunta…" enterkeyhint="send">
      <button class="enviar" aria-label="Enviar"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
    </form>`);
  panel.append(intro, chat, entrada);
  const p = perfil();
  burbujaBot({ texto: `Hola${p?.nombre ? ', ' + p.nombre.split(' ')[0] : ''} 👋 Pregúntame por turnos, libres, vacaciones, festivos o quién trabaja cada día. Por ejemplo:`, sugerencias: SUGERENCIAS.slice(0, 4) }, false);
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
  if (r.sugerencias) {
    const s = h(`<div class="sugerencias">${r.sugerencias.map((x) => `<button class="sugerencia">${esc(x)}</button>`).join('')}</div>`);
    s.onclick = (e) => { const x = e.target.closest('.sugerencia'); if (x) preguntar(x.textContent); };
    chat.append(s);
  }
  if (animar) $('#panel-agente').scrollTo({ top: 1e6, behavior: 'smooth' });
}
/** Preguntas sobre mis datos guardados en el móvil (días libres de exceso, salidas, cambios) */
function respuestaPersonal(q) {
  const s = ' ' + q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!.,]/g, ' ') + ' ';
  const p = perfil(); if (!p) return null;
  const anio = D.ANIOS.includes(D.hoy().getFullYear()) ? D.hoy().getFullYear() : D.ANIOS[0];
  if (/ (quedan|queda|exceso|me faltan|cuantos dias libres tengo|dias de exceso) /.test(s) && !/ (salida|salidas) /.test(s)) {
    const x = P.diasLibresAnio(p.relevo, anio);
    return { texto: `Te quedan ${P.fmtNum(x.quedan)} de ${P.fmtNum(x.total)} días libres por exceso de jornada en ${anio} (relevo ${p.relevo}).` + (x.lista.length ? '\n\nYa marcados:\n' + x.lista.map((d) => `• ${D.fechaLarga(d.fecha)}${d.valor === 0.5 ? ' (medio día)' : ''}`).join('\n') : '\n\nMárcalos tocando el día en el calendario.') };
  }
  if (/ (salida|salidas) /.test(s) && / (cuantas|llevo|tengo|quedan|me quedan|cuales|mis) /.test(s)) {
    const h0 = D.hoy(), m = D.ANIOS.includes(h0.getFullYear()) ? h0.getMonth() : 0;
    const n = P.salidasMes(p.relevo, anio, m);
    return { texto: `En ${D.MESES[m]} llevas ${n} de ${P.MAX_SALIDAS} salidas.` };
  }
  return null;
}

function preguntar(q) {
  const chat = $('#chat');
  chat.append(h(`<div class="burbuja yo">${esc(q)}</div>`));
  const esc2 = h('<div class="burbuja bot"><span class="escribiendo"><i></i><i></i><i></i></span></div>');
  chat.append(esc2);
  $('#panel-agente').scrollTo({ top: 1e6, behavior: 'smooth' });
  setTimeout(() => {
    esc2.remove();
    let r;
    try { r = respuestaPersonal(q) || responder(q, perfil()); } catch (err) { console.error(err); r = null; }
    if (!r) {
      enviar('pregunta_no_entendida', perfil(), { texto: q });
      r = { texto: 'No he entendido bien la pregunta. Puedo ayudarte con turnos, libres, vacaciones, festivos y quién trabaja cada día. Prueba con alguna de estas:', sugerencias: SUGERENCIAS.slice(0, 5) };
    }
    burbujaBot(r);
  }, 420);
}

// ================= Documentación =================
// Para añadir documentos: añade una entrada a la categoría que corresponda (o una categoría nueva).
const ICO = {
  calendario: '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>',
  convenio: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  ver: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  pdf: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/></svg>',
  flecha: '<svg class="flecha" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>',
  nomina: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9v.01M17.5 15v.01"/></svg>',
  candado: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  subir: '<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 20h14"/></svg>',
};
const DOCUMENTACION = [
  { categoria: 'Calendarios', desc: 'Calendarios oficiales de relevos', icono: 'calendario', abierta: true, docs: [
    { titulo: 'Calendario de relevos 2027', desc: 'PDF · Relevos A–E · UGT-FICA', vista: 'docs/calendario_2027_vista.jpg', imagen: 'docs/calendario_2027.jpg', pdf: 'docs/calendario_relevos_2027.pdf' },
  ] },
  { categoria: 'Convenio colectivo', desc: 'Próximamente', icono: 'convenio', docs: [] }, // añadir aquí el PDF del convenio
];
function pintarDocumentacion() {
  const panel = $('#panel-documentacion');
  panel.innerHTML = '';
  panel.append(h(`<div class="cabecera-seccion"><h2>Documentación</h2><p>Documentos importantes de la fábrica, siempre a mano y disponibles sin conexión.</p></div>`));
  for (const g of DOCUMENTACION) {
    const n = g.docs.length;
    const det = h(`<details class="grupo" ${g.abierta ? 'open' : ''}>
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
      $('.doc-vista', c).onclick = () => abrirVisor(d);
      $('[data-a="ver"]', c).onclick = () => abrirVisor(d);
      cuerpo.append(c);
    }
    panel.append(det);
  }
  panel.append(panelNominas());
}
// ---------- Mis nóminas (solo en este móvil) ----------
function panelNominas() {
  const det = h(`<details class="grupo" id="g-nominas">
    <summary><span class="ico">${ICO.nomina}</span><span><b>Mis nóminas</b><small>Solo en este móvil</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">
      <div class="aviso-suave">${ICO.candado}<span>Tus nóminas se guardan solo en este móvil. Nadie más puede verlas. Si cambias de móvil o borras la app, se pierden: descárgalas antes.</span></div>
      <label class="boton secundario pequeno subir">${ICO.subir} Añadir nómina<input type="file" accept="application/pdf,image/*" hidden></label>
      <div class="nominas"></div>
    </div></details>`);
  const lista = $('.nominas', det);
  const pintar = async () => {
    let ns = [];
    try { ns = await P.listarNominas(); } catch (e) { console.warn(e); }
    $('small', det).textContent = ns.length ? `${ns.length} ${ns.length === 1 ? 'nómina' : 'nóminas'} · solo en este móvil` : 'Solo en este móvil';
    lista.innerHTML = ns.length ? '' : '<div class="grupo-vacio">Aún no has añadido ninguna nómina.</div>';
    for (const n of ns) {
      const [a, m] = n.mes.split('-').map(Number);
      const el = h(`<div class="nomina"><span class="ci-ico">${n.tipo.startsWith('image') ? ICO.ver : ICO.convenio}</span>
        <span class="fila-texto"><b>${cap1(D.MESES[m - 1])} ${a}</b><small>${esc(n.nombre)} · ${Math.max(1, Math.round(n.tam / 1024))} KB</small></span>
        <span class="nomina-acc"><button class="icono-btn" data-a="ver" aria-label="Ver">${ICO.ver}</button><button class="icono-btn" data-a="bajar" aria-label="Descargar">${ICO.pdf}</button><button class="icono-btn" data-a="borrar" aria-label="Borrar">${IC.basura}</button></span></div>`);
      el.onclick = async (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        const url = URL.createObjectURL(n.archivo);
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
  $('input[type=file]', det).onchange = (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    const hoyD = D.hoy();
    const hoja = h(`<div><h3>¿De qué mes es?</h3><div class="sub">${esc(file.name)}</div>
      <input type="month" class="campo" id="nom-mes" value="${hoyD.getFullYear()}-${String(hoyD.getMonth() + 1).padStart(2, '0')}">
      <button class="boton" id="nom-ok" style="margin-top:1rem">Guardar en este móvil</button></div>`);
    abrirHoja(hoja);
    $('#nom-ok').onclick = async () => {
      const mes = $('#nom-mes').value; if (!mes) return;
      try {
        await P.guardarNomina({ id: 'nom' + Date.now(), mes, nombre: file.name, tipo: file.type || 'application/pdf', tam: file.size, creada: Date.now(), archivo: file });
        navigator.storage?.persist?.();
        cerrarHoja(); vibrar(); toast('Nómina guardada'); pintar();
      } catch (err) { console.error(err); toast('No se ha podido guardar'); }
    };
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
  panel.append(h(`<div class="cabecera-seccion"><h2>Ajustes</h2><p>Personaliza la app a tu gusto.</p></div>`));

  const perfilCard = h(`<div class="tarjeta"><h2>Mi perfil</h2>
      <div class="fila"><span class="fila-texto"><b>${esc(p?.nombre || '—')}</b><small>Nombre y apellidos</small></span>
        <button class="chip" id="editar-nombre">Editar</button></div>
      <div class="fila-texto" style="margin:.9rem 0 .6rem"><b>Mi relevo</b><small>Cámbialo si pasas a otro relevo</small></div>
      <div class="selector-relevo" id="aj-relevo">${D.RELEVOS.map((r) => `<button data-r="${r}" class="${r === p?.relevo ? 'on' : ''}">${r}</button>`).join('')}</div></div>`);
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
  const calCard = h(`<div class="tarjeta"><h2>Calendario</h2>
      <div class="fila-texto" style="margin-bottom:.55rem"><b>Vista por defecto</b></div>
      <div class="segmentado" id="aj-vista">
        <button data-v="mes" class="${estadoCal.vista === 'mes' ? 'on' : ''}">Calendario</button>
        <button data-v="lista" class="${estadoCal.vista === 'lista' ? 'on' : ''}">Lista</button></div>
      <div class="fila" style="margin-top:.4rem"><span class="fila-texto"><b>Marcar festivos</b><small>Punto rojo en los días festivos</small></span>
        <label class="interruptor"><input type="checkbox" id="aj-festivos" ${localStorage.getItem('gsw.festivos') !== 'no' ? 'checked' : ''}><span></span></label></div></div>`);
  const instalada = esInstalada();
  const appCard = h(`<div class="tarjeta"><h2>Aplicación</h2>
      ${instalada ? '' : `<div class="fila"><span class="fila-texto"><b>Instalar en el teléfono</b><small>Ábrela como una app desde tu pantalla de inicio</small></span><button class="chip on" id="aj-instalar">Instalar</button></div>`}
      <div class="fila"><span class="fila-texto"><b>Borrar conversación del agente</b></span><button class="chip" id="aj-borrar">Borrar</button></div>
      <div class="fila"><span class="fila-texto"><b>Buscar actualizaciones</b><small>Versión ${VERSION}</small></span><button class="chip" id="aj-actualizar">Buscar</button></div>
      <div class="fila"><span class="fila-texto"><b>Calendario cargado</b><small>Año ${D.ANIOS.join(', ')}</small></span></div></div>`);
  const sugCard = h(`<div class="tarjeta"><h2>Sugerencias y errores</h2>
      <p class="ayuda" style="margin-top:0">¿Se te ocurre una mejora o has visto algo que falla? Cuéntanoslo.</p>
      <div class="segmentado" id="sug-tipo"><button data-t="sugerencia" class="on">Sugerencia</button><button data-t="error">Error</button></div>
      <textarea class="campo" id="sug-texto" rows="4" placeholder="Escribe aquí…" style="margin-top:.75rem;resize:none"></textarea>
      <button class="boton" id="sug-enviar" style="margin-top:.75rem" disabled>Enviar</button></div>`);
  panel.append(perfilCard, aparienciaCard, calCard, sugCard, appCard, h(`<p class="version"><img class="logo logo-claro" src="img/logo_azul.png" alt=""><img class="logo logo-oscuro" src="img/logo_blanco.png" alt="">GSW YourZone · versión ${VERSION}</p>`));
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

  $('#editar-nombre', perfilCard).onclick = () => pantallaRegistro(true);
  $('#aj-relevo', perfilCard).onclick = (e) => {
    const b = e.target.closest('button'); if (!b || b.dataset.r === perfil()?.relevo) return;
    vibrar();
    guardarPerfil({ nombre: perfil().nombre, relevo: b.dataset.r });
    estadoCal.relevo = null;
    pintarCalendario(); pintarAjustes();
    toast(`Ahora estás en el relevo ${b.dataset.r}`);
  };
  activarSeg($('#aj-tema', aparienciaCard), (b) => aplicarTema(b.dataset.t));
  activarSeg($('#aj-texto', aparienciaCard), (b) => { aplicarTamano(b.dataset.t); requestAnimationFrame(() => document.querySelectorAll('.segmentado').forEach(seg)); });
  activarSeg($('#aj-vista', calCard), (b) => { estadoCal.vista = b.dataset.v; localStorage.setItem('gsw.vista', b.dataset.v); pintarCalendario(); });
  $('#aj-festivos', calCard).onchange = (e) => { localStorage.setItem('gsw.festivos', e.target.checked ? 'si' : 'no'); pintarCalendario(); };
  if (!instalada) $('#aj-instalar', appCard).onclick = instalar;
  $('#aj-borrar', appCard).onclick = () => { pintarAgente(); toast('Conversación borrada'); };
  $('#aj-actualizar', appCard).onclick = async () => {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) { await reg.update(); toast(reg.installing || reg.waiting ? 'Descargando la nueva versión…' : 'Ya tienes la última versión'); }
    else toast('Ya tienes la última versión');
  };
}

// ================= Registro =================
function pantallaRegistro(editando = false) {
  const p = perfil();
  let relevo = p?.relevo || null;
  const v = h(`<div class="bienvenida">
      <img class="logo logo-claro" src="img/logo_azul.png" alt="Celsa Global Steel Wire">
      <img class="logo logo-oscuro" src="img/logo_blanco.png" alt="Celsa Global Steel Wire">
      <div class="cuerpo">
        <h2>${editando ? 'Tu perfil' : '<span>Bienvenido a</span>GSW YourZone'}</h2>
        <p>${editando ? 'Actualiza tu nombre o tu relevo.' : 'Tu calendario de relevos, siempre a mano. Para empezar, dinos quién eres.'}</p>
        <label class="etiqueta" for="r-nombre">Nombre y apellidos</label>
        <input class="campo" id="r-nombre" autocomplete="name" autocapitalize="words" placeholder="Ej.: Juan García López" value="${esc(p?.nombre || '')}">
        <label class="etiqueta">Tu relevo</label>
        <div class="selector-relevo">${D.RELEVOS.map((r) => `<button data-r="${r}" class="${r === relevo ? 'on' : ''}">${r}</button>`).join('')}</div>
      </div>
      <div class="pie">
        <button class="boton" id="r-ok" disabled>${editando ? 'Guardar' : 'Empezar'}</button>
        ${editando ? '<button class="boton secundario" id="r-cancelar" style="margin-top:.6rem">Cancelar</button>' : ''}
      </div>
    </div>`);
  const ok = $('#r-ok', v), nombre = $('#r-nombre', v);
  const validar = () => { ok.disabled = !(nombre.value.trim().split(/\s+/).length >= 2 && relevo); };
  nombre.oninput = validar;
  $('.selector-relevo', v).onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    relevo = b.dataset.r;
    v.querySelectorAll('.selector-relevo button').forEach((x) => x.classList.toggle('on', x === b));
    validar();
  };
  validar();
  ok.onclick = () => {
    guardarPerfil({ nombre: nombre.value, relevo });
    v.style.transition = 'opacity .3s'; v.style.opacity = 0;
    setTimeout(() => v.remove(), 300);
    estadoCal.relevo = null;
    pintarTodo();
    toast(editando ? 'Perfil actualizado' : `¡Listo! Relevo ${relevo}`);
    if (!editando && !esInstalada()) setTimeout(ofrecerInstalacion, 900);
  };
  if (editando) $('#r-cancelar', v).onclick = () => v.remove();
  document.body.append(v);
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

// ================= Inicio =================
function pintarTodo() { pintarCalendario(); pintarAgente(); pintarDocumentacion(); pintarAjustes(); }

async function iniciar() {
  aplicarTema(localStorage.getItem('gsw.tema') || 'auto');
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => aplicarTema(localStorage.getItem('gsw.tema') || 'auto'));
  const errores = await D.cargar();
  if (errores.length) { console.warn(errores); toast('Revisa el archivo del calendario: ' + errores[0]); }
  pintarTodo();
  activarDeslizamiento();
  irA(+(localStorage.getItem('gsw.seccion') || 0), false);
  if (!perfil()) pantallaRegistro(false); else { pingDiario(); setTimeout(mostrarAvisos, 700); }
  registrarSW();
}
iniciar();
