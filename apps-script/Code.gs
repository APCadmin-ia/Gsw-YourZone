/**
 * GSW YourZone (version 2): hoja de Google con quien usa la app, las sugerencias y las preguntas no entendidas.
 * Pegar en Extensiones > Apps Script de la hoja (sustituyendo el codigo anterior) y volver a
 * Implementar > Gestionar implementaciones > Editar > Nueva version (la URL /exec no cambia).
 * Primera vez: Implementar como Aplicacion web; Ejecutar como = Yo; Quien tiene acceso = Cualquier usuario.
 *
 * Registro de uso: solo nombre, tipo de trabajador (perfil), zona y ultimo uso.
 * Sugerencias de mejora de la fabrica: se guardan en una pestana, con sus fotos en Drive, y se envian en PDF por correo.
 * Despues de pegar este codigo: ejecutar UNA vez la funcion prepararSugerencias (pide permisos y manda un correo de prueba)
 * y publicar una version nueva de la implementacion.
 * Pestanas que se crean solas: Usuarios, Sugerencias y errores, Preguntas no entendidas, Sugerencias de mejora, Configuración.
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
  if (!e || !e.postData || !e.postData.contents || e.postData.contents.length > MAX_BYTES_SUGERENCIA) return respuesta('demasiado grande');
  var eventos;
  try { eventos = JSON.parse(e.postData.contents); } catch (err) { return respuesta('json no valido'); }
  if (eventos && eventos.tipo == 'sugerencia_mejora') return recibirSugerencia(eventos);
  if (eventos && eventos.tipo == 'estado_sugerencias') return estadosSugerencias(eventos);
  if (e.postData.contents.length > MAX_BYTES) return respuesta('demasiado grande');
  if (!Array.isArray(eventos)) eventos = [eventos];
  eventos = eventos.slice(0, MAX_EVENTOS);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return respuesta('ocupado');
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

/** La hoja de calculo: la del script o, si la aplicacion web no la tiene "activa", la guardada al preparar */
function libro() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('LIBRO'));
}

function hoja(nombre, cabecera, anchos) {
  var ss = libro();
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
  var h = libro().getSheetByName(HOJA_USUARIOS);
  if (!h || h.getLastRow() < 2) return;
  var n = h.getLastRow() - 1;
  var usos = h.getRange(2, 5, n, 1).getValues();
  var lim = new Date().getTime() - 7 * 24 * 3600 * 1000;
  var activos = usos.map(function (f) { var d = new Date(f[0]); return [!isNaN(d.getTime()) && d.getTime() >= lim ? 'Sí' : 'No']; });
  h.getRange(2, 4, n, 1).setValues(activos);
}

/** Para comprobar desde el navegador que la implementacion esta viva */
function doGet() { return respuesta('GSW YourZone: ok'); }

// =====================================================================================
// Sugerencias de mejora para la fabrica
// =====================================================================================
var HOJA_MEJORAS = 'Sugerencias de mejora';
var HOJA_CONFIG = 'Configuración';
var CARPETA_MEJORAS = 'GSW YourZone - Sugerencias de mejora';
var LOGO_URL = 'https://apcadmin-ia.github.io/Gsw-YourZone/img/logo_azul.png';
var CATEGORIAS = ['Seguridad', 'Sostenibilidad', 'Calidad', 'Coste', 'Entrega', 'Moral', 'Otros'];
var ESTADOS_HOJA = ['En revisión', 'Aprobada', 'Rechazada'];
var ESTADOS_APP = { 'En revisión': 'revision', 'Aprobada': 'aprobada', 'Rechazada': 'rechazada' };
var MAX_BYTES_SUGERENCIA = 3 * 1024 * 1024;
var MAX_FOTOS = 3;
var MAX_FOTO_BASE64 = 700000;
var MAX_DIA_TOTAL = 60;     // sugerencias al dia entre todos (la direccion del buzon es publica)
var MAX_DIA_PERSONA = 10;
var CABECERA_MEJORAS = ['Fecha', 'Nombre', 'Trabajador', 'Relevo', 'Zona', 'Puesto', 'Tipo', 'Título', 'Situación actual', 'Propuesta de mejora', 'Fotos', 'Estado', 'Correo', 'PDF', 'ID', 'Clave', 'Usuario', 'Carpeta', 'Contenido'];

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function rechazo(msg) { return json({ ok: false, definitivo: true, error: msg }); }
function huella(t) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t))); }
function idValido(v) { return typeof v == 'string' && /^s-[0-9a-f]{32}$/.test(v); }
function claveValida(v) { return typeof v == 'string' && /^[0-9a-f]{64}$/.test(v); }

