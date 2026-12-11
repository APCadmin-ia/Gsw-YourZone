import { readFileSync } from 'node:fs';
globalThis.fetch = async (u) => ({ json: async () => JSON.parse(readFileSync(new URL('../' + u, import.meta.url))) });
const D = await import('../js/datos.js');
const A = await import('../js/agente.js');
console.log(await D.cargar());
const ref = new Date(2027, 2, 10); // miércoles 10 marzo 2027
const perfil = { relevo: 'C', nombre: 'Adrián Prueba' };
const qs = process.argv.slice(2).length ? process.argv.slice(2) : [
 'que turno tengo mañana','qué turno tengo el viernes','quien trabaja de noche el 15 de marzo','cuando son mis vacaciones',
 'que dias libro en abril','cuantas noches hago en mayo','que fines de semana libro en junio','cuando libramos el B y yo a la vez',
 'que festivos hay','es festivo el 15 de septiembre','trabaja el relevo A el sabado','turno del D el 3/7','que hace el relevo E esta semana',
 'cuando me toca de noche','proximos libres','cuantos dias trabajo en julio','vacaciones del relevo B','quien esta de mañana hoy',
 'que tunro tengo el sabdo','libro el domingo?','hola','a que hora entro','turnos de A y C la semana que viene','que turno tengo pasado mañana',
 'cuando trabajo de mañana en febrero', 'coincido con el E algun fin de semana', 'que tengo el 25 de diciembre de 2027', 'que turno tengo el 2 de enero de 2028'];
for (const q of qs) { const r = A.responder(q, perfil, ref); console.log('\n> '+q+'\n'+(r? r.texto + (r.items? ' '+JSON.stringify(r.items):''):'(NO ENTENDIDO)')); }
