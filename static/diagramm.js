"use strict";
// Liniendiagramme mit sinnvollen Achsen: Zeit immer an Monatsanfängen, Werte in glatten Schritten.
const TAG = 864e5, MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
// Auch innerWidth zu lesen erzwingt einen Seitenaufbau, deshalb nur bei Größenänderung
let BREITEN = {}, FENSTER = {};
if (typeof addEventListener === "function") { const miss = () => { BREITEN = {}; FENSTER = {breite: innerWidth, hoehe: innerHeight}; }; miss(); addEventListener("resize", miss); }
const FARBEN = ["#5b8ae0", "#c98500", "#d55181"];

function werteSchritte(min, max, anzahl = 5) {
  if (min === max) { const rand = Math.abs(min) * .1 || 1; min -= rand; max += rand; if (min < 0) min = 0; }
  const roh = (max - min) / anzahl, potenz = 10 ** Math.floor(Math.log10(roh)), schritt = [1, 2, 2.5, 5, 10].find(m => m * potenz >= roh * .999) * potenz;
  const stufen = [];
  for (let i = Math.floor(min / schritt + 1e-9); ; i++) { stufen.push(+(i * schritt).toFixed(6)); if (i * schritt >= max - 1e-9) break; }
  return stufen;
}

// Liefert [{x, text, jahr}]; jahr nur bei der ersten Marke und bei jedem Jahreswechsel.
function zeitMarken(von, bis, breite) {
  const tage = (bis - von) / TAG, marken = [];
  if (tage < 62) {
    const schritt = tage * 62 / breite > 7 ? 14 : 7;
    for (let t = new Date(von); t <= bis; t = new Date(+t + TAG)) {
      const tag = t.getUTCDate();
      if (tag <= 28 && (tag - 1) % schritt === 0) marken.push({x: +t, text: tag + ". " + MONATE[t.getUTCMonth()].slice(0, 3)});
    }
  } else {
    const monate = tage / 30.44, passt = (schritt, px) => breite * schritt / monate >= px;
    const schritt = [1, 2, 3, 6, 12, 24, 60].find(s => passt(s, s >= 12 ? 48 : 40)) || 120, lang = passt(schritt, 86);
    const start = new Date(von);
    for (let m = start.getUTCFullYear() * 12 + start.getUTCMonth(); ; m++) {
      const x = Date.UTC(Math.floor(m / 12), m % 12, 1);
      if (x > bis) break;
      if (x < von || m % schritt) continue;
      const name = MONATE[m % 12];
      marken.push({x, text: schritt >= 12 ? String(Math.floor(m / 12)) : lang ? name : name.slice(0, 3)});
      if (schritt < 12) marken.at(-1).monat = true;
    }
  }
  let zuletzt = null;
  for (const m of marken) { const jahr = new Date(m.x).getUTCFullYear(); if (jahr !== zuletzt && !/^\d{4}$/.test(m.text)) m.jahr = jahr; zuletzt = jahr; }
  return marken;
}

function alterMarken(bis, breite) {
  const monate = bis / 30.4167, schritt = [1, 2, 3, 6, 12, 24].find(s => breite * s / monate >= (s >= 12 ? 62 : 58)) || 36, marken = [{x: 0, text: "Tag 1"}];
  for (let m = schritt; m <= monate + .1; m += schritt) {
    const jahre = m / 12;
    marken.push({x: Math.min(bis, m * 30.4167), text: schritt >= 12 ? jahre + (jahre === 1 ? " Jahr" : " Jahre") : m + (m === 1 ? " Monat" : " Mon.")});
  }
  return marken;
}