function hojaMejoras() {
  var h = hoja(HOJA_MEJORAS, CABECERA_MEJORAS, [130, 180, 100, 60, 130, 130, 110, 240, 360, 360, 50, 110, 80, 200]);
  if (!h.isColumnHiddenByUser(15)) h.hideColumns(15, 5);
  return h;
}

/** Correo que recibe las sugerencias: casilla B1 de la pestana Configuración */
function correoDestino() {
  var h = hoja(HOJA_CONFIG, ['Correo que recibe las sugerencias', ''], [260, 300]);
  var c = String(h.getRange(1, 2).getValue() || '').trim();
  if (!c) { c = Session.getEffectiveUser().getEmail(); h.getRange(1, 2).setValue(c); }
  return c;
}

/** Carpeta propia, recordada por su identificador (nunca se busca por nombre: podria ser una compartida por otra persona) */
function carpetaMejoras() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('CARPETA');
  if (id) {
    try {
      var c = DriveApp.getFolderById(id);
      if (!c.isTrashed()) return c;
    } catch (err) { console.warn('Carpeta no disponible: ' + err); }
  }
  var nueva = DriveApp.createFolder(CARPETA_MEJORAS);
  props.setProperty('CARPETA', nueva.getId());
  return nueva;
}

function filas(h) {
  return h.getLastRow() < 2 ? [] : h.getRange(2, 1, h.getLastRow() - 1, CABECERA_MEJORAS.length).getValues();
}

/** Fotos: solo JPEG de verdad y de tamano limitado. Devuelve null si algo no es valido */
function leerFotos(lista) {
  if (lista === undefined) return [];
  if (!Array.isArray(lista) || lista.length > MAX_FOTOS) return null;
  var out = [];
  for (var i = 0; i < lista.length; i++) {
    var f = String(lista[i]);
    var pre = 'data:image/jpeg;base64,';
    if (f.indexOf(pre) !== 0 || f.length > MAX_FOTO_BASE64) return null;
    var bytes;
    try { bytes = Utilities.base64Decode(f.slice(pre.length)); } catch (err) { return null; }
    if (bytes.length < 4 || (bytes[0] & 0xff) !== 0xff || (bytes[1] & 0xff) !== 0xd8 || (bytes[2] & 0xff) !== 0xff) return null;
    out.push(bytes);
  }
  return out;
}

function recibirSugerencia(ev) {
  var a = ev.autor || {};
  if (!idValido(ev.id) || !claveValida(ev.secreto)) return rechazo('Envío no válido');
  var titulo = limpio(ev.titulo, 100), situacion = limpio(ev.situacion, 2000), propuesta = limpio(ev.propuesta, 2000);
  var nombre = limpio(a.nombre, 80);
  if (!titulo || !situacion || !propuesta || !nombre || CATEGORIAS.indexOf(ev.categoria) == -1) return rechazo('Faltan datos en la sugerencia');
  var fotos = leerFotos(ev.fotos);
  if (fotos === null) return rechazo('Alguna foto no es válida o es demasiado grande');
  var usuario = /^[\w-]{4,64}$/.test(String(a.id)) ? String(a.id) : '';
  var contenido = huella(JSON.stringify([ev.categoria, titulo, situacion, propuesta, (ev.fotos || []).map(huella)]));
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return json({ ok: false, error: 'ocupado' });
  var h, n = 0, estado = 'revision', enviar = false;
  try {
    h = hojaMejoras();
    var todas = filas(h);
    var hoy = new Date().toDateString(), delDia = 0, mias = 0;
    for (var i = 0; i < todas.length; i++) {
      if (todas[i][14] === ev.id) {
        if (todas[i][15] !== huella(ev.secreto)) return rechazo('Envío no válido');
        n = i + 2;
      }
      if (new Date(todas[i][0]).toDateString() === hoy) { delDia++; if (usuario && todas[i][16] === usuario) mias++; }
    }
    if (n) {
      // ya recibida (se perdio la respuesta): no se duplica. Si llega corregida y aun esta en revision, se actualiza
      var previa = todas[n - 2];
      estado = ESTADOS_APP[previa[11]] || 'revision';
      if (previa[18] !== contenido && estado === 'revision') {
        h.getRange(n, 7, 1, 5).setValues([[ev.categoria, titulo, situacion, propuesta, fotos.length]]);
        h.getRange(n, 13, 1, 2).setValues([['Pendiente', '']]);
        h.getRange(n, 18, 1, 2).setValues([[guardarFotos(ev.id, fotos), contenido]]);
      }
    } else {
      if (delDia >= MAX_DIA_TOTAL || mias >= MAX_DIA_PERSONA) return json({ ok: false, error: 'limite diario' });
      var trabajador = PERFILES_LARGOS[a.tipo] || limpio(a.tipo, 30);
      h.appendRow([new Date(), nombre, trabajador, limpio(a.relevo, 2), limpio(a.zona, 40), limpio(a.puesto, 60), ev.categoria, titulo, situacion, propuesta, fotos.length, 'En revisión', 'Pendiente', '', ev.id, huella(ev.secreto), usuario, guardarFotos(ev.id, fotos), contenido]);
      n = h.getLastRow();
      h.getRange(n, 9, 1, 2).setWrap(true);
      h.getRange(n, 12).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ESTADOS_HOJA).build());
    }
    enviar = reservarCorreo(h, n);
    SpreadsheetApp.flush();
  } catch (err) {
    console.error('Sugerencia: ' + err);
    return json({ ok: false, error: 'no se ha podido guardar' });
  } finally {
    lock.releaseLock();
  }
  if (enviar) enviarCorreo(h, n);
  reintentarCorreos(h, n);
  return json({ ok: true, id: ev.id, estado: estado });
}

