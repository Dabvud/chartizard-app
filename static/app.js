"use strict";
const STANDARD = {gruppe: {g: [{}], zeit: "jahr", sort: "preis-ab", achse: "datum"}, markt: {zeit: "jahr"}, sealed: {art: "Booster", sort: "neu-ab"}, sammlung: {zeit: "jahr"}};
const SORTEN = {"preis-ab": "Teuerste", "preis-auf": "Günstigste", "veraenderung-ab": "Gewinner", "veraenderung-auf": "Verlierer", "note-ab": "Stärkste", "neu-ab": "Neueste", "name-auf": "Name"};
const ZEITEN = [["90", "90 T"], ["jahr", "1 J"], ["max", "Max"]];
let seite = "", z = {}, lauf = 0, liste = [], listeVon = null, GEMERKT = [], SAMMLUNG = {besitz: [], wunsch: []}, START = null, abgemeldet = false;

const JETZT = () => Date.parse(new Date().toISOString().slice(0, 10));
const geld = cent => zahl(cent / 100, cent < 1e4 ? 2 : 0) + " €";
const prozent = p => p == null ? "–" : (p > 0 ? "+" : p < 0 ? "−" : "") + zahl(Math.abs(p), Math.abs(p) < 10 ? 1 : 0) + " %";
const farbe = p => p == null || p === 0 ? "leise" : p > 0 ? "plus" : "minus";
const datum = ms => { const d = new Date(ms); return d.getUTCDate() + ". " + MONATE[d.getUTCMonth()] + " " + d.getUTCFullYear(); };
const kurzDatum = ms => { const d = new Date(ms); return d.getUTCDate() + ". " + MONATE[d.getUTCMonth()].slice(0, 3) + " " + d.getUTCFullYear(); };
const isoTag = ms => new Date(ms).toISOString().slice(0, 10);
const alterName = t => t < 3 ? "Am ersten Tag" : t < 60 ? "Nach " + t + " Tagen" : "Nach " + zahl(t / 30.4167) + " Monaten";
const bisasaldo = pfad => location.protocol + "//" + location.hostname + pfad;
const schmal = () => FENSTER.breite <= 800;
// iPad: dieselbe Abfrage wie in app.css
const TABLET = matchMedia("(pointer: coarse) and (min-width: 801px) and (min-height: 600px)");

