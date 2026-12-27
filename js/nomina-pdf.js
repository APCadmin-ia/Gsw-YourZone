// Lectura y comprobación de una nómina en PDF.
// Todo ocurre en el propio móvil: el archivo no se envía a ningún sitio y no se guarda.
// De la nómina solo se conservan (si el usuario lo acepta) números: escalón, categoría, fecha de antigüedad, puntos TPP e IRPF.
import * as X from './economico.js';

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PAGINAS = 4;
const NUM = /^(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}-?$/;
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** "2.809,79" → 2809.79 ; "856,32-" → -856.32 */
export function aNumero(s) {
  const neg = /-$/.test(s);
  const n = Number(String(s).replace(/-$/, '').replace(/\./g, '').replace(',', '.'));
  return neg ? -n : n;
}

/** Categoría de la nómina → categoría de las tablas de la app (null si no se reconoce) */
export function categoriaApp(texto, categorias = []) {
  const t = norm(texto || '');
  // Si el texto coincide tal cual con una categoría de las tablas (Encargado, Analista 1…), es esa
  const exacta = categorias.find((c) => norm(c) === t);
  if (exacta) return exacta;
  const orden = /primera|\b1\b/.test(t) ? 1 : /segunda|\b2\b/.test(t) ? 2 : /tercera|\b3\b/.test(t) ? 3 : 0;
  if (/oficial/.test(t) && /admin/.test(t)) return orden === 1 ? 'Adm Oficial1' : orden === 2 ? 'Adm Oficial2' : null;
  if (/oficial/.test(t)) return orden ? `Oficial ${orden}` : null;
  if (/sider/.test(t)) return orden ? `Prof.Sider ${orden}` : null;
  if (/especialista/.test(t)) return 'Especialista';
  if (/almac/.test(t)) return 'Almacen';
  for (const c of ['Encargado', 'Contramaestre', 'Maestro taller', 'Jefe taller', 'Delineante proyectista', 'Ofic Auxiliar', 'Lab Auxiliar', 'Adm Auxiliar']) if (t === norm(c)) return c;
  return null;
}

// ---------------------------------------------------------------- Lectura del PDF

/** Devuelve el texto del PDF, una línea por fila de la nómina. */
export async function textoDePDF(archivo) {
  if (!archivo || archivo.size > MAX_BYTES) throw new Error('archivo');
  const datos = new Uint8Array(await archivo.arrayBuffer());
  if (String.fromCharCode(...datos.slice(0, 5)) !== '%PDF-') throw new Error('no es un PDF');
  const pdfjs = await import(new URL('../vendor/pdfjs/pdf.min.mjs', import.meta.url).href);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: datos, isEvalSupported: false, useWorkerFetch: false, disableFontFace: true }).promise;
  const filas = [];
  try {
    if (doc.numPages > MAX_PAGINAS) throw new Error('demasiadas páginas: sube cada nómina por separado');
    for (let n = 1; n <= doc.numPages; n++) {
      const pagina = await doc.getPage(n);
      const items = (await pagina.getTextContent()).items.filter((i) => typeof i.str === 'string' && i.str.trim());
      items.sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4]);
      let actual = null;
      for (const it of items) {
        if (actual && Math.abs(actual.y - it.transform[5]) <= 2.5) actual.items.push(it);
        else { actual = { y: it.transform[5], items: [it] }; filas.push(actual); }
      }
      for (const f of filas) if (f.items) { f.items.sort((a, b) => a.transform[4] - b.transform[4]); f.texto = f.items.map((i) => i.str.trim()).join(' '); delete f.items; }
      filas.push({ texto: '' });
    }
  } finally { doc.destroy?.(); }
  return filas.map((f) => f.texto).join('\n');
}

// ---------------------------------------------------------------- Análisis del texto (sin dependencias, se puede probar en Node)

