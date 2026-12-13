# Änderungshistorie

## V3.3.9 – Schrittübersicht

- Die Schrittnummer in der unteren Leiste öffnet die Übersicht. Eine Nummer oder ein Stichwort führt zum gesuchten Arbeitsschritt. Die Filter zeigen Schritte ohne Bild oder ohne Tätigkeitsbeschreibung. Die Übersicht setzt keine neuen Pflichtfelder.
- Drei neue Bedienprüfungen decken Touch, Tastatur, die Suche und den Status nach Bearbeitung, Umsortieren und Neuladen ab. Sie lassen sich mit `npm run test:ui` ausführen.

## V3.3.8 – Entwürfe sichern und wieder öffnen

- „Sichern / Laden“ öffnet die bestehende Entwurfsverwaltung. Lokale Speicherfehler bleiben sichtbar. Die App prüft die Sicherungsdatei vor der Übernahme und hält bei Bild- oder Speicherfehlern den bisherigen Entwurf offen.
- Neue JSON-Sicherungen enthalten nach Möglichkeit eine SHA-256-Prüfsumme gegen versehentliche Änderungen. Die Datei enthält Texte, Bilder und Bearbeitungsdaten im Klartext und muss geschützt aufbewahrt werden. Erst eine separate Kopie außerhalb des Geräts schützt vor Geräteverlust.
- Frühere JSON-Sicherungen bleiben lesbar. Das Entwurfsformat, die Speicherschlüssel und das Word-Layout bleiben unverändert.

## V3.3.5 – Mobile Bildbearbeitung und Schrittwechsel, 12.12.2026

- Drei neue Chromium-Tests scheiterten zunächst. Beim Ziehen in der Mitte einer Nummer veränderte sich deren Radius, eine während des Speicherns abgebrochene Markierung erschien nach dem Neuladen wieder und der Tastaturfokus blieb beim Schrittwechsel auf der Navigation.
- Bei Nummern und Kreisen entscheidet im überlappenden Trefferbereich der Abstand zur Mitte bzw. zum Griff. Entwürfe übernehmen während eines Ziehvorgangs den letzten abgeschlossenen Bildstand. Beim Wechsel über die Navigation erhält die Überschrift des geöffneten Arbeitsschritts den Fokus. Layout und Datenformat sind unverändert.
- Der Test erstellt zwei Schritte mit synthetischen JPEGs (600 × 800 und 800 × 600), setzt Nummer und Pfeil, zoomt, verschiebt den Ausschnitt, wechselt zwischen 360 × 780 und 780 × 360 Pixeln, sortiert die Schritte und prüft das Ergebnis nach manuellem Speichern und Neuladen. Weitere Tests decken Rückgängig und Touch-Abbruch ab.
- Bei einem simulierten Wisch in einem einzigen Bewegungsschritt erhielt die nächste Schaltfläche in Chromium Berührungsereignisse ohne Klick. Mit vier Bewegungsschritten und kurzem Halten vor dem Loslassen funktionieren Rückgängig und Umsortieren per Touch. Sehr schnelle Gesten bleiben auf echten Zielgeräten zu prüfen.
- Sechs Node-Testdateien und 18 Chromium-Tests bestanden, einschließlich DOCX, Druck-PDF und Speicherlast. Offline-Installation, Build, Vergleich aller HTML-Ausgaben und git diff --check bestanden. Vor Produktivfreigabe bleiben reale Geräte mit Kamera und Drehung, der native Druckdialog sowie Microsoft Word zu prüfen.

## V3.3.4 – Lasttest und parallele Speicherung, 12.12.2026

- Nach einem Wechsel zu IndexedDB werden bei mindestens 5 MiB Bildzeichen pro Entwurf weitere JSON-Serialisierungen für den kleinen Webspeicher vermieden. Bei kleineren Entwürfen wird der primäre Speicher wieder genutzt.
- Über BroadcastChannel erkannte parallele Tabs nutzen bei Verfügbarkeit Web Locks für beide Speicherwege. Ein zweiter Test stellt zwei Schreibvorgänge absichtlich in dieselbe Warteschlange. Der erste Stand bleibt gespeichert, der zweite im Tab sicherbar.
- Der Lasttest mit 20 synthetischen JPEGs à 800 × 600, 8.547.761 JSON-Zeichen, 200 Eingaben und vier Speicherauslösungen zusätzlich zur ersten Sicherung scheiterte zunächst an fünf Versuchen im zu kleinen Webspeicher. Nach der Änderung ein Versuch. Beim Neuladen waren die letzte Eingabe, alle 20 Bilder und die geprüfte Markierung vorhanden. Auch die Rückkehr zum Webspeicher bei einer neuen AA bestand.
- Sechs Node-Testdateien und 15 Chromium-Tests erfolgreich, einschließlich des älteren Konfliktschutzes. Offline-Installation, Build, Vergleich aller HTML-Ausgaben und git diff --check bestanden. Keine Änderung des Speicherformats.
- Grenzen bleiben vor Erkennung des zweiten Tabs, bei fehlenden Browser-APIs und beim erzwungenen Schließen während noch ausstehender Schreibvorgänge. Der Lasttest ersetzt keinen Abnahmelauf auf einem physischen Mobilgerät. Microsoft Word und native Druckdialoge bleiben offen.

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
