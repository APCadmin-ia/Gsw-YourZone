import * as D from './datos.js';
import { responder, SUGERENCIAS } from './agente.js';
import { perfil, guardarPerfil, pingDiario, enviar } from './usuario.js';
import { VERSION } from './config.js';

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
  track.classList.toggle('arrastrando', !animar);
  track.style.transform = `translateX(${-actual * 100}%)`;
  document.querySelectorAll('.tab').forEach((t, j) => t.classList.toggle('activo', j === actual));
  $('#tab-indicador').style.transform = `translateX(${actual * 100}%)`;
  const titulo = $('#titulo-seccion');
  titulo.style.opacity = 0;
  setTimeout(() => { titulo.textContent = document.querySelectorAll('.panel')[actual].dataset.titulo; titulo.style.opacity = 1; }, 120);
  localStorage.setItem('gsw.seccion', actual);
  if (PANELES[actual] === 'agente') setTimeout(() => $('#panel-agente').scrollTo({ top: 1e6 }), 50);
}
function activarDeslizamiento() {
  const vp = $('#viewport'), track = $('#track');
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
}

// ================= Calendario =================
const estadoCal = { relevos: null, meses: null, vista: localStorage.getItem('gsw.vista') || 'mes' };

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
  if (!estadoCal.relevos) estadoCal.relevos = new Set([p?.relevo || 'A']);
  if (!estadoCal.meses) estadoCal.meses = new Set([mesInicial()]);
  const panel = $('#panel-calendario');
  panel.innerHTML = '';

  const filtros = h(`<div class="tarjeta">
      <h2>Relevos</h2>
      <div class="chips" id="f-relevos">${D.RELEVOS.map((r) => `<button class="chip ${estadoCal.relevos.has(r) ? 'on' : ''}" data-r="${r}">${r}${r === p?.relevo ? ' · yo' : ''}</button>`).join('')}
        <button class="chip" data-r="todos">Todos</button></div>
      <h2 style="margin-top:12px">Meses</h2>
      <div class="chips" id="f-meses">${mesesDisponibles().map((x) => `<button class="chip ${estadoCal.meses.has(x.k) ? 'on' : ''}" data-k="${x.k}">${D.MESES[x.m].slice(0, 3)}${D.ANIOS.length > 1 ? ' ' + String(x.a).slice(2) : ''}</button>`).join('')}</div>
      <div class="segmentado" style="margin-top:12px" id="f-vista">
        <button data-v="mes" class="${estadoCal.vista === 'mes' ? 'on' : ''}">Calendario</button>
        <button data-v="lista" class="${estadoCal.vista === 'lista' ? 'on' : ''}">Lista</button>
      </div>
    </div>`);
  panel.append(filtros);
  panel.append(h(`<div class="leyenda">${['M', 'T', 'N', 'V'].map((t) => `<span><i class="turno ${t}"></i>${D.NOMBRE_TURNO[t]}</span>`).join('')}<span><i class="L"></i>Libre</span><span><i class="F"></i>Festivo</span></div>`));

  $('#f-relevos', filtros).onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    const r = b.dataset.r;
    if (r === 'todos') estadoCal.relevos = new Set(estadoCal.relevos.size === 5 ? [p?.relevo || 'A'] : D.RELEVOS);
    else if (estadoCal.relevos.has(r)) { if (estadoCal.relevos.size > 1) estadoCal.relevos.delete(r); } else estadoCal.relevos.add(r);
    pintarCalendario();
  };
  $('#f-meses', filtros).onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    const k = b.dataset.k;
    if (estadoCal.meses.has(k)) { if (estadoCal.meses.size > 1) estadoCal.meses.delete(k); } else estadoCal.meses.add(k);
    const sl = $('#f-meses').scrollLeft; pintarCalendario(); $('#f-meses').scrollLeft = sl;
  };
  $('#f-vista', filtros).onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    estadoCal.vista = b.dataset.v; localStorage.setItem('gsw.vista', estadoCal.vista); pintarCalendario();
  };

  const rels = D.RELEVOS.filter((r) => estadoCal.relevos.has(r));
  const meses = mesesDisponibles().filter((x) => estadoCal.meses.has(x.k));
  const hoyD = D.hoy();
  const marcarFest = localStorage.getItem('gsw.festivos') !== 'no';
  for (const { a, m } of meses) {
    const ultimo = new Date(a, m + 1, 0).getDate();
    panel.append(h(`<div class="mes-cab"><h3>${D.MESES[m].charAt(0).toUpperCase() + D.MESES[m].slice(1)} ${a}</h3><span class="sub">${rels.length === 5 ? 'Todos los relevos' : 'Relevo' + (rels.length > 1 ? 's ' : ' ') + rels.join(', ')}</span></div>`));
    if (estadoCal.vista === 'mes') {
      for (const r of rels) {
        let celdas = '';
        const primero = (new Date(a, m, 1).getDay() + 6) % 7;
        for (let i = 0; i < primero; i++) celdas += '<div class="dia vacio"></div>';
        let trab = 0, vac = 0;
        for (let d = 1; d <= ultimo; d++) {
          const f = new Date(a, m, d), t = D.turno(r, f);
          if (D.trabaja(t)) trab++; if (t === 'V') vac++;
          celdas += `<button class="dia turno ${t}${marcarFest && D.festivo(f) ? ' festivo' : ''}${D.mismoDia(f, hoyD) ? ' hoy' : ''}" data-f="${D.iso(f)}"><span class="num">${d}</span><span class="letra">${t === 'L' ? '' : t}</span></button>`;
        }
        panel.append(h(`<div class="relevo-mes"><div class="rm-cab"><span class="badge-relevo">${r}</span><span class="resumen">${trab} días de trabajo${vac ? ` · ${vac} de vacaciones` : ''}</span></div>
          <div class="dias-semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => `<div>${x}</div>`).join('')}</div>
          <div class="rejilla">${celdas}</div></div>`));
      }
    } else {
      const caja = h('<div class="tarjeta" style="padding:6px 12px"></div>');
      for (let d = 1; d <= ultimo; d++) {
        const f = new Date(a, m, d), fest = D.festivo(f), finde = f.getDay() === 0 || f.getDay() === 6;
        caja.append(h(`<div class="lista-dia${finde ? ' finde' : ''}" data-f="${D.iso(f)}">
          <div class="fecha"><b>${d}</b><small>${D.DIAS[f.getDay()].slice(0, 3)}</small></div>
          <div><div class="pildoras">${rels.map((r) => { const t = D.turno(r, f); return `<span class="pildora turno ${t}">${rels.length > 1 ? r + ' · ' : ''}${D.NOMBRE_TURNO[t]}</span>`; }).join('')}</div>
          ${fest && marcarFest ? `<span class="tag-festivo">${D.TIPO_FESTIVO[fest]}</span>` : ''}</div></div>`));
      }
      panel.append(caja);
    }
  }
  panel.onclick = (e) => {
    const c = e.target.closest('[data-f]'); if (!c) return;
    detalleDia(D.deIso(c.dataset.f));
  };
}

