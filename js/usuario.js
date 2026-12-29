// Perfil local del usuario y avisos de uso a la hoja de Google.
// Versión 2: tres tipos de trabajador (relevos, oficina, eventual). Empieza de cero:
// los datos de la versión 1 (pruebas) se borran la primera vez que se abre la v2.
import { URL_REGISTRO, VERSION, LIMITES } from './config.js';
import { vistaPrevia } from './vista-previa.js';
import { TIPOS, ZONAS, esTipo, esZona } from './zonas.js';
import { ZONAS_ADJUNTO } from './equipo.js';

const K = 'gsw2.perfil';
const K_PING = 'gsw2.ultimoPing';
const K_COLA = 'gsw2.cola';
const RELEVOS = ['A', 'B', 'C', 'D', 'E'];

/** Borra una sola vez los datos de prueba de la versión 1 (se conservan tema, tamaño de texto y vista). */
export function limpiarV1() {
  if (localStorage.getItem('gsw2.iniciada')) return;
  ['gsw.perfil', 'gsw.cambios', 'gsw.notas', 'gsw.cola', 'gsw.ultimoPing', 'gsw.seccion', 'gsw.sec'].forEach((k) => localStorage.removeItem(k));
  localStorage.setItem('gsw2.iniciada', new Date().toISOString());
}

export const limpiarTexto = (s, max = LIMITES.texto) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Comprueba y limpia un perfil (también el que llega de un archivo). Devuelve null si no es válido. */
export function normalizarPerfil(p) {
  if (!p || typeof p !== 'object') return null;
  const nombre = limpiarTexto(p.nombre, LIMITES.nombre);
  if (!nombre || !esTipo(p.tipo) || !esZona(p.zona)) return null;
  const relevo = p.tipo === 'relevos' ? (RELEVOS.includes(p.relevo) ? p.relevo : null) : null;
  if (p.tipo === 'relevos' && !relevo) return null;
  const hz = Array.isArray(p.historialZonas) ? p.historialZonas.filter((x) => x && esZona(x.zona) && /^\d{4}-\d{2}-\d{2}$/.test(x.desde)).slice(-50) : [];
  return {
    id: typeof p.id === 'string' && /^[\w-]{4,64}$/.test(p.id) ? p.id : null,
    nombre, tipo: p.tipo, zona: p.zona, relevo,
    puesto: limpiarTexto(p.puesto, LIMITES.puesto),
    horario: p.tipo === 'oficina' && (p.horario === 'fabrica' || p.horario === 'generales') ? p.horario : null,
    alta: typeof p.alta === 'string' ? p.alta.slice(0, 30) : null,
    inicioTipo: typeof p.inicioTipo === 'string' ? p.inicioTipo.slice(0, 30) : null,
    historialRelevos: relevo && Array.isArray(p.historialRelevos) ? p.historialRelevos.filter((x) => x && RELEVOS.includes(x.relevo) && /^\d{4}-\d{2}-\d{2}$/.test(x.desde)).sort((a, b) => a.desde.localeCompare(b.desde)).slice(-50) : [],
    historialZonas: hz,
    mando: relevo && (p.mando?.rol === 'jefe' || (p.mando?.rol === 'adjunto' && ZONAS_ADJUNTO.includes(p.zona))) ? { rol: p.mando.rol } : null,
  };
}

export function perfil() {
  try { const p = JSON.parse(localStorage.getItem(K)); return normalizarPerfil(p) ? p : null; } catch { return null; }
}

function nuevoId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
const hoyIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * Guarda el perfil. datos = { nombre, tipo, zona, relevo, puesto }.
 * Si cambia la zona se anota en historialZonas (útil sobre todo para eventuales).
 */
export function guardarPerfil(datos) {
  const previo = perfil();
  const tipoCambia = !previo || previo.tipo !== datos.tipo;
  let hz = previo?.historialZonas ? [...previo.historialZonas] : [];
  if (tipoCambia) hz = [];
  if (Array.isArray(datos.historialZonas) && datos.historialZonas.length) hz = [...datos.historialZonas];
  if (!hz.length || hz[hz.length - 1].zona !== datos.zona) hz.push({ zona: datos.zona, desde: hoyIso() });
  const p = normalizarPerfil({
    ...datos,
    mando: 'mando' in datos ? datos.mando : previo?.mando ?? null,
    horario: 'horario' in datos ? datos.horario : (tipoCambia ? null : previo?.horario ?? null),
    id: previo?.id || nuevoId(),
    alta: previo?.alta || new Date().toISOString(),
    inicioTipo: tipoCambia ? new Date().toISOString() : previo.inicioTipo,
    historialZonas: hz,
  });
  if (!p) throw new Error('Perfil no válido');
  localStorage.setItem(K, JSON.stringify(p));
  if (!previo) localStorage.setItem(K_PING, hoyIso());
  enviar(previo ? 'actualizar' : 'registro', p);
  globalThis.dispatchEvent?.(new Event('gsw-perfil'));
  return p;
}

