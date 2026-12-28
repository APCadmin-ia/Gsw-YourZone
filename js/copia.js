// Copia de los datos del perfil en Excel: descargar (antes de cambiar de perfil o cuando se quiera)
// y volver a cargarla desde Ajustes. El archivo se trata como dato NO fiable: se valida todo.
import * as D from './datos.js';
import * as P from './personal.js';
import * as O from './oficina.js';
import * as E from './eventual.js';
import * as ER from './eventual-reglas.js';
import { conEscalon } from './eventual-nomina.js';
import * as B from './bajas.js';
import * as X from './economico.js';
import * as CO from './contactos.js';
import { crearXlsx, leerXlsx } from './excel.js';
import { normalizarPerfil } from './usuario.js';
import { TIPOS } from './zonas.js';
import { VERSION, LIMITES } from './config.js';

const HOJA_COPIA = 'Copia';
const TROZO = 30000; // una celda de Excel admite hasta 32.767 caracteres
const K_DATOS = { relevos: ['gsw2.cambios', 'gsw2.bajas'], oficina: ['gsw2.vacaciones', 'gsw2.horasExtra', 'gsw2.bajas'], eventual: ['gsw2.jornadas', 'gsw2.eventual', 'gsw2.bajas'] }; // las bajas son de la persona: van con cualquier tipo
const K_TODAS = ['gsw2.perfil', 'gsw2.notas', 'gsw2.economico', 'gsw2.contactos', 'gsw2.comparaciones', ...new Set(Object.values(K_DATOS).flat())];
const MAX_BYTES = LIMITES.archivoMB * 1024 * 1024;
const MAX_JSON = Math.floor(MAX_BYTES / 2); // caracteres de la copia oculta

/** Error con un mensaje pensado para enseñarlo tal cual a la persona */
export class ErrorCopia extends Error {}
/** Algo falló y además no se pudo dejar todo como estaba (caso muy raro: móvil sin espacio) */
export class ErrorRecuperacion extends Error {}

/**
 * Ejecuta cambios en el perfil y sus datos como un todo: si algo falla (por ejemplo, el móvil sin espacio),
 * se deja todo exactamente como estaba y se vuelve a lanzar el error.
 * Al restaurar, primero se quita lo nuevo (libera espacio) y después se escribe lo anterior.
 */
export function transaccion(fn) {
  const antes = K_TODAS.map((k) => [k, localStorage.getItem(k)]);
  try { return fn(); } catch (err) {
    let completo = true;
    for (const [k, v] of antes) {
      try { if (localStorage.getItem(k) !== v) localStorage.removeItem(k); } catch { completo = false; }
    }
    for (const [k, v] of antes) {
      if (v === null) continue;
      try { localStorage.setItem(k, v); } catch { completo = false; }
    }
    if (!completo) throw new ErrorRecuperacion('No se pudieron recuperar todos los datos', { cause: err });
    throw err;
  }
}

const diaSem = (k) => D.DIAS[D.deIso(k).getDay()];
const fechaEs = (k) => k.split('-').reverse().join('/');
const siNo = (b) => (b ? 'Sí' : 'No');

/** Datos del perfil actual (solo los de su tipo + notas) */
export function datosActuales(tipo) {
  const d = { notas: P.notas(), economico: X.usuario(), contactos: CO.propios() };
  if (tipo === 'relevos') { d.cambios = P.cambios(); d.bajas = B.bajas(); }
  if (tipo === 'oficina') { d.vacaciones = O.vacaciones(); d.horasExtra = O.horasExtra(); d.bajas = B.bajas(); }
  if (tipo === 'eventual') { d.jornadas = E.jornadas(); d.bajas = B.bajas(); }
  // la trayectoria de eventual acompaña a la persona aunque ya sea fija
  else if (E.jornadas().length) d.jornadas = E.jornadas();
  if (ER.hayConfig()) d.eventual = ER.config();
  return d;
}

