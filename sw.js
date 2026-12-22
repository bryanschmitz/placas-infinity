// Abre o app mesmo sem sinal na rua: rede primeiro, cópia guardada se falhar.
const CACHE = 'placas-v4';
const BASE = ['./', 'index.html', 'estilo.css', 'app.js', 'rota.js', 'sinc.js', 'busca.js', 'emo.js', 'logo.png', 'icone.png', 'manifest.webmanifest',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'https://unpkg.com/jszip@3.10.1/dist/jszip.min.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || /router\.project-osrm\.org|script\.google|photon\.komoot|tile\.googleapis|googleusercontent/.test(e.request.url)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok || r.type === 'opaque') { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || Response.error())));
});
