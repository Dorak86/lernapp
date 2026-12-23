/* Hilfen im Thema: Erklärung, Kurzfassung und Übungen. */
(function () {
  'use strict';
  const L = window.Logik, K = window.K, { esc, $, anzahl } = K;
  const misch = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  const hole = id => { const t = K.thema(id); if (!t) K.gehe('faecher', true); return t; };
  const stoff = t => t.material || [];
  const quelle = m => /^https:\/\//.test(m.url || '') ? `<p class="klein">Aus <a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(m.quelle)}: ${esc(m.titel)}</a>, ${esc(m.lizenz)}</p>` : '';
  function merke(t, a) {
    const m = (t.material ||= []), da = m.find(x => x.url === a.url);
    if (da) { Object.assign(da, a); return da; }
    const neu = { id: K.uid(), ...a, datum: L.heute() }; m.push(neu); return neu;
  }
  const NETZ_FEHLT = () => K.vorschau ? 'Die Vorschau hat keinen Internetzugang. In der veröffentlichten App klappt das. Du kannst beim Thema aber einen eigenen Text einfügen.' : 'Keine Verbindung zu den Nachschlagewerken. Prüfe dein Internet und versuch es noch einmal.';

  /* ---------- Erklärung ---------- */
  const ART = [['klexikon', 'Einfach erklärt'], ['wikipedia', 'Genauer erklärt']];
  let erkl = { thema: null };
  function ladeErklaerung(id, wort) {
    const lauf = erkl = { thema: id, wort, teile: {} };
    ART.forEach(([q]) => {
      lauf.teile[q] = 'laedt';
      Netz.erklaere(q, wort).then(a => { lauf.teile[q] = a || 'nichts'; }, () => { lauf.teile[q] = 'fehler'; }).then(() => { if (erkl === lauf && K.ort() === 'erklaerung-' + id) K.zeige(true); });
    });
  }
  K.seiten.erklaerung = id => {
    const t = hole(id); if (!t) return null;
    const netz = K.d.einstellungen.internet, z = K.zf(t).begriffe.filter(b => b.wort);
    if (erkl.thema !== id) { if (netz) ladeErklaerung(id, t.titel); else erkl = { thema: id, wort: t.titel, teile: {} }; }
    const alleFehler = netz && ART.every(([q]) => erkl.teile[q] === 'fehler');
    const teil = ([q, titel]) => {
      const a = erkl.teile[q]; if (!a) return '';
      const da = a.html && stoff(t).some(m => m.url === a.url);
      return `<section class="erklaerung" aria-busy="${a === 'laedt'}"><h2>${titel}</h2>${a === 'laedt' ? '<p>Wird geladen …</p>' : a === 'fehler' ? '<p>Gerade nicht erreichbar.</p>' : a === 'nichts' ? '<p>Dazu gibt es hier keinen Artikel.</p>'
        : `<h3>${esc(a.titel)}</h3><div class="text">${Netz.abschnitte(a.html)[0].html}</div>${quelle(a)}<div class="reihe">${da ? '<p class="klein">Beim Thema gespeichert.</p>' : `<button class="knopf leise" data-tun="erklMerken" data-q="${q}">Beim Thema speichern</button>`}</div>`}</section>`;
    };
    return `${K.themaKopf(t, 'Erklärung')}
      ${netz ? `<form data-sende="erklaere" data-id="${id}" class="felder suchzeile" novalidate><label>Was soll erklärt werden?<input name="wort" type="search" value="${esc(erkl.wort)}" enterkeyhint="search"></label><button class="knopf haupt">Erklären</button></form>
      ${z.length ? `<div class="reihe">${z.map(b => `<button class="knopf leise" data-tun="erklWort" data-id="${id}" data-wort="${esc(b.wort)}">${esc(b.wort)}</button>`).join('')}</div>` : ''}` : '<p class="hinweis">Das Internet ist in den Einstellungen ausgeschaltet.</p>'}
      ${alleFehler ? `<p class="hinweis">${NETZ_FEHLT()}</p>` : ART.map(teil).join('')}
      ${netz ? `<p><a href="#netz-${id}">Nicht das Richtige? Selbst suchen</a></p>` : ''}`;
  };
  K.sende.erklaere = (f, w) => { const x = w.get('wort').trim(); if (!x) return K.fehler(f, 'wort', 'Schreib den Begriff, den du nicht verstehst.'); ladeErklaerung(f.dataset.id, x); K.zeige(true); };
  K.tun.erklWort = d => { ladeErklaerung(d.id, d.wort); K.zeige(); };
  K.tun.erklMerken = ({ q }) => { merke(K.thema(erkl.thema), erkl.teile[q]); K.speichern(); K.zeige(true); K.melde('Gespeichert. Daraus kann die App jetzt Kurzfassung und Übungen machen.'); };

  /* ---------- Lernstoff holen, wenn noch keiner da ist ---------- */
  const ohneStoff = (t, wozu) => `<p class="leer">${wozu} braucht die App einen Text zu „${esc(t.titel)}“.</p>${K.d.einstellungen.internet ? `<button class="knopf haupt" data-tun="stoffHolen" data-id="${t.id}">Text aus dem Internet holen</button>` : ''}`;
  K.tun.stoffHolen = async ({ id }, knopf) => {
    const t = K.thema(id), ort = K.ort(); knopf.disabled = true; knopf.textContent = 'Wird geholt …';
    const r = await Promise.allSettled(ART.map(([q]) => Netz.erklaere(q, t.titel))), da = r.map(x => x.value).filter(Boolean);
    if (!da.length) { if (K.ort() === ort) K.zeige(true); return K.melde(r.every(x => x.status === 'rejected') ? NETZ_FEHLT() : 'Dazu wurde nichts gefunden. Füge beim Thema einen eigenen Text ein.', true); }
    da.forEach(a => merke(t, a)); K.speichern(); if (K.ort() === ort) K.zeige(true); K.melde('Geholt: ' + da.map(a => `„${a.titel}“ (${a.quelle})`).join(' und '));
  };

  /* ---------- Kurzfassung ---------- */
  let laenge = '6';
  K.seiten.kurz = id => {
    const t = hole(id); if (!t) return null;
    const teile = stoff(t).map(m => ({ m, saetze: Netz.kurz(m.html, +laenge), begriffe: Netz.zerlege(m.html).begriffe.slice(0, 7) }));
    const habe = new Set(K.zf(t).begriffe.map(b => b.wort.toLowerCase()));
    return `${K.themaKopf(t, 'Kurzfassung')}
      ${teile.length ? K.wahl('laenge', [['4', 'Kurz'], ['6', 'Mittel'], ['12', 'Lang']], laenge, 'Länge') : ohneStoff(t, 'Für eine Kurzfassung')}
      ${teile.map(({ m, saetze, begriffe }) => `<section class="kurzteil"><h2>${esc(m.titel)}</h2>${saetze.length ? `<ul class="stichpunkte">${saetze.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p>Der Text ist zu kurz zum Kürzen. Lies ihn am besten ganz.</p>'}
        ${begriffe.length ? `<h3>Wichtige Begriffe</h3><div class="reihe">${begriffe.map(b => habe.has(b.toLowerCase()) ? `<span class="chip">${esc(b)}</span>` : `<button class="knopf leise" data-tun="begriffMerken" data-id="${id}" data-wort="${esc(b)}" aria-label="${esc(b)} zu deiner Zusammenfassung hinzufügen">+ ${esc(b)}</button>`).join('')}</div>` : ''}
        ${quelle(m)}<p><a href="#material-${id}-${m.id}">Ganzen Text lesen</a></p></section>`).join('')}
      ${teile.length ? '<p class="klein">Die Sätze stammen wörtlich aus dem Text, die App wählt nur die wichtigsten aus. Am besten merkst du dir etwas, wenn du es danach selbst zusammenfasst.</p>' : ''}
      <details class="auf"${teile.length ? '' : ' open'}><summary>Eigenen Text zusammenfassen</summary><form data-sende="text" data-id="${id}" class="felder" novalidate><label>Überschrift<input name="titel" autocomplete="off"></label><label>Text<textarea name="text" rows="7"></textarea></label><label>oder Textdatei öffnen<input type="file" accept=".txt,.md,text/plain" data-aendere="textdatei"></label><button class="knopf ${teile.length ? 'leise' : 'haupt'}">Text zusammenfassen</button></form></details>`;
  };
  K.aendere.laenge = e => { laenge = e.value; K.zeige(true); };
  K.tun.begriffMerken = ({ id, wort }) => {
    const z = K.zf(K.thema(id)); z.begriffe = z.begriffe.filter(b => b.wort);
    if (z.begriffe.length >= 7) return K.melde('Sieben Begriffe sind genug für ein Thema.', true);
    z.begriffe.push({ id: K.uid(), wort, text: '' }); K.speichern(); K.zeige(true); K.melde(`„${wort}“ steht jetzt in deiner Zusammenfassung. Erkläre es dort mit eigenen Worten.`);
  };

  /* ---------- Übungen ---------- */
  const auswahl = (richtig, andere) => { const a = [...new Set(andere)].filter(x => x && x !== richtig); return a.length < 2 ? null : misch([richtig, ...misch(a).slice(0, 3)]); };
  function sammle(t) {
    const aus = [];
    stoff(t).forEach(m => Netz.luecken(m.html, 14).forEach((l, i) => {
      const optionen = i % 3 === 2 ? null : auswahl(l.hinten, l.andere.slice(0, 10));
      aus.push({ art: optionen ? 'wahl' : 'tippen', frage: l.vorn, loesung: l.hinten, optionen });
    }));
    const b = K.zf(t).begriffe.filter(x => x.wort && x.text);
    b.forEach(x => { const o = auswahl(x.wort, b.map(y => y.wort)); if (o) aus.push({ art: 'wahl', frage: `Welcher Begriff ist gemeint? ${x.text}`, loesung: x.wort, optionen: o }); });
    const k = K.themaKarten(t.id).filter(x => x.hinten && !x.vorn.includes('_____'));
    k.forEach(x => { const o = auswahl(x.hinten, k.map(y => y.hinten)); if (o) aus.push({ art: 'wahl', frage: x.vorn, loesung: x.hinten, optionen: o }); });
    return aus;
  }
  const istMathe = t => /mathe/i.test(K.fach(t.fach).name);
  K.seiten.uebungen = id => {
    const t = hole(id); if (!t) return null;
    const n = Math.min(10, sammle(t).length), mathe = istMathe(t), arten = Object.entries(L.RECHNEN), passt = arten.find(([, a]) => a.passt.test(t.titel));
    const text = n ? `<h2>${mathe ? 'Fragen zum Lernstoff' : 'Fragen zu deinem Lernstoff'}</h2><p>Lücken füllen und richtige Antworten finden. Am Ende schreibst du auf, was noch nicht saß.</p><button class="knopf ${mathe ? 'leise' : 'haupt gross'}" data-tun="ueben" data-id="${id}">${anzahl(n, 'Aufgabe', 'Aufgaben')} üben</button>` : '';
    const rechnen = mathe ? `<form data-sende="rechnen" data-id="${id}" class="felder schmal"><h2>Rechnen</h2><label>Was willst du üben?<select name="art">${passt ? '' : '<option value="">Bitte wählen</option>'}${arten.map(([k, a]) => `<option value="${k}"${passt?.[0] === k ? ' selected' : ''}>${a.name}</option>`).join('')}</select></label><button class="knopf haupt">10 Aufgaben rechnen</button></form>` : '';
    const mehr = K.d.einstellungen.internet ? `<h2>Mehr Übungen im Netz <small>öffnet eine Websuche im Browser</small></h2><ul class="liste">${Netz.linksFuer(K.fach(t.fach).name, t.titel + ' Übungen').map(l => `<li><a class="zeile" target="_blank" rel="noopener noreferrer" href="${esc(l.url)}"><span><strong>${l.name}</strong> ${l.info}</span></a></li>`).join('')}</ul>` : '';
    return `${K.themaKopf(t, 'Übungen')}${rechnen}${text || (mathe ? '' : ohneStoff(t, 'Für Übungen'))}${mehr}`;
  };
  K.tun.ueben = ({ id }) => K.lerneUeben(id, misch(sammle(K.thema(id))).slice(0, 10));
  K.sende.rechnen = (f, w) => {
    const art = w.get('art'); if (!art) return K.fehler(f, 'art', 'Wähle aus, was du üben willst.');
    const a = new Map(); for (let i = 0; i < 80 && a.size < 10; i++) { const x = L.rechenaufgabe(art); a.set(x.frage, x); }
    K.lerneUeben(f.dataset.id, [...a.values()]);
  };
})();
