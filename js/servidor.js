// Conexión con el servidor propio. Con URL_SERVIDOR vacía (config.js) la app funciona como siempre y no envía nada.
// En el móvil se guarda la llave de esta persona (gsw2.conexion); no va en las copias ni hay contraseñas.
import { URL_SERVIDOR, VERSION } from './config.js';
import { vistaPrevia } from './vista-previa.js';
import { perfil } from './usuario.js';
import { leer, escribir } from './almacen.js';

const K = 'gsw2.conexion';
const K_SEC = 'gsw2.secciones';

export const hayServidor = () => !!URL_SERVIDOR && !vistaPrevia;

/** Petición al servidor. Lanza un Error con `estado` (0 = no hay conexión) y un mensaje para la persona. */
export async function pedir(metodo, ruta, { cuerpo, llave } = {}) {
  let r;
  try {
    r = await fetch(URL_SERVIDOR + ruta, {
      method: metodo, cache: 'no-store', signal: AbortSignal.timeout?.(15000),
      headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
  } catch { throw Object.assign(new Error('No hay conexión con el servidor'), { estado: 0 }); }
  let datos = null;
  try { datos = await r.json(); } catch { /* respuesta sin datos */ }
  if (!r.ok) throw Object.assign(new Error(datos?.error || 'El servidor no responde bien'), { estado: r.status });
  return datos;
}

export const conexion = () => leer(K, null);
export const fichaDe = (p) => ({ nombre: p.nombre, tipo: p.tipo, zona: p.zona, relevo: p.relevo, puesto: p.puesto || '', rol: p.mando?.rol ?? null });
const firma = (p) => JSON.stringify(fichaDe(p));

function guardar(c) {
  escribir(K, c);
  globalThis.dispatchEvent?.(new Event('gsw-conexion'));
}

/** Primera conexión con el código de invitación */
export async function conectar(codigo) {
  const p = perfil();
  const r = await pedir('POST', '/v1/alta', { cuerpo: { ...fichaDe(p), codigo } });
  guardar({ llave: r.llave, yo: r.yo, firma: firma(p) });
  return r.yo;
}
/** Móvil nuevo: con el código de recuperación. El móvil antiguo deja de valer. */
export async function recuperar(codigo) {
  const r = await pedir('POST', '/v1/recuperar', { cuerpo: { codigo } });
  // la firma queda vacía: se enviará lo que diga este móvil como un cambio a aprobar
  guardar({ llave: r.llave, yo: r.yo, firma: '' });
  return r.yo;
}

const plataforma = () => (/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'iOS' : /Android/.test(navigator.userAgent) ? 'Android' : 'Otro');

/** Cuenta en el móvil cuántas veces se abre cada sección; se envía junto al uso */
export function contarSeccion(s) {
  if (!hayServidor() || !conexion()) return;
  const t = leer(K_SEC, {});
  t[s] = Math.min(50, (t[s] || 0) + 1);
  escribir(K_SEC, t);
}

let enCurso = null;
/** Envía cambios de la ficha y el uso, y trae el estado. Si no hay conexión, se reintenta otro día. */
export function sincronizar() {
  if (!hayServidor() || !conexion()?.llave) return Promise.resolve(null);
  enCurso ||= (async () => {
    const c = conexion(), p = perfil(), llave = c.llave;
    if (!p) return null;
    let yo = c.yo, enviada = c.firma;
    try {
      const f = firma(p);
      if (f !== enviada) { yo = await pedir('POST', '/v1/yo/cambios', { llave, cuerpo: fichaDe(p) }); enviada = f; }
      const secciones = leer(K_SEC, {});
      yo = await pedir('POST', '/v1/uso', { llave, cuerpo: { version: VERSION, plataforma: plataforma(), instalada: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, secciones } });
      localStorage.removeItem(K_SEC);
      if (conexion()?.llave === llave) guardar({ llave, yo, firma: enviada });
    } catch (e) {
      // 401: el administrador ha bloqueado o borrado la cuenta, o se ha pasado a otro móvil
      if (e.estado === 401 && conexion()?.llave === llave) guardar(null);
      else console.warn(e.message);
    }
    return conexion();
  })().finally(() => { enCurso = null; });
  return enCurso;
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => sincronizar());
  window.addEventListener('gsw-perfil', () => sincronizar());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
}
