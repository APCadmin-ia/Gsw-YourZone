// Solicitudes de día libre, medio día y salida. Quién puede pedir, ver y responder se decide aquí.
import { todoONada } from './base.mjs';

export const TIPOS_SOL = ['libre', 'medio', 'salida'];
export const MAX_SALIDAS = 2;
const MAX_PENDIENTES = 30;
const DIA = 864e5;
const diaMadrid = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' });
const valor = (tipo) => (tipo === 'libre' ? 1 : tipo === 'medio' ? 0.5 : 0);

export function crearSolicitudes({ db, ahora, fallo, anotar, cal, avisar }) {
  const q = (sql) => db.prepare(sql);
  const hoy = () => diaMadrid.format(ahora());
  const VIVAS = "estado IN ('pendiente', 'aceptada', 'apuntada')";
  const exigirActiva = (p) => { if (p.estado !== 'activa') fallo(403, 'Tu alta aún no está aprobada'); };
  const rolDe = (p) => (p.rol === 'jefe' ? 'Jefe de relevo' : 'Adjunto');

  /** Días libres (contando medios) y salidas de una persona. `estados` decide si cuentan las pendientes. */
  const gastado = (persona, desde, estados = VIVAS) => q(`SELECT tipo FROM solicitudes WHERE persona = ? AND substr(fecha, 1, ${desde.length}) = ? AND ${estados}`).all(persona, desde);
  const libres = (l) => l.reduce((s, x) => s + valor(x.tipo), 0);
  const salidas = (l) => l.filter((x) => x.tipo === 'salida').length;

  /** ¿Puede este mando responder a la solicitud de esa persona? Nadie responde a la suya. */
  const puede = (m, p) => m.estado === 'activa' && !!m.rol && m.id !== p.id && p.estado === 'activa' && p.relevo === m.relevo &&
    (m.rol === 'jefe' || (p.zona === m.zona && !p.rol));

  /** ¿Cabe otra solicitud de ese tipo? Cuentan las vivas, así que se comprueba al pedir y al recuperar una rechazada. */
  function exigirCupo(p, tipo, fecha) {
    const cupo = p.relevo ? cal.de(fecha.slice(0, 4))?.dias_libres?.[p.relevo] : undefined;
    if (valor(tipo) && cupo !== undefined && libres(gastado(p.id, fecha.slice(0, 4))) + valor(tipo) > cupo) fallo(409, 'No quedan días libres ese año');
    if (tipo === 'salida' && salidas(gastado(p.id, fecha.slice(0, 7))) >= MAX_SALIDAS) fallo(409, 'Ya hay 2 salidas ese mes');
  }

  function nombreDe(s) {
    if (!s.resuelta_por) return s.resuelta_rol || '';
    const r = q('SELECT nombre FROM personas WHERE id = ?').get(s.resuelta_por);
    return r ? `${r.nombre} (${s.resuelta_rol})` : s.resuelta_rol;
  }
  const publica = (s) => ({ id: s.id, tipo: s.tipo, fecha: s.fecha, estado: s.estado, revision: s.revision, por: nombreDe(s) });

  function lista(p) {
    exigirActiva(p);
    const desde = diaMadrid.format(ahora() - 31 * DIA);
    const mias = q('SELECT * FROM solicitudes WHERE persona = ? ORDER BY fecha, creada').all(p.id).map(publica);
    if (!p.rol) return { mias, equipo: null };
    // El jefe de relevo ve todo su relevo; el adjunto, su zona
    const gente = q("SELECT id, nombre, zona, puesto, rol, relevo, estado FROM personas WHERE estado = 'activa' AND tipo = 'relevos' AND relevo = ? ORDER BY nombre COLLATE NOCASE")
      .all(p.relevo).filter((x) => p.rol === 'jefe' || x.zona === p.zona);
    const solicitudes = gente.filter((x) => x.id !== p.id).flatMap((x) =>
      q("SELECT * FROM solicitudes WHERE persona = ? AND fecha >= ? AND estado != 'cancelada' ORDER BY fecha, creada").all(x.id, desde).map((s) => ({
        ...publica(s), persona: x.id, nombre: x.nombre, zona: x.zona, puedo: puede(p, x),
      })));
    solicitudes.sort((a, b) => a.fecha.localeCompare(b.fecha));
    // con cada persona, lo que ya tiene concedido por la app (días libres por año y salidas por mes)
    const personas = gente.map((x) => {
      const dias = {}, sal = {};
      for (const s of q("SELECT tipo, fecha FROM solicitudes WHERE persona = ? AND estado IN ('aceptada', 'apuntada')").all(x.id)) {
        if (valor(s.tipo)) dias[s.fecha.slice(0, 4)] = (dias[s.fecha.slice(0, 4)] || 0) + valor(s.tipo);
        else sal[s.fecha.slice(0, 7)] = (sal[s.fecha.slice(0, 7)] || 0) + 1;
      }
      return { id: x.id, nombre: x.nombre, zona: x.zona, puesto: x.puesto, rol: x.rol, libres: dias, salidas: sal };
    });
    return { mias, equipo: { personas, solicitudes } };
  }

  // ---------- Avisos ----------
  const TIPO = { libre: 'día libre', medio: 'medio día', salida: 'salida' };
  const cuando = (f) => new Date(Date.parse(f)).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  /** Los mandos que pueden responder a esta persona */
  const quienResponde = (p) => q("SELECT * FROM personas WHERE estado = 'activa' AND rol IS NOT NULL AND relevo = ?").all(p.relevo).filter((m) => puede(m, p)).map((m) => m.id);

  /** Lo apuntado sin aprobación (oficina y jefes de relevo), para el panel del administrador */
  const apuntadas = () => q(`SELECT s.tipo, s.fecha, p.nombre, p.tipo AS clase, p.zona, p.relevo FROM solicitudes s JOIN personas p ON p.id = s.persona
    WHERE s.estado = 'apuntada' AND s.fecha >= ? ORDER BY s.fecha, p.nombre LIMIT 100`).all(hoy());

  /** Día laborable de oficina: lunes a viernes y no festivo. null si no hay calendario de ese año */
  function laborableOficina(fecha) {
    const c = cal.de(fecha.slice(0, 4));
    if (!c) return null;
    const dia = new Date(Date.parse(fecha)).getUTCDay();
    return dia >= 1 && dia <= 5 && !(c.festivos || []).some((f) => f.fecha === fecha);
  }

  function pedir(p, c) {
    exigirActiva(p);
    if (p.tipo !== 'relevos' && p.tipo !== 'oficina') fallo(403, 'Los eventuales no piden días desde aquí');
    const id = typeof c.id === 'string' && /^[\w-]{16,40}$/.test(c.id) ? c.id : fallo(400, 'Formato no válido');
    const { tipo, fecha } = c;
    if (!TIPOS_SOL.includes(tipo) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) fallo(400, 'Formato no válido');
    return todoONada(db, () => {
      const ya = q('SELECT * FROM solicitudes WHERE id = ?').get(id);
      if (ya) { // la misma petición repetida porque se perdió la respuesta
        if (ya.persona === p.id && ya.tipo === tipo && ya.fecha === fecha) return publica(ya);
        fallo(409, 'Esa solicitud ya existe');
      }
      const real = !Number.isNaN(Date.parse(fecha)) && new Date(Date.parse(fecha)).toISOString().slice(0, 10) === fecha;
      if (p.tipo === 'oficina') {
        const laborable = real ? laborableOficina(fecha) : null;
        if (laborable === null) fallo(400, 'No hay calendario para ese día');
        if (fecha < hoy()) fallo(400, 'Ese día ya ha pasado');
        if (!laborable) fallo(400, 'Ese día no trabajas');
      } else {
        const turno = real ? cal.de(fecha.slice(0, 4))?.relevos?.[p.relevo]?.[fecha.slice(5, 7)]?.[+fecha.slice(8) - 1] : null;
        if (!turno) fallo(400, 'No hay calendario para ese día');
        if (fecha < hoy()) fallo(400, 'Ese día ya ha pasado');
        if (!'MTN'.includes(turno)) fallo(400, 'Ese día no tienes turno');
      }
      if (q(`SELECT 1 FROM solicitudes WHERE persona = ? AND fecha = ? AND ${VIVAS}`).get(p.id, fecha)) fallo(409, 'Ya tienes una solicitud para ese día');
      if (q("SELECT COUNT(*) n FROM solicitudes WHERE persona = ? AND estado = 'pendiente' AND fecha >= ?").get(p.id, hoy()).n >= MAX_PENDIENTES) fallo(409, 'Tienes demasiadas solicitudes sin responder');
      exigirCupo(p, tipo, fecha);
      // El jefe de relevo y horario de oficina no tienen a nadie por encima en la app todavía: queda apuntado, sin aprobación
      const estado = p.rol === 'jefe' || p.tipo === 'oficina' ? 'apuntada' : 'pendiente';
      q('INSERT INTO solicitudes (id, persona, tipo, fecha, estado, creada) VALUES (?, ?, ?, ?, ?, ?)').run(id, p.id, tipo, fecha, estado, ahora());
      anotar('solicitud', p.id, `${tipo} ${fecha}`);
      if (estado === 'pendiente') avisar(quienResponde(p), 'Nueva solicitud', `${p.nombre} pide ${TIPO[tipo]} el ${cuando(fecha)}`);
      return publica(q('SELECT * FROM solicitudes WHERE id = ?').get(id));
    });
  }

  const buscar = (id) => q('SELECT * FROM solicitudes WHERE id = ?').get(id) || fallo(404, 'Esa solicitud no existe');

  function cancelar(p, id) {
    exigirActiva(p);
    return todoONada(db, () => {
      const s = buscar(id);
      if (s.persona !== p.id) fallo(404, 'Esa solicitud no existe');
      if (s.estado === 'cancelada') return publica(s);
      if (s.fecha < hoy()) fallo(409, 'Ese día ya ha pasado');
      if (s.estado === 'rechazada') fallo(409, 'Ya estaba rechazada');
      q("UPDATE solicitudes SET estado = 'cancelada', revision = revision + 1 WHERE id = ?").run(id);
      anotar('solicitud-cancelada', p.id, `${s.tipo} ${s.fecha}`);
      if (s.estado !== 'apuntada') avisar(quienResponde(p), 'Solicitud anulada', `${p.nombre} anula ${TIPO[s.tipo]} el ${cuando(s.fecha)}`);
      return publica(buscar(id));
    });
  }

  /** `decision` vacía = deshacer. `revision` es la que se veía: si ha cambiado, gana quien respondió antes. */
  function responder(m, id, c) {
    exigirActiva(m);
    const decision = c.decision;
    if (!['aceptada', 'rechazada', ''].includes(decision)) fallo(400, 'Formato no válido');
    return todoONada(db, () => {
      const s = buscar(id);
      const p = q('SELECT * FROM personas WHERE id = ?').get(s.persona);
      if (!puede(m, p)) fallo(403, 'No puedes responder a esta solicitud');
      if (c.revision !== s.revision) fallo(409, 'Alguien se ha adelantado. Revísala otra vez.');
      if (s.fecha < hoy()) fallo(409, 'Ese día ya ha pasado');
      if (decision ? s.estado !== 'pendiente' : !['aceptada', 'rechazada'].includes(s.estado)) fallo(409, 'Ya no se puede');
      // si se ha publicado otro calendario y ese día ya no se trabaja, no se puede conceder
      const turnoHoy = cal.de(s.fecha.slice(0, 4))?.relevos?.[p.relevo]?.[s.fecha.slice(5, 7)]?.[+s.fecha.slice(8) - 1];
      if (decision === 'aceptada' && !'MTN'.includes(turnoHoy || '-')) fallo(409, 'Con el calendario actual ese día no tiene turno');
      // al deshacer un rechazo la solicitud vuelve a ocupar: no puede haber otra viva ese día
      if (!decision && s.estado === 'rechazada') {
        if (q(`SELECT 1 FROM solicitudes WHERE persona = ? AND fecha = ? AND ${VIVAS}`).get(s.persona, s.fecha)) fallo(409, 'Ya ha pedido otra cosa ese día');
        exigirCupo(p, s.tipo, s.fecha);
      }
      q('UPDATE solicitudes SET estado = ?, resuelta = ?, resuelta_por = ?, resuelta_rol = ?, revision = revision + 1 WHERE id = ?')
        .run(decision || 'pendiente', decision ? ahora() : null, decision ? m.id : null, decision ? rolDe(m) : null, id);
      anotar(decision ? `solicitud-${decision}` : 'solicitud-deshecha', s.persona, `${s.tipo} ${s.fecha} por ${m.id}`);
      avisar([s.persona], decision ? `Solicitud ${decision}` : 'Solicitud otra vez pendiente', `Tu ${TIPO[s.tipo]} del ${cuando(s.fecha)}`);
      return publica(buscar(id));
    });
  }

  /** Al cambiar de relevo o de tipo, lo que estaba sin responder ya no tiene sentido */
  const anularPendientes = (persona) => q("UPDATE solicitudes SET estado = 'cancelada', revision = revision + 1 WHERE persona = ? AND estado = 'pendiente'").run(persona);
  const limpiar = () => q('DELETE FROM solicitudes WHERE fecha < ?').run(diaMadrid.format(ahora() - 400 * DIA));

  return { lista, pedir, cancelar, responder, apuntadas, anularPendientes, limpiar };
}
