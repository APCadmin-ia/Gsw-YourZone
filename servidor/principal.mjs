// Arranque. Escucha SOLO en la propia máquina: de fuera se llega por el túnel.
// Variables: GSW_BASE (archivo de datos), GSW_PUERTO, GSW_ORIGENES (direcciones de la app, separadas por comas).
import { createServer } from 'node:http';
import { abrirBase } from './base.mjs';
import { crearApp } from './app.mjs';

const app = crearApp({
  db: abrirBase(process.env.GSW_BASE || 'gsw.db'),
  origenes: (process.env.GSW_ORIGENES || 'https://apcadmin-ia.github.io').split(',').map((s) => s.trim()).filter(Boolean),
});
app.limpiar();
setInterval(() => app.limpiar(), 24 * 36e5).unref();
const servidor = createServer(app.manejar);
servidor.requestTimeout = 15000;
const puerto = Number(process.env.GSW_PUERTO) || 18900;
servidor.listen(puerto, '127.0.0.1', () => console.log(`GSW YourZone escuchando en 127.0.0.1:${puerto}`));
