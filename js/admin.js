// Sección oculta de administrador. Se abre tocando 5 veces seguidas la versión (al final de Ajustes) y
// escribiendo la clave (vacía por ahora, ver config.js). Todo lo que se carga aquí se queda en este móvil
// hasta que se publica (botón «Crear paquete para publicar»).
import * as A from './admin-datos.js';
import * as D from './datos.js';
import * as X from './economico.js';
import * as C from './contactos.js';
import * as P from './personal.js';
import { CLAVE_ADMIN_SHA256, VERSION } from './config.js';
import { VISTAS } from './vista-previa.js';
import { hayServidor } from './servidor.js';
import { panel, cerrarPanel } from './vista-panel.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, vibrar, ICO, IC } from './ui.js';

const MAX_DOC = 8 * 1024 * 1024;
const MAX_JSON = 2 * 1024 * 1024;
let opciones = {};
const abiertos = new Set();

export function gestoAdmin(el, op) {
  if (op) opciones = op;
  let toques = [];
  el.addEventListener('click', () => {
    const t = Date.now();
    toques = [...toques.filter((x) => t - x < 3000), t];
    if (toques.length >= 5) { toques = []; vibrar(15); (opciones.enVez || pedirClave)(); }
  });
}

async function sha256(texto) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export const claveCorrecta = async (texto) => (CLAVE_ADMIN_SHA256 ? (await sha256(texto)) === CLAVE_ADMIN_SHA256 : texto === '');

function pedirClave() {
  const v = h(`<form class="form-hoja" autocomplete="off"><h3>Clave</h3>
    <input class="campo" type="password" id="ad-clave" autocomplete="off" aria-label="Clave de administrador">
    <p class="ayuda" id="ad-mal"></p><button class="boton" type="submit">Entrar</button></form>`);
  v.onsubmit = async (e) => {
    e.preventDefault();
    if (await claveCorrecta($('#ad-clave', v).value)) { cerrarHoja(); abrirAdmin(); }
    else { $('#ad-mal', v).textContent = 'Clave incorrecta.'; $('#ad-clave', v).value = ''; }
  };
  abrirHoja(v);
}

// ---------------------------------------------------------------- Pantalla
let capa = null;
export function abrirAdmin() {
  cerrarAdmin();
  capa = h(`<div class="admin" role="dialog" aria-modal="true" aria-label="Administrador">
    <div class="admin-cab"><b>Administrador</b><button class="chip">Cerrar</button></div>
    <div class="admin-cuerpo"></div></div>`);
  $('.admin-cab button', capa).onclick = cerrarAdmin;
  document.body.append(capa);
  document.querySelector('#app')?.setAttribute('inert', '');
  pintar();
}
export function cerrarAdmin() {
  cerrarPanel();
  capa?.remove(); capa = null;
  document.querySelector('#app')?.removeAttribute('inert');
}

function apartado(id, titulo, sub, html) {
  const d = h(`<details class="grupo ajuste" data-admin="${id}" ${abiertos.has(id) ? 'open' : ''}>
    <summary><span class="ico">${IC[{ cal: 'contador', eco: 'lista', con: 'usuario', doc: 'hoja', pub: 'cargar', est: 'estrella', vista: 'usuario', pan: 'usuario' }[id]]}</span><span><b>${titulo}</b><small>${esc(sub)}</small></span>${ICO.flecha}</summary>
    <div class="grupo-cuerpo">${html}</div></details>`);
  d.addEventListener('toggle', () => { if (d.open) abiertos.add(id); else abiertos.delete(id); });
  return d;
}

/** Aplica los cambios en la app (sin recargar) y repinta */
function refrescar(mensaje) {
  D.aplicar();
  opciones.refrescar?.();
  if (mensaje) toast(mensaje);
  pintar();
}

function pintar() {
  if (!capa) return;
  const cuerpo = $('.admin-cuerpo', capa), arriba = cuerpo.scrollTop;
  cuerpo.innerHTML = '';
  const c = A.cambios();
  cuerpo.append(
    h('<div class="aviso-suave"><span>Lo que cargues aquí se ve <b>solo en este móvil</b>. Para que llegue a todos, crea el paquete (abajo) y envíalo para publicarlo.</span></div>'),
    ...(hayServidor() ? [secPanel()] : []), secVistas(), secCalendario(c), secEconomico(c), secContactos(c), secDocumentos(), secPublicar(c), secEstado(),
  );
  cuerpo.scrollTop = arriba;
}

