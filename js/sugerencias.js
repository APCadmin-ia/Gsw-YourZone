// Sugerencias de mejora para la fábrica: modelo y almacenamiento en el móvil.
// Van en una base de datos propia (las fotos no caben en localStorage). No se borran al cambiar de puesto o perfil.
import { nombreBD } from './vista-previa.js';

export const CATEGORIAS = ['Seguridad', 'Sostenibilidad', 'Calidad', 'Coste', 'Entrega', 'Moral', 'Otros'];
export const ESTADOS = {
  borrador: 'Borrador',
  pendiente: 'Pendiente de enviar',
  revision: 'En revisión',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
};
export const MAX = { titulo: 100, texto: 2000, fotos: 3, foto: 700000 }; // foto: caracteres en base64

const corto = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const largo = (s) => String(s ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, MAX.texto);

const aleatorio = () => {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
};

export function nueva(ahora = new Date()) {
  return { id: 's-' + aleatorio(), secreto: aleatorio() + aleatorio(), categoria: '', titulo: '', situacion: '', propuesta: '', fotos: [], estado: 'borrador', creada: ahora.toISOString(), actualizada: ahora.toISOString(), enviada: null, intentada: false, aviso: '' };
}

export const fotoValida = (f) => typeof f === 'string' && f.startsWith('data:image/jpeg;base64,') && f.length <= MAX.foto;

/** Limpia los textos y fotos antes de guardar o enviar */
export function limpiar(s) {
  return { ...s, categoria: CATEGORIAS.includes(s.categoria) ? s.categoria : '', titulo: corto(s.titulo, MAX.titulo), situacion: largo(s.situacion), propuesta: largo(s.propuesta), fotos: (s.fotos || []).filter(fotoValida).slice(0, MAX.fotos) };
}

/** Qué falta para poder enviarla (lista vacía = completa). Las fotos son opcionales. */
export function faltan(s) {
  const out = [];
  if (!CATEGORIAS.includes(s.categoria)) out.push('el tipo');
  if (!s.titulo?.trim()) out.push('el título');
  if (!s.situacion?.trim()) out.push('la situación actual');
  if (!s.propuesta?.trim()) out.push('la propuesta de mejora');
  return out;
}

/** ¿Hay algo escrito que merezca guardarse como borrador? */
export const conContenido = (s) => !!(s.categoria || s.titulo?.trim() || s.situacion?.trim() || s.propuesta?.trim() || s.fotos?.length);

export const editable = (s) => s.estado === 'borrador' || s.estado === 'pendiente';

/** Deja la sugerencia lista para enviar, con los datos de la persona en ese momento */
export function preparar(s, p, ahora = new Date()) {
  return { ...limpiar(s), estado: 'pendiente', aviso: '', actualizada: ahora.toISOString(), autor: { id: p.id, nombre: p.nombre, tipo: p.tipo, zona: p.zona, relevo: p.relevo || '', puesto: p.puesto || '' } };
}

export const ordenar = (l) => [...l].sort((a, b) => String(b.creada).localeCompare(String(a.creada)));

// ---------- Base de datos del móvil ----------
export const BD = nombreBD('gsw-sugerencias');
const ALMACEN = 'sugerencias';
let dbP = null;
function db() {
  if (!dbP) dbP = new Promise((ok, ko) => {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ALMACEN, { keyPath: 'id' });
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbP = null; }; ok(r.result); };
    r.onerror = () => { dbP = null; ko(r.error); };
  });
  return dbP;
}
async function tx(modo, fn) {
  const base = await db();
  return new Promise((ok, ko) => {
    const t = base.transaction(ALMACEN, modo);
    const res = fn(t.objectStore(ALMACEN));
    t.oncomplete = () => ok(res && typeof res === 'object' && 'result' in res ? res.result : res);
    t.onerror = t.onabort = () => ko(t.error || new Error('No se ha podido guardar'));
  });
}
export const almacenMovil = {
  listar: async () => ordenar((await tx('readonly', (s) => s.getAll())) || []),
  leer: (id) => tx('readonly', (s) => s.get(id)),
  guardar: (x) => tx('readwrite', (s) => s.put(x)),
  borrar: (id) => tx('readwrite', (s) => s.delete(id)),
  /** Lee y escribe en una sola operación: fn recibe el registro actual y devuelve el nuevo, o null para no tocarlo.
   *  Así una respuesta tardía no pisa una edición ni recupera algo borrado (aunque sea desde otra pestaña). */
  cambiar: async (id, fn) => {
    let nuevo = null;
    await tx('readwrite', (s) => { const r = s.get(id); r.onsuccess = () => { nuevo = r.result ? fn(r.result) : null; if (nuevo) s.put(nuevo); }; });
    return nuevo;
  },
};

/** Borra todas las sugerencias guardadas (reinicio completo de la app) */
export async function borrarTodas() {
  if (dbP) { try { (await dbP).close(); } catch { /* nada */ } dbP = null; }
  await new Promise((ok, ko) => { const r = indexedDB.deleteDatabase(BD); r.onsuccess = () => ok(); r.onerror = () => ko(new Error('No se han podido borrar las sugerencias')); r.onblocked = () => {}; });
}
