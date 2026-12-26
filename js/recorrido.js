// Ayuda guiada por sección (botón «?»): oscurece la pantalla, ilumina un bloque cada vez
// y muestra una tarjeta corta. Se avanza tocando en cualquier sitio; «Atrás» vuelve; X o Esc cierra.
// Sale sola la primera vez en cada sección (y tras registrarse o cambiar de tipo de trabajador).
// Los pasos cuyo bloque no está en pantalla se saltan solos. Sin librerías.
import { RECORRIDOS } from './ayuda.js';
import { perfil } from './usuario.js';

const K_VISTO = 'gsw2.ayudaVista';
const vistos = () => { try { return JSON.parse(localStorage.getItem(K_VISTO)) || []; } catch { return []; } };
const marcar = (k) => { const v = vistos(); if (!v.includes(k)) localStorage.setItem(K_VISTO, JSON.stringify([...v, k])); };
const reducido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let activo = null;      // { clave, pasos, i, capa, foco, caja, onFin }
let pendiente = null;   // acción al acabar todos los recorridos encadenados

export const estaActivo = () => !!activo;
export function repetirTodo() { localStorage.removeItem(K_VISTO); }
export function alTerminar(fn) { if (activo) pendiente = fn; else fn(); }

/** Clave del recorrido de una sección según el tipo de trabajador */
export function claveSeccion(seccion) {
  const t = perfil()?.tipo || 'relevos';
  return RECORRIDOS[`${seccion}-${t}`] ? `${seccion}-${t}` : seccion;
}

/** Lanza el recorrido de una sección si aún no se ha visto (o siempre, con forzar) */
export function lanzarSeccion(seccion, forzar = false) {
  const clave = claveSeccion(seccion);
  if (!RECORRIDOS[clave] || activo) return false;
  if (!forzar && vistos().includes(clave)) return false;
  if (!perfil() || document.querySelector('.bienvenida, .visor') || !document.getElementById('hoja').hidden) return false;
  return lanzar(clave);
}

const visible = (el) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  if (el.closest('[hidden]')) return false;
  return r.right > 0 && r.left < innerWidth; // en otra sección (fuera de pantalla) no cuenta
};

export function lanzar(clave, onFin = null) {
  const def = RECORRIDOS[clave];
  if (!def || activo) return false;
  const pasos = def.filter((p) => !p.sel || visible(document.querySelector(p.sel)));
  if (!pasos.length) return false;
  const capa = document.createElement('div');
  capa.className = 'recorrido';
  capa.setAttribute('role', 'dialog');
  capa.setAttribute('aria-modal', 'true');
  capa.setAttribute('aria-label', 'Ayuda');
  capa.innerHTML = `<div class="rc-foco"></div><div class="rc-caja" role="document"><div class="rc-cab"><span class="rc-num"></span><button class="rc-cerrar" aria-label="Cerrar ayuda">✕</button></div>
    <b class="rc-titulo"></b><p class="rc-texto"></p><div class="rc-pie"><button class="rc-atras">Atrás</button><span class="rc-sigue"></span></div></div>`;
  document.body.append(capa);
  activo = { clave, pasos, i: 0, capa, foco: capa.querySelector('.rc-foco'), caja: capa.querySelector('.rc-caja'), onFin };
  capa.addEventListener('click', (e) => {
    if (!activo) return; // toque mientras se está cerrando
    if (e.target.closest('.rc-cerrar')) { cerrar(false); return; }
    if (e.target.closest('.rc-atras')) { ir(activo.i - 1); return; }
    ir(activo.i + 1);
  });
  document.addEventListener('keydown', teclas);
  addEventListener('resize', recolocar);
  requestAnimationFrame(() => capa.classList.add('visible'));
  ir(0);
  return true;
}

function teclas(e) {
  if (!activo) return;
  if (e.key === 'Escape') { e.preventDefault(); cerrar(false); }
  else if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ir(activo.i + 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); ir(activo.i - 1); }
}

