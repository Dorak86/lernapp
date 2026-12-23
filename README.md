# Lernapp

Web-App vom Schulstoff bis zur Klassenarbeit. HTML, CSS und JavaScript ohne Framework, kein Konto, keine Weitergabe von Lernständen.

## Starten
- **Zum Ausprobieren am Computer:** `index.html` doppelklicken.
- **Auf Handy und Tablet:** Der Ordner muss auf einem Webspace mit https liegen, z. B. GitHub Pages. Dann die Adresse im Browser öffnen und „Zum Startbildschirm hinzufügen“ wählen. Danach läuft sie auch offline.

Jede Adresse und jeder Browser hat eigene Daten. Umziehen geht mit „Sicherung speichern“ und „Sicherung einspielen“ (Regler-Symbol oben rechts).

## Wo steht was?
| Datei | Inhalt |
|---|---|
| `js/logik.js` | Regeln: Karteifächer, Antworten prüfen, Lernplan, Texte kürzen, Rechenaufgaben |
| `js/speicher.js` | Daten auf dem Gerät |
| `js/netz.js` | Klexikon, Wikipedia, ZUM-Unterrichten, Wiktionary |
| `js/kern.js` | Seitenwechsel, Meldungen, Fachfarben |
| `js/lernen.js` | Lerneinheiten, „Jetzt ins Heft“, fünf Schritte |
| `js/ueben.js` | Erklärung, Kurzfassung und Übungen im Thema |
| `js/app.js` | Bildschirme: Heute, Fächer, Vokabeln, Plan, Einstellungen |
| `css/stil.css` | Aussehen |
| `sw.js` | Offline-Betrieb. **Nach jeder Änderung `VERSION` erhöhen**, sonst zeigen Geräte die alte App |

Gute erste Änderungen: Farben in `kern.js` (`FAECHER`), Abstände der Karteifächer in `logik.js` (`ABSTAND`), Texte in `app.js`.

## Testen
`node --test` (Node.js nötig). Der erste Test prüft den Beispielplan aus dem Pflichtenheft.

## Quellen
Artikel stehen unter CC BY-SA 4.0 und werden mit Quelle und Link angezeigt. Beim Suchen wird nur der Suchbegriff übertragen. Schrift: Lexend, SIL Open Font License (`fonts/`).
