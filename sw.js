"use strict";
// Hebt die Oberfläche auf dem Gerät auf, damit die App ohne Netz startet. Der Server setzt die Fassung ein:
// Ändert sich eine Datei, ändert sich diese hier, und der Browser holt alles neu.
const WURZEL = new URL(registration.scope).pathname, FASSUNG = "93995ae29db3", LAGER = "huelle-" + FASSUNG;
const DATEIEN = [WURZEL, ...["app.css", "diagramm.js", "filter.js", "rechner.js", "daten.js", "app.js", "icon.svg", "manifest.json"].map(n => WURZEL + "static/" + n)];
addEventListener("install", e => e.waitUntil(caches.open(LAGER).then(l => l.addAll(DATEIEN.map(u => new Request(u, {cache: "reload"})))).then(() => skipWaiting())));
addEventListener("activate", e => e.waitUntil(caches.keys().then(alle => Promise.all(alle.filter(n => n.startsWith("huelle-") && n !== LAGER).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method === "GET" && u.origin === location.origin && DATEIEN.includes(u.pathname)) e.respondWith(caches.open(LAGER).then(l => l.match(u.pathname)).then(a => a || fetch(e.request)));
});
