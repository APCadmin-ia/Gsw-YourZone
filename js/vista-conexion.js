// Tarjeta «Conexión» de Ajustes: conectar con el código de invitación y ver si ya está aprobada.
import * as S from './servidor.js';
import { h, esc, toast } from './ui.js';

export const AVISO = 'Se enviarán tu nombre, tipo, zona, relevo, puesto, si eres mando, cuándo usas la app, qué secciones abres (se cuentan en total), el tipo de móvil, la versión y los días libres y salidas que pidas.';

const ESTADOS = {
  pendiente: ['Pendiente de aprobación', 'El administrador tiene que aceptarte'],
  activa: ['Conectado', 'Tu móvil está reconocido'],
};

export function tarjetaConexion() {
  if (!S.hayServidor()) return null;
  const card = h('<div class="tarjeta" data-id="aj-conexion"></div>');
  const pintar = () => {
    const c = S.conexion();
    if (c?.yo) {
      const [t, d] = ESTADOS[c.yo.estado] || ['Conexión', ''];
      card.innerHTML = `<h2>Conexión</h2><div class="fila"><span class="fila-texto"><b>${t}</b><small>${esc(c.yo.cambioPendiente ? 'Hay un cambio de tus datos pendiente de aprobar' : d)}</small></span></div>${S.noCoincide() ? '<p class="ayuda">Los datos de este móvil no coinciden con los aprobados.</p><button type="button" class="boton secundario pequeno" data-a="enviar">Pedir que se usen los de este móvil</button>' : ''}`;
      return;
    }
    card.innerHTML = `<h2>Conexión</h2><p class="ayuda">Escribe el código que te ha dado el administrador. ${AVISO} Tus nóminas y notas no salen del móvil.</p>
      <input class="campo" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Código (ej.: ABCDE-23456)" aria-label="Código">
      <button type="button" class="boton" data-a="conectar">Conectar</button>
      <button type="button" class="boton secundario pequeno" data-a="recuperar">Es un código de recuperación</button>`;
  };
  card.onclick = async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    if (b.dataset.a === 'enviar') { b.disabled = true; await S.enviarMisDatos(); pintar(); return; }
    const codigo = card.querySelector('input').value.trim();
    if (!codigo) { toast('Escribe el código'); return; }
    b.disabled = true;
    try { await (b.dataset.a === 'recuperar' ? S.recuperar(codigo) : S.conectar(codigo)); toast('Hecho'); pintar(); S.sincronizar().then(pintar); } catch (err) { toast(err.message); b.disabled = false; }
  };
  pintar();
  S.sincronizar().then((c) => { if (c !== null || !S.conexion()) pintar(); });
  return card;
}
