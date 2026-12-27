// Sección «Sugerencias de mejora»: crear, borradores y «Mis sugerencias».
import * as S from './sugerencias.js';
import * as EN from './sugerencias-envio.js';
import { perfil } from './usuario.js';
import { TIPOS } from './zonas.js';
import { VERSION, URL_SUGERENCIAS } from './config.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, vibrar, ICO, IC } from './ui.js';

const almacen = S.almacenMovil;
let abierta = true; // el apartado «Mis sugerencias»
let ultimaConsulta = 0;

const fecha = (iso) => new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
const autorTexto = (p) => [p.nombre, p.relevo ? `Relevo ${p.relevo}` : TIPOS[p.tipo]?.corto, p.zona, p.puesto].filter(Boolean).join(' · ');

/** Envía lo pendiente y trae los estados nuevos; repinta si algo ha cambiado */
export async function sincronizarSugerencias({ forzar = false } = {}) {
  if (!URL_SUGERENCIAS || !navigator.onLine) return;
  try {
    let n = await EN.enviarPendientes(almacen, VERSION);
    if (forzar || Date.now() - ultimaConsulta > 30000) { ultimaConsulta = Date.now(); n += await EN.actualizarEstados(almacen); }
    if (n) pintarLista();
  } catch (e) { console.warn(e); }
}
if (typeof window !== 'undefined') window.addEventListener('online', () => sincronizarSugerencias({ forzar: true }));

export function pintarSugerencias() {
  const panel = $('#panel-sugerencias');
  if (!panel) return;
  panel.innerHTML = '';
  panel.append(h(`<div class="cabecera-seccion"><h2>Sugerencias de mejora</h2><p>Propón mejoras para la fábrica.${URL_SUGERENCIAS ? '' : ' El envío todavía no está activo: puedes dejarlas preparadas como borrador.'}</p></div>`));
  const crear = h(`<button class="boton" data-id="su-crear">${IC.mas} Crear sugerencia</button>`);
  crear.onclick = () => { vibrar(); formulario(S.nueva()); };
  const mias = h(`<details class="grupo" data-id="su-mias" ${abierta ? 'open' : ''}>
    <summary><span class="ico">${ICO.convenio}</span><span><b>Mis sugerencias</b><small></small></span>${ICO.flecha}</summary><div class="grupo-cuerpo"></div></details>`);
  mias.addEventListener('toggle', () => { abierta = mias.open; });
  panel.append(crear, mias);
  pintarLista();
  sincronizarSugerencias();
}

let turno = 0;
// Borradores con fotos aún preparándose: no se reabren, para que un formulario antiguo no pise cambios nuevos
const conFotosEnCurso = new Set();
async function pintarLista() {
  const caja = document.querySelector('[data-id="su-mias"]');
  if (!caja) return;
  const mio = ++turno;
  let lista = [];
  try { lista = await almacen.listar(); } catch (e) { console.warn(e); $('.grupo-cuerpo', caja).innerHTML = '<div class="grupo-vacio">No se pueden leer las sugerencias en este móvil.</div>'; return; }
  if (mio !== turno) return;
  $('small', caja).textContent = lista.length ? `${lista.length} ${lista.length === 1 ? 'sugerencia' : 'sugerencias'}` : 'Aún no hay ninguna';
  const cuerpo = $('.grupo-cuerpo', caja);
  cuerpo.innerHTML = lista.length ? '' : '<div class="grupo-vacio">Cuando crees una sugerencia aparecerá aquí con su estado.</div>';
  for (const s of lista) {
    const f = h(`<button class="sug-fila"><span class="fila-texto"><b>${esc(s.titulo || 'Sin título')}</b><small>${fecha(s.creada)}${s.aviso ? ' · ' + esc(s.aviso) : ''}</small></span><span class="sug-estado ${esc(s.estado)}">${S.ESTADOS[s.estado] || ''}</span></button>`);
    f.onclick = () => abrir(s.id);
    cuerpo.append(f);
  }
}

async function abrir(id) {
  vibrar();
  if (conFotosEnCurso.has(id)) return toast('Aún se están preparando las fotos');
  let s = await almacen.leer(id);
  if (!s) return pintarLista();
  if (!S.editable(s)) return detalle(s);
  if (s.estado === 'pendiente') {
    if (EN.enviandose(id)) return toast('Se está enviando…');
    // Si ya se intentó enviar, antes de tocarla se comprueba que el buzón no la tenga
    if (s.intentada) {
      const estados = await EN.consultar([s], { espera: 15000 });
      if (!estados) return toast('No se sabe aún si llegó. Podrás cambiarla cuando haya conexión');
      if (estados.has(id)) { s = { ...s, estado: estados.get(id), enviada: s.actualizada }; await almacen.guardar(s); pintarLista(); return detalle(s); }
    }
    // Vuelve a borrador mientras se edita, para que no se envíe a medias
    s = { ...s, estado: 'borrador', intentada: false };
    await almacen.guardar(s);
    pintarLista();
  }
  formulario(s);
}

