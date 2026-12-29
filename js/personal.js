// Datos personales que se guardan SOLO en este móvil:
//  - Mis cambios por día (día libre, medio día, salida, cambio de turno)
//  - Mis notas (con fecha opcional y aviso al abrir la app)
//  - Mis nóminas (archivos en IndexedDB)
import * as D from './datos.js';
import { nombreBD } from './vista-previa.js';
import { LIMITES } from './config.js';
import * as B from './bajas.js';
import { leer, escribir } from './almacen.js';

export { leer, escribir };

// ================= Cambios por día =================
// gsw2.cambios = { "2027-03-12": { relevo, tipo: 'libre'|'medio'|'salida'|'cambio', turno?, nota? } }
export const TIPOS_CAMBIO = {
  libre: { nombre: 'Día libre', corto: 'Libre', desc: 'Día libre por exceso de jornada' },
  medio: { nombre: 'Medio día libre', corto: '½ libre', desc: 'Medio día de exceso de jornada' },
  salida: { nombre: 'Salida', corto: 'Salida', desc: 'Media jornada (máx. 2 al mes)' },
  cambio: { nombre: 'Cambio de turno', corto: 'Cambio', desc: 'Cambias tu turno con un compañero' },
};
export const MAX_SALIDAS = 2;

export const cambios = () => leer('gsw2.cambios', {});
export function cambio(relevo, d) {
  const c = cambios()[D.iso(d)];
  return c && c.relevo === relevo ? c : null;
}
export function guardarCambio(relevo, d, datos) {
  const t = cambios();
  if (datos) t[D.iso(d)] = { relevo, ...datos, ...(datos.nota ? { nota: String(datos.nota).slice(0, LIMITES.texto) } : {}) }; else delete t[D.iso(d)];
  escribir('gsw2.cambios', t);
}

/** Turno real de un día teniendo en cuenta mis cambios */
export function turnoReal(relevo, d) {
  const t = D.turno(relevo, d), c = cambio(relevo, d);
  if (!c) return t;
  if (c.tipo === 'libre') return 'L';
  if (c.tipo === 'cambio') return c.turno;
  return t;
}
/** Parte de la jornada que se trabaja ese día (0, 0.5 o 1) */
function factor(relevo, d) {
  const c = cambio(relevo, d);
  if (!c) return 1;
  if (c.tipo === 'libre') return 0;
  if (c.tipo === 'medio' || c.tipo === 'salida') return 0.5;
  return 1;
}

/** Resumen de un mes para un relevo: noches, festivos trabajados (sáb, dom y festivos), días trabajados y salidas */
export function resumenMes(quien, a, m, conCambios = true, bajas = [], sinSalida = null) {
  let noches = 0, festivos = 0, trabajados = 0, salidas = 0, vacaciones = 0, baja = 0, vacBaja = 0;
  const ultimo = new Date(a, m + 1, 0).getDate();
  for (let i = 1; i <= ultimo; i++) {
    const d = new Date(a, m, i);
    // `quien` puede ser un relevo o una función fecha → relevo (si se ha cambiado de relevo)
    const relevo = typeof quien === 'function' ? quien(d) : quien;
    const t = conCambios ? turnoReal(relevo, d) : D.turno(relevo, d);
    const anulada = !!sinSalida && cambio(relevo, d)?.tipo === 'salida' && sinSalida(d);
    const f = conCambios && !anulada ? factor(relevo, d) : 1;
    if (t === 'V') { if (bajas.length && B.enBaja(d, bajas)) vacBaja++; else vacaciones++; }
    if (!D.trabaja(t)) continue;
    if (bajas.length && B.enBaja(d, bajas)) { baja++; continue; }
    trabajados += f;
    if (t === 'N') noches += f;
    if (D.diaPlus(d)) festivos += f;
    if (conCambios && !anulada && cambio(relevo, d)?.tipo === 'salida') salidas++;
  }
  return { noches, festivos, trabajados, salidas, vacaciones, baja, vacBaja };
}
// `quien` puede ser un relevo o una función fecha → relevo: así, tras cambiar de relevo, lo ya gastado sigue contando
const esDe = (quien) => (k, c) => c.relevo === (typeof quien === 'function' ? quien(k) : quien);
export function salidasMes(quien, a, m) {
  const suyo = esDe(quien);
  return Object.entries(cambios()).filter(([k, c]) => suyo(k, c) && c.tipo === 'salida' && k.startsWith(`${a}-${String(m + 1).padStart(2, '0')}`)).length;
}

/** Días libres por exceso de jornada: total del año, usados y la lista */
export function diasLibresAnio(relevo, anio, quien = relevo) {
  // el cupo es el del relevo en el que acabas ese año
  const total = D.diasLibres(typeof quien === 'function' ? quien(`${anio}-12-31`) : relevo, anio) ?? 0, suyo = esDe(quien);
  const lista = Object.entries(cambios())
    .filter(([k, c]) => suyo(k, c) && (c.tipo === 'libre' || c.tipo === 'medio') && k.startsWith(String(anio)))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, c]) => ({ fecha: D.deIso(k), valor: c.tipo === 'libre' ? 1 : 0.5, tipo: c.tipo }));
  const usados = lista.reduce((s, x) => s + x.valor, 0);
  return { total, usados, quedan: Math.max(0, total - usados), lista };
}
export const fmtNum = (n) => String(n).replace('.', ',');