export const nombreTipo = (t) => TIPOS[t]?.nombre || '';
export { TIPOS, ZONAS };

function plataforma() {
  const ua = navigator.userAgent;
  const so = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : 'Otro';
  const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  return `${so}${instalada ? ' (instalada)' : ' (navegador)'}`;
}

/**
 * Envía un evento a la hoja (solo lo mínimo: nombre, perfil, zona y fecha de uso).
 * Si no hay conexión o aún no hay URL, lo guarda y lo reintenta más tarde.
 */
export function enviar(tipo, p = perfil(), extra = {}) {
  if (!p || vistaPrevia) return; // en una vista de prueba no se registra ni se envía nada
  const cuerpo = { tipo, id: p.id, nombre: p.nombre, perfil: TIPOS[p.tipo]?.corto || p.tipo, zona: p.zona, plataforma: plataforma(), version: VERSION, fecha: new Date().toISOString(), ...extra };
  let cola = [];
  try { cola = JSON.parse(localStorage.getItem(K_COLA) || '[]'); } catch { cola = []; }
  cola.push(cuerpo);
  localStorage.setItem(K_COLA, JSON.stringify(cola.slice(-50)));
  vaciarCola();
}

async function vaciarCola() {
  if (!URL_REGISTRO || vistaPrevia || !navigator.onLine) return;
  let cola = [];
  try { cola = JSON.parse(localStorage.getItem(K_COLA) || '[]'); } catch { cola = []; }
  // versiones anteriores encolaban preguntas sin preguntar: esas no se envían
  cola = cola.filter((x) => x.tipo !== 'pregunta_no_entendida' || x.pedida);
  if (!cola.length) { localStorage.setItem(K_COLA, '[]'); return; }
  try {
    // text/plain evita la comprobación CORS previa que Apps Script no admite
    await fetch(URL_REGISTRO, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(cola) });
    // se quitan solo los enviados: puede haber entrado alguno mientras tanto
    const enviados = new Set(cola.map((x) => JSON.stringify(x)));
    let ahora = [];
    try { ahora = JSON.parse(localStorage.getItem(K_COLA) || '[]'); } catch { ahora = []; }
    localStorage.setItem(K_COLA, JSON.stringify(ahora.filter((x) => !enviados.has(JSON.stringify(x)))));
  } catch { /* se reintenta en el próximo uso */ }
}

/** Marca el uso del día (como mucho una vez al día) */
export function pingDiario() {
  const p = perfil();
  if (!p || vistaPrevia) return;
  const hoy = hoyIso();
  if (localStorage.getItem(K_PING) !== hoy) {
    localStorage.setItem(K_PING, hoy);
    enviar('uso', p);
  } else {
    vaciarCola();
  }
}

if (typeof window !== 'undefined') window.addEventListener('online', vaciarCola);

/** Relevo en el que se estaba en una fecha (AAAA-MM-DD). Sin historial, el actual. */
export function relevoEn(p, fecha) {
  const h = p?.historialRelevos || [];
  if (!h.length) return p?.relevo || null;
  let r = h[0].relevo;
  for (const x of h) if (x.desde <= fecha) r = x.relevo;
  return r;
}

/**
 * Cambio de relevo desde una fecha. Con `desde` vacío es una corrección («siempre he estado en este»)
 * y se borra el historial. Devuelve el historial nuevo.
 */
export function historialTrasCambio(p, nuevo, desde) {
  if (!desde) return [];
  const antes = (p.historialRelevos?.length ? p.historialRelevos : [{ desde: '2000-01-01', relevo: p.relevo }]).filter((x) => x.desde < desde);
  return [...(antes.length ? antes : [{ desde: '2000-01-01', relevo: p.relevo }]), { desde, relevo: nuevo }];
}
