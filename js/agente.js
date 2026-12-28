// Agente: entiende preguntas en lenguaje natural SIN IA.
// 1) Normaliza el texto y corrige faltas leves.  2) Extrae fechas, relevos y tipo de turno.
// 3) Detecta la intención.  4) Responde SIEMPRE consultando el calendario (nunca inventa).
import * as D from './datos.js';
import { relevoEn } from './usuario.js';

const VOCAB = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo', ...D.MESES, 'manana', 'mananas', 'tarde', 'tardes',
  'noche', 'noches', 'libre', 'libres', 'libro', 'libramos', 'librar', 'vacaciones', 'festivo', 'festivos', 'cuando', 'cuantos', 'cuantas',
  'quien', 'quienes', 'semana', 'proximo', 'proxima', 'proximos', 'proximas', 'siguiente', 'relevo', 'relevos', 'trabajo', 'trabajas', 'trabaja',
  'trabajamos', 'coincido', 'coincidimos', 'coinciden', 'juntos', 'hoy', 'ayer', 'pasado', 'finde', 'turno', 'turnos', 'descanso', 'descanso',
  'calendario', 'nocturno', 'horario', 'pluses', 'sabados', 'domingos', 'navidad', 'nochebuena', 'nochevieja', 'reyes', 'mes', 'semanas', 'fines', 'tengo', 'toca'];

// Palabras corrientes que NO se deben "corregir" (p. ej. "entro" no es "enero")
const NO_CORREGIR = ['entro', 'entra', 'entras', 'entrar', 'entre', 'salgo', 'sale', 'hora', 'horas', 'mismo', 'misma', 'otro', 'otra', 'otros',
  'nada', 'sobre', 'nunca', 'mucho', 'tienes', 'tiene', 'puedo', 'puedes', 'algun', 'alguna', 'semanal', 'mesa', 'noto', 'nota', 'tardo',
  'trabajado', 'trabajados', 'trabajada', 'trabajadas', 'pendiente', 'pendientes', 'apuntado', 'apuntados', 'extra', 'extras', 'llevo', 'hecho', 'notas', 'zona', 'zonas', 'tema', 'copia', 'pongo', 'apunto', 'marco'];

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length][b.length];
}

export function normalizar(t) {
  let s = t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[¿?¡!.;:"'()]/g, ' ').replace(/,/g, ' , ').replace(/\s+/g, ' ').trim();
  // Corrección de faltas palabra a palabra
  s = s.split(' ').map((w) => {
    if (w === 'q' || w === 'k' || w === 'ke') return 'que';
    const ch = w.replace(/x/g, 'ch'); // abreviaturas tipo "noxe"
    if (ch !== w && VOCAB.includes(ch)) return ch;
    if (w.length < 4 || VOCAB.includes(w) || NO_CORREGIR.includes(w) || /\d/.test(w)) return w;
    let mejor = null, dist = 9;
    for (const v of VOCAB) { const d = lev(w, v); if (d < dist) { dist = d; mejor = v; } }
    const max = w.length >= 7 ? 2 : 1;
    return dist <= max ? mejor : w;
  }).join(' ');
  return ' ' + s + ' ';
}

const has = (s, re) => re.test(s);
const MES_RE = D.MESES.join('|');
const DIA_SEM = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };

/** Año por defecto para fechas sin año: el actual si hay calendario; si no, el primero disponible. */
function anioDefecto(ref) {
  return D.ANIOS.includes(ref.getFullYear()) ? ref.getFullYear() : D.ANIOS[0];
}

const NOMBRES_DIA = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
/** Extrae una fecha o un rango, con filtro opcional de días de la semana (dows).
 *  "un sábado en marzo" → todo marzo filtrado a sábados; "el sábado" → el próximo sábado. */
