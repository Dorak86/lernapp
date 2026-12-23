/* Bildschirme: Heute, Fächer, Vokabeln, Plan, Internet und Einstellungen. */
(function () {
  'use strict';
  const L = window.Logik, K = window.K, { esc, $, anzahl, datumLang, datumKurz, wann, marke, kopf, wahl, bild } = K;
  const SPRACHE = { en: 'Englisch', la: 'Latein' };
  const sprachen = () => Object.keys(SPRACHE).filter(s => K.d.faecher.some(f => f.sprache === s));
  const heft = f => `--f:${esc(f.farbe)}`;

  /* ---------- Erster Start ---------- */
  K.seiten.start = () => `<h1>Welche Fächer hast du?</h1><p>Tipp alle an, für die du lernen willst. Ändern geht später jederzeit.</p>
    <form data-sende="start"><div class="faecherwahl">${Object.entries(K.FAECHER).map(([n, f]) => `<label style="--f:${f}"><input type="checkbox" name="fach" value="${n}"${/Deutsch|Mathe|Englisch|Latein/.test(n) ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div><label>Eigenes Fach <small>falls eines fehlt, mehrere mit Komma trennen</small><input name="eigene" autocomplete="off"></label><br>
    <button class="knopf haupt breit">Fächer anlegen</button></form>
    <p class="klein">Alles bleibt auf diesem Gerät. Hast du schon eine Sicherung? <button class="text" data-tun="importWahl">Sicherung einspielen</button></p>${importFeld()}`;
  K.sende.start = (f, w) => {
    const n = [...new Set([...w.getAll('fach'), ...w.get('eigene').split(',').map(x => x.trim()).filter(Boolean)])]; if (!n.length) return K.melde('Wähle mindestens ein Fach.', true);
    n.forEach((name, i) => K.d.faecher.push(neuesFach(name, K.FAECHER[name] || K.FARBEN[(i * 5 + 3) % K.FARBEN.length])));
    K.d.sicherung.start = L.heute(); Speicher.dauerhaft(); K.speichern(); K.gehe('heute', true);
  };
  const neuesFach = (name, farbe) => ({ id: K.uid(), name, farbe, sprache: /^engl/i.test(name) ? 'en' : /^latein/i.test(name) ? 'la' : null });

  /* ---------- Heute ---------- */
  const einheitTitel = u => u.art === 'test' ? 'Probetest auf Papier' : `${K.thema(u.thema)?.titel || 'Thema'} ${u.art === 'neu' ? 'neu lernen' : 'wiederholen'}`;
  const einheitFach = u => K.fach(K.arbeit(u.arbeit)?.fach) || K.d.faecher[0];

  function aufgaben() {
    const tag = L.heute(), e = K.d.einstellungen, liste = [];
    let frei = e.minuten - K.d.einheiten.filter(u => u.datum === tag).reduce((s, u) => s + u.dauer, 0);
    const imPlan = K.plan.einheiten.filter(u => u.datum === tag);
    imPlan.forEach(u => liste.push({ ziel: 'plan:' + u.id, titel: einheitTitel(u), fach: einheitFach(u), dauer: u.dauer, pflicht: true }));
    sprachen().forEach(s => {
      const n = Math.min(20, L.heuteDran(K.sprachKarten(s), tag, e.neuProTag, K.neuHeute()).length);
      if (n) liste.push({ ziel: 'vok:' + s, titel: anzahl(n, 'Vokabel', 'Vokabeln') + ' üben', fach: K.d.faecher.find(f => f.sprache === s), dauer: Math.max(5, Math.ceil(n * .4) + 3) });
    });
    const verplant = new Set(K.plan.einheiten.map(u => u.thema));
    K.d.themen.filter(t => t.faellig && t.faellig <= tag && !verplant.has(t.id)).sort((a, b) => a.faellig < b.faellig ? -1 : 1)
      .forEach(t => liste.push({ ziel: 'thema:' + t.id, titel: t.titel + ' wiederholen', fach: K.fach(t.fach), dauer: 15 }));
    liste.splice(3);
    liste.forEach((a, i) => { a.extra = i > 0 && !a.pflicht && a.dauer > frei; if (!a.extra) frei -= a.dauer; });
    return liste;
  }
  K.tun.lerne = ({ ziel }) => {
    const [art, ...r] = ziel.split(':'), id = r.join(':');
    if (art === 'vok') return K.lerneVokabeln(id);
    if (art === 'thema') return K.lerneWdh(id);
    if (art === 'neu') return K.lerneNeu(id);
    const u = K.plan.einheiten.find(x => x.id === id); if (!u) return K.zeige();
    if (u.art === 'test') K.lerneTest(u.arbeit, u.dauer); else if (u.art === 'neu') K.lerneNeu(u.thema, u.dauer); else K.lerneWdh(u.thema, u.dauer);
  };

  K.seiten.heute = () => {
    const tag = L.heute(), a = aufgaben(), d = K.d, erste = a[0];
    const arbeiten = d.arbeiten.filter(x => x.datum >= tag).sort((x, y) => x.datum < y.datum ? -1 : 1);
    const getan = d.einheiten.filter(u => u.datum === tag && u.dauer);
    const leer = !d.themen.length && !d.karten.length;
    const seit = d.sicherung.letzte || d.sicherung.start, sichern = !K.vorschau && seit && !leer && L.tageBis(seit, tag) >= 7;
    const knopf = erste ? `<button class="knopf haupt gross" data-tun="lerne" data-ziel="${esc(erste.ziel)}">Lernen starten</button>`
      : leer ? '<a class="knopf haupt gross" href="#arbeit-neu">Klassenarbeit eintragen</a>' : '';
    const haupt = erste ? `<p class="gross-titel">${esc(erste.titel)}</p><p>${marke(erste.fach)} etwa ${erste.dauer} Minuten</p>`
      : leer ? '<p class="gross-titel">Wann ist die nächste Arbeit?</p><p>Trag Datum und Themen ein. Die App verteilt das Lernen auf die Tage.</p>'
      : `<p class="gross-titel">${getan.length ? 'Für heute ist alles geschafft.' : 'Heute ist nichts dran.'}</p><p>${getan.length ? `Du hast ${getan.reduce((s, u) => s + u.dauer, 0)} Minuten gelernt.` : 'Genieß den freien Tag.'}</p>`;
    const zeile = x => `<li><button class="zeile" data-tun="lerne" data-ziel="${esc(x.ziel)}">${marke(x.fach)}<span>${esc(x.titel)}</span><span class="min">${x.dauer} min</span></button></li>`;
    const rest = a.slice(1).filter(x => !x.extra), extra = a.slice(1).filter(x => x.extra);
    return `<section class="tafel">${kopf('Heute', '', `<p>${datumLang(tag)}</p>`)}${haupt}${knopf}</section>
      ${K.vorschau ? '<p class="hinweis">Das ist die Vorschau zum Ausprobieren. Internetsuche, Wörterbuch, Sicherung und Offline-Betrieb gehen erst in der veröffentlichten App.</p>' : ''}
      ${K.d.umverteilt === tag ? `<p class="hinweis">${Object.values(K.plan.hinweise).some(h => h.fehlt.length) ? 'Dein Plan ist angepasst, aber nicht alles passt noch in deine Lernzeit. <a href="#plan">Im Plan ansehen</a>' : 'Dein Plan ist angepasst: Was offen war, liegt jetzt auf den nächsten Tagen.'}</p>` : ''}
      <div class="spalten"><div>
      ${rest.length ? `<h2>Danach</h2><ul class="liste">${rest.map(zeile).join('')}</ul>` : ''}
      ${extra.length ? `<h2>Wenn du noch Zeit hast</h2><ul class="liste">${extra.map(zeile).join('')}</ul>` : ''}
      ${leer ? `<h2>Oder fang hier an</h2><ul class="liste">${sprachen().length ? '<li><a class="zeile" href="#vokabeln">Vokabeln eintragen</a></li>' : ''}<li><a class="zeile" href="#faecher">Ein Thema zusammenfassen</a></li></ul>` : ''}
      ${sichern ? `<div class="hinweis"><p>${d.sicherung.letzte ? `Letzte Sicherung: ${datumLang(d.sicherung.letzte)}.` : 'Du hast noch keine Sicherung.'} Browser können Daten löschen, die Datei schützt dich davor.</p><button class="knopf leise" data-tun="export">Sicherung speichern</button></div>` : ''}
      </div><div>${arbeiten.length ? `<h2>Nächste Arbeiten</h2><ul class="liste">${arbeiten.slice(0, 3).map(x => `<li><a class="zeile" href="#arbeit-${x.id}">${marke(K.fach(x.fach))}<span>${datumLang(x.datum)}</span><span class="min">${wann(x.datum)}</span></a></li>`).join('')}</ul>` : ''}</div></div>`;
  };

  /* ---------- Fächer ---------- */
  // Reihenfolge der Fächer: selbst bestimmt, nach Name oder nach der nächsten Arbeit.
  const naechsteArbeit = f => K.d.arbeiten.filter(a => a.fach === f.id && a.datum >= L.heute()).map(a => a.datum).sort()[0] || '9999';
  const sortiert = () => {
    const f = [...K.d.faecher], art = K.d.einstellungen.sortierung || 'eigene', nachName = (a, b) => a.name.localeCompare(b.name, 'de');
    return art === 'name' ? f.sort(nachName) : art === 'arbeit' ? f.sort((a, b) => naechsteArbeit(a).localeCompare(naechsteArbeit(b)) || nachName(a, b)) : f;
  };
  K.aendere.sortierung = e => { K.d.einstellungen.sortierung = e.value; K.speichern(); K.zeige(true); };
  K.tun.fachSchieben = ({ id, n }) => {
    const f = K.d.faecher, i = f.findIndex(x => x.id === id), j = i + +n; if (j < 0 || j >= f.length) return;
    [f[i], f[j]] = [f[j], f[i]]; K.speichern(); K.zeige(true); ($(`[data-tun=fachSchieben][data-id="${id}"][data-n="${n}"]:not(:disabled)`) || $(`[data-tun=fachSchieben][data-id="${id}"]:not(:disabled)`))?.focus();
  };
  const themenVon = f => K.d.themen.filter(t => t.fach === f.id).sort((a, b) => a.titel.localeCompare(b.titel, 'de', { numeric: true }));
  const themenListe = t => `<ul class="liste">${t.map(x => `<li><a class="zeile" href="#thema-${x.id}"><span>${esc(x.titel)}</span><span class="min">${stand(x)}</span></a></li>`).join('')}</ul>`;

  K.seiten.faecher = () => {
    const f = sortiert(), art = K.d.einstellungen.sortierung || 'eigene', mit = f.filter(x => themenVon(x).length);
    return `${kopf('Fächer')}<a class="knopf haupt" href="#neuesthema">Thema anlegen</a>
      ${wahl('sortierung', [['eigene', 'Eigene'], ['name', 'A bis Z'], ['arbeit', 'Nächste Arbeit']], art, 'Sortieren nach')}
      <div class="regal">${f.map(x => { const n = themenVon(x).length, a = naechsteArbeit(x); return `<a class="heft" style="${heft(x)}" href="#fach-${x.id}"><span class="etikett"><strong>${esc(x.name)}</strong>${n ? anzahl(n, 'Thema', 'Themen') : 'noch leer'}${a < '9999' ? `<br>Arbeit ${wann(a)}` : ''}</span></a>`; }).join('')}<a class="heft neu" href="#neuesfach"><span>+</span>Fach anlegen</a></div>
      ${mit.length ? `<h2>Alle Themen nach Fach</h2>${mit.map(x => `<section class="gruppe"><h3>${marke(x)}</h3>${themenListe(themenVon(x))}</section>`).join('')}` : ''}
      ${art === 'eigene' && f.length > 1 ? `<details class="auf"${K.schiebt ? ' open' : ''} data-merke="schiebt"><summary>Reihenfolge ändern</summary><ul class="liste">${f.map((x, i) => `<li><div class="zeile">${marke(x)}<span></span><button class="rund hoch" data-tun="fachSchieben" data-id="${x.id}" data-n="-1"${i ? '' : ' disabled'} aria-label="${esc(x.name)} nach oben">${bild('zurueck')}</button><button class="rund runter" data-tun="fachSchieben" data-id="${x.id}" data-n="1"${i < f.length - 1 ? '' : ' disabled'} aria-label="${esc(x.name)} nach unten">${bild('zurueck')}</button></div></li>`).join('')}</ul></details>` : ''}`;
  };
  document.addEventListener('toggle', e => { const n = e.target.dataset?.merke; if (n) K[n] = e.target.open; }, true);

  K.seiten.neuesfach = () => `${kopf('Fach anlegen', 'faecher')}<form data-sende="fach" class="felder schmal" novalidate><label>Name des Fachs<input name="name" autofocus autocomplete="off" placeholder="z. B. Wirtschaft"></label>${farbwahl(K.FARBEN.find(x => !K.d.faecher.some(f => f.farbe === x)) || K.FARBEN[0])}<button class="knopf haupt">Fach anlegen</button></form>`;
  K.seiten.neuesthema = () => `${kopf('Thema anlegen', 'faecher')}<form data-sende="thema" class="felder schmal" novalidate><label>Fach<select name="fach">${sortiert().map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></label><label>Thema<input name="titel" autofocus autocomplete="off" placeholder="z. B. Fotosynthese"></label><button class="knopf haupt">Thema anlegen</button></form><p><a href="#neuesfach">Das Fach fehlt noch? Fach anlegen</a></p>`;
  const farbwahl = jetzt => `<fieldset class="farben"><legend>Farbe</legend>${K.FARBEN.map((f, i) => `<label style="--f:${f}"><input type="radio" name="farbe" value="${f}"${f === jetzt ? ' checked' : ''} aria-label="Farbe ${i + 1}"><span></span></label>`).join('')}</fieldset>`;
  K.sende.fach = (f, w) => {
    const name = w.get('name').trim(), id = f.dataset.id;
    if (!name) return K.fehler(f, 'name', 'Gib dem Fach einen Namen.');
    if (K.d.faecher.some(x => x.name.toLowerCase() === name.toLowerCase() && x.id !== id)) return K.fehler(f, 'name', 'Dieses Fach gibt es schon.');
    if (id) Object.assign(K.fach(id), { name, farbe: w.get('farbe') }); else { const n = neuesFach(name, w.get('farbe')); K.d.faecher.push(n); K.speichern(); return K.gehe('fach-' + n.id, true); }
    K.speichern(); K.zeige();
  };
  const stand = t => !t.gelernt ? (K.zf(t).begriffe.some(b => b.wort) ? 'angefangen' : 'noch nicht gelernt') : t.wertung === 'nochmal' ? 'braucht Übung' : t.wertung === 'unsicher' ? 'noch unsicher' : t.stufe >= 4 ? 'sitzt fest' : 'sitzt';

  K.seiten.fach = id => {
    const f = K.fach(id); if (!f) { K.gehe('faecher', true); return null; }
    const t = themenVon(f), a = K.d.arbeiten.filter(x => x.fach === id && x.datum >= L.heute()).sort((x, y) => x.datum < y.datum ? -1 : 1);
    return `<div class="band" style="${heft(f)}">${kopf(f.name, 'faecher')}</div>
      ${a.map(x => `<a class="zeile" href="#arbeit-${x.id}"><span>Klassenarbeit am ${datumLang(x.datum)}</span><span class="min">${wann(x.datum)}</span></a>`).join('')}
      ${t.length ? themenListe(t) : '<p class="leer">Was nimmst du in diesem Fach gerade durch? Leg das erste Thema an.</p>'}
      <form data-sende="thema" data-fach="${id}" class="felder" novalidate><label>Neues Thema<input name="titel" placeholder="z. B. Fotosynthese" autocomplete="off"></label><button class="knopf haupt">Thema anlegen</button></form>
      ${f.sprache ? '<p><a href="#vokabeln">Zu den Vokabeln</a></p>' : ''}
      <details class="auf"><summary>Fach bearbeiten</summary><form data-sende="fach" data-id="${id}" class="felder" novalidate><label>Name<input name="name" value="${esc(f.name)}" autocomplete="off"></label>${farbwahl(f.farbe)}<div class="reihe"><button class="knopf leise">Änderungen speichern</button><button type="button" class="knopf gefahr" data-tun="fachWeg" data-id="${id}">Fach löschen</button></div></form></details>`;
  };
  const neuesThema = (fach, titel) => { const t = { id: K.uid(), fach, titel, quelle: '', zf: { begriffe: [], fragen: [] }, material: [] }; K.d.themen.push(t); return t; };
  K.sende.thema = (f, w) => { const titel = w.get('titel').trim(); if (!titel) return K.fehler(f, 'titel', 'Gib dem Thema einen Namen.'); const t = neuesThema(f.dataset.fach || w.get('fach'), titel); K.speichern(); K.gehe('thema-' + t.id, !f.dataset.fach); };
  const loescheThema = id => { const d = K.d; d.themen = d.themen.filter(t => t.id !== id); d.karten = d.karten.filter(k => k.thema !== id); d.arbeiten.forEach(a => { a.themen = a.themen.filter(t => t !== id); }); d.arbeiten = d.arbeiten.filter(a => a.themen.length); };
  K.tun.fachWeg = async ({ id }) => {
    const f = K.fach(id), t = K.d.themen.filter(x => x.fach === id), l = f.sprache ? K.d.lektionen.filter(x => x.sprache === f.sprache) : [];
    if (!await K.frage(`${f.name} löschen?`, `Gelöscht werden auch ${anzahl(t.length, 'Thema', 'Themen')}${l.length ? `, ${anzahl(l.length, 'Lektion', 'Lektionen')}` : ''}, alle Karten und Klassenarbeiten in diesem Fach. Das lässt sich nicht rückgängig machen.`, 'Fach löschen', true)) return;
    t.forEach(x => loescheThema(x.id)); const d = K.d, weg = new Set(l.map(x => x.id));
    d.lektionen = d.lektionen.filter(x => !weg.has(x.id)); d.karten = d.karten.filter(k => !weg.has(k.lektion));
    d.arbeiten = d.arbeiten.filter(a => a.fach !== id); d.faecher = d.faecher.filter(x => x.id !== id); K.speichern(); K.gehe('faecher', true);
  };

  K.materialListe = t => (t.material || []).length ? `<ul class="liste">${t.material.map(m => `<li><a class="zeile" href="#material-${t.id}-${m.id}"><span>${esc(m.titel)}</span><span class="min">${esc(m.quelle || 'eigener Text')}</span></a></li>`).join('')}</ul>${netzKnopf(t)}` : netzKnopf(t);
  const netzKnopf = t => K.d.einstellungen.internet ? `<a class="knopf leise" href="#netz-${t.id}">${bild('suche')}Im Internet nachlesen</a>` : '';

  K.seiten.thema = id => {
    const t = K.thema(id); if (!t) { K.gehe('faecher', true); return null; }
    const f = K.fach(t.fach), z = K.zf(t), karten = K.themaKarten(id), a = K.d.arbeiten.find(x => x.themen.includes(id) && x.datum >= L.heute());
    return `<div class="band" style="${heft(f)}">${kopf(t.titel, 'fach-' + f.id, `<p>${esc(f.name)}, ${stand(t)}${t.faellig ? `, wieder dran ${wann(t.faellig)}` : ''}</p>`)}</div>
      ${t.gelernt ? `<button class="knopf haupt gross" data-tun="lerne" data-ziel="thema:${id}">Thema wiederholen</button>` : `<button class="knopf haupt gross" data-tun="lerne" data-ziel="neu:${id}">${z.begriffe.some(b => b.wort) ? 'Weiter zusammenfassen' : 'Thema lernen'}</button>`}
      <nav class="werkzeuge" aria-label="Hilfen zu diesem Thema"><a href="#erklaerung-${id}"><strong>Erklärung</strong>einfach und genau</a><a href="#kurz-${id}"><strong>Kurzfassung</strong>Texte zusammenfassen</a><a href="#uebungen-${id}"><strong>Übungen</strong>mit Lösungen</a><a href="${a ? '#arbeit-' + a.id : '#planfuer-' + id}"><strong>Lernplan</strong>${a ? 'ansehen und ändern' : 'erstellen'}</a></nav>
      ${a ? `<p>Kommt in der Arbeit am ${datumLang(a.datum)} dran.</p>` : ''}
      <div class="spalten"><section><h2>Deine Zusammenfassung</h2>
        ${z.begriffe.some(b => b.wort) ? K.zfText(t) + `${t.quelle ? `<p class="klein">Quelle: ${esc(t.quelle)}</p>` : ''}${t.gelernt ? `<button class="knopf leise" data-tun="lerne" data-ziel="neu:${id}">${bild('stift')}Zusammenfassung überarbeiten</button>` : ''}` : '<p>In fünf kurzen Schritten schreibst du sie selbst. Danach hast du auch gleich Karteikarten.</p>'}
        <h2>Lernstoff</h2>${K.materialListe(t)}
        <details class="auf"><summary>Eigenen Text einfügen</summary><form data-sende="text" data-id="${id}" class="felder" novalidate><label>Überschrift<input name="titel" autocomplete="off"></label><label>Text<textarea name="text" rows="6"></textarea></label><label>oder Textdatei öffnen<input type="file" accept=".txt,.md,text/plain" data-aendere="textdatei"></label><button class="knopf leise">Text hinzufügen</button></form></details>
      </section><section><h2>Karteikarten</h2>
        ${karten.length ? `<ul class="kartenliste">${karten.map(k => `<li><div><strong>${esc(k.vorn)}</strong><span>${esc(k.hinten)}</span><small>Fach ${k.fach}, ${wann(k.faellig)}</small></div><button class="rund" data-tun="karteWeg" data-id="${k.id}" aria-label="Karte löschen: ${esc(k.vorn)}">${bild('weg')}</button></li>`).join('')}</ul>` : '<p>Noch keine. Aus deinen Prüfungsfragen entstehen sie von selbst.</p>'}
        <details class="auf"${karten.length ? '' : ''}><summary>Karte hinzufügen</summary><form data-sende="karte" data-thema="${id}" class="felder" novalidate><label>Vorderseite<textarea name="vorn" rows="2"></textarea></label><label>Rückseite<textarea name="hinten" rows="2"></textarea></label><button class="knopf leise">Karte hinzufügen</button></form></details>
      </section></div>
      <details class="auf"><summary>Thema bearbeiten</summary><form data-sende="themaName" data-id="${id}" class="felder" novalidate><label>Name<input name="titel" value="${esc(t.titel)}"></label><label>Quelle<input name="quelle" value="${esc(t.quelle)}"></label><div class="reihe"><button class="knopf leise">Änderungen speichern</button><button type="button" class="knopf gefahr" data-tun="themaWeg" data-id="${id}">Thema löschen</button></div></form></details>`;
  };
  K.sende.themaName = (f, w) => { const t = K.thema(f.dataset.id), n = w.get('titel').trim(); if (!n) return K.fehler(f, 'titel', 'Gib dem Thema einen Namen.'); t.titel = n; t.quelle = w.get('quelle').trim(); K.speichern(); K.zeige(); };
  K.tun.themaWeg = async ({ id }) => { const t = K.thema(id); if (await K.frage(`„${t.titel}“ löschen?`, 'Zusammenfassung, Lernstoff und Karten dieses Themas werden gelöscht. Das lässt sich nicht rückgängig machen.', 'Thema löschen', true)) { loescheThema(id); K.speichern(); K.gehe('fach-' + t.fach, true); } };
  K.sende.karte = (f, w) => {
    const vorn = w.get('vorn').trim(), hinten = w.get('hinten').trim();
    if (!vorn) return K.fehler(f, 'vorn', 'Schreib eine Frage oder einen Begriff.'); if (!hinten) return K.fehler(f, 'hinten', 'Schreib die Antwort dazu.');
    neueKarte(f.dataset.thema, vorn, hinten); K.speichern(); K.zeige(true); K.melde('Karte hinzugefügt.');
  };
  const neueKarte = (thema, vorn, hinten) => {
    const tag = L.heute(), t = K.thema(thema), morgen = L.plusTage(tag, 1);
    K.d.karten.push({ id: K.uid(), thema, vorn, hinten, fach: 1, seit: tag, faellig: morgen });
    if (!t.faellig || t.faellig > morgen) t.faellig = morgen;
  };
  K.tun.karteWeg = async ({ id }) => {
    const k = K.d.karten.find(x => x.id === id); if (!await K.frage('Karte löschen?', `„${k.vorn}“ wird mit dem Lernstand gelöscht.`, 'Karte löschen', true)) return;
    K.d.karten = K.d.karten.filter(x => x.id !== id); if (k.frage) { const z = K.zf(K.thema(k.thema)); z.fragen = z.fragen.filter(q => q.id !== k.frage); } K.speichern(); K.zeige(true);
  };
  K.aendere.textdatei = async e => { const d = e.files[0]; if (!d) return; const f = e.form; f.elements.text.value = await d.text(); f.elements.titel.value ||= d.name.replace(/\.\w+$/, ''); };
  K.sende.text = (f, w) => {
    const text = w.get('text').trim(); if (!text) return K.fehler(f, 'text', 'Füge den Text ein.');
    const html = text.split(/\n\s*\n/).map(p => `<p>${esc(p.trim())}</p>`).join('');
    (K.thema(f.dataset.id).material ||= []).push({ id: K.uid(), titel: w.get('titel').trim() || text.slice(0, 40), html, datum: L.heute() }); K.speichern(); K.zeige(true); K.melde('Text hinzugefügt.');
  };

  Object.assign(K, { netzZurueck: id => netzZurueck(id), themaKopf: (t, titel) => `<div class="band" style="${heft(K.fach(t.fach))}">${kopf(titel, 'thema-' + t.id, `<p>${esc(t.titel)}</p>`)}</div>` });

  /* ---------- Internet ---------- */
  let netz = { thema: null, wort: '', stand: {}, artikel: null, fehler: '' };
  const online = () => navigator.onLine !== false;
  const netzZurueck = id => K.lernt ? 'lernen' : 'thema-' + id;

  K.seiten.netz = id => {
    const t = K.thema(id); if (!t || !K.d.einstellungen.internet) { K.gehe('faecher', true); return null; }
    if (netz.thema !== id) netz = { thema: id, wort: t.titel, stand: {}, artikel: null };
    const s = netz.stand, f = K.fach(t.fach);
    const block = q => { const r = s[q.id]; return r ? `<section aria-busy="${r === 'laedt'}"><h2>${q.name} <small>${q.info}</small></h2>${r === 'laedt' ? '<p>Sucht …</p>' : r === 'fehler' ? '<p>Gerade nicht erreichbar.</p>' : r.length ? `<ul class="liste">${r.map((x, i) => `<li><button class="zeile treffer" data-tun="artikel" data-q="${q.id}" data-i="${i}"><span><strong>${esc(x.titel)}</strong>${esc(x.text)}</span></button></li>`).join('')}</ul>` : '<p>Nichts gefunden.</p>'}</section>` : ''; };
    return `${kopf('Im Internet nachlesen', netzZurueck(id))}
      <form data-sende="netz" class="felder suchzeile" novalidate><label>Suchbegriff<input name="wort" type="search" value="${esc(netz.wort)}" enterkeyhint="search"></label><button class="knopf haupt">Suchen</button></form>
      ${online() ? '' : '<p class="hinweis">Du bist offline. Gespeicherte Artikel findest du beim Thema.</p>'}
      ${Object.keys(s).length ? '' : '<p class="klein">Beim Suchen geht nur der Suchbegriff an die Nachschlagewerke, sonst nichts.</p>'}
      ${Object.values(s).length && Object.values(s).every(x => x === 'fehler') ? K.vorschau ? '<p class="hinweis">Die Vorschau hat keinen Internetzugang. In der veröffentlichten App erscheinen hier die Artikel.</p>' : '<p class="hinweis">Keine Quelle ist erreichbar. Prüfe deine Internetverbindung und such noch einmal.</p>' : Netz.QUELLEN.map(block).join('')}
      ${netz.wort ? `<h2>Mehr für ${esc(f.name)} <small>öffnet eine Websuche im Browser</small></h2><ul class="liste">${Netz.linksFuer(f.name, netz.wort).map(l => `<li><a class="zeile" target="_blank" rel="noopener noreferrer" href="${esc(l.url)}"><span><strong>${l.name}</strong> ${l.info}</span></a></li>`).join('')}</ul>` : ''}`;
  };
  K.sende.netz = (f, w) => {
    const wort = w.get('wort').trim(); if (!wort) return K.fehler(f, 'wort', 'Wonach suchst du?');
    const lauf = netz = { thema: netz.thema, wort, stand: {}, artikel: null };
    Netz.QUELLEN.forEach(q => {
      lauf.stand[q.id] = 'laedt';
      Netz.suche(q, wort).then(r => { lauf.stand[q.id] = r; }, () => { lauf.stand[q.id] = 'fehler'; }).then(() => { if (netz === lauf && K.ort() === 'netz-' + lauf.thema) K.zeige(true); });
    });
    K.zeige(true);
  };
  K.tun.artikel = async ({ q, i }, knopf) => {
    const x = netz.stand[q][i], lauf = netz; knopf.setAttribute('aria-busy', 'true');
    try { lauf.artikel = await Netz.artikel(q, x.titel); if (netz === lauf) K.gehe(`material-${lauf.thema}-neu`); }
    catch { knopf.removeAttribute('aria-busy'); K.melde('Der Artikel lässt sich gerade nicht laden. Versuch es noch einmal.', true); }
  };

  K.seiten.material = pfad => {
    const [tid, mid] = pfad.split('-'), t = K.thema(tid), neu = mid === 'neu', m = t && (neu ? netz.artikel : (t.material || []).find(x => x.id === mid));
    if (!m) { K.gehe(t ? 'thema-' + tid : 'faecher', true); return null; }
    const teile = Netz.abschnitte(m.html), sicher = /^https:\/\//.test(m.url || '');
    return `${kopf(m.titel, neu ? 'netz-' + tid : netzZurueck(tid))}
      ${neu ? '<button class="knopf haupt" data-tun="materialMerken">Beim Thema speichern</button><p class="klein">Danach kannst du den Artikel auch ohne Internet lesen.</p>' : `<button class="knopf ${K.lernt ? 'leise' : 'haupt'}" data-tun="lueckenZeigen">Lückenkarten vorschlagen</button><div id="luecken"></div>`}
      <article class="text">${teile.map((x, i) => i === 0 || !x.titel ? x.html : `<details><summary>${esc(x.titel)}</summary>${x.html}</details>`).join('')}</article>
      ${sicher ? `<p class="klein">Text aus <a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(m.quelle)}: ${esc(m.titel)}</a>, Lizenz ${esc(m.lizenz)}, gekürzt um Bilder und Tabellen.</p>` : ''}
      ${neu ? '' : `<button class="knopf gefahr" data-tun="materialWeg">Aus dem Thema entfernen</button>`}`;
  };
  const materialJetzt = () => { const [, tid, mid] = K.ort().split('-'); return [K.thema(tid), mid]; };
  K.tun.materialMerken = () => {
    const [t] = materialJetzt(), a = netz.artikel, m = (t.material ||= []); let da = m.find(x => x.url === a.url);
    if (da) Object.assign(da, a); else m.push(da = { id: K.uid(), ...a, datum: L.heute() });
    K.speichern(); K.melde('Artikel gespeichert.'); K.gehe(`material-${t.id}-${da.id}`, true);
  };
  K.tun.materialWeg = async () => { const [t, id] = materialJetzt(); if (await K.frage('Artikel entfernen?', 'Deine Karten bleiben erhalten.', 'Artikel entfernen', true)) { t.material = t.material.filter(x => x.id !== id); K.speichern(); K.gehe(netzZurueck(t.id), true); } };
  K.tun.lueckenZeigen = () => {
    const [t, id] = materialJetzt(), v = Netz.luecken(t.material.find(x => x.id === id).html).filter(x => !K.themaKarten(t.id).some(k => k.vorn === x.vorn));
    $('#luecken').innerHTML = v.length ? `<form data-sende="luecken" class="felder"><p>Welche Sätze willst du lernen?</p>${v.map((x, i) => `<label class="haken"><input type="checkbox" name="s" value="${i}"><span>${esc(x.vorn)} <b>(${esc(x.hinten)})</b></span></label>`).join('')}<button class="knopf leise">Karten hinzufügen</button></form>` : '<p>In diesem Text finden sich keine weiteren passenden Sätze.</p>';
    K.vorschlaege = v;
  };
  K.sende.luecken = (f, w) => { const [t] = materialJetzt(), s = w.getAll('s'); if (!s.length) return K.melde('Wähle mindestens einen Satz.', true); s.forEach(i => neueKarte(t.id, K.vorschlaege[i].vorn, K.vorschlaege[i].hinten)); K.speichern(); $('#luecken').innerHTML = ''; K.melde(anzahl(s.length, 'Karte', 'Karten') + ' hinzugefügt. Ab morgen wirst du danach gefragt.'); };

  /* ---------- Vokabeln ---------- */
  let sprache = null;
  K.seiten.vokabeln = () => {
    const da = sprachen(), e = K.d.einstellungen, tag = L.heute();
    if (!da.length) return `${kopf('Vokabeln')}<p class="leer">Der Trainer arbeitet mit Englisch und Latein. Leg eines der Fächer an.</p><a class="knopf haupt" href="#faecher">Zu den Fächern</a>`;
    if (!da.includes(sprache)) sprache = da.find(s => L.heuteDran(K.sprachKarten(s), tag, e.neuProTag, K.neuHeute()).length) || da[0];
    const k = K.sprachKarten(sprache), dran = L.heuteDran(k, tag, e.neuProTag, K.neuHeute()), n = Math.min(20, dran.length), lekt = K.d.lektionen.filter(l => l.sprache === sprache);
    const naechste = k.filter(x => x.seit).map(x => x.faellig).sort()[0];
    return `${kopf('Vokabeln')}${da.length > 1 ? wahl('sprache', da.map(s => [s, SPRACHE[s]]), sprache, 'Sprache') : ''}
      ${k.length ? `<section class="tafel klein-tafel"><p class="gross-titel">${dran.length ? `${anzahl(dran.length, 'Wort', 'Wörter')} heute` : 'Für heute fertig'}</p>${dran.length ? `<button class="knopf haupt gross" data-tun="lerne" data-ziel="vok:${sprache}">${anzahl(n, 'Wort', 'Wörter')} üben</button>` : `<p>${naechste ? 'Weiter geht es ' + wann(naechste > tag ? naechste : L.plusTage(tag, 1)) + '.' : 'Morgen kommen neue Wörter dazu.'}</p>`}</section>
      <div class="kasten" role="img" aria-label="Karteikasten: ${[1, 2, 3, 4, 5].map(i => `Fach ${i} ${k.filter(x => x.seit && x.fach === i).length}`).join(', ')}">${[1, 2, 3, 4, 5].map(i => { const m = k.filter(x => x.seit && x.fach === i).length; return `<div><span class="stapel" style="height:${m ? Math.max(6, Math.round(64 * m / k.length)) : 0}px"></span><b>${m}</b><small>Fach ${i}</small></div>`; }).join('')}</div>` : ''}
      <div class="spalten"><section><h2>Lektionen</h2>${lekt.length ? `<ul class="liste">${lekt.map(l => { const x = K.d.karten.filter(y => y.lektion === l.id); return `<li><a class="zeile" href="#lektion-${l.id}"><span>${esc(l.name)}</span><span class="min">${anzahl(x.length, 'Wort', 'Wörter')}</span></a></li>`; }).join('')}</ul>` : '<p>Benenne Lektionen wie im Schulbuch, dann findest du sie schnell wieder.</p>'}
      <form data-sende="lektion" class="felder" novalidate><label>Neue Lektion<input name="name" placeholder="${sprache === 'la' ? 'z. B. Lektion 4' : 'z. B. Unit 2, Station 1'}" autocomplete="off"></label><button class="knopf ${k.length ? 'leise' : 'haupt'}">Lektion anlegen</button></form></section>
      <section><h2>So fragt die App</h2>${wahl('modus', [['tippen', 'Tippen'], ['karte', 'Umdrehen'], ['heft', 'Ins Heft']], e.modus, 'Abfrage')}${wahl('richtung', [['gemischt', 'Gemischt'], ['vor', SPRACHE[sprache] + ' → Deutsch'], ['rueck', 'Deutsch → ' + SPRACHE[sprache]]], e.richtung, 'Richtung')}${sprache === 'la' ? `<label class="haken"><input type="checkbox" data-aendere="formen"${e.formen ? ' checked' : ''}><span>Formen mit abfragen</span></label>` : ''}</section></div>`;
  };
  K.aendere.sprache = e => { sprache = e.value; K.zeige(true); };
  K.aendere.modus = e => { K.d.einstellungen.modus = e.value; K.speichern(); };
  K.aendere.richtung = e => { K.d.einstellungen.richtung = e.value; K.speichern(); };
  K.aendere.formen = e => { K.d.einstellungen.formen = e.checked; K.speichern(); };
  K.sende.lektion = (f, w) => { const name = w.get('name').trim(); if (!name) return K.fehler(f, 'name', 'Wie heißt die Lektion im Buch?'); const l = { id: K.uid(), sprache, name }; K.d.lektionen.push(l); K.speichern(); K.gehe('lektion-' + l.id); };

  let bearbeitet = null;
  K.seiten.lektion = id => {
    const l = K.lektion(id); if (!l) { K.gehe('vokabeln', true); return null; }
    sprache = l.sprache; const k = K.d.karten.filter(x => x.lektion === id), v = k.find(x => x.id === bearbeitet), z = v?.zusatz || {}, la = l.sprache === 'la';
    return `${kopf(l.name, 'vokabeln', `<p>${SPRACHE[l.sprache]}, ${anzahl(k.length, 'Wort', 'Wörter')}</p>`)}<div class="spalten"><section>
      <form data-sende="wort" data-id="${id}" class="felder" novalidate><h2>${v ? 'Wort ändern' : 'Wort eintragen'}</h2><label>${SPRACHE[l.sprache]}<input name="vorn" lang="${l.sprache}" value="${esc(v?.vorn)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      ${K.d.einstellungen.internet ? `<button type="button" class="knopf leise" data-tun="nachschlagen">${bild('suche')}Im Wörterbuch nachschlagen</button><div id="vorschlag" role="status"></div>` : ''}
      <label>Deutsch <small>mehrere Bedeutungen mit Komma trennen</small><input name="hinten" value="${esc(v?.hinten)}" autocomplete="off" autocapitalize="off"></label>
      <label>${la ? 'Formen <small>Substantiv: Genitiv und Genus; Verb: Stammformen</small>' : 'Unregelmäßige Formen <small>wenn es welche gibt</small>'}<input name="formen" value="${esc(z.formen)}" placeholder="${la ? 'z. B. amici, m.' : 'z. B. went, gone'}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <details class="auf"${z.wortart || z.beispiel ? ' open' : ''}><summary>Wortart und Beispielsatz</summary><label>Wortart<input name="wortart" value="${esc(z.wortart)}" autocomplete="off"></label><label>Beispielsatz<input name="beispiel" value="${esc(z.beispiel)}" autocomplete="off"></label></details>
      <div class="reihe"><button class="knopf haupt">${v ? 'Änderung speichern' : 'Wort speichern'}</button>${v ? '<button type="button" class="knopf leise" data-tun="wortZu">Abbrechen</button>' : ''}</div></form>
      <details class="auf"><summary>Viele Wörter auf einmal einfügen</summary><form data-sende="tabelle" data-id="${id}" class="felder" novalidate><p>Kopiere zwei Spalten aus einer Tabelle oder öffne eine CSV-Datei: links ${SPRACHE[l.sprache]}, rechts Deutsch. Eine dritte Spalte wird zu den Formen.</p><label>Wörter<textarea name="text" rows="6" placeholder="${la ? 'amicus; Freund; amici, m.' : 'house; Haus'}"></textarea></label><label>oder Datei öffnen<input type="file" accept=".csv,.txt,.tsv,text/*" data-aendere="textdatei"></label><button class="knopf leise">Wörter einfügen</button></form></details></section>
      <section>${k.length ? `<button class="knopf leise breit" data-tun="lektionUeben" data-id="${id}">Diese Lektion üben</button><ul class="kartenliste">${k.map(x => `<li><button class="wort" data-tun="wortAuf" data-id="${x.id}" aria-label="${esc(x.vorn)} ändern"><strong lang="${l.sprache}">${esc(x.vorn)}</strong><span>${esc(x.hinten)}</span><small>${[x.zusatz?.formen && esc(x.zusatz.formen), x.seit ? `Fach ${x.fach}, ${wann(x.faellig)}` : 'neu'].filter(Boolean).join('; ')}</small></button><button class="rund" data-tun="karteWeg" data-id="${x.id}" aria-label="${esc(x.vorn)} löschen">${bild('weg')}</button></li>`).join('')}</ul>` : '<p class="leer">Trag das erste Wort ein. Zehn neue am Tag reichen völlig.</p>'}</section></div>
      <details class="auf"><summary>Lektion bearbeiten</summary><form data-sende="lektionName" data-id="${id}" class="felder" novalidate><label>Name<input name="name" value="${esc(l.name)}"></label><div class="reihe"><button class="knopf leise">Namen speichern</button><button type="button" class="knopf gefahr" data-tun="lektionWeg" data-id="${id}">Lektion löschen</button></div></form></details>`;
  };
  K.tun.lektionUeben = ({ id }) => K.lerneVokabeln(K.lektion(id).sprache, id);
  K.tun.wortAuf = ({ id }) => { bearbeitet = id; K.zeige(); $('[name=vorn]').focus(); };
  K.tun.wortZu = () => { bearbeitet = null; K.zeige(true); };
  K.sende.wort = (f, w) => {
    const g = n => (w.get(n) || '').trim(), id = f.dataset.id;
    if (!g('vorn')) return K.fehler(f, 'vorn', 'Welches Wort willst du lernen?'); if (!g('hinten')) return K.fehler(f, 'hinten', 'Trag die deutsche Bedeutung ein.');
    if (!bearbeitet && K.d.karten.some(k => k.lektion === id && L.glatt(k.vorn, sprache) === L.glatt(g('vorn'), sprache))) return K.fehler(f, 'vorn', 'Dieses Wort steht schon in der Lektion.');
    const inhalt = { vorn: g('vorn'), hinten: g('hinten'), zusatz: { formen: g('formen'), wortart: g('wortart'), beispiel: g('beispiel') } }, alt = K.d.karten.find(k => k.id === bearbeitet);
    if (alt) Object.assign(alt, inhalt); else K.d.karten.push({ id: K.uid(), lektion: id, ...inhalt, fach: 1 });
    bearbeitet = null; K.speichern(); K.zeige(true); $('[name=vorn]').focus(); K.melde(`„${inhalt.vorn}“ gespeichert.`);
  };
  K.sende.tabelle = (f, w) => {
    const z = L.leseTabelle(w.get('text')); if (!z.length) return K.fehler(f, 'text', 'Hier fehlen zwei Spalten. Trenne Wort und Bedeutung mit Semikolon oder Tab.');
    const da = new Set(K.d.karten.filter(k => k.lektion === f.dataset.id).map(k => L.glatt(k.vorn, sprache))); let n = 0;
    z.forEach(x => { const g = L.glatt(x.vorn, sprache); if (da.has(g)) return; da.add(g); n++; K.d.karten.push({ id: K.uid(), lektion: f.dataset.id, vorn: x.vorn, hinten: x.hinten, zusatz: { formen: x.zusatz }, fach: 1 }); });
    K.speichern(); K.zeige(); K.melde(`${anzahl(n, 'Wort', 'Wörter')} eingefügt${n < z.length ? `, ${z.length - n} schon vorhanden` : ''}.`);
  };
  K.sende.lektionName = (f, w) => { const n = w.get('name').trim(); if (!n) return K.fehler(f, 'name', 'Gib der Lektion einen Namen.'); K.lektion(f.dataset.id).name = n; K.speichern(); K.zeige(); };
  K.tun.lektionWeg = async ({ id }) => { const n = K.d.karten.filter(k => k.lektion === id).length; if (await K.frage(`„${K.lektion(id).name}“ löschen?`, `${anzahl(n, 'Wort', 'Wörter')} und der Lernstand dazu werden gelöscht. Das lässt sich nicht rückgängig machen.`, 'Lektion löschen', true)) { K.d.karten = K.d.karten.filter(k => k.lektion !== id); K.d.lektionen = K.d.lektionen.filter(l => l.id !== id); K.speichern(); K.gehe('vokabeln', true); } };
  K.tun.nachschlagen = async () => {
    const f = $('[data-sende=wort]'), w = f.elements.vorn.value.trim(), aus = $('#vorschlag'); if (!w) return K.fehler(f, 'vorn', 'Schreib zuerst das Wort.');
    aus.textContent = 'Schlägt nach …';
    try {
      const e = await Netz.wort(w, sprache); if (!aus.isConnected) return;
      if (!e) { aus.textContent = `„${w}“ steht nicht im Wiktionary. Prüfe die Schreibweise und nimm die Grundform.`; return; }
      K.wort = e;
      aus.innerHTML = `<p>Tipp an, was in eurem Buch steht:</p>${e.eintraege.map((x, n) => `<p><strong>${esc(x.art)}</strong> ${esc(x.formen)}</p><div class="reihe">${x.bedeutungen.map((b, i) => `<button type="button" class="knopf leise" data-tun="bedeutung" data-n="${n}" data-i="${i}">${esc(b)}</button>`).join('')}</div>`).join('')}<p class="klein">Aus <a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">Wiktionary</a>, CC BY-SA 4.0</p>`;
    } catch { if (aus.isConnected) aus.textContent = 'Das Wörterbuch ist gerade nicht erreichbar. Du kannst die Bedeutung selbst eintragen.'; }
  };
  K.tun.bedeutung = ({ n, i }) => {
    const el = $('[data-sende=wort]').elements, e = K.wort.eintraege[n], b = e.bedeutungen[i], da = L.bedeutungen(el.hinten.value);
    el.hinten.value = [...new Set([...da, ...L.bedeutungen(b)])].join(', ');
    el.formen.value ||= e.formen; el.wortart.value ||= e.art; el.beispiel.value ||= e.beispiel;
  };

  /* ---------- Plan ---------- */
  let monat = null, gewaehlt = null;
  K.seiten.plan = () => {
    const tag = L.heute(), d = K.d; monat ||= tag.slice(0, 7); gewaehlt ||= tag;
    const erster = monat + '-01', start = L.plusTage(erster, -((L.wochentag(erster) + 6) % 7)), zellen = [];
    for (let i = 0; i < 42; i++) { const t = L.plusTage(start, i); if (i >= 35 && t.slice(0, 7) !== monat) break; zellen.push(t); }
    const am = t => K.plan.einheiten.filter(u => u.datum === t), arbeitAm = t => d.arbeiten.filter(a => a.datum === t), frei = t => L.istFrei(t, d.einstellungen);
    const zelle = t => { const a = arbeitAm(t), u = am(t), f = a[0] ? K.fach(a[0].fach) : null; return `<button class="tag${t.slice(0, 7) !== monat ? ' fremd' : ''}${t === tag ? ' heute' : ''}${frei(t) ? ' frei' : ''}${a.length ? ' arbeit' : ''}" ${f ? `style="${heft(f)}"` : ''} aria-pressed="${t === gewaehlt}" data-tun="tag" data-tag="${t}" aria-label="${datumLang(t)}${a.length ? ', Klassenarbeit' : ''}${u.length ? ', ' + anzahl(u.length, 'Einheit', 'Einheiten') : ''}${frei(t) ? ', frei' : ''}"><span>${+t.slice(8)}</span><i>${u.slice(0, 4).map(x => `<b style="${heft(einheitFach(x))}"></b>`).join('')}</i></button>`; };
    const u = am(gewaehlt), a = arbeitAm(gewaehlt), summe = u.reduce((s, x) => s + x.dauer, 0), fertig = d.einheiten.filter(x => x.datum === gewaehlt && x.dauer);
    const kommt = d.arbeiten.filter(x => x.datum >= tag).sort((x, y) => x.datum < y.datum ? -1 : 1), wtFrei = d.einstellungen.freieWochentage.includes(L.wochentag(gewaehlt));
    return `${kopf('Plan')}<a class="knopf haupt" href="#arbeit-neu">Klassenarbeit eintragen</a>
      <div class="spalten breit-links"><section><div class="monat"><button class="rund" data-tun="monat" data-n="-1" aria-label="Voriger Monat">${bild('zurueck')}</button><h2>${L.alsDatum(erster).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}</h2><button class="rund rechts" data-tun="monat" data-n="1" aria-label="Nächster Monat">${bild('zurueck')}</button></div>
      <div class="kalender"><div class="wt" aria-hidden="true">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(x => `<span>${x}</span>`).join('')}</div>${zellen.map(zelle).join('')}</div>
      <p class="klein">Farbig gefüllt: Klassenarbeit. Punkt: Lerneinheit. Schraffiert: frei.</p></section>
      <section><h2>${datumLang(gewaehlt)}</h2>${a.map(x => `<a class="zeile" href="#arbeit-${x.id}">${marke(K.fach(x.fach))}<span>Klassenarbeit</span></a>`).join('')}
      ${u.length ? `<ul class="liste">${u.map(x => `<li><div class="zeile">${marke(einheitFach(x))}<span>${esc(einheitTitel(x))}</span><span class="min">${x.dauer} min</span></div></li>`).join('')}</ul><p>Zusammen ${summe} Minuten.</p>` : a.length ? '' : `<p>${frei(gewaehlt) ? 'Freier Tag' : fertig.length ? '' : 'Nichts geplant'}</p>`}
      ${fertig.length ? `<p>Erledigt: ${fertig.map(x => esc(`${x.ablauf} (${x.dauer} min)`)).join(', ')}</p>` : ''}
      ${gewaehlt >= tag && !a.length ? wtFrei ? '<p class="klein">Dieser Wochentag ist immer frei. Ändern kannst du das in den Einstellungen.</p>' : `<button class="knopf leise" data-tun="freiTag">${frei(gewaehlt) ? 'Wieder als Lerntag nutzen' : 'Als freien Tag eintragen'}</button>` : ''}
      ${kommt.length ? `<h2>Klassenarbeiten</h2><ul class="liste">${kommt.map(x => `<li><a class="zeile" href="#arbeit-${x.id}">${marke(K.fach(x.fach))}<span>${datumLang(x.datum)}</span><span class="min">${wann(x.datum)}</span></a>${warnung(x, K.plan.hinweise[x.id])}</li>`).join('')}</ul>` : ''}</section></div>`;
  };
  K.tun.tag = ({ tag }) => { gewaehlt = tag; K.zeige(true); };
  K.tun.monat = ({ n }) => { const d = L.alsDatum(monat + '-01'); d.setMonth(d.getMonth() + +n); monat = L.alsText(d).slice(0, 7); K.zeige(true); };
  K.tun.freiTag = () => { const e = K.d.einstellungen; e.freieTage = e.freieTage.includes(gewaehlt) ? e.freieTage.filter(t => t !== gewaehlt) : [...e.freieTage, gewaehlt]; K.speichern(); K.zeige(true); };

  // Reicht die Zeit nicht, fragt die App nach dem Vorrang.
  function warnung(a, h, waehlbar) {
    if (!h || L.tageBis(L.heute(), a.datum) < 2) return ''; // am Vortag gibt es nichts mehr zu planen
    const n = id => `„${esc(K.thema(id)?.titel)}“`;
    return (h.fehlt.length ? `<div class="hinweis achtung"><p><strong>Die Zeit reicht nicht für ${h.fehlt.map(n).join(' und ')}.</strong> ${waehlbar ? 'Welches Thema hat Vorrang? Oder plane mehr Zeit pro Tag ein.' : 'Tipp auf die Arbeit, um den Vorrang festzulegen.'}</p>${waehlbar && a.themen.length > 1 ? `<div class="reihe">${a.themen.map((id, i) => `<button type="button" class="knopf leise" data-tun="vorrang" data-id="${id}" aria-pressed="${i === 0}">${esc(K.thema(id)?.titel)}</button>`).join('')}</div>` : ''}</div>` : '')
      + (h.ohneTest ? '<p class="hinweis">Für einen Probetest ist vor der Arbeit kein Platz mehr.</p>' : '') + (h.entfallen && !h.fehlt.length ? `<p class="hinweis">${h.entfallen === 1 ? 'Eine Wiederholung passt' : h.entfallen + ' Wiederholungen passen'} nicht mehr in deine Lernzeit.</p>` : '');
  }

  const WT = [[1, 'Mo'], [2, 'Di'], [3, 'Mi'], [4, 'Do'], [5, 'Fr'], [6, 'Sa'], [0, 'So']];
  const wochentage = frei => `<fieldset class="tage"><legend>Immer frei</legend>${WT.map(([n, t]) => `<label><input type="checkbox" name="wt" value="${n}"${frei.includes(n) ? ' checked' : ''} data-aendere="arbeitForm"><span>${t}</span></label>`).join('')}</fieldset>`;
  let entwurf = null;
  // Aus einem Thema heraus: Fach und Thema sind schon gewählt.
  K.seiten.planfuer = id => { const t = K.thema(id), e = K.d.einstellungen; if (t) entwurf = { ort: 'neu', id: K.uid(), fach: t.fach, datum: '', themen: [id], minuten: e.minuten, wt: [...e.freieWochentage], neu: true }; K.gehe(t ? 'arbeit-neu' : 'plan', true); return null; };
  K.seiten.arbeit = id => {
    const e = K.d.einstellungen;
    if (!entwurf || entwurf.ort !== id) {
      const a = K.arbeit(id); if (!a && id !== 'neu') { K.gehe('plan', true); return null; }
      entwurf = { ort: id, id: a?.id || K.uid(), fach: a?.fach || K.d.faecher[0].id, datum: a?.datum || '', themen: [...(a?.themen || [])], minuten: e.minuten, wt: [...e.freieWochentage], neu: !a };
    }
    const x = entwurf;
    return `${kopf(x.neu ? 'Klassenarbeit eintragen' : 'Klassenarbeit', 'plan')}<form data-sende="arbeit" class="spalten" novalidate><section class="felder">
      <label>Fach<select name="fach" data-aendere="arbeitForm">${sortiert().map(f => `<option value="${f.id}"${f.id === x.fach ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
      <label>Datum der Arbeit<input type="date" name="datum" value="${x.datum}" min="${L.plusTage(L.heute(), 1)}" data-aendere="arbeitForm"></label>
      <div id="themenwahl">${themenwahl()}</div>
      <label>Neues Thema<input name="neuesThema" autocomplete="off" placeholder="z. B. Bruchrechnung"></label><button type="button" class="knopf leise" data-tun="arbeitThema">Thema hinzufügen</button>
      <label>Lernzeit pro Tag in Minuten<input type="number" inputmode="numeric" name="minuten" min="10" max="180" step="5" value="${x.minuten}" data-aendere="arbeitForm"></label>${wochentage(x.wt)}<p class="klein">Lernzeit und freie Tage gelten für alle Arbeiten. Einzelne freie Tage trägst du im Kalender ein.</p></section>
      <section><div id="vorschau">${vorschau()}</div><button class="knopf haupt breit">${x.neu ? 'Plan übernehmen' : 'Änderungen speichern'}</button>${x.neu ? '' : `<button type="button" class="knopf gefahr breit" data-tun="arbeitWeg" data-id="${x.id}">Klassenarbeit löschen</button>`}</section></form>`;
  };
  const themenwahl = () => { const t = K.d.themen.filter(t => t.fach === entwurf.fach); return t.length ? `<fieldset class="themen"><legend>Themen</legend>${t.map(x => `<label class="haken"><input type="checkbox" name="thema" value="${x.id}"${entwurf.themen.includes(x.id) ? ' checked' : ''} data-aendere="arbeitForm"><span>${esc(x.titel)}</span></label>`).join('')}</fieldset>` : ''; };
  function vorschau() {
    const x = entwurf, tag = L.heute(); if (!x.datum || x.datum <= tag || !x.themen.length) return '<h2>Dein Plan</h2><p class="leer">Sobald Datum und Themen feststehen, siehst du hier deine Lerntage.</p>';
    const einst = { ...K.d.einstellungen, minuten: x.minuten, freieWochentage: x.wt };
    const p = L.planen({ arbeiten: [...K.d.arbeiten.filter(a => a.id !== x.id), { id: x.id, fach: x.fach, datum: x.datum, themen: x.themen }], erledigt: K.d.einheiten, einstellungen: einst, tag });
    const zeilen = [];
    for (let t = tag; t <= x.datum && zeilen.length < 60; t = L.plusTage(t, 1)) {
      const u = p.einheiten.filter(y => y.datum === t), meine = u.filter(y => y.arbeit === x.id), fremd = u.length - meine.length;
      const text = t === x.datum ? '<strong>Klassenarbeit</strong>' : [...meine.map(y => esc(y.art === 'test' ? 'Probetest auf Papier' : `${K.thema(y.thema).titel} ${y.art === 'neu' ? 'neu' : 'wiederholen'}`)), fremd ? 'andere Arbeit' : ''].filter(Boolean).join(', ') || '<span class="blass">frei</span>';
      zeilen.push(`<tr><th scope="row">${datumKurz(t)}</th><td>${text}</td><td class="min">${t === x.datum ? '' : u.reduce((s, y) => s + y.dauer, 0) + ' min'}</td></tr>`);
    }
    return `<h2>Dein Plan</h2>${warnung(x, p.hinweise[x.id], true)}<table class="plan"><tbody>${zeilen.join('')}</tbody></table>`;
  }
  const arbeitNeu = () => { $('#themenwahl').innerHTML = themenwahl(); $('#vorschau').innerHTML = vorschau(); };
  K.aendere.arbeitForm = e => {
    const f = e.form, x = entwurf; if (!f.elements.datum) return;
    if (e.name === 'fach') { x.fach = e.value; x.themen = []; }
    if (e.name === 'datum') x.datum = e.value;
    if (e.name === 'minuten') x.minuten = Math.min(180, Math.max(10, +e.value || 25));
    if (e.name === 'thema') x.themen = e.checked ? [...x.themen, e.value] : x.themen.filter(t => t !== e.value);
    if (e.name === 'wt') x.wt = [...f.querySelectorAll('[name=wt]:checked')].map(b => +b.value);
    if (e.name === 'thema') $('#vorschau').innerHTML = vorschau(); else arbeitNeu();
  };
  K.tun.arbeitThema = () => { const f = $('[data-sende=arbeit]'), n = f.elements.neuesThema.value.trim(); if (!n) return K.fehler(f, 'neuesThema', 'Gib dem Thema einen Namen.'); let t = K.d.themen.find(y => y.fach === entwurf.fach && y.titel.toLowerCase() === n.toLowerCase()); t ||= neuesThema(entwurf.fach, n); if (!entwurf.themen.includes(t.id)) entwurf.themen.push(t.id); K.speichern(); f.elements.neuesThema.value = ''; arbeitNeu(); f.elements.neuesThema.focus(); };
  K.tun.vorrang = ({ id }) => { entwurf.themen = [id, ...entwurf.themen.filter(t => t !== id)]; $('#vorschau').innerHTML = vorschau(); };
  K.sende.arbeit = f => {
    const x = entwurf; if (f.elements.neuesThema.value.trim()) K.tun.arbeitThema();
    if (!x.datum || x.datum <= L.heute()) return K.fehler(f, 'datum', 'Wähle ein Datum ab morgen.');
    if (!x.themen.length) return K.fehler(f, 'neuesThema', 'Welche Themen kommen dran? Trag mindestens eines ein.');
    const a = { id: x.id, fach: x.fach, datum: x.datum, themen: x.themen }, i = K.d.arbeiten.findIndex(y => y.id === x.id);
    if (i < 0) K.d.arbeiten.push(a); else K.d.arbeiten[i] = a;
    Object.assign(K.d.einstellungen, { minuten: x.minuten, freieWochentage: x.wt }); entwurf = null; gewaehlt = null; monat = null; K.speichern(); K.gehe('plan', true); K.melde('Dein Plan steht.');
  };
  K.tun.arbeitWeg = async ({ id }) => { if (await K.frage('Klassenarbeit löschen?', 'Die geplanten Einheiten verschwinden. Themen und Karten bleiben.', 'Klassenarbeit löschen', true)) { K.d.arbeiten = K.d.arbeiten.filter(a => a.id !== id); entwurf = null; K.speichern(); K.gehe('plan', true); } };

  /* ---------- Einstellungen und Sicherung ---------- */
  const importFeld = () => '<input type="file" id="importdatei" accept=".json,application/json" hidden data-aendere="import">';
  const inhalt = () => JSON.stringify(K.d);
  const dateiname = () => `lernapp-sicherung-${L.heute()}.json`;
  K.seiten.einstellungen = () => {
    const e = K.d.einstellungen, s = K.d.sicherung;
    const zahl = (n, t, min, max) => `<label>${t}<input type="number" inputmode="numeric" name="${n}" min="${min}" max="${max}" value="${e[n]}"></label>`;
    return `${kopf('Einstellungen', 'heute')}<div class="spalten"><section><h2>Sicherung</h2><p>${s.letzte ? `Zuletzt gesichert ${wann(s.letzte) === 'heute' ? 'heute' : 'am ' + datumLang(s.letzte)}.` : 'Noch nie gesichert.'} Die Datei enthält alles und lässt sich auch auf einem anderen Gerät einspielen.</p>
      <div class="stapelknoepfe"><button class="knopf haupt" data-tun="export">Sicherung speichern</button>${navigator.canShare && matchMedia('(pointer:coarse)').matches ? '<button class="knopf leise" data-tun="teilen">Sicherung teilen</button>' : ''}<button class="knopf leise" data-tun="importWahl">Sicherung einspielen</button></div>${importFeld()}</section>
      <section><h2>Lernen</h2><form data-sende="einstellungen" class="felder" novalidate>${zahl('minuten', 'Lernzeit pro Tag in Minuten', 10, 180)}${zahl('neuProTag', 'Neue Wörter pro Tag', 0, 50)}${zahl('dauerNeu', 'Ein Thema neu lernen, Minuten', 10, 90)}${zahl('dauerWdh', 'Ein Thema wiederholen, Minuten', 5, 60)}${wochentage(e.freieWochentage)}
      <label class="haken"><input type="checkbox" name="internet"${e.internet ? ' checked' : ''}><span>Im Internet nachlesen erlauben. Dabei geht nur der Suchbegriff an Wikipedia, Klexikon, ZUM und Wiktionary.</span></label><button class="knopf leise">Einstellungen speichern</button></form></section></div>
      <details class="auf"><summary>Alle Daten löschen</summary><p>Löscht Fächer, Karten, Plan und Lernstand von diesem Gerät.</p><button class="knopf gefahr" data-tun="allesWeg">Alle Daten löschen</button></details>`;
  };
  K.sende.einstellungen = (f, w) => {
    const e = K.d.einstellungen;
    for (const n of ['minuten', 'neuProTag', 'dauerNeu', 'dauerWdh']) { const el = f.elements[n], z = Number(el.value); if (!el.value || !Number.isInteger(z) || z < +el.min || z > +el.max) return K.fehler(f, n, `Gib eine Zahl von ${el.min} bis ${el.max} ein.`); }
    ['minuten', 'neuProTag', 'dauerNeu', 'dauerWdh'].forEach(n => { e[n] = Number(w.get(n)); });
    e.freieWochentage = w.getAll('wt').map(Number); e.internet = w.has('internet'); K.speichern(); K.melde('Einstellungen gespeichert.');
  };
  const gesichert = () => { K.d.sicherung.letzte = L.heute(); K.speichern(); };
  K.tun.export = () => {
    if (K.vorschau) return K.melde('In der Vorschau geht das nicht. Die veröffentlichte App speichert die Datei.', true);
    gesichert(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([inhalt()], { type: 'application/json' })); a.download = dateiname();
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); K.zeige(true); K.melde('Sicherung gespeichert. Du findest sie bei den Downloads.');
  };
  K.tun.teilen = async () => {
    const datei = new File([inhalt()], dateiname(), { type: 'application/json' });
    if (!navigator.canShare({ files: [datei] })) return K.tun.export();
    try { await navigator.share({ files: [datei] }); gesichert(); K.zeige(true); } catch (f) { if (f.name !== 'AbortError') K.tun.export(); }
  };
  K.tun.importWahl = () => $('#importdatei').click();
  K.aendere.import = async e => {
    const datei = e.files[0]; e.value = ''; if (!datei) return;
    let neu; try { neu = Speicher.pruefeDaten(JSON.parse(await datei.text())); } catch (f) { return K.melde(f instanceof SyntaxError ? 'Diese Datei ist keine Sicherung der Lernapp.' : f.message, true); }
    if (K.d.faecher.length && !await K.frage('Sicherung einspielen?', `Alles auf diesem Gerät wird ersetzt durch: ${anzahl(neu.faecher.length, 'Fach', 'Fächer')}, ${anzahl(neu.themen.length, 'Thema', 'Themen')}, ${anzahl(neu.karten.length, 'Karte', 'Karten')}.`, 'Sicherung einspielen', true)) return;
    K.d = neu; Speicher.dauerhaft(); K.speichern(); K.gehe('heute', true); K.melde('Sicherung eingespielt.');
  };
  K.tun.allesWeg = async () => { if (await K.frage('Alle Daten löschen?', 'Ohne Sicherungsdatei sind sie endgültig weg.', 'Alle Daten löschen', true)) { K.d = Speicher.leer(); K.speichern(); K.gehe('heute', true); } };

  /* ---------- Start ---------- */
  (async () => {
    try { K.d = await Speicher.laden(); }
    catch (f) { $('#app').innerHTML = `<main class="seite"><h1>Deine Daten lassen sich nicht lesen</h1><p>${esc(f.message)} Lade die Seite neu. Hilft das nicht, spiel deine letzte Sicherung in einem anderen Browser ein.</p></main>`; return; }
    if (K.d.faecher.length) K.speichern();
    if (K.ort() === 'lernen') history.replaceState(null, '', '#heute');
    K.zeige();
    let tag = L.heute();
    // Zurück in der App: neuer Tag oder Änderung in einem anderen Fenster?
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden || K.lernt || document.activeElement?.matches('input,textarea,select')) return;
      const da = await Speicher.laden().catch(() => null), neu = da && da.stand > K.d.stand;
      if (neu) K.d = da;
      if (neu || tag !== L.heute()) { tag = L.heute(); K.planen(); K.zeige(true); }
    });
    if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js').catch(() => {});
  })();
})();