/** Borra los datos de trabajo del perfil (al cambiar de tipo se empieza de cero). Las notas se conservan. */
export function borrarDatosTipo(conservar = []) {
  Object.values(K_DATOS).flat().filter((k) => !conservar.includes(k)).forEach((k) => localStorage.removeItem(k));
}

export function nombreArchivo(p) {
  const n = (p.nombre || 'perfil').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
  return `GSW_YourZone_${TIPOS[p.tipo]?.corto.replace(/\W+/g, '') || p.tipo}_${n}_${D.iso(D.hoy())}.xlsx`;
}

/** Crea el Excel con hojas legibles y una hoja oculta "Copia" para volver a cargarlo */
export function crearCopia(p, datos = datosActuales(p.tipo)) {
  const hoy = D.hoy();
  const copia = { app: 'gsw-yourzone', formato: 'copia-perfil', version: 1, appVersion: VERSION, exportado: new Date().toISOString(),
    perfil: { nombre: p.nombre, tipo: p.tipo, zona: p.zona, relevo: p.relevo, puesto: p.puesto, horario: p.horario || null, historialZonas: p.historialZonas || [], historialRelevos: p.historialRelevos || [], mando: p.mando || null }, datos };
  const hojas = [{ nombre: 'Perfil', anchos: [26, 44], filas: [
    ['Dato', 'Valor'], ['Nombre', p.nombre], ['Tipo de trabajador', TIPOS[p.tipo].nombre], ['Zona', p.zona],
    ...(p.relevo ? [['Relevo', p.relevo]] : []), ['Puesto', p.puesto || ''],
    ...(p.tipo === 'oficina' ? [['Horario de oficina', p.horario ? O.HORARIOS_NOMBRE[p.horario] : 'Según la zona']] : []),
    ...(p.historialZonas?.length > 1 ? [['Cambios de zona', p.historialZonas.map((x) => `${x.zona} desde ${fechaEs(x.desde)}`).join(' · ')]] : []),
    ['Fecha de la copia', fechaEs(D.iso(hoy))], ['Versión de la app', VERSION],
    ['Aviso', 'Para recuperar estos datos: Ajustes > Mis datos > Cargar datos. No modifiques la hoja oculta «Copia».'],
  ] }];
  if (p.tipo === 'relevos') {
    hojas.push({ nombre: 'Mis cambios', anchos: [12, 11, 8, 18, 12, 40], filas: [['Fecha', 'Día', 'Relevo', 'Tipo', 'Turno nuevo', 'Nota'],
      ...Object.entries(datos.cambios || {}).sort(([a], [b]) => a.localeCompare(b)).map(([k, c]) => [fechaEs(k), diaSem(k), c.relevo, P.TIPOS_CAMBIO[c.tipo]?.nombre || c.tipo, c.turno ? D.NOMBRE_TURNO[c.turno] : '', c.nota || ''])] });
  }
  if (p.tipo === 'oficina') {
    hojas.push({ nombre: 'Vacaciones', anchos: [12, 11, 8], filas: [['Fecha', 'Día', 'Año'], ...(datos.vacaciones || []).map((k) => [fechaEs(k), diaSem(k), +k.slice(0, 4)])] });
    hojas.push({ nombre: 'Horas extra', anchos: [12, 11, 8, 40], filas: [['Fecha', 'Día', 'Horas', 'Nota'],
      ...Object.entries(datos.horasExtra || {}).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [fechaEs(k), diaSem(k), v.horas, v.nota || ''])] });
  }
  if (p.tipo !== 'eventual') {
    hojas.push({ nombre: 'Bajas', anchos: [12, 12, 36], filas: [['Desde', 'Hasta', 'Motivo'],
      ...(datos.bajas || []).map((b) => [fechaEs(b.desde), b.hasta ? fechaEs(b.hasta) : 'Sigue de baja', B.TIPOS_BAJA[b.tipo]?.nombre || b.tipo])] });
  }
  if (p.tipo === 'eventual') {
    const js = conEscalon((datos.jornadas || []).map((j) => E.detalle(j, hoy)), datos.eventual || ER.config());
    hojas.push({ nombre: 'Días trabajados', anchos: [12, 11, 10, 8, 7, 8, 12, 22, 18, 9, 7, 7, 9], filas: [['Fecha', 'Día', 'Turno', 'Relevo', 'Noche', 'Festivo', 'Estado', 'Puesto', 'Zona', 'Escalón', 'TPP', 'Horas', 'Extra'],
      ...js.map((x) => [fechaEs(x.fecha), diaSem(x.fecha), D.NOMBRE_TURNO[x.turno], x.relevos.join(', '), siNo(x.noche), siNo(x.festivo), { trabajado: 'Trabajado', pendiente: 'Pendiente', anulado: 'Anulado' }[x.estado], x.puesto, x.zona, x.escalonCalc ?? '', x.tpp ?? '', x.horas, x.extra])] });
    const meses = [...new Set(js.map((x) => x.fecha.slice(0, 7)))].sort();
    hojas.push({ nombre: 'Resumen por mes', anchos: [16, 7, 11, 11, 9, 8, 8, 9], filas: [['Mes', 'Días', 'Trabajados', 'Pendientes', 'Mañanas', 'Tardes', 'Noches', 'Festivos'],
      ...meses.map((k) => { const [a, m] = k.split('-').map(Number); const c = E.contador(a, m - 1, datos.jornadas, hoy); return [`${D.MESES[m - 1]} ${a}`, c.total, c.trabajados, c.pendientes, c.M, c.T, c.N, c.festivos]; })] });
  }
  if (datos.contactos?.length) hojas.push({ nombre: 'Mis contactos', anchos: [32, 18, 40], filas: [['Nombre', 'Número', 'Nota'], ...datos.contactos.map((x) => [x.nombre, x.numero, x.nota || ''])] });
  hojas.push({ nombre: 'Notas', anchos: [12, 60], filas: [['Fecha', 'Nota'], ...(datos.notas || []).map((n) => [n.fecha ? fechaEs(n.fecha) : '', n.texto])] });
  const json = JSON.stringify(copia);
  // Comprobación: la copia se tiene que poder volver a cargar tal cual
  if (json.length > MAX_JSON) throw new Error('Tienes demasiados datos para una sola copia: borra notas antiguas');
  validarCopia(JSON.parse(json));
  const trozos = [];
  for (let i = 0; i < json.length; i += TROZO) trozos.push([json.slice(i, i + TROZO)]);
  hojas.push({ nombre: HOJA_COPIA, oculta: true, anchos: [30], filas: [['No modificar: copia de seguridad para volver a cargar en GSW YourZone'], ...trozos] });
  const blob = crearXlsx(hojas);
  if (blob.size > MAX_BYTES) throw new Error('Tienes demasiados datos para una sola copia: borra notas antiguas');
  return blob;
}

