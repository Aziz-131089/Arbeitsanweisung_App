# Entwicklung der Arbeitsanweisungs-App

Diese Regeln gelten im gesamten Repository.

## Architektur

- Die Anwendung läuft als eigenständige HTML-Datei im Browser. Es gibt keinen Anwendungsserver. Die statische Auslieferung ist in wrangler.jsonc auf dist/ begrenzt.
- scripts/build.mjs verbindet src/index.html, styles.css, Logo, Lizenz, docx und die JavaScript-Dateien in sourceOrder. Alle JS-Teile teilen sich einen Gültigkeitsbereich. app.js initialisiert zuletzt.
- config.js und state.js definieren Konstanten, Laufzeitstatus und Normalisierung. form.js liest das Formular. verteiler.js vereinheitlicht Abteilungskürzel. steps.js verwaltet Karten und Reihenfolge, step-overview.js die Suche und den direkten Sprung, bildeditor.js Bilder, Ausschnitte und Markierungen, speech.js das optionale Diktat.
- storage.js verwaltet localStorage und IndexedDB. document-model.js erstellt das gemeinsame Ausgabemodell. preview.js misst und paginiert A4-Seiten. word.js erzeugt DOCX. export.js koordiniert Vorschau, Druck und Downloads. backup.js prüft und übernimmt portable JSON-Sicherungen.

## Verbindliche Regeln

1. Änderungen ausschließlich auf einem Entwicklungsbranch. Keine Veröffentlichung, Änderung von Zugangsdaten oder Eingriffe in produktive Daten ohne gesonderten Auftrag.
2. Quellen in src/ bearbeiten. Beide generierten Stammdateien immer zusammen neu bauen und committen. dist/ bleibt unversioniert. Version in Paket und Lockfile synchron halten, CHANGELOG.md aktualisieren.
3. Datenversion 3, Speicherschlüssel und V1/V2-Lesekompatibilität erhalten. Änderungen erfordern Migrationsplan und Regressionstests. Altbestände niemals überschreiben. Fehler beim Speichern sichtbar machen. Vor dem Ersetzen importierte Daten und Bilder prüfen.
4. Texte über textContent oder value einfügen. Keine Benutzerdaten in HTML-Vorlagen interpolieren. Für DOCX gültige XML-Zeichen gewährleisten. Keine externen Datenübertragungen oder neuen Dienste ohne Freigabe. Ausschließlich synthetische Testdaten nutzen.
5. Layout, Bedienung und Offline-Funktion erhalten. Änderungen an Ausgaben gegen Vorschau, Druck und DOCX prüfen. Bibliothekswechsel mit Herkunft, Lizenz, Prüfsumme und Exporttests dokumentieren.
6. Fehler mit einem Regressionstest abdecken. Vor Abschluss npm ci --ignore-scripts --no-audit --no-fund, npm run build, npm test und git diff --check ausführen. CI prüft Node 22 und 24. npm run verify:refactor ist ausschließlich ein historischer Nachweis für V3.3.0.
7. Bei Änderungen der App zusätzlich npm run test:browser ausführen. Referenzumgebung ist Linux mit Python 3.12, playwright 1.62.0, /usr/bin/chromium und pdftotext aus poppler-utils. Die Suite lädt das lokale Build per Playwright-Routing in frische Profile. Sie gehört nicht zur bestehenden Node-CI. Fehlende Voraussetzungen und nicht ausgeführte Prüfungen offen dokumentieren.
8. Vor Freigabe reale Mobilgeräte, Druckdialog und Microsoft Word mit mehrseitigen Beispielen prüfen. Änderungen, Testumgebung, Fehler und Restrisiken protokollieren.
9. Bei Änderungen der Entwurfssicherung den echten Download in ein leeres Profil laden, erneut öffnen und die bearbeitbaren Fotodaten, Ausschnitte und Markierungen vergleichen. Fehler beim Import, Abbruch und Speicherknappheit dürfen den vorherigen Entwurf nicht ersetzen.
