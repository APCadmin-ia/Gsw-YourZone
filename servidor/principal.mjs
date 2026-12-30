// Arranque. Escucha SOLO en la propia máquina: de fuera se llega por el túnel.
// Variables: GSW_BASE (archivo de datos), GSW_PUERTO, GSW_ORIGENES (direcciones de la app, separadas por comas),
// GSW_APP (solo en pruebas: carpeta de la app, para servirla desde aquí) y GSW_MARCA (versión instalada).
import { createServer } from 'node:http';
import { abrirBase } from './base.mjs';
import { crearApp } from './app.mjs';
import { crearEstatico } from './estatico.mjs';

const app = crearApp({
  db: abrirBase(process.env.GSW_BASE || 'gsw.db'),
  origenes: (process.env.GSW_ORIGENES || 'https://apcadmin-ia.github.io').split(',').map((s) => s.trim()).filter(Boolean),
});
app.limpiar();
setInterval(() => app.limpiar(), 24 * 36e5).unref();
const estatico = process.env.GSW_APP ? crearEstatico(process.env.GSW_APP, process.env.GSW_MARCA) : null;
const servidor = createServer((req, res) => (estatico && !req.url.startsWith('/v1/') ? estatico(req, res) : app.manejar(req, res)));
servidor.requestTimeout = 15000;
const puerto = Number(process.env.GSW_PUERTO) || 18900;
servidor.listen(puerto, '127.0.0.1', () => console.log(`GSW YourZone escuchando en 127.0.0.1:${puerto}`));