// serien: [{farbe, punkte: [[x, y]], band: [[x, unten, oben]], flaeche, gestrichelt}]
// beiZeiger(x, punkte je Serie, ereignis) beim Drüberfahren, beiZeiger(null) am Ende; ereignisse: [{x}] als Punkte unter der Achse
function zeichneDiagramm(ziel, {serien, von, bis, marken, achsText, hoehe, linieBei, strich, beschreibung, beiZeiger, ereignisse = []}) {
  ziel.classList.add("diagramm");
  // Die Breite zu messen erzwingt einen zusätzlichen Seitenaufbau: erst mit der letzten zeichnen, der Beobachter berichtigt noch vor dem Bild
  const male = breite => {
    if (!breite) return;
    const h = breite < 500 ? Math.min(hoehe, 270) : hoehe, werte = linieBei == null ? [] : [linieBei];
    for (const s of serien) { for (const p of s.punkte) werte.push(p[1]); for (const b of s.band || []) werte.push(b[1], b[2]); }
    let min = Infinity, max = -Infinity;
    for (const w of werte) { if (w < min) min = w; if (w > max) max = w; }
    const stufen = werteSchritte(min, max, h < 300 ? 4 : 5), oben = stufen.at(-1), unten = stufen[0], kopf = 14, fuss = 44;
    const rechts = Math.max(...stufen.map(s => achsText(s).length)) * 6.6 + 18, B = breite - rechts;
    const X = x => (x - von) / (bis - von || 1) * B, Y = y => kopf + (oben - y) / (oben - unten) * (h - kopf - fuss);
    const weg = punkte => punkte.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join("");
    let svg = `<svg viewBox="0 0 ${breite} ${h}" height="${h}" role="img" aria-label="${beschreibung}"><defs><linearGradient id="verlauf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${serien[0].farbe}" stop-opacity=".26"/><stop offset="1" stop-color="${serien[0].farbe}" stop-opacity="0"/></linearGradient></defs>`;
    for (const s of stufen) svg += `<path d="M0 ${Y(s)}H${B}" ${s === linieBei ? 'stroke="#6d7480" stroke-dasharray="3 5"' : 'stroke="#1d2026"'}/><text x="${B + 9}" y="${Y(s) + 4}">${achsText(s)}</text>`;
    for (const m of marken(B)) {
      const x = X(m.x), halb = m.text.length * 3.6, anker = x - halb < 4 ? "start" : "middle";
      if (x + halb > breite) continue;
      svg += `<text x="${Math.max(x, 4)}" y="${h - fuss + 22}" text-anchor="${anker}">${m.text}</text>`;
      if (m.jahr) svg += `<text class="jahr" x="${Math.max(x, 4)}" y="${h - fuss + 38}" text-anchor="${anker}">${m.jahr}</text>`;
    }
    if (strich > von && strich < bis) svg += `<path d="M${X(strich)} 0V${h - fuss}" stroke="#6d7480" stroke-dasharray="2 4"/><text x="${X(strich) + (X(strich) > B - 50 ? -6 : 6)}" y="11" text-anchor="${X(strich) > B - 50 ? "end" : "start"}">heute</text>`;
    for (const s of serien) if (s.band?.length) svg += `<path d="${weg(s.band.map(b => [b[0], b[2]]))}${weg([...s.band].reverse().map(b => [b[0], b[1]])).replace("M", "L")}Z" fill="${s.farbe}" fill-opacity=".14"/>`;
    for (const s of serien) if (s.flaeche && s.punkte.length > 1) svg += `<path d="${weg(s.punkte)}L${X(s.punkte.at(-1)[0])} ${h - fuss}L${X(s.punkte[0][0])} ${h - fuss}Z" fill="url(#verlauf)"/>`;
    for (const s of [...serien].reverse()) if (s.punkte.length) svg += s.punkte.length === 1 ? `<circle cx="${X(s.punkte[0][0])}" cy="${Y(s.punkte[0][1])}" r="4" fill="${s.farbe}"/>` : `<path d="${weg(s.punkte)}" fill="none" stroke="${s.farbe}" stroke-width="${s.gestrichelt ? 1.5 : 2.5}" stroke-linejoin="round" stroke-linecap="round"${s.gestrichelt ? ' stroke-dasharray="2 5"' : ""}/>`;
    const punkt = (e, r, f) => `<circle cx="${X(e.x).toFixed(1)}" cy="${h - fuss + 5}" r="${r}" fill="${f}"/>`;
    svg += ereignisse.map(e => punkt(e, 3, "#8fb1f0")).join("");
    ziel.innerHTML = svg + `<g class="zeiger"></g></svg>`;
    const zeiger = ziel.querySelector(".zeiger");
    ziel.onpointerleave = () => { zeiger.innerHTML = ""; beiZeiger?.(null); };
    // Seitwärts wischen oder kurz halten: Finger gehört dem Graphen, die Seite bleibt stehen. Zügig hoch oder runter scrollt.
    let halten, anfang, fest;
    ziel.ontouchstart = e => { clearTimeout(halten); anfang = e.touches[0]; fest = false; halten = setTimeout(() => { if (anfang) fest = true; }, 120); };
    ziel.ontouchmove = e => {
      if (!fest && anfang) {
        const dx = Math.abs(e.touches[0].clientX - anfang.clientX), dy = Math.abs(e.touches[0].clientY - anfang.clientY);
        if (Math.max(dx, dy) < 4) return;
        if (dx >= dy) fest = true; else anfang = null;
      }
      if (fest && e.cancelable) e.preventDefault();
    };
    ziel.ontouchend = ziel.ontouchcancel = () => { clearTimeout(halten); fest = false; };
    ziel.onpointermove = ziel.onpointerdown = e => {
      const x = von + (e.clientX - ziel.getBoundingClientRect().left) / B * (bis - von);
      const treffer = serien.map(s => {
        if (!s.punkte.length) return null;
        let a = 0, b = s.punkte.length - 1;
        while (b - a > 1) { const m = (a + b) >> 1; if (s.punkte[m][0] <= x) a = m; else b = m; }
        return Math.abs(s.punkte[a][0] - x) <= Math.abs(s.punkte[b][0] - x) ? s.punkte[a] : s.punkte[b];
      });
      const nah = treffer.filter(Boolean).reduce((a, b) => Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a)[0];
      zeiger.innerHTML = `<path d="M${X(nah)} 0V${h - fuss}" stroke="#fff" stroke-opacity=".4"/>` + treffer.map((p, i) => p && !serien[i].gestrichelt ? `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="6.5" fill="${serien[i].farbe}" stroke="#0b0c0f" stroke-width="3"/>` : "").join("");
      const px = e => Math.abs(X(e.x) - X(x)), ereignis = ereignisse.reduce((a, b) => a && px(a) <= px(b) ? a : b, null), da = ereignis && px(ereignis) <= 14 ? ereignis : null;
      if (da) zeiger.innerHTML += punkt(da, 5.5, "#fff");
      beiZeiger?.(nah, treffer, da);
    };
  };
  const merker = ziel.parentElement.id;
  let breite = BREITEN[merker] ??= ziel.clientWidth;
  male(breite);
  ziel.beobachter?.disconnect();
  ziel.beobachter = new ResizeObserver(() => { const neu = ziel.clientWidth; if (neu && neu !== breite) male(BREITEN[merker] = breite = neu); });
  ziel.beobachter.observe(ziel);
}

// Durchschnitt der Preise der letzten n Tage, erst sobald so viel Geschichte da ist
function schnittLinie(punkte, n) {
  const aus = []; let a = 0, summe = 0;
  punkte.forEach(([t, w], i) => {
    summe += w;
    while (punkte[a][0] <= t - n * TAG) summe -= punkte[a++][1];
    if (t - punkte[0][0] >= (n - 1) * TAG) aus.push([t, summe / (i - a + 1)]);
  });
  return aus;
}

function miniKurve(werte) {
  const punkte = (werte || []).map((w, i) => [i, w]).filter(p => p[1] != null);
  if (punkte.length < 2) return "<span></span>";
  const min = Math.min(...punkte.map(p => p[1])), max = Math.max(...punkte.map(p => p[1])), n = werte.length - 1;
  return `<svg viewBox="0 0 76 26" aria-hidden="true"><path d="${punkte.map((p, i) => (i ? "L" : "M") + (2 + p[0] / n * 72).toFixed(1) + " " + (max === min ? 13 : 23 - (p[1] - min) / (max - min) * 20).toFixed(1)).join("")}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}

if (typeof module !== "undefined") module.exports = {werteSchritte, zeitMarken, alterMarken, schnittLinie};