// ---------------- Archivos
const elegir = (texto, accept, principal = false) => `<label class="boton ${principal ? '' : 'secundario '}pequeno subir">${ICO.subir} ${texto}<input type="file" class="solo-lectores" accept="${accept}"></label>`;
async function leerJson(file) {
  if (file.size > MAX_JSON) throw new Error('El archivo es demasiado grande.');
  try { return JSON.parse(await file.text()); } catch { throw new Error('El archivo no es un JSON válido.'); }
}
function descargar(obj, nombre) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = nombre; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const alElegir = (nodo, sel, fn) => {
  $(sel, nodo).onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try { await fn(file); } catch (err) { console.error(err); toast(err.message || 'No se ha podido usar ese archivo'); }
  };
};

// ---------------- Personas y uso (servidor)
function secPanel() {
  const d = apartado('pan', 'Personas y uso', 'Altas por aprobar y quién usa la app', '');
  const poner = () => { if (d.open && !d.querySelector('.panel-servidor')) $('.grupo-cuerpo', d).append(panel()); };
  d.addEventListener('toggle', poner);
  poner();
  return d;
}

// ---------------- La app como cada tipo de persona
function secVistas() {
  const d = apartado('vista', 'App por tipo de registro', 'Ver la app completa como otra persona, sin registrarte',
    `<div class="opciones-lista">${Object.entries(VISTAS).map(([k, n]) => `<button type="button" class="fila-boton" data-v="${k}">${IC.usuario}<span class="fila-texto"><b>${esc(n)}</b></span></button>`).join('')}</div>`);
  d.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { cerrarAdmin(); opciones.vista?.(b.dataset.v); } });
  return d;
}

// ---------------- Calendario de relevos
function secCalendario(c) {
  const locales = Object.keys(c.calendarios);
  const d = apartado('cal', 'Calendario de relevos', `Años: ${D.ANIOS.join(', ')}${locales.length ? ` · ${locales.join(', ')} solo aquí` : ''}`,
    `<p class="ayuda">Carga el archivo de un año (por ejemplo, el de 2028). Se comprueba día a día antes de usarlo. Si solo tienes la foto o el PDF de la empresa, envíamelo y preparo el archivo.</p>
     ${elegir('Cargar calendario (.json)', '.json,application/json', true)}
     <button class="boton secundario pequeno" data-a="ejemplo">${IC.descargar} Descargar el ${D.ANIOS[D.ANIOS.length - 1]} como ejemplo</button>
     ${locales.map((a) => `<div class="fila"><span class="fila-texto"><b>${a}</b><small>Cargado en este móvil</small></span><button class="chip" data-quitar="${a}">Quitar</button></div>`).join('')}`);
  alElegir(d, 'input[type=file]', async (file) => {
    const cal = await leerJson(file);
    const anio = cal?.['año'];
    if (!Number.isInteger(anio) || anio < 2027 || anio > 2100) throw new Error('El archivo no dice de qué año es (2027 o posterior).');
    const errores = D.validar(cal, anio);
    if (errores.length) { toast(`No es válido: ${errores[0]}`); return; }
    // Sin saber qué hay publicado no se guarda: al volver la conexión se perdería el cambio
    if (!D.listados || (D.listados.includes(anio) && !D.publicados[anio])) throw new Error('No se ha podido comprobar lo publicado. Conéctate, vuelve a abrir la app e inténtalo.');
    const n = A.cambios();
    n.calendarios[anio] = { datos: cal, base: A.huella(D.publicados[anio]) };
    A.guardar(n);
    refrescar(`Calendario ${anio} cargado`);
  });
  d.addEventListener('click', (e) => {
    const q = e.target.closest('[data-quitar]');
    if (q) { const n = A.cambios(); delete n.calendarios[q.dataset.quitar]; A.guardar(n); refrescar('Calendario quitado'); }
    if (e.target.closest('[data-a="ejemplo"]')) { const a = D.ANIOS[D.ANIOS.length - 1]; descargar(c.calendarios[a]?.datos || D.publicados[a], `calendario_${a}.json`); }
  });
  return d;
}

