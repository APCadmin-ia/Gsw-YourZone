/**
 * GSW YourZone — registro de usuarios y uso en Google Sheets.
 * Pegar en Extensiones > Apps Script de la hoja "GSW YourZone - Usuarios".
 * Implementar como "Aplicación web": Ejecutar como = Yo, Acceso = Cualquier usuario.
 */
const HOJA_USUARIOS = 'Usuarios';
const HOJA_PREGUNTAS = 'Preguntas no entendidas';

function doPost(e) {
  const eventos = JSON.parse(e.postData.contents);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    (Array.isArray(eventos) ? eventos : [eventos]).forEach(procesar);
  } finally {
    lock.releaseLock();
  }
  return ContentService.createTextOutput('ok');
}

function hoja(nombre, cabecera) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(nombre);
  if (!h) { h = ss.insertSheet(nombre); h.appendRow(cabecera); h.setFrozenRows(1); h.getRange(1, 1, 1, cabecera.length).setFontWeight('bold'); }
  return h;
}

function procesar(ev) {
  if (ev.tipo === 'pregunta_no_entendida') {
    hoja(HOJA_PREGUNTAS, ['Fecha', 'Nombre', 'Relevo', 'Pregunta']).appendRow([new Date(ev.fecha), ev.nombre, ev.relevo, ev.texto]);
    return;
  }
  const cab = ['ID', 'Nombre', 'Relevo', 'Alta', 'Último uso', 'Días de uso', 'Dispositivo', 'Versión', 'Activo (7 días)'];
  const h = hoja(HOJA_USUARIOS, cab);
  const ids = h.getRange(2, 1, Math.max(h.getLastRow() - 1, 1), 1).getValues().map(r => r[0]);
  const fila = ids.indexOf(ev.id);
  const fecha = new Date(ev.fecha);
  if (fila === -1) {
    const n = h.getLastRow() + 1;
    h.appendRow([ev.id, ev.nombre, ev.relevo, fecha, fecha, 1, ev.plataforma, ev.version, '']);
    h.getRange(n, 9).setFormula(`=IF(TODAY()-INT(E${n})<=7,"Sí","No")`);
  } else {
    const n = fila + 2;
    h.getRange(n, 2, 1, 2).setValues([[ev.nombre, ev.relevo]]);
    h.getRange(n, 5).setValue(fecha);
    if (ev.tipo === 'uso') h.getRange(n, 6).setValue((h.getRange(n, 6).getValue() || 0) + 1);
    h.getRange(n, 7, 1, 2).setValues([[ev.plataforma, ev.version]]);
  }
}
