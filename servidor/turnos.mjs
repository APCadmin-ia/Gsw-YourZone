// Eventuales: el mando asigna días, el eventual contesta y avisa de los días que no puede.
import { todoONada } from './base.mjs';
import { ZONAS_ADJUNTO } from '../js/zonas.js';

const DIA = 864e5;
const MAX_FECHAS = 62;
const VIVAS = "estado IN ('pendiente', 'aceptada')";
const diaMadrid = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' });
const esFecha = (f) => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f)) && new Date(Date.parse(f)).toISOString().slice(0, 10) === f;

const cuando = (f) => new Date(Date.parse(f)).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function crearTurnos({ db, ahora, fallo, anotar, avisar }) {
  const q = (sql) => db.prepare(sql);
  const hoy = () => diaMadrid.format(ahora());
  const enUnAnio = () => diaMadrid.format(ahora() + 500 * DIA);
  const exigirActiva = (p) => { if (p.estado !== 'activa') fallo(403, 'Tu alta aún no está aprobada'); };
  const exigirMando = (p) => { exigirActiva(p); if (!p.rol) fallo(403, 'Solo los mandos pueden hacer esto'); };
  const valida = (f) => (esFecha(f) && f >= hoy() && f <= enUnAnio() ? f : fallo(400, 'Esa fecha no vale'));
  /** El jefe de relevo, lo de su relevo; el adjunto, además, solo su zona */
  const enAlcance = (m, a) => a.relevo === m.relevo && (m.rol === 'jefe' || a.zona === m.zona);
  const ocupado = (persona, fecha) => !!q(`SELECT 1 FROM turnos WHERE persona = ? AND fecha = ? AND ${VIVAS}`).get(persona, fecha) || !!q('SELECT 1 FROM no_disponible WHERE persona = ? AND fecha = ?').get(persona, fecha);
  const publica = (a) => ({ id: a.id, fecha: a.fecha, turno: a.turno, zona: a.zona, puesto: a.puesto, estado: a.estado, version: a.version, por: a.por_rol });
  const buscar = (id) => q('SELECT * FROM turnos WHERE id = ?').get(id) || fallo(404, 'Ese turno no existe');

  function lista(p) {
    exigirActiva(p);
    const desde = diaMadrid.format(ahora() - 45 * DIA);
    // lo propio se devuelve entero: un móvil que tarda en conectarse debe enterarse de lo que se quitó
    const mias = p.tipo === 'eventual' ? q('SELECT * FROM turnos WHERE persona = ? ORDER BY fecha').all(p.id).map(publica) : [];
    const noPuedo = q('SELECT fecha FROM no_disponible WHERE persona = ? AND fecha >= ? ORDER BY fecha').all(p.id, hoy()).map((x) => x.fecha);
    if (!p.rol) return { mias, noPuedo, equipo: null };
    const eventuales = q("SELECT id, nombre FROM personas WHERE estado = 'activa' AND tipo = 'eventual' ORDER BY nombre COLLATE NOCASE").all().map((x) => ({
      ...x,
      ocupado: q(`SELECT fecha FROM turnos WHERE persona = ? AND fecha >= ? AND ${VIVAS} UNION SELECT fecha FROM no_disponible WHERE persona = ? AND fecha >= ?`).all(x.id, desde, x.id, desde).map((y) => y.fecha),
    }));
    const del = q("SELECT t.* FROM turnos t JOIN personas e ON e.id = t.persona WHERE e.estado = 'activa' AND t.relevo = ? AND t.fecha >= ? AND t.estado != 'quitada' ORDER BY t.fecha").all(p.relevo, desde)
      .filter((a) => enAlcance(p, a)).map((a) => ({ ...publica(a), persona: a.persona }));
    return { mias, noPuedo, equipo: { eventuales, asignaciones: del } };
  }

  function asignar(m, c) {
    exigirMando(m);
    const zona = m.rol === 'adjunto' ? m.zona : c.zona;
    if (!ZONAS_ADJUNTO.includes(zona) || (c.zona && c.zona !== zona)) fallo(403, 'No puedes asignar en esa zona');
    if (!['M', 'T', 'N'].includes(c.turno) || !Array.isArray(c.fechas) || !c.fechas.length || c.fechas.length > MAX_FECHAS) fallo(400, 'Formato no válido');
    const fechas = [...new Set(c.fechas.map(valida))];
    const puesto = String(c.puesto ?? '').replace(/[^\w-]/g, '').slice(0, 80);
    return todoONada(db, () => {
      const e = q("SELECT id FROM personas WHERE id = ? AND estado = 'activa' AND tipo = 'eventual'").get(String(c.persona)) || fallo(404, 'Ese eventual no existe');
      let hechas = 0;
      for (const fecha of fechas) {
        if (ocupado(e.id, fecha)) continue;
        q('INSERT INTO turnos (persona, fecha, turno, zona, puesto, relevo, estado, creada, por, por_rol) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(e.id, fecha, c.turno, zona, puesto, m.relevo, 'pendiente', ahora(), m.id, m.rol === 'jefe' ? 'Jefe de relevo' : 'Adjunto');
        hechas++;
      }
      if (hechas) {
        anotar('turno-asignado', e.id, `${hechas} día(s) por ${m.id}`);
        avisar([e.id], 'Días asignados', hechas === 1 ? 'Te han asignado un día. Contesta en la app.' : `Te han asignado ${hechas} días. Contesta en la app.`);
      }
      return { hechas };
    });
  }

  function quitar(m, id) {
    exigirMando(m);
    return todoONada(db, () => {
      const a = buscar(id);
      if (!enAlcance(m, a)) fallo(403, 'No puedes quitar este turno');
      if (a.fecha < hoy()) fallo(409, 'Ese día ya ha pasado');
      if (a.estado !== 'quitada') {
        q("UPDATE turnos SET estado = 'quitada', version = version + 1 WHERE id = ?").run(a.id);
        anotar('turno-quitado', a.persona, `${a.fecha} por ${m.id}`);
        if (a.estado !== 'rechazada') avisar([a.persona], 'Turno quitado', `Ya no tienes el turno del ${cuando(a.fecha)}`);
      }
      return { hecho: true };
    });
  }

  function responder(p, id, c) {
    exigirActiva(p);
    if (!['aceptada', 'rechazada'].includes(c.decision)) fallo(400, 'Formato no válido');
    return todoONada(db, () => {
      const a = buscar(id);
      if (a.persona !== p.id) fallo(404, 'Ese turno no existe');
      if (a.estado === c.decision) return publica(a); // repetida
      if (c.version !== a.version || a.estado === 'quitada' || a.estado === 'rechazada') fallo(409, 'Ese turno ha cambiado. Míralo otra vez.');
      if (a.fecha < hoy()) fallo(409, 'Ese día ya ha pasado');
      q('UPDATE turnos SET estado = ?, version = version + 1 WHERE id = ?').run(c.decision, a.id);
      anotar(`turno-${c.decision}`, p.id, a.fecha);
      const m = a.por && q("SELECT * FROM personas WHERE id = ? AND estado = 'activa' AND rol IS NOT NULL").get(a.por);
      if (m && enAlcance(m, a)) avisar([m.id], c.decision === 'aceptada' ? 'Turno confirmado' : 'Turno rechazado', `${p.nombre} ${c.decision === 'aceptada' ? 'está de acuerdo' : 'no puede'} el ${cuando(a.fecha)}`);
      return publica(buscar(a.id));
    });
  }

  /** El eventual avisa de que un día no puede (o de que vuelve a poder) */
  function disponibilidad(p, c) {
    exigirActiva(p);
    if (p.tipo !== 'eventual') fallo(403, 'Solo para eventuales');
    const fecha = valida(c.fecha);
    if (typeof c.puedo !== 'boolean') fallo(400, 'Formato no válido');
    if (c.puedo === false) {
      if (q(`SELECT 1 FROM turnos WHERE persona = ? AND fecha = ? AND ${VIVAS}`).get(p.id, fecha)) fallo(409, 'Ese día ya tienes turno: contesta «No puedo» en él');
      q('INSERT OR IGNORE INTO no_disponible (persona, fecha) VALUES (?, ?)').run(p.id, fecha);
    } else q('DELETE FROM no_disponible WHERE persona = ? AND fecha = ?').run(p.id, fecha);
    return { hecho: true };
  }

  /** Quien deja de ser eventual no conserva turnos futuros */
  const anularFuturos = (persona) => {
    q(`UPDATE turnos SET estado = 'quitada', version = version + 1 WHERE persona = ? AND fecha >= ? AND ${VIVAS}`).run(persona, hoy());
    q('DELETE FROM no_disponible WHERE persona = ?').run(persona);
  };
  const limpiar = () => {
    const viejo = diaMadrid.format(ahora() - 400 * DIA);
    q('DELETE FROM turnos WHERE fecha < ?').run(viejo);
    q('DELETE FROM no_disponible WHERE fecha < ?').run(viejo);
  };

  return { lista, asignar, quitar, responder, disponibilidad, anularFuturos, limpiar };
}