const FORM = {analyse: '<path d="M4 4v16h16M8 15l4-5 3 3 5-7"/>', zurueck: '<path d="M15 5l-7 7 7 7"/>', mehr: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>', herz: '<path d="M12 20S4 15 4 9a4 4 0 0 1 8-1.5A4 4 0 0 1 20 9c0 6-8 11-8 11z"/>', plus: '<path d="M12 5v14M5 12h14"/>', kamera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>', filter: '<path d="M4 7h16M7 12h10M10 17h4"/>', lupe: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>', weg: '<path d="M7 7l10 10M17 7L7 17"/>', karten: '<rect x="9" y="3" width="11" height="15" rx="2"/><path d="M5.5 7L4 8.5V19a2 2 0 0 0 2 2h8"/>'};
const bildchen = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${FORM[n]}</svg>`;

/* Preise liegen auf dem Gerät und werden hier gerechnet. Bis sie da sind, antwortet der Server. */
// Die öffentliche Seite (boerse/seite.py) hat keinen Server: Jeder ist Gast, und alles wartet auf die Preise
const OFFEN = "offen" in document.documentElement.dataset;
const PUFFER = [];
let LOKAL = null, datenDa, arbeiter = null;
const datenKommen = new Promise(r => { datenDa = r; });
try {
  arbeiter = new Worker("static/daten.js", {name: OFFEN ? "offen" : ""});
  arbeiter.onerror = () => datenDa();
  arbeiter.onmessage = ({data}) => {
    if (data.art === "daten") {
      const erste = !LOKAL;
      LOKAL = Rechner.baue(JSON.parse(data.kopf), data.felder);
      if (gast()) { SAMMLUNG = gastSammlung(); GEMERKT = gastGemerkt(); }
      LOKAL.setzeSammlung(SAMMLUNG);
      // Der Server hat bis jetzt dasselbe geantwortet; neu zeichnen nur, wenn neue Preise ältere ablösen. Ausnahmen: „Ähnliche Karten“ und die Wunschliste nach Zeitpunkt kennt er nicht
      if (erste && z.k == null && seite !== "gemerkt") PUFFER.forEach(p => p.clear()); else nochmal();
    }
    if (!OFFEN || data.art !== "leer") datenDa();
    if (LOKAL) setTimeout(aufwaermen, 400);
  };
} catch { datenDa(); }
// Der erste Tipp soll so schnell sein wie jeder weitere: die Startkacheln in kleinen Häppchen vorrechnen
async function aufwaermen() {
  const pause = () => new Promise(r => setTimeout(r, 30));
  for (const {f} of START?.kacheln || []) {
    await pause(); (await ladeGruppe(f, "jahr", "datum")).euro.typisch;
    await pause(); LOKAL?.frage("karten", {f, sort: "preis"})?.karten.map(zeileHtml);
  }
  await pause(); ladeMarkt("jahr");
  // Einmal unsichtbar zeichnen, damit der Browser Schriften und Formen schon kennt
  await pause();
  const probe = document.createElement("div"), reihe = PROBE.map((w, i) => [JETZT() - (3 - i) * 100 * TAG, w]);
  probe.inert = true; probe.style.cssText = "position:fixed;top:0;left:-200vw;width:100vw;visibility:hidden";
  document.body.append(probe);
  kurvenTafel(probe, {oben: kopfLeiste().replace(/ id="\w+"/g, ""), name: "Probe", serien: [{name: "Probe", punkte: reihe}], von: reihe[0][0], bis: reihe[3][0], zeitText: "In 1 Jahr", unten: zeitHtml("jahr") + '<div class="chips"><button type="button">Alle</button></div>'});
  probe.getBoundingClientRect(); probe.remove();
}
const PROBE = [100, 123.4, 98.7, 156.05];
function nochmal() {
  PUFFER.forEach(p => p.clear()); listeVon = null;
  if (!abgemeldet && seite && !$("#fenster").open) zeige();
}
async function hole(pfad, werte = {}, extra) {
  if (!extra && !/^(paket|gespeichert|sammlung)/.test(pfad)) {
    if (!LOKAL) await datenKommen;
    const a = LOKAL?.frage(pfad, werte);
    if (a) return a;
    if (OFFEN) throw new Error("Die Preise konnten nicht geladen werden. Prüf deine Verbindung und öffne die App noch einmal.");
  }
  if (OFFEN && !pfad.startsWith("paket/")) return pfad === "sammlung" ? {gast: true} : [];
  const q = new URLSearchParams();
  for (const [k, w] of Object.entries(werte)) if (w != null) q.set(k, typeof w === "object" ? JSON.stringify(w) : w);
  const a = await fetch("api/" + pfad + (OFFEN ? ".json" : "") + (q.size ? "?" + q : ""), extra);
  if (a.status === 401) { zeigeAnmeldung(true); throw new Error("Nicht angemeldet"); }
  if (!a.ok) throw new Error((await a.json().catch(() => ({}))).detail?.toString() || "Der Server antwortet gerade nicht. Versuch es gleich noch einmal.");
  return a.status === 204 ? null : a.json();
}
/* Ohne Anmeldung geht alles außer Bisasaldo. Wunschliste und Gemerktes liegen dann nur auf diesem Gerät */
const gast = () => !!SAMMLUNG.gast;
function eigenes() { let e; try { e = JSON.parse(localStorage.getItem("chartizard-eigenes")); } catch { /* nichts da */ } return {wunsch: [], gemerkt: [], ...e}; }
function legeEigenes(neu) { try { localStorage.setItem("chartizard-eigenes", JSON.stringify({...eigenes(), ...neu})); } catch { throw new Error("Auf diesem Gerät lässt sich gerade nichts speichern."); } }
// wunsch: [Nummer hier, Nummer bei Cardmarket]. Die erste kann sich mit neuen Sets verschieben, die zweite nicht
const gastSammlung = () => { const {wunsch} = eigenes(); return {gast: true, besitz: [], wunsch: LOKAL ? LOKAL.nummern(wunsch.map(w => w[1])) : wunsch.map(w => w[0])}; };
// Ältere Einträge kennen nur die Nummer hier: solange sie noch stimmt, die von Cardmarket dazuschreiben (mit Anmeldung macht das der Server)
function gastGemerkt() {
  const {gemerkt} = eigenes(), alte = LOKAL ? gemerkt.filter(e => e.inhalt.k != null && !e.inhalt.p) : [];
  try {
    for (const e of alte) e.inhalt.p = [e.inhalt.k, ...(e.inhalt.v || [])].map(k => LOKAL.frage("karte/" + k).produkt);
    if (alte.length) legeEigenes({gemerkt});
  } catch { /* eine Karte gibt es nicht mehr oder der Speicher ist voll: bleibt, wie es war */ }
  return gemerkt;
}
// abgelaufen: Wer angemeldet war, soll nicht unbemerkt in der Ansicht ohne Bisasaldo landen
function zeigeAnmeldung(abgelaufen) {
  abgemeldet = true;
  if (abgelaufen) legeAb({konto: 1});
  $("#inhalt").innerHTML = `<div class="seite mitte"><img src="static/icon.svg" alt="" width="88" height="88"><h1>Chartizard</h1><form id="anmelden"><input class="feld" id="passwort" type="password" autocomplete="current-password" placeholder="Passwort von Bisasaldo" aria-label="Passwort von Bisasaldo" required><button class="knopf voll">Anmelden</button><p class="leise" role="alert"></p><button type="button" class="knopf" id="ohne">Ohne Anmeldung weiter</button></form></div>`;
  $("#ohne").onclick = () => { if (abgelaufen) legeAb({}); location.reload(); };
  $("#anmelden").onsubmit = async e => {
    e.preventDefault();
    const knopf = $("#anmelden button"), fehler = $("#anmelden p");
    knopf.disabled = true; fehler.textContent = "";
    try {
      const a = await fetch("api/anmelden", {method: "POST", headers: {"Content-Type": "application/json", "X-Boerse": "1"}, body: JSON.stringify({passwort: $("#passwort").value})});
      if (a.ok) return location.reload();
      fehler.textContent = (await a.json()).detail;
    } catch { fehler.textContent = "Keine Verbindung. Ist Tailscale an?"; }
    knopf.disabled = false;
  };
}
let meldeUhr;
function melde(text) { $("#meldung").textContent = text; clearTimeout(meldeUhr); meldeUhr = setTimeout(() => { $("#meldung").textContent = ""; }, 2500); }
const leer = text => `<p class="leer">${h(text)}</p>`;

// Merkt sich Antworten, damit Hin- und Herwechseln sofort geht
function gepuffert(rechne) {
  const puffer = new Map();
  PUFFER.push(puffer);
  return (...werte) => {
    const s = JSON.stringify(werte);
    if (!puffer.has(s)) {
      if (puffer.size > 60) puffer.delete(puffer.keys().next().value);
      const p = rechne(...werte);
      puffer.set(s, p); p.catch(() => puffer.delete(s));
    }
    return puffer.get(s);
  };
}
const ladeGruppe = gepuffert((f, zeit, achse) => hole("gruppe", {f, zeit, achse}));
const ladeKarte = gepuffert(id => hole("karte/" + id).then(k => typeof k.punkte[0]?.[0] === "string" ? {...k, punkte: k.punkte.map(([t, c]) => [Date.parse(t), c])} : k));
const ladeMarkt = gepuffert(zeit => hole("markt", {zeit}));
const ladeListe = (g, ab) => { const [sort, richtung] = z.sort.split("-"); return hole("karten", {f: g, zeit: z.zeit, sort, richtung, ab, mit_start: z.achse === "alter" ? 1 : 0, ...(z.sort === "note-ab" && z.risiko && {risiko: z.risiko})}); };
const letzter = werte => werte.findLast(w => w != null);
const gruppenWert = g => { const w = g.prozent.typisch.filter(x => x != null); return w.length > 1 ? w.at(-1) - 100 : null; };

/* ---------- Wege ---------- */
// An Handy und iPad scrollt nur der Inhalt neben der Leiste, am PC die ganze Seite
const rolle = () => schmal() || TABLET.matches ? $("#inhalt") : document.scrollingElement;
const adresse = (s, zustand) => "#" + s + (zustand && Object.keys(zustand).length ? "/" + encodeURIComponent(JSON.stringify(zustand)) : "");
// ersetzen: Umschalter sollen den Zurück-Knopf nicht vollmüllen
function gehe(s, zustand, ersetzen) {
  if (ersetzen) history.replaceState(history.state, "", adresse(s, zustand));
  else { history.replaceState({...history.state, y: rolle().scrollTop}, ""); schritt = (history.state?.n || 0) + 1; history.pushState({n: schritt, karte: zustand?.k != null, sealed: seite === "sealed"}, "", adresse(s, zustand)); }
  return zeige(!ersetzen);
}
function zurueck() {
  const {k, v, ...rest} = z;
  // Am iPad und aus einem Sealed-Produkt führt der Pfeil dorthin zurück, wo die Karte geöffnet wurde; aus der Liste daneben öffnet sie ohne neuen Schritt
  if (k != null && !schmal() && !(history.state?.karte && (TABLET.matches || history.state.sealed)) && !(v?.length && history.state?.n > 0)) gehe("gruppe", rest, true);
  else if (history.state?.n > 0) history.back();
  else if (seite === "sealed") gehe("sealed", {...z, p: undefined}, true);
  else if (k != null) gehe("gruppe", rest, true); else gehe("entdecken", null, true);
}
// Gespeichertes und Lesezeichen aus der ersten Fassung
function uebersetze(s, alt) {
  if (s === "gespeichert") return ["gemerkt", {}];
  if (s === "graphen") return ["gruppe", {achse: "alter", ...alt}];
  if (s !== "karten") return [s, alt];
  const {f, mit_start, ...rest} = alt;
  return f ? ["gruppe", {...rest, g: [f]}] : ["entdecken", {}];
}

/* ---------- Bausteine ---------- */
// Jeder Seitenwechsel baut die Bilder neu auf. Was nirgends mehr steht, wirft der Browser aus dem Speicher und holt es beim Zurückgehen neu: deshalb die letzten festhalten
const BILDER = new Map();
function behalte(adresse) {
  const b = BILDER.get(adresse) || Object.assign(new Image(), {src: adresse});
  BILDER.delete(adresse); BILDER.set(adresse, b);
  if (BILDER.size > 500) BILDER.delete(BILDER.keys().next().value);
}
document.addEventListener("load", e => { if (e.target.dataset?.bild !== undefined) behalte(e.target.src); }, true);
const ladeArt = adresse => BILDER.has(adresse) ? 'decoding="sync"' : 'loading="lazy"';
// Das kleine Bild liegt meist schon da und steht hinter dem großen, bis es geladen ist
const bildAdresse = (k, art) => h(/\.(png|jpe?g|webp)$/.test(k.bild) ? k.bild : k.bild + "/" + art + ".webp");
const bildHtml = (k, gross) => k.bild ? `<img src="${bildAdresse(k, gross ? "high" : "low")}" alt="" ${gross ? `style="background:url('${bildAdresse(k, "low")}') center/cover"` : ladeArt(bildAdresse(k, "low"))} data-bild>` : '<span class="ohneBild"></span>';
const zeitHtml = (an, k) => `<div class="zeit" role="group" aria-label="Zeitraum">${ZEITEN.map(([w, t]) => `<button type="button" data-zeit="${w}" aria-pressed="${w === an}">${t}</button>`).join("")}${k?.start > 0 ? `<button type="button" data-rel aria-pressed="${!!z.rel}">Ab Tag 1</button>` : ""}</div>`;
const einSet = f => f?.sets?.length === 1 && !f.serien;
const punktHtml = n => `<i class="punkt ${zeitpunkt(n)}"></i><span class="nurVorlesen">${ZEITPUNKT[zeitpunkt(n)]} </span>`;
const stufeHtml = k => k.zeitpunkt == null ? "" : seite === "neues" ? `${punktHtml(k.vorher)}<span class="pfeil">›</span>${punktHtml(k.zeitpunkt)}` : (z.sort === "note-ab" ? punktHtml(k.zeitpunkt) : "") + (z.sort === "note-ab" || seite === "gemerkt" ? `<b class="frisch">${chance(k.zeitpunkt, k.vorher)} %</b>` : "") + ((z.sort === "note-ab" || seite === "gemerkt") && frisch(k.zeitpunkt, k.vorher) ? '<b class="frisch">neu</b>' : "");
// Preisgrenze nur auf der Wunschliste (Seite „Gemerkt“ und Gruppe „Wunschliste“)
const grenzeHtml = k => k.wunsch && k.angebot > 0 && (seite === "gemerkt" || z.g?.[z.a || 0]?.besitz === "wunsch") ? `<small>Guter Preis bis ${unterPreis(k.angebot)}</small>` : "";
const plusGeld = c => (c > 0 ? "+" : c < 0 ? "−" : "") + geld(Math.abs(c));
const zeileHtml = (k, nurNummer) => { const v = k.veraenderung ?? k.seit?.[0]; return `<li><button type="button" class="zeile" data-karte="${k.id}" data-set="${h(k.set)}">${bildHtml(k, TABLET.matches && typeof nurNummer === "number" && ["entdecken", "markt"].includes(seite))}<span class="name">${h(k.name)}<small>${stufeHtml(k)}${h(nurNummer === true ? seltenName(k.seltenheit) + " " + k.nummer : nurNummer === "beides" ? `${k.setname}, ${seltenName(k.seltenheit)} ${k.nummer}` : k.setname + " " + k.nummer)}${k.besitz ? " ✓" : ""}</small>${grenzeHtml(k)}</span><span class="mini ${farbe(v)}">${miniKurve(k.mini)}</span><span class="wert">${k.preis == null ? "–" : geld(k.preis)}<small class="${farbe(k.plus ?? v)}">${k.plus != null ? plusGeld(k.plus) : v == null ? "" : prozent(v)}</small>${k.veraenderung == null && k.seit ? `<small class="leise">seit ${MONATE[new Date(k.seit[1]).getUTCMonth()].slice(0, 3)}</small>` : ""}</span></button></li>`; };
const suchKnopf = text => `<button type="button" class="such" id="suchen">${bildchen("lupe")}${text}</button>`;

/* Kopf und Kurve gehören zusammen: Beim Drüberfahren zeigt der Kopf den Wert an der Stelle.
   punkte: [x, wert, cent]; wert = Cent (geld) oder Index mit Start 100 */
const LEISTEN = [".chips.mit", ".matches"];
function kurvenTafel(ziel, {oben = "", name, unter = "", note = "", links = "", zeichen = "", ereignisse, urteil, strich, serien, neben = [], von, bis, alter, inGeld, zeitText, unten = ""}) {
  const viele = serien.length > 1, da = serien.some(s => s.punkte.length);
  const aenderung = (s, p) => inGeld ? (p[1] / s.punkte[0][1] - 1) * 100 : p[1] - 100;
  if (!viele && da) serien[0].farbe = aenderung(serien[0], serien[0].punkte.at(-1)) < 0 ? "#ff5a5f" : "#30d17c";
  // Beim Antippen wird neu gezeichnet: Gewischte Leisten bleiben stehen, solange es dieselbe Karte ist
  const gewischt = ziel.dataset.karte === String(z.k) ? LEISTEN.map(l => $(l, ziel)?.scrollLeft || 0) : [];
  ziel.dataset.karte = z.k;
  ziel.innerHTML = `${oben}<div class="titel"><h1>${h(name)}</h1>${unter}${da ? viele ? '<p class="wann"></p>' : `<div class="preisZeile"><div class="gross"></div>${zeichen}</div><p class="wann"></p>` : ""}${note}</div>${links}
    ${viele ? `<div class="werte">${serien.map((s, i) => `<div class="reihe"><button type="button" class="wahl" data-wahl="${i}" ${s.gewaehlt ? 'aria-current="true"' : ""}><i style="background:${s.farbe}"></i><span>${h(s.name)}</span><span class="stand"></span></button><button type="button" class="weg" data-weg="${i}" aria-label="${h(s.name)} entfernen">${bildchen("weg")}</button></div>`).join("")}</div>` : ""}
    ${neben.some(s => !s.stumm) ? `<p class="neben">${neben.filter(s => !s.stumm).map(s => `<span><i style="border-color:${s.farbe}"></i>${h(s.name)}</span>`).join("")}</p>` : ""}
    ${da && urteil ? '<p class="urteil"></p>' : ""}${da ? `<div class="kurve"></div>${ereignisse?.length ? '<p class="ereignis">Tippe auf einen Punkt</p>' : ""}` : leer(alter ? "Zu wenige Karten mit Preisen ab dem ersten Tag." : "Keine Preise in diesem Zeitraum.")}${unten}`;
  gewischt.forEach((x, i) => { const l = $(LEISTEN[i], ziel); if (l) l.scrollLeft = x; });
  if (!da) return;
  const euroWeg = p => `100 € → ${zahl(p[1])} €`;
  const lies = (x, treffer, ereignis) => {
    if (ereignis) $(".ereignis", ziel).innerHTML = `${ereignis.monat ? datum(ereignis.x).replace(/^1\. /, "") : datum(ereignis.x)}<b>${h(ereignis.titel)}</b>`;
    if (urteil) $(".urteil", ziel).innerHTML = urteil(x, treffer);
    const wann = x == null ? zeitText : alter ? alterName(x) : datum(x);
    if (viele) {
      $(".wann", ziel).textContent = wann;
      $$(".stand", ziel).forEach((feld, i) => {
        const s = serien[i], p = treffer ? treffer[i] : s.punkte.at(-1);
        if (!p) { feld.innerHTML = '<b class="leise">–</b>'; return; }
        const a = aenderung(s, p);
        feld.innerHTML = `<b class="${farbe(a)}">${prozent(a)}</b><small>${p[2] != null ? geld(p[2]) : inGeld ? geld(p[1]) : euroWeg(p)}</small>${s.seit ? `<small>${s.seit}</small>` : ""}`;
      });
    } else {
      const s = serien[0], p = treffer ? treffer[0] : s.punkte.at(-1), a = aenderung(s, p);
      if (alter && inGeld && x > p[0] + 14) { $(".gross", ziel).textContent = "–"; $(".wann", ziel).textContent = wann; return; } // so alt ist die Karte noch nicht
      $(".gross", ziel).className = "gross " + (inGeld ? "" : farbe(a));
      $(".gross", ziel).textContent = inGeld ? geld(p[1]) : prozent(a);
      $(".wann", ziel).innerHTML = inGeld ? `<b class="${farbe(a)}">${prozent(a)}</b> ${h(wann.replace(/^(In|Seit|Nach|Am) /, w => w.toLowerCase()))}` : `${h(wann)}: ${euroWeg(p)}`;
    }
  };
  lies(null);
  const alle = [...serien.map(s => ({...s, flaeche: !viele && !s.band})), ...neben.map(s => ({...s, gestrichelt: true}))];
  zeichneDiagramm($(".kurve", ziel), {serien: alle, von, bis, hoehe: schmal() && z.k != null ? Math.max(200, Math.min(270, FENSTER.hoehe - 600)) - (urteil ? 49 : 0) : TABLET.matches ? Math.round(Math.min(FENSTER.breite, FENSTER.hoehe) * (z.g && z.k == null ? .48 : .42)) : 440, // damit „Vergleichen mit“ noch auf den Bildschirm passt
     linieBei: inGeld ? null : 100, strich, ereignisse, marken: b => alter ? alterMarken(bis, b) : zeitMarken(von, bis, b),
    achsText: w => inGeld ? zahl(w / 100, w % 100 ? 2 : 0) + " €" : w === 100 ? "Start" : prozent(w - 100).replace(",0", ""), beschreibung: h(name + ", " + zeitText), beiZeiger: lies});
}
const kopfLeiste = () => `<div class="leisteOben"><button type="button" class="rund" id="zurueck" aria-label="Zurück">${bildchen("zurueck")}</button><span></span>${einzeln() && !gast() && !SAMMLUNG.kauf?.[z.k] ? `<button type="button" class="knopf" id="gekauft">${SAMMLUNG.besitz.includes(z.k) ? "Kaufpreis" : "Gekauft"}</button>` : ""}<button type="button" class="rund" id="herz" aria-label="${einzeln() ? "Auf die Wunschliste" : "Merken"}" aria-pressed="${istGemerkt()}">${bildchen("herz")}</button><button type="button" class="rund" id="mehr" aria-label="Mehr">${bildchen("mehr")}</button></div>`;
// Cardmarket kennt die Produktnummer, eBay nur eine Suche: Name und Nummer wie auf der Karte
const ladenLinks = k => `<p class="laeden">${k.produkt ? `<a href="https://www.cardmarket.com/de/Pokemon/Products?idProduct=${+k.produkt}" target="_blank" rel="noopener">${bildchen("karten")}Cardmarket</a>` : ""}<a href="https://www.ebay.de/sch/i.html?_nkw=${h(encodeURIComponent(k.name + " " + k.nummer))}&amp;LH_PrefLoc=1" target="_blank" rel="noopener" aria-label="eBay"><b class="ebay" aria-hidden="true"><i>e</i><i>b</i><i>a</i><i>y</i></b></a>${k.tcgdex_id && !gast() ? `<a href="${h(bisasaldo("/static/katalog.html?karte=" + encodeURIComponent(k.tcgdex_id)))}" target="_blank" rel="noopener">Bisasaldo</a>` : ""}</p>`;
/* Zeitpunkt-Note (boerse/note.py). Die Note ist ein Rang, der beste hat immer 100. Gezeigt wird deshalb, wie viele Karten mit diesem Rang früher wirklich besser liefen (docs/studien/skala.md) */
const ZEITPUNKT = {gut: "Eher stärker", mittel: "Wie üblich", schlecht: "Eher schwächer"};
const TREFFER = [[0, 31], [5, 33], [10, 39], [20, 44], [50, 48], [70, 53], [85, 56], [90, 62], [95, 67], [98, 75], [100, 82]];
const roheChance = n => { const i = Math.max(1, TREFFER.findIndex(t => t[0] >= n)), [a, b] = [TREFFER[i - 1], TREFFER[i]]; return Math.round(a[1] + (b[1] - a[1]) * (n - a[0]) / (b[0] - a[0])); };
// Grün erst ab 88: traf früher gut 4 Punkte öfter als ab 80. Dieselbe Grenze steht in rechner.js und in Bisasaldo (api.js)
const zeitpunkt = n => n >= 88 ? "gut" : n <= 20 ? "schlecht" : "mittel";
// Vor 4 Wochen noch unter 80: traf früher nur 53 bis 56 %, egal wie hoch der Rang war
const chance = (n, vorher) => n >= 80 && vorher != null && vorher < 80 ? Math.min(56, roheChance(n)) : roheChance(n);
const frisch = (jetzt, vorher) => jetzt != null && vorher != null && zeitpunkt(jetzt) !== "mittel" && zeitpunkt(jetzt) !== zeitpunkt(vorher);
// Wenige Vergleichskarten: Bei „gut“ war die Anzeige früher trotzdem nicht schlechter (docs/studien/zeitpunkt_rueckblick.md)
const unsicher = ([alles, , , match]) => match < 50 && alles < 80;
/* Neben der Note, täglich neu aus boerse/kaufhilfe.py: Wie sicher ist der Preis, ab wann ist ein Angebot gut, wie oft stürzten solche Karten ab? */
const PREISSTUFE = [["sicher", "Weicht meist nur um etwa 7 % von dem ab, was wirklich bezahlt wird."], ["ungefähr", "Weicht meist um etwa 13 % von dem ab, was wirklich bezahlt wird."], ["wackelt", "Es gibt wenige oder sehr verschiedene Verkäufe. Der Preis liegt oft 30 % oder mehr daneben."]], WACKELT = 2;
const RISIKO = [["ruhig", "1 bis 5"], ["normal", "6 bis 18"], ["riskant", "15 bis 40"]];
const angabe = (name, wert, text, art = "") => `<details class="angabe"><summary><span>${name}</span><b class="${art}">${wert}</b></summary><p class="erklaert">${text}</p></details>`;
const unterPreis = cent => cent < 1000 ? geld(cent) : zahl(Math.floor(cent / 100)) + " €";
const angaben = k => [k.angebot > 0 && ["Guter Preis", () => angabe("Guter Preis", "bis " + unterPreis(k.angebot), "Vergleich mit den letzten Verkäufen: Nur etwa jeder fünfte war so günstig. Gilt für gut erhaltene Karten, ohne Porto. Ob der Preis steigt, sagt das nicht.")],
  k.risiko >= 0 && ["Risiko", () => angabe("Risiko", RISIKO[k.risiko][0], `Von 100 solchen Karten fielen je nach Jahr ${RISIKO[k.risiko][1]} im Jahr danach um mehr als 30 %.`, k.risiko === 2 ? "minus" : "")],
  k.preisstufe != null && k.preis != null && ["Preis", () => angabe("Preis", PREISSTUFE[k.preisstufe][0], PREISSTUFE[k.preisstufe][1], k.preisstufe === WACKELT ? "minus" : "")]].filter(Boolean);
const angabenName = k => angaben(k).map(a => a[0]).filter((n, _, alle) => n !== "Preis" || alle.length === 1).join(" & ");
const noteHtml = k => k.note ? `<button type="button" class="note ${zeitpunkt(k.note[0])}" id="note">${ZEITPUNKT[zeitpunkt(k.note[0])]}${frisch(k.note[0], k.vorher) ? "<small>neu</small>" : ""}${unsicher(k.note) ? "<small>unsicher</small>" : ""}</button>` : angabenName(k) ? `<button type="button" class="note ohne" id="note">${angabenName(k)} ›</button>` : "";
const wackeltHtml = k => k.preisstufe === WACKELT ? '<button type="button" class="wackelt" data-info="wackelt" aria-label="Der Preis wackelt">?</button>' : "";
// Je Grund: gut, mittel oder schlecht gegenüber Karten gleicher Seltenheit und ähnlichen Alters
const zeichen = w => w >= 60 ? "gut" : w <= 40 ? "schlecht" : "mittel";
const AEHNLICHE = {gut: "Ähnliche Karten liefen besser", mittel: "Ähnliche Karten liefen wie üblich", schlecht: "Ähnliche Karten liefen schlechter"};
const STAERKE = {gut: ["Der Preis ist stärker als üblich", " Solche Karten liefen früher öfter gut weiter."], mittel: ["Der Preis ist etwa wie üblich", ""], schlecht: ["Der Preis ist schwächer als üblich", " Gefallen heißt nicht günstig: Solche Karten blieben früher öfter schwach."]};
// Sieben Balken: die 40 Vergleichskarten nach ihrem Jahr danach, links vom Strich schlechter als hier üblich (BALKEN in note.py)
const BALKENSTUFEN = ["−50 %", "−25 %", "0 %", "+25 %", "+50 %", "+100 %"];
const verteilungHtml = je => { const hoch = Math.max(...je), besser = je.slice(3).reduce((a, b) => a + b, 0); return `<p>Früher liefen <b>${besser} von 40</b> besser als üblich</p><div class="verteilung" role="img" aria-label="${je.map((w, i) => `${w} Karten ${BALKENSTUFEN[i - 1] ? "ab " + BALKENSTUFEN[i - 1] : "unter " + BALKENSTUFEN[0]}`).join(", ")}">${je.map(w => `<i style="height:${w / hoch * 100}%">${w ? `<b>${w}</b>` : ""}</i>`).join("")}</div><p class="skala" aria-hidden="true">${BALKENSTUFEN.map((s, i) => `<span style="left:${(i + 1) / 7 * 100}%">${s}</span>`).join("")}</p><p class="leise skalaText">Karten je Stufe, 0 % = üblich für solche Karten</p>`; };
async function zeigeNote(anker) {
  const k = await ladeKarte(z.k), {note, vorher, gruende} = k;
  const reihen = angaben(k).map(a => a[1]()).join("");
  let titel = "Zum Preis", oben = "", unten = "";
  if (note) {
    const [alles, aehnlich, trend, match] = note, s = zeitpunkt(alles), wert = chance(alles, vorher), [a, b] = [zeichen(aehnlich), zeichen(trend)], [, , tr, trUeblich, je, passend] = gruende || [];
    const ganz = p => (p > 0 ? "+" : p < 0 ? "−" : "") + Math.abs(p) + " %";
    const balken = (...zeilen) => { const weite = Math.max(10, ...zeilen.map(r => Math.abs(r[1]))); return zeilen.map(([name, w]) => `<p class="balken"><span>${name}</span><i><b class="${w < 0 ? "runter" : ""}" style="width:${Math.abs(w) / weite * 50}%"></b></i><strong>${ganz(w)}</strong></p>`).join(""); };
    const grund = (art, name, inhalt) => `<details class="angabe"><summary><span class="note ${art}">${name}</span></summary><div class="grund">${inhalt}</div></details>`;
    titel = ZEITPUNKT[s];
    oben = `<div class="chance ${s}" role="img" aria-label="${wert} von 100"><i style="width:${wert}%"></i><b style="left:${wert}%">${wert} %</b><small>Zufall</small></div>
      <p class="leise klarText">${wert} von 100 Karten mit solchen Werten liefen im Jahr danach besser als andere.${s === "gut" ? " Teurer wurden bisher je nach Markt 15 bis 75 von 100." : ""}${frisch(alles, vorher) ? " Noch frisch: Vor 4 Wochen war es anders." : ""}${unsicher(note) ? " Unsicher: Es gibt kaum ähnliche Karten." : ""}</p>${k.boden ? '<p class="boden">Liegt am Boden. Ähnliche Karten wurden danach kaum teurer.</p>' : ""}`;
    unten = `${gruende ? `<h3>Warum?</h3><div class="angaben">${grund(a, AEHNLICHE[a], (je?.length === 7 ? verteilungHtml(je) : "") + (passend < 10 ? '<p class="minus">Wenige passende Vergleiche</p>' : "") + '<p class="leise">Die 40 ähnlichsten Karten, die schon ein Jahr weiter sind.</p>')}
      ${grund(b, STAERKE[b][0], balken(["Diese Karte", tr], ["Sonst üblich", trUeblich]) + `<p class="leise">Abstand zur Mitte des letzten Jahres, ohne die Bewegung des Markts.${STAERKE[b][1]}</p>`)}</div>` : ""}
      <details><summary>Wie wird gerechnet?</summary><p class="erklaert">${match === 0 ? "Im selben Alter gibt es zu wenige Vergleiche. Deshalb zählen hier ähnliche Karten jeden Alters und der Preis gegen die eigene Jahresmitte. Das reicht nur für eine Warnung: „Eher stärker“ ließ sich so nicht belegen. Geprüft an alten Preisen, nicht garantiert." : `Beide Gründe zählen gleich viel. Zusammen steht die Karte besser da als ${alles} % der anderen. Ab 88 % ist sie grün, bis 20 % rot. „Üblich“ ist die Mitte aller Karten gleicher Seltenheit und ähnlichen Alters. Risiko und Angebot zählen nicht mit. Geprüft an alten Preisen, nicht garantiert. Fällt der ganze Markt, fallen meist auch gute Karten.`}</p></details>`;
  }
  const d = fenster(anker, `<h2 id="fensterTitel">${titel}</h2><div class="auswahl">${oben}${reihen ? `<div class="angaben">${reihen}</div>` : ""}${unten}</div>`, "einschaetzung");
  d.onclick = e => { if (e.target === d) d.close(); };
  d.onclose = d.oncancel = d.oninput = d.onkeydown = null;
}
// Bei Karten mit mehreren Pokémon zählt das beliebteste
function beliebtHtml(dexe) {
  const p = AUSWAHL.pokemon.filter(x => x.rang && dexe?.includes(x.dex)).sort((a, b) => a.rang - b.rang)[0];
  return p ? `<button type="button" data-beliebt="${p.dex}">Beliebt #${zahl(p.rang)}</button>` : "";
}
const INFO = {
  alter: ["Ab Erscheinen", "Der Graph beginnt am ersten Verkaufstag statt an einem festen Datum. So lassen sich alte und neue Karten im selben Alter vergleichen."],
  wackelt: ["Der Preis wackelt", PREISSTUFE[WACKELT][1]],
  preis: ["Letzter Preis", "Seitdem kam kein neuer Preis von Cardmarket. Der heutige kann deutlich anders sein."],
};
function zeigeInfo(anker, [name, text]) {
  const d = fenster(anker, `<h2 id="fensterTitel">${name}</h2><p class="erklaert">${text}</p>`);
  d.onclick = e => { if (e.target === d) d.close(); };
  d.onclose = d.oncancel = d.oninput = d.onkeydown = null;
}
const vergleichKnopf = (zeigen, voll = "") => zeigen ? `<button type="button" class="knopf gleich ${voll}" id="vergleichen">${bildchen("plus")}Vergleichen</button>` : "";
const zeitSatz = {90: "In 90 Tagen", jahr: "In 1 Jahr"};
// Gibt es die Karten noch nicht so lange, steht da, seit wann. undefined = der Zeitraum ist voll
const spaeterStart = (zeit, erster, bis) => zeitSatz[zeit] && erster > bis - ((zeit === "90" ? 90 : 365) - 31) * TAG ? "seit " + kurzDatum(erster) : undefined;

