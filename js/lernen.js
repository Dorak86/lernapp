/* Lerneinheiten: eine feste Folge von Schritten mit Zeitangabe.
   Während K.lernt gesetzt ist, bleibt die Navigation ausgeblendet. */
(function () {
  'use strict';
  const L = window.Logik, K = window.K, { esc, $, anzahl } = K;
  const misch = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const WERT = [['sass', 'saß'], ['unsicher', 'unsicher'], ['nochmal', 'nochmal']];
  const bewerte = (karte, wert) => {
    const tag = L.heute();
    // Vor dem Termin geübte Karten rücken nicht vor, falsche gehen aber immer zurück.
    if (karte.seit && karte.faellig > tag && wert !== 'nochmal') return;
    Object.assign(karte, L.einsortieren(karte, wert, tag));
  };
  K.zf = t => t.zf || (t.zf = { begriffe: [], fragen: [] });
  K.zfText = t => {
    const z = K.zf(t);
    return (z.begriffe.length ? `<dl class="begriffe">${z.begriffe.map(b => `<div><dt>${esc(b.wort)}</dt><dd>${esc(b.text) || '<em>noch nicht erklärt</em>'}</dd></div>`).join('')}</dl>` : '')
      || `<p>Vergleiche mit deiner Quelle${t.quelle ? ': ' + esc(t.quelle) : ''}.</p>`;
  };

  /* ---------- Einheiten zusammenstellen ---------- */
  function los(einheit) {
    K.lernt = { i: 0, uebersprungen: 0, papier: false, schwierig: [], gewusst: 0, gefragt: 0, ...einheit };
    K.lernt.schritte = K.lernt.schritte.filter(Boolean);
    betrete(); K.gehe('lernen');
  }

  K.lerneVokabeln = (sprache, lektion) => {
    const e = K.d.einstellungen, alle = K.sprachKarten(sprache);
    let karten = lektion ? misch(alle.filter(k => k.lektion === lektion)) : L.heuteDran(alle, L.heute(), e.neuProTag, K.neuHeute()).slice(0, 20);
    if (lektion) { let frei = Math.max(0, e.neuProTag - K.neuHeute()); karten = karten.filter(k => k.seit || frei-- > 0).slice(0, 20); }
    if (!karten.length) return K.melde('Heute sind keine Wörter mehr dran.');
    karten = misch(karten);
    const richtung = {};
    karten.forEach(k => { richtung[k.id] = e.richtung === 'gemischt' ? (Math.random() < (sprache === 'la' ? .2 : .5) ? 'rueck' : 'vor') : e.richtung; });
    const schritte = [], ids = karten.map(k => k.id);
    if (e.modus === 'heft') for (let i = 0; i < ids.length; i += 10) {
      const teil = ids.slice(i, i + 10);
      schritte.push({ typ: 'heft', titel: 'Jetzt ins Heft', min: Math.max(3, teil.length), auftrag: `Schreib ${anzahl(teil.length, 'Vokabel', 'Vokabeln')} mit der Übersetzung ins Heft.`, karten: teil });
    } else {
      schritte.push({ typ: 'karten', titel: 'Abfrage', min: Math.max(2, Math.ceil(ids.length * .4)), karten: ids, modus: e.modus });
      schritte.push({ typ: 'heft', titel: 'Jetzt ins Heft', min: 3, schwierige: true, ersatz: ids.slice(0, 5) });
    }
    los({ ablauf: 'Vokabeln', titel: sprache === 'la' ? 'Latein: Vokabeln' : 'Englisch: Vokabeln', sprache, richtung, schritte, dauer: schritte.reduce((s, x) => s + x.min, 0) });
  };

  K.lerneNeu = (themaId, dauer = 30, ab = 0) => {
    const m = L.verteile(dauer, [7, 3, 9, 6, 5]);
    los({ ablauf: 'Neues Thema', art: 'neu', thema: themaId, titel: K.thema(themaId).titel, dauer, i: ab, schritte: [
      { typ: 'quelle', titel: 'Quelle und Lesen' }, { typ: 'begriffe', titel: 'Schlüsselbegriffe' }, { typ: 'erklaeren', titel: 'In eigenen Worten' }, { typ: 'fragen', titel: 'Mögliche Prüfungsfragen' },
      { typ: 'heft', titel: 'Aus dem Kopf aufschreiben', auftrag: 'Buch zu! Schreib das Wichtigste auf eine Heftseite, ohne nachzusehen.', loesung: 'zf', fuerThema: true }
    ].map((s, i) => ({ ...s, min: m[i] })) });
  };

  K.lerneWdh = (themaId, dauer = 15) => {
    const t = K.thema(themaId), alle = K.themaKarten(themaId), tag = L.heute();
    const faellig = alle.filter(k => k.faellig <= tag), karten = misch(faellig.length ? faellig : alle).slice(0, 15).map(k => k.id);
    const m = L.verteile(dauer, karten.length ? [8, 5, 2] : [0, 13, 2]);
    const kopf = K.zf(t).begriffe.length ? 'Schreib alle Schlüsselbegriffe auf, die dir einfallen, und erkläre jeden in einem Satz.' : `Schreib alles auf, was du noch über „${t.titel}“ weißt.`;
    los({ ablauf: 'Kurz wiederholen', art: 'wdh', thema: themaId, titel: t.titel, dauer, schritte: [
      karten.length && { typ: 'karten', titel: 'Fällige Karten', min: m[0], karten, modus: 'karte' },
      { typ: 'heft', titel: 'Jetzt ins Heft', min: m[1], schwierige: karten.length > 0, auftrag: kopf, loesung: 'zf', ohneWertung: true },
      { typ: 'einschaetzen', titel: 'Selbsteinschätzung', min: m[2] }
    ] });
  };

  K.lerneTest = (arbeitId, dauer) => {
    const a = K.arbeit(arbeitId), proThema = a.themen.map(id => misch(K.themaKarten(id)).sort((x, y) => x.fach - y.fach));
    const wahl = []; // reihum aus jedem Thema, schwächste Karten zuerst
    for (let r = 0; wahl.length < Math.max(5, Math.round(dauer / 3)) && proThema.some(p => p[r]); r++) proThema.forEach(p => p[r] && wahl.push(p[r].id));
    const offen = a.themen.filter((_, i) => !proThema[i].length).map(id => K.thema(id)?.titel).filter(Boolean);
    const auftrag = wahl.length ? 'Beantworte die Fragen auf Papier, wie in der Arbeit.' : 'Schreib zu jedem Thema auf, was in der Arbeit drankommen könnte, und beantworte es.';
    const m = dauer >= 45 ? [25, 5, dauer - 30] : [...L.verteile(dauer, [17, 8])];
    const s = { karten: wahl, auftrag, themenListe: offen, themen: a.themen };
    los({ ablauf: 'Vor der Arbeit', art: 'test', arbeit: arbeitId, titel: 'Probetest ' + K.fach(a.fach).name, dauer, schritte: [
      { typ: 'heft', titel: 'Probetest auf Papier', min: m[0], ...s, nurSchreiben: true },
      dauer >= 45 && { typ: 'pause', titel: 'Pause', min: m[1] },
      { typ: 'heft', titel: 'Fehler verbessern', min: m.at(-1), ...s, vergleich: true }
    ] });
  };

  // aufgaben: siehe ueben.js. Am Ende kommt wie immer ein Schritt auf Papier.
  K.lerneUeben = (themaId, aufgaben) => {
    const min = Math.max(3, Math.ceil(aufgaben.length * .7)), zahl = aufgaben[0].art === 'zahl';
    los({ ablauf: 'Üben', thema: themaId, titel: 'Übungen: ' + K.thema(themaId).titel, falsch: [], dauer: min + 4, schritte: [
      { typ: 'quiz', titel: 'Übungen', min, aufgaben }, { typ: 'heft', titel: 'Jetzt ins Heft', min: 4, ausQuiz: true, zahl }
    ] });
  };

  /* ---------- Ablauf ---------- */
  function betrete() {
    const S = K.lernt, s = S.schritte[S.i];
    if (!s) return;
    S.ende = Date.now() + s.min * 6e4; s.k = 0; s.wert = {}; s.phase = s.vergleich ? 'vergleich' : 'los';
    if (s.ausQuiz) {
      const f = S.falsch.slice(0, 5); s.quiz = f.length ? f : S.schritte[0].aufgaben.slice(0, 3);
      s.auftrag = s.zahl ? (f.length ? 'Rechne diese Aufgaben noch einmal schriftlich, mit Rechenweg.' : 'Alles richtig. Schreib zu diesen Aufgaben den Rechenweg auf.') : f.length ? 'Schreib diese Sätze vollständig ins Heft.' : 'Alles richtig. Schreib zu jeder Aufgabe einen eigenen Satz.';
    }
    if (s.typ === 'heft' && s.schwierige) {
      const ids = [...new Set(S.schwierig)].slice(0, 10);
      if (ids.length) { s.liste = ids; s.auftrag = S.sprache ? `Schreib ${ids.length === 1 ? 'das schwierige Wort' : `die ${ids.length} schwierigen Wörter`} mit der Übersetzung ins Heft.` : 'Beantworte diese Fragen schriftlich im Heft.'; }
      else if (S.sprache) { s.liste = s.ersatz; s.auftrag = 'Alles gewusst. Schreib mit diesen Wörtern je einen kurzen Satz.'; }
    }
  }
  function weiter() {
    const S = K.lernt; S.i++;
    if (S.i >= S.schritte.length) return fertig();
    betrete(); K.zeige();
  }

  function fertig() {
    const S = K.lernt, tag = L.heute(), d = K.d;
    const passend = d.arbeiten.length && S.thema ? K.plan.einheiten.filter(u => u.thema === S.thema && u.art === S.art && (S.art === 'neu' || u.datum <= tag)) : [];
    const jeArbeit = [...new Map(passend.map(u => [u.arbeit, u])).keys()];
    if (S.arbeit) jeArbeit.push(S.arbeit);
    const basis = { datum: tag, ablauf: S.ablauf, thema: S.thema || null, art: S.art || null, erledigt: true, papier: S.papier, uebersprungen: S.uebersprungen, nochmal: S.wertung === 'nochmal' };
    // Zählt eine Einheit für zwei Arbeiten, wird die Zeit nur einmal gerechnet.
    (jeArbeit.length ? jeArbeit : [null]).forEach((a, i) => d.einheiten.push({ id: K.uid(), ...basis, arbeit: a, dauer: i ? 0 : S.dauer }));
    if (S.thema && S.art) {
      const t = K.thema(S.thema);
      if (S.art === 'neu') t.gelernt = t.gelernt || tag;
      const w = S.wertung || 'unsicher', neu = L.einsortieren({ fach: t.stufe || 1 }, w, tag);
      t.wertung = w;
      t.stufe = neu.fach; t.faellig = neu.faellig;
    }
    S.fertig = true; K.speichern(); K.zeige();
  }

  const zeit = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  setInterval(() => {
    const u = $('#uhr'); if (!u || !K.lernt) return;
    const r = K.lernt.ende - Date.now(); u.textContent = zeit(r);
    const h = $('#uhr-hinweis'); if (h && r <= 0 && !h.textContent) h.textContent = 'Die Zeit ist um. Schreib in Ruhe zu Ende.';
  }, 500);

  const rahmen = (S, innen, art = '') => `<div class="einheit ${art}"><header class="lernkopf"><button class="rund" data-tun="abbrechen" aria-label="Lerneinheit beenden">${K.bild('zu')}</button><div><strong>${esc(S.titel)}</strong><ol class="punkte" aria-label="Schritt ${S.i + 1} von ${S.schritte.length}">${S.schritte.map((s, i) => `<li class="${i < S.i ? 'war' : i === S.i ? 'ist' : ''}" style="flex:${s.min}"></li>`).join('')}</ol></div><span class="uhr" id="uhr" aria-label="Restzeit">${zeit(S.ende - Date.now())}</span></header>${innen}</div>`;
  const ja = (text, tun = 'weiter') => `<button class="knopf haupt breit" data-tun="${tun}">${text}</button>`;

  /* ---------- Schritte ---------- */
  const SCHRITT = {
    quelle(S, s) {
      const t = K.thema(S.thema);
      return `<h1>${esc(s.titel)}</h1><form data-sende="quelle" class="felder" novalidate>
        <label>Thema<input name="titel" value="${esc(t.titel)}" autocomplete="off"></label>
        <label>Woher lernst du?<input name="quelle" value="${esc(t.quelle)}" placeholder="z. B. Buch S. 42–47, Arbeitsblatt vom Montag" autocomplete="off"></label>
        <p>Lies jetzt den Stoff in deiner Quelle einmal ganz durch.</p>${K.materialListe(t)}
        <button class="knopf haupt breit">Gelesen, weiter</button></form>`;
    },
    begriffe(S, s) {
      const b = K.zf(K.thema(S.thema)).begriffe, n = Math.min(7, Math.max(3, b.length, s.felder || 0));
      return `<h1>${esc(s.titel)}</h1><p>Welche drei bis sieben Wörter braucht man, um das Thema zu erklären?</p><form data-sende="begriffe" class="felder" novalidate>
        ${Array.from({ length: n }, (_, i) => `<label>Begriff ${i + 1}<input name="b${i}" data-id="${esc(b[i]?.id)}" value="${esc(b[i]?.wort)}" autocomplete="off" data-tippe="begriff" data-i="${i}"></label>`).join('')}
        ${n < 7 ? '<button type="button" class="knopf leise" data-tun="mehrBegriffe">Begriff hinzufügen</button>' : ''}
        <button class="knopf haupt breit">Begriffe übernehmen</button></form>`;
    },
    erklaeren(S, s) {
      return `<h1>${esc(s.titel)}</h1><p>Erkläre jeden Begriff in ein bis zwei eigenen Sätzen. Stell dir vor, du erklärst ihn jemandem aus der Klasse unter dir.</p><form data-sende="erklaeren" class="felder" novalidate>
        ${K.zf(K.thema(S.thema)).begriffe.map((b, i) => `<label>${esc(b.wort)}<textarea name="e${i}" rows="3" data-tippe="erklaerung" data-i="${i}">${esc(b.text)}</textarea></label>`).join('')}
        <button class="knopf haupt breit">Erklärungen übernehmen</button></form>`;
    },
    fragen(S, s) {
      const f = K.zf(K.thema(S.thema)).fragen, n = Math.min(5, Math.max(2, f.length, s.felder || 0));
      return `<h1>${esc(s.titel)}</h1><p>Was könnte in der Arbeit gefragt werden? Aus jeder Frage wird eine Karteikarte.</p><form data-sende="fragen" class="felder" novalidate>
        ${Array.from({ length: n }, (_, i) => `<fieldset class="paar"><legend>Frage ${i + 1}</legend><label>Frage<textarea name="f${i}" rows="2" data-tippe="frage" data-i="${i}">${esc(f[i]?.frage)}</textarea></label><label>Antwort in Stichworten<textarea name="a${i}" rows="2" data-tippe="antwort" data-i="${i}">${esc(f[i]?.antwort)}</textarea></label></fieldset>`).join('')}
        ${n < 5 ? '<button type="button" class="knopf leise" data-tun="mehrFragen">Frage hinzufügen</button>' : ''}
        <button class="knopf haupt breit">Karten erstellen</button></form>`;
    },
    pause: (S, s) => `<div class="mitte"><h1>Pause</h1><p>Steh auf, trink etwas, schau aus dem Fenster. Das Handy bleibt liegen.</p>${ja('Weiterlernen')}</div>`,
    einschaetzen: () => `<div class="mitte"><h1>Wie gut sitzt das Thema?</h1><p>Deine Einschätzung bestimmt, wann es wiederkommt.</p><div class="werte gross">${WERT.map(([w, t]) => `<button class="knopf w-${w}" data-tun="gesamt" data-wert="${w}">${t}</button>`).join('')}</div></div>`,

    karten(S, s) {
      const k = K.d.karten.find(x => x.id === s.karten[s.k]);
      if (!k) { s.k++; if (s.k >= s.karten.length) { setTimeout(weiter); return ''; } return SCHRITT.karten(S, s); }
      const rueck = S.richtung?.[k.id] === 'rueck', frage = rueck ? k.hinten : k.vorn, antwort = rueck ? k.vorn : k.hinten;
      const sprache = S.sprache ? (rueck ? S.sprache : 'de') : null, x = k.zusatz || {};
      const formen = S.sprache === 'la' && !rueck && K.d.einstellungen.formen && x.formen;
      const zeile = `<p class="zaehler">Karte ${s.k + 1} von ${s.karten.length}, ${k.seit ? 'Fach ' + k.fach : 'neu'}</p>`;
      const kopf = `<h1 class="frage${frage.length > 40 ? ' lang' : ''}" lang="${S.sprache && !rueck ? S.sprache : 'de'}">${esc(frage)}</h1>`;
      const mehr = [x.wortart, x.formen, x.beispiel].filter(Boolean).map(esc).join('<br>');
      const loesung = `<div class="loesung"><p class="antwort">${esc(antwort) || 'Vergleiche mit deiner Zusammenfassung.'}</p>${mehr ? `<p lang="${S.sprache || 'de'}">${mehr}</p>` : ''}</div>`;
      if (s.modus === 'tippen') {
        if (s.phase === 'los') return `${zeile}${kopf}<form data-sende="antwort" class="felder" novalidate><label>${sprache === 'de' ? 'Auf Deutsch' : sprache === 'la' ? 'Auf Latein' : 'Auf Englisch'}<input name="antwort" autofocus autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></label>
          ${formen ? '<label>Formen <small>Genitiv und Genus oder Stammformen</small><input name="formen" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label>' : ''}
          <button class="knopf haupt breit">Antwort prüfen</button><button type="button" class="knopf leise breit" data-tun="weissNicht">Weiß ich nicht</button></form>`;
        const e = s.ergebnis, gut = e.wort === 'richtig';
        const titel = gut ? (e.formen === false ? 'Bedeutung richtig, Formen noch nicht' : 'Richtig') : e.wort === 'tippfehler' ? 'Fast. War das ein Tippfehler?' : 'Noch nicht';
        return `${zeile}${kopf}<div class="ergebnis ${gut && e.formen !== false ? 'gut' : 'nicht'}" role="status"><h2>${titel}</h2>${e.eingabe && !(gut && e.formen !== false) ? `<p>Deine Antwort: ${esc(e.eingabe)}${e.formenEingabe ? '; ' + esc(e.formenEingabe) : ''}</p>` : ''}${loesung}</div>
          <button class="knopf haupt breit" data-tun="karteWeiter" autofocus>Weiter</button>${gut && e.formen !== false ? '' : '<button class="knopf leise breit" data-tun="dochRichtig">Als richtig werten</button>'}`;
      }
      return s.phase === 'los' ? `${zeile}${kopf}<button class="knopf haupt breit" data-tun="umdrehen" autofocus>Umdrehen</button>`
        : `${zeile}${kopf}${loesung}<div class="werte">${WERT.map(([w, t]) => `<button class="knopf w-${w}" data-tun="karteWert" data-wert="${w}">${t}</button>`).join('')}</div>`;
    },

    quiz(S, s) {
      const a = s.aufgaben[s.k], e = s.ergebnis, kopf = `<p class="zaehler">Aufgabe ${s.k + 1} von ${s.aufgaben.length}</p><h1 class="frage${a.frage.length > 26 ? ' lang' : ''}">${esc(a.frage)}</h1>`;
      if (!e) return kopf + (a.art === 'wahl' ? `<div class="auswahl">${a.optionen.map((o, i) => `<button class="knopf leise" data-tun="quizWahl" data-i="${i}">${esc(o)}</button>`).join('')}</div>`
        : `<form data-sende="quiz" class="felder" novalidate><label>${a.art === 'zahl' ? 'Dein Ergebnis <small>Brüche mit Schrägstrich, z. B. 3/4</small>' : 'Was fehlt?'}<input name="antwort" autofocus autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></label><button class="knopf haupt breit">Antwort prüfen</button></form>`);
      return `${kopf}<div class="ergebnis ${e.gut ? 'gut' : 'nicht'}" role="status"><h2>${e.gut ? 'Richtig' : 'Noch nicht'}</h2>${e.gut ? '' : `<p>Deine Antwort: ${esc(e.eingabe) || 'keine'}</p>`}<p class="antwort">${esc(a.loesung)}</p>${a.weg ? `<p>${esc(a.weg)}</p>` : ''}</div>
        <button class="knopf haupt breit" data-tun="quizWeiter" autofocus>Weiter</button>${e.gut || a.art !== 'tippen' ? '' : '<button class="knopf leise breit" data-tun="quizDoch">Als richtig werten</button>'}`;
    },

    heft(S, s) {
      const karten = (s.liste || s.karten || []).map(id => K.d.karten.find(k => k.id === id)).filter(Boolean);
      const vorn = k => S.richtung?.[k.id] === 'rueck' ? k.hinten : k.vorn, hinten = k => S.richtung?.[k.id] === 'rueck' ? k.vorn : k.hinten;
      const themen = s.themenListe?.length ? `<p>Schreib außerdem zu ${s.themenListe.length === 1 ? 'diesem Thema' : 'diesen Themen'} das Wichtigste auf: ${s.themenListe.map(esc).join(', ')}.</p>` : '';
      if (s.phase === 'los') return `<h1>${s.titel === 'Jetzt ins Heft' ? 'Jetzt ins Heft' : esc(s.titel)}</h1><p class="auftrag">${esc(s.auftrag)}</p>${karten.length ? `<ol class="fragen">${karten.map(k => `<li>${esc(vorn(k))}</li>`).join('')}</ol>` : ''}${s.quiz ? `<ol class="fragen">${s.quiz.map(a => `<li>${esc(a.frage)}</li>`).join('')}</ol>` : ''}${themen}<p id="uhr-hinweis" role="status"></p>
        <div class="unten">${ja('Fertig geschrieben', 'geschrieben')}<button class="knopf leise breit" data-tun="ueberspringen">Überspringen</button></div>`;
      const einzeln = s.karten?.length > 0;
      const offen = einzeln ? karten.filter(k => !s.wert[k.id]).length : 0;
      const zf = s.loesung === 'zf' && !karten.length ? K.zfText(K.thema(S.thema)) : s.vergleich ? s.themenListe.length || !karten.length ? s.themen.map(K.thema).filter(t => t && (!karten.length || s.themenListe.includes(t.titel))).map(t => `<h2>${esc(t.titel)}</h2>${K.zfText(t)}`).join('') : '' : '';
      return `<h1>Vergleichen</h1><p class="auftrag">Verbessere mit einer anderen Farbe.</p>${karten.length ? `<ol class="fragen">${karten.map(k => `<li>${esc(vorn(k))}<span class="korrektur">${esc(hinten(k)) || 'Vergleiche mit deiner Zusammenfassung.'}${k.zusatz?.formen ? ` (${esc(k.zusatz.formen)})` : ''}</span>
        ${einzeln ? `<div class="werte klein" role="group" aria-label="Bewertung für ${esc(vorn(k))}">${WERT.map(([w, t]) => `<button class="knopf w-${w}" aria-pressed="${s.wert[k.id] === w}" data-tun="heftWert" data-id="${k.id}" data-wert="${w}">${t}</button>`).join('')}</div>` : ''}</li>`).join('')}</ol>` : ''}${s.quiz ? `<ol class="fragen">${s.quiz.map(a => `<li>${esc(a.frage)}<span class="korrektur">${esc(a.loesung)}</span>${a.weg ? esc(a.weg) : ''}</li>`).join('')}</ol>` : ''}${zf}
        <div class="unten">${einzeln ? `<button class="knopf haupt breit" data-tun="heftFertig">${offen ? `Noch ${offen} bewerten` : 'Bewertung übernehmen'}</button>` : s.ohneWertung ? ja('Verbessert') : `<p>Wie lief es?</p><div class="werte">${WERT.map(([w, t]) => `<button class="knopf w-${w}" data-tun="gesamt" data-wert="${w}">${t}</button>`).join('')}</div>`}</div>`;
    }
  };

  K.seiten.lernen = () => {
    const S = K.lernt;
    if (!S) { K.gehe('heute', true); return null; }
    if (S.fertig) {
      const t = S.thema && K.thema(S.thema), f = [];
      if (S.gefragt) f.push(`${S.gewusst} von ${S.gefragt} gewusst`);
      if (S.neueKarten) f.push(anzahl(S.neueKarten, 'neue Karteikarte', 'neue Karteikarten'));
      if (t?.faellig && S.art) f.push(`„${t.titel}“ kommt ${K.wann(t.faellig)} wieder`);
      else if (S.sprache) f.push('Was noch nicht saß, kommt morgen wieder');
      return `<div class="einheit abschluss"><h1>Geschafft</h1><ul>${f.map(x => `<li>${esc(x)}</li>`).join('')}</ul><button class="knopf haupt breit" data-tun="schliessen" autofocus>Zur Tagesübersicht</button></div>`;
    }
    const s = S.schritte[S.i], thema = S.thema && K.thema(S.thema), fach = thema && K.fach(thema.fach) || S.arbeit && K.fach(K.arbeit(S.arbeit).fach);
    const karo = fach && /mathe|physik|chemie|informatik/i.test(fach.name);
    return rahmen(S, `<div class="schritt">${SCHRITT[s.typ](S, s)}</div>`, s.typ === 'heft' ? 'papier' + (karo ? ' karo' : '') : '');
  };

  /* ---------- Knöpfe ---------- */
  const jetzt = () => K.lernt.schritte[K.lernt.i];
  const naechsteKarte = () => { const s = jetzt(); s.k++; s.phase = 'los'; s.ergebnis = null; K.speichern(); if (s.k >= s.karten.length) weiter(); else K.zeige(); };
  function werteKarte(wert) {
    const S = K.lernt, k = K.d.karten.find(x => x.id === jetzt().karten[jetzt().k]);
    S.gefragt++; if (wert === 'sass') S.gewusst++; else S.schwierig.push(k.id);
    bewerte(k, wert); naechsteKarte();
  }
  function pruefeAntwort(eingabe, formenEingabe) {
    const S = K.lernt, s = jetzt(), k = K.d.karten.find(x => x.id === s.karten[s.k]), rueck = S.richtung[k.id] === 'rueck';
    const wort = L.pruefe(eingabe, rueck ? k.vorn : k.hinten, rueck ? S.sprache : 'de');
    s.ergebnis = { eingabe, formenEingabe, wort, formen: formenEingabe === null ? undefined : L.pruefeFormen(formenEingabe, k.zusatz.formen) };
    s.phase = 'gezeigt'; K.zeige();
  }
  const quizPruefen = eingabe => {
    const S = K.lernt, s = jetzt(), a = s.aufgaben[s.k];
    const gut = a.art === 'zahl' ? L.zahlRichtig(eingabe, a.wert) : a.art === 'wahl' ? eingabe === a.loesung : L.pruefe(eingabe, a.loesung, 'de') === 'richtig';
    S.gefragt++; if (gut) S.gewusst++; else S.falsch.push(a);
    s.ergebnis = { eingabe, gut }; K.zeige();
  };
  K.sende.quiz = (f, w) => { const e = w.get('antwort').trim(); if (jetzt().aufgaben[jetzt().k].art === 'zahl' && e && Number.isNaN(L.alsZahl(e))) return K.fehler(f, 'antwort', 'Gib nur die Zahl ein, z. B. 12 oder 0,5 oder 3/4.'); quizPruefen(e); };
  Object.assign(K.tun, {
    quizWahl: d => { const s = jetzt(); quizPruefen(s.aufgaben[s.k].optionen[d.i]); },
    quizWeiter() { const s = jetzt(); s.ergebnis = null; s.k++; if (s.k >= s.aufgaben.length) weiter(); else K.zeige(); },
    quizDoch() { K.lernt.gewusst++; K.lernt.falsch.pop(); K.tun.quizWeiter(); },
    weiter,
    async abbrechen() { if (await K.frage('Lerneinheit beenden?', 'Bewertete Karten und dein Text bleiben gespeichert. Die Einheit zählt noch nicht als erledigt.', 'Einheit beenden')) { K.lernt = null; K.gehe('heute', true); } },
    schliessen() { K.lernt = null; K.gehe('heute', true); },
    umdrehen() { jetzt().phase = 'gezeigt'; K.zeige(); },
    karteWert: d => werteKarte(d.wert),
    karteWeiter() { const e = jetzt().ergebnis; werteKarte(e.wort !== 'richtig' ? 'nochmal' : e.formen === false ? 'unsicher' : 'sass'); },
    dochRichtig: () => werteKarte('sass'),
    weissNicht: () => pruefeAntwort('', $('[name=formen]') ? '' : null),
    geschrieben() { const s = jetzt(); K.lernt.papier = true; if (s.nurSchreiben) return weiter(); s.phase = 'vergleich'; K.zeige(); },
    ueberspringen() {
      const S = K.lernt, s = jetzt(); S.uebersprungen++;
      if (s.nurSchreiben) { S.schritte.length = S.i + 1; S.wertung = 'unsicher'; }
      weiter();
    },
    heftWert(d) { jetzt().wert[d.id] = d.wert; K.zeige(true); },
    heftFertig() {
      const S = K.lernt, s = jetzt(), offen = s.karten.find(id => !s.wert[id] && K.d.karten.some(k => k.id === id));
      if (offen) return $(`[data-id="${offen}"]`).scrollIntoView({ block: 'center' });
      s.karten.forEach(id => { const k = K.d.karten.find(x => x.id === id); if (!k) return; S.gefragt++; if (s.wert[id] === 'sass') S.gewusst++; else S.schwierig.push(id); bewerte(k, s.wert[id]); });
      weiter();
    },
    gesamt(d) {
      const S = K.lernt, s = jetzt(); S.wertung = d.wert;
      if (S.sprache && d.wert === 'nochmal') (s.liste || []).forEach(id => { const k = K.d.karten.find(x => x.id === id); if (k) bewerte(k, 'nochmal'); });
      weiter();
    },
    mehrBegriffe() { jetzt().felder = document.querySelectorAll('[data-tippe=begriff]').length + 1; K.zeige(true); },
    mehrFragen() { jetzt().felder = document.querySelectorAll('[data-tippe=frage]').length + 1; K.zeige(true); }
  });

  // Alles Getippte landet sofort im Thema, damit nichts verloren geht.
  let spaeter; const merke = () => { clearTimeout(spaeter); spaeter = setTimeout(() => K.speichern(), 400); };
  const zf = () => K.zf(K.thema(K.lernt.thema));
  const platz = (liste, i, neu) => { while (liste.length <= i) liste.push(neu()); return liste[i]; };
  const neuerB = () => ({ id: K.uid(), wort: '', text: '' }), neueF = () => ({ id: K.uid(), frage: '', antwort: '' });
  Object.assign(K.aendere, {
    begriff: e => { platz(zf().begriffe, +e.dataset.i, neuerB).wort = e.value; merke(); },
    erklaerung: e => { zf().begriffe[+e.dataset.i].text = e.value; merke(); },
    frage: e => { platz(zf().fragen, +e.dataset.i, neueF).frage = e.value; merke(); },
    antwort: e => { platz(zf().fragen, +e.dataset.i, neueF).antwort = e.value; merke(); }
  });
  Object.assign(K.sende, {
    antwort: (f, w) => pruefeAntwort(w.get('antwort'), f.elements.formen ? w.get('formen') : null),
    quelle(f, w) {
      const t = K.thema(K.lernt.thema), titel = w.get('titel').trim();
      if (!titel) return K.fehler(f, 'titel', 'Gib dem Thema einen Namen.');
      if (!w.get('quelle').trim() && !(t.material || []).length) return K.fehler(f, 'quelle', 'Trag ein, wo der Stoff steht, damit du ihn wiederfindest.');
      t.titel = K.lernt.titel = titel; t.quelle = w.get('quelle').trim(); K.speichern(); weiter();
    },
    begriffe(f) {
      const z = zf(); z.begriffe.forEach(b => { b.wort = b.wort.trim(); });
      const voll = z.begriffe.filter(b => b.wort);
      if (voll.length < 3) { const i = [0, 1, 2].find(n => !f.elements['b' + n].value.trim()); return K.fehler(f, 'b' + i, `Es fehlen noch ${3 - voll.length}. Drei Begriffe sind das Minimum.`); }
      z.begriffe = voll; K.speichern(); weiter();
    },
    erklaeren(f) {
      const i = zf().begriffe.findIndex(b => !(b.text || '').trim());
      if (i >= 0) return K.fehler(f, 'e' + i, 'Hier fehlt noch deine Erklärung. Ein Satz reicht.');
      K.speichern(); weiter();
    },
    fragen(f) {
      const z = zf(), voll = z.fragen.filter(x => x.frage.trim());
      const halb = z.fragen.findIndex(x => !x.frage.trim() && x.antwort.trim());
      if (halb >= 0) return K.fehler(f, 'f' + halb, 'Zu dieser Antwort fehlt die Frage.');
      if (voll.length < 2) return K.fehler(f, 'f' + (f.elements.f0.value.trim() ? 1 : 0), 'Zwei Fragen sind das Minimum.');
      z.fragen = voll; z.fertig = L.heute();
      const thema = K.lernt.thema, tag = L.heute(); let neu = 0;
      K.d.karten = K.d.karten.filter(k => !(k.thema === thema && k.frage && !voll.some(q => q.id === k.frage)));
      voll.forEach(q => {
        const da = K.d.karten.find(k => k.frage === q.id), inhalt = { vorn: q.frage.trim(), hinten: q.antwort.trim() };
        if (da) Object.assign(da, inhalt); else { neu++; K.d.karten.push({ id: K.uid(), thema, frage: q.id, ...inhalt, fach: 1, seit: tag, faellig: L.plusTage(tag, 1) }); }
      });
      K.lernt.neueKarten = neu; K.speichern(); weiter();
    }
  });
})();
