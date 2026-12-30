// Calendarios: los que vienen con la app y los que el administrador publica desde el panel (mandan estos).
import { readFileSync, readdirSync } from 'node:fs';
import { validar } from '../js/datos.js';

const DATOS = new URL('../data/', import.meta.url);

export function crearCalendarios({ db, ahora, fallo, anotar }) {
  const q = (sql) => db.prepare(sql);
  const deSerie = {};
  for (const f of readdirSync(DATOS)) {
    const a = /^calendario_(\d{4})\.json$/.exec(f)?.[1];
    if (a) deSerie[a] = JSON.parse(readFileSync(new URL(f, DATOS), 'utf8'));
  }
  const publicado = (anio) => q('SELECT datos FROM calendarios WHERE anio = ?').get(Number(anio))?.datos;
  const de = (anio) => { const p = publicado(anio); return p ? JSON.parse(p) : deSerie[anio]; };
  const anios = () => [...new Set([...Object.keys(deSerie).map(Number), ...q('SELECT anio FROM calendarios').all().map((x) => x.anio)])].sort();
  const lista = () => q('SELECT anio, publicado FROM calendarios ORDER BY anio').all();

  function publicar(c) {
    const anio = c?.['año'];
    if (!Number.isInteger(anio) || anio < 2027 || anio > 2100) fallo(400, 'El archivo no dice de qué año es');
    let errores;
    try { errores = validar(c, anio); } catch { errores = ['formato desconocido']; }
    if (errores.length) fallo(400, `El calendario no es válido: ${errores[0]}`);
    q('INSERT OR REPLACE INTO calendarios (anio, datos, publicado) VALUES (?, ?, ?)').run(anio, JSON.stringify(c), ahora());
    anotar('calendario-publicado', null, String(anio));
    return { hecho: true };
  }
  function retirar(anio) {
    q('DELETE FROM calendarios WHERE anio = ?').run(Number(anio));
    anotar('calendario-retirado', null, String(anio));
    return { hecho: true };
  }
  return { de, anios, lista, publicado, publicar, retirar };
}
