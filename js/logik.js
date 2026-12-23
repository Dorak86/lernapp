/* Reine Rechenregeln der Lernapp: Datum, Karteifächer, Antworten prüfen, Lernplan.
   Hier gibt es keine Bildschirme und keinen Speicher, deshalb lässt sich alles
   einzeln testen (siehe tests/logik.test.js). */
(function (root) {
  'use strict';

  /* ---------- Datum: immer als Text "2026-12-23" in Ortszeit ---------- */
  const zwei = n => String(n).padStart(2, '0');
  const alsText = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
  const alsDatum = t => { const [j, m, d] = t.split('-').map(Number); return new Date(j, m - 1, d, 12); };
  const heute = () => alsText(new Date());
  const plusTage = (t, n) => { const d = alsDatum(t); d.setDate(d.getDate() + n); return alsText(d); };
  const tageBis = (a, b) => Math.round((alsDatum(b) - alsDatum(a)) / 864e5);
  const wochentag = t => alsDatum(t).getDay(); // 0 = Sonntag

  /* ---------- Karteifächer ---------- */
  const ABSTAND = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 };

  // wertung: 'sass' (richtig), 'unsicher', 'nochmal' (falsch)
  function einsortieren(karte, wertung, tag) {
    const alt = karte.fach || 1;
    let fach = alt, abstand;
    if (wertung === 'sass') { fach = Math.min(5, alt + 1); abstand = ABSTAND[fach]; }
    else if (wertung === 'unsicher') { abstand = 1; }
    else { fach = 1; abstand = ABSTAND[1]; }
    return { ...karte, fach, faellig: plusTage(tag, abstand), seit: karte.seit || tag };
  }

  // Fällige Karten zuerst, dann neue bis zur Tagesgrenze.
  function heuteDran(karten, tag, neuProTag, schonNeu) {
    const faellig = karten.filter(k => k.seit && k.faellig <= tag)
      .sort((a, b) => a.faellig < b.faellig ? -1 : a.faellig > b.faellig ? 1 : a.fach - b.fach);
    const neu = karten.filter(k => !k.seit).slice(0, Math.max(0, neuProTag - schonNeu));
    return faellig.concat(neu);
  }

  /* ---------- Antworten prüfen ---------- */
  function glatt(text, sprache) {
    let t = String(text).normalize('NFC').toLowerCase().replace(/\([^)]*\)/g, ' ');
    if (sprache === 'la') t = t.normalize('NFD').replace(/[\u0304\u0306]/g, '').normalize('NFC');
    t = t.replace(/[’‘`´]/g, "'").replace(/[.!?…"„“”]/g, ' ').replace(/\s+/g, ' ').trim();
    if (sprache === 'en') t = t.replace(/^(to|the|an?) (?=\S)/, '');
    if (sprache === 'de') t = t.replace(/^(der|die|das|eine?) (?=\S)/, '');
    return t;
  }
  const bedeutungen = text => String(text).replace(/\([^)]*\)/g, ' ').split(/[,;/\n]/).map(s => s.trim()).filter(Boolean);

  function abstandWoerter(a, b) { // Levenshtein: wie viele Buchstaben sind anders?
    let zeile = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let diag = zeile[0]; zeile[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const alt = zeile[j];
        zeile[j] = Math.min(zeile[j] + 1, zeile[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
        diag = alt;
      }
    }
    return zeile[b.length];
  }

  // Ergebnis: 'richtig', 'tippfehler' oder 'falsch'. Eine richtige Bedeutung genügt.
  function pruefe(eingabe, loesung, sprache) {
    const moeglich = [...bedeutungen(loesung), loesung].map(x => glatt(x, sprache)).filter(Boolean);
    const teile = [...bedeutungen(eingabe), eingabe].map(x => glatt(x, sprache)).filter(Boolean);
    if (!teile.length) return 'falsch';
    if (teile.some(t => moeglich.includes(t))) return 'richtig';
    const nah = teile.some(t => moeglich.some(m => m.length >= 4 && abstandWoerter(t, m) <= (m.length > 7 ? 2 : 1)));
    return nah ? 'tippfehler' : 'falsch';
  }
  const formGlatt = t => glatt(t, 'la').replace(/[,;/\-–]/g, ' ').replace(/\s+/g, ' ').trim();
  const pruefeFormen = (eingabe, loesung) => !!formGlatt(eingabe) && formGlatt(eingabe) === formGlatt(loesung);

  /* ---------- Minuten auf Schritte verteilen, Summe bleibt genau ---------- */
  function verteile(minuten, anteile) {
    const summe = anteile.reduce((a, b) => a + b, 0);
    const roh = anteile.map(a => a * minuten / summe), ganz = roh.map(Math.floor);
    let rest = minuten - ganz.reduce((a, b) => a + b, 0);
    roh.map((r, i) => [r - ganz[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { ganz[i]++; rest--; } });
    return ganz;
  }

  /* ---------- Lernplan ----------
     Der Plan wird immer komplett neu aus drei Dingen berechnet:
     Klassenarbeiten, erledigte Einheiten, Einstellungen.
     Verpasste Tage verteilen sich dadurch von selbst neu. */
  const WIEDERHOLEN = [1, 3, 7];
  const istFrei = (tag, e) => (e.freieWochentage || []).includes(wochentag(tag)) || (e.freieTage || []).includes(tag);

  function planen({ arbeiten, erledigt, einstellungen: e, tag }) {
    const belegt = {}, einheiten = [], hinweise = {};
    for (const u of erledigt) if (u.arbeit && u.datum >= tag) belegt[u.datum] = (belegt[u.datum] || 0) + u.dauer;

    for (const arbeit of [...arbeiten].sort((a, b) => a.datum < b.datum ? -1 : 1)) {
      if (arbeit.datum <= tag) continue;
      const fertig = erledigt.filter(u => u.arbeit === arbeit.id);
      const vortag = plusTage(arbeit.datum, -1);
      const testDauer = e.minuten >= 45 ? 45 : Math.min(25, e.minuten);
      const last = { ...belegt };
      const passt = (l, d, min) => !istFrei(d, e) && (l[d] || 0) + min <= e.minuten;

      // Probetest am Vortag; ist der frei, am letzten Lerntag davor.
      const testFertig = fertig.some(u => u.art === 'test');
      let testTag = null;
      if (!testFertig) for (let d = vortag; d >= tag; d = plusTage(d, -1)) if (passt(last, d, testDauer)) { testTag = d; break; }
      if (testTag) last[testTag] = (last[testTag] || 0) + testDauer;
      const letzter = plusTage(testTag || vortag, -1); // danach nichts Neues mehr

      const versuch = neuesZuerst => {
        const l = { ...last }, plan = [], fehlt = [];
        let entfallen = 0;
        const setze = (d, thema, art, nr, dauer) => { l[d] = (l[d] || 0) + dauer; plan.push({ id: [arbeit.id, thema, art, nr].join('-'), arbeit: arbeit.id, thema, art, nr, datum: d, dauer }); };
        const wiederhole = (thema, basis, ab, vorher) => {
          for (let i = ab; i < 3; i++) {
            const ziel = plusTage(basis, WIEDERHOLEN[i]);
            if (ziel >= vortag) break;
            let d = [ziel, plusTage(vorher, 1), tag].sort().pop();
            while (d <= letzter && !passt(l, d, e.dauerWdh)) d = plusTage(d, 1);
            if (d > letzter) { entfallen += 1; continue; }
            setze(d, thema, 'wdh', i + 1, e.dauerWdh); vorher = d;
          }
        };
        const spaeter = [], offen = [];
        for (const thema of arbeit.themen) {
          const eigene = fertig.filter(u => u.thema === thema);
          const neu = eigene.find(u => u.art === 'neu');
          if (!neu) { offen.push(thema); continue; }
          const wdh = eigene.filter(u => u.art === 'wdh' && !u.nochmal).length;
          spaeter.push([thema, neu.datum, wdh, eigene.map(u => u.datum).sort().pop()]);
        }
        if (!neuesZuerst) { spaeter.forEach(x => wiederhole(...x)); spaeter.length = 0; }
        for (const thema of offen) {
          let d = tag;
          while (d <= letzter && !passt(l, d, e.dauerNeu)) d = plusTage(d, 1);
          if (d > letzter) { fehlt.push(thema); continue; }
          setze(d, thema, 'neu', 0, e.dauerNeu);
          if (neuesZuerst) spaeter.push([thema, d, 0, d]); else wiederhole(thema, d, 0, d);
        }
        spaeter.forEach(x => wiederhole(...x));
        return { plan, fehlt, entfallen };
      };

      let v = versuch(false);
      if (v.fehlt.length) { const w = versuch(true); if (w.fehlt.length < v.fehlt.length) v = w; }
      if (testTag) v.plan.push({ id: arbeit.id + '-test', arbeit: arbeit.id, thema: null, art: 'test', nr: 0, datum: testTag, dauer: testDauer });
      v.plan.forEach(u => { belegt[u.datum] = (belegt[u.datum] || 0) + u.dauer; });
      einheiten.push(...v.plan);
      hinweise[arbeit.id] = { fehlt: v.fehlt, entfallen: v.entfallen, ohneTest: !testTag && !testFertig };
    }
    einheiten.sort((a, b) => a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0);
    return { einheiten, hinweise };
  }

  /* ---------- Tabelle mit Vokabeln einlesen ---------- */
  function leseTabelle(text) {
    const zeilen = String(text).replace(/^\uFEFF/, '').split(/\r?\n/).filter(z => z.trim());
    const trenner = ['\t', ';', ' = ', ' – ', ' - ', ','].find(t => zeilen.filter(z => z.includes(t)).length >= zeilen.length / 2);
    if (!trenner) return [];
    const felder = z => {
      if (!z.includes('"')) return z.split(trenner).map(s => s.trim());
      const aus = []; let feld = '', drin = false;
      for (let i = 0; i < z.length; i++) {
        if (z[i] === '"') { if (drin && z[i + 1] === '"') { feld += '"'; i++; } else drin = !drin; }
        else if (!drin && z.startsWith(trenner, i)) { aus.push(feld.trim()); feld = ''; i += trenner.length - 1; }
        else feld += z[i];
      }
      return aus.concat(feld.trim());
    };
    // Beim Komma gehören weitere Spalten zur Bedeutung: "big, groß, mächtig"
    return zeilen.map(felder).map(f => trenner === ',' ? [f[0], f.slice(1).filter(Boolean).join(', '), ''] : [f[0], f[1] || '', f.slice(2).filter(Boolean).join(', ')])
      .filter(f => f[0] && f[1])
      .filter((f, i) => i || !/^(englisch|latein|vokabel|wort|vorderseite)$/i.test(f[0]))
      .map(([vorn, hinten, zusatz]) => ({ vorn, hinten, zusatz }));
  }

  /* ---------- Texte kürzen ----------
     Wählt die aussagekräftigsten Sätze aus und lässt sie im Wortlaut stehen.
     Es wird nichts dazuerfunden. saetze: [{ text, absatz, abschnitt }] */
  const FUELL = new Set('aber alle allem allen aller alles also anderen andere auch beim bereits bis dabei dadurch damit dann daran darauf daraus darin dass davon dazu dem den denen denn der deren des deshalb dessen die dies diese diesem diesen dieser dieses doch dort durch eine einem einen einer eines einige etwa etwas ganz gegen gibt haben hatte hatten hier ihre ihrem ihren ihrer immer jede jeden jeder jedoch kann kein keine können könnte machen manche man mehr mehrere meist mit muss nach nicht nichts noch nur oder ohne sehr sein seine seinem seinen seiner seit sich sie sind sodass soll sollte sowie über unter und viele vielen vom von vor wegen weil weitere welche wenn werden wird wenig wieder wurde wurden zum zur zwar zwischen zwei beispielsweise jeweils häufig oft'.split(' '));
  const stamm = w => w.toLowerCase().replace(/(ern|em|en|er|es|e|s|n)$/, '');
  const woerter = t => (t.match(/[A-Za-zÄÖÜäöüß]{4,}/g) || []).filter(w => !FUELL.has(w.toLowerCase())).map(stamm);
  function kuerze(saetze, anzahl) {
    const zahl = {}; saetze.forEach(s => new Set(woerter(s.text)).forEach(w => { zahl[w] = (zahl[w] || 0) + 1; }));
    const offen = saetze.map((s, i) => ({ ...s, i, w: [...new Set(woerter(s.text))] })).filter(s => s.text.length >= 35 && s.text.length <= 320 && s.w.length > 2);
    const lang = saetze.length > 60; // lange Lexikonartikel fassen sich in der Einleitung selbst zusammen
    const benutzt = new Set(), wahl = [];
    while (wahl.length < anzahl && offen.length) {
      // Schon genannte Wörter zählen kaum noch, so wiederholt sich die Kurzfassung nicht.
      const wert = s => s.w.reduce((a, w) => a + (zahl[w] - 1) * (benutzt.has(w) ? .15 : 1), 0) / Math.sqrt(s.w.length + 3) * (s.i === 0 ? 3 : s.absatz === 0 ? 1.35 : 1) * (lang && s.abschnitt === '' ? 3 : 1) * (/^(Dies|Diese|Dieser|Er|Sie|Es|Dabei|Dadurch|Daher|Hier|So|Das ist)\b/.test(s.text) ? .55 : 1);
      offen.sort((a, b) => wert(b) - wert(a) || a.i - b.i);
      const s = offen.shift(); s.w.forEach(w => benutzt.add(w)); wahl.push(s);
    }
    return wahl.sort((a, b) => a.i - b.i).map(s => s.text);
  }

  /* ---------- Rechenaufgaben ---------- */
  const ggt = (a, b) => b ? ggt(b, a % b) : Math.abs(a);
  const bruch = (z, n) => { const g = ggt(z, n) || 1; z /= g; n /= g; return n === 1 ? String(z) : `${z}/${n}`; };
  const de = x => String(Math.round(x * 1000) / 1000).replace('.', ',');
  const RECHNEN = {
    grund: { name: 'Grundrechenarten', passt: /grundrechen|addi|subtra|multipli|divi|einmaleins|natürliche zahl|punkt vor/i, neu: z => { const a = z(3, 12), b = z(3, 12), c = z(5, 60), m = z(0, 2); return m === 0 ? [`${c} + ${a} · ${b}`, c + a * b, `Punkt vor Strich: ${a} · ${b} = ${a * b}, dann ${c} + ${a * b} = ${c + a * b}`] : m === 1 ? [`${a * b} : ${a} + ${c}`, b + c, `Punkt vor Strich: ${a * b} : ${a} = ${b}, dann ${b} + ${c} = ${b + c}`] : [`(${c} + ${a}) · ${b}`, (c + a) * b, `Klammer zuerst: ${c} + ${a} = ${c + a}, dann mal ${b}`]; } },
    negativ: { name: 'Negative Zahlen', passt: /negativ|ganze zahl|rationale|vorzeichen/i, neu: z => { const a = z(2, 20), b = z(2, 20), m = z(0, 2); return m === 0 ? [`${a} − ${a + b}`, -b, `${a} − ${a + b} geht ${b} unter null`] : m === 1 ? [`−${a} − (−${b})`, b - a, `Minus und Minus wird Plus: −${a} + ${b}`] : [`−${a} · (−${b})`, a * b, 'Minus mal Minus ergibt Plus']; } },
    brueche: { name: 'Brüche', passt: /br(u|ü)ch/i, neu: z => { const b = z(2, 9), d = z(2, 9), a = z(1, b - 1), c = z(1, d - 1); if (z(0, 1)) { const n = b * d / ggt(b, d), l = a * n / b, r = c * n / d; return [`${a}/${b} + ${c}/${d}`, (l + r) / n, `Gleicher Nenner ${n}: ${l}/${n} + ${r}/${n} = ${l + r}/${n}`, bruch(l + r, n)]; } return [`${a}/${b} · ${c}/${d}`, a * c / (b * d), `Zähler mal Zähler, Nenner mal Nenner: ${a * c}/${b * d}`, bruch(a * c, b * d)]; } },
    prozent: { name: 'Prozentrechnung', passt: /prozent|zins|rabatt/i, neu: z => { const p = z(1, 19) * 5, g = z(2, 30) * 20, m = z(0, 2), w = p * g / 100; return m === 0 ? [`Wie viel sind ${p} % von ${g}?`, w, `${g} : 100 · ${p} = ${de(w)}`] : m === 1 ? [`${de(w)} von ${g}: Wie viel Prozent sind das?`, p, `${de(w)} : ${g} · 100 = ${p}`] : [`${p} % sind ${de(w)}. Wie groß ist das Ganze?`, g, `${de(w)} : ${p} · 100 = ${g}`]; } },
    dreisatz: { name: 'Dreisatz', passt: /dreisatz|proportional|zuordnung/i, neu: z => { const a = z(2, 9), e = z(2, 12), b = z(2, 15); return [`${a} Hefte kosten ${a * e} €. Wie viel Euro kosten ${b} Hefte?`, b * e, `1 Heft kostet ${a * e} : ${a} = ${e} €, ${b} Hefte kosten ${b} · ${e} = ${b * e} €`]; } },
    gleichung: { name: 'Gleichungen', passt: /gleichung|term|algebra|variable/i, neu: z => { const x = z(-9, 12), a = z(3, 9), c = z(1, a - 1), b = z(1, 20); if (z(0, 1)) return [`${a}x + ${b} = ${a * x + b}. Wie groß ist x?`, x, `Erst − ${b}: ${a}x = ${a * x}, dann : ${a}`]; const r = (a - c) * x + b, li = c === 1 ? 'x' : c + 'x'; return [`${a}x + ${b} = ${li} ${r < 0 ? '−' : '+'} ${Math.abs(r)}. Wie groß ist x?`, x, `Erst − ${li}, dann − ${b}: ${a - c === 1 ? '' : a - c}x = ${(a - c) * x}`]; } },
    potenz: { name: 'Potenzen und Wurzeln', passt: /potenz|wurzel|quadratzahl|exponent/i, neu: z => { const a = z(2, 15), b = z(2, 5), m = z(0, 2); return m === 0 ? [`√${a * a}`, a, `${a} · ${a} = ${a * a}`] : m === 1 ? [`${b}³`, b ** 3, `${b} · ${b} · ${b}`] : [`2${'⁰¹²³⁴⁵⁶⁷'[b]} · 2²`, 2 ** (b + 2), `Hochzahlen addieren: 2 hoch ${b + 2}`]; } },
    pythagoras: { name: 'Satz des Pythagoras', passt: /pythagoras|dreieck/i, neu: z => { const [a, b, c] = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]][z(0, 3)].map((x, _, l) => x * (l[2] < 13 ? z.fest : 1)); return z(0, 1) ? [`Rechtwinkliges Dreieck, Katheten ${a} cm und ${b} cm. Wie viele cm ist die Hypotenuse lang?`, c, `${a}² + ${b}² = ${c * c}, Wurzel daraus: ${c}`] : [`Rechtwinkliges Dreieck, Hypotenuse ${c} cm, eine Kathete ${a} cm. Wie viele cm ist die andere Kathete lang?`, b, `${c}² − ${a}² = ${b * b}, Wurzel daraus: ${b}`]; } },
    flaeche: { name: 'Flächen und Umfang', passt: /fläche|umfang|rechteck|geometrie|quadrat\b|parallelogramm/i, neu: z => { const a = z(3, 15), b = z(2, 12) * 2, m = z(0, 2); return m === 0 ? [`Rechteck, ${a} cm lang und ${b} cm breit. Wie groß ist die Fläche in cm²?`, a * b, `Länge mal Breite: ${a} · ${b}`] : m === 1 ? [`Rechteck, ${a} cm lang und ${b} cm breit. Wie groß ist der Umfang in cm?`, 2 * (a + b), `2 · (${a} + ${b})`] : [`Dreieck, Grundseite ${b} cm, Höhe ${a} cm. Wie groß ist die Fläche in cm²?`, a * b / 2, `Grundseite mal Höhe durch 2: ${b} · ${a} : 2`]; } }
  };
  function rechenaufgabe(art) {
    const z = (von, bis) => von + Math.floor(Math.random() * (bis - von + 1)); z.fest = z(1, 4);
    const [frage, wert, weg, text] = RECHNEN[art].neu(z);
    return { art: 'zahl', frage, wert, weg, loesung: text || de(wert).replace('-', '−') };
  }
  // Versteht 0,75 und 3/4 und 1 1/2 und −5, auch mit Einheit dahinter.
  function alsZahl(text) {
    const t = String(text).replace(/[−–]/g, '-').replace(/x\s*=/i, '').replace(/(€|%|cm²?|euro)\s*$/i, '').trim();
    let m = t.match(/^(-?)\s*(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
    if (m) return +m[4] ? (m[1] ? -1 : 1) * ((+m[2] || 0) + m[3] / m[4]) : NaN;
    m = t.match(/^-?\s*\d+(?:[.,]\d+)?$/);
    return m ? Number(t.replace(/\s/g, '').replace(',', '.')) : NaN;
  }
  const zahlRichtig = (text, wert) => Math.abs(alsZahl(text) - wert) < 1e-3;

  const api = { kuerze, RECHNEN, rechenaufgabe, alsZahl, zahlRichtig, heute, plusTage, tageBis, wochentag, alsDatum, alsText, ABSTAND, einsortieren, heuteDran, glatt, bedeutungen, pruefe, pruefeFormen, verteile, planen, istFrei, leseTabelle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Logik = api;
})(typeof self !== 'undefined' ? self : this);
