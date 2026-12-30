// Avisos que suenan en este móvil. Solo con servidor propio y después de que la persona los active.
import * as S from './servidor.js';
import { leer, escribir } from './almacen.js';

const K = 'gsw2.avisos';

export const soportados = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in globalThis && 'Notification' in globalThis;
/** En iPhone solo funcionan con la app añadida a la pantalla de inicio */
export const faltaInstalar = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.standalone !== true && !matchMedia('(display-mode: standalone)').matches;
export const activos = () => soportados() && leer(K, false) === true && Notification.permission === 'granted';

const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const igual = (a, b) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i]);

async function apuntar() {
  const llave = S.conexion()?.llave;
  const reg = await navigator.serviceWorker.ready;
  const clave = bytes((await S.pedir('GET', '/v1/avisos/clave', { llave })).clave);
  let sub = await reg.pushManager.getSubscription();
  // si el servidor se ha reinstalado tiene otra clave y hay que empezar de nuevo
  if (sub && !igual(sub.options?.applicationServerKey, clave)) { await sub.unsubscribe(); sub = null; }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
  const { endpoint, keys } = sub.toJSON();
  await S.pedir('POST', '/v1/avisos', { llave, cuerpo: { endpoint, p256dh: keys.p256dh, auth: keys.auth } });
}

export async function activar() {
  // lo primero, sin esperas: el iPhone solo pregunta si viene directamente del toque
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Has denegado los avisos: actívalos en los ajustes del móvil');
  await apuntar();
  escribir(K, true);
}

export async function desactivar() {
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (sub) {
    const enServidor = await S.pedir('POST', '/v1/avisos/quitar', { llave: S.conexion()?.llave, cuerpo: { endpoint: sub.endpoint } }).then(() => true, () => false);
    // basta con que se dé de baja en uno de los dos sitios para que no lleguen
    if (!(await sub.unsubscribe().catch(() => false)) && !enServidor) throw new Error('No se han podido quitar. Prueba con conexión.');
  }
  escribir(K, false);
}

export async function probar() {
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  await S.pedir('POST', '/v1/avisos/probar', { llave: S.conexion()?.llave, cuerpo: { endpoint: sub?.endpoint || '' } });
}

// Una vez cada vez que se abre la app se vuelve a apuntar el móvil (por si cambió de cuenta o de servidor)
let hecho = null;
S.alSincronizar(async () => {
  const llave = S.conexion()?.llave;
  if (!activos() || hecho === llave) return;
  try { await apuntar(); hecho = llave; } catch (e) { console.warn(e.message); }
});

// si llega un aviso con la app abierta, se trae lo nuevo
if (soportados()) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'sincronizar') S.sincronizar(); });