/* Womit sich eine Karte mit einem Tipp vergleichen lässt. z.m merkt sich die Art, nicht die Gruppe: So gilt sie auch für die nächste Karte */
const serieVon = kuerzel => AUSWAHL.serien.find(s => s.sets.some(x => x.kuerzel === kuerzel))?.serie;
// Aussortierte Vergleichskarten je Karte, über die Cardmarket-Nummer: Die bleibt gleich, wenn die Datenbank neu gebaut wird
let OHNE = {};
try { OHNE = JSON.parse(localStorage.getItem("kartenboerse-ohne")) || {}; } catch { /* nichts aussortiert */ }
function sortiereAus(produkt, neu) {
  if (neu.length) OHNE[produkt] = neu; else delete OHNE[produkt];
  try { localStorage.setItem("kartenboerse-ohne", JSON.stringify(OHNE)); } catch { /* gilt dann nur bis zum Schließen */ }
  zeige();
}
// Beliebige Karten kommen auf etwa 30, ab 60 passt es sehr gut
const matchWort = m => m >= 60 ? "sehr ähnlich" : m >= 37 ? "ähnlich" : "kaum ähnlich";
const matchHtml = (k, mit) => mit?.karten ? `<h2 class="mitTitel">${mit.karten[0].match < 37 ? "Nichts wirklich Vergleichbares, am nächsten:" : "Ähnlichste Karten"}${OHNE[k.produkt] ? ` <button type="button" class="klein" data-zurueckholen="${k.produkt}">${OHNE[k.produkt].length} zurückholen</button>` : ""}</h2>${k.rueckblick && k.vjahr != null ? `<p class="rueckblick">Vor 1 Jahr erwartet: ${prozent(k.rueckblick[0])} bis ${prozent(k.rueckblick[2])}, wirklich <b>${prozent(k.vjahr)}</b></p>` : ""}<ul class="matches">${mit.karten.map(x => `<li><button type="button" data-karte="${x.id}" data-set="${h(x.set)}" aria-label="${h(x.name + ", " + x.setname)}, ${matchWort(x.match)}">${bildHtml(x)}<b>${matchWort(x.match)}</b><small>${h(x.name)}</small></button><button type="button" class="raus" data-raus="${x.produkt}" data-von="${k.produkt}" aria-label="${h(x.name)} passt nicht">${bildchen("weg")}</button></li>`).join("")}</ul>` : "";
// Zusammengehörende Karten. „Gesamtbild“ nur, wo die Teile wirklich ein Bild ergeben
const passtHtml = k => { const teil = x => `data-karte="${x.id}" data-set="${h(x.set)}"`, ganz = (k.passt || []).filter(g => g.bild), rest = (k.passt || []).filter(g => !g.bild).flatMap(g => g.karten).filter(x => x.id !== k.id);
  return ganz.map(g => `<h2 class="mitTitel">Gesamtbild</h2><div class="gesamtbild ${g.bild}">${g.karten.map(x => `<button type="button" ${teil(x)} aria-label="${h(x.name)}">${bildHtml(x)}</button>`).join("")}</div>`).join("") + (rest.length ? `<h2 class="mitTitel">Passt zu diesen Karten</h2><ul class="matches">${rest.map(x => `<li><button type="button" ${teil(x)}>${bildHtml(x)}<small>${h(x.name)}</small></button></li>`).join("")}</ul>` : ""); };
async function vergleiche(k) {
  const {ids, karten} = await hole("aehnlich", {id: k.id, ohne: OHNE[k.produkt]}).catch(() => ({ids: []})), serie = serieVon(k.set);
  return [ids.length && ["aehnlich", "Ähnliche Karten", {ids}, karten], serie && ["aera", null, {serien: [serie], seltenheit: [k.seltenheit]}], ["set", k.setname, {sets: [k.set]}],
    k.dexe[0] && ["pokemon", null, {dex: [k.dexe[0]]}], ["markt", "Markt", {}], z.m && typeof z.m === "object" && ["eigen", null, z.m]].filter(Boolean).map(([art, name, f, karten]) => ({art, f, karten, name: name || titel(f)}));
}

/* ---------- Entdecken ---------- */
function seiteEntdecken() {
  $("#inhalt").innerHTML = `<div class="seite">${suchKnopf("Pokémon, Set oder Karte")}<div class="kacheln4">${START.kacheln.map((k, i) => `<button type="button" class="kachel" data-kachel="${i}">${bildHtml(k, true)}<span class="text">${h(titel(k.f))}<b class="${farbe(k.wert)}">${k.wert == null ? "" : prozent(k.wert)}</b></span></button>`).join("")}</div><div class="rang"><button type="button" class="knopf" id="rangliste"><i class="punkt gut"></i>Stärkste Karten</button><button type="button" class="knopf" data-seite="neues">Geändert</button><button type="button" class="knopf" data-seite="beliebt">Beliebt</button></div><h2>Steigt gerade <small>4 Wochen</small></h2><ul class="liste zweiSpalten">${START.auf.map(zeileHtml).join("") || leer("Gerade nichts.")}</ul></div>`;
}