export function extraerFechas(s, ref) {
  const dows = [];
  for (const [n, i] of Object.entries(DIA_SEM)) if (new RegExp(` ${n}s? `).test(s)) dows.push(i);
  if (/ entre semana /.test(s)) dows.push(1, 2, 3, 4, 5);
  if (/ (fines de semana|algun fin de semana|algun finde|findes) /.test(s)) dows.push(6, 0);
  if (dows.length) {
    const sinDias = s.replace(new RegExp(` (${Object.keys(DIA_SEM).join('|')})s?(?= )`, 'g'), ' ')
      .replace(/ (entre semana|fines de semana|fin de semana|findes|finde)(?= )/g, ' ').replace(/ (un|una|algun|alguno|cada|los|las|el)(?= (en|de|del|este|esta|que|$| ))/g, ' ');
    const p = extraerFechasBase(sinDias, ref);
    const unicos = [...new Set(dows)];
    if (p && !D.mismoDia(p.desde, p.hasta)) return { ...p, tipo: 'rango', dows: unicos };
    if (!p && (/ (los|cada|todos los|algun|alguno|un) (lunes|martes|miercoles|jueves|viernes|sabado|domingo)/.test(s) || / (entre semana|fines de semana|algun fin de semana|algun finde) /.test(s))) {
      const r0 = desdeHoy(ref);
      return { desde: r0, hasta: D.sumarDias(r0, 30), tipo: 'rango', dows: unicos, proximos: true };
    }
  }
  return extraerFechasBase(s, ref);
}
const diasF = (g, f) => [...D.dias(g.desde, g.hasta)].filter((d) => !f?.dows || f.dows.includes(d.getDay()));
const descDows = (f) => {
  if (!f?.dows) return '';
  const k = [...f.dows].sort().join();
  if (k === '1,2,3,4,5') return ' · solo entre semana';
  if (k === '0,6') return ' · solo fines de semana';
  return ' · solo ' + f.dows.map((i) => NOMBRE_DIA_PL[i]).join(' y ');
};
const NOMBRE_DIA_PL = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];

