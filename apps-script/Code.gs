/**
 * GSW YourZone (version 2): hoja de Google con quien usa la app, las sugerencias y las preguntas no entendidas.
 * Pegar en Extensiones > Apps Script de la hoja (sustituyendo el codigo anterior) y volver a
 * Implementar > Gestionar implementaciones > Editar > Nueva version (la URL /exec no cambia).
 * Primera vez: Implementar como Aplicacion web; Ejecutar como = Yo; Quien tiene acceso = Cualquier usuario.
 *
 * Solo se guarda lo minimo: nombre, tipo de trabajador (perfil), zona y ultimo uso.
 * Pestanas que se crean solas: Usuarios, Sugerencias y errores, Preguntas no entendidas.
 * Si existe la pestana Usuarios de la version 1 (pruebas), se renombra a "Usuarios v1 (pruebas)".
 *
 * Seguridad: se limita el tamano de lo recibido y se neutralizan los textos que empiezan por
 * = + - @ (para que la hoja nunca los ejecute como formulas).
 */
var HOJA_USUARIOS = 'Usuarios';
var HOJA_SUGERENCIAS = 'Sugerencias y errores';
var HOJA_PREGUNTAS = 'Preguntas no entendidas';
var CABECERA_USUARIOS = ['Nombre', 'Perfil', 'Zona', 'Activo', 'Último uso', 'ID'];

var MAX_BYTES = 64 * 1024;   // tamano maximo de un envio
var MAX_EVENTOS = 50;        // eventos por envio (la app guarda como mucho 50 en cola)
var TIPOS = ['registro', 'actualizar', 'uso', 'sugerencia', 'pregunta_no_entendida'];
var PERFILES = ['Relevos', 'H. oficina', 'Eventual'];

function doPost(e) {
  if (!e || !e.postData || !e.postData.contents || e.postData.contents.length > MAX_BYTES) return respuesta('demasiado grande');
  var eventos;
  try { eventos = JSON.parse(e.postData.contents); } catch (err) { return respuesta('json no valido'); }
  if (!Array.isArray(eventos)) eventos = [eventos];
  eventos = eventos.slice(0, MAX_EVENTOS);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return respuesta('ocupado');
  try {
    for (var i = 0; i < eventos.length; i++) {
      try { procesar(eventos[i]); } catch (err) { console.error('Evento ' + i + ': ' + err); }
    }
    try { refrescarActivos(); } catch (err) { console.error('Activos: ' + err); }
  } finally {
    lock.releaseLock();
  }
  return respuesta('ok');
}

function respuesta(t) { return ContentService.createTextOutput(t); }

/** Texto seguro: sin saltos raros, recortado y sin formulas (= + - @ al principio) */
function limpio(v, max) {
  var s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim();
  if (s.length > max) s = s.slice(0, max);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return s;
}

function fechaSegura(v) {
  var d = new Date(v);
  return isNaN(d.getTime()) ? new Date() : d;
}

function hoja(nombre, cabecera, anchos) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(nombre);
  if (h && nombre == HOJA_USUARIOS && h.getLastColumn() > 0 && h.getRange(1, 2).getValue() != 'Perfil') {
    // Pestana de la version 1: se aparta para empezar de cero
    h.setName('Usuarios v1 (pruebas)');
    h = null;
  }
  if (!h) {
    h = ss.insertSheet(nombre);
    h.appendRow(cabecera);
    h.setFrozenRows(1);
    h.getRange(1, 1, 1, cabecera.length).setFontWeight('bold').setBackground('#1D335C').setFontColor('#ffffff');
    for (var i = 0; i < anchos.length; i++) h.setColumnWidth(i + 1, anchos[i]);
  }
  return h;
}

function procesar(ev) {
  if (!ev || typeof ev != 'object' || TIPOS.indexOf(ev.tipo) == -1) return;
  var id = String(ev.id || '');
  if (!/^[A-Za-z0-9][\w-]{3,63}$/.test(id)) return;
  var fecha = fechaSegura(ev.fecha);
  var nombre = limpio(ev.nombre, 80);
  var perfil = PERFILES.indexOf(ev.perfil) >= 0 ? ev.perfil : limpio(ev.perfil, 20);
  var zona = limpio(ev.zona, 40);
  var h, n;
  if (ev.tipo == 'pregunta_no_entendida') {
    h = hoja(HOJA_PREGUNTAS, ['Fecha', 'Nombre', 'Perfil', 'Pregunta'], [140, 180, 90, 420]);
    h.appendRow([fecha, nombre, perfil, limpio(ev.texto, 300)]);
    return;
  }
  if (ev.tipo == 'sugerencia') {
    h = hoja(HOJA_SUGERENCIAS, ['Fecha', 'Nombre', 'Perfil', 'Tipo', 'Texto', 'Versión', 'Estado'], [140, 180, 90, 100, 460, 80, 110]);
    h.appendRow([fecha, nombre, perfil, ev.subtipo == 'error' ? 'Error' : 'Sugerencia', limpio(ev.texto, 2000), limpio(ev.version, 20), 'Pendiente']);
    n = h.getLastRow();
    h.getRange(n, 5).setWrap(true);
    h.getRange(n, 7).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Pendiente', 'En curso', 'Hecho', 'Descartado']).build());
    return;
  }
  // registro / actualizar / uso
  h = hoja(HOJA_USUARIOS, CABECERA_USUARIOS, [220, 100, 160, 70, 140, 80]);
  if (!h.isColumnHiddenByUser(6)) h.hideColumns(6);
  var fila = -1;
  if (h.getLastRow() > 1) {
    var ids = h.getRange(2, 6, h.getLastRow() - 1, 1).getValues();
    for (var j = 0; j < ids.length; j++) if (ids[j][0] == id) { fila = j; break; }
  }
  n = fila == -1 ? h.getLastRow() + 1 : fila + 2;
  h.getRange(n, 1, 1, 3).setValues([[nombre, perfil, zona]]);
  h.getRange(n, 5, 1, 2).setValues([[fecha, id]]);
  h.getRange(n, 4).setValue('Sí');
}

/** Activo = uso en los ultimos 7 dias. Se recalcula en cada envio (sin formulas: dependen del idioma de la hoja) */
function refrescarActivos() {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_USUARIOS);
  if (!h || h.getLastRow() < 2) return;
  var n = h.getLastRow() - 1;
  var usos = h.getRange(2, 5, n, 1).getValues();
  var lim = new Date().getTime() - 7 * 24 * 3600 * 1000;
  var activos = usos.map(function (f) { var d = new Date(f[0]); return [!isNaN(d.getTime()) && d.getTime() >= lim ? 'Sí' : 'No']; });
  h.getRange(2, 4, n, 1).setValues(activos);
}

/** Para comprobar desde el navegador que la implementacion esta viva */
function doGet() { return respuesta('GSW YourZone: ok'); }
