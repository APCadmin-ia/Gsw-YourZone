// Crear y leer archivos Excel (.xlsx) sin librerías.
// Crear: un .xlsx es un ZIP con varios XML; aquí se guarda sin comprimir (más simple y compatible).
// Leer: admite archivos guardados de nuevo con Excel (comprimidos) gracias a DecompressionStream.
// Todo lo que se lee de un archivo se trata como dato NO fiable: tamaños limitados y sin evaluar fórmulas.

const enc = new TextEncoder();
const xmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  // caracteres de control no válidos en XML
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

// ---------- CRC32 y ZIP (sin compresión) ----------
const TABLA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function zip(archivos) {
  const partes = [], central = [];
  let off = 0;
  const d = new Date();
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const fecha = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [nombre, texto] of archivos) {
    const n = enc.encode(nombre), datos = enc.encode(texto), crc = crc32(datos);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, hora, true); lh.setUint16(12, fecha, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, datos.length, true); lh.setUint32(22, datos.length, true); lh.setUint16(26, n.length, true); lh.setUint16(28, 0, true);
    partes.push(new Uint8Array(lh.buffer), n, datos);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, hora, true); ch.setUint16(14, fecha, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, datos.length, true); ch.setUint32(24, datos.length, true); ch.setUint16(28, n.length, true);
    ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), n);
    off += 30 + n.length + datos.length;
  }
  const tamCentral = central.reduce((s, x) => s + x.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, tamCentral, true); fin.setUint32(16, off, true);
  return new Blob([...partes, ...central, new Uint8Array(fin.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ---------- Crear .xlsx ----------
const colLetra = (i) => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
const nombreHoja = (s) => String(s).replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Hoja';

/**
 * hojas = [{ nombre, filas: [[valor, ...], ...], anchos: [num,...], oculta? }]
 * La primera fila de cada hoja va en negrita. Los textos se guardan como texto (nunca como fórmula).
 */
export function crearXlsx(hojas) {
  const sheet = (h) => {
    const filas = h.filas.map((f, r) => `<row r="${r + 1}">${f.map((v, c) => {
      const ref = colLetra(c) + (r + 1), s = r === 0 && h.cabecera !== false ? ' s="1"' : '';
      if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${s}><v>${v}</v></c>`;
      if (v === null || v === undefined || v === '') return '';
      return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const vista = h.cabecera === false ? '<sheetViews><sheetView workbookViewId="0"/></sheetViews>'
      : '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
    const cols = h.anchos?.length ? `<cols>${h.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${vista}${cols}<sheetData>${filas}</sheetData></worksheet>`;
  };
  const archivos = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${hojas.map((h, i) => `<sheet name="${xmlEsc(nombreHoja(h.nombre))}" sheetId="${i + 1}"${h.oculta ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" xfId="0"/><xf fontId="1" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ...hojas.map((h, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(h)]),
  ];
  return zip(archivos);
}

// ---------- Leer .xlsx ----------
const MAX_DESCOMPRIMIDO = 24 * 1024 * 1024; // 24 MB por parte, de sobra para una copia de datos

async function inflar(bytes, esperado) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador no puede abrir archivos comprimidos');
  const ds = new DecompressionStream('deflate-raw');
  const lector = new Blob([bytes]).stream().pipeThrough(ds).getReader();
  const trozos = []; let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.length;
    if (total > MAX_DESCOMPRIMIDO || total > esperado + 1024) { lector.cancel(); throw new Error('Archivo demasiado grande'); }
    trozos.push(value);
  }
  const out = new Uint8Array(total); let o = 0;
  for (const t of trozos) { out.set(t, o); o += t.length; }
  return out;
}

/** Lee las entradas de un ZIP y devuelve una función para extraer el texto de una parte por su nombre */
async function abrirZip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let fin = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) if (dv.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error('No es un archivo Excel válido');
  const n = dv.getUint16(fin + 10, true), inicio = dv.getUint32(fin + 16, true);
  if (n > 200) throw new Error('No es un archivo Excel válido');
  const entradas = {};
  let p = inicio;
  const dec = new TextDecoder();
  for (let i = 0; i < n; i++) {
    if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error('Archivo dañado');
    const metodo = dv.getUint16(p + 10, true), comp = dv.getUint32(p + 20, true), tam = dv.getUint32(p + 24, true);
    const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const nombre = dec.decode(u8.subarray(p + 46, p + 46 + ln));
    entradas[nombre] = { metodo, comp, tam, off };
    p += 46 + ln + le + lc;
  }
  return async (nombre) => {
    const e = entradas[nombre];
    if (!e) return null;
    if (e.tam > MAX_DESCOMPRIMIDO) throw new Error('Archivo demasiado grande');
    if (e.off + 30 > u8.length || dv.getUint32(e.off, true) !== 0x04034b50) throw new Error('Archivo dañado');
    const ini = e.off + 30 + dv.getUint16(e.off + 26, true) + dv.getUint16(e.off + 28, true);
    if (ini + e.comp > u8.length) throw new Error('Archivo dañado');
    const datos = u8.subarray(ini, ini + e.comp);
    if (e.metodo === 0) return dec.decode(datos);
    if (e.metodo === 8) return dec.decode(await inflar(datos, e.tam));
    throw new Error('Formato de compresión no admitido');
  };
}

const desEsc = (s) => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (m, x) => {
  const t = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[x.toLowerCase()];
  if (t) return t;
  const cp = x[1] === 'x' || x[1] === 'X' ? parseInt(x.slice(2), 16) : parseInt(x.slice(1), 10);
  return cp > 0 && cp < 0x110000 ? String.fromCodePoint(cp) : '';
});
/**
 * Recorre los elementos <tag …>…</tag> o <tag …/> en orden y en tiempo lineal (sin expresiones regulares
 * que vuelvan atrás: un XML manipulado no puede bloquear la app). Si encuentra uno sin cerrar, se detiene.
 */
function elementos(xml, tag, max = 200000) {
  const out = [], abre = '<' + tag, cierra = '</' + tag + '>';
  let pos = 0;
  while (out.length < max) {
    const i = xml.indexOf(abre, pos);
    if (i < 0) break;
    const sig = xml.charAt(i + abre.length);
    if (!(sig === '>' || sig === '/' || sig === ' ' || sig === '\t' || sig === '\n' || sig === '\r')) { pos = i + abre.length; continue; }
    const fin = xml.indexOf('>', i);
    if (fin < 0) break;
    const attrs = xml.slice(i + abre.length, fin).slice(0, 4000);
    if (xml.charAt(fin - 1) === '/') { out.push({ attrs, dentro: '' }); pos = fin + 1; continue; }
    const c = xml.indexOf(cierra, fin);
    if (c < 0) break;
    out.push({ attrs, dentro: xml.slice(fin + 1, c) });
    pos = c + cierra.length;
  }
  return out;
}
const attr = (a, n) => { const m = a.match(new RegExp(`(?:^|\\s)${n}="([^"]{0,500})"`)); return m ? m[1] : undefined; };
const textoDe = (xml) => elementos(xml, 't').map((e) => desEsc(e.dentro)).join('');

/**
 * Lee un .xlsx y devuelve { hojas: { nombre: [[celda, ...], ...] } } con todo como texto o número.
 * Las fórmulas NO se evalúan: solo se lee el último valor guardado.
 */
export async function leerXlsx(buf, soloHojas = null) {
  const leer = await abrirZip(buf);
  const wb = await leer('xl/workbook.xml');
  const rels = await leer('xl/_rels/workbook.xml.rels');
  if (!wb || !rels) throw new Error('No es un archivo Excel válido');
  const ss = await leer('xl/sharedStrings.xml');
  const compartidos = ss ? elementos(ss, 'si').map((e) => textoDe(e.dentro)) : [];
  const destino = {};
  for (const { attrs } of elementos(rels, 'Relationship')) {
    const id = attr(attrs, 'Id'), t = attr(attrs, 'Target');
    if (id && t) destino[id] = t.replace(/^\/?(xl\/)?/, 'xl/');
  }
  const hojas = {};
  for (const { attrs } of elementos(wb, 'sheet')) {
    const nombre = desEsc(attr(attrs, 'name') || '');
    const rid = attr(attrs, 'r:id');
    if (soloHojas && !soloHojas.includes(nombre)) continue;
    const xml = rid && destino[rid] ? await leer(destino[rid]) : null;
    if (!xml) continue;
    const filas = [];
    for (const f of elementos(xml, 'row', 20000)) {
      const fila = [];
      for (const c of elementos(f.dentro, 'c', 60)) {
        const ref = attr(c.attrs, 'r')?.match(/^([A-Z]{1,3})\d+$/)?.[1];
        let col = fila.length;
        if (ref) { col = 0; for (const ch of ref) col = col * 26 + ch.charCodeAt(0) - 64; col--; }
        if (col > 50) continue;
        const t = attr(c.attrs, 't');
        const ve = elementos(c.dentro, 'v', 1)[0];
        const v = ve ? ve.dentro : undefined;
        let val = '';
        if (t === 's') val = compartidos[+v] ?? '';
        else if (t === 'inlineStr') val = textoDe(c.dentro);
        else if (t === 'str' || t === 'e' || t === 'b') val = v != null ? desEsc(v) : '';
        else if (v != null) val = Number.isFinite(+v) ? +v : desEsc(v);
        fila[col] = val;
      }
      filas.push(fila);
    }
    hojas[nombre] = filas;
  }
  return { hojas };
}
