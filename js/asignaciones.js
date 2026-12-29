// Asignaciones del mando que llegan del servidor (solicitudes.js). Los roles de abajo son de un diseño
// anterior; los permisos los decide servidor/turnos.mjs.
//
// Organización prevista:
//  - Un encargado por cada relevo (A, B, C, D y E) asigna los días a los eventuales de su relevo.
//  - Por encima, el mando general ve y puede cambiar todas las asignaciones.
//  - El jefe suele asignar por semanas (normalmente el lunes), con cambios de última hora frecuentes.
//
// Cuando exista un servidor, cada asignación llegará al móvil del eventual con este formato
// y se fusionará con sus días (gsw2.jornadas) mediante fusionarAsignaciones().

export const ROLES = {
  encargado: { nombre: 'Encargado de relevo', alcance: 'relevo' }, // uno por relevo: { rol: 'encargado', relevo: 'A' }
  mando: { nombre: 'Mando general', alcance: 'todos' },
};

/**
 * Asignación (lo que envía el jefe):
 * {
 *   id: 'as-…',               identificador único de la asignación
 *   eventualId: 'uuid',       id del perfil del eventual (gsw2.perfil.id)
 *   fecha: '2027-04-13', turno: 'M'|'T'|'N',
 *   puesto: '', zona: 'Hornos',
 *   asignadoPor: { id, nombre, rol: 'encargado'|'mando', relevo: 'A'|null },
 *   estado: 'asignado'|'cancelado',
 *   version: 1,               sube con cada cambio, para saber qué es lo último
 *   actualizado: ISO,
 * }
 */

/**
 * Fusiona las asignaciones recibidas con los días del eventual. Devuelve { lista, avisos }.
 * - Una asignación nueva crea el día con origen 'asignado'.
 * - Una asignación cambiada (versión mayor) actualiza fecha, turno y puesto.
 * - Una asignación cancelada quita el día.
 * Los días que la persona apuntó por su cuenta (origen 'propio') no se tocan.
 */
export function fusionarAsignaciones(lista, asignaciones, eventualId) {
  const out = lista.map((j) => ({ ...j }));
  const avisos = [];
  for (const a of asignaciones || []) {
    if (!a || a.eventualId !== eventualId) continue;
    const i = out.findIndex((j) => j.asignacion === a.id);
    if (a.estado === 'cancelado') {
      if (i >= 0) { avisos.push({ tipo: 'cancelado', fecha: out[i].fecha, turno: out[i].turno }); out.splice(i, 1); }
      continue;
    }
    if (i >= 0) {
      if ((out[i].version || 0) >= a.version) continue;
      avisos.push({ tipo: 'cambio', antes: { fecha: out[i].fecha, turno: out[i].turno }, fecha: a.fecha, turno: a.turno });
      Object.assign(out[i], { fecha: a.fecha, turno: a.turno, puesto: a.puesto || out[i].puesto, version: a.version, editado: a.actualizado });
    } else {
      avisos.push({ tipo: 'nuevo', fecha: a.fecha, turno: a.turno });
      out.push({ id: 'j-' + a.id, asignacion: a.id, version: a.version, fecha: a.fecha, turno: a.turno, puesto: a.puesto || '', zona: a.zona || '', origen: 'asignado', creado: a.actualizado, editado: null, ...(a.puestoId ? { puestoId: a.puestoId } : {}) });
    }
  }
  return { lista: out, avisos };
}
