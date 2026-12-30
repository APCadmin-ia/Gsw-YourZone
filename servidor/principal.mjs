// Arranque. Escucha SOLO en la propia máquina: de fuera se llega por el túnel.
// Variables: GSW_BASE (archivo de datos), GSW_PUERTO, GSW_ORIGENES (direcciones de la app, separadas por comas),
// GSW_APP (solo en pruebas: carpeta de la app, para servirla desde aquí) y GSW_MARCA (versión instalada).
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { abrirBase } from './base.mjs';
import { crearApp } from './app.mjs';
import { crearEstatico } from './estatico.mjs';
import { copiaDiaria } from './copias.mjs';

const base = process.env.GSW_BASE || 'gsw.db';
const db = abrirBase(base);
const carpetaCopias = join(dirname(base), 'copias');
const app = crearApp({
  db, carpetaCopias,
  origenes: (process.env.GSW_ORIGENES || 'https://apcadmin-ia.github.io').split(',').map((s) => s.trim()).filter(Boolean),
});
app.limpiar();
setInterval(() => app.limpiar(), 24 * 36e5).unref();
// Copia de seguridad: una al día. Si falla (disco lleno) se avisa en el registro y la app sigue.
const copiar = () => { try { copiaDiaria(db, carpetaCopias); } catch (e) { console.error(`No se ha podido hacer la copia: ${e.message}`); } };
copiar();
setInterval(copiar, 36e5).unref();
const estatico = process.env.GSW_APP ? crearEstatico(process.env.GSW_APP, process.env.GSW_MARCA, app.calendarios) : null;
const servidor = createServer((req, res) => (estatico && !req.url.startsWith('/v1/') ? estatico(req, res) : app.manejar(req, res)));
servidor.requestTimeout = 15000;
const puerto = Number(process.env.GSW_PUERTO) || 18900;
servidor.listen(puerto, '127.0.0.1', () => console.log(`GSW YourZone escuchando en 127.0.0.1:${puerto}`));