// ---------------- Tablas de sueldos
function usarEconomico(datos) {
  const errores = X.validarDatos(datos);
  if (errores.length) { toast(`No es válido: ${errores[0]}`); return false; }
  datos = X.ordenar(datos);
  const n = A.cambios();
  n.economico = { datos, base: n.economico?.base || A.huella(opciones.economicoPublicado?.()) };
  A.guardar(n);
  X.ponerDatos(datos);
  return true;
}
function quitarEconomico() {
  const n = A.cambios(); n.economico = null; A.guardar(n);
  const p = opciones.economicoPublicado?.();
  if (p) X.ponerDatos(p);
}

function secEconomico(c) {
  const datos = X.datosEconomicos();
  if (!datos) return apartado('eco', 'Tablas de sueldos', 'No disponibles', '<p class="ayuda">No se han podido cargar las tablas.</p>');
  const ultima = datos.tablas[datos.tablas.length - 1];
  const sig = `${Math.max(new Date().getFullYear(), +ultima.desde.slice(0, 4)) + 1}-01`;
  const d = apartado('eco', 'Tablas de sueldos', `Vigente: ${ultima.id}${c.economico ? ' · cambiada solo aquí' : ''}`,
    `<p class="ayuda">Cuando haya convenio nuevo o una subida, crea la tabla nueva. Los meses anteriores siguen calculándose con la antigua.</p>
     <label><span class="etiqueta-mini">Vale desde</span><input type="month" class="campo" id="ad-desde" value="${sig}"></label>
     <label><span class="etiqueta-mini">Subida en % sobre la tabla ${esc(ultima.id)}</span><input class="campo" id="ad-pct" inputmode="decimal" placeholder="Ej.: 2,5"></label>
     <button class="boton" data-a="preparar">Preparar tabla</button>
     <div id="ad-previa"></div>
     ${elegir('Cargar archivo de tablas (.json)', '.json,application/json')}
     ${c.economico ? '<button class="boton secundario pequeno" data-a="quitar-eco">Volver a las tablas publicadas</button>' : ''}`);
  alElegir(d, 'input[type=file]', async (file) => {
    if (usarEconomico(await leerJson(file))) refrescar('Tablas cargadas');
  });
  let borrador = null;
  const previa = () => {
    const zona = $('#ad-previa', d);
    zona.innerHTML = `<p class="ayuda">Revisa los importes (puedes corregir cualquiera) antes de guardar.</p>
      ${borrador.escalones.map((e, i) => `<details class="admin-esc"><summary>Escalón ${e.escalon}<small>${esc(X.euros(e.mes_y_pagas))} al mes</small></summary>
        <div class="campos-eco">${A.CAMPOS_ESCALON.map(([k, n]) => `<label><span class="etiqueta-mini">${n}</span><input class="campo" inputmode="decimal" data-i="${i}" data-k="${k}" value="${String(e[k]).replace('.', ',')}"></label>`).join('')}</div></details>`).join('')}
      <p class="ayuda">Los quinquenios y los puntos TPP suben el mismo porcentaje.</p>
      <button class="boton" data-a="guardar-tabla">Guardar tabla</button>`;
  };
  d.addEventListener('input', (e) => {
    // si cambia el mes o el %, el borrador preparado ya no vale
    if (e.target.id === 'ad-desde' || e.target.id === 'ad-pct') { borrador = null; $('#ad-previa', d).innerHTML = ''; return; }
    const x = e.target.closest('input[data-k]');
    if (x && borrador) borrador.escalones[+x.dataset.i][x.dataset.k] = Number(x.value.trim().replace(',', '.'));
  });
  d.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'preparar') {
      const desde = $('#ad-desde', d).value, txt = $('#ad-pct', d).value.trim().replace(',', '.'), pct = Number(txt);
      if (!/^\d{4}-\d{2}$/.test(desde)) { toast('Elige desde qué mes vale'); return; }
      if (txt === '' || !(pct > -10 && pct < 30)) { toast('Escribe la subida en % (0 si vas a poner los importes a mano)'); return; }
      if (desde <= ultima.desde) { toast(`Tiene que empezar después de ${ultima.desde}`); return; }
      borrador = A.tablaNueva(ultima, desde, pct); previa();
    }
    if (a === 'guardar-tabla' && borrador && usarEconomico(A.ponerTabla(datos, borrador))) refrescar('Tabla guardada');
    if (a === 'quitar-eco') { quitarEconomico(); refrescar('Tablas publicadas'); }
  });
  return d;
}

