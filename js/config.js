// Configuración general de la app
export const VERSION = '2.0.2';

// URL del script de Google (Apps Script) que guarda los usuarios en la hoja de Drive.
// Mientras esté vacía, la app funciona igual pero no envía nada.
export const URL_REGISTRO = 'https://script.google.com/macros/s/AKfycbxIGJf6MSIkgjElwHisPJZY3thUxn66W2biFlsPY0KACkN80mF4_Lr82qLLAmJxQ0_AMQ/exec';

// Horario de oficina (perfil H. oficina): días de la semana (0 = domingo) y horas.
export const HORARIO_OFICINA = { dias: [1, 2, 3, 4, 5], entrada: '08:00', salida: '17:00' };

// Vacaciones del perfil H. oficina, por año natural.
// computo: 'laborables' (solo cuentan lunes a viernes que no son festivo) o 'naturales' (cuentan todos los días).
// Pendiente de confirmar con el convenio colectivo: si cambia, basta con tocar esta línea.
export const VACACIONES_OFICINA = { dias: 30, computo: 'laborables' };

// Horas extra (perfil H. oficina): paso de media hora y máximo por día.
export const HORAS_EXTRA = { paso: 0.5, maxDia: 16 };

// Límites de seguridad para los textos que escribe la persona y para cargar copias.
// nota: largo máximo de una nota; notas: cuántas notas como mucho. archivoMB: tamaño máximo de una copia en Excel
// (se comprueba al descargarla y al cargarla, así cualquier copia que haga la app se puede recuperar).
export const LIMITES = { texto: 300, nombre: 80, puesto: 60, nota: 2000, notas: 1000, archivoMB: 15, registros: 5000 };