/* ---------- Gruppe und Karte ---------- */
async function seiteGruppe(n) {
  const ziel = $("#inhalt"), karte = z.k != null;
  if (!$("#tafel")) {
    ziel.innerHTML = `<div class="zwei"><section id="tafel" aria-label="Preisverlauf"></section><section class="listenteil" aria-label="Karten"><div class="nurPc">${suchKnopf("Pokémon, Set oder Karte")}</div><div class="listenLeiste"><button type="button" class="rund" data-zurueck aria-label="Zurück">${bildchen("zurueck")}</button><div class="chips"></div></div><div class="listenkopf"><span id="anzahl"></span><select id="sorte" aria-label="Sortierung">${Object.entries(SORTEN).map(([w, t]) => `<option value="${w}">${t}</option>`).join("")}</select></div><ul class="liste"></ul><button type="button" class="mehrLaden" hidden>Mehr</button></section></div>`;
    listeVon = null;
    // Ist der Graph weggescrollt, bekommt die Leiste über der Liste den Zurück-Pfeil
    const teil = $(".listenteil");
    new IntersectionObserver(([e]) => teil.classList.toggle("oben", !e.isIntersecting), {root: ziel, rootMargin: "-2px 0px 0px"}).observe($("#tafel"));
  }
  $(".zwei").classList.toggle("mitKarte", karte);
  $("#tafel").classList.add("laedt");
  const schluessel = JSON.stringify([z.g[z.a], z.sort, z.zeit, z.achse === "alter", z.risiko]);
  await Promise.all([(karte ? zeigeKarte(n) : zeigeGruppe(n)).catch(e => { if (n === lauf) $("#tafel").innerHTML = kopfLeiste() + leer(e.message); }).finally(() => { if (n === lauf) $("#tafel")?.classList.remove("laedt"); }),
    schluessel === listeVon || karte && schmal() ? null : zeigeListe(n, schluessel)]);
  if (n === lauf) markiere();
}
let offen = null;
function markiere() {
  $$(".listenteil .zeile").forEach(k => z.k != null && k.dataset.karte === String(z.k) ? k.setAttribute("aria-current", "true") : k.removeAttribute("aria-current"));
  // Hochkant wird das Album mit offener Karte zum Streifen und danach wieder zum Raster: Die Karte bleibt in beiden im Blick
  if (TABLET.matches) $(`.listenteil [data-karte="${z.k ?? offen}"]`)?.scrollIntoView({block: "nearest", inline: "center"});
  offen = z.k;
}
matchMedia("(orientation: portrait)").addEventListener("change", markiere);
let restListe = null; // hängt die Zeilen unterhalb des Bildschirms an, sobald das erste Bild steht
async function zeigeListe(n, schluessel) {
  const f = z.g[z.a], feld = $(".listenteil .liste");
  $("#sorte").value = z.sort;
  let a;
  try { a = await ladeListe(f, 0); } catch (e) { if (n === lauf) feld.innerHTML = leer(e.message); return; }
  if (n !== lauf) return;
  liste = a.karten; listeVon = schluessel;
  const selten = f.seltenheit || [], arten = [...new Set([...a.seltenheiten, ...selten])];
  const rest = aktiv(f).filter(b => !["dex", "sets", "seltenheit"].includes(b.art));
  $(".listenteil .chips").innerHTML = `<button type="button" id="filtern" aria-label="Filter">${bildchen("filter")}</button>` +
    (z.sort === "note-ab" ? RISIKO.map(([name], i) => `<button type="button" data-risiko="${i}" aria-pressed="${!!z.risiko?.includes(i)}">${name[0].toUpperCase() + name.slice(1)}</button>`).join("") : "") +
    rest.map(b => `<button type="button" class="an" data-ohne="${b.art}" aria-label="${h(b.text(f))} entfernen">${h(b.text(f))} ×</button>`).join("") +
    (arten.length > 1 ? `<button type="button" data-selten="" aria-pressed="${!selten.length}">Alle</button>` + arten.map(s => `<button type="button" data-selten="${h(s)}" aria-pressed="${selten.includes(s)}">${h(seltenName(s))}</button>`).join("") : "");
  $("#anzahl").textContent = (z.g.length > 1 ? titel(f) + ": " : "") + (a.gesamt === 1 ? "1 Karte" : zahl(a.gesamt) + " Karten");
  if (f.form?.length === 1) $("#anzahl").insertAdjacentHTML("beforeend", `<small>${FORMEN[f.form[0]]?.[1] || ""}</small>`);
  const zeilen = l => l.map(k => zeileHtml(k, einSet(f))).join(""), sichtbar = schmal() ? 5 : Math.ceil(FENSTER.hoehe / 62), weitere = liste.slice(sichtbar);
  feld.innerHTML = zeilen(liste.slice(0, sichtbar)) || leer("Keine Karte passt.");
  const anhaengen = restListe = weitere.length ? () => { if (restListe !== anhaengen) return; restListe = null; feld.insertAdjacentHTML("beforeend", zeilen(weitere)); markiere(); } : null;
  if (weitere.length) requestAnimationFrame(() => setTimeout(anhaengen));
  $(".mehrLaden").hidden = liste.length >= a.gesamt;
}
async function zeigeGruppe(n) {
  const alter = z.achse === "alter", inGeld = z.einheit === "euro", viele = z.g.length > 1;
  const a = await Promise.all(z.g.map(f => ladeGruppe(f, z.zeit, z.achse)));
  if (n !== lauf) return;
  const art = inGeld ? "euro" : "prozent", welche = z.schnitt && alter ? "schnitt" : "typisch";
  const serien = a.map((g, i) => {
    const w = g[art], da = g.tage.map((t, j) => [alter ? t : Date.parse(t), j]).filter(([, j]) => w[welche][j] != null);
    return {farbe: FARBEN[i], name: titel(z.g[i]), gewaehlt: i === z.a, punkte: da.map(([t, j]) => [t, w[welche][j]]), band: z.streuung && w.unten ? da.filter(([, j]) => w.unten[j] != null).map(([t, j]) => [t, w.unten[j], w.oben[j]]) : undefined};
  });
  const x = serien.flatMap(s => s.punkte.map(p => p[0])), von = alter ? 0 : Math.min(...x), bis = alter && z.zeit !== "max" ? (z.zeit === "90" ? 90 : 365) : Math.max(...x);
  if (!alter && x.length) for (const s of serien) s.seit = viele && s.punkte.length ? spaeterStart(z.zeit, s.punkte[0][0], bis) : undefined;
  const f = z.g[0], rang = !viele && f.dex?.length === 1 && beliebtHtml(f.dex);
  const seit = x.length ? alter ? alterName(bis) : spaeterStart(z.zeit, von, bis)?.replace("s", "S") || zeitSatz[z.zeit] || "Seit " + new Date(von).getUTCFullYear() : "";
  const tief = alter ? a.map((g, i) => {
    // Nur Alter, die mindestens die halbe Gruppe erreicht hat: sonst vergleicht man verschiedene Karten
    const w = g.prozent.typisch, genug = Math.max(...g.anzahl) / 2, j = g.tage.map((_, y) => y).filter(y => w[y] != null && g.anzahl[y] >= genug), t = j.reduce((x, y) => w[y] < w[x] ? y : x, j[0]);
    if (j.length < 10) return "";
    return `<p>${viele ? `<i style="background:${FARBEN[i]}"></i>` : ""}<span>Tiefpunkt</span><b>${g.tage[t] >= g.tage[j.at(-1)] - 14 ? "noch nicht erreicht" : g.tage[t] < 3 ? "gleich am Anfang" : `${alterName(g.tage[t]).replace("Nach", "nach")}: 100 € → ${zahl(w[t])} €`}</b></p>`;
  }).join("") : "";
  kurvenTafel($("#tafel"), {oben: kopfLeiste(), name: viele ? alter ? "Nach dem Erscheinen" : "Vergleich" : titel(f), serien, von, bis, alter, inGeld, zeitText: seit,
    unter: !viele && (alter || rang) ? `<p class="marken">${alter ? '<button type="button" data-info="alter">ab Erscheinen</button>' : ""}${beliebtHtml(f.dex)}</p>` : "",
    unten: zeitHtml(z.zeit) + (tief ? `<div class="tief">${tief}</div>` : "") + vergleichKnopf(z.g.length < 3) + (!viele && einSet(f) && aktiv(f).length === 1 && gegenFruehere(f.sets[0]) ? `<button type="button" class="knopf gleich" data-setvergleich="${h(f.sets[0])}">Gegen frühere Sets</button>` : "")});
}
function glaette(punkte) { // Median aus 30 Tagen rundherum, damit einzelne Ausreißer verschwinden
  let a = 0, b = 0;
  return punkte.map(([t]) => { while (punkte[a][0] < t - 15 * TAG) a++; while (b < punkte.length && punkte[b][0] <= t + 15 * TAG) b++; const w = punkte.slice(a, b).map(p => p[1]).sort((x, y) => x - y); return [t, w[w.length >> 1]]; });
}
// Höchster Preis und größter Rückgang von einem Hoch aus. Geglättet, damit kein einzelner Ausreißer als Höchststand gilt
function hochUndFall(punkte) {
  let hoch = 0, fall = 0;
  for (const [, c] of glaette(punkte)) { hoch = Math.max(hoch, c); fall = Math.min(fall, (c / hoch - 1) * 100); }
  return {hoch, fall};
}
// Dasselbe Alter, nur andere Sets: Haupt- und Sondersets, keine Promos (dort erscheinen die Karten nach und nach)
function gegenFruehere(kuerzel) {
  const alle = AUSWAHL.serien.flatMap(s => s.sets), s = alle.find(x => x.kuerzel === kuerzel);
  const frueher = s ? alle.filter(x => x.erschienen < s.erschienen && x.erschienen >= "2019-11" && !/Promo/.test(x.name)).sort((a, b) => b.erschienen.localeCompare(a.erschienen)).slice(0, 10) : [];
  return frueher.length < 3 ? null : {g: [{sets: [kuerzel]}, {sets: frueher.map(x => x.kuerzel)}], zeit: "jahr", achse: "alter"};
}
// Mittlere 80 % der Preise des letzten Jahres
function preisBereich(punkte) {
  const ab = (punkte.at(-1)?.[0] ?? 0) - 365 * TAG, w = punkte.filter(p => p[0] >= ab).map(p => p[1]).sort((x, y) => x - y), an = q => w[Math.round((w.length - 1) * q)];
  return w.length < 20 ? null : {ab, unten: an(.1), mitte: an(.5), oben: an(.9)};
}
async function zeigeKarte(n) {
  const karten = await Promise.all([z.k, ...(z.v || [])].map(ladeKarte)), k = karten[0], viele = karten.length > 1;
  const wahl = viele ? [] : await vergleiche(k), rel = !viele && z.rel && k.start > 0, art = z.m && typeof z.m === "object" ? "eigen" : z.m ?? (rel ? wahl[0].art : "");
  const mit = wahl.find(w => w.art === art);
  if (rel) return zeigeAbTag1(n, k, wahl, mit);
  const gruppe = mit ? await ladeGruppe(mit.f, "max", "datum") : null;
  if (n !== lauf) return;
  const ende = Math.max(...karten.map(x => x.punkte.at(-1)?.[0] || 0)) || JETZT(), eigene = z.von && z.bis;
  const bis = eigene ? Date.parse(z.bis) : ende, von = eigene ? Date.parse(z.von) : z.zeit === "max" ? Math.min(...karten.map(x => x.punkte[0]?.[0] ?? bis)) : bis - (z.zeit === "90" ? 90 : 365) * TAG;
  const serien = karten.map((x, i) => {
    let p = z.glatt ? glaette(x.punkte) : x.punkte;
    const a = p.findIndex(q => q[0] >= von);
    // Der letzte Preis vor dem Fenster gilt am linken Rand weiter, sonst beginnt die Linie mit einer Lücke
    p = a < 0 ? [] : [...(a > 0 && p[a][0] > von && von - p[a - 1][0] <= 30 * TAG ? [[von, p[a - 1][1]]] : []), ...p.slice(a).filter(q => q[0] <= bis)];
    if (viele && p.length) { const basis = p[0][1]; p = p.map(q => [q[0], q[1] / basis * 100, q[1]]); }
    return {farbe: FARBEN[i], name: x.name + " " + x.set + " " + x.nummer, punkte: p, seit: viele && !eigene && p.length ? spaeterStart(z.zeit, p[0][0], bis) : undefined};
  });
  const neben = [], linie = z.linie && !viele ? schnittLinie(k.punkte, 200).filter(q => q[0] >= von && q[0] <= bis) : [];
  if (linie.length) neben.push({farbe: FARBEN[1], name: "200-Tage-Linie", punkte: linie});
  else if (z.linie && !viele) melde("Zu wenige Preise für die 200-Tage-Linie");
  const bereich = z.bereich && !viele ? preisBereich(k.punkte) : null, darin = bereich ? serien[0].punkte.filter(q => q[0] >= bereich.ab) : [];
  if (darin.length > 1) neben.push({farbe: "#8a94a6", name: `1 Jahr: meist ${geld(bereich.unten)} bis ${geld(bereich.oben)}`, punkte: darin.map(q => [q[0], bereich.mitte]), band: darin.map(q => [q[0], bereich.unten, bereich.oben])});
  if (z.hoch && !viele && serien[0].punkte.length) {
    const {hoch, fall} = hochUndFall(k.punkte), ab = k.preis ? (k.preis / hoch - 1) * 100 : null;
    neben.push({farbe: "#b9a2e8", name: `Hoch${Math.max(...k.punkte.map(p => p[1])) > hoch * 1.1 ? " ohne Ausreißer" : ""} ${geld(hoch)}${ab == null ? "" : ab > -1 ? ", heute am Hoch" : `, heute ${prozent(ab)}`}${fall > -1 ? "" : `, tiefster Fall ${prozent(fall)}`}`, punkte: serien[0].punkte.map(q => [q[0], hoch])});
  }
  const [cent, tag] = z.kauf && !viele && SAMMLUNG.kauf?.[k.id] || [];
  if (cent && serien[0].punkte.length) {
    const p = serien[0].punkte, seit = p.filter(q => !tag || q[0] >= Date.parse(tag));
    neben.push({farbe: "#d7dbe2", name: `${tag ? datum(Date.parse(tag)) + ": gekauft" : "Gekauft"} für ${geld(cent)}${k.preis ? `, heute ${prozent((k.preis / cent - 1) * 100)}` : ""}`, punkte: (seit.length ? seit : p.slice(-1)).map(q => [q[0], cent])});
  }
  const ereignisse = z.ereignis && !viele ? k.ereignisse?.filter(e => e.x >= von && e.x <= bis) : [];
  if (z.ereignis && !viele && !ereignisse?.length) melde("Keine Ereignisse in diesem Zeitraum");
  const eigen = serien[0].punkte, daneben = gruppe && eigen.length > 1 ? angelegt(gruppe.tage.map((t, i) => [Date.parse(t), gruppe.prozent.typisch[i]]).filter(q => q[1] != null), eigen[0], bis) : [];
  if (daneben.length > 1) neben.unshift({farbe: FARBEN[0], name: mit.name, punkte: daneben, stumm: true});
  const erster = serien[0].punkte[0]?.[0] || von, alt = k.punkte.length && JETZT() - k.punkte.at(-1)[0] > 14 * TAG;
  kurvenTafel($("#tafel"), {oben: kopfLeiste() + (viele ? "" : `<button type="button" class="held" aria-label="Karte groß zeigen">${bildHtml(k, true)}</button>`), name: viele ? "Vergleich" : k.name, serien, neben, von, bis, inGeld: !viele,
    zeitText: eigene ? datum(von) + " bis " + datum(bis) : viele && z.zeit === "max" ? "Seit dem ersten Preis" : z.zeit === "max" ? "Seit " + new Date(erster).getUTCFullYear() : !viele && spaeterStart(z.zeit, erster, bis)?.replace("s", "S") || zeitSatz[z.zeit],
    unter: viele ? "" : `<p class="marken"><button type="button" data-zumset="${h(k.set)}">${h(k.setname)} ${h(k.nummer)}</button>${beliebtHtml(k.dexe)}${k.besitz ? '<button type="button" data-besitz="ja">✓ Sammlung</button>' : ""}${(k.form || []).filter(x => FORMEN[x]).map(x => `<button type="button" data-form="${x}">${FORMEN[x][0]}</button>`).join("")}${alt ? `<button type="button" data-info="preis">letzter Preis ${datum(k.punkte.at(-1)[0])}</button>` : ""}</p>`,
    note: viele ? "" : noteHtml(k), zeichen: viele ? "" : wackeltHtml(k), ereignisse, links: viele ? "" : ladenLinks(k),
    urteil: mit && (daneben.length > 1 ? (_, t) => { const p = t?.[0] || eigen.at(-1), q = t?.[1] || daneben.at(-1); return urteilText(mit.name, (p[1] / eigen[0][1] - 1) * 100, (q[1] / eigen[0][1] - 1) * 100, prozent); } : () => "In diesem Zeitraum fehlen Vergleichspreise."),
    unten: zeitHtml(eigene ? "" : z.zeit, viele ? null : k) + (viele ? vergleichKnopf(karten.length < 3, "voll") : mitHtml(wahl, art) + matchHtml(k, mit) + passtHtml(k))});
}
// Startet beim Preis der Karte, damit beide Linien am selben Punkt beginnen
const urteilText = (name, a, b, text, knapp = 1) => `<i></i><span><b class="${Math.abs(a - b) < knapp ? "" : a > b ? "plus" : "minus"}">${Math.abs(a - b) < knapp ? "Genau wie" : a > b ? "Besser als" : "Schlechter als"}</b> ${h(name)}: ${text(a)} statt ${text(b)}</span>`;
const mitHtml = (wahl, art, alter) => `<h2 class="mitTitel">Vergleichen mit${alter ? "<small>im gleichen Alter</small>" : `<button type="button" class="knopf" id="analyse">${bildchen("analyse")}Analyse</button>`}</h2><div class="chips mit">${wahl.map(w => `<button type="button" data-mit="${w.art}" aria-pressed="${w.art === art}">${h(w.name)}</button>`).join("")}<button type="button" id="vergleichen">${bildchen("lupe")}Andere</button></div>`;
/* Preis nach Alter: links der erste Tag, dazu wie andere Karten im selben Alter standen und wie es bei ihnen weiterging */
async function zeigeAbTag1(n, k, wahl, mit) {
  const da = Date.parse(k.erschienen), punkte = (z.glatt ? glaette(k.punkte) : k.punkte).filter(p => p[0] >= da).map(([t, c]) => [(t - da) / TAG, c]), alter = punkte.at(-1)[0], ende = Math.min(2800, Math.max(alter + 365, alter * 1.6));
  const [g, danach] = mit ? await Promise.all([ladeGruppe(mit.f, "max", "alter"), hole("danach", {f: mit.f, id: k.id}).catch(() => [])]) : [null, []];
  if (n !== lauf) return;
  const ueblich = g ? g.tage.map((t, i) => [t, g.prozent.typisch[i]]).filter(q => q[1] != null && q[0] <= ende).map(([t, w]) => [t, w * k.start / 100]) : [], bis = ueblich.length ? Math.max(alter, ueblich.at(-1)[0]) : alter;
  const bei = x => ueblich.findLast(q => q[0] <= x + 3);
  kurvenTafel($("#tafel"), {oben: kopfLeiste() + `<button type="button" class="held" aria-label="Karte groß zeigen">${bildHtml(k, true)}</button>`, name: k.name, serien: [{name: k.name, punkte}], neben: ueblich.length > 1 ? [{farbe: FARBEN[0], name: mit.name, punkte: ueblich, stumm: true}] : [],
    von: 0, bis, alter: true, inGeld: true, strich: alter, zeitText: alterName(Math.round(alter)), unter: `<p class="marken"><button type="button" data-zumset="${h(k.set)}">${h(k.setname)} ${h(k.nummer)}</button>${beliebtHtml(k.dexe)}<button type="button" data-info="alter">seit ${datum(da)}</button></p>`, note: noteHtml(k), links: ladenLinks(k), zeichen: wackeltHtml(k),
    urteil: mit && ((x, t) => { const p = t?.[0] || punkte.at(-1), q = bei(x ?? alter); return !q ? "Zu wenige Karten waren schon so alt." : x > alter + 14 ? `<i></i><span>${h(mit.name)}: üblich wären ${geld(q[1])}</span>` : urteilText(mit.name, p[1], q[1], geld, q[1] * .01); }),
    unten: zeitHtml("", k) + mitHtml(wahl, mit?.art, true) + (danach.length ? `<h2 class="mitTitel">So ging es bei ihnen weiter</h2><div class="danach">${danach.map(w => `<p>${w.text}<b>${prozent(w.unten)} bis ${prozent(w.oben)}</b><small>typisch ${prozent(w.typisch)}</small><small>Markt ${prozent(w.markt)}</small></p>`).join("")}</div>` : "") + matchHtml(k, mit) + passtHtml(k)});
}
function angelegt(u, [ab, preis], bis) {
  const a = u.findLastIndex(q => q[0] <= ab);
  if (a < 0 || ab - u[a][0] > 14 * TAG) return [];
  return [[ab, preis], ...u.slice(a + 1).filter(q => q[0] <= bis).map(q => [q[0], preis * q[1] / u[a][1]])];
}

/* ---------- Drei Punkte ---------- */
const ERKLAERUNG = {
  datum: "Links ist der Start. Steht rechts +20 %, kosten die Karten im Schnitt 20 % mehr als am Start. Jede Karte zählt gleich viel, egal wie teuer sie ist.",
  alter: "Links ist der Tag, an dem die Karten erschienen sind. Die Linie zeigt, was eine typische Karte danach kostete, verglichen mit ihrer ersten Woche.",
  euro: "So viel kostet eine typische Karte der Gruppe. Kommen neue Karten dazu, kann sich der Preis dadurch verschieben.",
  karte: "Der Cardmarket-Preis, gemischt aus allen Sprachen und Zuständen.",
  mit: "Die gestrichelte Linie zeigt, was die Karte kosten würde, wäre sie wie die Vergleichsgruppe gelaufen. „Ähnlich“ heißt: gleiche Seltenheit, ähnlich beliebt und im selben Alter ähnlich teuer.",
  karten: "Alle Karten beginnen links beim selben Punkt. So siehst du, welche sich besser entwickelt hat.",
  markt: "Alle Vollbild-Karten zusammen, jede zählt gleich viel. Neue Sets zählen erst nach 90 Tagen mit, weil sie am Anfang fast immer fallen.",
};
const um = (name, text, an = z[name]) => `<button type="button" class="eintrag schieber" data-um="${name}" aria-pressed="${!!an}"><span>${text}</span><i></i></button>`;
let fensterBleibt = false; // Umschalten im Menü zeichnet dahinter neu, ohne es zu schließen
async function analyse(anker) {
  const {set} = await ladeKarte(z.k);
  const d = fenster(anker, `<h2 id="fensterTitel">Analyse <button type="button" class="klein" data-alle></button></h2><div class="auswahl">${um("bereich", "Preisbereich")}${um("hoch", "Höchststand")}${SAMMLUNG.kauf?.[z.k] ? um("kauf", "Mein Kaufpreis") : ""}${um("linie", "200-Tage-Linie")}${um("ereignis", "Ereignisse")}${gegenFruehere(set) ? `<button type="button" class="eintrag" data-setvergleich="${h(set)}"><span>Set gegen frühere Sets</span><span>›</span></button>` : ""}
    <details><summary>Was bedeutet das?</summary><p class="erklaert">Preisbereich: Im letzten Jahr lag der Preis an 8 von 10 Tagen in diesem Band, die Linie ist die Mitte. Höchststand: der beste Preis bisher, ohne kurze Ausreißer. Tiefster Fall: so weit ging es schon einmal von einem Hoch nach unten. 200-Tage-Linie: der Durchschnitt der letzten 200 Tage. Ereignisse: Punkte unter dem Graphen zeigen, was damals war. Ob es den Preis bewegt hat, ist nicht belegt.${gast() ? "" : " Dein Kaufpreis kommt aus Bisasaldo, wenn er dort eingetragen ist."}</p></details></div>`, "analyse");
  const schalter = $$("[data-um]", d), male = () => { schalter.forEach(s => s.setAttribute("aria-pressed", !!z[s.dataset.um])); $("[data-alle]", d).textContent = schalter.every(s => z[s.dataset.um]) ? "Alle aus" : "Alle an"; };
  male();
  // Am Handy liegt das Menü unten: Den Graphen nach oben holen, damit man die Wirkung sieht
  const holeGraph = () => { if (schmal() && d.open) ($("#tafel .neben") || $("#tafel .urteil") || $("#tafel .kurve"))?.scrollIntoView(); };
  holeGraph();
  d.onclose = d.oncancel = d.oninput = d.onkeydown = null;
  d.onclick = e => { 
    const {um: w, setvergleich, alle} = e.target.closest("button")?.dataset || {};
    if (setvergleich) { d.close(); gehe("gruppe", gegenFruehere(setvergleich)); }
    else if (w || alle != null) {
      const an = w ? !z[w] : !schalter.every(s => z[s.dataset.um]), neu = {...z};
      for (const n of w ? [w] : schalter.map(s => s.dataset.um)) neu[n] = an ? 1 : undefined;
      fensterBleibt = true; gehe("gruppe", neu, true).then(holeGraph); male();
    } else if (e.target === d) d.close();
  };
}
async function mehr(anker) {
  const karte = seite === "gruppe" && z.k != null, gruppe = seite === "gruppe" && !karte, alter = z.achse === "alter";
  const teile = gruppe ? um("achse", "Ab Erscheinen", alter) + um("einheit", "In Euro", z.einheit === "euro") + (alter ? um("schnitt", "Durchschnitt statt typisch") : "") + (alter || z.einheit === "euro" ? um("streuung", "Streuung zeigen") : "")
    : karte ? um("glatt", "Ausreißer glätten") + `<details${z.von ? " open" : ""}><summary>Eigener Zeitraum</summary><div class="vonbis"><label>Von<input class="feld" type="date" id="abTag" min="2019-07-01" value="${h(z.von || "")}"></label><label>Bis<input class="feld" type="date" id="bisTag" min="2019-07-01" value="${h(z.bis || isoTag(JETZT()))}"></label></div><button type="button" class="knopf" id="zeitraum">Zeigen</button></details>` : "";
  const k = karte ? await ladeKarte(z.k).catch(() => null) : null;
  const text = karte ? z.v?.length ? "karten" : "karte" : gruppe ? alter ? "alter" : z.einheit === "euro" ? "euro" : "datum" : "markt";
  const d = fenster(anker, `<h2 id="fensterTitel">Anzeige</h2><div class="auswahl">${teile}<details><summary>Was zeigt der Graph?</summary><p class="erklaert">${ERKLAERUNG[text]}${text === "karte" && (z.m || z.rel) ? " " + ERKLAERUNG.mit : ""}</p></details>${seite === "markt" ? '<button type="button" class="eintrag" id="datenbank"><span>Datenbank</span><span>›</span></button>' : ""}</div>`);
  d.onclose = d.oncancel = d.oninput = d.onkeydown = null;
  d.onclick = e => {
    if (e.target === d) return d.close();
    const t = e.target.closest("button"), w = t?.dataset.um;
    if (w) { d.close(); gehe("gruppe", {...z, [w]: w === "achse" ? alter ? "datum" : "alter" : w === "einheit" ? z.einheit === "euro" ? undefined : "euro" : !z[w]}, true); }
    if (t?.id === "datenbank") { d.close(); gehe("datenbank"); }
    if (t?.id === "zeitraum") {
      const von = $("#abTag").value, bis = $("#bisTag").value;
      if (!von || !bis || Date.parse(bis) - Date.parse(von) < 7 * TAG) return melde("Wähle mindestens 7 Tage.");
      d.close(); gehe("gruppe", {...z, von, bis}, true);
    }
  };
}

