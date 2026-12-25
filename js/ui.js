// Utilidades de interfaz compartidas por todas las secciones
export const $ = (sel, el = document) => el.querySelector(sel);
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ================= Toast y hoja inferior =================
let toastT;
export function toast(msg, accion) {
  const el = $('#toast');
  el.innerHTML = esc(msg);
  if (accion) { const b = h(`<button>${esc(accion.texto)}</button>`); b.onclick = accion.fn; el.append(b); }
  el.classList.add('visible');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('visible'), accion ? 8000 : 2600);
}
export function abrirHoja(contenido) {
  const hoja = $('#hoja'), fondo = $('#hoja-fondo');
  hoja.innerHTML = ''; hoja.append(contenido);
  hoja.hidden = false; fondo.hidden = false;
  fondo.onclick = cerrarHoja;
  if (!hoja.contains(document.activeElement)) previoFoco = document.activeElement;
  document.querySelector('#viewport')?.setAttribute('inert', ''); document.querySelector('#tabbar')?.setAttribute('inert', ''); document.querySelector('.topbar')?.setAttribute('inert', '');
  hoja.tabIndex = -1; hoja.focus({ preventScroll: true });
  document.removeEventListener('keydown', escHoja); document.addEventListener('keydown', escHoja);
  // arrastrar hacia abajo para cerrar
  let y0 = null;
  hoja.ontouchstart = (e) => { y0 = null; if (hoja.scrollTop <= 0 && !e.target.closest('.rueda')) y0 = e.touches[0].clientY; };
  hoja.ontouchmove = (e) => { if (y0 === null) return; const dy = e.touches[0].clientY - y0; if (dy > 0) hoja.style.transform = `translateY(${dy}px)`; };
  hoja.ontouchend = (e) => { if (y0 === null) return; const dy = e.changedTouches[0].clientY - y0; hoja.style.transform = ''; y0 = null; if (dy > 90) cerrarHoja(); };
}
let previoFoco = null;
function escHoja(e) { if (e.key === 'Escape') cerrarHoja(); }
export function cerrarHoja() {
  $('#hoja').hidden = true; $('#hoja-fondo').hidden = true;
  document.removeEventListener('keydown', escHoja);
  ['#viewport', '#tabbar', '.topbar'].forEach((q) => document.querySelector(q)?.removeAttribute('inert'));
  if (previoFoco?.isConnected) previoFoco.focus({ preventScroll: true });
  previoFoco = null;
}

export const IC = {
  reloj: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  sol: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  lapiz: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/></svg>',
  descargar: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/></svg>',
  cargar: '<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 20h14"/></svg>',
  usuario: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  contador: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  lista: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  reiniciar: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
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
  baja: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>',
  mas: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};
export const vibrar = (ms = 8) => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(ms); } catch { /* sin vibración */ } };

export const cap1 = (x) => x.charAt(0).toUpperCase() + x.slice(1);

/** Control segmentado con indicador que se desliza */
export function seg(el) {
  const bs = [...el.querySelectorAll('button')];
  el.style.setProperty('--n', bs.length);
  el.style.setProperty('--i', Math.max(0, bs.findIndex((b) => b.classList.contains('on'))));
}
export function activarSeg(el, alCambiar) {
  seg(el);
  el.onclick = (e) => {
    const b = e.target.closest('button'); if (!b || b.classList.contains('on')) return;
    el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    seg(el); vibrar(); alCambiar(b);
  };
}

/** Desplazamiento suave salvo que el usuario pida reducir el movimiento */
export const comportamiento = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/** Desplazamientos sin mover el carrusel de secciones (scrollIntoView movería también #viewport) */
export function centrarChip(b, suave = true) {
  const c = b?.parentElement; if (!c) return;
  c.scrollTo({ left: b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2, behavior: suave ? comportamiento() : 'auto' });
}
export function bajarA(el, panelSel = '#panel-calendario') {
  const pn = $(panelSel); if (!el || !pn) return;
  pn.scrollTo({ top: el.getBoundingClientRect().top - pn.getBoundingClientRect().top + pn.scrollTop - 8, behavior: comportamiento() });
}

export const ICO = {
  calendario: '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>',
  convenio: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  ver: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  pdf: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/></svg>',
  flecha: '<svg class="flecha" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>',
  nomina: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9v.01M17.5 15v.01"/></svg>',
  candado: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  subir: '<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 20h14"/></svg>',
};

/** Rueda para elegir (estilo selector del móvil): se desliza arriba/abajo y se ajusta sola al valor del centro.
 *  opciones: [{v, t}]; devuelve el elemento y un método fijar(v). */
export function rueda(opciones, valor, alCambiar, etiqueta = '') {
  const el = h(`<div class="rueda" role="listbox" tabindex="0" aria-label="${esc(etiqueta)}"><div class="rueda-lista">${
    opciones.map((o) => `<button type="button" role="option" class="rueda-op" data-v="${esc(String(o.v))}">${esc(o.t)}</button>`).join('')}</div></div>`);
  const lista = $('.rueda-lista', el), ops = [...lista.children];
  let actual = Math.max(0, opciones.findIndex((o) => String(o.v) === String(valor))), t = null, fijando = false;
  const alto = () => ops[0]?.offsetHeight || 1;
  const pintar = () => {
    const c = lista.scrollTop / alto();
    ops.forEach((b, i) => {
      const d = Math.min(3, Math.abs(i - c));
      b.style.opacity = String(Math.max(0.18, 1 - d * 0.32));
      b.style.transform = `scale(${1 - d * 0.1})`;
      b.classList.toggle('sel', d < 0.5);
      b.setAttribute('aria-selected', d < 0.5 ? 'true' : 'false');
    });
  };
  const ir = (i, suave = true) => {
    i = Math.max(0, Math.min(ops.length - 1, i));
    lista.scrollTo({ top: i * alto(), behavior: suave ? comportamiento() : 'auto' });
  };
  const asentar = () => {
    const i = Math.max(0, Math.min(ops.length - 1, Math.round(lista.scrollTop / alto())));
    if (i !== actual) { actual = i; vibrar(); alCambiar(opciones[i].v); }
  };
  lista.addEventListener('scroll', () => { pintar(); clearTimeout(t); t = setTimeout(asentar, 110); }, { passive: true });
  ops.forEach((b, i) => b.addEventListener('click', () => { ir(i); }));
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ir(actual + (e.key === 'ArrowDown' ? 1 : -1)); }
    if (e.key === 'Home') { e.preventDefault(); ir(0); } if (e.key === 'End') { e.preventDefault(); ir(ops.length - 1); }
  });
  el.fijar = (v) => { const i = opciones.findIndex((o) => String(o.v) === String(v)); if (i >= 0) { actual = i; ir(i, false); pintar(); } };
  // al estar en pantalla se coloca sin animar en el valor actual
  requestAnimationFrame(() => requestAnimationFrame(() => { ir(actual, false); pintar(); }));
  return el;
}
