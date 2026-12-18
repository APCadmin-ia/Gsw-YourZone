// Batería automática del Agente: las respuestas esperadas se calculan directamente del JSON.
// Uso: node test/bateria.mjs   (ref = miércoles 10 de marzo de 2027, perfil relevo C)
import { readFileSync } from 'node:fs';
globalThis.fetch = async (u) => ({ json: async () => JSON.parse(readFileSync(new URL('../' + u, import.meta.url))) });
const D = await import('../js/datos.js');
const A = await import('../js/agente.js');
const CV = await import('../js/convenio.js');
await D.cargar();
const J = JSON.parse(readFileSync(new URL('../data/calendario_2027.json', import.meta.url)));
const ref = new Date(2027, 2, 10);
const perfil = { relevo: 'C', nombre: 'Prueba' };
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const pad = (n) => String(n).padStart(2, '0');
const T = (r, m, d) => J.relevos[r][pad(m)][d - 1];
const ndias = (m) => J.relevos.A[pad(m)].length;
const fest = new Set(J.festivos.map((f) => f.fecha));
const esPlus = (m, d) => { const w = new Date(2027, m - 1, d).getDay(); return w === 0 || w === 6 || fest.has(`2027-${pad(m)}-${pad(d)}`); };
const trab = (x) => 'MTN'.includes(x);
const contar = (r, m, ok) => { let n = 0; for (let d = 1; d <= ndias(m); d++) if (ok(T(r, m, d), d)) n++; return n; };
const dowEn = (m, w) => { const o = []; for (let d = 1; d <= ndias(m); d++) if (new Date(2027, m - 1, d).getDay() === w) o.push(d); return o; };
const NT = { M: 'mañana', T: 'tarde', N: 'noche' };
const H = { M: ['06:00', '14:00'], T: ['14:00', '22:00'], N: ['22:00', '06:00'] };

const casos = [];
const caso = (q, check) => casos.push({ q, check });
const turnoItem = (r, m, d) => (res) => res?.items?.find((i) => i.etiqueta.startsWith(r))?.turno === (T(r, m, d) === 'V' ? 'V' : T(r, m, d)) || `esperado ${r}=${T(r, m, d)}`;
const contiene = (...xs) => (res) => xs.every((x) => res?.texto?.includes(x)) || `esperaba "${xs.join('", "')}"`;
const noContiene = (...xs) => (res) => xs.every((x) => !res?.texto?.includes(x)) || `no debía contener "${xs.join('", "')}"`;
const y = (...fs) => (res) => { for (const f of fs) { const r = f(res); if (r !== true) return r; } return true; };

// 1. Turno de un día concreto (25)
const fechas = [[1, 4], [2, 14], [3, 15], [3, 31], [4, 9], [5, 17], [6, 1], [6, 30], [7, 3], [7, 20], [8, 15], [9, 9], [10, 12], [11, 1], [12, 24], [12, 31], [5, 2], [8, 30], [9, 15], [10, 31]];
const forma = [(r, m, d) => `que turno tiene el relevo ${r} el ${d} de ${MES[m - 1]}`, (r, m, d) => `turno del ${r} el ${d}/${m}`, (r, m, d) => `qué hace el ${r} el día ${d} de ${MES[m - 1]}`, (r, m, d) => `el relevo ${r} trabaja el ${d} de ${MES[m - 1]} de 2027?`];
fechas.forEach(([m, d], i) => { const r = 'ABCDE'[i % 5]; caso(forma[i % 4](r, m, d), turnoItem(r, m, d)); });
caso('que turno tengo el 20 de abril', turnoItem('C', 4, 20));
caso('trabajo el 1 de mayo?', turnoItem('C', 5, 1));
caso('que tengo el 6 de enero', turnoItem('C', 1, 6));
caso('que turno tengo mañana', turnoItem('C', 3, 11));
caso('qué turno tengo el sábado', turnoItem('C', 3, 13));

// 2. Quién trabaja (8)
for (const [t, m, d] of [['N', 3, 15], ['M', 4, 2], ['T', 5, 20], ['N', 7, 4], ['M', 9, 1], ['T', 11, 11], ['N', 12, 8], ['M', 2, 28]]) {
  const quien = 'ABCDE'.split('').filter((r) => T(r, m, d) === t);
  caso(`quien trabaja de ${NT[t]} el ${d} de ${MES[m - 1]}`, contiene(...quien.map((r) => `relevo ${r}`)));
}

// 3. Contar turnos (12)
for (const [r, t, m] of [['C', 'N', 5], ['C', 'M', 6], ['C', 'T', 9], ['A', 'N', 1], ['B', 'M', 3], ['D', 'T', 8], ['E', 'N', 10], ['A', 'T', 12]]) {
  const n = contar(r, m, (x) => x === t);
  const pl = { M: 'mañanas', T: 'tardes', N: 'noches' }[t];
  caso(r === 'C' ? `cuantas ${pl} hago en ${MES[m - 1]}` : `cuantas ${pl} hace el relevo ${r} en ${MES[m - 1]}`, contiene(`${n} ${pl}`));
}
for (const [r, m] of [['C', 7], ['B', 2], ['E', 11]]) caso(r === 'C' ? `cuantos dias trabajo en ${MES[m - 1]}` : `cuantos dias trabaja el ${r} en ${MES[m - 1]}`, contiene(`${contar(r, m, trab)} días trabajados`));
caso('cuantos dias libro en abril', contiene(`${contar('C', 4, (x) => x === 'L')} días libres`));

