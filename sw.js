// Guarda la app en el iPhone para que funcione sin internet.
// Si cambias algún archivo, sube el número de versión.
const CACHE = "migym-v8";
const FILES = ["./", "index.html", "programs.js", "manifest.json", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "InstrumentSerif-Regular.ttf"];
// Si la red no contesta en este tiempo, abre la copia guardada (señal débil en el gym).
const TIMEOUT_MS = 2500;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function fromCache(req) {
  return caches.match(req, { ignoreSearch: true })
    .then(r => r || (req.mode === "navigate" ? caches.match("index.html").then(x => x || caches.match("./")) : undefined));
}

// Intenta la red para recibir actualizaciones, pero si tarda o no hay internet,
// usa la copia guardada en vez de dejar la pantalla cargando.
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || !req.url.startsWith(self.location.origin)) return;

  const network = fetch(req, { cache: "no-store" }).then(res => {
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
    }
    return res;
  });
  e.waitUntil(network.catch(() => {}));

  e.respondWith(new Promise(resolve => {
    let done = false;
    const finish = r => { if (!done && r) { done = true; resolve(r); } };
    const useCache = () => fromCache(req).then(r => {
      if (r) finish(r);
      else network.then(finish, () => finish(new Response("Sin conexión", { status: 503 })));
    });
    const timer = setTimeout(useCache, TIMEOUT_MS);
    network.then(res => {
      clearTimeout(timer);
      if (res.ok) finish(res);
      else fromCache(req).then(r => finish(r || res));
    }, () => { clearTimeout(timer); useCache(); });
  }));
});
