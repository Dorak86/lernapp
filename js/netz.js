/* Internet: freie Nachschlagewerke durchsuchen und Artikel holen.
   Übertragen wird nur der Suchbegriff, und nur nach einem Tipp auf „Suchen“. */
(function () {
  'use strict';
  const QUELLEN = [
    { id: 'klexikon', name: 'Klexikon', info: 'leicht erklärt', api: 'https://klexikon.zum.de/api.php', seite: 'https://klexikon.zum.de/wiki/', lizenz: 'CC BY-SA 4.0' },
    { id: 'wikipedia', name: 'Wikipedia', info: 'ausführlich', api: 'https://de.wikipedia.org/w/api.php', seite: 'https://de.wikipedia.org/wiki/', lizenz: 'CC BY-SA 4.0' },
    { id: 'zum', name: 'ZUM-Unterrichten', info: 'Übungen und Unterricht', api: 'https://unterrichten.zum.de/api.php', seite: 'https://unterrichten.zum.de/wiki/', lizenz: 'CC BY-SA 4.0' }
  ];

  // Seiten, die sich nicht einbetten lassen, aber für ein Fach besonders gut sind.
  const LINKS = [
    { name: 'Serlo', site: 'de.serlo.org', info: 'Erklärungen und Aufgaben mit Lösungen', fach: /mathe|bio|chemie|informatik|nachhalt/i },
    { name: 'LEIFIphysik', site: 'leifiphysik.de', info: 'Physik mit Versuchen und Aufgaben', fach: /physik|natur|nwt/i },
    { name: 'LEIFIchemie', site: 'leifichemie.de', info: 'Chemie mit Versuchen und Aufgaben', fach: /chemie|natur|nwt/i },
    { name: 'bpb', site: 'bpb.de', info: 'Politik und Zeitgeschichte', fach: /politik|geschichte|sozial|wirtschaft|gemeinschaft|erdkunde|geo/i },
    { name: 'LeMO', site: 'dhm.de/lemo', info: 'Deutsche Geschichte ab 1800', fach: /geschichte/i },
    { name: 'Duden', site: 'duden.de', info: 'Rechtschreibung und Grammatik', fach: /deutsch/i },
    { name: 'planet schule', site: 'planet-schule.de', info: 'Filme und Lernspiele', fach: /./ }
  ];

  async function frage(api, werte) {
    const url = api + '?' + new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...werte });
    const stop = new AbortController(), uhr = setTimeout(() => stop.abort(), 12000);
    try {
      const lade = () => fetch(url, { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      let a = await lade();
      if (a.status === 429) { // zu schnell gefragt: so lange warten, wie der Server möchte, dann einmal neu versuchen
        const s = Number(a.headers.get('retry-after')) || 2;
        if (s <= 6) { await new Promise(r => setTimeout(r, s * 1000 + 500)); a = await lade(); }
      }
      if (!a.ok) throw new Error('Antwort ' + a.status);
      const d = await a.json();
      if (d.error) throw new Error(d.error.code);
      return d;
    } finally { clearTimeout(uhr); }
  }

  const nurText = html => new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();

  async function suche(quelle, wort) {
    const d = await frage(quelle.api, { action: 'query', list: 'search', srsearch: wort, srlimit: '5', srnamespace: '0', srprop: 'snippet' });
    return d.query.search.map(t => ({ quelle: quelle.id, titel: t.title, text: nurText(t.snippet || '') }));
  }

  /* Aus fremdem HTML wird nur Text mit wenigen, attributlosen Auszeichnungen
     übernommen. Skripte, Bilder, Links und Stile kommen nie in die App. */
  const BEHALTEN = new Set('p h2 h3 ul ol li b i sub sup a dl dd dt blockquote math mrow mi mn mo msup msub mfrac msqrt mroot mtext msubsup munderover mover munder mtable mtr mtd'.split(' '));
  const GLEICH = { strong: 'b', em: 'i', h4: 'h3', h5: 'h3', h1: 'h2', mstyle: 'mrow', mpadded: 'mrow' };
  const WEG = 'script,style,table,figure,img,sup.reference,.mw-editsection,.navbox,.toc,#toc,.hatnote,.noprint,.metadata,.thumb,.gallery,.mw-references-wrap,.references,.infobox,.navigation-not-searchable,annotation,annotation-xml,.mwe-math-fallback-image-inline,.mwe-math-fallback-image-display,iframe,object,form,button,input,audio,video,.IPA + style';
  function saeubern(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll(WEG).forEach(n => n.remove());
    const MATHE = 'http://www.w3.org/1998/Math/MathML';
    const geh = (von, nach) => {
      for (const n of von.childNodes) {
        if (n.nodeType === 3) { nach.append(n.data); continue; }
        if (n.nodeType !== 1) continue;
        let name = n.localName; name = GLEICH[name] || name;
        if (!BEHALTEN.has(name)) { geh(n, nach); continue; }
        const e = /^m/.test(name) ? document.createElementNS(MATHE, name) : document.createElement(name);
        geh(n, e);
        // Formelteile auch leer behalten, sonst verrutschen Brüche und Hochzahlen.
        if (e.textContent.trim() || /^m/.test(name)) nach.append(e, name === 'p' || name === 'li' ? '\n' : '');
      }
    };
    doc.querySelectorAll('p').forEach(n => { if (/MiniKlexikon/i.test(n.textContent)) n.remove(); }); // Werbung für andere Seiten
    const ziel = document.createElement('div'); geh(doc.body, ziel);
    return ziel.innerHTML;
  }

  const UNWICHTIG = /^(einzelnachweise|weblinks|literatur|siehe auch|anmerkungen|quellen|belege|navigationsmenü)$/i;
  // Teilt einen Artikel in Einleitung und aufklappbare Abschnitte.
  function abschnitte(html) {
    const kiste = document.createElement('div'); kiste.innerHTML = saeubern(html);
    const teile = [{ titel: '', html: '' }];
    for (const n of [...kiste.childNodes]) {
      if (n.localName === 'h2') teile.push({ titel: n.textContent.trim(), html: '' });
      else { const h = document.createElement('div'); h.append(n); teile.at(-1).html += h.innerHTML; }
    }
    return teile.filter(t => t.html.trim() && !UNWICHTIG.test(t.titel));
  }

  async function artikel(quelleId, titel) {
    const q = QUELLEN.find(x => x.id === quelleId);
    const d = await frage(q.api, { action: 'parse', page: titel, prop: 'text', redirects: '1', disableeditsection: '1', disabletoc: '1' });
    const html = abschnitte(d.parse.text).map(t => (t.titel ? `<h2>${t.titel.replace(/[<&]/g, '')}</h2>` : '') + t.html).join('');
    if (!html.trim()) throw new Error('leer');
    return { titel: d.parse.title, html, quelle: q.name, url: q.seite + encodeURIComponent(d.parse.title.replace(/ /g, '_')), lizenz: q.lizenz };
  }

  const teiler = window.Intl?.Segmenter ? new Intl.Segmenter('de', { granularity: 'sentence' }) : null;
  // „14. Juli“, „z. B.“ oder „v. Chr.“ sind kein Satzende.
  const KEIN_ENDE = /(^|[\s(])(\d{1,2}|[A-Za-zÄÖÜ]|bzw|ca|etc|usw|vgl|Nr|Dr|St|Jh|Jhd|Chr|sog|geb|gest|Mio|Mrd|Abs|Art|Abb|lat|griech|franz|engl)\.$/;
  function saetzeAus(text) {
    const t = text.replace(/\s+/g, ' ').trim(), aus = [];
    const roh = teiler ? [...teiler.segment(t)].map(s => s.segment.trim()) : t.split(/(?<=[.!?]) (?=[A-ZÄÖÜ„])/);
    roh.forEach(s => { if (aus.length && KEIN_ENDE.test(aus.at(-1))) aus[aus.length - 1] += ' ' + s; else aus.push(s); });
    return aus;
  }

  const ALLERWELT = /^(Jahre?n?s?|Angst|Menschen?|Leuten?|Zeit(en)?|Tage?n?|Beispiele?|Wort|Wörter|Namen?|Teile?n?|Seiten?|Dinge?n?|Artikel|Deutsch(land|e)?|Heute|Früher|Viele|Man|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)$/;
  // Zerlegt einen Text in Sätze und sammelt seine wichtigen Begriffe.
  function zerlege(html) {
    const kiste = document.createElement('div'); kiste.innerHTML = saeubern(html);
    const zahl = {}, zaehle = (w, n) => { if (w.length > 3 && w.length < 40 && /^\p{Lu}/u.test(w) && !ALLERWELT.test(w)) zahl[w] = (zahl[w] || 0) + n; };
    kiste.querySelectorAll('b').forEach(n => zaehle(n.textContent.trim(), 4));
    kiste.querySelectorAll('a').forEach(n => zaehle(n.textContent.trim(), 1));
    const text = kiste.textContent;
    if (Object.keys(zahl).length < 3) (text.match(/(?<![.!?]\s)(?<=\s)[A-ZÄÖÜ][a-zäöüß]{5,}/g) || []).forEach(w => zaehle(w, 1));
    Object.keys(zahl).forEach(w => { zahl[w] += Math.min(8, text.split(w).length - 2); });
    const begriffe = Object.keys(zahl).sort((x, y) => zahl[y] - zahl[x]);
    const saetze = []; let abschnitt = '', absatz = 0;
    kiste.querySelectorAll('h2,h3,p,li').forEach(n => {
      if (/^h/.test(n.localName)) { abschnitt = n.textContent.trim(); return; }
      if (n.querySelector('math,p') || UNWICHTIG.test(abschnitt)) return; // Formeln lassen sich nicht als Lücke abfragen
      saetzeAus(n.textContent).forEach(t => { if (/[.!?]$/.test(t)) saetze.push({ text: t, absatz, abschnitt }); }); absatz++;
    });
    return { saetze, begriffe };
  }
  const kurz = (html, anzahl) => Logik.kuerze(zerlege(html).saetze, anzahl);

  /* Lückensätze aus einem Text: ein wichtiger Begriff wird durch einen Strich ersetzt.
     „andere“ sind passende falsche Antworten aus demselben Text. */
  function luecken(html, hoechstens = 10) {
    const { saetze, begriffe } = zerlege(html), nachLaenge = begriffe.slice(0, 60).sort((a, b) => b.length - a.length);
    const benutzt = new Set(), jeAbsatz = {}, aus = [];
    for (const { text: satz, absatz } of saetze) {
      if (aus.length >= hoechstens) break;
      if (satz.length < 45 || satz.length > 230 || (jeAbsatz[absatz] || 0) >= 2) continue;
      const treffer = nachLaenge.find(b => !benutzt.has(b) && new RegExp(`(^|[^\\p{L}-])${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}-])`, 'u').test(satz));
      if (!treffer) continue;
      benutzt.add(treffer); jeAbsatz[absatz] = (jeAbsatz[absatz] || 0) + 1;
      const rein = t => t.replace(/[„“”"]/g, '');
      aus.push({ vorn: satz.split(treffer).join('_____'), hinten: rein(treffer), andere: begriffe.filter(b => b !== treffer && !satz.includes(b) && !b.includes(treffer) && !treffer.includes(b)).slice(0, 25).map(rein) });
    }
    return aus;
  }

  // Bester Artikel zu einem Begriff: gleicher Titel vor erstem Treffer.
  async function erklaere(quelleId, begriff) {
    const treffer = await suche(QUELLEN.find(q => q.id === quelleId), begriff); if (!treffer.length) return null;
    const g = t => t.toLowerCase().replace(/ph/g, 'f'), t = treffer.find(x => g(x.titel) === g(begriff)) || treffer[0];
    return artikel(quelleId, t.titel);
  }

  /* Wiktionary: Vorschläge für eine Vokabel. */
  const wikiGlatt = t => t.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, '').replace(/\{\{K\|([^}]*)\}\}/g, '').replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/<[^>]+>/g, '').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:.–-]+|[\s,;:]+$/g, '').trim();

  /* Ein Wort kann mehrere Einträge haben, z. B. „amicus“ als Adjektiv und als Substantiv. */
  function liesWiktionary(roh, sprache) {
    const name = sprache === 'la' ? 'Latein' : 'Englisch';
    const stueck = roh.split(/^(?=== [^=])/m).find(s => s.includes(`{{Sprache|${name}}}`));
    if (!stueck) return [];
    return stueck.split(/^(?==== [^=])/m).filter(t => t.includes('{{Bedeutungen}}')).map(teil => {
      const art = (teil.match(/\{\{Wortart\|([^|}]+)\|/) || [])[1] || '';
      const punkte = titel => (teil.split(`{{${titel}}}`)[1] || '').split(/\n(?=\{\{|\n|=)/)[0].split('\n').filter(z => /^:+\s*\[/.test(z))
        .map(z => wikiGlatt(z.replace(/^:+\s*\[[^\]]*\]\s*/, '').replace(/^''[^']*:''\s*/, ''))).filter(Boolean);
      // Am besten sind die deutschen Übersetzungen, sonst die Umschreibungen.
      const deutsch = [...teil.matchAll(/^\*\s*\{\{de\}\}:(.*)$/gm)].map(m => [...m[1].matchAll(/\{\{Üt?\|de\|([^|}]+)/g)].map(x => x[1].trim()).filter(Boolean).join(', ')).filter(Boolean);
      const kopf = (teil.match(new RegExp(`\\{\\{${name} (?:Substantiv|Verb|Adjektiv) Übersicht[^{}]*`)) || [''])[0];
      const teile = kopf.split('|').slice(1).map(x => x.trim()), lose = teile.filter(x => !x.includes('='));
      const feld = n => { const x = teile.find(y => y.startsWith(n + '=')); const w = x ? x.slice(n.length + 1).trim() : ''; return /^[—–-]?$/.test(w) ? '' : w; };
      let formen = [];
      if (sprache === 'la' && /Substantiv/.test(art)) {
        const g = (teil.split('\n')[0].match(/\{\{([mfn])\}\}/) || [])[1];
        formen = [lose[2] ? lose[1] + lose[2] : feld('Genitiv Singular') || feld('Genitiv Plural'), g && g + '.'];
      } else if (sprache === 'la' && /Verb/.test(art)) {
        const [st, inf, perf, ppp] = lose, ich = { āre: 'ō', ēre: 'eō', īre: 'iō', ere: feld('i') ? 'iō' : 'ō' }[inf];
        formen = ich ? [st + ich, perf && perf + 'ī', ppp && ppp + 'um'] : [feld('Präsens 1. Person Singular'), feld('Perfekt 1. Person Singular'), feld('PPP')];
      } else if (sprache === 'en' && /Verb/.test(art)) {
        formen = [feld('past_simple_I'), feld('past participle')]; if (formen.every(f => /ed$/.test(f))) formen = [];
      } else if (sprache === 'en' && /Substantiv/.test(art)) {
        const pl = feld('Plural'); if (pl && !/s$/.test(pl)) formen = [pl];
      }
      const beispiel = punkte('Beispiele').find(b => b.length <= 90) || '';
      return { art, bedeutungen: [...new Set(deutsch.length ? deutsch : punkte('Bedeutungen'))].slice(0, 5), formen: formen.filter(Boolean).join(', '), beispiel };
    }).filter(e => e.bedeutungen.length);
  }

  async function wort(w, sprache) {
    const seite = w.trim().normalize('NFD').replace(/[\u0304\u0306]/g, '').normalize('NFC').replace(/^to /i, '');
    for (const s of [...new Set([seite, seite.toLowerCase()])]) {
      try {
        const d = await frage('https://de.wiktionary.org/w/api.php', { action: 'parse', page: s, prop: 'wikitext', redirects: '1' });
        const eintraege = liesWiktionary(d.parse.wikitext, sprache);
        if (eintraege.length) return { eintraege, url: 'https://de.wiktionary.org/wiki/' + encodeURIComponent(s) };
      } catch (f) { if (f.message !== 'missingtitle') throw f; }
    }
    return null;
  }

  const linksFuer = (fach, wortlaut) => LINKS.filter(l => l.fach.test(fach || '')).map(l => ({ ...l, url: 'https://duckduckgo.com/?kp=1&q=' + encodeURIComponent(`site:${l.site} ${wortlaut}`) }));

  window.Netz = { QUELLEN, suche, artikel, abschnitte, saeubern, luecken, zerlege, kurz, erklaere, wort, liesWiktionary, linksFuer };
})();
