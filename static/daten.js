"use strict";
// Läuft im Hintergrund: holt das Preispaket, hebt es auf dem Gerät auf und packt es aus, ohne die Seite zu bremsen.
importScripts("rechner.js");
// Ohne Server (boerse/seite.py) liegen die Pakete als einfache Dateien da, die Preise noch gepackt
const OFFEN = self.name === "offen", PAKET = new URL("../api/paket/", location).pathname, KOPF = PAKET + (OFFEN ? "kopf.json" : "kopf");
const adresse = n => PAKET + n + (OFFEN ? ".gz" : "");
let gezeigt = null, laeuft = null;

async function zeige(lager, text) {
  const kopf = JSON.parse(text);
  const teile = await Promise.all([kopf.alt, kopf.neu].map(async n => { const a = await lager.match(adresse(n)); return (OFFEN ? new Response(a.body.pipeThrough(new DecompressionStream("gzip"))) : a).arrayBuffer(); }));
  const felder = Rechner.lies(teile, kopf);
  postMessage({art: "daten", kopf: text, felder}, Object.values(felder).filter(f => ArrayBuffer.isView(f)).map(f => f.buffer));
  gezeigt = text;
}
async function pruefe(lager) {
  const a = await fetch(KOPF);
  if (!a.ok) return;
  const text = await a.text();
  if (text === gezeigt) return;
  const kopf = JSON.parse(text), noetig = [kopf.alt, kopf.neu].map(adresse);
  for (const u of noetig) if (!await lager.match(u)) {
    const teil = await fetch(u);
    if (!teil.ok) return; // gerade neu gepackt: beim nächsten Mal
    await lager.put(u, teil);
  }
  await lager.put(KOPF, new Response(text));
  await zeige(lager, text);
  for (const r of await lager.keys()) if (![KOPF, ...noetig].includes(new URL(r.url).pathname)) await lager.delete(r);
}
(async () => {
  let lager;
  try {
    lager = await caches.open(OFFEN ? "chartizard-preise" : "preise");
    const da = await lager.match(KOPF);
    if (da) await zeige(lager, await da.text()); else postMessage({art: "leer"});
  } catch { postMessage({art: "leer"}); }
  if (!lager) return postMessage({art: "fehlt"}); // ohne Ablage müsste jedes Öffnen alles neu laden, dann rechnet weiter der Server
  onmessage = () => { laeuft ??= pruefe(lager).catch(() => {}).finally(() => { laeuft = null; if (!gezeigt) postMessage({art: "fehlt"}); }); };
  onmessage();
})();
