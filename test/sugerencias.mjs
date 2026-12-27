// Pruebas de «Sugerencias de mejora»: modelo, envío desde la app y buzón (Code.gs con los servicios de Google simulados).
// Uso: node test/sugerencias.mjs
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
const S = await import('../js/sugerencias.js');
const EN = await import('../js/sugerencias-envio.js');

let ok = 0, ko = 0;
const t = (nombre, cond, info = '') => { if (cond) ok++; else { ko++; console.log('✗', nombre, info); } };

// ---------- Buzón simulado ----------
const hojas = {}, correos = [], props = {};
let falloCorreo = false;
function crearHoja() {
  const d = [];
  const rango = (f, c, nf = 1, nc = 1) => {
    const r = {
      getValue: () => d[f - 1]?.[c - 1] ?? '',
      getValues: () => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_, j) => d[f - 1 + i]?.[c - 1 + j] ?? '')),
      setValue: (v) => { (d[f - 1] ||= [])[c - 1] = v; return r; },
      setValues: (vs) => { vs.forEach((x, i) => x.forEach((v, j) => { (d[f - 1 + i] ||= [])[c - 1 + j] = v; })); return r; },
    };
    for (const m of ['setFontWeight', 'setBackground', 'setFontColor', 'setWrap', 'setDataValidation']) r[m] = () => r;
    return r;
  };
  return { datos: d, appendRow: (x) => d.push([...x]), getLastRow: () => d.length, getLastColumn: () => d[0]?.length || 0, getRange: rango, setFrozenRows() {}, setColumnWidth() {}, isColumnHiddenByUser: () => true, hideColumns() {}, setName() {} };
}
const blob = (bytes, tipo, nombre = '') => { const b = { getName: () => nombre, setName: (n) => { nombre = n; return b; }, getBlob: () => b, getUrl: () => 'url:' + nombre }; return b; };
function carpeta(id) {
  const archivos = [];
  return { getId: () => id, isTrashed: () => false, createFile: (b) => { archivos.push(b); return b; }, createFolder: (n) => (carpetas[n] = carpeta(n)), getFiles: () => { let i = 0; return { hasNext: () => i < archivos.length, next: () => archivos[i++] }; }, archivos };
}
const carpetas = {};
const imagen = () => ({ getWidth: () => 1600, getHeight: () => 1200, setWidth() { return this; }, setHeight() { return this; } });
const parrafo = { setHeading() { return this; } };
const google = {
  console: { error() {}, warn() {} },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  SpreadsheetApp: {
    getActiveSpreadsheet: () => ({ getSheetByName: (n) => hojas[n] || null, insertSheet: (n) => (hojas[n] = crearHoja()) }),
    newDataValidation: () => ({ requireValueInList() { return this; }, build: () => ({}) }),
    flush() {},
  },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'pruebas@example.com' }) },
  Utilities: {
    DigestAlgorithm: { SHA_256: 1 }, computeDigest: (_, x) => [...createHash('sha256').update(x).digest()],
    base64Encode: (x) => Buffer.from(x).toString('base64'), base64Decode: (x) => [...Buffer.from(x, 'base64')],
    newBlob: blob, formatDate: () => '27/12/2026',
  },
  DriveApp: {
    getFoldersByName: (n) => ({ hasNext: () => !!carpetas[n], next: () => carpetas[n] }), createFolder: (n) => (carpetas[n] = carpeta(n)),
    getFolderById: (id) => carpetas[id], getFileById: () => ({ getAs: () => blob([], 'application/pdf'), setTrashed() {} }),
  },
  DocumentApp: { ParagraphHeading: {}, create: () => ({ getId: () => 'doc', saveAndClose() {}, getBody: () => ({ appendImage: imagen, appendParagraph: () => parrafo, appendTable() {} }) }) },
  UrlFetchApp: { fetch: () => ({ getBlob: () => blob([], 'image/png') }) },
  MailApp: { sendEmail: (m) => { if (falloCorreo) throw new Error('cuota'); correos.push(m); } },
};
vm.createContext(google);
vm.runInContext(readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8'), google);
const buzon = async (_, o) => { const r = google.doPost({ postData: { contents: o.body } }); return { ok: true, text: async () => r.s }; };
const opciones = { url: 'x', pedir: buzon };

// ---------- Modelo ----------
const foto = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
const completa = () => ({ ...S.nueva(), categoria: 'Seguridad', titulo: 'Barandilla', situacion: 'No hay\nbarandilla', propuesta: 'Ponerla', fotos: [foto] });
const persona = { id: 'u-1234', nombre: 'Juan García', tipo: 'relevos', zona: 'Acería', relevo: 'A', puesto: '' };
t('identificadores del formato que espera el buzón', /^s-[0-9a-f]{32}$/.test(S.nueva().id) && /^[0-9a-f]{64}$/.test(S.nueva().secreto));
t('dice lo que falta', S.faltan(S.nueva()).length === 4 && S.faltan(completa()).length === 0);
t('vacía no se guarda como borrador', !S.conContenido(S.nueva()));
t('solo entran fotos JPEG', S.limpiar({ ...completa(), fotos: ['data:text/html,x', foto, foto, foto, foto] }).fotos.length === 3);
t('solo se editan borradores y pendientes', S.editable({ estado: 'borrador' }) && S.editable({ estado: 'pendiente' }) && !S.editable({ estado: 'revision' }));

// ---------- App y buzón ----------
const mapa = new Map();
const almacen = { listar: async () => [...mapa.values()].map((x) => structuredClone(x)), leer: async (id) => structuredClone(mapa.get(id)), guardar: async (x) => { mapa.set(x.id, structuredClone(x)); }, borrar: async (id) => { mapa.delete(id); },
  cambiar: async (id, fn) => { const x = mapa.get(id); const n = x ? fn(structuredClone(x)) : null; if (n) mapa.set(id, structuredClone(n)); return n; } };
const s1 = S.preparar(completa(), persona);
await almacen.guardar(s1);

await EN.enviarPendientes(almacen, '3.1.0', { url: 'x', pedir: async () => { throw new Error('sin red'); } });
t('sin red queda pendiente', mapa.get(s1.id).estado === 'pendiente');
await EN.enviarPendientes(almacen, '3.1.0', { url: 'x', pedir: async () => ({ ok: true, text: async () => 'ok' }) });
t('un buzón sin actualizar (texto «ok») no la da por enviada', mapa.get(s1.id).estado === 'pendiente');

await EN.enviarPendientes(almacen, '3.1.0', opciones);
const hm = () => hojas['Sugerencias de mejora'].datos;
t('recibida pasa a «En revisión»', mapa.get(s1.id).estado === 'revision' && !!mapa.get(s1.id).enviada);
t('una fila en la hoja', hm().length === 2 && hm()[1][11] === 'En revisión' && hm()[1][1] === 'Juan García' && hm()[1][3] === 'A');
t('la clave no se guarda tal cual', !JSON.stringify(hm()).includes(s1.secreto));
t('correo con PDF al correo de Configuración', correos.length === 1 && correos[0].to === 'pruebas@example.com' && correos[0].attachments.length === 1 && hm()[1][12] === 'Enviado');

const r = await EN.enviarUna(s1, '3.1.0', opciones);
t('reenviar la misma no la duplica ni repite el correo', r.resultado === 'recibida' && hm().length === 2 && correos.length === 1);
t('otra clave con el mismo id se rechaza', (await EN.enviarUna({ ...s1, secreto: 'a'.repeat(64) }, '3.1.0', opciones)).resultado === 'rechazada');

hm()[1][11] = 'Aprobada';
await EN.actualizarEstados(almacen, opciones);
t('el cambio de estado en la hoja llega a la app', mapa.get(s1.id).estado === 'aprobada');
t('sin la clave no se ve el estado', (await EN.consultar([{ id: s1.id, secreto: 'b'.repeat(64) }], opciones)).size === 0);

falloCorreo = true;
const s2 = S.preparar({ ...completa(), titulo: '=HYPERLINK("x")', fotos: [] }, persona);
await almacen.guardar(s2);
await EN.enviarPendientes(almacen, '3.1.0', opciones);
t('si falla el correo, la sugerencia queda guardada', mapa.get(s2.id).estado === 'revision' && hm()[2][12] === 'Error|1');
t('las fórmulas se neutralizan', hm()[2][7].startsWith("'="));
falloCorreo = false;
const s3 = S.preparar(completa(), persona);
await almacen.guardar(s3);
await EN.enviarPendientes(almacen, '3.1.0', opciones);
t('el correo pendiente se reintenta', hm()[2][12] === 'Enviado' && correos.length === 3);

const mala = S.preparar(completa(), persona);
mala.fotos = ['data:image/jpeg;base64,' + Buffer.from('<html>').toString('base64')];
t('una foto que no es JPEG se rechaza', (await EN.enviarUna(mala, '3.1.0', opciones)).resultado === 'rechazada');
await almacen.guardar(mala);
await EN.enviarPendientes(almacen, '3.1.0', opciones);
t('la rechazada vuelve a borrador con el motivo', mapa.get(mala.id).estado === 'borrador' && /foto/.test(mapa.get(mala.id).aviso));

// corregida tras perderse la respuesta: la hoja no se modifica y queda como borrador nuevo
const antes = hm().length, nCorreos = correos.length;
const s4 = S.preparar(completa(), persona);
await EN.enviarUna(s4, '3.1.0', opciones);
await almacen.guardar({ ...s4, titulo: 'Barandilla corregida', actualizada: 'otra' });
await EN.enviarPendientes(almacen, '3.1.0', opciones);
const corregida = [...mapa.values()].find((x) => x.titulo === 'Barandilla corregida');
t('la corrección no pisa lo recibido ni se pierde', hm().length === antes + 1 && correos.length === nCorreos + 1 && !mapa.has(s4.id) && corregida.estado === 'borrador' && corregida.id !== s4.id && !!corregida.aviso);

// una respuesta que llega tarde no pisa una edición ni recupera algo borrado
const s5 = S.preparar(completa(), persona);
await almacen.guardar(s5);
await EN.enviarPendientes(almacen, '3.1.0', { url: 'x', pedir: async (u, o) => { mapa.delete(s5.id); return buzon(u, o); } });
t('lo borrado mientras se enviaba no reaparece', !mapa.has(s5.id));

// límite diario por persona
let ultima;
for (let i = 0; i < 12; i++) ultima = await EN.enviarUna(S.preparar(completa(), persona), '3.1.0', opciones);
t('límite diario: queda pendiente, no se pierde', ultima.resultado === 'sin_respuesta' && hm().length === 11, String(hm().length));

// La app 3.0.0 sigue funcionando con el buzón nuevo
const viejo = google.doPost({ postData: { contents: JSON.stringify([{ tipo: 'uso', id: 'abcd-1234', nombre: 'Ana', perfil: 'Relevos', zona: 'x' }]) } });
t('los avisos de uso de antes se siguen apuntando', viejo.s === 'ok' && hojas.Usuarios.datos.length === 2);
t('y siguen limitados a 64 KB', google.doPost({ postData: { contents: JSON.stringify([{ tipo: 'uso', relleno: 'x'.repeat(70000) }]) } }).s === 'demasiado grande');

console.log(`${ok} correctas, ${ko} fallos`);
process.exit(ko ? 1 : 0);