/** Saca de una nómina de GSW los datos útiles. Solo números y la fecha de antigüedad; nunca nombre, DNI ni dirección. */
export function analizarTexto(texto) {
  const lineas = String(texto || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const todo = lineas.join('\n');
  const out = { ym: null, escalon: null, categoria: null, categoriaApp: null, antiguedad: null, irpfPct: null, irpfImporte: null, ssPct: null, baseCot: null, remuneracion: null, c: {} };

  const per = todo.match(/liquidaci[oó]n:?\s*(\d{2})\.(\d{2})\.(\d{2,4})\s+a/i);
  if (per && +per[2] >= 1 && +per[2] <= 12) out.ym = `${per[3].length === 2 ? '20' + per[3] : per[3]}-${per[2]}`;
  // Un PDF con nóminas de varios meses mezclaría importes: no se lee (hay que subirlas de una en una)
  const periodos = new Set([...todo.matchAll(/liquidaci[oó]n:?\s*\d{2}\.(\d{2})\.(\d{2,4})\s+a/gi)].map((m) => `${m[2].slice(-2)}-${m[1]}`));
  if (periodos.size > 1) { out.ym = null; delete out.c; return { ...out, varios: true }; }
  const esc = todo.match(/ESC\.?\s*(\d{1,2})\b/i);
  if (esc && +esc[1] >= 6 && +esc[1] <= 21) out.escalon = +esc[1];
  const ant = todo.match(/Antig[uü]edad:\s*(\d{2})\.(\d{2})\.(\d{4})/i);
  if (ant) out.antiguedad = `${ant[3]}-${ant[2]}-${ant[1]}`;
  const cat = todo.match(/Grupo\/Cat\.?\s*Prof\.?:\s*(.+?)(?:\s+(?:DEFINITIVO|TEMPORAL|INDEFINIDO|FIJO)\b|$)/im);
  if (cat) { out.categoria = cat[1].trim().slice(0, 60); out.categoriaApp = categoriaApp(out.categoria); }
  const irpf = todo.match(/Base IRPF\s+(\d{1,2},\d{2})\b/i);
  if (irpf) out.irpfPct = aNumero(irpf[1]);

  // Filas de conceptos: «Nombre  nº  nº  nº» (todos los números al final de la fila)
  for (const l of lineas) {
    const t = l.split(' ');
    const i = t.findIndex((x) => NUM.test(x));
    if (i <= 0) continue;
    const resto = t.slice(i);
    if (!resto.every((x) => NUM.test(x))) continue;
    const clave = norm(t.slice(0, i).join(' ')).replace(/\s+\d{2}\/\d{4}$/, '');
    (out.c[clave] ||= []).push(resto.map(aNumero)); // un concepto puede salir en varias líneas
  }
  const filasDe = (prefijo) => { const k = Object.keys(out.c).find((x) => x.startsWith(prefijo)); return k ? out.c[k] : null; };
  const f = (prefijo) => filasDe(prefijo)?.[0] || null;
  const trio = (prefijo) => {
    const l = (filasDe(prefijo) || []).filter((v) => v.length >= 3);
    if (!l.length) return null;
    return { unidades: r2(l.reduce((s, v) => s + v[0], 0)), precio: (l.find((v) => v[1] > 0) || l[0])[1], importe: r2(l.reduce((s, v) => s + v[2], 0)) };
  };
  out.sueldo = trio('fijo mes sueldo');
  out.antig = trio('fijo mes antiguedad');
  out.tpp = trio('plus ppt');
  out.noct = trio('plus nocturno');
  out.sdf = trio('plus sdf');
  // Si un concepto de Seguridad Social sale en varias líneas, se suman bases e importes (el porcentaje es el mismo)
  const ss = ['trab.cont', 'trab.desempleo', 'trab.formac'].map((k) => {
    const l = (filasDe(k) || []).filter((v) => v.length >= 3);
    return l.length ? [l[0][0], r2(l.reduce((s, v) => s + v[1], 0)), r2(l.reduce((s, v) => s + v[2], 0))] : null;
  });
  if (ss.every((v) => v && v.length >= 3)) { out.ssPct = r2(ss.reduce((s, v) => s + v[0], 0)); out.baseCot = ss[0][1]; out.ssImporte = r2(ss.reduce((s, v) => s + v[2], 0)); out.ssBases = ss.map((v) => v[1]); }
  const ir = f('retencion a cta. irpf'); if (ir) out.irpfImporte = ir[ir.length - 1];
  const rem = f('remun. total'); if (rem) out.remuneracion = rem[0];
  out.hayBaja = !!(f('prestac.it') || f('compl. it') || f('permiso sin sueldo') || f('reten. ausencias'));
  delete out.c; // no se guarda el resto de la nómina
  return out;
}

// ---------------------------------------------------------------- Comprobación con las tablas de la app

const estadoImporte = (d) => (Math.abs(d) <= 0.5 ? 'verde' : Math.abs(d) <= 5 ? 'amarillo' : 'rojo');

/** Puntos TPP que corresponden a un precio por hora (el más cercano de la tabla, si está a menos de un 8 %) */
export function puntosTPP(precio, tabla) {
  let mejor = null;
  for (const x of tabla || []) { const d = Math.abs(x.euros_hora - precio); if (!mejor || d < mejor.d) mejor = { d, puntos: x.puntos }; }
  return mejor && precio > 0 && mejor.d / precio <= 0.08 ? mejor.puntos : null;
}

/**
 * Compara lo que dice la nómina con las tablas del convenio que usa la app.
 * Devuelve { tablaOk, filas:[{ id, concepto, nomina, calculo, estado, texto }], propuesta, avisos }
 */
export function comprobar(a, datos, { eventual = false } = {}) {
  const res = { ym: a.ym, tablaOk: false, filas: [], avisos: [], propuesta: null };
  const t = a.ym && datos ? X.tablaEn(a.ym, datos) : null;
  const tpp = t ? t.tpp : (datos?.tablas?.[0]?.tpp || []);
  const puntos = a.tpp ? puntosTPP(a.tpp.precio, tpp) : null;
  const categorias = (t || datos?.tablas?.[0])?.quinquenios.map((x) => x.categoria) || [];
  const categoria = a.categoriaApp || (a.categoria ? categoriaApp(a.categoria, categorias) : null);
  res.propuesta = { escalon: a.escalon, categoria, antiguedad: a.antiguedad, tpp: a.tpp ? puntos : null, irpfPct: a.irpfPct };
  if (!t) return res;
  res.tablaOk = true;
  // los contratos temporales pagan algo más de desempleo
  const tasas = t.ss_trabajador && eventual ? { ...t.ss_trabajador, desempleo: t.ss_desempleo_temporal ?? t.ss_trabajador.desempleo } : t.ss_trabajador;
  const E = t.escalones.find((x) => x.escalon === a.escalon);
  if (!E) { res.avisos.push('No he podido leer el escalón de la nómina, así que no puedo comprobar los importes.'); return res; }
  const fila = (id, concepto, nomina, calculo, texto) => {
    const d = r2(nomina - calculo), estado = estadoImporte(d);
    const extra = estado !== 'verde' ? ` Tu nómina pone ${X.euros(nomina)} y con las tablas sale ${X.euros(calculo)}.` : (d ? ` Diferencia de ${X.euros(Math.abs(d))} por redondeos.` : '');
    res.filas.push({ id, concepto, nomina, calculo, estado, texto: texto + extra });
  };
  // Si el mes no está completo (menos de 30 días), la mensualidad se compara en proporción
  const parte = (l) => (l && l.unidades > 0 && l.unidades < 30 ? l.unidades / 30 : 1);
  if (a.sueldo && !eventual) fila('sueldo', 'Salario del mes', a.sueldo.importe, r2(E.mes_y_pagas * parte(a.sueldo)), `Mensualidad del escalón ${E.escalon}${parte(a.sueldo) < 1 ? `, por ${a.sueldo.unidades} de 30 días` : ''}.`);
  const cat = t.quinquenios.find((x) => x.categoria === categoria);
  if (eventual) { /* se compara con los días apuntados (vista-nomina) */ } else if (cat && a.antiguedad) {
    const nq = X.quinquenios(a.antiguedad, a.ym, datos.reglas.años_por_quinquenio);
    res.nq = nq;
    // una paga extra no lleva sueldo ni antigüedad del mes: no hay nada que comprobar aquí
    if (a.sueldo || a.antig) fila('antiguedad', 'Antigüedad', a.antig ? a.antig.importe : 0, r2(nq * cat.fijo_mes * parte(a.antig ?? a.sueldo)), `${nq} ${nq === 1 ? 'quinquenio' : 'quinquenios'} de «${cat.categoria}».`);
  } else if (a.antig) res.avisos.push('No he podido comprobar la antigüedad: falta la categoría o la fecha.');
  if (a.noct) fila('nocturno', 'Nocturnidad', a.noct.importe, r2(a.noct.unidades * E.nocturno_hora), `${a.noct.unidades} h × ${X.euros(E.nocturno_hora)}.`);
  if (a.sdf) fila('festivo', 'Plus sábado, domingo y festivo', a.sdf.importe, r2(a.sdf.unidades * E.plus_sdf_hora), `${a.sdf.unidades} h × ${X.euros(E.plus_sdf_hora)}.`);
  if (a.tpp) {
    const p = tpp.find((x) => x.puntos === puntos);
    if (p) fila('tpp', 'Plus tóxico, penoso y peligroso', a.tpp.importe, r2(a.tpp.unidades * p.euros_hora), `${a.tpp.unidades} h × ${X.euros(p.euros_hora)} (${String(puntos).replace('.', ',')} ${puntos === 1 ? 'punto' : 'puntos'}).`);
    else res.avisos.push('El precio del plus tóxico, penoso y peligroso no coincide con ningún punto de la tabla.');
  }
  if (a.ssPct !== null && tasas) {
    const esperado = r2(Object.values(tasas).reduce((s, v) => s + v, 0));
    const ok = Math.abs(a.ssPct - esperado) <= 0.01;
    res.filas.push({ id: 'ss', concepto: 'Seguridad Social (porcentaje)', nomina: a.ssPct, calculo: esperado, porcentaje: true, estado: ok ? 'verde' : 'rojo', texto: ok ? 'Contingencias comunes, desempleo y formación.' : `Tu nómina aplica el ${String(a.ssPct).replace('.', ',')} % y la app usa el ${String(esperado).replace('.', ',')} %.` });
  }
  if (a.ssImporte !== undefined && a.baseCot > 0 && tasas) {
    // cada concepto con su propia base (desempleo y formación pueden tener otra)
    const calc = r2(['contingencias', 'desempleo', 'formacion'].reduce((s, k, i) => s + r2((a.ssBases?.[i] ?? a.baseCot) * (tasas[k] || 0) / 100), 0));
    fila('ssimporte', 'Seguridad Social (importe)', a.ssImporte, calc, `Sobre tu base de cotización de ${X.euros(a.baseCot)}.`);
  }
  if (a.hayBaja) res.avisos.push('Esta nómina tiene bajas o ausencias: de momento solo compruebo los precios por unidad, no las retenciones.');
  return res;
}
