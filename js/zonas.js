// Lista interna de zonas, tipos de trabajador y puestos.
// Solo la modificamos nosotros: para añadir o quitar una zona, edita esta lista y sube VERSION.
export const ZONAS = [
  'Colada continua',
  'Hornos',
  'Control de calidad',
  'Mantenimiento',
  'Parque de chatarra',
  'Oficinas',
  'Almacén',
  'Laboratorio',
];

// Tipos de trabajador (perfiles). La clave es la que se guarda; el nombre es el que se ve.
export const TIPOS = {
  relevos: { nombre: 'Relevos', corto: 'Relevos', desc: 'Trabajas a turnos con el calendario de relevos A–E' },
  oficina: { nombre: 'Horario de oficina', corto: 'H. oficina', desc: 'De lunes a viernes, jornada partida de 8 a 17 h (según tu zona)' },
  eventual: { nombre: 'Eventual', corto: 'Eventual', desc: 'Trabajas los días que te asignan' },
};
// Zonas que tienen adjunto (también las usa el servidor para validar los permisos)
export const ZONAS_ADJUNTO = ['Colada continua', 'Hornos', 'Control de calidad', 'Parque de chatarra', 'Mantenimiento'];
export const RELEVOS = ['A', 'B', 'C', 'D', 'E'];

export const esTipo = (t) => Object.prototype.hasOwnProperty.call(TIPOS, t);
export const esZona = (z) => ZONAS.includes(z);

// PREPARADO para una próxima actualización (con las tablas salariales y los escalones):
// lista cerrada de puestos por zona. Mientras esté vacía, el puesto es un texto libre.
// Formato previsto: { id: 'colador', nombre: 'Colador', zona: 'Colada continua', escalon: null }
export const PUESTOS = [];
