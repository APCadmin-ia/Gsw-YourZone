// Sección «Contactos»: buscador, números internos oficiales y mis propios contactos.
import * as C from './contactos.js';
import { $, h, esc, toast, abrirHoja, cerrarHoja, vibrar, ICO, IC } from './ui.js';

const TEL = '<svg viewBox="0 0 24 24"><path d="M5 4h3.5l1.7 4.2-2.1 1.5a11 11 0 0 0 6.2 6.2l1.5-2.1 4.2 1.7V19a1.8 1.8 0 0 1-2 1.8C10.200 20 4 13.800 3.200 6A1.800 1.800 0 0 1 5 4Z"/></svg>';
const COPIAR = '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>';
let filtro = '';
const abiertos = { oficial: true, propios: true };

const fila = (c, propio) => `<div class="contacto" data-id-c="${esc(c.id)}">
  <span class="fila-texto"><b>${esc(c.nombre)}</b><span class="contacto-num">${esc(c.numero)}</span>${c.nota ? `<small>${esc(c.nota)}</small>` : ''}</span>
  <span class="contacto-acc">
    ${propio ? `<button class="icono-btn" data-a="editar" aria-label="Editar ${esc(c.nombre)}">${IC.lapiz}</button>` : ''}
    <button class="icono-btn" data-a="copiar" aria-label="Copiar el número de ${esc(c.nombre)}">${COPIAR}</button>
    <a class="icono-btn llamar" data-a="llamar" href="${esc(C.enlaceTel(c.numero))}" aria-label="Llamar a ${esc(c.nombre)}">${TEL}</a>
  </span></div>`;

function listas() {
  const of = C.buscar(filtro, C.oficiales()), mios = C.buscar(filtro, C.propios());
  const grupos = new Map();
  for (const c of of) { const g = c.grupo || 'Otros'; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(c); }
  const oficial = !C.oficiales().length
    ? '<div class="grupo-vacio">La lista oficial de números internos todavía no está disponible. En cuanto la tengamos aparecerá aquí.</div>'
    : (of.length ? [...grupos].map(([g, l]) => `<p class="etiqueta-mini contacto-grupo">${esc(g)}</p>${C.ordenar(l).map((c) => fila(c, false)).join('')}`).join('') : '<div class="grupo-vacio">Nada coincide con la búsqueda.</div>');
  const propios = mios.length ? mios.map((c) => fila(c, true)).join('')
    : `<div class="grupo-vacio">${filtro ? 'Nada coincide con la búsqueda.' : 'Guarda aquí los números que más uses: compañeros, tu jefe de turno, Recursos Humanos…'}</div>`;
  return { oficial, propios, nOf: of.length, nMios: mios.length };
}

export function pintarContactos() {
  const panel = $('#panel-contactos');
  if (!panel) return;
  panel.innerHTML = '';
  panel.append(h('<div class="cabecera-seccion"><h2>Contactos</h2></div>'));
  const busca = h(`<div class="buscador" data-id="co-buscar"><input class="campo" type="search" placeholder="Buscar nombre o número…" aria-label="Buscar un contacto" value="${esc(filtro)}" enterkeyhint="search"></div>`);
  const grupo = (clave, id, titulo, icono) => {
    const d = h(`<details class="grupo" data-id="${id}" ${abiertos[clave] ? 'open' : ''}>
      <summary><span class="ico">${icono}</span><span><b>${titulo}</b><small></small></span>${ICO.flecha}</summary><div class="grupo-cuerpo"></div></details>`);
    d.addEventListener('toggle', () => { if (!filtro) abiertos[clave] = d.open; });
    return d;
  };
  const oficial = grupo('oficial', 'co-oficial', 'Números de la empresa', TEL);
  const propios = grupo('propios', 'co-propios', 'Mis contactos', IC.usuario);
  const nuevo = h(`<button class="boton" data-id="co-nuevo">${IC.mas} Añadir contacto</button>`);
  const rellenar = () => {
    const l = listas();
    $('.grupo-cuerpo', oficial).innerHTML = l.oficial;
    $('.grupo-cuerpo', propios).innerHTML = l.propios;
    $('small', oficial).textContent = C.oficiales().length ? `${l.nOf} ${l.nOf === 1 ? 'número' : 'números'}` : 'Pendiente de la lista';
    $('small', propios).textContent = l.nMios ? `${l.nMios} · solo en este móvil` : 'Solo en este móvil';
    if (filtro) { oficial.open = true; propios.open = true; }
  };
  $('input', busca).oninput = (e) => { filtro = e.target.value; rellenar(); };
  nuevo.onclick = () => { vibrar(); hojaContacto(); };
  const clic = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const id = b.closest('.contacto').dataset.idC;
    const c = (oficial.contains(b) ? C.oficiales() : C.propios()).find((x) => x.id === id);
    if (!c) return;
    if (b.dataset.a === 'editar') { vibrar(); hojaContacto(c); }
    if (b.dataset.a === 'copiar') {
      try { await navigator.clipboard.writeText(c.numero); vibrar(); toast(`Copiado: ${c.numero}`); } catch { toast(`Número: ${c.numero}`); }
    }
  };
  oficial.onclick = clic; propios.onclick = clic;
  rellenar();
  panel.append(busca, nuevo, propios, oficial);
}

function hojaContacto(c = null) {
  const v = h(`<form class="form-hoja" autocomplete="off"><h3>${c ? 'Editar contacto' : 'Nuevo contacto'}</h3>
    <label><span class="etiqueta-mini">Nombre</span><input class="campo" id="co-nombre" maxlength="${C.MAX_NOMBRE}" autocapitalize="words" placeholder="Ej.: Mantenimiento eléctrico" value="${esc(c?.nombre || '')}"></label>
    <label><span class="etiqueta-mini">Número</span><input class="campo" id="co-numero" type="tel" inputmode="tel" maxlength="25" placeholder="Ej.: 9150 o 600 123 456" value="${esc(c?.numero || '')}"></label>
    <label><span class="etiqueta-mini">Nota (opcional)</span><input class="campo" id="co-nota" maxlength="${C.MAX_NOTA}" value="${esc(c?.nota || '')}"></label>
    <p class="ayuda" id="co-aviso"></p>
    <button class="boton" type="submit">Guardar</button>
    ${c ? '<button class="boton secundario" type="button" id="co-borrar">Borrar contacto</button>' : ''}</form>`);
  v.onsubmit = (e) => {
    e.preventDefault();
    const nombre = $('#co-nombre', v).value.trim(), numero = $('#co-numero', v).value.trim();
    if (!nombre) { $('#co-aviso', v).textContent = 'Escribe un nombre.'; return; }
    if (!C.limpiarNumero(numero)) { $('#co-aviso', v).textContent = 'Escribe un número válido (al menos 2 cifras).'; return; }
    if (!C.guardarContacto({ id: c?.id || C.nuevoId(), nombre, numero, nota: $('#co-nota', v).value })) { $('#co-aviso', v).textContent = 'No caben más contactos.'; return; }
    cerrarHoja(); vibrar(); toast('Contacto guardado'); pintarContactos();
  };
  if (c) $('#co-borrar', v).onclick = (e) => {
    const b = e.currentTarget;
    if (b.dataset.confirmar !== 'si') { b.dataset.confirmar = 'si'; b.classList.add('peligro'); b.textContent = 'Pulsa otra vez para borrar'; return; }
    C.borrarContacto(c.id); cerrarHoja(); vibrar(); toast('Contacto borrado'); pintarContactos();
  };
  abrirHoja(v);
}