function extraerFechasBase(s, ref) {
  let m;
  const anio = (x) => (x ? (+x < 100 ? 2000 + +x : +x) : null);

  // Rango "del 3 al 10 de marzo" / "entre el 3 y el 10 de marzo"
  if ((m = s.match(new RegExp(`(?:del|entre el|desde el) (\\d{1,2})(?: de (${MES_RE}))? (?:al|y el|hasta el) (\\d{1,2}) de (${MES_RE})(?: de (\\d{4}))?`)))) {
    const y = anio(m[5]) || anioDefecto(ref);
    const m2 = D.MESES.indexOf(m[4]); const m1 = m[2] ? D.MESES.indexOf(m[2]) : m2;
    return { desde: new Date(y, m1, +m[1]), hasta: new Date(y, m2, +m[3]), tipo: 'rango' };
  }
  // "15 de marzo (de 2027)"
  if ((m = s.match(new RegExp(`(\\d{1,2}) de (${MES_RE})(?: de(?:l)? (\\d{4}))?`)))) {
    const d = new Date(anio(m[3]) || anioDefecto(ref), D.MESES.indexOf(m[2]), +m[1]);
    return { desde: d, hasta: d, tipo: 'dia' };
  }
  // 15/3, 15-03-2027
  if ((m = s.match(/(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?/))) {
    const d = new Date(anio(m[3]) || anioDefecto(ref), +m[2] - 1, +m[1]);
    return { desde: d, hasta: d, tipo: 'dia' };
  }
  // Fechas señaladas
  const SENALADAS = { 'nochebuena': [11, 24], 'navidad': [11, 25], 'nochevieja': [11, 31], 'ano nuevo': [0, 1], 'reyes': [0, 6] };
  for (const [k, [mm, dd]] of Object.entries(SENALADAS)) {
    if (has(s, new RegExp(` ${k} `))) { const d = new Date(anioDefecto(ref), mm, dd); return { desde: d, hasta: d, tipo: 'dia' }; }
  }
  if (has(s, / pasado manana /)) { const d = D.sumarDias(ref, 2); return { desde: d, hasta: d, tipo: 'dia' }; }
  if (has(s, / anteayer /)) { const d = D.sumarDias(ref, -2); return { desde: d, hasta: d, tipo: 'dia' }; }
  if (has(s, / ayer /)) { const d = D.sumarDias(ref, -1); return { desde: d, hasta: d, tipo: 'dia' }; }
  if (has(s, / hoy /)) return { desde: ref, hasta: ref, tipo: 'dia' };
  // "mañana" como fecha (no "de mañana", "la mañana", "por la mañana", "turno de mañana")
  if (has(s, / manana /) && !has(s, / (de|la|por la|turno|turnos|las) manana /)) { const d = D.sumarDias(ref, 1); return { desde: d, hasta: d, tipo: 'dia' }; }

  // Fin de semana
  if (has(s, / (fin de semana|finde) /) && !has(s, / (fines de semana|algun fin de semana|algun finde|algunos? fines?) /)) {
    const prox = has(s, / (que viene|proximo|siguiente) /);
    let sab = D.sumarDias(ref, (6 - ref.getDay() + 7) % 7);
    if (ref.getDay() === 0) sab = D.sumarDias(ref, -1);
    if (prox) sab = D.sumarDias(sab, 7);
    return { desde: sab, hasta: D.sumarDias(sab, 1), tipo: 'rango' };
  }
  // Semanas
  const lunes = D.sumarDias(ref, -((ref.getDay() + 6) % 7));
  if (has(s, / (semana que viene|proxima semana|siguiente semana) /)) return { desde: D.sumarDias(lunes, 7), hasta: D.sumarDias(lunes, 13), tipo: 'rango' };
  if (has(s, / esta semana /)) return { desde: ref, hasta: D.sumarDias(lunes, 6), tipo: 'rango' };
  // Día de la semana: "el viernes", "el próximo lunes"
  for (const [n, i] of Object.entries(DIA_SEM)) {
    if (has(s, new RegExp(` ${n} `))) {
      let delta = (i - ref.getDay() + 7) % 7;
      if (has(s, new RegExp(`(que viene|proximo|siguiente) ${n}|${n} (que viene|proximo|siguiente)`)) && delta === 0) delta = 7;
      const d = D.sumarDias(ref, delta);
      return { desde: d, hasta: d, tipo: 'dia' };
    }
  }
  // Meses
  if (has(s, / (mes que viene|proximo mes|siguiente mes) /)) { const a = new Date(ref.getFullYear(), ref.getMonth() + 1, 1); return { desde: a, hasta: new Date(a.getFullYear(), a.getMonth() + 1, 0), tipo: 'rango' }; }
  if (has(s, / este mes /)) return { desde: new Date(ref.getFullYear(), ref.getMonth(), 1), hasta: new Date(ref.getFullYear(), ref.getMonth() + 1, 0), tipo: 'rango' };
  if ((m = s.match(new RegExp(` (${MES_RE})(?: de (\\d{4}))? `)))) {
    const y = anio(m[2]) || anioDefecto(ref); const mi = D.MESES.indexOf(m[1]);
    // "el 15" junto a un mes ya se trató arriba; aquí el mes completo
    return { desde: new Date(y, mi, 1), hasta: new Date(y, mi + 1, 0), tipo: 'rango', mes: true };
  }
  // "el día 15" / "el 15"
  if ((m = s.match(/ (?:el dia|dia|el) (\d{1,2}) /))) {
    const base = D.hayDatos(ref) ? ref : D.rango().desde;
    const d = new Date(base.getFullYear(), base.getMonth(), +m[1]);
    return { desde: d, hasta: d, tipo: 'dia' };
  }
  if (has(s, / (este ano|todo el ano|el ano|en el ano|anual) /)) { const y = anioDefecto(ref); return { desde: new Date(y, 0, 1), hasta: new Date(y, 11, 31), tipo: 'rango' }; }
  return null;
}

/** Relevos mencionados. 'a' y 'e' solo cuentan si van tras "relevo/el/del/al" o en mayúscula. */
export function extraerRelevos(original, s) {
  const out = new Set();
  const re = / (relevos?|el|del|al|los|con el|y el|y|e|o|,) ([a-e])(?= )/g;
  let m;
  while ((m = re.exec(s))) {
    const l = m[2];
    if ('bcd'.includes(l) || ['relevo', 'relevos', 'el', 'del', 'al', 'con el', 'y el', ','].includes(m[1])) out.add(l.toUpperCase());
  }
  // letras sueltas al principio ("B?") o en mayúscula en el texto original ("A y C")
  for (const x of original.matchAll(/(?:^|[\s,(])([A-E])(?=$|[\s,.?)!])/g)) out.add(x[1]);
  if (/^ [b-d] $/.test(s)) out.add(s.trim().toUpperCase());
  // "relevos a, b y c": volver a pasar tras "relevos"
  const lista = s.match(/ relevos ((?:[a-e](?: , | y | e | o | )?)+)/);
  if (lista) for (const l of lista[1].match(/\b[a-e]\b/g) || []) out.add(l.toUpperCase());
  return [...out].sort();
}

export function extraerTurno(s) {
  if (has(s, / (noche|noches|nocturno|nocturnos) /)) return 'N';
  if (has(s, / (tarde|tardes) /)) return 'T';
  if (has(s, / (mananas|de manana|por la manana|turno de manana|la manana) /)) return 'M';
  return null;
}

// ---------------- Respuestas ----------------
const nombreT = (t) => D.NOMBRE_TURNO[t] ?? 'sin datos';
const enRango = (d) => D.hayDatos(d);
function sinDatos(f) {
  const r = D.rango();
  return { texto: `No tengo calendario para ${D.fechaLarga(f.desde, true)}. El calendario cargado va del ${D.fechaLarga(r.desde, true)} al ${D.fechaLarga(r.hasta, true)}.` };
}
function recortar(f) {
  const r = D.rango();
  return { desde: f.desde < r.desde ? r.desde : f.desde, hasta: f.hasta > r.hasta ? r.hasta : f.hasta };
}
function mesActual(ref) { const b = D.hayDatos(ref) ? ref : D.rango().desde; return { desde: new Date(b.getFullYear(), b.getMonth(), 1), hasta: new Date(b.getFullYear(), b.getMonth() + 1, 0) }; }
function desdeHoy(ref) { const r = D.rango(); return ref < r.desde ? r.desde : ref; }
const listaRel = (rs) => rs.length === 1 ? `el relevo ${rs[0]}` : `los relevos ${rs.slice(0, -1).join(', ')} y ${rs[rs.length - 1]}`;
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);

