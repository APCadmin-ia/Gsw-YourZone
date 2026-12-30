// Configuración general de la app
export const VERSION = '3.6.2';

// URL del script de Google (Apps Script) que guarda los usuarios en la hoja de Drive.
// Mientras esté vacía, la app funciona igual pero no envía nada.
export const URL_REGISTRO = 'https://script.google.com/macros/s/AKfycbxIGJf6MSIkgjElwHisPJZY3thUxn66W2biFlsPY0KACkN80mF4_Lr82qLLAmJxQ0_AMQ/exec';

// Servidor propio (cuentas, aprobación y panel). VACÍO = sin conexión: la app no cambia. Al ponerlo, añadir la
// misma dirección a connect-src en index.html. Ver servidor/LEEME.md.
export const URL_SERVIDOR = '';

// Buzón de las sugerencias de mejora. VACÍO = envío sin activar: el botón Enviar guarda un borrador y no manda nada.
// Para activarlo: pegar apps-script/Code.gs en Google, ejecutar prepararSugerencias, publicar versión nueva de la
// implementación y poner aquí URL_REGISTRO (el día de mañana, el buzón de la fábrica).
export const URL_SUGERENCIAS = '';

// Clave de la sección oculta de administrador (se abre tocando 5 veces la versión, al final de Ajustes).
// Vacía por ahora. Para poner una, escribir aquí su huella SHA-256 en hexadecimal (nunca la clave tal cual).
export const CLAVE_ADMIN_SHA256 = '';

// Horario de oficina (perfil H. oficina): días de la semana (0 = domingo) y horas.
export const HORARIO_OFICINA = { dias: [1, 2, 3, 4, 5] };

// Horarios del perfil H. oficina según el convenio (art. 29). Se eligen por zona (Oficinas = generales; el resto = fábrica)
// y se pueden cambiar en Ajustes. mes: 1-12. Si cambia el convenio, se cambia solo este bloque.
export const HORARIOS_OFICINA = {
  fabrica: {
    nombre: 'Fábrica (jornada partida)',
    partida: [['08:00', '13:30'], ['14:30', '17:00']],
    // Del 15 de mayo al 30 de septiembre: continua de 8 a 16 y los viernes de 8 a 14
    verano: { desde: [5, 15], hasta: [9, 30], continua: ['08:00', '16:00'], viernes: ['08:00', '14:00'] },
  },
  generales: {
    nombre: 'Oficinas generales',
    partida: [['08:00', '13:30'], ['15:30', '18:00']],
    // Del 15 de junio al 31 de julio: continua de 8 a 16. En agosto: de 8 a 15.
    verano: { desde: [6, 15], hasta: [7, 31], continua: ['08:00', '16:00'] },
    agosto: ['08:00', '15:00'],
  },
};

// Vacaciones del perfil H. oficina, por año natural.
// computo: 'laborables' (solo cuentan lunes a viernes que no son festivo) o 'naturales' (cuentan todos los días).
// Pendiente de confirmar con el convenio colectivo: si cambia, basta con tocar esta línea.
export const VACACIONES_OFICINA = { dias: 25, computo: 'laborables' };

// Horas extra (perfil H. oficina): paso de media hora y máximo por día.
export const HORAS_EXTRA = { paso: 0.5, maxDia: 16 };

// Límites de seguridad para los textos que escribe la persona y para cargar copias.
// nota: largo máximo de una nota; notas: cuántas notas como mucho. archivoMB: tamaño máximo de una copia en Excel
// (se comprueba al descargarla y al cargarla, así cualquier copia que haga la app se puede recuperar).
export const LIMITES = { texto: 300, nombre: 80, puesto: 60, nota: 2000, notas: 1000, archivoMB: 15, registros: 5000 };
