// Conexión con el servidor propio. Con URL_SERVIDOR vacía (config.js) la app funciona como siempre y no envía nada.
// En el móvil se guarda la llave de esta persona (gsw2.conexion); no va en las copias ni hay contraseñas.
import { URL_SERVIDOR, VERSION } from './config.js';
import { vistaPrevia } from './vista-previa.js';
import { perfil } from './usuario.js';
import { leer, escribir } from './almacen.js';

const K = 'gsw2.conexion';
const K_SEC = 'gsw2.secciones';
export const K_SOL = 'gsw2.solicitudes';
const olvidar = () => { localStorage.removeItem(K_SEC); localStorage.removeItem(K_SOL); }; // otra persona o sin cuenta
const pasos = []; // lo que además hay que traer al sincronizar
export const alSincronizar = (fn) => pasos.push(fn);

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

/** Llave nueva de este móvil. Se guarda antes de pedir: si se pierde la respuesta, repetir con el mismo código funciona. */
let canjeando = false; // de uno en uno: dos a la vez podrían pisarse la llave
async function canjear(ruta, codigo, cuerpo) {
  if (canjeando) throw new Error('Espera, se está conectando');
  canjeando = true;
  try { return await canje(ruta, codigo, cuerpo); } finally { canjeando = false; }
}
async function canje(ruta, codigo, cuerpo) {
  codigo = String(codigo).toUpperCase().replace(/[^0-9A-Z]/g, ''); // igual que lo lee el servidor
  if (!codigo) throw new Error('Escribe el código');
  const previo = conexion();
  if (previo?.yo) throw new Error('Este móvil ya está conectado'); // p. ej. un formulario que seguía abierto
  // mientras haya un canje sin respuesta se usa SIEMPRE la misma llave, aunque se escriba mal el código
  const llave = previo?.porConfirmar ? previo.llave
    : btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  escribir(K, { llave, porConfirmar: codigo });
  try {
    const r = await pedir('POST', ruta, { cuerpo: { ...cuerpo, codigo, llave } });
    return { llave, yo: r.yo };
  } catch (e) {
    // Solo se olvida la llave si se rechaza en el primer intento; después puede ser la única que vale
    if (!previo?.porConfirmar && (e.estado === 400 || e.estado === 403)) localStorage.removeItem(K);
    throw e;
  }
}
/** Primera conexión con el código de invitación */
export async function conectar(codigo) {
  const p = perfil();
  const c = await canjear('/v1/alta', codigo, fichaDe(p));
  olvidar();
  guardar({ ...c, firma: firma(p) });
  return c.yo;
}
/** Móvil nuevo: con el código de recuperación. El móvil antiguo deja de valer. */
export async function recuperar(codigo) {
  const c = await canjear('/v1/recuperar', codigo, {});
  olvidar();
  // no se envía nada de este móvil por su cuenta: si no coincide con lo aprobado, lo decide la persona
  guardar({ ...c, firma: firma(perfil()) });
  return c.yo;
}
/** ¿Los datos de este móvil son distintos de los que tiene el servidor? */
export function noCoincide() {
  const yo = conexion()?.yo, p = perfil();
  return !!yo && !!p && !yo.cambioPendiente && yo.estado === 'activa' && ['nombre', 'tipo', 'zona', 'relevo', 'rol', 'puesto'].some((k) => (yo[k] ?? null) !== (fichaDe(p)[k] ?? null));
}
export function enviarMisDatos() { guardar({ ...conexion(), firma: '' }); return sincronizar(); }

const plataforma = () => (/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'iOS' : /Android/.test(navigator.userAgent) ? 'Android' : 'Otro');

/** Cuenta en el móvil cuántas veces se abre cada sección; se envía junto al uso */
export function contarSeccion(s) {
  if (!hayServidor() || !conexion()) return;
  const t = leer(K_SEC, {});
  t[s] = Math.min(50, (t[s] || 0) + 1);
  escribir(K_SEC, t);
}

let enCurso = null;
let otraRonda = false;
/** Envía cambios de la ficha y el uso, y trae el estado. Si no hay conexión, se reintenta otro día. */
export function sincronizar() {
  if (!hayServidor() || !conexion()?.yo) return Promise.resolve(null);
  // la ficha cambiada mientras se enviaba sale en otra ronda, sin esperar a la próxima apertura
  if (enCurso) { otraRonda = true; return enCurso; }
  enCurso = (async () => {
    const c = conexion(), p = perfil(), llave = c.llave;
    if (!p) return null;
    let yo = c.yo, enviada = c.firma;
    try {
      const f = firma(p);
      if (f !== enviada) { yo = await pedir('POST', '/v1/yo/cambios', { llave, cuerpo: fichaDe(p) }); enviada = f; }
      const secciones = leer(K_SEC, {});
      yo = await pedir('POST', '/v1/uso', { llave, cuerpo: { version: VERSION, plataforma: plataforma(), instalada: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, secciones } });
      // se restan solo las enviadas: puede haberse abierto alguna sección mientras tanto
      const quedan = leer(K_SEC, {});
      for (const [k, n] of Object.entries(secciones)) quedan[k] = Math.max(0, (quedan[k] || 0) - n);
      escribir(K_SEC, quedan);
      if (conexion()?.llave === llave) {
        guardar({ llave, yo, firma: enviada });
        for (const paso of pasos) await paso();
      }
    } catch (e) {
      // 401: el administrador ha bloqueado o borrado la cuenta, o se ha pasado a otro móvil
      if (e.estado === 401 && conexion()?.llave === llave) { olvidar(); guardar(null); }
      else console.warn(e.message);
    }
    return conexion();
  })().finally(() => {
    enCurso = null;
    const c = conexion(), p = perfil();
    if (otraRonda && c?.yo && p && firma(p) !== c.firma && navigator.onLine !== false) { otraRonda = false; return sincronizar(); }
    otraRonda = false;
  });
  return enCurso;
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => sincronizar());
  // después de que termine el guardado local (si falla y se deshace, no se envía nada)
  window.addEventListener('gsw-perfil', () => setTimeout(sincronizar, 0));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
}

/** Descarga un archivo del servidor (la copia de los datos) */
export async function bajar(ruta, llave) {
  let r;
  try { r = await fetch(URL_SERVIDOR + ruta, { cache: 'no-store', headers: { Authorization: `Bearer ${llave}` } }); } catch { throw Object.assign(new Error('No hay conexión con el servidor'), { estado: 0 }); }
  if (!r.ok) throw Object.assign(new Error('No se ha podido descargar'), { estado: r.status });
  return r.blob();
}