function detalle(s) {
  const bloque = (t, x) => `<p class="etiqueta-mini">${t}</p><p class="sug-texto">${esc(x)}</p>`;
  const v = h(`<div class="form-hoja"><h3>${esc(s.titulo)}</h3>
    <p><span class="sug-estado ${esc(s.estado)}">${S.ESTADOS[s.estado]}</span></p>
    <span class="sub">${fecha(s.creada)} · ${esc(s.categoria)}<br>${esc(autorTexto(s.autor || {}))}</span>
    ${bloque('Situación actual', s.situacion)}${bloque('Propuesta de mejora', s.propuesta)}
    <div class="sug-fotos">${s.fotos.filter(S.fotoValida).map((f) => `<span class="sug-foto"><img src="${f}" alt="Foto adjunta"></span>`).join('')}</div>
    <button class="boton secundario" type="button">Cerrar</button></div>`);
  $('button', v).onclick = cerrarHoja;
  abrirHoja(v);
}

/** Reduce la foto a un JPEG que quepa en el envío */
async function comprimir(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('No se puede abrir')); i.src = url; });
    for (const [lado, calidad] of [[1600, 0.75], [1280, 0.7], [1024, 0.6], [800, 0.5]]) {
      const e = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * e)); c.height = Math.max(1, Math.round(img.naturalHeight * e));
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', calidad);
      if (S.fotoValida(d)) return d;
    }
    throw new Error('Foto demasiado grande');
  } finally { URL.revokeObjectURL(url); }
}

