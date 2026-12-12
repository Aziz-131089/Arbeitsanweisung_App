# Änderungshistorie

## V3.3.3 – Lokaler Prüfstand, 12.12.2026

- Die App erkennt Änderungen in anderen Tabs über Speicherereignisse und vergleicht den lokalen Stand vor dem Schreiben. IndexedDB prüft die gespeicherte Revision innerhalb der Schreibtransaktion. Über BroadcastChannel wird nur ein Zeitstempel mit dem Ereignistyp geteilt.
- Ein veralteter Tab stoppt das Speichern und blockiert die Entwurfsübernahme. Eigene Eingaben bleiben sichtbar. Die eingeblendete Schaltfläche sichert sie als JSON. Danach Seite neu laden. Datenformat und Speicherschlüssel bleiben gleich.
- Vor der Korrektur scheiterten drei neue Chromium-Prüfungen zur Konfliktanzeige. Abschließend bestanden auf Node 24.22.3 und Chromium 156 alle sechs Node-Testdateien und 13 Browserfälle einschließlich vier neuer Speichertests. Geprüft wurden zwei Tabs, JSON-Sicherung bei 320 Pixeln, ein ausgebliebenes Speicherereignis, IndexedDB und der Ausfall des Nachrichtenkanals. Offline-Installation, Build, Vergleich aller HTML-Ausgaben und git diff --check erfolgreich.
- Gleichzeitige lokale Schreibzugriffe sind nicht atomar. Bei fehlendem Nachrichtenkanal kann ein Tab Änderungen in einem anderen Speichersystem übersehen. Der IndexedDB-Abgleich liest bei jeder Speicherung die vorherige Kopie zusätzlich. Lasttest mit sehr großen Bildern, Mobilgeräte und Office-Abnahme stehen aus. Vor der Freigabe mit einem bildreichen Testentwurf auf dem Zielgerät prüfen.

## V3.3.2 – Lokaler Prüfstand, 11.12.2026

- Nach fehlgeschlagener Übernahme aus Datei oder älterem Entwurf den bisherigen Inhalt wiederherstellen. Tests für Speicherfehler und externe Bildquellen.

## V3.3.1 – Entwicklungsstand, 11.12.2026

- Lange Kennungen umbrechen und Bildgrößenwahl im Druck ausblenden.
- Bilder vor bestätigter Übernahme aus JSON oder Altbestand prüfen, beschädigte lokale Werte schützen und Entwurfseingaben strenger prüfen.
- XML-Zeichen im Word-Export bereinigen und beim Export das Kopieren der Bearbeitungshistorie vermeiden.
- Node- und Browserprüfungen, AGENTS.md und PRUEFBERICHT.md ergänzen.

## V3.3.0 – Strukturmigration (Kandidat) auf V3.3.0 – Strukturmigration (Freigegeben am 25.11.2026)

- Den V3.2-Code mechanisch nach Aufgaben in 13 JS-Quelldateien und eine separate CSS-Datei zerlegt; HTML-Vorlage, Logo, Word-Bibliothek und Lizenz getrennt abgelegt.
- Selbstständigen, reproduzierbaren Node-Build ohne externe Paketinstallation oder ursprüngliche Word-Vorlage eingerichtet.
- Fünf portable Regressionstests sowie eine GitHub-Actions-Prüfung (Node 22/24) und einen historischen Paritätstest hinzugefügt.
- Generierte Ausgabe nach `dist/` und in die bisherigen Stammdateien; bestehende URLs und Worker-Konfiguration bleiben kompatibel.
- Bedienung, Formatierung, Druck-/Word-Export, Datenformat und Browser-Speicherschlüssel nicht geändert. Bei Rückbeschriftung auf V3.2 ist der SHA-256-Wert der gesamten HTML-Datei exakt derselbe wie beim bestätigten GitHub-Commit.
- Keine Veröffentlichung oder Änderung der Cloudflare-Einstellungen durch das Dateipaket.

## V3.2 – Ausgangsstand (25.11.2026)

- Verteiler in der Dokument-Fußzeile mit `•` statt Kommas.
- Seitennummerierung `Seite X / Y`, 10 pt; dynamische Word-Felder beibehalten.
- Namen und Datumsangaben in normaler Schrift, Überschriften fett.
- Mehrseitiger Word-Export einer Muster-AA fachlich/visuell geprüft.

## V3.1

- Getrennte Kopf-/Fußdaten, Wiederherstellung des letzten Entwurfs, bewusster Start neuer AA.
- Feste Abteilungsauswahl und native DOCX-Ausgabe.

## V3

- Mobile Schrittansicht, Hochformat-/Querformat-Unterstützung, größere Bilder, nummerierte Markierungen, Zoom, JSON-Sicherung und lokaler Bildspeicher.
