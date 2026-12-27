// Cambios del administrador (parte sin pantalla, se puede probar en Node).
// Lo que el administrador carga se guarda SOLO en su móvil (gsw2.admin) y se usa encima de lo publicado.
// Para que llegue a todos hay que publicarlo: la sección de administrador crea un «paquete» con los cambios
// y tools/aplicar_paquete.mjs lo convierte en archivos de la app.
// Cada cambio recuerda la huella de lo publicado cuando se hizo: si después se publica algo distinto,
// el cambio local se descarta solo para no tapar la versión nueva.
import { leer, escribir } from './almacen.js';

export const K_ADMIN = 'gsw2.admin';
const vacio = () => ({ calendarios: {}, economico: null, contactos: null });

export function huella(o) {
  const s = JSON.stringify(o ?? null);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${s.length}-${h.toString(36)}`;
}

export function cambios() {
  const c = leer(K_ADMIN, null);
  return c && typeof c === 'object' ? { ...vacio(), ...c, calendarios: { ...(c.calendarios || {}) } } : vacio();
}
export const guardar = (c) => escribir(K_ADMIN, c);
export const hayCambios = (c = cambios()) => Object.keys(c.calendarios).length > 0 || !!c.economico || !!c.contactos;

/**
 * Devuelve el dato a usar: el cambio local si sigue siendo válido, o null si se usa lo publicado.
 * Descarta el cambio si lo publicado ya es igual o ha cambiado desde que se hizo.
 */
export function vigente(cambio, publicado) {
  if (!cambio || cambio.datos === undefined) return { datos: null, descartar: false };
  if (huella(cambio.datos) === huella(publicado) || cambio.base !== huella(publicado)) return { datos: null, descartar: true };
  return { datos: cambio.datos, descartar: false };
}

// ---------------------------------------------------------------- Tablas de sueldos
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const CAMPOS_ESCALON = [
  ['salario_base_dia', 'Salario base/día'], ['salario_hora', 'Salario hora'], ['nocturno_hora', 'Nocturno hora'],
  ['mes_y_pagas', 'Mes y pagas'], ['plus_sdf_hora', 'Plus SDF hora'], ['calculo_horas_extra_mes', 'Base horas extra/mes'],
];
const mesAnterior = (ym) => {
  const [a, m] = ym.split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
};

/** Tabla nueva a partir de otra, subiendo todos los importes un porcentaje */
export function tablaNueva(base, desde, pct) {
  const k = 1 + pct / 100, sube = (n) => r2(n * k);
  const t = JSON.parse(JSON.stringify(base));
  t.id = desde; t.desde = desde; t.hasta = null;
  t.nombre = `Tabla desde ${desde}${pct ? ` (${String(pct).replace('.', ',')} % sobre ${base.id})` : ''}`;
  for (const e of t.escalones) for (const [c] of CAMPOS_ESCALON) e[c] = sube(e[c]);
  for (const q of t.quinquenios) { q.fijo_mes = sube(q.fijo_mes); if (q.valor_hora) q.valor_hora = sube(q.valor_hora); }
  for (const x of t.tpp || []) x.euros_hora = sube(x.euros_hora);
  return t;
}

/** Añade una tabla a los datos económicos cerrando las anteriores (las que empiezan igual o después se sustituyen) */
export function ponerTabla(datos, tabla) {
  const d = JSON.parse(JSON.stringify(datos));
  d.tablas = d.tablas.filter((t) => t.desde < tabla.desde);
  for (const t of d.tablas) if (!t.hasta || t.hasta >= tabla.desde) t.hasta = mesAnterior(tabla.desde);
  d.tablas.push(tabla);
  d.tablas.sort((a, b) => a.desde.localeCompare(b.desde));
  return d;
}

// ---------------------------------------------------------------- Paquete para publicar
export const paquete = (c, extra = {}) => ({
  formato: 'gsw-admin', version: 1, fecha: new Date().toISOString(),
  calendarios: Object.fromEntries(Object.entries(c.calendarios).map(([a, x]) => [a, x.datos])),
  economico: c.economico?.datos || null,
  contactos: c.contactos?.datos || null,
  ...extra,
});