// ---------------- Números internos oficiales
function secContactos(c) {
  const lista = C.oficiales();
  const d = apartado('con', 'Números de la empresa', `${lista.length} en la lista${c.contactos ? ' · cambiada solo aquí' : ''}`,
    `<form class="form-hoja" id="ad-num" autocomplete="off">
       <input class="campo" name="nombre" maxlength="${C.MAX_NOMBRE}" placeholder="Nombre (ej.: Mantenimiento eléctrico)" aria-label="Nombre">
       <input class="campo" name="numero" type="tel" inputmode="tel" maxlength="25" placeholder="Número (ej.: 9150)" aria-label="Número">
       <input class="campo" name="grupo" maxlength="40" placeholder="Grupo (ej.: Mantenimiento, RRHH)" aria-label="Grupo">
       <button class="boton pequeno" type="submit">${IC.mas} Añadir a la lista</button></form>
     ${lista.map((x) => `<div class="fila"><span class="fila-texto"><b>${esc(x.nombre)} · ${esc(x.numero)}</b><small>${esc(x.grupo || 'Otros')}</small></span><button class="chip" data-quitar="${esc(x.id)}">Quitar</button></div>`).join('')}
     ${c.contactos ? '<button class="boton secundario pequeno" data-a="quitar-con">Volver a la lista publicada</button>' : ''}`);
  const usar = (nueva) => {
    if (!C.oficialCargada()) { toast('No se ha podido comprobar la lista publicada. Conéctate y vuelve a abrir la app.'); return false; }
    const limpia = C.limpiarContactos(nueva), n = A.cambios();
    n.contactos = { datos: limpia, base: n.contactos?.base || A.huella(opciones.contactosPublicados?.() || []) };
    A.guardar(n); C.ponerOficiales(limpia);
    return true;
  };
  $('#ad-num', d).onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target), nombre = String(f.get('nombre')).trim(), numero = String(f.get('numero')).trim();
    if (!nombre || !C.limpiarNumero(numero)) { toast('Escribe un nombre y un número válido'); return; }
    if (C.oficiales().length >= C.MAX_CONTACTOS) { toast(`La lista admite como mucho ${C.MAX_CONTACTOS} números`); return; }
    if (usar([...C.oficiales(), { id: C.nuevoId(), nombre, numero, grupo: String(f.get('grupo')) }])) refrescar('Número añadido');
  };
  d.addEventListener('click', (e) => {
    const q = e.target.closest('[data-quitar]');
    if (q && usar(C.oficiales().filter((x) => x.id !== q.dataset.quitar))) refrescar('Número quitado');
    if (e.target.closest('[data-a="quitar-con"]')) { const n = A.cambios(); n.contactos = null; A.guardar(n); C.ponerOficiales(opciones.contactosPublicados?.() || []); refrescar('Lista publicada'); }
  });
  return d;
}