/* ---------- Markt ---------- */
async function seiteMarkt(n) {
  const ziel = $("#inhalt");
  if (!$("#markt")) ziel.innerHTML = '<div class="seite" id="markt"><section id="marktKurve"></section><div id="marktRest"></div></div>';
  $("#marktKurve").classList.add("laedt");
  let m;
  try { m = await ladeMarkt(z.zeit); } catch (e) { if (n === lauf) $("#markt").innerHTML = leer(e.message); return; }
  if (n !== lauf) return;
  $("#marktKurve").classList.remove("laedt");
  const punkte = m.tage.map((t, i) => [Date.parse(t), m.index[i]]).filter(p => p[1] != null);
  kurvenTafel($("#marktKurve"), {oben: `<div class="leisteOben ohneZurueck"><span></span><button type="button" class="rund" id="mehr" aria-label="Mehr">${bildchen("mehr")}</button></div>`, name: "Markt", serien: [{name: "Markt", punkte}], von: punkte[0]?.[0], bis: punkte.at(-1)?.[0], zeitText: zeitSatz[z.zeit] || "Seit " + new Date(punkte[0]?.[0]).getUTCFullYear(), unten: zeitHtml(z.zeit)});
  const feld = {90: "v90", jahr: "vjahr", max: "vmax"}[z.zeit], voll = {90: 25, jahr: 60, max: 200}[z.zeit], sets = m.sets.filter(s => s[feld] != null).sort((a, b) => b[feld] - a[feld]);
  const kachel = s => `<button type="button" data-zumset="${h(s.kuerzel)}" style="background:rgb(${s[feld] >= 0 ? "48 209 124" : "255 90 95"} / ${(.1 + Math.min(1, Math.abs(s[feld]) / voll) * .32).toFixed(2)})"><span>${h(s.name)}</span><b>${prozent(s[feld])}</b></button>`;
  const setTeil = z.alle ? [...Map.groupBy(sets, s => s.serie)].map(([name, l]) => { const s = m.serien.find(x => x.name === name || x.serie === name); return `<h3>${s ? `<button type="button" data-serie="${h(s.serie)}">${h(s.name)} ›</button>` : h(name)}</h3><div class="sets">${l.map(kachel).join("")}</div>`; }).join("") : `<div class="sets">${(sets.length > 6 ? [...sets.slice(0, 4), ...sets.slice(-2)] : sets).map(kachel).join("")}</div>`;
  const ab = z.liste === "ab";
  $("#marktRest").innerHTML = `<div class="anteile" aria-hidden="true">${[m.steigend, m.gleich, m.fallend].map(w => `<i style="flex:${Math.max(w, 1)}"></i>`).join("")}</div><div class="anteilText"><span class="plus">${zahl(m.steigend)} steigen</span><small>30 Tage</small><span class="minus">${zahl(m.fallend)} fallen</span></div>
    <h2>Sets <button type="button" class="klein" id="alleSets">${z.alle ? "Weniger" : "Alle"}</button></h2>${setTeil}
    <h2>${ab ? "Fällt" : "Steigt"} gerade <small>4 Wochen</small> <button type="button" class="klein" id="dreheListe">${ab ? "Gewinner" : "Verlierer"}</button></h2><ul class="liste zweiSpalten">${m.bewegung[ab ? "ab" : "auf"].map(zeileHtml).join("") || leer("Gerade nichts.")}</ul>`;
}

/* ---------- Gemerkt ---------- */
const sortiert = o => o && typeof o === "object" && !Array.isArray(o) ? Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]])) : o;
const merkSchluessel = x => JSON.stringify(x.k != null ? ["k", x.k, x.v || []] : x.g ? ["g", x.g.map(sortiert), x.achse || "datum"] : ["s", x.p]);
function alsZustand(e) {
  if (e.art === "sealed") return {p: e.inhalt.s};
  const {p, ...inhalt} = e.inhalt, nummern = p && LOKAL ? LOKAL.nummern(p) : [];
  if (p && nummern.length === p.length) { inhalt.k = nummern[0]; if (p.length > 1) inhalt.v = nummern.slice(1); }
  return {...STANDARD.gruppe, ...uebersetze(e.art === "graph" ? "graphen" : "karten", inhalt.g && e.art !== "graph" ? {...inhalt, f: inhalt.g[0]} : inhalt)[1]};
}
const gemerkt = () => GEMERKT.find(e => merkSchluessel(alsZustand(e)) === merkSchluessel(z));
// Eine einzelne Karte gehört auf die Wunschliste (mit Anmeldung die in Bisasaldo), Gruppen und Vergleiche kennt nur diese App
const einzeln = () => z.k != null && !z.v?.length;
const istGemerkt = () => einzeln() ? SAMMLUNG.wunsch.includes(z.k) : !!(z.g || seite === "sealed" && z.p) && !!gemerkt(); // ohne Gruppe beim Vorwärmen auf der Startseite
async function wuensche() {
  const id = z.k, da = SAMMLUNG.wunsch.includes(id);
  try {
    const {tcgdex_id, produkt} = await ladeKarte(id), rest = eigenes().wunsch.filter(w => w[1] !== produkt);
    if (gast()) legeEigenes({wunsch: da ? rest : [...rest, [id, produkt]]});
    else await hole("wunsch/" + encodeURIComponent(tcgdex_id), {}, {method: da ? "DELETE" : "PUT", headers: {"X-Boerse": "1"}});
    SAMMLUNG = {...SAMMLUNG, wunsch: da ? SAMMLUNG.wunsch.filter(k => k !== id) : [...SAMMLUNG.wunsch, id]};
    LOKAL?.setzeSammlung(SAMMLUNG);
    legeAb({...ablage, sammlung: SAMMLUNG});
    melde(da ? "Von der Wunschliste entfernt" : "Auf der Wunschliste");
    nochmal();
  } catch (e) { melde(e.message); }
}
// Trägt die Karte in die Sammlung in Bisasaldo ein. Der Knopf nennt den gelesenen Preis, damit ein fehlendes Komma auffällt
async function gekauft(anker) {
  const id = z.k, {tcgdex_id, name} = await ladeKarte(id), heute = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const d = fenster(anker, `<h2 id="fensterTitel">${h(name)} gekauft</h2><div class="vonbis"><label>Preis (€)<input class="feld" id="kaufpreis" inputmode="decimal" autocomplete="off"></label><label>Am<input class="feld" type="date" id="kauftag" max="${heute}" value="${heute}"></label></div><div class="fuss"><button type="button" class="knopf voll" id="eintragen" disabled>Eintragen</button></div>`);
  const knopf = $("#eintragen"), cent = () => Math.round((leseZahl($("#kaufpreis").value) || 0) * 100);
  $("#kaufpreis").focus();
  d.onclose = d.oncancel = null;
  d.oninput = () => { const c = cent(), gut = c > 0 && c <= 1e7; knopf.disabled = !gut || !$("#kauftag").value; knopf.textContent = gut ? `Für ${zahl(c / 100, 2)} € eintragen` : "Eintragen"; };
  d.onkeydown = e => { if (e.key === "Enter" && e.target.id === "kaufpreis" && !knopf.disabled) { e.preventDefault(); knopf.click(); } };
  d.onclick = async e => {
    if (e.target === d) return d.close();
    if (e.target !== knopf) return;
    knopf.disabled = true;
    try {
      await hole("kauf/" + encodeURIComponent(tcgdex_id), {}, {method: "PUT", headers: {"X-Boerse": "1", "Content-Type": "application/json"}, body: JSON.stringify({cent: cent(), tag: $("#kauftag").value})});
      if (d.open && knopf.isConnected) d.close();
      melde("In deiner Sammlung");
      await frischAuf();
      if (z.k === id) gehe("gruppe", {...z, kauf: 1}, true);
    } catch (x) { melde(x.message); knopf.disabled = false; }
  };
}
const legeMerk = async eintrag => { GEMERKT = [gast() ? {id: Date.now(), ...eintrag} : await hole("gespeichert", {}, {method: "POST", headers: {"X-Boerse": "1", "Content-Type": "application/json"}, body: JSON.stringify(eintrag)}), ...GEMERKT]; };
async function merke() {
  if (einzeln()) return wuensche();
  if (gast()) GEMERKT = gastGemerkt(); // ein zweiter Tab kann inzwischen etwas gemerkt haben
  const da = gemerkt(), kopf = {"X-Boerse": "1"};
  try {
    if (da) { if (!gast()) await hole("gespeichert/" + da.id, {}, {method: "DELETE", headers: kopf}); GEMERKT = GEMERKT.filter(e => e !== da); }
    else if (seite === "sealed") await legeMerk({name: sealedTitel.slice(0, 80), art: "sealed", inhalt: {s: z.p}});
    else {
      const {a, von, bis, ...inhalt} = z, karten = z.k != null && await Promise.all([z.k, ...(z.v || [])].map(ladeKarte)), namen = karten ? karten.map(k => k.name + " " + k.set + " " + k.nummer) : z.g.map(titel);
      if (karten) inhalt.p = karten.map(k => k.produkt);
      await legeMerk({name: namen.join(" / ").slice(0, 80), art: z.k != null ? "karten" : "graph", inhalt});
    }
    if (gast()) legeEigenes({gemerkt: GEMERKT});
    legeAb({...ablage, gemerkt: GEMERKT});
    $("#herz")?.setAttribute("aria-pressed", !da);
    melde(da ? "Entfernt" : "Gemerkt");
  } catch (e) { melde(e.message); }
}
async function seiteGemerkt(n) {
  const ziel = $("#inhalt");
  frischAuf(); // in Bisasaldo geänderte Wünsche; zeichnet nur bei Änderungen neu
  ziel.innerHTML = '<div class="seite"><h1>Gemerkt</h1><ul class="liste"></ul><div class="sealed" data-gemerktsealed></div><div data-wunsch></div></div>';
  const gemerktSealed = new Set(GEMERKT.filter(e => e.art === "sealed").map(e => e.inhalt.s));
  if (gemerktSealed.size) ladeSealed().then(d => {
    if (n === lauf) $("[data-gemerktsealed]").innerHTML = `<h2>Sealed</h2><ul class="liste zweiSpalten">${d.produkte.filter(p => gemerktSealed.has(p.id)).map(p => sealedZeile(p)).join("")}</ul>`;
  }, () => {});
  const wunsch = hole("karten", {f: {besitz: "wunsch"}, sort: "note", richtung: "ab"}).then(async a => {
    for (let mehr = a; mehr.karten.length && a.karten.length < a.gesamt;) a.karten.push(...(mehr = await hole("karten", {f: {besitz: "wunsch"}, sort: "note", richtung: "ab", ab: a.karten.length})).karten);
    if (n !== lauf || !a.gesamt) return;
    const je = Map.groupBy(a.karten, k => k.zeitpunkt == null ? "ohne" : zeitpunkt(k.zeitpunkt));
    const reihe = art => `<ul class="liste zweiSpalten">${je.get(art).map(zeileHtml).join("")}</ul>`;
    $("[data-wunsch]").innerHTML = `<h2>Wunschliste ${gast() ? "" : "<small>aus Bisasaldo</small> "}<button type="button" class="klein" data-wunschgruppe>Alle ${zahl(a.gesamt)}</button></h2>${Object.keys(ZEITPUNKT).filter(x => je.has(x)).map(x => `<h3 class="note ${x}">${ZEITPUNKT[x]}</h3>${reihe(x)}`).join("")}${je.has("ohne") ? `<h3>Ohne Einschätzung</h3>${reihe("ohne")}` : ""}${SAMMLUNG.fehlt ? `<p class="leise fussnote"><a href="${h(bisasaldo("/static/katalog.html?modus=wunsch"))}" target="_blank" rel="noopener">${SAMMLUNG.fehlt === 1 ? "1 weitere hat" : SAMMLUNG.fehlt + " weitere haben"} hier keine Preise ›</a></p>` : ""}`;
    return true;
  }, () => {});
  const eigene = await Promise.all(["ja"].map(b => hole("zahl", {f: {besitz: b}}).then(a => a.karten ? [{name: BESITZ[b], sammlung: true, z: {...STANDARD.gruppe, g: [{besitz: b}]}}] : [], () => [])));
  const mitWunsch = await wunsch;
  if (n !== lauf) return;
  const alle = [...eigene.flat(), ...GEMERKT.filter(e => e.art !== "sealed").map(e => ({name: e.name, z: alsZustand(e)}))];
  $(".liste").innerHTML = alle.map((e, i) => `<li><button type="button" class="zeile" data-auf="${i}"><span class="platz"></span><span class="name">${h(e.name)}</span><span class="wert"></span></button></li>`).join("") || (mitWunsch || gemerktSealed.size) && " " || `<li class="leer">${bildchen("herz")}<br>Tippe bei einer Karte auf das Herz: Sie kommt auf deine Wunschliste${gast() ? "" : " in Bisasaldo"}.</li>`;
  $(".liste").onclick = e => { const t = e.target.closest("[data-auf]"); if (t) { const e = alle[t.dataset.auf]; e.sammlung ? gehe("sammlung") : gehe("gruppe", e.z); } };
  await Promise.all(alle.map(async (e, i) => {
    const zeile = $(`[data-auf="${i}"]`), viele = e.z.v?.length || e.z.g.length > 1;
    try {
      const k = e.z.k != null ? await ladeKarte(e.z.k) : (await hole("karten", {f: e.z.g[0], sort: "preis", richtung: "ab"})).karten[0];
      const w = viele ? null : e.z.k != null ? k.vjahr : gruppenWert(await ladeGruppe(e.z.g[0], "jahr", "datum"));
      if (n !== lauf) return;
      if (k) $(".platz", zeile).outerHTML = bildHtml(k);
      const depot = e.sammlung && LOKAL?.frage("depot", {zeit: "jahr"});
      if (depot?.punkte.length) { const v = (depot.wert / depot.punkte[0][1] - 1) * 100; $(".wert", zeile).innerHTML = `${geld(depot.wert)}<small class="${farbe(v)}">${prozent(v)}</small>`; }
      else if (!viele) $(".wert", zeile).innerHTML = e.z.k != null && k.preis != null ? `${geld(k.preis)}<small class="${farbe(w)}">${prozent(w)}</small>` : `<span class="${farbe(w)}">${prozent(w)}</span>`;
    } catch { /* Die Zeile führt auch ohne Zahl zum Ziel */ }
  }));
}