let historia = null;
const turno = (r, d) => D.turno(historia && r === historia.relevo ? relevoEn(historia, D.iso(d)) : r, d);

function respTurnoDia(rels, d, propio) {
  if (!enRango(d)) return sinDatos({ desde: d });
  const fest = D.festivo(d);
  const pie = fest ? `\n${D.TIPO_FESTIVO[fest]}.` : '';
  if (rels.length === 1) {
    const t = turno(rels[0], d);
    const quien = propio ? 'Tienes' : `El relevo ${rels[0]} tiene`;
    const frase = t === 'L' ? `${propio ? 'Libras' : `El relevo ${rels[0]} libra`} el ${D.fechaLarga(d)}.`
      : t === 'V' ? `${propio ? 'Estás' : `El relevo ${rels[0]} está`} de vacaciones el ${D.fechaLarga(d)}.`
      : `${quien} turno de ${nombreT(t).toLowerCase()} el ${D.fechaLarga(d)}.`;
    return { texto: frase + pie, items: [{ etiqueta: rels[0], turno: t }] };
  }
  return { texto: `${cap(D.fechaLarga(d))}:${pie}`, items: rels.map((r) => ({ etiqueta: `${r} · ${nombreT(turno(r, d))}`, turno: turno(r, d) })) };
}

