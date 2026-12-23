// Start: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logik.js');
const T = n => L.plusTage('2027-01-31', n); // Tag 1 = 1. Februar 2027
const ein = { minuten: 25, dauerNeu: 25, dauerWdh: 10, freieWochentage: [], freieTage: [T(7)] };
const arbeit = { id: 'x', datum: T(10), themen: ['A', 'B', 'C'] };
const kurz = p => p.einheiten.map(u => `${L.tageBis(T(0), u.datum)}${u.art === 'test' ? 'Test' : u.thema + (u.art === 'neu' ? 'neu' : '')}`).join(' ');
const nieZuViel = (p, max) => { const s = {}; p.einheiten.forEach(u => s[u.datum] = (s[u.datum] || 0) + u.dauer); assert.ok(Object.values(s).every(x => x <= max)); };

test('Beispiel aus dem Pflichtenheft: drei Themen, zehn Tage', () => {
  for (const freieTage of [[T(7)], []]) {
    const p = L.planen({ arbeiten: [arbeit], erledigt: [], einstellungen: { ...ein, freieTage }, tag: T(1) });
    assert.equal(kurz(p), '1Aneu 2A 3Bneu 4A 4B 5Cneu 6B 6C 8A 8C 9Test');
    assert.deepEqual(p.hinweise.x, { fehlt: [], entfallen: 0, ohneTest: false });
  }
});
test('Verpasster Tag wird neu verteilt, Tageszeit bleibt eingehalten', () => {
  const erledigt = [{ arbeit: 'x', thema: 'A', art: 'neu', datum: T(1), dauer: 25 }, { arbeit: 'x', thema: 'A', art: 'wdh', datum: T(2), dauer: 10 }];
  const p = L.planen({ arbeiten: [arbeit], erledigt, einstellungen: ein, tag: T(4) });
  assert.deepEqual(p.hinweise.x.fehlt, []);
  for (const t of ['B', 'C']) assert.ok(p.einheiten.some(u => u.thema === t && u.art === 'neu'));
  assert.ok(p.einheiten.every(u => u.datum >= T(4) && u.datum !== T(7)));
  assert.equal(p.einheiten.at(-1).datum, T(9)); assert.equal(p.einheiten.at(-1).art, 'test');
  assert.equal(p.einheiten.filter(u => u.datum === T(9)).length, 1);
  nieZuViel(p, 25);
});
test('Zu wenig Zeit wird gemeldet, Vorrang entscheidet', () => {
  const a = { id: 'x', datum: T(4), themen: ['A', 'B', 'C'] };
  let p = L.planen({ arbeiten: [a], erledigt: [], einstellungen: ein, tag: T(1) });
  assert.deepEqual(p.hinweise.x.fehlt, ['C']); nieZuViel(p, 25);
  p = L.planen({ arbeiten: [{ ...a, themen: ['C', 'A', 'B'] }], erledigt: [], einstellungen: ein, tag: T(1) });
  assert.deepEqual(p.hinweise.x.fehlt, ['B']);
});
test('Zwei Arbeiten teilen sich die Lernzeit; „nochmal“ kommt am nächsten Tag wieder', () => {
  const p = L.planen({ arbeiten: [arbeit, { id: 'y', datum: T(14), themen: ['D', 'E'] }], erledigt: [], einstellungen: ein, tag: T(1) });
  nieZuViel(p, 25);
  const erledigt = [{ arbeit: 'x', thema: 'A', art: 'neu', datum: T(1), dauer: 25 }, { arbeit: 'x', thema: 'A', art: 'wdh', datum: T(2), dauer: 10, nochmal: true }];
  const q = L.planen({ arbeiten: [{ ...arbeit, themen: ['A'] }], erledigt, einstellungen: ein, tag: T(2) });
  assert.equal(kurz(q), '3A 4A 8A 9Test');
});
test('Freier Vortag: Probetest rückt vor', () => {
  const p = L.planen({ arbeiten: [arbeit], erledigt: [], einstellungen: { ...ein, freieTage: [T(9)] }, tag: T(1) });
  assert.equal(p.einheiten.at(-1).datum, T(8)); assert.equal(p.einheiten.at(-1).art, 'test');
});
test('Karteifächer', () => {
  let k = {};
  for (const [fach, tage] of [[2, 2], [3, 4], [4, 8], [5, 16], [5, 16]]) { k = L.einsortieren(k, 'sass', T(1)); assert.equal(k.fach, fach); assert.equal(k.faellig, T(1 + tage)); }
  k = L.einsortieren(k, 'nochmal', T(1)); assert.equal(k.fach, 1); assert.equal(k.faellig, T(2));
  k = L.einsortieren({ fach: 3 }, 'unsicher', T(1)); assert.equal(k.fach, 3); assert.equal(k.faellig, T(2));
});
test('Tagesgrenze für neue Wörter', () => {
  const karten = Array.from({ length: 30 }, (_, i) => ({ id: i })).concat({ id: 'f', seit: T(0), fach: 1, faellig: T(1) });
  const d = L.heuteDran(karten, T(1), 10, 4);
  assert.equal(d.length, 7); assert.equal(d[0].id, 'f');
});
test('Antworten prüfen', () => {
  assert.equal(L.pruefe('GO', 'to go', 'en'), 'richtig');
  assert.equal(L.pruefe('to go', 'go', 'en'), 'richtig');
  assert.equal(L.pruefe('haus', 'das Haus, das Gebäude', 'de'), 'richtig');
  assert.equal(L.pruefe('Gebäude', 'das Haus, das Gebäude', 'de'), 'richtig');
  assert.equal(L.pruefe('Gebaude', 'das Haus, das Gebäude', 'de'), 'tippfehler');
  assert.equal(L.pruefe('Baum', 'das Haus', 'de'), 'falsch');
  assert.equal(L.pruefe('', 'das Haus', 'de'), 'falsch');
  assert.equal(L.pruefe('amicus', 'amīcus', 'la'), 'richtig');
  assert.ok(L.pruefeFormen('amici m', 'amīcī, m.'));
  assert.ok(!L.pruefeFormen('', 'amīcī, m.'));
});
test('Tabelle einlesen', () => {
  assert.deepEqual(L.leseTabelle('Englisch;Deutsch\nhouse;Haus\ntree;Baum;Nomen'), [{ vorn: 'house', hinten: 'Haus', zusatz: '' }, { vorn: 'tree', hinten: 'Baum', zusatz: 'Nomen' }]);
  assert.equal(L.leseTabelle('big, groß, mächtig')[0].hinten, 'groß, mächtig');
  assert.equal(L.leseTabelle('"a;b";c')[0].vorn, 'a;b');
});
test('Zeit verteilen', () => { assert.deepEqual(L.verteile(15, [8, 5, 2]), [8, 5, 2]); assert.equal(L.verteile(25, [7, 3, 9, 6, 5]).reduce((a, b) => a + b), 25); });
test('Rechenaufgaben: Musterlösung wird als richtig erkannt', () => {
  for (const art of Object.keys(L.RECHNEN)) for (let i = 0; i < 400; i++) {
    const a = L.rechenaufgabe(art);
    assert.ok(Number.isFinite(a.wert), a.frage); assert.ok(L.zahlRichtig(a.loesung, a.wert), `${a.frage} → ${a.loesung} (${a.wert})`);
    assert.ok(!/undefined|NaN/.test(a.frage + a.weg), a.frage + a.weg);
    // Reine Rechnungen unabhängig nachrechnen
    if (/^[\d\s+−·:()/]+$/.test(a.frage)) assert.ok(Math.abs(eval(a.frage.replace(/−/g, '-').replace(/·/g, '*').replace(/:/g, '/')) - a.wert) < 1e-9, a.frage);
    const g = a.frage.match(/^(\d+)x \+ (\d+) = (?:(\d*)x )?([+−]?) ?([−-]?\d+)\./);
    if (g) { const r = Number(g[5].replace('−', '-')) * (g[4] === '−' ? -1 : 1); assert.equal(g[1] * a.wert + +g[2], (g[3] === undefined ? 0 : +(g[3] || 1)) * a.wert + r, a.frage); }
    const p = a.frage.match(/Katheten (\d+) cm und (\d+)/); if (p) assert.equal(p[1] ** 2 + p[2] ** 2, a.wert ** 2);
  }
});
test('Zahlen lesen', () => {
  for (const [t, w] of [['0,75', .75], ['3/4', .75], ['1 1/2', 1.5], ['−5', -5], ['x = 3', 3], ['12 cm²', 12]]) assert.equal(L.alsZahl(t), w);
  assert.ok(Number.isNaN(L.alsZahl('zwei'))); assert.ok(Number.isNaN(L.alsZahl('1/0')));
});
test('Kürzen nimmt Sätze wörtlich und in Reihenfolge', () => {
  const s = ['Die Fotosynthese ist ein Vorgang in grünen Pflanzen.', 'Bei der Fotosynthese wandeln Pflanzen Licht in Energie um.', 'Gestern war das Wetter schön und wir gingen baden.', 'Pflanzen brauchen Licht, Wasser und Kohlenstoffdioxid.'].map((text, i) => ({ text, absatz: i }));
  const k = L.kuerze(s, 3); assert.deepEqual(k, [s[0], s[1], s[3]].map(x => x.text));
});