/* ---------- Deine Sammlung auf einen Blick ---------- */
async function seiteSammlung(n) {
  const ziel = $("#inhalt");
  if (!LOKAL) { ziel.innerHTML = leer("Preise werden geladen …"); await datenKommen; }
  if (n !== lauf) return;
  const a = LOKAL?.frage("depot", {zeit: z.zeit}), zurueckKnopf = `<div class="leisteOben"><button type="button" class="rund" id="zurueck" aria-label="Zurück">${bildchen("zurueck")}</button></div>`;
  if (!a?.wert) { ziel.innerHTML = `<div class="seite">${zurueckKnopf}${leer(!LOKAL ? "Die Preise sind noch nicht geladen. Versuch es gleich noch einmal." : gast() ? "Melde dich an, dann siehst du hier deine Sammlung." : "In deiner Sammlung ist noch keine Karte mit Preis.")}</div>`; return; }
  const gekauft = Object.entries(SAMMLUNG.kauf || {}).filter(([k]) => SAMMLUNG.besitz.includes(+k) && LOKAL.frage("zahl", {f: {ids: [+k]}}).karten).map(([k, [cent]]) => [LOKAL.frage("karte/" + k).preis, cent]).filter(([preis]) => preis != null), plus = gekauft.reduce((s, [preis, cent]) => s + preis - cent, 0);
  const teil = (name, l) => l.length ? `<h2>${name}</h2><ul class="liste zweiSpalten">${l.map(k => zeileHtml(k)).join("")}</ul>` : "";
  ziel.innerHTML = '<div class="seite sammlung"></div>';
  kurvenTafel($(".sammlung"), {oben: zurueckKnopf, name: "Deine Sammlung", inGeld: true, serien: [{name: "Deine Sammlung", punkte: a.punkte}], von: a.punkte[0][0], bis: a.punkte.at(-1)[0], zeitText: z.zeit === "max" ? "Seit " + kurzDatum(a.punkte[0][0]) : zeitSatz[z.zeit],
    note: `<p class="leise">Deine heutigen Karten, je ein Exemplar.${a.ohne ? ` ${a.ohne === 1 ? "1 hat" : a.ohne + " haben"} keinen Preis.` : ""}</p>`,
    unten: `${zeitHtml(z.zeit)}${gekauft.length ? `<p>Seit dem Kauf <b class="${farbe(plus)}">${plusGeld(plus)}</b> <span class="leise">bei ${gekauft.length === 1 ? "1 Karte" : gekauft.length + " Karten"} mit Kaufpreis</span></p>` : ""}
      ${teil("Am meisten gewonnen", a.stark)}${teil("Am meisten verloren", a.schwach)}${teil("Wertvollste", a.teuer)}<p><button type="button" class="knopf voll" data-besitz="ja">Alle ${zahl(a.karten)} Karten</button></p>`});
}

/* ---------- Neu in 4 Wochen ---------- */
async function seiteNeues(n) {
  const ziel = $("#inhalt"), alle = await hole("geaendert", {stufe: zeitpunkt}).catch(() => null);
  if (n !== lauf) return;
  const deine = (alle || []).filter(k => k.wunsch || k.besitz), rest = (alle || []).filter(k => !k.wunsch && !k.besitz);
  const reihe = l => `<ul class="liste zweiSpalten">${l.map(k => zeileHtml(k)).join("")}</ul>`;
  const teil = (name, l) => l.length ? `<h2>${name} <small>${l.length}</small></h2>${reihe(l.slice(0, 6))}${l.length > 6 ? `<details><summary>${l.length - 6} weitere</summary>${reihe(l.slice(6))}</details>` : ""}` : "";
  ziel.innerHTML = `<div class="seite"><div class="leisteOben"><button type="button" class="rund" id="zurueck" aria-label="Zurück">${bildchen("zurueck")}</button></div><h1>Geändert <small>4 Wochen</small></h1><p class="leise">Frisch grün sagt wenig. Bleibt es grün, lief es früher deutlich besser.</p>${teil("Deine Karten", deine)}${["gut", "schlecht"].map(s => teil(ZEITPUNKT[s], rest.filter(k => zeitpunkt(k.zeitpunkt) === s))).join("")}${alle?.length ? "" : leer(alle ? "Nichts hat sich geändert." : "Die Preise sind noch nicht geladen. Versuch es gleich noch einmal.")}</div>`;
}

/* ---------- Direktlink aus Bisasaldo: #karte/<Kennung> ---------- */
async function seiteKarte(n) {
  let id, set, mit;
  try { [{id, set}, ...mit] = await Promise.all(decodeURIComponent(location.hash.slice(7)).split("~").map(x => hole("finde", {id: x}))); mit = [...new Set(mit.map(x => x.id))].filter(x => x != null && x !== id); } catch (e) { if (n === lauf) $("#inhalt").innerHTML = leer(e.message); return; }
  if (n !== lauf) return;
  if (id == null) { gehe("entdecken", null, true); melde("Zu dieser Karte gibt es hier keine Preise"); }
  else gehe("gruppe", {g: [{sets: [set]}], k: id, ...(mit.length && {v: mit.slice(0, 2)})}, true);
}

/* ---------- Beliebtheit ---------- */
async function seiteBeliebt(n) {
  const je = await hole("beliebt").catch(() => ({})); // Bilder gibt es erst, wenn die Preise geladen sind; die Rangliste steht auch ohne
  if (n !== lauf) return;
  const alle = AUSWAHL.pokemon.filter(p => p.rang).sort((a, b) => a.rang - b.rang);
  $("#inhalt").innerHTML = `<div class="seite"><div class="leisteOben"><button type="button" class="rund" id="zurueck" aria-label="Zurück">${bildchen("zurueck")}</button></div><h1>Beliebtheit</h1><p class="leise">Aus Abstimmungen „Welches gefällt dir besser?“</p><ul class="liste">${alle.map(p => `<li><button type="button" class="zeile" data-dex="${p.dex}" ${p.dex === z.dex ? 'aria-current="true"' : ""}><span class="platzNr">${zahl(p.rang)}</span>${bildHtml(je[p.dex] || {})}<span class="name">${h(p.name)}</span><span class="wert"><small>${p.karten === 1 ? "1 Karte" : zahl(p.karten) + " Karten"}</small></span></button></li>`).join("")}</ul></div>`;
  $(".zeile[aria-current]")?.scrollIntoView({block: "center"});
}

/* ---------- Sealed: Preise verschlossener Produkte und was an Karten drin sein kann, ohne Kaufempfehlung ---------- */
const SEALED = {Booster: "Booster", Display: "Display", Bundle: "Booster-Bundle", ETB: "Top-Trainer-Box", "Pokémon Center": "Pokémon-Center-Box", Blister: "Blister", Tin: "Tin", Box: "Box"};
const SEALED_SORTEN = {"neu-ab": "Neueste", "anteil-ab": "Inhalt fürs Geld", "preis-ab": "Teuerste", "preis-auf": "Günstigste", "veraenderung-ab": "Gewinner", "veraenderung-auf": "Verlierer"};
let sealedTitel = "";
const sealedSatz = kuerzel => AUSWAHL.serien.flatMap(s => s.sets).find(s => s.kuerzel === kuerzel);
const aera = kuerzel => AUSWAHL.serien.find(s => s.sets.some(x => x.kuerzel === kuerzel)).name;
const sealedName = p => ["Tin", "Box"].includes(p.art) && p.zusatz || SEALED[p.art] + (p.zusatz ? " " + p.zusatz : "");
const setLogo = s => s.logo ? `<img src="${h(s.logo)}" alt="" ${ladeArt(s.logo)} data-bild>` : "";
const preisWackelt = p => p.zweifel || p.k.length > 20 && p.k.slice(-20).every(x => x[1] === p.preis); // der letzte Verkauf ist lange her
const anteil = w => w == null ? "–" : zahl(w, w < 10 ? 1 : 0) + " %";
function sealedZeile(p, imSet) {
  const s = sealedSatz(p.set), e = new Date(s.erschienen), schritt = Math.ceil(p.k.length / 30);
  const rechts = z.sort === "anteil-ab" && !imSet ? `<small>${p.anteil == null ? "" : anteil(p.anteil)}${p.urteil && p.urteil !== "normal" ? ` <span class="${URTEIL[p.urteil]}">${p.urteil}</span>` : ""}</small>` : `<small class="${farbe(p.v)}">${p.v == null ? "" : prozent(p.v)}</small>`;
  return `<li><button type="button" class="zeile" data-sealed="${p.id}">${imSet ? "" : `<span class="setLogo">${setLogo(s)}</span>`}<span class="name">${h(imSet ? sealedName(p) : s.name)}${!imSet && p.zusatz ? `<small class="zusatz">${h(p.zusatz)}</small>` : ""}${imSet || z.sort === "neu-ab" || aera(p.set) === s.name ? "" : `<small class="zusatz">${h(aera(p.set))}</small>`}${imSet ? "" : `<small>${MONATE[e.getUTCMonth()].slice(0, 3)} ${e.getUTCFullYear()}</small>`}</span><span class="mini ${farbe(p.v)}">${miniKurve(p.k.filter((_, i) => (p.k.length - 1 - i) % schritt === 0).map(x => x[1]))}</span><span class="wert ${preisWackelt(p) ? "leise" : ""}">${p.preis ? geld(p.preis) : '?<span class="nurVorlesen"> selten verkauft</span>'}${rechts}</span></button></li>`;
}
function kartenDrin(p) {
  if (p.drin == null) return "";
  const feld = (wert, text) => `<div><b>${wert}</b><small>${text}</small></div>`;
  const satz = p.lohnt ? `Etwa jeder ${zahl(p.lohnt)}. Booster enthält eine Karte, die mehr wert ist als er selbst.` : p.packs > 1 && p.preis && !p.zweifel ? `${p.packs} Booster zu je ${geld(Math.round(p.preis / p.packs))}.` : "";
  return `<h2>Karten drin</h2><div class="drin">${feld(geld(p.drin), "im Schnitt")}${p.anteil == null ? "" : feld(anteil(p.anteil), "vom Preis") + (p.aehnlich == null ? "" : feld(anteil(p.aehnlich), "ähnlich alte Sets")) + (p.frueher == null ? "" : feld(anteil(p.frueher), "vor 3 Monaten"))}</div>${satz ? `<p class="leise fussnote">${satz}</p>` : ""}`;
}
// Wie es Sets erging, die im selben Alter ähnlich aussahen. Bewusst ohne Mittelwert: Im Test traf die Regel nicht öfter als drei zufällige Sets
const GLEICH = {top: "top-heavy", beliebt: "beliebt", preis: "teuer", chance: "schwer zu ziehen"};
function aehnlicheSets(p, alle) {
  if (!p.wie?.length) return "";
  const zeile = ([satz, v26, v52, m26, m52, gleiche]) => {
    const s = sealedSatz(satz), v = v52 ?? v26, ziel = alle.find(x => x.set === satz && x.art === p.art && !x.zusatz);
    return s ? `<li><button type="button" class="zeile" ${ziel ? `data-sealed="${ziel.id}"` : "disabled"}><span class="setLogo">${setLogo(s)}</span><span class="name">${h(s.name)}<small class="zusatz">${gleiche.length ? "ähnlich " + gleiche.slice(0, 2).map(g => GLEICH[g]).join(" und ") : "entfernt ähnlich"}</small></span><span class="wert"><span class="${farbe(v)}">${prozent(v)}</span><small>${v52 == null ? "nach ½ Jahr" : "nach 1 Jahr"}</small><small>Markt ${prozent(v52 == null ? m26 : m52)}</small></span></button></li>` : "";
  };
  return `<h2>Ähnliche Sets im selben Alter</h2><ul class="liste zweiSpalten">${p.wie.map(zeile).join("")}</ul><p class="leise fussnote">Rückblick mit US-Preisen, keine Vorhersage: Im Test sagten ähnliche Sets nicht mehr als drei zufällige.</p>`;
}
const URTEIL = {"günstig": "plus", normal: "", teuer: "minus"};
// Karten nach Cardmarket-Nummer: Die Nummer hier verschiebt sich mit neuen Sets
const ladeTreffer = async treffer => (await Promise.all(treffer.map(async ([nr, produkt, packs]) => {
  try { return {...await ladeKarte(LOKAL ? LOKAL.nummern([produkt])[0] : nr), packs}; } catch { return null; }
}))).filter(Boolean);
async function analyseSealed(anker) {
  const d = await ladeSealed(), p = d.produkte.find(x => x.id === z.p), karten = await ladeTreffer((d.treffer[p.set] || []).slice(0, 5));
  const alter = satz => (Date.parse(d.stand) - Date.parse(sealedSatz(satz).erschienen)) / TAG / 365.25, mal = w => zahl(w, w < 10 ? 1 : 0) + "×";
  const stab = (name, teil, wert, an) => `<p class="stab ${an ? "an" : ""}"><span>${name}</span><i><b style="width:${Math.max(2, teil)}%"></b></i><strong>${wert}</strong></p>`;
  const jung = alter(p.set) < .5 && p.urteil === "günstig";
  const inhalt = p.top5 == null ? '<p class="leise klarText">Für dieses Produkt gibt es keinen verlässlichen Vergleich: Der Inhalt ist gemischt, nicht gezählt oder der Preis unsicher.</p>'
    : `<table class="gegen"><thead><tr><td></td><th>Hier</th>${p.urteil ? "<th>Üblich</th>" : ""}</tr></thead><tbody><tr><th>Top 5 zum Preis</th><td>${mal(p.top5)}</td>${p.urteil ? `<td>${mal(p.topmitte)}</td>` : ""}</tr><tr><th>Mit Ziehchance</th><td class="${URTEIL[p.urteil] || ""}">${anteil(p.anteil)}</td>${p.urteil ? `<td>${anteil(p.mitte)}</td>` : ""}</tr></tbody></table>`;
  const b = d.beliebt?.[p.set], stufe = b?.[1];
  // Heutiger Preis je Alter statt einer Zahl „nach X Jahren“: Die geben die Daten nicht her
  const baender = [[0, 2], [2, 4], [4, 6], [6, 8], [8, 99]].map(([von, bis]) => {
    const w = d.produkte.filter(x => x.art === "Display" && !x.zusatz && x.preis && !x.zweifel && d.beliebt?.[x.set]?.[1] === stufe && alter(x.set) >= von && alter(x.set) < bis).map(x => x.preis).sort((x, y) => x - y);
    return {name: bis > 50 ? "ab 8 Jahre" : `${von}–${bis} Jahre`, n: w.length, mitte: w.length ? (w[w.length - 1 >> 1] + w[w.length >> 1]) / 2 : 0, an: alter(p.set) >= von && alter(p.set) < bis};
  }).filter(x => x.n), hoch = Math.max(...baender.map(x => x.mitte));
  const f = fenster(anker, `<h2 id="fensterTitel">${p.urteil ? `Im Vergleich <span class="${URTEIL[p.urteil]}">${p.urteil}</span>` : "Analyse"}</h2><div class="auswahl">${p.urteil ? `<p class="leise klarText">Platz ${p.platz} von ${p.von_sets} Sets ab 2020, nur ${SEALED[p.art]}.${jung ? " Noch vorläufig: Bei 7 von 10 neuen Sets sank der Kartenwert bis Monat 6." : ""}</p>` : ""}
    <h3>Inhalt zum Preis</h3>${inhalt}
    ${karten.length ? `<h3>Teuerste Karten</h3><ul class="topKarten">${karten.map(k => `<li><span>${h(k.name)}<small>1 von ${zahl(k.packs)} Boostern</small></span><b>${geld(k.preis)}</b></li>`).join("")}<li class="summe"><span>Zusammen</span><b>${geld(karten.reduce((x, k) => x + k.preis, 0))}</b></li>${p.preis ? `<li><span>${h(sealedName(p))}</span><b>${geld(p.preis)}</b></li>` : ""}</ul>` : ""}
    ${b ? `<h3>Set ist ${["beliebt", "mittel beliebt", "wenig beliebt"][stufe]}</h3><p class="leise klarText">Platz ${b[0]} von ${Object.keys(d.beliebt).length}</p>${stab("Pokémon", b[2], b[2])}${stab("Kartenpreise", b[3], b[3])}` : ""}
    ${baender.length > 1 ? `<h3>Was Displays solcher Sets heute kosten</h3>${baender.map(x => stab(`${x.name}<small>${x.n} ${x.n === 1 ? "Set" : "Sets"}</small>`, 100 * x.mitte / hoch, geld(Math.round(x.mitte / 100) * 100), x.an)).join("")}<p class="leise klarText">Rückblick USA: Alle 7 wenig beliebten Schwert-&-Schild-Sets kosteten nach spätestens 5 Jahren dauerhaft das 1,5-Fache des Ladenpreises. Meist half die Marktwelle 2024/25.</p>` : ""}
    <details><summary>Was bedeutet das?</summary><p class="erklaert">Mit Ziehchance: So viel vom Preis steckt im Schnitt an Karten im Produkt. Unter 100 % verlierst du beim Öffnen im Schnitt Geld. Günstig heißt mindestens 30 % mehr Inhalt fürs Geld als üblich, teuer mindestens 30 % weniger.</p><p class="erklaert">Ob es danach steigt, ist nur schwach belegt: In den USA lief das günstigste Drittel von Herbst 2025 bis 2026 im halben Jahr danach rund 7 Prozentpunkte besser als der Rest.</p><p class="erklaert">Beliebtheit: 100 ist das beste Set. Verglichen wird mit Sets derselben Zeit. Ältere Sets wurden viel seltener gedruckt, ihre Preise sind deshalb keine Vorhersage. Ziehchancen haben Sammler gezählt.</p></details></div>`, "einschaetzung");
  f.onclose = f.oncancel = f.oninput = f.onkeydown = null;
  f.onclick = e => { if (e.target === f) f.close(); };
}
async function zeigeTreffer(n, p, treffer) {
  const karten = await ladeTreffer(treffer);
  const feld = $("[data-treffer]");
  if (n !== lauf || !feld || !karten.length) return;
  const chance = packs => p.packs > 1 ? `${zahl(100 * (1 - (1 - 1 / packs) ** p.packs), 1)} %` : `1 von ${zahl(packs)}`;
  feld.innerHTML = `<h2>${p.packs ? "Was kann drin sein?" : "Beste Karten aus " + h(sealedSatz(p.set).name)}</h2><ul class="matches">${karten.map(k => `<li><button type="button" data-karte="${k.id}" data-set="${h(k.set)}">${bildHtml(k)}<b>${k.preis ? geld(k.preis) : "–"}</b><small>${chance(k.packs)}<span class="nurVorlesen"> ${h(k.name)}</span></small></button></li>`).join("")}</ul><p class="leise fussnote">${p.packs > 1 ? "Chance im ganzen Produkt" : "Chance je Booster"}, von Sammlern gezählt. Ohne einfache Karten.</p>`;
}
const ladeSealed = gepuffert(() => hole("paket/sealed"));
async function seiteSealed(n) {
  let d;
  try { d = await ladeSealed(); } catch (e) { if (n === lauf) $("#inhalt").innerHTML = leer(e.message); return; }
  if (n !== lauf) return;
  const satz = new Map(AUSWAHL.serien.flatMap(s => s.sets).map(s => [s.kuerzel, s])), ziel = $("#inhalt");
  const alle = d.produkte.filter(p => satz.has(p.set)), da = alle.find(p => p.id === z.p);
  if (da) {
    const s = satz.get(da.set), ab = Date.parse(da.von), punkte = da.k.map(([t, c]) => [ab + t * TAG, c]), reihe = p => d.arten.indexOf(p.art);
    const rest = alle.filter(p => p.set === da.set && p !== da).sort((a, b) => reihe(a) - reihe(b) || (b.preis || 0) - (a.preis || 0));
    ziel.innerHTML = '<div class="seite sealed"></div>';
    sealedTitel = s.name + " " + sealedName(da);
    const geschichte = LOKAL?.frage("setereignisse", {satz: da.set}) || [], ereignisse = geschichte.filter(e => e.x >= punkte[0]?.[0] && e.x <= punkte.at(-1)[0]);
    if (!LOKAL) datenKommen.then(() => { if (n === lauf && LOKAL) zeige(); }); // die Ereignisse kommen mit den Preisen
    kurvenTafel($(".sealed"), {oben: `<div class="leisteOben"><button type="button" class="rund" id="zurueck" aria-label="Zurück">${bildchen("zurueck")}</button><span></span><button type="button" class="rund" id="herz" aria-label="Merken" aria-pressed="${istGemerkt()}">${bildchen("herz")}</button></div><div class="setLogo">${setLogo(s)}</div>`, name: sealedName(da), inGeld: true, serien: [{name: sealedName(da), punkte}], von: punkte[0]?.[0], bis: punkte.at(-1)?.[0], ereignisse, zeitText: da.von ? "Seit " + kurzDatum(ab) : "",
      note: `<p class="leise">${!da.preis ? "Zu selten verkauft für einen Preis. " : da.zweifel ? "Preis unglaubwürdig niedrig. " : preisWackelt(da) ? "Lange nicht verkauft, Preis unsicher. " : ""}${da.preis ? "Typischer Verkaufspreis, alle Sprachen zusammen." : ""}</p>`,
      unten: `<p class="laeden"><a href="https://www.cardmarket.com/de/Pokemon/Products?idProduct=${+da.id}" target="_blank" rel="noopener">${bildchen("karten")}Cardmarket</a>${da.drin == null ? "" : `<button type="button" class="knopf" id="analyseSealed">${bildchen("analyse")}Analyse${da.urteil ? `<span class="${URTEIL[da.urteil]}">${da.urteil}</span>` : ""}</button>`}</p>${kartenDrin(da)}<div data-treffer></div>${geschichte.length ? `<h2>Was war bei diesem Set?</h2><ul class="topKarten">${geschichte.map(e => `<li><span>${h(e.titel)}</span><b>${e.monat ? kurzDatum(e.x).replace(/^1\. /, "") : kurzDatum(e.x)}</b></li>`).join("")}</ul>` : ""}${aehnlicheSets(da, alle)}${rest.length ? `<h2>Alles aus ${h(s.name)}</h2><ul class="liste zweiSpalten">${rest.map(p => sealedZeile(p, true)).join("")}</ul>` : ""}`});
    $(".sealed > .leer")?.remove(); // steht schon im Satz unter dem Namen
    if (d.treffer?.[da.set] && (da.art !== "Booster" || da.packs)) zeigeTreffer(n, da, d.treffer[da.set]);
    return;
  }
  if (!SEALED[z.art]) z.art = "Booster";
  if (!SEALED_SORTEN[z.sort]) z.sort = "neu-ab";
  const [feld, richtung] = z.sort.split("-"), dreh = richtung === "ab" ? -1 : 1, neu = (a, b) => satz.get(b.set).erschienen.localeCompare(satz.get(a.set).erschienen) || (b.preis || 0) - (a.preis || 0);
  const wert = {preis: p => p.preis, veraenderung: p => p.v, anteil: p => p.anteil}[feld], liste = alle.filter(p => p.art === z.art).sort((a, b) => wert ? (wert(a) == null) - (wert(b) == null) || dreh * (wert(a) - wert(b)) || neu(a, b) : neu(a, b));
  const seit = liste.map(p => p.von).filter(Boolean).sort()[0];
  ziel.innerHTML = `<div class="seite sealed"><h1>Sealed</h1><div class="leisteOben"><div class="chips">${d.arten.map(a => `<button type="button" data-art="${h(a)}" aria-pressed="${a === z.art}">${h(a)}</button>`).join("")}</div></div><div class="listenkopf"><span>${seit ? "Seit " + kurzDatum(Date.parse(seit)) : ""}</span><select id="sorte" aria-label="Sortierung">${Object.entries(SEALED_SORTEN).map(([w, name]) => `<option value="${w}" ${w === z.sort ? "selected" : ""}>${name}</option>`).join("")}</select></div>${(z.sort === "neu-ab" ? AUSWAHL.serien.map(s => [s.name, liste.filter(p => s.sets.includes(satz.get(p.set)))]) : [["", liste]]).filter(([, l]) => l.length).map(([name, l]) => `${name && `<h3>${h(name)}</h3>`}<ul class="liste zweiSpalten">${l.map(p => sealedZeile(p)).join("")}</ul>`).join("")}</div>`;
  const an = $(".chips [aria-pressed=true]"); an.parentNode.scrollLeft = an.offsetLeft - 60;
}