function respTurnoRango(rels, f) {
  if (!enRango(f.desde) && !enRango(f.hasta)) return sinDatos(f);
  const g = recortar(f);
  const lineas = [];
  for (const d of diasF(g, f)) {
    const fest = D.festivo(d) ? ' 🔴' : '';
    lineas.push(`${cap(D.DIAS[d.getDay()]).slice(0, 3)} ${d.getDate()}${fest}: ${rels.map((r) => (rels.length > 1 ? r + ' ' : '') + turno(r, d)).join(' · ')}`);
    if (lineas.length > 40) { lineas.push('…'); break; }
  }
  return { texto: `${cap(listaRel(rels))}, ${D.rangoTexto(g)}${descDows(f)}:\n` + lineas.join('\n') + '\n\nM mañana · T tarde · N noche · L libre · V vacaciones' };
}

function respQuien(turnoT, f, ref) {
  const d = f ? f.desde : ref;
  if (!enRango(d)) return sinDatos({ desde: d });
  if (f && f.tipo === 'rango' && !D.mismoDia(f.desde, f.hasta)) return respTurnoRango(D.RELEVOS, f);
  if (turnoT) {
    const quien = D.RELEVOS.filter((r) => D.turno(r, d) === turnoT);
    if (!quien.length) return { texto: `Ningún relevo tiene turno de ${nombreT(turnoT).toLowerCase()} el ${D.fechaLarga(d)}.` };
    return { texto: `El ${D.fechaLarga(d)}, de ${nombreT(turnoT).toLowerCase()} está ${listaRel(quien)}.`, items: quien.map((r) => ({ etiqueta: r, turno: turnoT })) };
  }
  return respTurnoDia(D.RELEVOS, d, false);
}

function respVacaciones(rels, f, ref, propio) {
  const out = []; const items = [];
  for (const r of rels) {
    const desde = f ? f.desde : D.rango().desde, hasta = f ? f.hasta : D.rango().hasta;
    const g = recortar({ desde, hasta });
    const vs = [...D.dias(g.desde, g.hasta)].filter((d) => turno(r, d) === 'V');
    const bl = D.bloques(vs);
    const pref = rels.length > 1 ? `Relevo ${r}: ` : '';
    if (!bl.length) { out.push(`${pref}sin vacaciones${f ? ' en ese periodo' : ''}.`); continue; }
    const prox = bl.find((b) => b.hasta >= desdeHoy(ref));
    out.push(`${pref}${vs.length} días\n` + bl.map((b) => `• ${D.rangoTexto(b)}${b === prox ? '  ← próximas' : ''}`).join('\n'));
  }
  const cab = rels.length === 1 ? (propio ? 'Tus vacaciones' : `Vacaciones del relevo ${rels[0]}`) : 'Vacaciones';
  return { texto: `${cab}${f ? ' (' + D.rangoTexto(recortar(f)) + ')' : ' en ' + D.ANIOS.join(', ')}:\n` + out.join('\n\n'), items };
}

function respLibres(rels, f, ref, propio, soloFinde) {
  // ¿Libro el día X?
  if (f && D.mismoDia(f.desde, f.hasta) && !soloFinde) return respTurnoDia(rels, f.desde, propio);
  const inicio = desdeHoy(ref);
  const g = f ? recortar(f) : { desde: inicio, hasta: D.sumarDias(inicio, 30) };
  if (!enRango(g.desde)) return sinDatos(f || { desde: ref });
  let libres = (soloFinde ? [...D.dias(g.desde, g.hasta)] : diasF(g, f)).filter((d) => rels.every((r) => turno(r, d) === 'L' || turno(r, d) === 'V'));
  if (soloFinde) {
    const sab = libres.filter((d) => d.getDay() === 6 && libres.some((x) => D.mismoDia(x, D.sumarDias(d, 1))));
    if (!sab.length) return { texto: `No hay fines de semana libres completos ${f ? D.rangoTexto(g) : 'en los próximos 30 días'}.` };
    return { texto: `Fines de semana libres${rels.length > 1 || !propio ? ' de ' + listaRel(rels) : ''} ${f ? '(' + D.rangoTexto(g) + ')' : 'en los próximos 30 días'}:\n` + sab.map((d) => `• Sábado ${d.getDate()} y domingo ${D.sumarDias(d, 1).getDate()} de ${D.MESES[D.sumarDias(d, 1).getMonth()]}`).join('\n') };
  }
  const bl = D.bloques(libres);
  if (!bl.length) return { texto: `${rels.length > 1 ? 'No hay días libres en común' : 'No hay días libres'} ${D.rangoTexto(g)}.` };
  const quien = rels.length > 1 ? `Días que libran a la vez ${listaRel(rels)}` : propio ? 'Tus días libres' : `Días libres del relevo ${rels[0]}`;
  const lista = (f ? bl : bl.slice(0, 6)).map((b) => `• ${D.rangoTexto(b)}${b.desde.getTime() !== b.hasta.getTime() ? ` (${Math.round((b.hasta - b.desde) / 864e5) + 1} días)` : ''}`);
  return { texto: `${quien} ${f && !f.proximos ? '(' + D.rangoTexto(g) + descDows(f) + ')' : 'a partir del ' + D.fechaLarga(g.desde) + descDows(f)}:\n${lista.join('\n')}\n\n(Incluye vacaciones.)` };
}