export function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Valida los datos de una copia. Devuelve solo lo que es correcto (lo demás se descarta). */
export function validarCopia(c) {
  if (!c || typeof c !== 'object' || c.app !== 'gsw-yourzone' || c.formato !== 'copia-perfil') throw new Error('Este archivo no es una copia de GSW YourZone');
  if (c.version !== 1) throw new Error('Esta copia es de una versión que esta app no reconoce');
  const perfil = normalizarPerfil({ ...c.perfil, id: 'copia' });
  if (!perfil) throw new Error('El perfil de la copia no es válido');
  const d = c.datos && typeof c.datos === 'object' ? c.datos : {};
  const datos = { notas: limpiarNotas(d.notas), economico: X.limpiarUsuario(d.economico), contactos: CO.limpiarContactos(d.contactos) };
  if (perfil.tipo === 'relevos') { datos.cambios = limpiarCambios(d.cambios); datos.bajas = B.limpiarBajas(d.bajas); }
  if (perfil.tipo === 'oficina') { datos.vacaciones = O.limpiarVacaciones(d.vacaciones); datos.horasExtra = O.limpiarHoras(d.horasExtra); datos.bajas = B.limpiarBajas(d.bajas); }
  if (perfil.tipo === 'eventual') { datos.jornadas = E.limpiarJornadas(d.jornadas); datos.bajas = B.limpiarBajas(d.bajas); }
  else if (d.jornadas !== undefined) datos.jornadas = E.limpiarJornadas(d.jornadas);
  if (d.eventual !== undefined) datos.eventual = ER.limpiarConfig(d.eventual);
  if (d.economico === undefined) delete datos.economico; // copia sin datos de nómina: los actuales se conservan
  if (d.bajas === undefined) delete datos.bajas; // copia antigua sin bajas: las actuales no se tocan
  return { perfil, datos, exportado: typeof c.exportado === 'string' ? c.exportado.slice(0, 30) : null };
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fechaOk = (k) => typeof k === 'string' && FECHA.test(k) && D.iso(D.deIso(k)) === k;
const txt = (s, max = LIMITES.texto) => String(s ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
function limpiarCambios(o) {
  const out = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  for (const [k, c] of Object.entries(o).slice(0, LIMITES.registros)) {
    if (!fechaOk(k) || !c || !D.RELEVOS.includes(c.relevo) || !P.TIPOS_CAMBIO[c.tipo]) continue;
    if (c.tipo === 'cambio' && !['M', 'T', 'N', 'L'].includes(c.turno)) continue;
    out[k] = { relevo: c.relevo, tipo: c.tipo, ...(c.tipo === 'cambio' ? { turno: c.turno } : {}), ...(c.nota ? { nota: txt(c.nota) } : {}) };
  }
  return out;
}
function limpiarNotas(l) {
  if (!Array.isArray(l)) return [];
  return l.slice(0, LIMITES.notas).filter((n) => n && typeof n.texto === 'string' && n.texto.trim())
    .map((n) => ({ id: typeof n.id === 'string' && /^[\w-]{1,40}$/.test(n.id) ? n.id : P.nuevaIdNota(), fecha: fechaOk(n.fecha) ? n.fecha : '', texto: txt(n.texto, LIMITES.nota), visto: !!n.visto }));
}

/** Lee el archivo Excel elegido por la persona y devuelve la copia validada */
export async function leerCopia(file) {
  if (!file) throw new Error('No se ha elegido ningún archivo');
  if (file.size > MAX_BYTES) throw new Error(`El archivo es demasiado grande (máximo ${LIMITES.archivoMB} MB)`);
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Elige el archivo Excel (.xlsx) que descargaste de la app');
  const { hojas } = await leerXlsx(await file.arrayBuffer(), [HOJA_COPIA]);
  const filas = hojas[HOJA_COPIA];
  if (!filas) throw new Error('Este archivo no es una copia de GSW YourZone');
  const json = filas.slice(1).map((f) => (typeof f?.[0] === 'string' ? f[0] : '')).join('');
  if (json.length > MAX_JSON) throw new Error('La copia es demasiado grande');
  let c;
  try { c = JSON.parse(json); } catch { throw new Error('La copia está dañada o se ha modificado'); }
  return validarCopia(c);
}

/** Aplica una copia ya validada: sustituye los datos de trabajo y añade las notas que falten */
export function aplicarCopia(copia) {
  const d = copia.datos;
  // Se calcula antes de tocar nada: si las notas o los contactos no caben, no se cambia ningún dato
  const clave = (x) => `${x.nombre}|${x.numero}`;
  const mios = CO.propios(), faltan = [];
  // Ninguna nota se pierde: si el mío no tiene, se le pone la de la copia; si las dos son distintas, se guardan ambos
  for (const x of d.contactos || []) {
    const iguales = [...mios, ...faltan].filter((y) => clave(y) === clave(x));
    if (!iguales.length) faltan.push(x);
    else if (x.nota && !iguales.some((y) => y.nota === x.nota)) {
      const sin = iguales.find((y) => !y.nota);
      if (sin) sin.nota = x.nota;
      else faltan.push({ ...x, id: CO.nuevoId() });
    }
  }
  if (mios.length + faltan.length > CO.MAX_CONTACTOS) {
    throw new ErrorCopia(`Con esta copia tendrías ${mios.length + faltan.length} contactos y el máximo es ${CO.MAX_CONTACTOS}: borra algunos antes de cargarla`);
  }
  const actuales = P.notas();
  const ids = new Set(actuales.map((n) => n.id));
  const mismas = new Set(actuales.map((n) => n.fecha + '|' + n.texto));
  // Una nota de la copia con otro texto no se descarta aunque su identificador ya exista: se guarda con uno nuevo
  const nuevas = d.notas.filter((n) => !mismas.has(n.fecha + '|' + n.texto)).map((n) => (ids.has(n.id) ? { ...n, id: P.nuevaIdNota() } : n));
  if (actuales.length + nuevas.length > LIMITES.notas) {
    throw new ErrorCopia(`Con esta copia tendrías ${actuales.length + nuevas.length} notas y el máximo es ${LIMITES.notas}: borra algunas antes de cargarla`);
  }
  borrarDatosTipo([...(d.bajas === undefined ? ['gsw2.bajas'] : []), ...(d.jornadas === undefined ? ['gsw2.jornadas'] : []), ...(d.eventual === undefined && d.jornadas === undefined ? ['gsw2.eventual'] : [])]); // lo que la copia no trae no se toca
  // contratos y días van juntos: una copia con días y sin contratos no se mezcla con los de este móvil.
  // La comparación con la nómina era de los datos de antes.
  localStorage.removeItem('gsw2.comparaciones');
  // si la copia trae datos de nómina (aunque estén vacíos), sustituyen a los actuales: no se mezclan con datos ajenos
  if (d.economico) X.guardarUsuario(d.economico);
  if (d.cambios) P.escribir('gsw2.cambios', d.cambios);
  if (d.vacaciones) O.guardarVacaciones(d.vacaciones);
  if (d.horasExtra) O.guardarTodasHoras(d.horasExtra);
  if (d.bajas) B.guardarBajas(d.bajas);
  if (d.jornadas) E.guardarTodas(d.jornadas);
  if (d.eventual) ER.guardarConfig(d.eventual);
  if (nuevas.length) P.escribir('gsw2.notas', [...actuales, ...nuevas]);
  // Contactos: igual que las notas, se suman los que falten
  if (d.contactos?.length) CO.guardarPropios([...mios, ...faltan]);
  return { notasNuevas: nuevas.length };
}

/** Resumen corto de lo que contiene una copia (para el cuadro de confirmación) */
export function resumenCopia(c) {
  const d = c.datos, partes = [];
  if (d.cambios) partes.push(`${Object.keys(d.cambios).length} cambios de turno o días libres`);
  if (d.vacaciones) partes.push(`${d.vacaciones.length} días de vacaciones`);
  if (d.horasExtra) partes.push(`${Object.keys(d.horasExtra).length} días con horas extra`);
  if (d.bajas?.length) partes.push(`${d.bajas.length} ${d.bajas.length === 1 ? 'baja' : 'bajas'}`);
  if (d.eventual?.contratos.length) partes.push(`${d.eventual.contratos.length} ${d.eventual.contratos.length === 1 ? 'contrato' : 'contratos'}`);
  if (d.jornadas) partes.push(`${d.jornadas.length} días de trabajo`);
  if (d.contactos?.length) partes.push(`${d.contactos.length} ${d.contactos.length === 1 ? 'contacto' : 'contactos'}`);
  partes.push(`${d.notas.length} notas`);
  return partes.join(', ');
}