// ---------------- Documentos de la empresa
function secDocumentos() {
  const d = apartado('doc', 'Documentos de la empresa', 'Calendario, convenio, normas…',
    `<p class="ayuda">Añade un PDF o una imagen: saldrá en Documentación. La app guarda el documento, pero no lee su contenido: para que cambien los cálculos hay que cargar el calendario o la tabla.</p>
     <label><span class="etiqueta-mini">Título</span><input class="campo" id="ad-doc-titulo" maxlength="80" placeholder="Ej.: X Convenio colectivo"></label>
     ${elegir('Añadir documento', 'application/pdf,image/*', true)}
     <div id="ad-docs"></div>`);
  const lista = async () => {
    let l = [];
    try { l = await P.listarDocumentos(); } catch (e) { console.warn(e); }
    $('#ad-docs', d).innerHTML = l.map((x) => `<div class="fila"><span class="fila-texto"><b>${esc(x.titulo)}</b><small>${esc(x.nombre)} · ${Math.max(1, Math.round(x.tam / 1024))} KB</small></span><button class="chip" data-quitar="${esc(x.id)}">Quitar</button></div>`).join('');
  };
  alElegir(d, 'input[type=file]', async (file) => {
    if (!(file.type === 'application/pdf' || /^image\/(png|jpe?g|webp)$/.test(file.type))) throw new Error('Tiene que ser un PDF o una imagen.');
    const tipo = await P.tipoSeguro(file); // manda el contenido, no el nombre del archivo
    if (!tipo) throw new Error('El contenido no es un PDF ni una imagen.');
    if (file.size > MAX_DOC) throw new Error('Máximo 8 MB por documento.');
    const titulo = $('#ad-doc-titulo', d).value.trim() || file.name.replace(/\.\w+$/, '');
    await P.guardarDocumento({ id: 'doc' + Date.now(), titulo: titulo.slice(0, 80), nombre: file.name, tipo, tam: file.size, archivo: file });
    $('#ad-doc-titulo', d).value = '';
    opciones.refrescar?.(); toast('Documento añadido'); await lista();
  });
  d.addEventListener('click', async (e) => {
    const q = e.target.closest('[data-quitar]');
    if (q) { await P.borrarDocumento(q.dataset.quitar); opciones.refrescar?.(); await lista(); }
  });
  lista();
  return d;
}

// ---------------- Publicar
const aBase64 = (blob) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => ko(r.error); r.readAsDataURL(blob); });

export async function crearPaquete() {
  const docs = await P.listarDocumentos(); // si no se pueden leer, mejor avisar que publicar sin ellos
  const documentos = [];
  for (const x of docs) documentos.push({ titulo: x.titulo, nombre: x.nombre, tipo: x.tipo, base64: await aBase64(x.archivo) });
  return A.paquete(A.cambios(), { appVersion: VERSION, documentos });
}

function secPublicar(c) {
  const d = apartado('pub', 'Publicar para todos', A.hayCambios(c) ? 'Tienes cambios sin publicar' : 'Sin cambios en los datos',
    `<p class="ayuda">Crea un archivo con todo lo que has cargado y envíamelo (adjúntalo en el chat del proyecto): lo reviso y lo publico para todos.</p>
     <button class="boton" data-a="paquete">${IC.descargar} Crear paquete para publicar</button>`);
  d.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-a="paquete"]')) return;
    let p;
    try { p = await crearPaquete(); } catch (err) { console.warn(err); toast('No he podido leer los documentos: cierra otras ventanas de la app y reintenta'); return; }
    if (!Object.keys(p.calendarios).length && !p.economico && !p.contactos && !p.documentos.length) { toast('No hay nada nuevo que publicar'); return; }
    descargar(p, `gsw-paquete-${p.fecha.slice(0, 10)}.json`);
    toast('Paquete descargado');
  });
  return d;
}

// ---------------- Estado y herramientas
function secEstado() {
  const datos = X.datosEconomicos();
  const fila = (t, v) => `<div class="fila"><span class="fila-texto"><b>${esc(t)}</b><small>${esc(v)}</small></span></div>`;
  const problemas = D.ANIOS.flatMap((a) => (D.publicados[a] ? D.validar(D.publicados[a], a) : []));
  const d = apartado('est', 'Estado de la app', `Versión ${VERSION}`,
    fila('Calendarios', `${D.ANIOS.join(', ')}${problemas.length ? ' · ' + problemas[0] : ' · correctos'}`)
    + fila('Tablas de sueldos', datos ? datos.tablas.map((t) => `${t.desde}${t.hasta ? ' a ' + t.hasta : ' en adelante'}`).join(' · ') : 'no cargadas')
    + fila('Convenio que conoce el agente', 'IX Convenio (2024-2026, prorrogado)')
    + `<div class="fila"><span class="fila-texto"><b>Reiniciar la app</b><small>Borra todo lo guardado en este móvil y vuelve al registro</small></span><button class="chip peligro" data-a="reiniciar">Reiniciar</button></div>`);
  d.addEventListener('click', (e) => {
    if (e.target.closest('[data-a="reiniciar"]')) { cerrarAdmin(); opciones.reiniciar?.(); }
  });
  return d;
}