function respCuandoTurno(rels, t, f, ref, propio) {
  const inicio = desdeHoy(ref);
  const g = f ? recortar(f) : { desde: inicio, hasta: D.sumarDias(inicio, 30) };
  if (!enRango(g.desde)) return sinDatos(f || { desde: ref });
  const out = rels.map((r) => {
    const bl = D.bloques(diasF(g, f).filter((d) => turno(r, d) === t));
    const pref = rels.length > 1 ? `Relevo ${r}:\n` : '';
    return pref + (bl.length ? bl.map((b) => `• ${D.rangoTexto(b)}`).join('\n') : '• ninguno');
  });
  const nom = { M: 'mañanas', T: 'tardes', N: 'noches' }[t];
  return { texto: `${propio && rels.length === 1 ? 'Tus ' + nom : cap(nom) + ' de ' + listaRel(rels)} ${f && !f.proximos ? '(' + D.rangoTexto(g) + descDows(f) + ')' : 'en los próximos 30 días' + descDows(f)}:\n` + out.join('\n\n') };
}

function respContar(rels, t, f, ref, s) {
  const g = f ? recortar(f) : recortar({ desde: new Date(anioDefecto(ref), 0, 1), hasta: new Date(anioDefecto(ref), 11, 31) });
  if (!enRango(g.desde)) return sinDatos(f || { desde: ref });
  const festivosQ = has(s, / (festivos|festivo|findes|fines de semana) /);
  const pluses = has(s, / (plus|pluses) /) || (festivosQ && has(s, / (noche|noches|nocturno|nocturnos) /));
  const que = pluses ? 'pluses' : t && !festivosQ ? { M: 'mañanas', T: 'tardes', N: 'noches' }[t]
    : festivosQ ? 'festivos' : has(s, / (libres|libre|libro|descanso) /) ? 'libres' : has(s, / vacaciones /) ? 'vacaciones' : 'trabajados';
  const ok = (x, d) => (que === 'festivos' ? D.trabaja(x) && D.diaPlus(d) && (!t || x === t) : t ? x === t : que === 'libres' ? x === 'L' : que === 'vacaciones' ? x === 'V' : D.trabaja(x));
  const lineas = rels.map((r) => {
    const pref = rels.length > 1 ? 'Relevo ' + r + ': ' : '';
    if (que === 'pluses') {
      const ds = diasF(g, f);
      const n = ds.filter((d) => turno(r, d) === 'N').length, fe = ds.filter((d) => D.trabaja(turno(r, d)) && D.diaPlus(d)).length;
      return `${pref}${n} noches y ${fe} festivos trabajados`;
    }
    const n = diasF(g, f).filter((d) => ok(turno(r, d), d)).length;
    return `${pref}${n} ${que === 'trabajados' ? 'días trabajados' : que === 'libres' ? 'días libres' : que === 'vacaciones' ? 'días de vacaciones' : que === 'festivos' ? 'festivos trabajados' + (t ? ' de ' + { M: 'mañana', T: 'tarde', N: 'noche' }[t] : '') : que}`;
  });
  const nota = que === 'festivos' || que === 'pluses' ? '\n\nFestivos = sábados, domingos y festivos oficiales. Según el calendario oficial (sin tus cambios).' : '';
  return { texto: `${cap(D.rangoTexto(g))}${descDows(f)}${rels.length === 1 ? ', relevo ' + rels[0] : ''}:\n` + lineas.join('\n') + nota };
}