/** Contenedor con scroll (sección o ventana) para acercar el bloque sin mover el carrusel */
function acercar(el) {
  const cont = el.closest('.panel, .hoja');
  if (!cont) return false;
  const r = el.getBoundingClientRect(), rc = cont.getBoundingClientRect();
  const margen = Math.min(rc.height * 0.18, 120);
  if (r.top >= rc.top + margen && r.bottom <= rc.bottom - margen * 1.6) return false;
  cont.scrollTo({ top: cont.scrollTop + r.top - rc.top - margen, behavior: reducido() ? 'auto' : 'smooth' });
  return true;
}

function ir(i) {
  const a = activo;
  if (!a) return;
  if (i < 0) return;
  if (i >= a.pasos.length) { cerrar(true); return; }
  a.i = i;
  const p = a.pasos[i];
  a.capa.querySelector('.rc-num').textContent = `${i + 1} de ${a.pasos.length}`;
  a.capa.querySelector('.rc-titulo').textContent = p.t;
  a.capa.querySelector('.rc-texto').textContent = p.x;
  a.capa.querySelector('.rc-atras').hidden = i === 0;
  a.capa.querySelector('.rc-sigue').textContent = i === a.pasos.length - 1 ? 'Terminar' : 'Toca para seguir';
  const el = p.sel ? document.querySelector(p.sel) : null;
  a.caja.classList.remove('entra'); void a.caja.offsetWidth; a.caja.classList.add('entra');
  if (el && acercar(el)) { a.caja.style.opacity = 0; setTimeout(() => { if (activo === a) { a.caja.style.opacity = ''; recolocar(); } }, reducido() ? 30 : 360); }
  else recolocar();
}

function recolocar() {
  const a = activo;
  if (!a) return;
  const p = a.pasos[a.i];
  const el = p.sel ? document.querySelector(p.sel) : null;
  const caja = a.caja, foco = a.foco;
  if (!el || !visible(el)) {
    a.capa.classList.add('sin-foco');
    foco.style.opacity = 0;
    caja.style.top = '50%'; caja.style.left = '50%'; caja.style.transform = 'translate(-50%, -50%)';
    return;
  }
  a.capa.classList.remove('sin-foco');
  const r = el.getBoundingClientRect(), m = 6;
  const top = Math.max(4, r.top - m), left = Math.max(4, r.left - m);
  const alto = Math.min(innerHeight - 8, r.bottom + m) - top, ancho = Math.min(innerWidth - 8, r.right + m) - left;
  Object.assign(foco.style, { opacity: 1, top: top + 'px', left: left + 'px', width: ancho + 'px', height: Math.max(alto, 24) + 'px' });
  const cw = caja.offsetWidth, ch = caja.offsetHeight;
  const abajo = innerHeight - (top + alto), arriba = top;
  let y;
  if (abajo >= ch + 16) y = top + alto + 12;
  else if (arriba >= ch + 16) y = top - ch - 12;
  else y = Math.max(8, innerHeight - ch - 16);
  const x = Math.min(Math.max(8, r.left + r.width / 2 - cw / 2), innerWidth - cw - 8);
  caja.style.transform = 'none'; caja.style.top = y + 'px'; caja.style.left = x + 'px';
}

function cerrar(completo) {
  const a = activo;
  if (!a) return;
  marcar(a.clave);
  activo = null;
  document.removeEventListener('keydown', teclas);
  removeEventListener('resize', recolocar);
  a.capa.classList.remove('visible');
  setTimeout(() => a.capa.remove(), reducido() ? 0 : 250);
  if (!completo) avisoCierre();
  if (completo && a.onFin) a.onFin();
  if (!activo && pendiente) { const f = pendiente; pendiente = null; f(); }
}

let avisado = false;
function avisoCierre() {
  if (avisado) return;
  avisado = true;
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = 'Puedes volver a verla con el botón «?» de arriba';
  t.classList.add('visible');
  setTimeout(() => t.classList.remove('visible'), 3200);
}
