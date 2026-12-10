const CACHE_NAME = 'cuentasapp-offline-v4';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/models/BaseEntity.js',
  './js/models/Account.js',
  './js/models/Transaction.js',
  './js/models/Category.js',
  './js/models/FinancingPlan.js',
  './js/services/DatabaseService.js',
  './js/services/SecurityService.js',
  './js/services/BackupService.js',
  './js/services/FinancialAdvisor.js',
  './js/ui/BaseView.js',
  './js/ui/ChartRenderer.js',
  './js/ui/DashboardView.js',
  './js/ui/TransactionsView.js',
  './js/ui/AccountsView.js',
  './js/ui/PlansView.js',
  './js/ui/AdvisorView.js',
  './js/ui/SettingsView.js',
  './js/ui/ModalManager.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Estrategia Network-First: siempre trae la última versión si hay internet,
// y usa la caché local si el celular está sin conexión.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request, { ignoreSearch: true }).then((cached) => cached || caches.match('./index.html'))
      )
  );
});