function respFestivos(f) {
  const fs = D.listaFestivos().filter((x) => !f || (x.fecha >= f.desde && x.fecha <= f.hasta));
  if (f && D.mismoDia(f.desde, f.hasta)) {
    const t = D.festivo(f.desde);
    return { texto: t ? `Sí, el ${D.fechaLarga(f.desde)} es ${D.TIPO_FESTIVO[t].toLowerCase()}.` : `No, el ${D.fechaLarga(f.desde)} no es festivo.` };
  }
  if (!fs.length) return { texto: 'No hay festivos en ese periodo.' };
  return { texto: 'Festivos:\n' + fs.map((x) => `• ${D.fechaLarga(x.fecha)} (${D.TIPO_FESTIVO[x.tipo].replace('Festivo ', '')})`).join('\n') };
}

function respHorario(rels, f, ref, propio) {
  if (!f) {
    const h = (t) => D.horario(t).join(' a ');
    if (!has(ref._s || '', / (entro|salgo|entras|sales|entra|sale) /)) return { texto: `Horarios de los turnos:\n• Mañana: ${h('M')}\n• Tarde: ${h('T')}\n• Noche: ${h('N')} (del día siguiente)` };
  }
  const d = f ? f.desde : desdeHoy(ref);
  if (!enRango(d)) return sinDatos({ desde: d });
  const r = rels[0], t = turno(r, d);
  const quien = propio ? '' : `El relevo ${r} `;
  if (!D.trabaja(t)) return { texto: `${propio ? 'Ese día no trabajas' : quien + 'no trabaja ese día'}: ${t === 'V' ? 'vacaciones' : 'libre'} (${D.fechaLarga(d)}).`, items: [{ etiqueta: r, turno: t }] };
  const [a, b] = D.horario(t, d.getFullYear());
  return { texto: `${cap(D.fechaLarga(d))}: ${propio ? 'entras' : quien.toLowerCase() + 'entra'} a las ${a} y ${propio ? 'sales' : 'sale'} a las ${b}${t === 'N' ? ' del día siguiente' : ''} (turno de ${D.NOMBRE_TURNO[t].toLowerCase()}).`, items: [{ etiqueta: `${r} · ${a}–${b}`, turno: t }] };
}

export const SUGERENCIAS = [
  '¿Qué turno tengo el viernes?', '¿Quién trabaja de noche el 15 de marzo?', '¿Cuándo son mis vacaciones?',
  '¿Qué días libro en abril?', '¿Cuántas noches hago en mayo?', '¿Qué fines de semana libro en junio?',
  '¿Cuándo libramos el B y yo a la vez?', '¿Qué festivos hay?', '¿A qué hora entro el 3 de mayo?', '¿Cuántas noches y festivos trabajo en marzo?',
];

