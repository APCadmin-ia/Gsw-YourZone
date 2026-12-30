// Solo para la instalación de PRUEBA: el propio servidor entrega la app ya conectada a él, sin publicar nada.
// Sirve únicamente los archivos de la app (nunca el programa del servidor, las pruebas ni los datos).
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const PERMITIDO = /^(index\.html|sw\.js|manifest\.webmanifest|(css|js|data|img|icons|docs|vendor)\/[A-Za-z0-9_\-./]+)$/;
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.woff2': 'font/woff2',
};

function cambiar(texto, buscado, nuevo) {
  if (!buscado.test(texto)) throw new Error(`No se ha podido preparar la app de prueba (${buscado})`);
  return texto.replace(buscado, nuevo);
}

/** Los dos únicos archivos que se retocan al vuelo. `marca` distingue cada actualización de la prueba. */
export function preparar(ruta, texto, marca) {
  if (ruta === 'js/config.js') {
    // el servidor es la propia dirección, y no se envía nada a la hoja de Google de la app real
    texto = cambiar(texto, /URL_SERVIDOR = '[^']*'/, 'URL_SERVIDOR = globalThis.location?.origin');
    return cambiar(texto, /URL_REGISTRO = '[^']*'/, "URL_REGISTRO = ''");
  }
  if (ruta === 'sw.js') return cambiar(texto, /const VERSION = '([^']+)'/, `const VERSION = '$1-prueba-${marca}'`);
  return texto;
}

export function crearEstatico(raiz, marca = '', calendarios = null) {
  return async (req, res) => {
    const responder = (estado, cuerpo, tipo = 'text/plain; charset=utf-8') => {
      res.writeHead(estado, { 'Content-Type': tipo, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' });
      res.end(req.method === 'HEAD' ? '' : cuerpo);
    };
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return responder(405, 'No permitido');
      const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
      if (!PERMITIDO.test(ruta) || ruta.split('/').some((p) => !p || p.startsWith('.'))) return responder(404, 'No existe');
      // los calendarios publicados desde el panel mandan sobre los que vienen con la app
      const anio = /^data\/calendario_(\d{4})\.json$/.exec(ruta)?.[1];
      const publicado = anio && calendarios?.publicado(anio);
      if (publicado) return responder(200, publicado, TIPOS['.json']);
      if (ruta === 'data/indice.json' && calendarios) {
        const indice = JSON.parse(await readFile(join(raiz, ruta), 'utf8'));
        const anios = calendarios.anios();
        return responder(200, JSON.stringify({ ...indice, calendarios: anios }), TIPOS['.json']);
      }
      let cuerpo = await readFile(join(raiz, ruta));
      if (ruta === 'js/config.js' || ruta === 'sw.js') cuerpo = preparar(ruta, cuerpo.toString('utf8'), marca);
      return responder(200, cuerpo, TIPOS[extname(ruta)] || 'application/octet-stream');
    } catch (e) {
      if (e.code !== 'ENOENT' && e.code !== 'EISDIR' && !(e instanceof URIError)) console.error(e);
      return responder(404, 'No existe');
    }
  };
}
