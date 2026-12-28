// PDF de texto, sin librerías: A4, letra Helvetica. Sirve para los informes que se guardan o se comparten.
// bloques = [{ texto, tam?, negrita?, antes? }]
const ANCHO = 595, ALTO = 842, MARGEN = 48;
// Fuera de Latin-1 solo se usan estos; el resto se cambia por «?»
const ESPECIALES = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };
const aBytes = (s) => Array.from(String(s), (c) => { const n = c.codePointAt(0); return ESPECIALES[c] ?? (c === '−' ? 45 : c === '✓' ? 45 : n < 256 && n >= 32 ? n : n === 9 ? 32 : 63); });
const escapar = (bytes) => bytes.map((b) => (b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : String.fromCharCode(b))).join('');

/** Parte un texto en líneas que quepan (anchura media de Helvetica: algo más de medio cuerpo por letra) */
export function partir(texto, tam, negrita = false) {
  const max = Math.floor((ANCHO - 2 * MARGEN) / (tam * (negrita ? 0.56 : 0.52)));
  const out = [];
  let linea = '';
  for (let p of String(texto).split(/\s+/).filter(Boolean)) {
    while (p.length > max) { if (linea) { out.push(linea); linea = ''; } out.push(p.slice(0, max)); p = p.slice(max); }
    if (linea && linea.length + 1 + p.length > max) { out.push(linea); linea = p; } else linea = linea ? `${linea} ${p}` : p;
  }
  if (linea) out.push(linea);
  return out.length ? out : [''];
}

/** Devuelve el archivo como bytes */
export function crearPdf(bloques) {
  const paginas = [];
  let y = 0, contenido = null;
  const nueva = () => { contenido = []; paginas.push(contenido); y = ALTO - MARGEN; };
  nueva();
  for (const b of bloques) {
    const tam = b.tam || 10;
    y -= b.antes || 0;
    for (const l of partir(b.texto, tam, b.negrita)) {
      if (y - tam * 1.35 < MARGEN) nueva();
      y -= tam * 1.35;
      contenido.push(`BT /F${b.negrita ? 2 : 1} ${tam} Tf ${MARGEN} ${y.toFixed(1)} Td (${escapar(aBytes(l))}) Tj ET`);
    }
  }
  const n = paginas.length, objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${n} /Kids [${paginas.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  paginas.forEach((c, i) => {
    const s = c.join('\n');
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`);
    objetos.push(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
  });
  let pdf = '%PDF-1.4\n';
  const pos = objetos.map((o, i) => { const p = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0));
}