function detalleDia(f) {
  const fest = D.festivo(f);
  const p = perfil();
  abrirHoja(h(`<div><h3>${D.fechaLarga(f).replace(/^./, (c) => c.toUpperCase())}</h3>
    <div class="sub">${fest ? D.TIPO_FESTIVO[fest] : f.getFullYear()}</div>
    ${D.RELEVOS.map((r) => { const t = D.turno(r, f); return `<div class="fila"><span><span class="badge-relevo" style="margin-right:10px">${r}</span>${r === p?.relevo ? '<span class="sub">Tu relevo</span>' : ''}</span><span class="pildora turno ${t}">${D.NOMBRE_TURNO[t]}</span></div>`; }).join('')}
  </div>`));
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
function preguntar(q) {
  const chat = $('#chat');
  chat.append(h(`<div class="burbuja yo">${esc(q)}</div>`));
  const esc2 = h('<div class="burbuja bot"><span class="escribiendo"><i></i><i></i><i></i></span></div>');
  chat.append(esc2);
  $('#panel-agente').scrollTo({ top: 1e6, behavior: 'smooth' });
  setTimeout(() => {
    esc2.remove();
    let r;
    try { r = responder(q, perfil()); } catch (err) { console.error(err); r = null; }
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
};
const DOCUMENTACION = [
  { categoria: 'Calendarios', desc: 'Calendarios oficiales de relevos', icono: 'calendario', abierta: true, docs: [
    { titulo: 'Calendario de relevos 2027', desc: 'PDF · Relevos A–E · UGT-FICA', vista: 'docs/calendario_2027_vista.jpg', imagen: 'docs/calendario_2027.jpg', pdf: 'docs/calendario_relevos_2027.pdf' },
  ] },
  { categoria: 'Convenio colectivo', desc: 'Próximamente', icono: 'convenio', docs: [] },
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
  panel.append(perfilCard, aparienciaCard, calCard, appCard, h('<p class="version">GSW YourZone · Global Steel Wire</p>'));

  $('#editar-nombre', perfilCard).onclick = () => pantallaRegistro(true);
  $('#aj-relevo', perfilCard).onclick = (e) => {
    const b = e.target.closest('button'); if (!b || b.dataset.r === perfil()?.relevo) return;
    guardarPerfil({ nombre: perfil().nombre, relevo: b.dataset.r });
    estadoCal.relevos = null;
    pintarCalendario(); pintarAjustes();
    toast(`Ahora estás en el relevo ${b.dataset.r}`);
  };
  $('#aj-tema', aparienciaCard).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; aplicarTema(b.dataset.t); pintarAjustes(); };
  $('#aj-texto', aparienciaCard).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; aplicarTamano(b.dataset.t); pintarAjustes(); };
  $('#aj-vista', calCard).onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    estadoCal.vista = b.dataset.v; localStorage.setItem('gsw.vista', b.dataset.v); pintarCalendario(); pintarAjustes();
  };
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
    estadoCal.relevos = null;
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
  if (!perfil()) pantallaRegistro(false); else pingDiario();
  registrarSW();
}
iniciar();
