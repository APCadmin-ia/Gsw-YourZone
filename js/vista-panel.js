// Panel del administrador con los datos del servidor: altas por aprobar, personas y uso.
// La contraseña y el código del móvil se comprueban en el servidor; la sesión solo vive mientras la app está abierta.
import { pedir, bajar } from './servidor.js';
import * as A from './admin-datos.js';
import * as D from './datos.js';
import { TIPOS } from './zonas.js';
import { h, esc, toast } from './ui.js';

let llave = null;
let vez = 0; // sube al cerrar: una entrada que llegue tarde ya no vale
const NOMBRE = { libre: 'Día libre', medio: 'Medio día', salida: 'Salida' };
const ROL = { jefe: 'Jefe de relevo', adjunto: 'Adjunto' };
const ESTADO_SUG = { revision: 'En revisión', aprobada: 'Aprobada', rechazada: 'Rechazada' };
const fecha = (t) => (t ? new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : 'nunca');
const trabajo = (p) => [TIPOS[p.tipo]?.corto || p.tipo, p.zona, p.relevo ? `relevo ${p.relevo}` : '', ROL[p.rol] || ''].filter(Boolean).join(' · ');
const boton = (accion, id, texto, clase = '', revision = '') => `<button type="button" class="chip ${clase}" data-accion="${accion}" data-id="${esc(id)}" data-revision="${esc(revision)}">${texto}</button>`;
/** Al cerrar el administrador se cierra también la sesión del panel, haya o no conexión */
export function cerrarPanel() {
  vez++;
  if (!llave) return;
  pedir('POST', '/v1/admin/salir', { llave, cuerpo: {} }).catch(() => {});
  llave = null;
}
const fila = (titulo, sub, botones = '') => `<div class="fila"><span class="fila-texto"><b>${esc(titulo)}</b><small>${esc(sub)}</small></span>${botones}</div>`;