function guardarFotos(id, fotos) {
  if (!fotos.length) return '';
  var dir = carpetaMejoras().createFolder(id);
  for (var k = 0; k < fotos.length; k++) dir.createFile(Utilities.newBlob(fotos[k], 'image/jpeg', 'foto-' + (k + 1) + '.jpg'));
  return dir.getId();
}

var PERFILES_LARGOS = { relevos: 'Relevos', oficina: 'H. oficina', eventual: 'Eventual' };

/**
 * Columna Correo: Pendiente -> Enviando|hora|intento -> Enviado. Si falla: Error|intento (hasta 3).
 * Se reserva siempre con el bloqueo puesto para que dos envios a la vez no manden el mismo correo.
 */
function reservarCorreo(h, n) {
  var celda = h.getRange(n, 13);
  var p = String(celda.getValue()).split('|');
  var intento = 0;
  if (p[0] === 'Error') intento = Number(p[1]);
  else if (p[0] === 'Enviando') { if (Date.now() - Number(p[1]) < 10 * 60 * 1000) return false; intento = Number(p[2]); }
  else if (p[0] !== 'Pendiente') return false;
  if (intento >= 3) return false;
  celda.setValue('Enviando|' + Date.now() + '|' + (intento + 1));
  return true;
}

/** Si algun correo quedo sin salir, se reintenta (como mucho 1 por vez) */
function reintentarCorreos(h, menos) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  var fila = 0;
  try {
    var todas = filas(h);
    for (var i = 0; i < todas.length && !fila; i++) {
      if (i + 2 !== menos && todas[i][14] && reservarCorreo(h, i + 2)) fila = i + 2;
    }
  } finally {
    lock.releaseLock();
  }
  if (fila) enviarCorreo(h, fila);
}

/** Crea el PDF de una fila y lo manda. La sugerencia ya esta guardada: un fallo aqui solo deja el correo pendiente */
function enviarCorreo(h, n) {
  var intento = String(h.getRange(n, 13).getValue()).split('|')[2] || 1;
  try {
    var v = h.getRange(n, 1, 1, CABECERA_MEJORAS.length).getValues()[0];
    var fotos = [];
    if (v[17]) {
      var it = DriveApp.getFolderById(v[17]).getFiles();
      while (it.hasNext()) { var f = it.next(); if (/^foto-/.test(f.getName())) fotos.push(f.getBlob()); }
      fotos.sort(function (x, y) { return x.getName() < y.getName() ? -1 : 1; });
    }
    var pdf = crearPdf(v, fotos);
    var archivo = carpetaMejoras().createFile(pdf);
    h.getRange(n, 14).setValue(archivo.getUrl());
    MailApp.sendEmail({
      to: correoDestino(),
      subject: 'Sugerencia de mejora (' + v[6] + '): ' + v[7],
      body: 'Nueva sugerencia de mejora de ' + v[1] + '.\n\nVa adjunta en PDF. Para cambiar su estado, abre la hoja de cálculo, pestaña "' + HOJA_MEJORAS + '".',
      attachments: [pdf],
      name: 'GSW YourZone'
    });
    h.getRange(n, 13).setValue('Enviado');
  } catch (err) {
    console.error('Correo de la fila ' + n + ': ' + err);
    h.getRange(n, 13).setValue('Error|' + intento);
  }
}

