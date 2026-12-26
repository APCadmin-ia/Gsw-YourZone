// Service worker: funciona sin conexión y se actualiza solo.
// IMPORTANTE: subir VERSION en cada publicación para que los móviles descarguen la nueva versión.
const VERSION = 'v2.9.0';
const CACHE = 'gsw-yourzone-' + VERSION;
const ARCHIVOS = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest',
  'js/app.js', 'js/datos.js', 'js/agente.js', 'js/usuario.js', 'js/config.js', 'js/personal.js', 'js/tema.js',
  'js/ui.js', 'js/zonas.js', 'js/oficina.js', 'js/eventual.js', 'js/vista-oficina.js', 'js/vista-eventual.js', 'js/vista-bajas.js', 'js/bajas.js', 'js/convenio.js',
  'js/copia.js', 'js/excel.js', 'js/recorrido.js', 'js/ayuda.js', 'js/agente-personal.js', 'js/economico.js', 'js/nomina-pdf.js', 'js/vista-nomina.js', 'js/puestos.js', 'js/campos-economicos.js',
  'data/calendario_2027.json', 'data/convenio.json', 'data/economico.json', 'data/puestos.json',
  'img/logo_azul.png', 'img/logo_blanco.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  'docs/calendario_2027.jpg', 'docs/calendario_2027_vista.jpg', 'docs/calendario_relevos_2027.pdf', 'docs/convenio_vista.jpg', 'docs/convenio_colectivo_gsw_2024_2026.pdf',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Datos del calendario: primero red (para tener siempre la última versión), si no hay conexión, caché
  if (url.pathname.includes('/data/')) {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true })));
    return;
  }
  // Resto: caché primero, actualizando en segundo plano
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((cached) => {
    const red = fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); } return r; }).catch(() => cached);
    return cached || red;
  }));
});