// 4. Festivos trabajados y pluses (10)
for (const [r, m] of [['C', 3], ['C', 12], ['A', 1], ['D', 5], ['E', 8]]) {
  const fe = contar(r, m, (x, d) => trab(x) && esPlus(m, d));
  caso(r === 'C' ? `cuantos festivos trabajo en ${MES[m - 1]}` : `cuantos festivos trabaja el relevo ${r} en ${MES[m - 1]}`, contiene(`${fe} festivos trabajados`));
}
for (const [r, m, f] of [['C', 4, (m) => `cuantas noches y festivos hago en ${m}`], ['C', 7, (m) => `pluses de ${m}`], ['B', 10, (m) => `pluses del relevo B en ${m}`], ['C', 12, (m) => `cuantos pluses tengo en ${m}`], ['A', 6, (m) => `noches y festivos del A en ${m}`]]) {
  const n = contar(r, m, (x) => x === 'N'), fe = contar(r, m, (x, d) => trab(x) && esPlus(m, d));
  caso(f(MES[m - 1]), contiene(`${n} noches y ${fe} festivos trabajados`));
}

// 5. Horarios (7)
caso('horario de los turnos', contiene('06:00 a 14:00', '14:00 a 22:00', '22:00 a 06:00'));
caso('a que hora es el turno de noche', contiene('22:00'));
for (const [m, d] of [[3, 12], [4, 7], [6, 15], [8, 2], [10, 20]]) {
  const t = T('C', m, d);
  caso(`a que hora entro el ${d} de ${MES[m - 1]}`, trab(t) ? contiene(`entras a las ${H[t][0]}`, `sales a las ${H[t][1]}`) : contiene('no trabajas'));
}

// 6. Día de la semana + periodo = filtro (10)
for (const [w, nom, m] of [[6, 'sabados', 5], [0, 'domingos', 6], [5, 'viernes', 9], [6, 'sábados', 11], [1, 'lunes', 4]]) {
  const libres = dowEn(m, w).filter((d) => 'LV'.includes(T('C', m, d)));
  const ocup = dowEn(m, w).filter((d) => !'LV'.includes(T('C', m, d)));
  caso(`que ${nom} libro en ${MES[m - 1]}`, libres.length ? y(contiene(...libres.map((d) => ` ${d} de ${MES[m - 1]}`)), noContiene(...ocup.map((d) => ` ${d} de ${MES[m - 1]}\n`))) : contiene('No'));
}
{
  const sab = dowEn(3, 6).filter((d) => ['A', 'C', 'D'].every((r) => 'LV'.includes(T(r, 3, d))));
  caso('Cuando coinciden los relevos A,C y D librando un sábado en marzo de 2027', sab.length ? contiene(...sab.map((d) => `${d} de marzo`)) : contiene('No hay días libres en común'));
  const sab2 = dowEn(4, 6).filter((d) => ['B', 'C'].every((r) => 'LV'.includes(T(r, 4, d))));
  caso('libramos el B y yo algún sábado de abril?', sab2.length ? contiene(...sab2.map((d) => `${d} de abril`)) : contiene('No hay'));
}
caso('que hace el B los lunes de febrero', contiene(...dowEn(2, 1).map((d) => `Lun ${d}: ${T('B', 2, d)}`)));
caso('domingos que trabajo en octubre', contiene(...dowEn(10, 0).map((d) => `Dom ${d}: ${T('C', 10, d)}`)));
caso('un sábado en junio', contiene('sábado'));

// 7. Festivos oficiales (5)
caso('es festivo el 15 de septiembre', contiene('Sí'));
caso('es festivo el 16 de septiembre', contiene('No'));
caso('que festivos hay en diciembre', y(contiene('6 de diciembre', '8 de diciembre', '25 de diciembre'), noContiene('12 de octubre')));
caso('festivos de mayo', contiene('1 de mayo', '17 de mayo'));
caso('es festivo el 12 de octubre', contiene('Sí'));

// 8. Vacaciones y libres (5)
for (const r of ['C', 'B', 'E']) {
  let n = 0; for (let m = 1; m <= 12; m++) n += contar(r, m, (x) => x === 'V');
  caso(r === 'C' ? 'cuando son mis vacaciones' : `vacaciones del relevo ${r}`, contiene(`${n} días`));
}
caso('cuando libramos el B y yo a la vez', contiene('B y C'));
caso('que fines de semana libro en junio', contiene('Sábado'));

// 9. Faltas de ortografía y formas raras (6)
caso('que tunro tengo el sabdo', turnoItem('C', 3, 13));
caso('q turno tengo el biernes', turnoItem('C', 3, 12));
caso('cuantas noxes hago en mayo', contiene(`${contar('C', 5, (x) => x === 'N')} noches`));
caso('quien esta de mañana hoy', contiene('relevo ' + 'ABCDE'.split('').find((r) => T(r, 3, 10) === 'M')));
caso('libro el domingo?', turnoItem('C', 3, 14));
caso('turno del relevo e el 3 de junio', turnoItem('E', 6, 3));

// 10. Otras (4)
caso('hola', contiene('Hola'));
caso('ayuda', contiene('Puedo'));
caso('que turno tengo el 2 de enero de 2028', contiene('No tengo'));
caso('cuando me toca de noche', contiene('noches'));

let ok = 0; const fallos = [];
for (const c of casos) {
  let res; try { const sn = CV.sinTildes(c.q); res = CV.permisos(sn) || CV.tema(sn) || A.responder(c.q, perfil, new Date(ref)); } catch (e) { res = { texto: 'ERROR ' + e.message }; }
  const r = c.check(res);
  if (r === true) ok++; else fallos.push(`✗ ${c.q}\n   → ${r}\n   ${(res?.texto || '(no entendido)').replace(/\n/g, '\n   ')}`);
}
console.log(fallos.join('\n'));
console.log(`\n${ok}/${casos.length} correctas`);
process.exitCode = fallos.length ? 1 : 0;