function crearPdf(v, fotos) {
  var fecha = Utilities.formatDate(new Date(v[0]), 'Europe/Madrid', 'dd/MM/yyyy');
  var nombre = 'Sugerencia ' + Utilities.formatDate(new Date(v[0]), 'Europe/Madrid', 'yyyy-MM-dd') + ' - ' + String(v[7]).replace(/[\\\/:*?"<>|]/g, ' ').slice(0, 60);
  var doc = DocumentApp.create(nombre);
  try {
    var cuerpo = doc.getBody();
    try {
      var logo = cuerpo.appendImage(UrlFetchApp.fetch(LOGO_URL).getBlob());
      ajustar(logo, 180, 80);
    } catch (err) { console.warn('Sin logo: ' + err); }
    cuerpo.appendParagraph('Sugerencia de mejora').setHeading(DocumentApp.ParagraphHeading.HEADING1);
    cuerpo.appendParagraph(String(v[7])).setHeading(DocumentApp.ParagraphHeading.HEADING2);
    var datos = [['Fecha', fecha], ['Tipo', String(v[6])], ['Nombre', String(v[1])], ['Trabajador', String(v[2])]];
    if (v[3]) datos.push(['Relevo', String(v[3])]);
    datos.push(['Zona', String(v[4])]);
    if (v[5]) datos.push(['Puesto', String(v[5])]);
    cuerpo.appendTable(datos);
    cuerpo.appendParagraph('Situación actual').setHeading(DocumentApp.ParagraphHeading.HEADING3);
    cuerpo.appendParagraph(String(v[8])).setHeading(DocumentApp.ParagraphHeading.NORMAL);
    cuerpo.appendParagraph('Propuesta de mejora').setHeading(DocumentApp.ParagraphHeading.HEADING3);
    cuerpo.appendParagraph(String(v[9])).setHeading(DocumentApp.ParagraphHeading.NORMAL);
    if (fotos.length) {
      cuerpo.appendParagraph('Fotos').setHeading(DocumentApp.ParagraphHeading.HEADING3);
      for (var i = 0; i < fotos.length; i++) {
        try { ajustar(cuerpo.appendImage(fotos[i]), 430, 430); }
        catch (err) { cuerpo.appendParagraph('(La foto ' + (i + 1) + ' no se ha podido insertar)'); }
      }
    }
    doc.saveAndClose();
    return DriveApp.getFileById(doc.getId()).getAs('application/pdf').setName(nombre + '.pdf');
  } finally {
    DriveApp.getFileById(doc.getId()).setTrashed(true);
  }
}

function ajustar(img, ancho, alto) {
  var w = img.getWidth(), h = img.getHeight(), e = Math.min(1, ancho / w, alto / h);
  img.setWidth(Math.round(w * e)).setHeight(Math.round(h * e));
}

/** Estado de las sugerencias de quien pregunta: solo si conoce la clave de cada una */
function estadosSugerencias(ev) {
  if (!Array.isArray(ev.consultas)) return json({ ok: false, error: 'consulta no valida' });
  var h = libro().getSheetByName(HOJA_MEJORAS);
  var porId = {};
  if (h) filas(h).forEach(function (f) { porId[f[14]] = f; });
  var estados = [];
  ev.consultas.slice(0, 100).forEach(function (c) {
    if (!c || !idValido(c.id) || !claveValida(c.secreto)) return;
    var f = Object.prototype.hasOwnProperty.call(porId, c.id) ? porId[c.id] : null;
    if (f && f[15] === huella(c.secreto)) estados.push({ id: c.id, estado: ESTADOS_APP[f[11]] || 'revision' });
  });
  return json({ ok: true, estados: estados });
}

/**
 * EJECUTAR UNA VEZ desde el editor (boton Ejecutar): pide los permisos, crea las pestanas y
 * manda un correo de prueba con un PDF de ejemplo al correo de la casilla B1 de Configuración.
 */
function prepararSugerencias() {
  PropertiesService.getScriptProperties().setProperty('LIBRO', SpreadsheetApp.getActiveSpreadsheet().getId());
  hojaMejoras();
  var para = correoDestino();
  carpetaMejoras();
  var pdf = crearPdf([new Date(), 'Prueba', 'Relevos', 'A', 'Zona de prueba', '', 'Otros', 'Correo de prueba', 'Así se verá la situación actual.', 'Así se verá la propuesta.'], []);
  MailApp.sendEmail({ to: para, subject: 'Prueba de GSW YourZone', body: 'Si ves este correo con su PDF, el buzón de sugerencias está listo.', attachments: [pdf], name: 'GSW YourZone' });
}