export function panel() {
  const zona = h('<div class="panel-servidor"></div>');
  let ultimoCodigo = '';

  const entrada = () => {
    zona.innerHTML = `<form class="form-hoja" autocomplete="off">
      <input class="campo" name="clave" type="password" autocomplete="current-password" placeholder="Contraseña del panel" aria-label="Contraseña del panel">
      <input class="campo" name="codigo" inputmode="numeric" maxlength="7" autocomplete="one-time-code" placeholder="Código de 6 cifras de tu móvil" aria-label="Código de tu móvil">
      <button class="boton" type="submit">Entrar</button></form>`;
    zona.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const mia = vez;
      try {
        const r = await pedir('POST', '/v1/admin/entrar', { cuerpo: { clave: f.get('clave'), codigo: f.get('codigo') } });
        if (mia !== vez) { pedir('POST', '/v1/admin/salir', { llave: r.llave, cuerpo: {} }).catch(() => {}); return; }
        llave = r.llave; await cargar();
      } catch (err) { toast(err.message); }
    };
  };

  async function cargar() {
    let r;
    try { r = await pedir('GET', '/v1/admin/resumen', { llave }); } catch (err) {
      if (err.estado === 401) { llave = null; entrada(); } else { zona.innerHTML = `<p class="ayuda">${esc(err.message)}</p>${boton('recargar', '', 'Reintentar')}`; }
      return;
    }
    const pendientes = r.personas.filter((p) => p.estado === 'pendiente' || p.cambio);
    const resto = r.personas.filter((p) => p.estado !== 'pendiente');
    zona.innerHTML = `
      <span class="etiqueta-mini">Por aprobar (${pendientes.length})</span>
      ${pendientes.map((p) => {
        const nuevo = p.cambio ? { ...p, ...p.cambio } : { ...p, rol: p.rolPedido };
        return fila(nuevo.nombre, `${p.cambio ? 'Cambio · ' : 'Alta · '}${trabajo(nuevo)}${p.cambio && p.cambio.nombre !== p.nombre ? ` (antes ${p.nombre})` : ''}`, boton('aprobar', p.id, 'Aprobar', '', p.revision) + boton('rechazar', p.id, 'No', 'peligro', p.revision));
      }).join('') || '<p class="ayuda">Nada pendiente.</p>'}
      <span class="etiqueta-mini">Invitar</span>
      <button type="button" class="boton secundario pequeno" data-accion="invitar">Crear código de invitación</button>
      ${ultimoCodigo}
      <p class="ayuda">Códigos sin usar: ${r.invitaciones.length}</p>
      <span class="etiqueta-mini">Días pedidos sin aprobación (${r.apuntadas.length})</span>
      ${r.apuntadas.map((s) => fila(s.nombre, `${fecha(s.fecha)} · ${NOMBRE[s.tipo]} · ${trabajo({ tipo: s.clase, zona: s.zona, relevo: s.relevo })}`)).join('') || '<p class="ayuda">Ninguno.</p>'}
      <span class="etiqueta-mini">Calendarios para todos</span>
      ${Object.entries(A.cambios().calendarios).filter(([, x]) => x.datos).map(([a]) => fila(a, 'Cargado en este móvil', boton('publicar', a, 'Publicar para todos'))).join('')}
      ${r.calendarios.map((c) => fila(String(c.anio), `Publicado el ${fecha(c.publicado)}`, boton('retirar', c.anio, 'Retirar', 'peligro'))).join('')}
      <p class="ayuda">Para publicar uno, cárgalo antes en «Calendario de relevos».</p>
      <span class="etiqueta-mini">Copias de seguridad</span>
      <p class="ayuda">${r.ultimaCopia ? `El servidor guarda una al día. Última: ${fecha(r.ultimaCopia)}.` : 'Todavía no hay copia en el servidor.'}</p>
      ${boton('copia', '', 'Bajar una copia')}
      <span class="etiqueta-mini">Uso</span>
      ${fila('Personas activas', `${r.activos7} en 7 días · ${r.activos30} en 30 días`)}
      ${fila('Secciones más abiertas (30 días)', r.secciones.map((s) => `${s.seccion} ${s.n}`).join(' · ') || 'Sin datos')}
      <span class="etiqueta-mini">Sugerencias (${r.totalSugerencias})</span>
      ${r.totalSugerencias > r.sugerencias.length ? `<p class="ayuda">Se ven ${r.sugerencias.length}: primero las que esperan revisión, de la más antigua a la más nueva.</p>` : ''}
      ${r.sugerencias.map((s) => `<details class="admin-esc"><summary>${esc(s.titulo)}<small>${esc(ESTADO_SUG[s.estado] || '')} · ${esc(s.nombre)}</small></summary>
        <p class="ayuda">${esc(s.categoria)} · ${fecha(s.creada)} · ${esc(s.zona)}${s.relevo ? ` · relevo ${esc(s.relevo)}` : ''}</p>
        <p class="ayuda"><b>Situación:</b> ${esc(s.situacion)}</p><p class="ayuda"><b>Propuesta:</b> ${esc(s.propuesta)}</p>
        <div class="sug-fotos" data-fotos="${esc(s.id)}">${s.nfotos ? boton('fotos', s.id, `Ver ${s.nfotos === 1 ? 'la foto' : `las ${s.nfotos} fotos`}`) : ''}</div>
        <div class="fila">${boton('aprobada', s.id, 'Aprobar')}${boton('rechazada', s.id, 'Rechazar')}${boton('revision', s.id, 'En revisión')}</div></details>`).join('') || '<p class="ayuda">Ninguna.</p>'}
      <span class="etiqueta-mini">Personas (${resto.length})</span>
      ${resto.map((p) => `<details class="admin-esc"><summary>${esc(p.nombre)}<small>${p.estado === 'bloqueada' ? 'Bloqueada' : `Último uso: ${fecha(p.ultimoUso)}`}</small></summary>
        <p class="ayuda">${esc(trabajo(p))}${p.puesto ? ` · ${esc(p.puesto)}` : ''}<br>Alta ${fecha(p.alta)} · ${p.dias30} ${p.dias30 === 1 ? 'día' : 'días'} de uso en 30 · ${p.instalada ? 'app instalada' : 'en el navegador'}${p.plataforma ? ` (${esc(p.plataforma)})` : ''}${p.version ? ` · v${esc(p.version)}` : ''}</p>
        <div class="fila">${p.estado === 'bloqueada' ? boton('desbloquear', p.id, 'Desbloquear') : boton('recuperacion', p.id, 'Código para otro móvil') + (p.rol ? boton('quitar-mando', p.id, 'Quitar mando') : '') + boton('bloquear', p.id, 'Bloquear', 'peligro')}${boton('borrar', p.id, 'Borrar', 'peligro')}</div></details>`).join('')}
      ${boton('recargar', '', 'Actualizar')} ${boton('salir', '', 'Cerrar el panel')}`;
  }

  const codigoHtml = (titulo, r) => `<div class="aviso-suave"><span>${titulo}: <b class="codigo">${esc(r.codigo)}</b><br>Vale hasta el ${fecha(r.caduca)} y solo una vez.</span></div>`;

  zona.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-accion]');
    if (!b) return;
    const { accion, id } = b.dataset;
    // lo que quita acceso o borra pide un segundo toque
    if (['rechazar', 'bloquear', 'borrar', 'quitar-mando', 'retirar', 'publicar'].includes(accion) && !b.dataset.seguro) {
      b.dataset.seguro = '1'; const antes = b.textContent; b.textContent = '¿Seguro?';
      setTimeout(() => { delete b.dataset.seguro; b.textContent = antes; }, 3500);
      return;
    }
    b.disabled = true;
    try {
      if (accion === 'salir') { cerrarPanel(); entrada(); return; }
      if (accion === 'copia') {
        const url = URL.createObjectURL(await bajar('/v1/admin/copia', llave));
        const a = Object.assign(document.createElement('a'), { href: url, download: `gsw-copia-${D.iso(D.hoy())}.db` });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      if (accion === 'fotos') {
        const { fotos } = await pedir('GET', `/v1/admin/sugerencias/${id}`, { llave });
        const caja = zona.querySelector(`[data-fotos="${id}"]`);
        caja.replaceChildren(...fotos.filter((x) => x.startsWith('data:image/jpeg;base64,')).map((x) => Object.assign(new Image(), { src: x, alt: 'Foto adjunta', className: 'foto-panel' })));
        return;
      }
      if (['aprobada', 'rechazada', 'revision'].includes(accion)) await pedir('POST', `/v1/admin/sugerencias/${id}`, { llave, cuerpo: { estado: accion } });
      else if (accion === 'invitar') ultimoCodigo = codigoHtml('Código nuevo', await pedir('POST', '/v1/admin/invitaciones', { llave, cuerpo: {} }));
      else if (accion === 'publicar') { await pedir('POST', '/v1/admin/calendarios', { llave, cuerpo: A.cambios().calendarios[id].datos }); toast('Publicado: lo verán al abrir la app'); }
      else if (accion === 'retirar') await pedir('POST', `/v1/admin/calendarios/${id}/retirar`, { llave, cuerpo: {} });
      else if (accion !== 'recargar' && accion !== 'copia') {
        const r = await pedir('POST', `/v1/admin/personas/${id}/${accion}`, { llave, cuerpo: { revision: Number(b.dataset.revision) } });
        if (r.codigo) ultimoCodigo = codigoHtml('Código para su móvil nuevo', r);
      }
    } catch (err) { toast(err.message); }
    await cargar();
  });

  if (llave) cargar(); else entrada();
  return zona;
}