function formulario(original) {
  const p = perfil();
  if (!p) return;
  const s = { ...original, fotos: [...original.fotos] };
  let guardada = S.conContenido(original), cerrado = false, cola = Promise.resolve(true), fotosListas = Promise.resolve();
  let version = S.conContenido(original) ? original.actualizada : null; // la que hay guardada
  const v = h(`<form class="form-hoja" autocomplete="off"><h3>Sugerencia de mejora</h3>
    <span class="sub">${esc(autorTexto(p))}<br>${fecha(s.creada)}</span>
    ${s.aviso ? `<p class="nom-falta">${esc(s.aviso)}</p>` : ''}
    <label><span class="etiqueta-mini">Tipo</span><select class="campo" name="categoria"><option value="">Elige el tipo…</option>${S.CATEGORIAS.map((c) => `<option ${c === s.categoria ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <label><span class="etiqueta-mini">Título</span><input class="campo" name="titulo" maxlength="${S.MAX.titulo}" placeholder="En pocas palabras" value="${esc(s.titulo)}"></label>
    <label><span class="etiqueta-mini">Situación actual</span><textarea class="campo" name="situacion" rows="4" maxlength="${S.MAX.texto}" placeholder="¿Cómo está ahora? ¿Cuál es el problema?">${esc(s.situacion)}</textarea></label>
    <label><span class="etiqueta-mini">Propuesta de mejora</span><textarea class="campo" name="propuesta" rows="4" maxlength="${S.MAX.texto}" placeholder="¿Qué propones y qué se ganaría?">${esc(s.propuesta)}</textarea></label>
    <div><span class="etiqueta-mini">Fotos (opcional, hasta ${S.MAX.fotos})</span><div class="sug-fotos"></div></div>
    <label class="boton secundario sug-subir">${IC.cargar} Añadir foto<input type="file" accept="image/*" multiple class="sr-archivo"></label>
    <p class="nom-falta" role="status" hidden></p>
    <button class="boton" type="submit">Enviar</button>
    <button class="boton secundario" type="button" name="borrador">Guardar borrador</button>
    ${guardada ? '<button class="boton secundario" type="button" name="borrar">Borrar</button>' : ''}</form>`);
  const aviso = $('p[role="status"]', v), fotos = $('.sug-fotos', v), subir = $('input[type="file"]', v);
  const decir = (t) => { aviso.textContent = t; aviso.hidden = !t; };
  const leer = () => { for (const k of ['categoria', 'titulo', 'situacion', 'propuesta']) s[k] = v.elements[k].value; };
  // Se guarda sola mientras se escribe: cerrar la ventana no pierde nada
  const guardar = () => {
    if (cerrado) return cola;
    leer();
    if (!S.conContenido(s) && !guardada) return cola;
    guardada = true;
    const copia = { ...s, fotos: [...s.fotos], estado: 'borrador', actualizada: new Date().toISOString() };
    cola = cola.then(async () => {
      // solo se escribe sobre lo que este formulario conoce: otra ventana pudo cambiarlo o borrarlo
      if (version === null) await almacen.guardar(copia);
      else if (!(await almacen.cambiar(copia.id, (x) => (x.estado === 'borrador' && x.actualizada === version ? copia : null)))) {
        decir('Se ha cambiado en otra ventana. Cierra y vuelve a abrirla.'); return false;
      }
      version = copia.actualizada; pintarLista(); return true;
    }).catch((e) => { console.warn(e); decir('No se ha podido guardar en este móvil. Libera espacio.'); return false; });
    return cola;
  };
  const pintarFotos = () => {
    fotos.innerHTML = '';
    s.fotos.forEach((f, i) => {
      const d = h(`<span class="sug-foto"><img src="${f}" alt="Foto ${i + 1}"><button type="button" aria-label="Quitar la foto ${i + 1}">×</button></span>`);
      $('button', d).onclick = () => { s.fotos.splice(i, 1); pintarFotos(); guardar(); };
      fotos.append(d);
    });
    subir.closest('label').hidden = s.fotos.length >= S.MAX.fotos;
  };
  let procesando = 0;
  const anadir = async (elegidas) => {
    procesando++;
    conFotosEnCurso.add(s.id);
    v.querySelector('[type="submit"]').disabled = true;
    decir('');
    for (const a of elegidas) {
      if (s.fotos.length >= S.MAX.fotos) { decir(`Solo caben ${S.MAX.fotos} fotos.`); break; }
      try { const d = await comprimir(a); if (s.fotos.length < S.MAX.fotos) s.fotos.push(d); } catch { decir('Esa foto no se puede usar. Prueba con otra (JPG o PNG).'); }
    }
    procesando--;
    if (!procesando) v.querySelector('[type="submit"]').disabled = false;
    pintarFotos();
    await guardar();
    if (!procesando) conFotosEnCurso.delete(s.id);
  };
  subir.onchange = () => {
    const elegidas = [...subir.files];
    subir.value = '';
    fotosListas = Promise.all([fotosListas, anadir(elegidas)]);
  };
  v.oninput = (e) => { if (e.target !== subir) guardar(); };
  v.elements.borrador.onclick = async () => {
    await fotosListas;
    if (!(await guardar())) return; // sigue abierta: no se ha podido guardar
    cerrado = true; vibrar(); cerrarHoja();
    toast(guardada ? 'Guardada como borrador' : 'No había nada que guardar');
  };
  if (v.elements.borrar) v.elements.borrar.onclick = async () => {
    if (v.elements.borrar.dataset.seguro !== 'si') { v.elements.borrar.dataset.seguro = 'si'; v.elements.borrar.textContent = 'Toca otra vez para borrar'; return; }
    cerrado = true;
    await cola;
    await almacen.borrar(s.id);
    cerrarHoja(); pintarLista(); toast('Sugerencia borrada');
  };
  v.onsubmit = async (e) => {
    e.preventDefault();
    leer();
    const f = S.faltan(s);
    if (f.length) { decir(`Falta ${f.join(', ')}.`); return; }
    if (procesando || cerrado) return;
    if (!URL_SUGERENCIAS) {
      if (!(await guardar())) return;
      cerrado = true; vibrar(); cerrarHoja();
      toast('El envío aún no está activo: queda guardada como borrador');
      return;
    }
    if (!(await guardar())) return;
    cerrado = true;
    try { await almacen.guardar(S.preparar(s, perfil() || p)); } catch { cerrado = false; decir('No se ha podido guardar en este móvil. Libera espacio.'); return; }
    vibrar(); cerrarHoja(); abierta = true;
    const caja = document.querySelector('[data-id="su-mias"]'); if (caja) caja.open = true;
    await pintarLista();
    toast(navigator.onLine ? 'Enviando…' : 'Sin conexión: se enviará sola');
    await sincronizarSugerencias();
    const final = await almacen.leer(s.id);
    if (final?.estado === 'revision') toast('Sugerencia enviada');
    else if (final?.estado === 'pendiente' && navigator.onLine) toast('Queda pendiente de enviar: se reintentará sola');
    else if (final?.aviso) toast(final.aviso);
  };
  pintarFotos();
  abrirHoja(v);
}
