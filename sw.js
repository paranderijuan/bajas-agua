/* Hace que la app abra sin señal.
   La página se busca primero en internet (para que siempre tengas la última versión)
   y, si no hay señal, se usa la copia guardada. El resto va directo de la copia. */
var CACHE = "ypoti-v3";

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(["./", "./index.html"]); })
      .then(function () { return self.skipWaiting(); })
      .catch(function () {})
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (ks) {
        return Promise.all(ks.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

/* Los avisos al celular. Llegan aunque la app esté cerrada. */
self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = {}; }
  var c = d.data || d.notification || d;
  var titulo = c.titulo || c.title || "Mantenimiento Ypoti";
  var texto = c.texto || c.body || "";
  e.waitUntil(self.registration.showNotification(titulo, {
    body: texto,
    icon: "./icono-192.png",
    badge: "./icono-192.png",
    tag: c.tag || "ypoti",
    renotify: true,
    data: { pantalla: c.pantalla || "" }
  }));
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var destino = "./?ir=" + encodeURIComponent((e.notification.data || {}).pantalla || "");
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (vs) {
      for (var i = 0; i < vs.length; i++) {
        if (vs[i].url.indexOf(self.registration.scope) === 0 && "focus" in vs[i]) {
          if (vs[i].navigate) { try { vs[i].navigate(destino); } catch (err) {} }
          return vs[i].focus();
        }
      }
      return self.clients.openWindow(destino);
    })
  );
});

function guardar(req, res) {
  var copia = res.clone();
  caches.open(CACHE).then(function (c) { c.put(req, copia); }).catch(function () {});
  return res;
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;

  // Nunca guardar las llamadas a la planilla
  if (req.url.indexOf("script.google.com") !== -1 ||
      req.url.indexOf("script.googleusercontent.com") !== -1) return;

  var esPagina = req.mode === "navigate" ||
                 (req.headers.get("accept") || "").indexOf("text/html") !== -1;

  if (esPagina) {
    e.respondWith(
      fetch(req).then(function (res) { return guardar(req, res); })
                .catch(function () {
                  return caches.match(req).then(function (hit) {
                    return hit || caches.match("./index.html");
                  });
                })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) { return guardar(req, res); })
                              .catch(function () { return hit; });
    })
  );
});
