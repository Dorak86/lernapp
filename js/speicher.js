/* Speicher: Alle Daten liegen als ein Objekt in der Browser-Datenbank dieses Geräts. */
(function () {
  'use strict';
  const DB = 'lernapp', LADEN = 'daten';
  let db = null, kette = Promise.resolve();

  const leer = () => ({
    version: 1, stand: 0,
    faecher: [], themen: [], lektionen: [], karten: [], arbeiten: [], einheiten: [], plan: [],
    einstellungen: { minuten: 25, dauerNeu: 25, dauerWdh: 10, freieWochentage: [0], freieTage: [], neuProTag: 10, internet: true, modus: 'tippen', richtung: 'gemischt', formen: true },
    sicherung: { letzte: null, start: null }
  });

  // Ergänzt fehlende Felder und wirft ab, was keine Lernapp-Sicherung ist.
  function pruefeDaten(d) {
    if (!d || typeof d !== 'object' || d.version !== 1) throw new Error('Das ist keine Sicherung der Lernapp.');
    const l = leer();
    for (const k of ['faecher', 'themen', 'lektionen', 'karten', 'arbeiten', 'einheiten', 'plan']) {
      if (d[k] !== undefined && !Array.isArray(d[k])) throw new Error('Die Sicherung ist beschädigt.');
      const ok = x => x && typeof x === 'object' && (k === 'plan' || (typeof x.id === 'string' && /^[\w-]+$/.test(x.id)));
      if ((d[k] || []).some(x => !ok(x))) throw new Error('Die Sicherung ist beschädigt.');
    }
    return { ...l, ...d, einstellungen: { ...l.einstellungen, ...d.einstellungen }, sicherung: { ...l.sicherung, ...d.sicherung } };
  }

  const oeffne = () => new Promise((ok, nein) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LADEN);
    r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error);
  });
  const lies = () => new Promise((ok, nein) => {
    const r = db.transaction(LADEN).objectStore(LADEN).get('alles');
    r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error);
  });
  const schreib = text => new Promise((ok, nein) => {
    const t = db.transaction(LADEN, 'readwrite'); t.objectStore(LADEN).put(text, 'alles');
    t.oncomplete = ok; t.onerror = t.onabort = () => nein(t.error);
  });

  window.Speicher = {
    leer, pruefeDaten,
    async laden() {
      let text = null;
      try { db = await oeffne(); text = await lies(); }
      catch { db = null; try { text = localStorage.getItem(DB); } catch { /* kein Speicher erlaubt */ } }
      return text ? pruefeDaten(JSON.parse(text)) : leer();
    },
    // Speichert der Reihe nach; meldet Fehler zurück, damit die App warnen kann.
    sichern(daten) {
      daten.stand = Date.now();
      const text = JSON.stringify(daten);
      kette = kette.catch(() => {}).then(() => db ? schreib(text) : localStorage.setItem(DB, text));
      return kette;
    },
    dauerhaft() { try { navigator.storage?.persist?.().catch(() => {}); } catch { /* egal */ } }
  };
})();
