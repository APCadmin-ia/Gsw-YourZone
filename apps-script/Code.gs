/**
 * GSW YourZone — hoja de Google con los usuarios y las sugerencias.
 * Pegar en Extensiones > Apps Script de la hoja "GSW YourZone".
 * Implementar como "Aplicación web": Ejecutar como = Yo, Quién tiene acceso = Cualquier usuario.
 *
 * Pestañas que se crean solas:
 *  - Usuarios: Nombre, Relevo, Activo (ha abierto la app en los últimos 7 días), Último uso. (El ID va oculto.)
 *  - Sugerencias y errores: Fecha, Nombre, Relevo, Tipo, Texto, Versión, Estado.
 *  - Preguntas no entendidas: lo que el Agente no supo responder (para mejorarlo).
 */
const HOJA_USUARIOS = 'Usuarios';
const HOJA_SUGERENCIAS = 'Sugerencias y errores';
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

function hoja(nombre, cabecera, anchos) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(nombre);
  if (!h) {
    h = ss.insertSheet(nombre);
    h.appendRow(cabecera);
    h.setFrozenRows(1);
    h.getRange(1, 1, 1, cabecera.length).setFontWeight('bold').setBackground('#1D335C').setFontColor('#ffffff');
    (anchos || []).forEach((a, i) => h.setColumnWidth(i + 1, a));
  }
  return h;
}

function procesar(ev) {
  const fecha = new Date(ev.fecha);
  if (ev.tipo === 'pregunta_no_entendida') {
    hoja(HOJA_PREGUNTAS, ['Fecha', 'Nombre', 'Relevo', 'Pregunta'], [140, 180, 70, 420])
      .appendRow([fecha, ev.nombre, ev.relevo, ev.texto]);
    return;
  }
  if (ev.tipo === 'sugerencia') {
    const h = hoja(HOJA_SUGERENCIAS, ['Fecha', 'Nombre', 'Relevo', 'Tipo', 'Texto', 'Versión', 'Estado'], [140, 180, 70, 100, 460, 80, 110]);
    h.appendRow([fecha, ev.nombre, ev.relevo, ev.subtipo === 'error' ? 'Error' : 'Sugerencia', ev.texto, ev.version, 'Pendiente']);
    const n = h.getLastRow();
    h.getRange(n, 5).setWrap(true);
    h.getRange(n, 7).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Pendiente', 'En curso', 'Hecho', 'Descartado']).build());
    return;
  }
  // registro / actualizar / uso
  const h = hoja(HOJA_USUARIOS, ['Nombre', 'Relevo', 'Activo', 'Último uso', 'ID'], [220, 70, 80, 140, 80]);
  if (!h.isColumnHiddenByUser(5)) h.hideColumns(5);
  const ids = h.getLastRow() > 1 ? h.getRange(2, 5, h.getLastRow() - 1, 1).getValues().map(r => r[0]) : [];
  const fila = ids.indexOf(ev.id);
  const n = fila === -1 ? h.getLastRow() + 1 : fila + 2;
  h.getRange(n, 1, 1, 2).setValues([[ev.nombre, ev.relevo]]);
  h.getRange(n, 4, 1, 2).setValues([[fecha, ev.id]]);
  h.getRange(n, 3).setFormula(`=IF(TODAY()-INT(D${n})<=7,"Sí","No")`);
}
