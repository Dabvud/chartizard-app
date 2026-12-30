"use strict";
// Rechnet im Browser genau das, was sonst der Server rechnet (boerse/rechnen.py), nur ohne Weg übers Netz.
// Antworten haben dieselbe Form wie die der Schnittstelle. Läuft im Hintergrund (daten.js), auf der Seite und in den Tests.
const Rechner = (() => {
  const NULLTAG = Date.UTC(2000, 0, 1), TAG_MS = 864e5, MINDESTENS = 10, WOCHEN = {90: 13, jahr: 52}, HOECHSTALTER = 30;
  const RASTER = [...Array(91).keys(), ...Array.from({length: 387}, (_, i) => 97 + 7 * i)].filter(t => t <= 2800);
  const iso = tag => new Date(NULLTAG + tag * TAG_MS).toISOString().slice(0, 10);
  const nummer = text => (Date.parse(text) - NULLTAG) / TAG_MS;
  const einfach = t => t.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss");
  const rund = (w, stellen) => Number.isNaN(w) ? null : stellen ? Math.round(w * 10) / 10 : Math.round(w);

  /* ---------- Auspacken und Ableiten, einmal je Datenstand ---------- */
  function lies(teile, kopf) {
    const n = kopf.karten.name.length, W = kopf.wochen, bis = kopf.bis;
    const leser = teile.map(puffer => {
      const anzahl = new Uint32Array(puffer, 4, n), ab = 4 * (n + 2), b = new Uint8Array(puffer);
      if (new Uint32Array(puffer, 0, 1)[0] !== n) throw new Error("Preise passen nicht zu den Karten");
      return {b, anzahl, t: ab, c: ab + new Uint32Array(puffer, 4 * (n + 1), 1)[0]};
    });
    const offs = new Uint32Array(n + 1);
    for (let k = 0; k < n; k++) offs[k + 1] = offs[k] + leser.reduce((s, l) => s + l.anzahl[k], 0);
    const tage = new Uint16Array(offs[n]), cent = new Int32Array(offs[n]);
    for (const l of leser) l.schreib = 0;
    for (let k = 0, o = 0; k < n; k++) for (const l of leser) {
      const b = l.b;
      for (let i = l.anzahl[k], tag = 0, preis = 0; i > 0; i--, o++) {
        let w = b[l.t++];
        if (w > 127) { w &= 127; for (let s = 7, x = 128; x > 127; s += 7) { x = b[l.t++]; w |= (x & 127) << s; } }
        tage[o] = tag += w;
        w = b[l.c++];
        if (w > 127) { w &= 127; for (let s = 7, x = 128; x > 127; s += 7) { x = b[l.c++]; w |= (x & 127) << s; } }
        cent[o] = preis += w >>> 1 ^ -(w & 1);
      }
    }
    const satztag = kopf.saetze.map(s => nummer(s[4])), erschienen = Int32Array.from(kopf.karten.satz, (s, k) => kopf.karten.tag?.[k] ? nummer(kopf.karten.tag[k]) : satztag[s]);
    const kal = new Int32Array(n * W).fill(-1), ln = new Float32Array(n * W), raster = new Int32Array(n * RASTER.length).fill(-1);
    const zahl = {}; for (const f of ["start", "preis", "am", "v90", "vjahr", "vmax"]) zahl[f] = new Float64Array(n).fill(NaN);
    for (let k = 0; k < n; k++) {
      const a = offs[k], e = offs[k + 1], da = erschienen[k];
      if (a === e) continue;
      let ab = a; while (ab < e && tage[ab] < da) ab++;
      const woche = [];
      for (let i = ab; i < e && tage[i] <= da + 7; i++) woche.push(cent[i]);
      if (woche.length) { woche.sort((x, y) => x - y); const m = woche.length >> 1; zahl.start[k] = Math.floor((woche.length % 2 ? woche[m] : (woche[m - 1] + woche[m]) / 2) + .5); }
      const letzter = tage[e - 1], gegen = i => tage[i] < letzter ? (cent[e - 1] / cent[i] - 1) * 100 : NaN;
      const fenster = laenge => {
        const beginn = bis - laenge;
        if (letzter <= beginn) return NaN;
        let i = a; while (tage[i] <= beginn) i++;
        return i > a && beginn - tage[i - 1] <= HOECHSTALTER ? gegen(i - 1) : tage[i] - beginn <= 14 ? gegen(i) : NaN;
      };
      zahl.preis[k] = cent[e - 1]; zahl.am[k] = letzter; zahl.v90[k] = fenster(90); zahl.vjahr[k] = fenster(365); zahl.vmax[k] = gegen(a);
      for (let w = 0, i = ab, t = bis - 7 * (W - 1); w < W; w++, t += 7) {
        while (i < e && tage[i] <= t) i++;
        if (i > ab && t - tage[i - 1] <= HOECHSTALTER) { kal[k * W + w] = cent[i - 1]; ln[k * W + w] = Math.log(cent[i - 1]); }
      }
      for (let r = 0, i = ab; r < RASTER.length; r++) {
        const t = da + RASTER[r];
        if (t > bis) break;
        while (i < e && tage[i] <= t) i++;
        if (i > ab && t - tage[i - 1] <= HOECHSTALTER) raster[k * RASTER.length + r] = cent[i - 1];
      }
    }
    const K = kopf.karten, namen = K.name.map(einfach), rang = new Map([...new Set(namen)].sort().map((w, i) => [w, i])), satztext = kopf.saetze.map(s => einfach(s[0] + "\n" + s[1]));
    return {offs, tage, cent, kal, ln, raster, erschienen, ...zahl, namensrang: Float32Array.from(namen, w => rang.get(w)),
      suchtext: namen.map((w, i) => `${w}\n${einfach(K.name_en[i])}\n${einfach(K.nummer[i])}\n${satztext[K.satz[i]]}`)};
  }

  /* ---------- Fragen beantworten ---------- */
  // Wert an der Stelle q (0…1) der sortierten Reihe, ohne ganz zu sortieren
  function quantil(a, n, q) {
    const lage = q * (n - 1), k = Math.floor(lage);
    let l = 0, r = n - 1;
    while (l < r) {
      const p = a[l + r >> 1]; let i = l, j = r;
      while (i <= j) { while (a[i] < p) i++; while (a[j] > p) j--; if (i <= j) { const x = a[i]; a[i++] = a[j]; a[j--] = x; } }
      if (k <= j) r = j; else if (k >= i) l = i; else break;
    }
    if (k + 1 >= n || lage === k) return a[k];
    let naechster = Infinity; for (let i = k + 1; i < n; i++) if (a[i] < naechster) naechster = a[i];
    return a[k] + (naechster - a[k]) * (lage - k);
  }
  // Median und Quantile kosten Zeit und werden selten alle gezeigt: erst beim Zugriff rechnen
  function traege(rechnen) {
    const aus = {};
    for (const [name, f] of Object.entries(rechnen)) Object.defineProperty(aus, name, {enumerable: true, configurable: true, get() { const wert = f(); Object.defineProperty(aus, name, {value: wert, enumerable: true}); return wert; }});
    return aus;
  }

  function baue(kopf, d) {
    const K = kopf.karten, n = K.name.length, W = kopf.wochen, R = RASTER.length, serieVon = kopf.saetze.map(s => s[2]);
    const wochenTage = Array.from({length: W}, (_, i) => iso(kopf.bis - 7 * (W - 1 - i)));
    let besitz = new Set(), wunsch = new Set();
    const puffer = new Float64Array(n), raenge = new Map(kopf.auswahl.pokemon.map(p => [p.dex, p.rang || 1000]));
    const beliebt = k => Math.log(Math.min(1000, ...K.dexe[k].map(x => raenge.get(x) || 1000)));

    // Ziehchance (Karten gleicher Seltenheit im Set), Beliebtheit von Set und Künstler (Startpreise gegenüber gleicher Seltenheit), einmal je Datenstand
    let rufe = null;
    const grund = K.grund || K.seltenheit; // Seltenheit ohne die eigene Gruppe „Alternative Art“, wie in note.py
    function ruf() {
      if (rufe) return rufe;
      const alle = Array.from({length: n}, (_, i) => i), paar = k => K.satz[k] * 100 + grund[k];
      const mitten = (gruppe, wert) => {
        const je = new Map(); for (const k of alle) if (Number.isFinite(wert(k))) { const g = gruppe(k); je.has(g) ? je.get(g).push(wert(k)) : je.set(g, [wert(k)]); }
        return k => { const w = je.get(gruppe(k)); return !w || w.length < 3 ? NaN : Array.isArray(w) ? (je.set(gruppe(k), {length: w.length, wert: quantil(Float64Array.from(w), w.length, .5)}), je.get(gruppe(k)).wert) : w.wert; };
      };
      const start = k => d.start[k] >= 100 ? Math.log(d.start[k]) : NaN, jeSelten = mitten(k => grund[k], start), relativ = k => start(k) - jeSelten(k);
      const jeSet = mitten(k => K.satz[k], relativ), jeKuenstler = mitten(k => K.illustrator[k], k => relativ(k) - jeSet(k)), zahl = new Map();
      for (const k of alle) zahl.set(paar(k), (zahl.get(paar(k)) || 0) + 1);
      return rufe = {chance: alle.map(k => Math.log(zahl.get(paar(k)))), set: alle.map(k => jeSet(k) || 0), kuenstler: alle.map(k => jeKuenstler(k) || 0)};
    }
    let marktIndex = null; // ln-Index aller Karten je Woche

    function auswahl(f, mitStart) {
      const pruefe = [], liste = (werte, namen, spalte) => { const gut = namen.map(x => werte.includes(x)); pruefe.push(i => gut[spalte[i]]); };
      const spanne = ([a, b], wert) => pruefe.push(i => { const w = wert(i); return (a == null || w >= a) && (b == null || w <= b) && (a == null && b == null || w === w); });
      if (f.sets) liste(f.sets, kopf.saetze.map(s => s[0]), K.satz);
      if (f.serien) liste(f.serien, serieVon, K.satz);
      if (f.gens) { const maske = f.gens.reduce((m, g) => m | 1 << g - 1, 0); pruefe.push(i => K.gens[i] & maske); }
      if (f.seltenheit) liste(f.seltenheit, kopf.seltenheiten, K.seltenheit);
      if (f.dex) pruefe.push(i => K.dexe[i].some(x => f.dex.includes(x)));
      if (f.typen) pruefe.push(i => K.typen[i].some(x => f.typen.includes(kopf.typen[x])));
      if (f.illustrator) liste(f.illustrator, kopf.illustratoren, K.illustrator);
      if (f.preis) spanne(f.preis, i => d.preis[i]);
      if (f.start) spanne(f.start, i => d.start[i]);
      if (f.alter) { const j = new Date(), heute = (Date.UTC(j.getFullYear(), j.getMonth(), j.getDate()) - NULLTAG) / TAG_MS; spanne(f.alter, i => heute - d.erschienen[i]); }
      if (f.verlauf) spanne([f.verlauf.min, f.verlauf.max], i => Math.fround(d["v" + f.verlauf.zeit][i]));
      if (f.besitz) pruefe.push(f.besitz === "wunsch" ? i => wunsch.has(i) : f.besitz === "ja" ? i => besitz.has(i) : i => !besitz.has(i));
      if (f.form) { const maske = f.form.reduce((m, x) => m | 1 << kopf.formen.indexOf(x), 0); pruefe.push(i => K.form[i] & maske); }
      if (f.ids) pruefe.push(i => f.ids.includes(i));
      if (mitStart) pruefe.push(i => d.start[i] >= 1);
      const aus = [];
      naechste: for (let i = 0; i < n; i++) { for (const p of pruefe) if (!p(i)) continue naechste; aus.push(i); }
      return aus;
    }

    // Verketteter Mittelwert der Preissprünge, wie verkette() in rechnen.py. Ergebnis: ln-Index je Woche, NaN = unbekannt
    function verkette(ids, ab, mindestens) {
      const da = new Uint32Array(W), paare = new Uint32Array(W), summe = new Float64Array(W), {kal, ln} = d;
      for (const k of ids) for (let w = ab, i = k * W + ab, vorher = false; w < W; w++, i++) {
        const jetzt = kal[i] > 0;
        if (jetzt) { da[w]++; if (vorher) { paare[w]++; summe[w] += ln[i] - ln[i - 1]; } }
        vorher = jetzt;
      }
      const index = new Float64Array(W).fill(NaN);
      let anker = -1, hoehe = 0;
      for (let w = ab; w < W; w++) {
        const genug = da[w] >= mindestens;
        if (anker < 0) { if (genug) { anker = w; index[w] = 0; } continue; }
        if (anker < w - 1) {
          let s = 0, z = 0;
          for (const k of ids) if (kal[k * W + anker] > 0 && kal[k * W + w] > 0) { s += ln[k * W + w] - ln[k * W + anker]; z++; }
          if (z >= mindestens) { hoehe += s / z; anker = w; index[w] = hoehe; continue; }
        }
        if (paare[w] >= mindestens) { hoehe += summe[w] / paare[w]; anker = w; index[w] = hoehe; }
      }
      return {index, da};
    }
    const ab100 = index => { const erster = index.find(w => w === w); return Array.from(index, w => rund(100 * Math.exp(w - erster), 1)); };

    function gruppeDatum(ids, zeit) {
      let ab = zeit === "max" ? 0 : Math.max(0, W - 1 - WOCHEN[zeit]);
      // Karten vom Fensterbeginn, bei „Max“ alle ab ihrem ersten Preis; in Lücken gilt der letzte weiter, wie kurve() und alle_zeit() in rechnen.py
      const {kal, ln} = d, da = new Uint32Array(W), neu = new Uint32Array(W), summe = new Float64Array(W), index = new Float64Array(W).fill(NaN), nurErste = zeit !== "max" && ids.some(k => kal[k * W + ab] > 0);
      for (const k of ids) for (let w = ab, i = k * W + ab, zaehlt = !nurErste || kal[i] > 0, letzter = NaN; w < W; w++, i++) {
        if (kal[i] <= 0) continue;
        da[w]++;
        if (!zaehlt) continue;
        if (letzter === letzter) summe[w] += ln[i] - letzter; else neu[w]++;
        letzter = ln[i];
      }
      for (let w = ab, hoehe = 0, dabei = 0; w < W; dabei += neu[w++]) if (dabei || neu[w]) index[w] = hoehe += dabei && summe[w] / dabei;
      if (zeit === "max") while (ab < W && !da[ab]) ab++;
      const wochen = Array.from({length: W - ab}, (_, i) => ab + i);
      const preise = (w, q, mindestens) => { let z = 0; for (const k of ids) { const p = d.kal[k * W + w]; if (p > 0) puffer[z++] = p; } return z < mindestens ? null : rund(quantil(puffer, z, q)); };
      return {get karten() { return ids.filter(k => { for (let i = k * W + ab; i < (k + 1) * W; i++) if (d.kal[i] > 0) return true; return false; }).length; },
        ohne_start: 0, tage: wochenTage.slice(ab), anzahl: Array.from(da.subarray(ab)), prozent: {typisch: ab100(index.subarray(ab))},
        euro: traege({typisch: () => wochen.map(w => preise(w, .5, 1)), unten: () => wochen.map(w => preise(w, .25, 4)), oben: () => wochen.map(w => preise(w, .75, 4))})};
    }
    function gruppeAlter(alle, zeit) {
      const ids = alle.filter(k => d.start[k] >= 1), faktor = ids.map(k => Math.fround(100 / d.start[k]));
      let spalten = zeit === "90" ? 91 : zeit === "jahr" ? RASTER.findLastIndex(t => t <= 365) + 1 : R;
      const anzahl = new Array(spalten).fill(0);
      for (const k of ids) for (let r = 0, i = k * R; r < spalten; r++, i++) if (d.raster[i] >= 0) anzahl[r]++;
      if (zeit === "max") { spalten = anzahl.findLastIndex(z => z >= MINDESTENS) + 1; anzahl.length = spalten; }
      const sammle = (r, prozent) => { let z = 0; for (let j = 0; j < ids.length; j++) { const p = d.raster[ids[j] * R + r]; if (p >= 0) puffer[z++] = prozent ? p * faktor[j] : p; } return z; };
      const je = (prozent, f) => () => anzahl.map((z, r) => z < MINDESTENS ? null : rund(f(sammle(r, prozent)), prozent ? 1 : 0));
      const alles = p => traege({typisch: je(p, z => quantil(puffer, z, .5)), schnitt: je(p, z => { let s = 0; for (let i = 0; i < z; i++) s += puffer[i]; return s / z; }), unten: je(p, z => quantil(puffer, z, .25)), oben: je(p, z => quantil(puffer, z, .75))});
      return {karten: ids.length, ohne_start: alle.length - ids.length, tage: RASTER.slice(0, spalten), anzahl, prozent: alles(true), euro: alles(false)};
    }

    const mini = k => {
      const a = d.offs[k], e = d.offs[k + 1], aus = [];
      if (a === e) return null;
      for (let j = 0, i = a; j < 40; j++) {
        const t = Math.round(kopf.bis - 365 + j * 365 / 39);
        while (i < e && d.tage[i] <= t) i++;
        aus.push(i > a && t - d.tage[i - 1] <= HOECHSTALTER ? d.cent[i - 1] : null);
      }
      return aus;
    };
    const oder = w => w === w ? w : null;
    const kachel = k => ({id: k, name: K.name[k], bild: K.bild[k], set: kopf.saetze[K.satz[k]][0]});
    // Karten, die zusammengehören; bild = „vunion“ oder „legende“, wenn sie aneinandergelegt ein einziges Bild ergeben
    const passt = k => (kopf.zusammen || []).filter(g => g.karten.includes(K.tcgdex_id[k])).map(g => ({bild: g.bild, karten: g.karten.map(t => K.tcgdex_id.indexOf(t)).filter(i => i >= 0).map(kachel)}));
    // Ohne „dex“ und „sets“ betrifft ein Ereignis den ganzen Markt, mit beiden nur dieses Pokémon in diesem Set
    const ereignisse = k => (kopf.ereignisse || []).filter(e => (!e.dex || K.dexe[k].some(x => e.dex.includes(x))) && (!e.sets || e.sets.includes(kopf.saetze[K.satz[k]][0]))).map(e => ({x: Date.parse(e.tag), titel: e.titel, monat: e.monat}));
    // Wie in karten() in rechnen.py
    const seit = (k, zeit) => { const erster = d.tage[d.offs[k]]; return d["v" + zeit][k] !== d["v" + zeit][k] && d.vmax[k] === d.vmax[k] && erster > kopf.bis - (zeit === "90" ? 90 : 365) ? [d.vmax[k], NULLTAG + erster * TAG_MS] : undefined; };
    const karteKurz = (k, zeit) => { const s = kopf.saetze[K.satz[k]]; return {id: k, name: K.name[k], set: s[0], setname: s[1], nummer: K.nummer[k], seltenheit: kopf.seltenheiten[K.seltenheit[k]], bild: K.bild[k], erschienen: K.tag?.[k] || s[4], preis: oder(d.preis[k]), veraenderung: oder(d["v" + zeit][k]), seit: seit(k, zeit), mini: mini(k), tcgdex_id: K.tcgdex_id[k], besitz: besitz.has(k), wunsch: wunsch.has(k), zeitpunkt: kopf.noten?.[k]?.[0], vorher: kopf.vorher?.[k], angebot: K.angebot?.[k]}; };
    // Grün (ab 88) und schon vor 4 Wochen ab 80 kommt zuerst: Das hielt früher viel öfter als frisch gut (docs/studien/spruenge.md)
    const zeitpunkte = Float32Array.from({length: n}, (_, k) => { const jetzt = kopf.noten?.[k]?.[0] ?? NaN; return jetzt >= 88 && kopf.vorher?.[k] >= 80 ? jetzt + 100 : jetzt; });
    const SORT = {note: () => zeitpunkte, veraenderung: zeit => d["v" + zeit], preis: () => d.preis, name: () => d.namensrang, neu: () => ({neu: true})};

    const antworten = {
      auswahl: () => kopf.auswahl,
      stand: () => kopf.stand,
      markt: ({zeit = "jahr"}) => kopf.markt[zeit],
      zahl: ({f = {}, mit_start = 0}) => ({karten: auswahl(f, mit_start).length}),
      karten({f = {}, zeit = "jahr", sort = "veraenderung", richtung = "ab", ab = 0, mit_start = 0, risiko}) {
        const ids = auswahl(f, mit_start).filter(k => !risiko?.length || risiko.includes(K.risiko?.[k])), werte = SORT[sort](zeit), v = richtung === "ab" ? -1 : 1;
        const wert = werte.neu ? i => d.erschienen[i] : i => Math.fround(werte[i]);
        const schluessel = new Float32Array(n); for (const i of ids) schluessel[i] = v * wert(i);
        ids.sort((a, b) => { const x = schluessel[a], y = schluessel[b]; return x !== x ? (y !== y ? a - b : 1) : y !== y ? -1 : x - y || a - b; });
        const aus = {gesamt: ids.length, karten: ids.slice(ab, ab + 50).map(k => karteKurz(k, zeit))};
        if (!ab) {
          const {seltenheit, ...rest} = f, da = new Set((seltenheit ? auswahl(rest, mit_start) : ids).map(k => kopf.seltenheiten[K.seltenheit[k]]));
          aus.seltenheiten = kopf.auswahl.seltenheiten.map(s => s.schluessel).filter(s => da.has(s));
        }
        return aus;
      },
      karte(id) {
        const punkte = []; for (let i = d.offs[id]; i < d.offs[id + 1]; i++) punkte.push([NULLTAG + d.tage[i] * TAG_MS, d.cent[i]]);
        return {...karteKurz(id, "jahr"), produkt: K.produkt?.[id], dexe: K.dexe[id], illustrator: kopf.illustratoren[K.illustrator[id]], typen: K.typen[id].map(t => kopf.typen[t]), form: kopf.formen.filter((_, i) => K.form[id] >> i & 1),
          start: oder(d.start[id]), preis_am: d.am[id] === d.am[id] ? iso(d.am[id]) : null, v90: oder(d.v90[id]), vjahr: oder(d.vjahr[id]), vmax: oder(d.vmax[id]), note: kopf.noten?.[id], gruende: kopf.gruende?.[id], boden: kopf.boden?.includes(id), rueckblick: kopf.rueckblick?.[id], preisstufe: K.preisstufe?.[id], risiko: K.risiko?.[id], passt: passt(id), ereignisse: ereignisse(id), punkte};
      },
      gruppe: ({f = {}, zeit = "jahr", achse = "alter"}) => (achse === "datum" ? gruppeDatum : gruppeAlter)(auswahl(f), zeit),
      // Gleiche Seltenheit (Alternative Arts und SIR zählen als eins) und mindestens 90 Tage länger draußen, damit man sieht, wie es weiterging. Alles andere zählt weich nach Abstand:
      // Pokémon und Preis im selben Alter voll, Ziehchance, Set und Künstler nur wenig. Mehr Gewicht verschlechterte den Rückblick (docs/studien/aehnlichkeit.md).
      // Trainer gegen Pokémon und SIR gegen andere kosten je 0,5 Abstand, wie FREMD in note.py (docs/studien/gleiche_art.md).
      // Pokémon, Personen und Gegenstände, gerendert, gezeichnet, Gold und Regenbogen mischen sich nicht (Wunsch des Nutzers), außer es gibt sonst keine zehn Karten. Die Note in note.py mischt weiter sanft, streng traf sie schlechter.
      aehnlich({id, ohne = []}) {
        const tag = k => d.erschienen[k], hatStart = d.start[id] >= 1, stelle = RASTER.findLastIndex(r => r <= kopf.bis - tag(id)), weg = new Set(ohne);
        const art = K.art || K.seltenheit.map(s => s * 2); // fehlt in einem Paket von vor Version 1.5
        const gleich = k => grund[k] === grund[id] || art[k] >> 1 === art[id] >> 1;
        const artgleich = k => !K.bildart || K.bildart[k] === K.bildart[id]; // fehlt in einem Paket von vor Version 2.0.7
        // Reicht die strenge Auswahl nicht (neueste Sets, Promos), zählt der heutige Preis: erst gleiche Seltenheit in jedem Alter, dann jede Seltenheit, zuletzt alle Karten
        const STUFEN = [k => artgleich(k) && K.satz[k] !== K.satz[id] && gleich(k) && (hatStart ? d.start[k] >= 1 && tag(k) <= tag(id) - 90 && d.raster[k * R + stelle] > 0 : Math.abs(tag(k) - tag(id)) <= 365), k => artgleich(k) && gleich(k), artgleich, gleich, () => true];
        let ids, weit = -1;
        do { const nimmt = STUFEN[++weit]; ids = Array.from({length: n}, (_, k) => k).filter(k => k !== id && d.preis[k] > 0 && !weg.has(K.produkt[k]) && nimmt(k)); } while (ids.length < MINDESTENS && weit < STUFEN.length - 1);
        const preis = k => Math.log(weit || k === id || !hatStart ? d.preis[k] : d.raster[k * R + stelle]);
        const m = ruf(), fern = new Float64Array(n);
        for (const [gewicht, wert] of [[1, beliebt], [1, preis], [.25, k => m.chance[k]], [.25, k => m.set[k]], [.1, k => m.kuenstler[k]]]) {
          const mitte = ids.reduce((s, k) => s + wert(k), 0) / ids.length, streuung = ids.reduce((s, k) => s + (wert(k) - mitte) ** 2, 0) / ids.length || 1;
          for (const k of ids) fern[k] += gewicht * (wert(k) - wert(id)) ** 2 / streuung;
        }
        for (const k of ids) fern[k] += .5 * ((art[k] >> 1 !== art[id] >> 1) + ((art[k] & 1) !== (art[id] & 1)));
        ids.sort((x, y) => fern[x] - fern[y] || x - y);
        return {weit, ids: ids.slice(0, 40), karten: ids.slice(0, 12).map(k => ({...karteKurz(k, "jahr"), mini: null, produkt: K.produkt[k], match: Math.round(100 / (1 + Math.sqrt(fern[k])))}))};
      },
      // Was die Karten einer Gruppe ab dem heutigen Alter dieser Karte noch machten. Es zählen nur Karten, die beide Zeitpunkte erlebt haben.
      danach({f, id}) {
        const alter = kopf.bis - d.erschienen[id], stelle = t => RASTER.findLastIndex(r => r <= t), a = stelle(alter), ids = auswahl(f).filter(k => k !== id), markt = marktIndex ??= verkette(Array.from({length: n}, (_, i) => i), 0, MINDESTENS).index;
        const woche = tag => markt[Math.floor((tag - kopf.bis) / 7) + W - 1], zugleich = new Float64Array(n);
        return [[182, "6 Monate"], [364, "1 Jahr"]].map(([h, text]) => {
          const e = stelle(alter + h); let z = 0, zm = 0;
          if (alter + h <= RASTER.at(-1)) for (const k of ids) { const x = d.raster[k * R + a], y = d.raster[k * R + e]; if (x > 0 && y > 0) { puffer[z++] = (y / x - 1) * 100; const t = d.erschienen[k] + alter, m = woche(t + h) - woche(t); if (m === m) zugleich[zm++] = (Math.exp(m) - 1) * 100; } }
          return z < MINDESTENS ? null : {text, karten: z, unten: rund(quantil(puffer, z, .25), 1), typisch: rund(quantil(puffer, z, .5), 1), oben: rund(quantil(puffer, z, .75), 1), markt: zm ? rund(quantil(zugleich, zm, .5), 1) : null};
        }).filter(Boolean);
      },
      // Karten, deren Einschätzung vor 4 Wochen in einer anderen Stufe lag, größte Sprünge zuerst
      geaendert({stufe}) {
        const sprung = k => Math.abs(kopf.noten[k][0] - kopf.vorher[k]);
        return Object.keys(kopf.vorher || {}).filter(k => kopf.noten[k] && stufe(kopf.noten[k][0]) !== stufe(kopf.vorher[k])).sort((a, b) => sprung(b) - sprung(a) || a - b).map(k => karteKurz(+k, "jahr"));
      },
      // Je Pokémon die Zahl seiner Karten und das Bild der teuersten
      beliebt() {
        const je = {};
        for (let k = 0; k < n; k++) for (const x of K.dexe[k]) { const e = je[x] ??= {karten: 0, preis: -1, bild: null}; e.karten++; if (K.bild[k] && d.preis[k] > e.preis) { e.preis = d.preis[k]; e.bild = K.bild[k]; } }
        return je;
      },
      // Je Set das Bild seiner teuersten Karte
      setbilder() {
        const je = {}, preis = {};
        for (let k = 0; k < n; k++) { const s = kopf.saetze[K.satz[k]][0]; if (K.bild[k] && d.preis[k] > (preis[s] ?? -1)) { preis[s] = d.preis[k]; je[s] = K.bild[k]; } }
        return je;
      },
      // Die eigene Sammlung: je Karte ein Exemplar. Verlauf = heutiger Wert, zurückgerechnet mit den Wochen, in denen dieselben Karten davor und danach einen Preis hatten.
      // So täuschen später erschienene Karten keinen Gewinn vor.
      depot({zeit = "jahr"}) {
        const ids = [...besitz].filter(k => d.preis[k] > 0), wert = ids.reduce((s, k) => s + d.preis[k], 0), ab = zeit === "max" ? 0 : Math.max(0, W - 1 - WOCHEN[zeit]), punkte = [];
        for (let w = W - 1, hoehe = wert; w >= ab && ids.length; w--) {
          punkte.unshift([NULLTAG + (kopf.bis - 7 * (W - 1 - w)) * TAG_MS, Math.round(hoehe)]);
          let jetzt = 0, davor = 0, paare = 0;
          if (w) for (const k of ids) { const a = d.kal[k * W + w], b = d.kal[k * W + w - 1]; if (a > 0 && b > 0) { jetzt += a; davor += b; paare++; } }
          if (paare < Math.min(3, ids.length)) break;
          hoehe *= davor / jetzt;
        }
        const plus = k => { const v = seit(k, zeit)?.[0] ?? d["v" + zeit][k]; return v === v ? Math.round(d.preis[k] - d.preis[k] / (1 + v / 100)) : 0; };
        const je = ids.map(k => [plus(k), k]).sort((a, b) => b[0] - a[0] || a[1] - b[1]), zeilen = l => l.map(([p, k]) => ({...karteKurz(k, zeit), plus: p}));
        return {karten: besitz.size, ohne: besitz.size - ids.length, wert, punkte, stark: zeilen(je.filter(x => x[0] > 0).slice(0, 5)), schwach: zeilen(je.filter(x => x[0] < 0).slice(-3).reverse()),
          teuer: ids.sort((a, b) => d.preis[b] - d.preis[a] || a - b).slice(0, 5).map(k => karteKurz(k, zeit))};
      },
      // Was zu diesem Set gehört: Ankündigung, Erscheinen, Nachdruck
      setereignisse: ({satz}) => (kopf.ereignisse || []).filter(e => e.sets?.includes(satz) && !/^Rotation/.test(e.titel)).map(e => ({x: Date.parse(e.tag), titel: e.titel.replace(/^Set: .*/, "Erschienen").replace(/^Set angekündigt: .*/, "Angekündigt").replace(/^(Nachdruck zugesagt): .*/, "$1"), monat: e.monat})),
      steckbrief: ({s}) => kopf.sets?.[s] ?? null,
      // Karte zu einer Kennung aus Bisasaldo
      finde({id}) { const k = K.tcgdex_id.indexOf(id); return k < 0 ? {} : {id: k, set: kopf.saetze[K.satz[k]][0]}; },
      suche({q = "", bis = 8}) {
        const worte = einfach(q).split(/\s+/).filter(Boolean);
        if (!worte.length) return {gesamt: 0, karten: [], pokemon: [], sets: []};
        const treffer = [], passt = text => worte.every(w => text.includes(w));
        for (let i = 0; i < n; i++) if (passt(d.suchtext[i])) { const [name, , nr] = d.suchtext[i].split("\n"); { const genau = worte.includes(nr); treffer.push([genau ? 0 : 1, name.startsWith(worte[0]) ? 0 : 1, -(genau ? d.preis[i] || 0 : d.erschienen[i]), i]); } } // gleiche Nummer in vielen Sets: meist ist die teure gemeint
        treffer.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
        return {gesamt: treffer.length, karten: treffer.slice(0, bis).map(t => karteKurz(t[3], "jahr"))};
      },
    };
    return {
      nummern(produkte) { return produkte.map(p => K.produkt.indexOf(p)).filter(k => k >= 0); },
      setzeSammlung(s) { besitz = new Set(s.besitz); wunsch = new Set(s.wunsch); },
      // pfad wie bei der Schnittstelle, etwa „karte/12“; undefined = kann nur der Server
      frage(pfad, werte = {}) { const [name, id] = pfad.split("/"), a = Object.hasOwn(antworten, name) && antworten[name]; return a ? a(id === undefined ? werte : +id) : undefined; },
    };
  }
  return {lies, baue, iso};
})();
if (typeof module !== "undefined") module.exports = Rechner;
