// Único módulo que sabe a dónde van las sugerencias: el servidor propio si la app está conectada a él
// y, si no hay servidor, el buzón de Google Apps Script.
// Para cambiar de destino en el futuro basta con cambiar este archivo.
// Regla: una sugerencia solo pasa a «En revisión» si el buzón confirma que la ha guardado.
import { URL_SUGERENCIAS } from './config.js';
import { nueva } from './sugerencias.js';
import { vistaPrevia } from './vista-previa.js';
import * as SV from './servidor.js';

/** ¿Hay a dónde enviarlas? */
export const activo = () => (SV.hayServidor() ? SV.conexion()?.yo?.estado === 'activa' : !!URL_SUGERENCIAS && !vistaPrevia);

/** La cuenta conectada: cada sugerencia sale solo con la cuenta que la preparó */
export const cuenta = () => (SV.hayServidor() ? SV.conexion()?.yo?.id || '' : '');

/** Con servidor propio se envía ahí, con la llave de este móvil */
async function alServidor(cuerpo) {
  if (!activo()) return null;
  try { return await SV.pedir('POST', '/v1/sugerencias', { llave: SV.conexion().llave, cuerpo }); } catch { return null; }
}

const ESTADOS_BUZON = ['revision', 'aprobada', 'rechazada'];

async function hablar(cuerpo, { url, pedir = fetch, espera = 60000 } = {}) {
  if (url === undefined && SV.hayServidor()) return alServidor(cuerpo);
  url ??= URL_SUGERENCIAS;
  if (!url || vistaPrevia) return null; // envío sin activar, o vista de prueba
  const corte = new AbortController();
  const t = setTimeout(() => corte.abort(), espera);
  try {
    // text/plain evita la comprobación CORS previa que Apps Script no admite
    const r = await pedir(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(cuerpo), signal: corte.signal });
    if (!r.ok) return null;
    const j = JSON.parse(await r.text()); // un buzón sin actualizar contesta texto suelto: no vale
    return j && typeof j === 'object' && typeof j.ok === 'boolean' ? j : null;
  } catch { return null; } finally { clearTimeout(t); }
}

export const paraBuzon = (s, version) => ({
  tipo: 'sugerencia_mejora', version, id: s.id, secreto: s.secreto, fecha: s.actualizada,
  autor: s.autor, categoria: s.categoria, titulo: s.titulo, situacion: s.situacion, propuesta: s.propuesta, fotos: s.fotos,
});

/** → { resultado: 'recibida', estado } | { resultado: 'rechazada', motivo } | { resultado: 'sin_respuesta' } */
export async function enviarUna(s, version, opciones) {
  const j = await hablar(paraBuzon(s, version), opciones);
  if (j?.ok && j.id === s.id) return { resultado: 'recibida', estado: ESTADOS_BUZON.includes(j.estado) ? j.estado : 'revision' };
  if (j && !j.ok && j.definitivo) return { resultado: 'rechazada', conflicto: !!j.conflicto, motivo: String(j.error || 'No se ha podido enviar').slice(0, 200) };
  return { resultado: 'sin_respuesta' };
}

/** Estado actual en el buzón. → Map(id → estado) solo con las que existen, o null si no hay respuesta */
export async function consultar(lista, opciones) {
  const j = await hablar({ tipo: 'estado_sugerencias', consultas: lista.slice(0, 100).map((s) => ({ id: s.id, secreto: s.secreto })) }, opciones);
  if (!j?.ok || !Array.isArray(j.estados)) return null;
  return new Map(j.estados.filter((x) => ESTADOS_BUZON.includes(x.estado)).map((x) => [x.id, x.estado]));
}

const enCurso = new Set();
export const enviandose = (id) => enCurso.has(id);

/** Envía las pendientes. Cada una se vuelve a leer antes de guardar el resultado, para no pisar cambios. */
export async function enviarPendientes(almacen, version, opciones) {
  let cambios = 0;
  for (const s of await almacen.listar()) {
    if (s.estado !== 'pendiente' || enCurso.has(s.id)) continue;
    enCurso.add(s.id);
    try {
      const actual = await almacen.cambiar(s.id, (x) => (x.estado === 'pendiente' ? { ...x, intentada: true } : null));
      if (!actual) continue;
      if (SV.hayServidor() && opciones?.url === undefined && actual.cuenta !== cuenta()) {
        // se preparó con otra cuenta en este móvil: no se envía con la de ahora
        if (cuenta() && await almacen.cambiar(s.id, (x) => ({ ...x, estado: 'borrador', intentada: false, aviso: 'Se preparó con otra cuenta: revísala y envíala otra vez' }))) cambios++;
        continue;
      }
      const r = await enviarUna(actual, version, opciones);
      if (r.resultado === 'sin_respuesta') continue;
      const hecho = await almacen.cambiar(s.id, (x) => {
        if (x.estado !== 'pendiente' || x.actualizada !== actual.actualizada) return null; // se ha cambiado mientras tanto
        if (r.resultado === 'recibida') return { ...x, estado: r.estado, enviada: new Date().toISOString(), aviso: '' };
        const borrador = { ...x, estado: 'borrador', intentada: false, aviso: r.motivo };
        return r.conflicto ? null : borrador;
      });
      if (hecho) cambios++;
      else if (r.conflicto) {
        // queda como borrador con identificador nuevo: enviarla otra vez crea una sugerencia distinta
        const otra = nueva();
        await almacen.guardar({ ...actual, id: otra.id, secreto: otra.secreto, estado: 'borrador', intentada: false, aviso: r.motivo });
        await almacen.borrar(actual.id);
        cambios++;
      }
    } finally { enCurso.delete(s.id); }
  }
  return cambios;
}

/** Trae los cambios de estado hechos por quien revisa */
export async function actualizarEstados(almacen, opciones) {
  const enviadas = (await almacen.listar()).filter((s) => s.enviada);
  if (!enviadas.length) return 0;
  const estados = new Map();
  for (let i = 0; i < enviadas.length; i += 100) {
    const parte = await consultar(enviadas.slice(i, i + 100), opciones);
    if (!parte) return 0;
    parte.forEach((v, k) => estados.set(k, v));
  }
  let cambios = 0;
  for (const s of enviadas) {
    const nuevo = estados.get(s.id);
    if (nuevo && nuevo !== s.estado && await almacen.cambiar(s.id, (x) => ({ ...x, estado: nuevo }))) cambios++;
  }
  return cambios;
}