/* ---------- Datenbank ---------- */
/* ---------- Sets: alle auf einen Blick, dahinter die Karten als Bilder ---------- */
async function seiteSets(n) {
  if (z.s) return seiteSet(n);
  const male = bilder => { $("#inhalt").innerHTML = `<div class="seite setSeite"><div class="leisteOben"><div class="chips">${AUSWAHL.serien.map((s, i) => `<button type="button" data-sprung="${i}">${h(s.name)}</button>`).join("")}</div></div>${AUSWAHL.serien.map((s, i) => `<h2 id="serie${i}">${h(s.name)}</h2><div class="kacheln4 eng">${s.sets.map(x => `<button type="button" class="kachel" data-bilder="${h(x.kuerzel)}">${x.logo ? `<img class="logo" src="${h(x.logo)}" alt="" ${ladeArt(x.logo)} data-bild>` : bildHtml({bild: bilder[x.kuerzel]})}<span class="text">${h(x.name)}<small>${x.erschienen.slice(0, 4)}</small></span></button>`).join("")}</div>`).join("")}</div>`; };
  if (!LOKAL) male({}); // Bilder gibt es erst, wenn die Preise geladen sind
  const bilder = await hole("setbilder").catch(() => null);
  if (n === lauf && bilder) male(bilder);
}
// Die zuletzt gewählte Reihenfolge gilt für alle Sets und bleibt auf dem Gerät
const SETSORTEN = {preis: "Teuerste", nummer: "Kartennummer"};
let setSorte = "preis";
try { if (SETSORTEN[localStorage.getItem("chartizard-setsorte")]) setSorte = localStorage.getItem("chartizard-setsorte"); } catch { /* dann nach Preis */ }
function waehleSetSorte(wert) { setSorte = wert; try { localStorage.setItem("chartizard-setsorte", wert); } catch { /* gilt dann nur bis zum Schließen */ } }
async function seiteSet(n) {
  const satz = AUSWAHL.serien.flatMap(s => s.sets).find(x => x.kuerzel === z.s), karten = [];
  if (!satz) return gehe("sets", null, true);
  let brief = null;
  const wann = t => datum(Date.parse(t)), zeile = (name, wert) => wert ? `<p><span>${name}</span><b>${h(wert)}</b></p>` : "";
  const erschienen = ({de, int}) => de && int && de !== int ? `${wann(de)}\ninternational ${wann(int)}` : de || int ? wann(de || int) + (de === false ? ", nicht auf Deutsch" : de ? "" : " international") : "";
  const male = (unter, inhalt) => { $("#inhalt").innerHTML = `<div class="seite"><div class="leisteOben"><button type="button" class="rund" id="zurueck" aria-label="Zurück">${bildchen("zurueck")}</button><button type="button" class="knopf" data-verlauf="${h(z.s)}">Preisverlauf</button></div><h1>${h(satz.name)}</h1><p class="leise">${unter}${brief ? "" : (unter && ", ") + wann(satz.erschienen)}</p>${brief ? `<details class="steckbrief"><summary>${h(brief.satz)}</summary>${zeile("Erschienen", erschienen(brief))}${zeile("Art", brief.art)}${zeile("Zu haben", brief.zugang)}${zeile("Vorlage aus Japan", brief.vorlage)}${zeile("Ziehchance, inoffiziell", brief.chance?.replaceAll(" · ", "\n"))}</details>` : ""}${inhalt}</div>`; };
  if (!LOKAL) male("", leer("Lädt …"));
  try {
    for (let gesamt = 1; karten.length < gesamt;) {
      const a = await hole("karten", {f: {sets: [z.s]}, zeit: "jahr", sort: "preis", richtung: "ab", ab: karten.length});
      if (n !== lauf) return;
      gesamt = a.karten.length ? a.gesamt : 0; karten.push(...a.karten);
    }
    brief = await hole("steckbrief", {s: z.s}).catch(() => null);
    if (n !== lauf) return;
  } catch (e) { if (n === lauf) male("", leer(e.message)); return; }
  if (setSorte === "nummer") karten.sort((a, b) => b.nummer.localeCompare(a.nummer, "de", {numeric: true})); // höchste zuerst
  male((karten.length === 1 ? "1 Karte" : zahl(karten.length) + " Karten"), `<div class="listenkopf"><span></span><select id="sorte" aria-label="Sortierung">${Object.entries(SETSORTEN).map(([w, t]) => `<option value="${w}" ${w === setSorte ? "selected" : ""}>${t}</option>`).join("")}</select></div><div class="galerie">${karten.map(k => `<button type="button" data-karte="${k.id}" data-set="${h(k.set)}">${bildHtml(k)}<span class="nurVorlesen">${h(k.name)} ${h(k.nummer)}, </span><b>${k.preis ? geld(k.preis) : "–"}</b></button>`).join("")}</div>`);
}

async function seiteDatenbank(n) {
  const ziel = $("#inhalt");
  let s;
  try { s = await hole("stand"); } catch (e) { if (n === lauf) ziel.innerHTML = leer(e.message); return; }
  if (n !== lauf) return;
  ziel.innerHTML = `<div class="seite"><div class="leisteOben"><button type="button" class="rund" id="zurueck" aria-label="Zurück">${bildchen("zurueck")}</button></div><h1>Datenbank</h1><div class="zahlen"><p><b>${zahl(s.karten)}</b>Karten</p><p><b>${zahl(s.sets)}</b>Sets</p><p><b>${zahl(s.punkte_cm / 1e6, 1)} Mio.</b>Preise</p></div><p class="leise">Cardmarket, ${datum(Date.parse(s.von))} bis ${datum(Date.parse(s.bis_cm))}</p>
    <ul class="liste">${s.serien.map(x => `<li><button type="button" class="zeile" data-serie="${h(x.serie)}"><span class="name">${h(x.name)}<small>${x.von_jahr === x.bis_jahr ? x.von_jahr : x.von_jahr + " bis " + x.bis_jahr}</small></span><span class="wert">${zahl(x.karten)}<small class="leise">${x.mit_start ? zahl(x.mit_start) + " ab Tag 1" : "nicht ab Tag 1"}</small></span></button></li>`).join("")}</ul>
    <details><summary>Welche Karten sind drin?</summary><p class="erklaert">Alle Vollbild-Karten: Full Arts, Illustration Rares, Gold- und Regenbogenkarten, Galerie-Karten sowie alle V, VMAX und VSTAR.</p></details>
    <details><summary>Wie genau sind die Preise?</summary><p class="erklaert">Cardmarket mischt alle Sprachen und Zustände. Seit September 2026 zählt bei Karten, die es länger als ein halbes Jahr gibt, der Schnitt der Verkäufe der letzten 30 Tage, sonst der Trend von Cardmarket. Die Richtung stimmt gut, der genaue Preis einer deutschen Karte in Bestzustand kann abweichen.</p></details></div>`;
}

