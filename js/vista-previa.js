// «App por tipo de registro» (administrador): la app completa como si fueras otra persona, sin tocar tus datos.
// Se importa LA PRIMERA en app.js: mientras está activa, lo que la app guarda en este móvil va a un hueco aparte,
// y no se envía nada fuera. Solo dura mientras la app sigue abierta (sessionStorage).
export const VISTAS = { eventual: 'Eventual', relevos: 'Persona a relevos', oficina: 'Horario de oficina', adjunto: 'Adjunto (maestro)', jefe: 'Jefe de relevo' };
const K = 'gsw2.vistaComo';
const leer = () => { try { const v = sessionStorage.getItem(K); return Object.hasOwn(VISTAS, v) ? v : null; } catch { return null; } };
export const vistaPrevia = leer();

/** Personas inventadas con las que se entra en cada vista */
export const PERFILES_PRUEBA = {
  eventual: { nombre: 'Eventual Prueba', tipo: 'eventual', zona: 'Colada continua', relevo: null },
  relevos: { nombre: 'Relevos Prueba', tipo: 'relevos', zona: 'Colada continua', relevo: 'A', mando: null },
  oficina: { nombre: 'Oficina Prueba', tipo: 'oficina', zona: 'Oficinas', relevo: null },
  adjunto: { nombre: 'Adjunto Prueba', tipo: 'relevos', zona: 'Colada continua', relevo: 'A', mando: { rol: 'adjunto' } },
  jefe: { nombre: 'Jefe Prueba', tipo: 'relevos', zona: 'Hornos', relevo: 'A', mando: { rol: 'jefe' } },
};

/** Bases de datos del móvil (IndexedDB): aparte en cada vista */
export const nombreBD = (n) => (vistaPrevia ? `${n}-vp-${vistaPrevia}` : n);

// Aspecto y ayuda ya vista se comparten con tu app
const COMUNES = new Set(['gsw.tema', 'gsw.texto', 'gsw2.ayudaVista']);
// Lo que ha cargado el administrador se ve en las vistas, pero desde ellas no se puede cambiar ni borrar
const SOLO_LECTURA = new Set(['gsw2.admin']);
/** Clave real donde se guarda `k` en la vista `v`. «Mi equipo» es común a las vistas de adjunto y jefe (para probar las notas) */
export function claveDe(k, v) {
  if (!v || COMUNES.has(k) || SOLO_LECTURA.has(k)) return k;
  return k === 'gsw2.equipo' ? 'vp.equipo' : `vp.${v}.${k}`;
}

if (vistaPrevia && typeof Storage !== 'undefined') {
  const P = Storage.prototype;
  const { getItem, setItem, removeItem, clear, key } = P;
  const real = (s, k) => (s === globalThis.localStorage ? claveDe(String(k), vistaPrevia) : k);
  P.getItem = function (k) { return getItem.call(this, real(this, k)); };
  const protegida = (s, k) => s === globalThis.localStorage && SOLO_LECTURA.has(String(k));
  P.setItem = function (k, v) { if (!protegida(this, k)) setItem.call(this, real(this, k), v); };
  P.removeItem = function (k) { if (!protegida(this, k)) removeItem.call(this, real(this, k)); };
  // «borrar todo» dentro de una vista borra solo esa vista
  P.clear = function () {
    if (this !== globalThis.localStorage) { clear.call(this); return; }
    const mias = [];
    for (let i = 0; i < this.length; i++) { const k = key.call(this, i); if (k.startsWith(`vp.${vistaPrevia}.`)) mias.push(k); }
    mias.forEach((k) => removeItem.call(this, k));
  };
}

/** Entra en una vista (o vuelve a tu app con null). Recarga la app. */
export function abrirVistaPrevia(v) {
  if (v) sessionStorage.setItem(K, v); else sessionStorage.removeItem(K);
  location.reload();
}