/** Punto de entrada. perfil = {relevo}. ref = fecha de referencia (hoy). */
export function responder(textoOriginal, perfil, ref = D.hoy()) {
  const s = normalizar(textoOriginal);
  const f = extraerFechas(s, ref);
  let rels = extraerRelevos(textoOriginal, s);
  const t = extraerTurno(s);
  const mio = perfil?.relevo;
  // si cambiaste de relevo, «mis turnos» son, cada día, los del relevo en el que estabas
  historia = mio && !extraerRelevos(textoOriginal, s).includes(mio) ? perfil : null;
  const yoMencionado = has(s, / (mi relevo|yo|tengo|me toca|trabajo|trabajado|libro|mis|mi|hago|estoy|libramos|coincido|coincidimos|nosotros) /);
  const coincidir = has(s, / (coincid\w*|juntos|a la vez|en comun|mismo dia|mismos dias|libramos) /);
  if (coincidir && mio && (yoMencionado || rels.length < 2) && !rels.includes(mio)) rels = [mio, ...rels].sort();
  const propio = rels.length === 0 || (rels.length === 1 && rels[0] === mio && !extraerRelevos(textoOriginal, s).length);
  if (!rels.length) {
    if (mio) rels = [mio];
    else rels = [...D.RELEVOS];
  }

  // Saludos y ayuda
  if (has(s, / (hola|buenas|buenos dias|hey) /) && !f && !t) return { texto: `¡Hola${perfil?.nombre ? ', ' + perfil.nombre.split(' ')[0] : ''}! Pregúntame lo que quieras sobre el calendario de relevos. Por ejemplo:`, sugerencias: SUGERENCIAS.slice(0, 4) };
  if (has(s, / (ayuda|que puedes|que sabes|como funciona|ejemplos) /)) return { texto: 'Puedo decirte qué turno tiene cualquier relevo un día concreto, quién trabaja de mañana, tarde o noche, tus libres, vacaciones, fines de semana libres, cuántos días o noches haces en un mes, los días que libras a la vez que otro relevo y los festivos. Prueba con:', sugerencias: SUGERENCIAS };
  if (has(s, / (gracias|genial|perfecto|vale|ok) /) && !f) return { texto: '¡De nada! 👍' };

  // Intenciones
  if (has(s, / (a que hora|que hora|horario|horarios|entro|salgo|entras|sales|hora de entrada|hora de salida) /)) { ref._s = s; return respHorario(rels, f, ref, propio); }
  if (has(s, / (cuantos|cuantas|numero de|total de) /) && has(s, / (festivos|festivo|plus|pluses|noches) /) && !has(s, / (hay|tiene el ano|habra) /)) return respContar(rels, t, f, ref, s);
  if (has(s, / (plus|pluses) /) || (has(s, / (festivo|festivos) /) && has(s, / (noche|noches) /) && !has(s, / (hay|es festivo) /))) return respContar(rels, t, f || { ...mesActual(ref), tipo: 'rango' }, ref, s);
  if (has(s, / (festivo|festivos|fiesta|fiestas|puente) /)) return respFestivos(f);
  if (has(s, / (quien|quienes|que relevo|que relevos|cual relevo|cuales) /)) return respQuien(t, f, ref);
  if (has(s, / (cuantos|cuantas|numero de|total de) /)) return respContar(rels, t, f, ref, s);
  if (has(s, / (vacaciones|vacas) /)) return respVacaciones(rels, f, ref, propio);
  if (has(s, / (fines de semana|algun fin de semana|algun finde) /)) return respLibres(rels, f, ref, propio, true);
  if (coincidir || has(s, / (libre|libres|libro|libra|libran|librar|libramos|descanso|descanso|descansar|descanso|descanso) /)) {
    if (has(s, / (finde|fin de semana) /) && f && !D.mismoDia(f.desde, f.hasta) && !coincidir) return respTurnoRango(rels, f);
    return respLibres(rels, f, ref, propio, false);
  }
  if (t && has(s, / (cuando|que dias|dias|proxim\w*|siguiente\w*) /) && !(f && D.mismoDia(f.desde, f.hasta))) return respCuandoTurno(rels, t, f, ref, propio);
  if (f) {
    if (D.mismoDia(f.desde, f.hasta)) {
      if (t && !extraerRelevos(textoOriginal, s).length && !yoMencionado) return respQuien(t, f, ref);
      return respTurnoDia(rels, f.desde, propio);
    }
    if (t) return respCuandoTurno(rels, t, f, ref, propio);
    return respTurnoRango(rels, f);
  }
  if (t) return respCuandoTurno(rels, t, null, ref, propio);
  if (has(s, / (turno|trabajo|trabaja|toca|calendario) /)) return respTurnoDia(rels, desdeHoy(ref), propio);
  return null; // no entendido
}
