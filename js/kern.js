/* Kern: Daten im Arbeitsspeicher, Seitenwechsel, Meldungen und kleine Bausteine
   für die Bildschirme. Jeder Bildschirm ist eine Funktion in K.seiten. */
(function () {
  'use strict';
  const L = window.Logik;
  const $ = (s, w = document) => w.querySelector(s);
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const FAECHER = {
    Deutsch: '#c4261d', Mathe: '#1f5fbf', Englisch: '#a85a00', Latein: '#7a2e8e', Französisch: '#b8336f', Spanisch: '#94520a',
    Biologie: '#2e7d32', Physik: '#37474f', Chemie: '#0b7a94', Geschichte: '#7d5228', Erdkunde: '#00736a', Politik: '#4655b0',
    Informatik: '#505f68', Musik: '#a3154f', Kunst: '#bf3a10', 'Religion/Ethik': '#6a4fb3'
  };
  const FARBEN = [...new Set(Object.values(FAECHER))];

  const BILDER = {
    heute: '<path d="M5 4h11l3 3v13H5z"/><path d="M9 12l2.5 2.5L16 10"/>',
    faecher: '<path d="M5 4h13v16H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h11M9 8h5"/>',
    vokabeln: '<rect x="3" y="8" width="14" height="11" rx="1.5"/><path d="M7 8V5h14v11h-4M7 13.500h6"/>',
    plan: '<rect x="4" y="5" width="16" height="15" rx="1.500"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    zurueck: '<path d="M14 6l-6 6 6 6"/>', zu: '<path d="M6 6l12 12M18 6L6 18"/>', weg: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
    regler: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    stift: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>', suche: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>'
  };
  const bild = n => `<svg class="bild" viewBox="0 0 24 24" aria-hidden="true">${BILDER[n]}</svg>`;

  const datumLang = t => L.alsDatum(t).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const datumKurz = t => L.alsDatum(t).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
  function wann(t) {
    const n = L.tageBis(L.heute(), t);
    return n < 0 ? 'seit ' + datumKurz(t) : n === 0 ? 'heute' : n === 1 ? 'morgen' : n < 7 ? `in ${n} Tagen` : 'am ' + datumKurz(t);
  }
  const anzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const K = window.K = {
    d: null, plan: { einheiten: [], hinweise: {} }, seiten: {}, tun: {}, sende: {}, aendere: {},
    vorschau: self !== top, // in einem Rahmen eingebettet: kein Internet, keine Downloads
    $, esc, bild, datumLang, datumKurz, wann, anzahl, uid, FAECHER, FARBEN,
    fach: id => K.d.faecher.find(f => f.id === id),
    thema: id => K.d.themen.find(t => t.id === id),
    lektion: id => K.d.lektionen.find(l => l.id === id),
    arbeit: id => K.d.arbeiten.find(a => a.id === id),
    themaKarten: id => K.d.karten.filter(k => k.thema === id),
    sprachKarten: s => { const l = new Set(K.d.lektionen.filter(x => x.sprache === s).map(x => x.id)); return K.d.karten.filter(k => l.has(k.lektion)); },
    neuHeute: () => K.d.karten.filter(k => k.lektion && k.seit === L.heute()).length,

    // Plan neu berechnen und merken. Lag etwas Offenes in der Vergangenheit, wurde umverteilt.
    planen() {
      const d = K.d, tag = L.heute();
      const verpasst = d.plan.some(u => u.datum < tag && K.arbeit(u.arbeit)?.datum > tag);
      K.plan = L.planen({ arbeiten: d.arbeiten, erledigt: d.einheiten, einstellungen: d.einstellungen, tag });
      d.plan = K.plan.einheiten.map(u => ({ id: u.id, arbeit: u.arbeit, datum: u.datum }));
      if (verpasst) K.d.umverteilt = tag;
    },
    speichern() {
      K.planen();
      return Speicher.sichern(K.d).catch(() => K.melde('Speichern hat nicht geklappt. Sichere deine Daten unter Einstellungen als Datei.', true));
    },
    melde(text, wichtig) {
      const m = $('#meldung'); m.textContent = text; m.className = 'da' + (wichtig ? ' wichtig' : '');
      clearTimeout(K.uhrM); K.uhrM = setTimeout(() => { m.className = ''; }, wichtig ? 9000 : 3500);
    },
    // Rückfrage im eigenen Fenster; liefert true oder false.
    frage(titel, text, knopf, gefahr) {
      const x = $('#dialog');
      x.innerHTML = `<form method="dialog"><h2>${esc(titel)}</h2><p>${esc(text)}</p><div class="reihe"><button value="nein" class="knopf leise">Abbrechen</button><button value="ja" class="knopf ${gefahr ? 'gefahr' : 'haupt'}">${esc(knopf)}</button></div></form>`;
      x.returnValue = 'nein'; x.showModal();
      return new Promise(ok => x.addEventListener('close', () => ok(x.returnValue === 'ja'), { once: true }));
    },
    ort: () => decodeURIComponent(location.hash.slice(1)) || 'heute',
    gehe(ziel, ersetzen) {
      if (K.ort() === ziel) return K.zeige();
      if (ersetzen) { history.replaceState(null, '', '#' + ziel); K.zeige(); } else location.hash = ziel;
    },
    zeige(behalten) {
      if (!K.d) return;
      if (!K.d.faecher.length) { $('#app').innerHTML = `<main class="seite start">${K.seiten.start()}</main>`; return; }
      const [name, ...rest] = K.ort().split('-');
      const seite = K.seiten[name] || K.seiten.heute;
      // Zurück-Taste während einer Einheit: erst nachfragen.
      if (K.lernt && !['lernen', 'netz', 'material'].includes(name)) {
        if (K.lernt.fertig) K.lernt = null;
        else { history.pushState(null, '', '#lernen'); K.zeige(); return K.tun.abbrechen(); }
      }
      const allein = name === 'lernen' || !!K.lernt;
      const oben = scrollY;
      const inhalt = seite(rest.join('-'));
      if (inhalt === null) return;
      document.body.classList.toggle('allein', allein);
      $('#app').innerHTML = (allein ? '' : leiste(name)) + `<main class="seite s-${esc(name)}">${inhalt}</main>`;
      if (behalten) scrollTo(0, oben);
      else { scrollTo(0, 0); const a = $('[autofocus]') || $('h1'); if (a) { if (a.localName === 'h1') a.tabIndex = -1; a.focus({ preventScroll: true }); } }
    }
  };

  const BEREICHE = [['heute', 'Heute'], ['faecher', 'Fächer'], ['vokabeln', 'Vokabeln'], ['plan', 'Plan']];
  const ZU = { erklaerung: 'faecher', kurz: 'faecher', uebungen: 'faecher', neuesfach: 'faecher', neuesthema: 'faecher', fach: 'faecher', thema: 'faecher', material: 'faecher', netz: 'faecher', lektion: 'vokabeln', arbeit: 'plan' };
  const leiste = name => `<nav class="leiste" aria-label="Bereiche">${BEREICHE.map(([z, t]) => `<a href="#${z}"${(ZU[name] || name) === z ? ' aria-current="page"' : ''}>${bild(z)}<span>${t}</span></a>`).join('')}</nav>`;

  K.kopf = (titel, zurueck, unter = '') => `<header class="kopf">${zurueck ? `<a class="rund" href="#${zurueck}" aria-label="Zurück">${bild('zurueck')}</a>` : ''}<div><h1>${esc(titel)}</h1>${unter}</div>${zurueck ? '' : `<a class="rund" href="#einstellungen" aria-label="Einstellungen und Sicherung" title="Einstellungen und Sicherung">${bild('regler')}</a>`}</header>`;
  K.wahl = (name, werte, jetzt, label) => `<fieldset class="wahl"><legend>${label}</legend><div>${werte.map(([w, t]) => `<label><input type="radio" name="${name}" value="${w}"${w === jetzt ? ' checked' : ''} data-aendere="${name}"><span>${t}</span></label>`).join('')}</div></fieldset>`;
  K.marke = f => `<span class="marke" style="--f:${esc(f.farbe)}">${esc(f.name)}</span>`;
  K.fehler = (form, feld, text) => {
    const e = form.elements[feld]; let p = $('#f-' + feld);
    if (!p) { p = document.createElement('p'); p.id = 'f-' + feld; p.className = 'fehler'; e.after(p); }
    p.textContent = text; e.setAttribute('aria-invalid', 'true'); e.setAttribute('aria-describedby', p.id); e.focus();
    e.addEventListener('input', () => { p.remove(); e.removeAttribute('aria-invalid'); }, { once: true });
  };

  document.addEventListener('click', e => { const b = e.target.closest('[data-tun]'); if (b) { e.preventDefault(); K.tun[b.dataset.tun]?.(b.dataset, b); } });
  document.addEventListener('submit', e => { const f = e.target; if (f.dataset.sende) { e.preventDefault(); K.sende[f.dataset.sende]?.(f, new FormData(f)); } });
  document.addEventListener('change', e => { const n = e.target.dataset?.aendere; if (n) K.aendere[n]?.(e.target); });
  document.addEventListener('input', e => { const n = e.target.dataset?.tippe; if (n) K.aendere[n]?.(e.target); });
  addEventListener('hashchange', () => K.zeige());
})();