// ================= Notas =================
// gsw2.notas = [{ id, fecha: "2027-03-12" | "", texto, visto }]
export const notas = () => leer('gsw2.notas', []);
/** Guarda una nota (recortada al máximo permitido). Devuelve false si ya hay demasiadas notas. */
export function guardarNota(n) {
  const t = notas();
  n = { ...n, texto: String(n.texto ?? '').slice(0, LIMITES.nota) };
  if (!t.some((x) => x.id === n.id) && t.length >= LIMITES.notas) return false;
  const i = t.findIndex((x) => x.id === n.id);
  if (i >= 0) t[i] = { ...t[i], ...n, visto: t[i].fecha === n.fecha ? t[i].visto : false }; else t.unshift({ visto: false, ...n });
  escribir('gsw2.notas', t);
  return true;
}
export function borrarNota(id) { escribir('gsw2.notas', notas().filter((x) => x.id !== id)); }
export const nuevaIdNota = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export function notasDia(d) { const k = D.iso(d); return notas().filter((x) => x.fecha === k && x.texto.trim()); }
/** Notas de hoy y de mañana que aún no se han visto */
export function avisosPendientes(hoy = D.hoy()) {
  const k0 = D.iso(hoy), k1 = D.iso(D.sumarDias(hoy, 1));
  return notas().filter((x) => !x.visto && x.texto.trim() && (x.fecha === k0 || x.fecha === k1))
    .map((x) => ({ ...x, cuando: x.fecha === k0 ? 'Hoy' : 'Mañana' }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}
export function marcarVistas(ids) { escribir('gsw2.notas', notas().map((x) => (ids.includes(x.id) ? { ...x, visto: true } : x))); }

// ================= Nóminas (IndexedDB, solo en este móvil) =================
let dbP;
function db() {
  dbP ||= new Promise((ok, ko) => {
    const r = indexedDB.open(nombreBD('gsw-yourzone'), 2);
    r.onupgradeneeded = () => {
      for (const s of ['nominas', 'documentos']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' });
    };
    r.onsuccess = () => {
      r.result.onversionchange = () => { r.result.close(); dbP = null; }; // otra pestaña con una versión nueva: se le deja paso
      ok(r.result);
    };
    r.onerror = () => { dbP = null; ko(r.error); };
    r.onblocked = () => { dbP = null; ko(new Error('Cierra las otras ventanas de la app y vuelve a intentarlo')); };
  });
  return dbP;
}
async function tx(modo, fn, almacen = 'nominas') {
  const base = await db();
  return new Promise((ok, ko) => {
    const t = base.transaction(almacen, modo);
    const res = fn(t.objectStore(almacen));
    t.oncomplete = () => ok(res?.result ?? res);
    t.onerror = t.onabort = () => ko(t.error || new Error('No se ha podido guardar'));
  });
}
export const listarNominas = async () => ((await tx('readonly', (s) => s.getAll())) || []).sort((a, b) => b.mes.localeCompare(a.mes) || b.creada - a.creada);
export const guardarNomina = (n) => tx('readwrite', (s) => s.put(n));
export const borrarNomina = (id) => tx('readwrite', (s) => s.delete(id));

/** Tipo real de un archivo mirando su contenido: solo PDF o foto. null si es otra cosa (p. ej. una página web) */
export async function tipoSeguro(blob) {
  const b = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const t = String.fromCharCode(...b);
  if (t.startsWith('%PDF-')) return 'application/pdf';
  if (b[0] === 0x89 && t.slice(1, 4) === 'PNG') return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (t.startsWith('RIFF') && t.slice(8, 12) === 'WEBP') return 'image/webp';
  if (t.slice(4, 8) === 'ftyp' && /^avif/.test(t.slice(8, 12))) return 'image/avif';
  if (t.slice(4, 8) === 'ftyp' && /^(heic|heix|mif1|heif)/.test(t.slice(8, 12))) return 'image/heic';
  return null;
}

// Documentos añadidos por el administrador (en este móvil hasta que se publiquen)
export const listarDocumentos = async () => (await tx('readonly', (s) => s.getAll(), 'documentos')) || [];
export const guardarDocumento = (d) => tx('readwrite', (s) => s.put(d), 'documentos');
export const borrarDocumento = (id) => tx('readwrite', (s) => s.delete(id), 'documentos');

/** Borra la base de datos de nóminas (reinicio completo de la app) */
export async function borrarTodo(alEsperar = () => {}) {
  if (dbP) { try { (await dbP).close(); } catch { /* nada */ } dbP = null; }
  // Si otra ventana lo tiene abierto, el borrado sigue pendiente y termina al cerrarla: se espera el resultado de verdad
  await new Promise((ok, ko) => { const r = indexedDB.deleteDatabase(nombreBD('gsw-yourzone')); r.onsuccess = () => ok(); r.onerror = () => ko(new Error('No se han podido borrar los archivos')); r.onblocked = () => alEsperar(); });
}
