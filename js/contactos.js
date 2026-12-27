// Contactos: números internos de la fábrica (lista oficial, en data/contactos.json) y contactos que añade cada persona
// (solo en su móvil). La parte de datos es pura para poder probarla; la de pantalla está en vista-contactos.js.
import { leer, escribir } from './almacen.js';

const K = 'gsw2.contactos';
export const MAX_CONTACTOS = 500;
export const MAX_NOMBRE = 60;
export const MAX_NOTA = 80;

const limpio = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Un número válido: cifras (y + * # espacios, puntos, guiones o paréntesis), con al menos 2 cifras */
export function limpiarNumero(n) {
  const t = limpio(n, 25);
  return /^\+?[0-9*#][0-9*# ().-]*$/.test(t) && t.replace(/\D/g, '').length >= 2 ? t : '';
}

/** Comprueba y limpia una lista de contactos (también la que llega de un archivo) */
export function limpiarContactos(lista) {
  if (!Array.isArray(lista)) return [];
  const out = [], ids = new Set();
  for (const c of lista) {
    if (out.length >= MAX_CONTACTOS) break;
    if (!c || typeof c !== 'object') continue;
    const nombre = limpio(c.nombre, MAX_NOMBRE), numero = limpiarNumero(c.numero);
    if (!nombre || !numero) continue;
    let id = typeof c.id === 'string' && /^[\w-]{1,40}$/.test(c.id) && !ids.has(c.id) ? c.id : nuevoId();
    ids.add(id);
    const o = { id, nombre, numero };
    const nota = limpio(c.nota, MAX_NOTA), grupo = limpio(c.grupo, 40);
    if (nota) o.nota = nota;
    if (grupo) o.grupo = grupo;
    out.push(o);
  }
  return out;
}
export const nuevoId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- Mis contactos ----------
export const propios = () => ordenar(limpiarContactos(leer(K, [])));
export const ordenar = (l) => [...l].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

/** Guarda (nuevo o editado). Devuelve false si faltan datos o ya no caben más. */
export function guardarContacto(c) {
  const [nuevo] = limpiarContactos([c]);
  if (!nuevo) return false;
  const l = propios(), i = l.findIndex((x) => x.id === nuevo.id);
  if (i >= 0) l[i] = nuevo;
  else if (l.length >= MAX_CONTACTOS) return false;
  else l.push(nuevo);
  escribir(K, l);
  return true;
}
export const borrarContacto = (id) => escribir(K, propios().filter((x) => x.id !== id));
export const guardarPropios = (l) => escribir(K, limpiarContactos(l));

// ---------- Lista oficial ----------
let OFICIAL = [];
let cargada = false;
/** false si la lista publicada no se ha podido descargar (no confundir con una lista vacía) */
export const oficialCargada = () => cargada;
export const oficiales = () => OFICIAL;
export function ponerOficiales(lista) { OFICIAL = limpiarContactos(lista); }
export async function cargarOficiales(cargador = () => fetch('data/contactos.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null))) {
  cargada = false;
  try { const d = await cargador(); if (d?.formato === 'contactos') { ponerOficiales(d.contactos); cargada = true; } else OFICIAL = []; } catch { OFICIAL = []; }
  return OFICIAL;
}

// ---------- Búsqueda ----------
export const sinTildes = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Contactos cuyo nombre, grupo, nota o número contienen todas las palabras buscadas */
export function buscar(texto, lista = [...propios(), ...oficiales()]) {
  const palabras = sinTildes(texto).replace(/\+34/g, '').split(/\s+/)
    .map((w) => (/^[\d().-]+$/.test(w) ? w.replace(/\D/g, '') : w)).filter(Boolean); // teléfonos escritos con guiones o paréntesis
  if (!palabras.length) return lista;
  return lista.filter((c) => {
    const t = sinTildes(`${c.nombre} ${c.grupo || ''} ${c.nota || ''}`) + ' ' + c.numero.replace(/\D/g, '');
    return palabras.every((p) => t.includes(p));
  });
}
/** Enlace para llamar (solo cifras y + * #) */
export const enlaceTel = (numero) => 'tel:' + numero.replace(/[^\d+*#]/g, '').replace(/#/g, '%23');
