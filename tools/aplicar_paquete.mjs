// Publica un paquete creado en la sección de administrador: escribe los archivos de datos de la app.
// Uso: node tools/aplicar_paquete.mjs gsw-paquete-AAAA-MM-DD.json
// Después: revisar el diff, subir VERSION (sw.js y js/config.js), pruebas y PR como cualquier cambio.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { validar } from '../js/datos.js';
import { validarDatos } from '../js/economico.js';
import { limpiarContactos } from '../js/contactos.js';

const raiz = new URL('../', import.meta.url);
const leer = (f) => JSON.parse(readFileSync(new URL(f, raiz)));
const escribir = (f, o) => { writeFileSync(new URL(f, raiz), JSON.stringify(o, null, 1) + '\n'); console.log('escrito', f); };

const p = JSON.parse(readFileSync(process.argv[2]));
if (p.formato !== 'gsw-admin' || p.version !== 1) throw new Error('No es un paquete de administrador');

// Primero se comprueba todo; solo si todo es válido se escribe
const calendarios = Object.entries(p.calendarios || {}).map(([a, c]) => {
  const anio = Number(a);
  if (!Number.isInteger(anio) || anio < 2027 || anio > 2100) throw new Error(`Año no válido: ${a}`);
  const e = validar(c, anio);
  if (e.length) throw new Error(`Calendario ${a}: ${e[0]}`);
  return [anio, c];
});
if (p.economico) { const e = validarDatos(p.economico); if (e.length) throw new Error(`Tablas: ${e[0]}`); }
const TIPOS = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const usados = new Set();
const documentos = (p.documentos || []).map((d) => {
  const ext = TIPOS[d.tipo], datos = Buffer.from(String(d.base64 || ''), 'base64');
  const firma = { pdf: '%PDF-', png: '\x89PNG', jpg: '\xff\xd8\xff', jpeg: '\xff\xd8\xff', webp: 'RIFF' }[ext];
  if (!ext || !datos.length || (firma && !datos.subarray(0, firma.length).equals(Buffer.from(firma, 'latin1')))) throw new Error(`Documento no válido: ${d.titulo}`);
  const slug = String(d.titulo).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 50) || 'documento';
  // Nunca se pisa un archivo que ya existe (ni otro documento del mismo paquete)
  let archivo = `docs/${slug}.${ext}`;
  for (let n = 2; existsSync(new URL(archivo, raiz)) || usados.has(archivo); n++) archivo = `docs/${slug}_${n}.${ext}`;
  usados.add(archivo);
  return { titulo: String(d.titulo).slice(0, 80), archivo, datos };
});

for (const [anio, c] of calendarios) escribir(`data/calendario_${anio}.json`, c);
if (calendarios.length) {
  const i = leer('data/indice.json');
  i.calendarios = [...new Set([...i.calendarios, ...calendarios.map(([a]) => a)])].sort();
  escribir('data/indice.json', i);
}
if (p.economico) escribir('data/economico.json', p.economico);
if (p.contactos) { const c = leer('data/contactos.json'); c.contactos = limpiarContactos(p.contactos); escribir('data/contactos.json', c); }
if (documentos.length) {
  const l = leer('data/documentos.json');
  for (const d of documentos) {
    // el mismo documento publicado dos veces no se duplica
    const igual = l.documentos.find((x) => existsSync(new URL(x.archivo, raiz)) && readFileSync(new URL(x.archivo, raiz)).equals(d.datos));
    if (igual) { igual.titulo = d.titulo; console.log('ya estaba', igual.archivo); continue; }
    writeFileSync(new URL(d.archivo, raiz), d.datos); console.log('escrito', d.archivo);
    l.documentos = [...l.documentos.filter((x) => x.archivo !== d.archivo), { titulo: d.titulo, archivo: d.archivo }];
  }
  escribir('data/documentos.json', l);
}
console.log('Hecho. Sube la VERSION para que los móviles descarguen los cambios.');
