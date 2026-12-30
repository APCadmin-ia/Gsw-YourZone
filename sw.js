// Service worker: funciona sin conexión y se actualiza solo.
// IMPORTANTE: subir VERSION en cada publicación para que los móviles descarguen la nueva versión.
const VERSION = 'v3.6.1';
const CACHE = 'gsw-yourzone-' + VERSION;
const ARCHIVOS = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest',
  'js/app.js', 'js/datos.js', 'js/agente.js', 'js/usuario.js', 'js/config.js', 'js/personal.js', 'js/tema.js',
  'js/ui.js', 'js/zonas.js', 'js/oficina.js', 'js/eventual.js', 'js/pdf.js', 'js/equipo.js', 'js/vista-equipo.js', 'js/vista-previa.js', 'js/informe.js', 'js/eventual-reglas.js', 'js/eventual-nomina.js', 'js/eventual-contratos.js', 'js/vista-oficina.js', 'js/vista-eventual.js', 'js/vista-bajas.js', 'js/bajas.js', 'js/convenio.js',
  'js/copia.js', 'js/excel.js', 'js/recorrido.js', 'js/ayuda.js', 'js/agente-personal.js', 'js/economico.js', 'js/nomina-pdf.js', 'js/vista-nomina.js', 'js/puestos.js', 'js/campos-economicos.js',
  'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs',
  'js/almacen.js', 'js/agente-datos.js', 'js/contactos.js', 'js/vista-contactos.js', 'js/admin.js', 'js/admin-datos.js', 'js/servidor.js', 'js/vista-conexion.js', 'js/solicitudes.js', 'js/asignaciones.js', 'js/vista-solicitudes.js', 'js/vista-panel.js', 'js/avisos.js', 'js/sugerencias.js', 'js/sugerencias-envio.js', 'js/vista-sugerencias.js',
  'data/calendario_2027.json', 'data/convenio.json', 'data/economico.json', 'data/puestos.json', 'data/indice.json', 'data/contactos.json', 'data/documentos.json',
  'img/logo_azul.png', 'img/logo_blanco.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  'docs/calendario_2027.jpg', 'docs/calendario_2027_vista.jpg', 'docs/calendario_relevos_2027.pdf', 'docs/convenio_vista.jpg', 'docs/convenio_colectivo_gsw_2024_2026.pdf',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(ARCHIVOS);
    // Calendarios y documentos publicados después: se guardan también para usarlos sin conexión
    const extra = async (lista, urls) => { try { const r = await fetch(lista, { cache: 'no-cache' }); await Promise.all(urls(await r.json()).map((u) => c.add(u).catch(() => {}))); } catch { /* sin red */ } };
    await extra('data/indice.json', (d) => d.calendarios.map((a) => `data/calendario_${a}.json`));
    await extra('data/documentos.json', (d) => d.documentos.map((x) => x.archivo));
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('gsw-yourzone-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Lo que se pide al servidor nunca se guarda (en la prueba vive en la misma dirección que la app)
  if (url.pathname.startsWith('/v1/')) return;
  // Datos del calendario: primero red (para tener siempre la última versión), si no hay conexión, caché
  if (url.pathname.includes('/data/')) {
    // Solo se guardan respuestas correctas; si el servidor falla, se usa lo guardado
    e.respondWith(fetch(e.request).then((r) => {
      if (!r.ok) return caches.match(e.request, { ignoreSearch: true }).then((g) => g || r);
      const c = r.clone(); e.waitUntil?.(caches.open(CACHE).then((x) => x.put(e.request, c))); return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
    return;
  }
  // Resto: caché primero, actualizando en segundo plano
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((cached) => {
    const red = fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); } return r; }).catch(() => cached);
    e.waitUntil?.(red.then(() => {}, () => {}));
    return cached || red;
  }));
});

// Avisos que llegan del servidor
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* aviso sin texto */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.titulo || 'GSW YourZone', { body: d.texto || '', icon: 'icons/icon-192.png', badge: 'icons/favicon-32.png', vibrate: [200, 100, 200] }),
    self.clients.matchAll({ type: 'window' }).then((cs) => cs.forEach((c) => c.postMessage('sincronizar'))),
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('./'))));
});
