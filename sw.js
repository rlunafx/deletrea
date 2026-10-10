// Deletrea Teclado Libre: guarda la app en el dispositivo para usarla sin internet.
// Al publicar cambios, subir también este archivo con otra VERSION.
var VERSION = "deletrea-teclado-libre-2026-09-16";
var ARCHIVOS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "icono-180.png",
  "icono-192.png",
  "icono-512.png",
  "fuentes/roboto-700.woff2"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(ARCHIVOS); }));
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (claves) {
      // solo las suyas: Deletrea Casa (casa/) guarda las propias en este mismo origen
      return Promise.all(claves.filter(function (k) { return k.indexOf("deletrea-teclado-libre-") === 0 && k !== VERSION; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var pedido = e.request;
  if (pedido.method !== "GET") return;
  if (pedido.mode === "navigate") {
    e.respondWith(
      fetch(pedido).then(function (resp) {
        var copia = resp.clone();
        caches.open(VERSION).then(function (c) { c.put("index.html", copia); });
        return resp;
      }).catch(function () { return caches.match("index.html"); })
    );
    return;
  }
  e.respondWith(caches.match(pedido).then(function (r) { return r || fetch(pedido); }));
});