/* ---------- Suche ---------- */
let gesucht = ""; // nach dem Ansehen einer Karte steht der Text noch da
function suche(vergleich) {
  const karte = seite === "gruppe" && z.k != null, gruppen = !vergleich || !karte || !z.v?.length, einzeln = !vergleich || karte;
  const vorschlaege = !gruppen ? [] : [...[...AUSWAHL.pokemon].filter(p => p.rang).sort((a, b) => a.rang - b.rang).slice(0, 5).map(p => ({f: {dex: [p.dex]}, art: "Pokémon"})), ...AUSWAHL.serien.flatMap(s => s.sets).sort((a, b) => b.erschienen.localeCompare(a.erschienen)).slice(0, 4).map(s => ({f: {sets: [s.kuerzel]}, art: "Set"}))];
  // Scannen zum Vergleichen: Der Scanner hängt die neue Karte an die schon gezeigten an
  const schon = vergleich && karte && LOKAL ? [z.k, ...(z.v || [])].map(k => LOKAL.frage("karte/" + k).tcgdex_id).join("~") : "";
  const d = fenster(null, `<h2 id="fensterTitel" class="${vergleich ? "" : "nurVorlesen"}">${vergleich ? "Womit vergleichen?" : "Suche"}</h2><div class="suchzeile"><input class="feld" id="suchfeld" type="search" autocomplete="off" placeholder="${karte && vergleich && !gruppen ? "Karte" : "Pokémon, Set oder Karte"}" aria-label="Suchen">${vergleich && !schon || gast() ? "" : `<a class="rund" href="${bisasaldo("/static/scannen.html?ziel=graph" + (schon && "&mit=" + encodeURIComponent(schon)))}" aria-label="Karte scannen">${bildchen("kamera")}</a>`}<button type="button" class="klein" id="zu">Fertig</button></div><div class="auswahl" id="funde"></div>`, "suchfenster");
  let uhr, nr = 0, bis = 8, treffer = vorschlaege;
  const spaeter = f => { clearTimeout(uhr); if (LOKAL) f(); else uhr = setTimeout(f, 150); };
  const male = (karten, mehr) => { $("#funde").innerHTML = treffer.map((t, i) => `<button type="button" class="eintrag" data-gruppe="${i}"><span>${h(titel(t.f))}</span><span>${t.art}</span></button>`).join("") + (karten.length ? `<ul class="liste">${karten.map(k => zeileHtml(k, "beides")).join("")}</ul>` : "") + (mehr ? '<button type="button" class="mehrLaden" id="mehrFunde">Mehr</button>' : ""); };
  male([]);
  d.onclose = d.oncancel = null; $("#suchfeld").focus();
  const suchen = async () => {
    // „199/165“ steht so auf der Karte, die Datenbank kennt nur die 199
    const eingabe = $("#suchfeld")?.value.replace(/(\d)\s*\/\s*[a-z]*\d*/gi, "$1 ").trim(), n = ++nr;
    if (!eingabe) { treffer = vorschlaege; male([]); return; }
    const frage = q => Promise.all([einzeln && q.length > 1 ? hole("suche", {q, bis}) : {karten: []}, Promise.all((gruppen ? gruppenSuche(q) : []).map(t => t.pruefen ? hole("zahl", {f: t.f}).then(x => x.karten ? t : null) : t))]).then(([a, da]) => [a.karten, da.filter(Boolean), a.gesamt > a.karten.length]);
    try {
      let [karten, gruppe, mehr] = await frage(eingabe);
      const besser = !karten.length && !gruppe.length && berichtige(eingabe);
      if (besser) [karten, gruppe, mehr] = await frage(besser);
      if (n !== nr || !$("#funde")) return;
      treffer = gruppe; male(karten, mehr);
      if (!treffer.length && !karten.length) $("#funde").innerHTML = leer("Nichts gefunden.");
    } catch (e) { if (n === nr && $("#funde")) $("#funde").innerHTML = leer(e.message); }
  };
  d.oninput = () => { bis = 8; if (!vergleich) gesucht = $("#suchfeld").value; spaeter(suchen); };
  if (!vergleich && gesucht) { $("#suchfeld").value = gesucht; $("#suchfeld").select(); suchen(); }
  d.onkeydown = e => { if (e.key === "Enter" && e.target.id === "suchfeld") { e.preventDefault(); $("#funde button")?.click(); } };
  d.onclick = e => {
    if (e.target.closest("#zu")) gesucht = "";
    if (e.target === d || e.target.closest("#zu")) return d.close();
    if (e.target.id === "mehrFunde") { bis += 50; return suchen(); }
    const t = e.target.closest("[data-gruppe],[data-karte]");
    if (!t) return;
    d.close();
    if (t.dataset.karte) {
      const id = +t.dataset.karte;
      if (!vergleich) oeffneKarte(t); else if (id !== z.k && !(z.v || []).includes(id)) gehe("gruppe", {...z, rel: undefined, v: [...(z.v || []), id]}, !!z.v?.length); // der erste Vergleich ist ein eigener Schritt: Zurück führt wieder zur Karte
    } else {
      const {f} = treffer[t.dataset.gruppe];
      if (!vergleich) gehe("gruppe", {g: [f]}); else if (karte) gehe("gruppe", {...z, m: f}, true); else if (!z.g.some(x => gleich(sortiert(x), sortiert(f)))) gehe("gruppe", {...z, g: [...z.g, f]}, z.g.length > 1);
    }
  };
}

/* ---------- Steuerung ---------- */
const SEITEN = {entdecken: seiteEntdecken, gruppe: seiteGruppe, markt: seiteMarkt, gemerkt: seiteGemerkt, sammlung: seiteSammlung, neues: seiteNeues, beliebt: seiteBeliebt, sets: seiteSets, karte: seiteKarte, sealed: seiteSealed, datenbank: seiteDatenbank};
// Aus der Suche oder vom Markt: links steht dann das Set der Karte
function oeffneKarte(t) {
  const k = +t.dataset.karte;
  if (seite === "gruppe" && t.closest(".listenteil")) { const {v, von, bis, ...rest} = z; gehe("gruppe", {...rest, k}, !schmal()); }
  else gehe("gruppe", {g: [t.closest("[data-wunsch]") ? {besitz: "wunsch"} : {sets: [t.dataset.set]}], k});
}
async function zeige(neu) {
  if (abgemeldet) return;
  const teile = location.hash.slice(1).split("/"), vorher = z.k;
  let alt = {};
  try { if (teile[1]) alt = JSON.parse(decodeURIComponent(teile.slice(1).join("/"))); } catch { /* kaputter Link: Vorgabe zeigen */ }
  const [s, roh] = uebersetze(teile[0], alt), wechsel = s !== seite;
  seite = SEITEN[s] ? s : "entdecken";
  z = {...structuredClone(STANDARD[seite] || {}), ...roh};
  if (seite === "gruppe") { if (!Array.isArray(z.g) || !z.g.length) z.g = [{}]; if (!(z.a < z.g.length)) z.a = 0; if (!SORTEN[z.sort]) z.sort = "preis-ab"; }
  if (z.zeit && !ZEITEN.some(([w]) => w === z.zeit)) z.zeit = "jahr";
  const n = ++lauf;
  // Zurück bei offenem Filter verwirft die Auswahl, sonst würde sie auf die vorige Seite angewendet
  if ($("#fenster").open && !fensterBleibt) { $("#fenster").onclose = null; $("#fenster").close(); }
  fensterBleibt = false;
  $$("#menue a").forEach(a => a.dataset.seite === (["gruppe", "neues", "beliebt"].includes(seite) ? "entdecken" : seite === "datenbank" ? "markt" : seite === "sammlung" ? "gemerkt" : seite) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (neu && (wechsel || schmal() || vorher === z.k)) rolle().scrollTo(0, 0);
  if (TABLET.matches && (neu || vorher !== z.k)) $("#tafel")?.scrollTo(0, 0);
  await SEITEN[seite](n);
}
// Am Handy steht über der Liste noch der Graph: gleich bis zur Liste rollen
async function zurListe(zustand, ersetzen) { await gehe("gruppe", zustand, ersetzen); restListe?.(); if (schmal()) $(".listenteil")?.scrollIntoView(); }
const neuerFilter = (f, ersetzen) => { const {k, v, ...rest} = z; const neu = {...rest, g: z.g.map((x, i) => i === z.a ? f : x)}; if (ersetzen && !$(".listenteil.oben")) gehe("gruppe", neu, true); else zurListe(neu, ersetzen); };
document.addEventListener("click", async e => {
  const t = e.target.closest("button, a");
  if (!t || t.closest("dialog")) return;
  const w = t.dataset, f = z.g?.[z.a];
  if (w.seite) { e.preventDefault(); gehe(w.seite); }
  else if (w.karte) oeffneKarte(t);
  else if (w.zeit) gehe(seite, {...z, zeit: w.zeit, rel: undefined, von: undefined, bis: undefined}, true);
  else if (w.rel != null) gehe(seite, {...z, rel: 1, von: undefined, bis: undefined}, true);
  else if (w.mit) gehe(seite, {...z, m: t.ariaPressed === "true" ? "" : w.mit === "eigen" ? z.m : w.mit}, true);
  else if (t.id === "note") zeigeNote(t);
  else if (w.raus) sortiereAus(w.von, [...(OHNE[w.von] || []), +w.raus]);
  else if (w.zurueckholen) sortiereAus(w.zurueckholen, []);
  else if (w.wunschgruppe != null) gehe("gruppe", {g: [{besitz: "wunsch"}]});
  else if (w.bilder) gehe("sets", {s: w.bilder});
  else if (w.verlauf) gehe("gruppe", {g: [{sets: [w.verlauf]}]});
  else if (w.sprung) $("#serie" + w.sprung).scrollIntoView({behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
  else if (w.art) gehe("sealed", {...z, art: w.art}, true);
  else if (w.sealed) gehe("sealed", {...z, p: +w.sealed});
  else if (w.kachel) gehe("gruppe", {g: [START.kacheln[w.kachel].f]});
  else if (w.setvergleich) gehe("gruppe", gegenFruehere(w.setvergleich));
  else if (w.zumset) zurListe({g: [{sets: [w.zumset]}], zeit: z.zeit});
  else if (w.besitz) zurListe({g: [{besitz: w.besitz}], zeit: z.zeit});
  else if (w.form) zurListe({g: [{form: [w.form]}], zeit: z.zeit});
  else if (w.beliebt) gehe("beliebt", {dex: +w.beliebt});
  else if (w.dex) gehe("gruppe", {g: [{dex: [+w.dex]}]});
  else if (w.info) zeigeInfo(t, INFO[w.info]);
  else if (w.serie) gehe("gruppe", {g: [{serien: [w.serie]}], zeit: z.zeit || "jahr"});
  else if (w.selten != null) { const {seltenheit, ...rest} = f; neuerFilter(w.selten ? {...rest, seltenheit: [w.selten]} : rest, true); }
  else if (w.risiko) { const i = Number(w.risiko), neu = z.risiko?.includes(i) ? z.risiko.filter(x => x !== i) : [...(z.risiko || []), i]; gehe("gruppe", {...z, risiko: neu.length ? neu : undefined}, true); }
  else if (w.ohne) { const neu = {...f}; for (const x of BAUSTEINE.find(b => b.art === w.ohne).felder) delete neu[x]; neuerFilter(neu, true); }
  else if (w.wahl) { if (z.k == null) gehe(seite, {...z, a: +w.wahl}, true); else if (+w.wahl) gehe("gruppe", {...z, k: z.v[w.wahl - 1], v: undefined}); }
  else if (w.weg) {
    const i = +w.weg;
    if (z.k == null) gehe(seite, {...z, a: 0, g: z.g.filter((_, x) => x !== i)}, true);
    else { const [k, ...v] = [z.k, ...z.v].filter((_, x) => x !== i); gehe(seite, {...z, k, v: v.length ? v : undefined}, true); }
  }
  else if (t.id === "zurueck" || w.zurueck != null) zurueck();
  else if (t.id === "herz") { t.disabled = true; await merke(); t.disabled = false; }
  else if (t.id === "gekauft") gekauft(t).catch(x => melde(x.message));
  else if (t.id === "mehr") mehr(t);
  else if (t.id === "analyse") analyse(t);
  else if (t.id === "analyseSealed") analyseSealed(t).catch(x => melde(x.message));
  else if (t.classList.contains("held")) { const d = fenster(null, `<h2 id="fensterTitel" class="nurVorlesen">Karte</h2>${$("img", t).outerHTML}`, "kartenbild"); d.onclick = () => d.close(); d.onclose = d.oncancel = d.oninput = d.onkeydown = null; }
  else if (t.id === "rangliste") zurListe({g: [{}], sort: "note-ab"});
  else if (t.id === "suchen") suche();
  else if (t.id === "vergleichen") suche(true);
  else if (t.id === "filtern") frageFilter(t, f, "+", neu => neuerFilter(neu), x => hole("zahl", {f: x, mit_start: z.achse === "alter" ? 1 : 0}).then(a => a.karten));
  else if (t.id === "alleSets") gehe("markt", {...z, alle: z.alle ? undefined : 1}, true);
  else if (t.id === "dreheListe") gehe("markt", {...z, liste: z.liste ? undefined : "ab"}, true);
  else if (t.classList.contains("mehrLaden")) {
    restListe?.();
    const n = lauf; t.disabled = true;
    try { const a = await ladeListe(f, liste.length); if (n === lauf) { liste.push(...a.karten); $(".listenteil .liste").insertAdjacentHTML("beforeend", a.karten.map(k => zeileHtml(k, einSet(f))).join("")); t.hidden = !a.karten.length || liste.length >= a.gesamt; } } catch (x) { melde(x.message); }
    t.disabled = false;
  }
});
// Ein Tipp ins Leere geht zurück. Zwischen Knöpfen, in Listen und im Graphen zählt er nicht, dort wäre es nur ein Danebentippen.
// Hängt an #inhalt statt am Dokument: Das iPhone meldet Tipps auf leere Flächen sonst gar nicht.
$("#inhalt").addEventListener("click", e => {
  const t = e.target;
  if (!$("#zurueck") || e.detail > 1 || String(getSelection()) || t.closest("button, a, input, select, label, details, img, .kurve, .chips, .matches, .zeit, .laeden, .liste, .listenkopf, .reihe, .galerie") || [...t.childNodes].some(n => n.nodeType === 3 && n.data.trim())) return;
  zurueck();
});
document.addEventListener("change", e => { if (e.target.id === "sorte" && seite === "sets") { waehleSetSorte(e.target.value); zeige(); } else if (e.target.id === "sorte") gehe(seite, {...z, sort: e.target.value}, true); });
// Fehlende Bilder sollen nicht als kaputtes Symbol erscheinen
document.addEventListener("error", e => { if (e.target.dataset?.bild !== undefined) e.target.replaceWith(Object.assign(document.createElement("span"), {className: "ohneBild"})); }, true);
document.addEventListener("keydown", e => { if (e.key === "/" && !/INPUT|SELECT/.test(e.target.tagName) && !$("#fenster").open) { e.preventDefault(); suche(); } });
history.scrollRestoration = "manual";
// Zurück schließt zuerst das offene Fenster: der Schritt wird dafür wieder vorgespult
let schritt = history.state?.n || 0, nurFenster = false;
addEventListener("popstate", async e => {
  const weg = schritt - (e.state?.n || 0);
  if (nurFenster) { nurFenster = false; if (!weg) return; }
  if (weg > 0 && $("#fenster").open) { $("#fenster").onclose = null; $("#fenster").close(); nurFenster = true; history.go(weg); return; }
  schritt = e.state?.n || 0;
  const y = e.state?.y; await zeige(); if (y) restListe?.(); rolle().scrollTo(0, y || 0);
});

/* ---------- Start: sofort mit dem letzten Stand, danach auffrischen ---------- */
const ABLAGE = "kartenboerse-3";
let ablage = {}, beruehrt = false;
try { ablage = JSON.parse(localStorage.getItem(ABLAGE)) || {}; } catch { /* ohne Ablage dauert der Start nur länger */ }
function legeAb(neu) { ablage = neu; try { localStorage.setItem(ABLAGE, JSON.stringify(neu)); } catch { /* voll oder gesperrt */ } }
function uebernimm({start, gemerkt: g, sammlung}) { START = start; AUSWAHL = start.auswahl; GEMERKT = g; SAMMLUNG = sammlung; LOKAL?.setzeSammlung(sammlung); }
async function frischAuf() {
  let neu;
  try {
    const [start, g, sammlung] = await Promise.all(["paket/start", "gespeichert", "sammlung"].map(p => hole(p)));
    if (abgemeldet) return;
    if (sammlung.gast && (ablage.konto || ablage.sammlung && !ablage.sammlung.gast)) return zeigeAnmeldung(true);
    neu = sammlung.gast ? {start, gemerkt: gastGemerkt(), sammlung: gastSammlung()} : {start, gemerkt: g, sammlung};
  }
  catch (e) { if (!START && !abgemeldet) $("#inhalt").innerHTML = leer(e.message); return; }
  if (gleich(neu, ablage)) return;
  const erste = !START;
  legeAb(neu); uebernimm(neu);
  if (erste) zeige(); else nochmal();
}
wischbar($("#fenster"));
// Gedreht oder Bildschirmtastatur offen: Das Fenster rückt in den sichtbaren Teil
visualViewport?.addEventListener("resize", () => {
  if (TABLET.matches) document.documentElement.style.setProperty("--sicht", sichtHoehe() + "px");
  if ($("#fenster").open) passeEin.call($("#fenster"));
});
addEventListener("pointerdown", () => { beruehrt = true; }, {once: true, capture: true});
if (ablage.start) { uebernimm(ablage); zeige(); }
frischAuf();
// Die Logos aller Sets (rund 2 MB, danach ein Jahr im Browser) in Ruhe vorab holen, sonst tröpfeln sie beim Öffnen von „Sets“ einzeln ein
setTimeout(() => START?.auswahl.serien.forEach(s => s.sets.forEach(x => x.logo && behalte(x.logo))), 3000);
// Vom Startbildschirm geöffnet bleibt die Seite tagelang stehen: beim Zurückkommen neue Preise und die Wunschliste holen
document.addEventListener("visibilitychange", () => { if (document.hidden) return; if (abgemeldet) fetch("api/sammlung").then(a => a.json()).then(s => { if (!s.gast && s.besitz) location.reload(); }).catch(() => {}); else { frischAuf(); arbeiter?.postMessage("pruefe"); navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}); } });
if (navigator.serviceWorker) {
  const vorher = navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js").catch(() => { /* dann kommt die Oberfläche eben jedes Mal übers Netz */ });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!vorher) return;
    if (!beruehrt) return location.reload();
    // Mitten in der Bedienung nicht neu laden, sondern anbieten
    $("#fassung").textContent = "Neue Version laden"; $("#fassung").classList.add("neu");
  });
}
// Ohne Anmeldung führt die Versionsnummer zur Anmeldung in Bisasaldo
$("#fassung").onclick = () => gast() && !OFFEN && !abgemeldet && !$("#fassung").classList.contains("neu") ? zeigeAnmeldung() : location.reload();
