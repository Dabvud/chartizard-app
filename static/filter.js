"use strict";
// Filter, Gruppennamen und Gruppensuche. Jeder Baustein öffnet genau ein Fenster mit einer Frage.
const $ = (s, wo = document) => wo.querySelector(s), $$ = (s, wo = document) => [...wo.querySelectorAll(s)];
const h = t => String(t ?? "").replace(/[&<>"']/g, z => `&#${z.charCodeAt(0)};`);
// Ein neues Zahlenformat anzulegen dauert länger als das ganze Diagramm: je Stellenzahl nur eins
const FORMATE = [], zahl = (n, stellen = 0) => (FORMATE[stellen] ??= new Intl.NumberFormat("de-DE", {minimumFractionDigits: stellen, maximumFractionDigits: stellen})).format(n);
const REGIONEN = ["Kanto", "Johto", "Hoenn", "Sinnoh", "Einall", "Kalos", "Alola", "Galar", "Paldea"];
let AUSWAHL; // Antwort von /api/auswahl

const euro = cent => zahl(cent / 100, cent % 100 ? 2 : 0) + " €";
const aufzaehlung = (namen, einheit) => namen.length <= 2 ? namen.join(" oder ") : namen.length + " " + einheit;
const spanne = ([a, b], text) => a != null && b != null ? text(a) + " bis " + text(b) : a != null ? "ab " + text(a) : "bis " + text(b);
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ZEIT_TEXT = {90: "in 90 Tagen", jahr: "in 1 Jahr", max: "seit Beginn"};

function genText(gens) {
  const g = [...gens].sort((a, b) => a - b), kette = g.at(-1) - g[0] === g.length - 1;
  return "Gen " + (g.length === 1 ? g[0] : kette && g.length > 2 ? g[0] + " bis " + g.at(-1) : g.slice(0, -1).join(", ") + " und " + g.at(-1));
}
function setText(f) {
  const serien = (f.serien || []).map(s => AUSWAHL.serien.find(x => x.serie === s)?.name || s);
  const sets = (f.sets || []).map(k => AUSWAHL.serien.flatMap(s => s.sets).find(x => x.kuerzel === k)?.name || k);
  return aufzaehlung([...serien, ...sets], !serien.length ? "Sets" : !sets.length ? "Serien" : "Sets und Serien");
}
function verlaufText(v) {
  const richtung = v.min != null && v.max != null ? `zwischen ${v.min} und ${v.max} %` : v.min != null ? v.min > 0 ? `über ${v.min} % gestiegen` : v.min === 0 ? "gestiegen" : `höchstens ${-v.min} % gefallen` : v.max < 0 ? `über ${-v.max} % gefallen` : v.max === 0 ? "gefallen" : `höchstens ${v.max} % gestiegen`;
  return ZEIT_TEXT[v.zeit] + " " + richtung;
}
const alterText = ([a, b]) => { const t = n => n % 365 === 0 ? n / 365 + (n === 365 ? " Jahr" : " Jahren") : n + " Tagen"; return a != null && b != null ? `vor ${t(a)} bis ${t(b)}` : a != null ? "vor mehr als " + t(a) : "in den letzten " + t(b); };

const SELTEN = {"Hyper/Gold": "Gold", "Ultra/FullArt": "Full Art", AltArt: "Alternative Art", DoubleRare: "Doppelselten", AceSpec: "Ass-Klasse"};
const seltenName = s => SELTEN[s] || s;
// „erholt“ fehlt mit Absicht: Das Etikett passte nur bei 2 von 25 Kurven. Alte Links und gemerkte Gruppen damit gehen weiter
const FORMEN = {faellt: ["fällt noch", "in 3 Monaten über 10 % gefallen"], boden: ["am Boden", "tief gefallen, seit 6 Monaten ruhig"], hoch: ["nahe am Hoch", "fast am besten Preis"], stabil: ["nie weit unter Start", "höchstens 20 % unter Start"]};
const BESITZ = {ja: "Meine Sammlung", nein: "Was mir fehlt", wunsch: "Wunschliste"};

// Reihenfolge = Reihenfolge im Namen der Gruppe; vorn = steht im Filterfenster gleich oben
const BAUSTEINE = [
  {art: "besitz", vorn: 5, felder: ["besitz"], get name() { return gast() ? BESITZ.wunsch : BESITZ.ja; }, text: f => BESITZ[f.besitz], frage: "Welche Karten?"},
  {art: "dex", vorn: 1, felder: ["dex"], name: "Pokémon", text: f => aufzaehlung(f.dex.map(d => AUSWAHL.pokemon.find(p => p.dex === d)?.name || "Nr. " + d), "Pokémon"), frage: "Welches Pokémon?"},
  {art: "gens", felder: ["gens"], name: "Generation", text: f => genText(f.gens), frage: "Welche Generation?"},
  {art: "sets", vorn: 2, felder: ["serien", "sets"], name: "Set", text: setText, frage: "Welches Set?"},
  {art: "seltenheit", vorn: 3, felder: ["seltenheit"], name: "Seltenheit", text: f => aufzaehlung(f.seltenheit.map(seltenName), "Seltenheiten"), frage: "Welche Seltenheit?"},
  {art: "typen", felder: ["typen"], name: "Typ", text: f => aufzaehlung(f.typen, "Typen"), frage: "Welcher Typ?"},
  {art: "illustrator", felder: ["illustrator"], name: "Illustrator", text: f => aufzaehlung(f.illustrator, "Illustratoren"), frage: "Wer hat sie gezeichnet?"},
  {art: "alter", felder: ["alter"], name: "Alter", text: f => "erschienen " + alterText(f.alter), frage: "Wann erschienen?"},
  {art: "preis", vorn: 4, felder: ["preis"], name: "Preis", text: f => spanne(f.preis, euro), frage: "Was kostet sie heute?"},
  {art: "start", felder: ["start"], name: "Preis am Anfang", text: f => "Start " + spanne(f.start, euro), frage: "Was kostete sie in der ersten Woche?"},
  {art: "verlauf", felder: ["verlauf"], name: "Gestiegen oder gefallen", text: f => verlaufText(f.verlauf), frage: "Gestiegen oder gefallen?"},
  {art: "form", felder: ["form"], name: "Verlaufstyp", text: f => aufzaehlung(f.form.map(x => FORMEN[x]?.[0] || x), "Verläufe"), frage: "Wie sieht der Verlauf aus?"},
];
const aktiv = f => BAUSTEINE.filter(b => b.felder.some(x => f[x] != null));
const titel = f => f.ids ? "Auswahl" : aktiv(f).map(b => (["dex", "gens", "sets", "seltenheit"].includes(b.art) ? " " : ", ") + b.text(f)).join("").replace(/^,? /, "") || "Alle Karten";

const einfach = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
const SELTEN_WORTE = {sir: "SIR", ir: "IR", gold: "Hyper/Gold", fullart: "Ultra/FullArt", altart: "AltArt", shiny: "Shiny", promo: "Promo"};
const FUELL = new Set(["alle", "aller", "karte", "karten", "aus", "von", "trend", "der", "die", "den"]);
// Versteht „Pikachu“, „Pikachus“, „SIR Prismatische“, „Pikachu 151“ und „Gen 1 Gold“. pruefen: Kombination, die es vielleicht nicht gibt
function gruppenSuche(q) {
  const basis = {};
  const worte = einfach(q).replace(/special illustration rares?/g, "sir").replace(/illustration rares?/g, "ir").replace(/full ?arts?/g, "fullart").replace(/\balt(ernat(iv)?e)?[ -]?arts?\b/g, "altart").replace(/(\S)[ -](ex|gx|v|vmax|vstar)\b/g, "$1")
    .replace(/\bgen(eration)? ?([1-9])\b/g, (_, __, g) => { basis.gens = [+g]; return ""; }).split(/\s+/).filter(w => w && !FUELL.has(w))
    .filter(w => { const s = SELTEN_WORTE[w] || SELTEN_WORTE[w.replace(/s$/, "")]; if (s) basis.seltenheit = [s]; return !s; });
  const pruefen = Object.keys(basis).length > 0;
  if (!worte.length) return pruefen ? [{f: basis, art: "Gruppe", pruefen}] : [];
  const drin = (text, w) => text.includes(w) || w.length > 3 && w.endsWith("s") && text.includes(w.slice(0, -1));
  const pokemon = ws => AUSWAHL.pokemon.filter(p => ws.every(w => drin(einfach(p.name), w))).sort((a, b) => einfach(b.name).startsWith(ws[0]) - einfach(a.name).startsWith(ws[0]) || (a.rang || 9999) - (b.rang || 9999));
  const sets = ws => AUSWAHL.serien.flatMap(s => s.sets).filter(s => ws.every(w => drin(einfach(s.name), w)) || ws.join("") === einfach(s.kuerzel));
  const serien = AUSWAHL.serien.filter(s => worte.every(w => drin(einfach(s.name), w)));
  const treffer = [...pokemon(worte).slice(0, 4).map(p => ({f: {dex: [p.dex], ...basis}, art: "Pokémon", pruefen})), ...sets(worte).slice(0, 4).map(s => ({f: {sets: [s.kuerzel], ...basis}, art: "Set", pruefen})), ...serien.slice(0, 2).map(s => ({f: {serien: [s.serie], ...basis}, art: "Serie", pruefen}))];
  for (let i = 1; i < worte.length && !treffer.length; i++) for (const [a, b] of [[worte.slice(0, i), worte.slice(i)], [worte.slice(i), worte.slice(0, i)]])
    for (const p of pokemon(a).slice(0, 2)) for (const s of sets(b).slice(0, 2)) treffer.push({f: {dex: [p.dex], sets: [s.kuerzel], ...basis}, art: "Gruppe", pruefen: true});
  return treffer.slice(0, 6);
}

// Tippfehler: ersetzt Wörter, die nirgends vorkommen, durch das ähnlichste Pokémon- oder Setwort („glurack“ → „glurak“). null = nichts gefunden
// shortcut: kennt keine Trainer und keine englischen Namen, erweitern sobald danach mit Tippfehlern gesucht wird
function berichtige(q) {
  const kennt = [...new Set([...AUSWAHL.pokemon, ...AUSWAHL.serien.flatMap(s => s.sets)].flatMap(x => einfach(x.name).split(/[^\p{L}\d]+/u)).filter(w => w.length > 3))];
  // Fehlende, falsche oder doppelte Buchstaben bis zum besten Wortanfang: So hilft es schon beim Tippen
  const abstand = (w, wort) => {
    let reihe = [...Array(wort.length + 1).keys()];
    for (let i = 1; i <= w.length; i++) reihe = reihe.reduce((neu, _, j) => [...neu, j ? Math.min(reihe[j] + 1, neu[j - 1] + 1, reihe[j - 1] + (w[i - 1] !== wort[j - 1])) : i], []);
    return Math.min(...reihe) + Math.abs(w.length - wort.length) / 100;
  };
  const neu = einfach(q).split(/\s+/).map(w => {
    if (w.length < 4 || /\d/.test(w) || kennt.some(x => x.includes(w))) return w;
    const [weit, wort] = kennt.reduce((a, x) => { const d = abstand(w, x); return d < a[0] ? [d, x] : a; }, [w.length > 7 ? 3 : 2, w]);
    return weit < (w.length > 7 ? 3 : 2) ? wort : w;
  }).join(" ");
  return neu === einfach(q).split(/\s+/).join(" ") ? null : neu;
}

// „1.234,50 €“, „12,5“ und „12.50“ → Zahl, sonst null
const leseZahl = t => { const w = t.replace(/[\s€]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); return w === "" || !Number.isFinite(+w) ? null : +w; };

// Die Bildschirmtastatur verkleinert nur den visualViewport; scale rechnet Zoomen mit zwei Fingern heraus
const sichtHoehe = () => window.visualViewport ? visualViewport.height * visualViewport.scale : innerHeight;
function passeEin() {
  if (innerWidth <= 800) return;
  this.style.top = Math.max(12, Math.min(parseFloat(this.style.top) || 12, sichtHoehe() - this.offsetHeight - 12)) + "px";
  this.style.left = Math.max(12, Math.min(parseFloat(this.style.left) || 12, innerWidth - this.offsetWidth - 12)) + "px";
}
function fenster(anker, html, klasse = "") {
  const d = $("#fenster");
  if (d.open) d.close();
  d.className = klasse;
  d.style.translate = d.style.transition = "";
  d.innerHTML = html;
  // Sonst bekommt der erste Knopf den Fokus und auf dem iPhone einen blauen Rahmen
  const titel = $("#fensterTitel", d);
  if (titel) { titel.tabIndex = -1; titel.autofocus = true; }
  d.showModal();
  if (innerWidth > 800) {
    const r = anker?.isConnected ? anker.getBoundingClientRect() : {left: (innerWidth - d.offsetWidth) / 2, bottom: 90};
    d.style.left = r.left + "px";
    d.style.top = r.bottom + 8 + "px";
    passeEin.call(d);
    d.addEventListener("toggle", passeEin, true); // Aufgeklapptes macht das Fenster höher
  }
  return d;
}

// Runterwischen schließt das Fenster wie ein Tipp daneben. Ist der Inhalt gerollt, rollt er erst zurück nach oben
function wischbar(d) {
  let von = null, weg = 0;
  const lass = () => { von = null; weg = 0; d.style.translate = d.style.transition = ""; };
  d.addEventListener("touchstart", e => {
    if (von) lass();
    let x = e.target;
    while (x !== d && !(x.scrollTop > 0)) x = x.parentElement;
    if (d.open && x === d && e.touches.length === 1) von = {x: e.touches[0].clientX, y: e.touches[0].clientY, zeit: e.timeStamp};
  }, {passive: true});
  d.addEventListener("touchmove", e => {
    if (!von) return;
    if (e.touches.length > 1 || !e.cancelable) return lass();
    const dx = e.touches[0].clientX - von.x, dy = e.touches[0].clientY - von.y;
    if (!von.zieht) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
      if (dy <= Math.abs(dx)) { von = null; return; }
      von.zieht = true; d.style.transition = "none";
    }
    e.preventDefault();
    weg = Math.max(0, dy);
    d.style.translate = `0 ${weg}px`;
  }, {passive: false});
  d.addEventListener("touchend", e => {
    const zu = von?.zieht && d.open && (weg > Math.min(120, d.offsetHeight / 3) || weg > 20 && weg / (e.timeStamp - von.zeit) > .3);
    if (von) lass();
    if (zu) { d.style.translate = "0 100dvh"; d.close(); }
  });
  d.addEventListener("touchcancel", lass);
}

const STUFEN = {
  preis: [["ab 5 €", [500, null]], ["ab 10 €", [1000, null]], ["ab 20 €", [2000, null]], ["ab 50 €", [5000, null]], ["ab 100 €", [10000, null]], ["5 bis 50 €", [500, 5000]], ["unter 5 €", [null, 499]], ["unter 20 €", [null, 1999]]],
  alter: [["Letzte 90 Tage", [null, 90]], ["Letztes Jahr", [null, 365]], ["Letzte 2 Jahre", [null, 730]], ["Vor 1 bis 3 Jahren", [365, 1095]], ["Vor mehr als 3 Jahren", [1095, null]], ["Vor mehr als 5 Jahren", [1825, null]]],
  verlauf: [["Gestiegen", [0, null]], ["Über 20 % gestiegen", [20, null]], ["Über 50 % gestiegen", [50, null]], ["Verdoppelt", [100, null]], ["Gefallen", [null, 0]], ["Über 20 % gefallen", [null, -20]], ["Über 50 % gefallen", [null, -50]], ["Kaum bewegt", [-5, 5]]],
};
STUFEN.start = STUFEN.preis;

// Öffnet die Frage zu einem Baustein; fertig(f) bekommt den neuen Filter. zaehle(f) liefert die Trefferzahl.
function frageFilter(anker, f, art, fertig, zaehle) {
  if (art === "+") {
    const zeile = b => { const an = b.felder.some(x => f[x] != null); return `<button type="button" class="eintrag" data-art="${b.art}"><span>${b.name}</span><span class="${an ? "gesetzt" : ""}">${an ? h(b.text(f)) : "›"}</span></button>`; };
    const vorn = BAUSTEINE.filter(b => b.vorn).sort((a, b) => a.vorn - b.vorn), rest = BAUSTEINE.filter(b => !b.vorn);
    const d = fenster(anker, `<h2 id="fensterTitel">Filter</h2><div class="auswahl">${vorn.map(zeile).join("")}<details${rest.some(b => aktiv(f).includes(b)) ? " open" : ""}><summary>Weitere</summary>${rest.map(zeile).join("")}</details></div>${aktiv(f).length ? '<div class="fuss"><span class="leise"></span><button type="button" class="knopf" id="allesWeg">Alle entfernen</button></div>' : ""}`);
    d.onclose = d.oncancel = d.oninput = d.onkeydown = null;
    d.onclick = e => { const k = e.target.closest("[data-art]"); if (k) frageFilter(anker, f, k.dataset.art, fertig, zaehle); else if (e.target.id === "allesWeg") { d.close(); fertig({}); } else if (e.target === d) d.close(); };
    return;
  }
  const b = BAUSTEINE.find(x => x.art === art), vorher = JSON.stringify(f);
  let neu = structuredClone(f), abbruch = false;
  const setze = (feld, wert) => { if (wert == null || Array.isArray(wert) && (!wert.length || wert.every(x => x == null))) delete neu[feld]; else neu[feld] = wert; };
  const wechsle = (feld, wert) => { const l = neu[feld] || []; setze(feld, l.some(x => x === wert) ? l.filter(x => x !== wert) : [...l, wert]); };
  const an = ja => `aria-pressed="${!!ja}"`, bereich = STUFEN[art];
  const kachel = (feld, wert, titel, klein) => `<button type="button" data-feld="${feld}" data-wert="${h(JSON.stringify(wert))}" ${an((neu[feld] || []).includes(wert))}>${h(titel)}${klein ? `<small>${h(klein)}</small>` : ""}</button>`;
  const zeile = (feld, wert, titel, rechts, klasse = "") => `<button type="button" class="eintrag ${klasse}" data-feld="${feld}" data-wert="${h(JSON.stringify(wert))}" ${an((neu[feld] || []).includes(wert))}><span>${h(titel)}</span><span>${rechts}</span></button>`;
  const karten = n => zahl(n) + (n === 1 ? " Karte" : " Karten");
  const vonBis = () => { const w = art === "verlauf" ? neu.verlauf && [neu.verlauf.min, neu.verlauf.max] : neu[art]; const t = art === "alter" ? 365 : art === "verlauf" ? 1 : 100; return (w || [null, null]).map(x => x == null ? "" : String(+(x / t).toFixed(2)).replace(".", ",")); };
  const einheit = {alter: "Jahre", verlauf: "%"}[art] || "€";

  const inhalt = suche => {
    const passt = t => einfach(t).includes(suche);
    if (art === "gens") return `<div class="kacheln">${REGIONEN.map((r, i) => kachel("gens", i + 1, "Gen " + (i + 1), r)).join("")}</div>`;
    if (art === "typen") return `<div class="kacheln">${AUSWAHL.typen.map(t => kachel("typen", t.name, t.name)).join("")}</div>`;
    if (art === "seltenheit") return `<div class="kacheln breit">${AUSWAHL.seltenheiten.map(s => kachel("seltenheit", s.schluessel, seltenName(s.schluessel), karten(s.karten))).join("")}</div>`;
    if (art === "form") return `<div class="kacheln breit">${Object.entries(FORMEN).map(([w, [t, klein]]) => kachel("form", w, t[0].toUpperCase() + t.slice(1), klein)).join("")}</div>`;
    if (art === "besitz") return `<div class="kacheln breit">${Object.entries(BESITZ).filter(([w]) => w === "wunsch" || !gast()).map(([w, t]) => `<button type="button" data-besitz="${w}" ${an(neu.besitz === w)}>${t}</button>`).join("")}</div>`;
    if (art === "sets") return AUSWAHL.serien.map(s => { const sets = s.sets.filter(x => !suche || passt(x.name + " " + x.kuerzel + " " + s.name)); return sets.length ? zeile("serien", s.serie, s.name, "ganze Serie", "serie") + sets.map(x => zeile("sets", x.kuerzel, x.name, h(x.kuerzel) + ", " + x.erschienen.slice(0, 4))).join("") : ""; }).join("") || '<p class="leer">Kein Set gefunden.</p>';
    if (art === "dex" || art === "illustrator") {
      const alle = art === "dex" ? AUSWAHL.pokemon.map(p => [p.dex, p.name, p.karten]) : AUSWAHL.illustratoren.map(i => [i.name, i.name, i.karten]), gewaehlt = neu[art] || [];
      const treffer = (suche ? alle.filter(x => passt(x[1])) : [...alle].sort((a, b) => b[2] - a[2])).sort((a, b) => gewaehlt.includes(b[0]) - gewaehlt.includes(a[0]));
      return treffer.slice(0, 60).map(x => zeile(art, x[0], x[1], karten(x[2]))).join("") + (treffer.length > 60 ? '<p class="leise" style="padding:10px 12px">Tipp den Namen oben ein, um mehr zu finden.</p>' : "") || '<p class="leer">Nichts gefunden.</p>';
    }
    const wert = art === "verlauf" ? neu.verlauf && [neu.verlauf.min ?? null, neu.verlauf.max ?? null] : neu[art], [von, bis] = vonBis();
    return (art === "verlauf" ? `<div class="schalter" style="margin-bottom:12px">${[["90", "90 Tage"], ["jahr", "1 Jahr"], ["max", "Max"]].map(([z, t]) => `<button type="button" data-vzeit="${z}" ${an((neu.verlauf?.zeit || "jahr") === z)}>${t}</button>`).join("")}</div>` : "") +
      `<div class="kacheln">${bereich.map(([t, w]) => `<button type="button" data-stufe="${h(JSON.stringify(w))}" ${an(gleich(w, wert))}>${t}</button>`).join("")}</div>
      <div class="vonbis"><label>Von (${einheit})<input class="feld" id="von" inputmode="decimal" autocomplete="off" value="${von}"></label><label>Bis (${einheit})<input class="feld" id="bis" inputmode="decimal" autocomplete="off" value="${bis}"></label></div>`;
  };

  const mitSuche = ["sets", "dex", "illustrator"].includes(art);
  const d = fenster(anker, `<h2 id="fensterTitel">${b.frage}</h2>${mitSuche ? '<input class="feld" id="filterSuche" type="search" placeholder="Name eintippen" autocomplete="off" aria-label="Suchen">' : ""}<div class="auswahl">${inhalt("")}</div>
    <div class="fuss"><span class="leise" id="treffer" aria-live="polite"></span>${b.felder.some(x => f[x] != null) ? '<button type="button" class="knopf" id="entfernen">Entfernen</button>' : ""}<button type="button" class="knopf voll" id="fertig">Fertig</button></div>`);
  let uhr, lauf = 0;
  const zeigeZahl = () => { clearTimeout(uhr); uhr = setTimeout(async () => { const n = ++lauf, w = await zaehle(neu).catch(() => null); if (n === lauf && w != null && $("#treffer")) $("#treffer").textContent = karten(w); }, 120); };
  const suchwort = () => einfach(($("#filterSuche")?.value || "").trim());
  const male = () => { const feld = $(".auswahl", d), y = feld.scrollTop, fokus = document.activeElement?.dataset?.wert; feld.innerHTML = inhalt(suchwort()); feld.scrollTop = y; if (fokus) $$("[data-wert]", feld).find(x => x.dataset.wert === fokus)?.focus({preventScroll: true}); zeigeZahl(); };
  zeigeZahl();
  d.onclick = e => {
    const t = e.target.closest("button");
    if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); return; }
    if (!t) return;
    if (t.id === "fertig") return d.close();
    if (t.id === "entfernen") { for (const x of b.felder) delete neu[x]; return d.close(); }
    if (t.dataset.feld) wechsle(t.dataset.feld, JSON.parse(t.dataset.wert));
    else if (t.dataset.besitz) setze("besitz", neu.besitz === t.dataset.besitz ? null : t.dataset.besitz);
    else if (t.dataset.vzeit) neu.verlauf = {min: 0, max: null, ...neu.verlauf, zeit: t.dataset.vzeit};
    else if (t.dataset.stufe) { const w = JSON.parse(t.dataset.stufe); setze(art, art === "verlauf" ? {zeit: neu.verlauf?.zeit || "jahr", min: w[0], max: w[1]} : w); }
    male();
  };
  d.oninput = e => {
    if (e.target.id === "filterSuche") { $(".auswahl", d).innerHTML = inhalt(suchwort()); return; }
    if (e.target.id !== "von" && e.target.id !== "bis") return;
    const faktor = art === "alter" ? 365 : art === "verlauf" ? 1 : 100;
    const [von, bis] = ["#von", "#bis"].map(s => { const t = leseZahl($(s).value); return t == null || art === "verlauf" ? t : Math.max(0, Math.round(t * faktor)); });
    setze(art, von == null && bis == null ? null : art === "verlauf" ? {zeit: neu.verlauf?.zeit || "jahr", min: von, max: bis} : [von, bis]);
    $$("[data-stufe]", d).forEach(k => k.setAttribute("aria-pressed", "false"));
    zeigeZahl();
  };
  d.onkeydown = e => { if (e.key === "Enter" && e.target.tagName === "INPUT") d.close(); };
  d.oncancel = () => { abbruch = true; };
  // „close“ des vorigen Fensters kommt erst an, wenn dieses schon offen ist
  d.onclose = () => { if (d.open) return; d.onclose = null; clearTimeout(uhr); if (!abbruch && JSON.stringify(neu) !== vorher) fertig(neu); };
  if (mitSuche && matchMedia("(pointer: fine)").matches) $("#filterSuche").focus();
}

if (typeof module !== "undefined") module.exports = {genText, spanne, euro, verlaufText, alterText, titel, gruppenSuche, berichtige, leseZahl, wischbar, setzeAuswahl: a => { AUSWAHL = a; }};
