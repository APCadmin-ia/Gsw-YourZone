/**
 * GSW YourZone: hoja de Google con los usuarios y las sugerencias.
 * Pegar en Extensiones > Apps Script de la hoja. Implementar como Aplicacion web:
 * Ejecutar como = Yo, Quien tiene acceso = Cualquier usuario.
 * Pestanas que se crean solas: Usuarios, Sugerencias y errores, Preguntas no entendidas.
 */
var HOJA_USUARIOS = 'Usuarios';
var HOJA_SUGERENCIAS = 'Sugerencias y errores';
var HOJA_PREGUNTAS = 'Preguntas no entendidas';

function doPost(e) {
  var eventos = JSON.parse(e.postData.contents);
  if (!Array.isArray(eventos)) eventos = [eventos];
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    for (var i = 0; i < eventos.length; i++) procesar(eventos[i]);
  } finally {
    lock.releaseLock();
  }
  return ContentService.createTextOutput('ok');
}

function hoja(nombre, cabecera, anchos) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(nombre);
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
  var fecha = new Date(ev.fecha);
  var h, n;
  if (ev.tipo == 'pregunta_no_entendida') {
    h = hoja(HOJA_PREGUNTAS, ['Fecha', 'Nombre', 'Relevo', 'Pregunta'], [140, 180, 70, 420]);
    h.appendRow([fecha, ev.nombre, ev.relevo, ev.texto]);
    return;
  }
  if (ev.tipo == 'sugerencia') {
    h = hoja(HOJA_SUGERENCIAS, ['Fecha', 'Nombre', 'Relevo', 'Tipo', 'Texto', 'Versión', 'Estado'], [140, 180, 70, 100, 460, 80, 110]);
    h.appendRow([fecha, ev.nombre, ev.relevo, ev.subtipo == 'error' ? 'Error' : 'Sugerencia', ev.texto, ev.version, 'Pendiente']);
    n = h.getLastRow();
    h.getRange(n, 5).setWrap(true);
    h.getRange(n, 7).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Pendiente', 'En curso', 'Hecho', 'Descartado']).build());
    return;
  }
  // registro / actualizar / uso
  h = hoja(HOJA_USUARIOS, ['Nombre', 'Relevo', 'Activo', 'Último uso', 'ID'], [220, 70, 80, 140, 80]);
  if (!h.isColumnHiddenByUser(5)) h.hideColumns(5);
  var fila = -1;
  if (h.getLastRow() > 1) {
    var ids = h.getRange(2, 5, h.getLastRow() - 1, 1).getValues();
    for (var j = 0; j < ids.length; j++) if (ids[j][0] == ev.id) { fila = j; break; }
  }
  n = fila == -1 ? h.getLastRow() + 1 : fila + 2;
  h.getRange(n, 1, 1, 2).setValues([[ev.nombre, ev.relevo]]);
  h.getRange(n, 4, 1, 2).setValues([[fecha, ev.id]]);
  h.getRange(n, 3).setFormula('=IF(TODAY()-INT(D' + n + ')<=7,"Sí","No")');
}
