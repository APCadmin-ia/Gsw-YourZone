// Informe del mes en PDF: lo apuntado, lo calculado y las diferencias con la nómina, para enseñarlo o reclamar.
// Aquí no hay pantalla: recibe los datos y devuelve los bloques de texto.
const num = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const fecha = (k) => k.split('-').reverse().join('/');
const TURNO = { M: 'Mañana', T: 'Tarde', N: 'Noche', L: 'Libre', V: 'Vacaciones' };

/** La comparación con la nómina subida, guardada para el informe */
const K = 'gsw2.comparaciones';
const todas = () => { try { const o = JSON.parse(localStorage.getItem(K)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
export function guardarComparacion(ym, tipo, filas) {
  const o = todas();
  o[ym] = { tipo, fecha: new Date().toISOString().slice(0, 10), filas: filas.slice(0, 30) };
  const recientes = Object.fromEntries(Object.entries(o).sort(([a], [b]) => b.localeCompare(a)).slice(0, 36));
  try { localStorage.setItem(K, JSON.stringify(recientes)); } catch { /* sin hueco: el informe sale sin ella */ }
}
export const comparacionDe = (ym, tipo) => { const c = todas()[ym]; return c?.tipo === tipo && Array.isArray(c.filas) ? c : null; };

/**
 * datos = { nombre, tipo, zona, relevo, mes (texto), r (cálculo), euros, dias: [...], comparacion, hoy }
 * dias: eventual → jornadas con escalón; relevos → { fecha, turno, nota }; oficina → { fecha, horas, nota }
 */
export function bloquesInforme({ nombre, tipo, zona, relevo, mes, r, euros, dias = [], comparacion = null, hoy }) {
  const b = [];
  const titulo = (texto) => b.push({ texto, tam: 13, negrita: true, antes: 12 });
  const linea = (texto, negrita = false) => b.push({ texto, negrita });
  b.push({ texto: `Informe de ${mes}`, tam: 18, negrita: true });
  linea(`${nombre} · ${tipo === 'eventual' ? 'Eventual' : tipo === 'oficina' ? 'Horario de oficina' : `Relevo ${relevo}`} · ${zona}`);
  linea(`Hecho el ${fecha(hoy)} con GSW YourZone, a partir de lo apuntado por la persona. No es un documento oficial de la empresa.`);

  if (comparacion) {
    const mal = comparacion.filas.filter((f) => f.estado !== 'verde');
    titulo('Diferencias con la nómina');
    if (!mal.length) linea('No se han encontrado diferencias en los conceptos comparados.');
    for (const f of mal) linea(`• ${f.concepto}: ${f.texto}${typeof f.nomina === 'number' ? ` (nómina: ${num(f.nomina)}${f.unidad?.trim() ? ` ${f.unidad.trim()}` : ''})` : ''}`);
    linea(`Comparación hecha el ${fecha(comparacion.fecha)}, con lo apuntado ese día.`);
  }

  titulo('Cálculo de la app (orientativo)');
  if (!r || r.faltan) linea('No se ha podido calcular este mes: faltan datos.');
  else {
    for (const x of r.lineas) { linea(`${x.concepto}: ${x.importe === null ? 'sin calcular' : euros(x.importe)}`, true); if (x.texto) linea(x.texto); }
    linea(`Total bruto${r.incompleto ? ` (incompleto: sin ${r.incompleto})` : ''}: ${euros(r.bruto)}`, true);
    if (r.neto !== null) linea(`Neto aproximado: ${euros(r.neto)}`);
    for (const g of r.generado || []) linea(`Aparte, ${g.concepto.toLowerCase()}: ${euros(g.importe)}`);
  }

  if (dias.length) {
    titulo(tipo === 'oficina' ? 'Horas extra apuntadas' : 'Días apuntados');
    for (const d of dias) {
      if (tipo === 'eventual') linea([fecha(d.fecha), TURNO[d.turno], d.puesto || 'sin puesto', d.zona, d.escalonCalc ? `escalón ${d.escalonCalc}` : 'sin escalón', `${num(d.horas)} h`, d.extra ? `${num(d.extra)} h extra` : '', d.tpp ? `TPP ${num(d.tpp)}` : '', d.noche ? 'noche' : '', d.festivo ? 'sáb/dom/festivo' : '', d.estado === 'anulado' ? 'ANULADO, no cuenta' : d.estado === 'pendiente' ? 'pendiente' : ''].filter(Boolean).join(' · '));
      else linea([fecha(d.fecha), d.turno ? TURNO[d.turno] : '', d.horas ? `${num(d.horas)} h` : '', d.nota || ''].filter(Boolean).join(' · '));
    }
  }
  if (r?.avisos?.length) { titulo('A tener en cuenta'); for (const a of r.avisos) linea(`• ${a}`); }
  return b;
}
