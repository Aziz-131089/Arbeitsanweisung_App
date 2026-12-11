# Prüfbericht zur Arbeitsanweisungs-App

11.12.2026 · Aziz-131089/Arbeitsanweisung_App · Basis main b249b70 · lokaler Branch dev/qa-review · Entwicklungsstand 3.3.1

## Ergebnis und Umfang

Sechs Node-Testdateien und acht Chromium-Tests erfolgreich. Drei im Browser reproduzierte Fehler wurden korrigiert. Der separate historische Bytevergleich schlägt nach den Änderungen erwartungsgemäß fehl. Eine fachliche oder produktive Freigabe steht aus.

Das Repository wurde anhand der GitHub-Zuordnung und des App-Namens ausgewählt. Geprüft wurde der versionierte Stand einschließlich Quellstruktur, Build, generierter Ausgaben, Testbestand, CI, Auslieferungskonfiguration und Dokumentation. Das Drittanbieterbundle wurde über Prüfsumme und Funktion geprüft. Keine vollständige interne Quellcodeprüfung der Bibliothek. Kein Push, Deployment oder Zugriff auf produktive Entwürfe. Tests nutzten frische Browserprofile, erfundene Texte und das mitgelieferte Logo.

## Architektur und Funktionsumfang

Die HTML-Dateien index.html und vorschau.html enthalten dieselbe vollständige Anwendung. Der Build setzt die sichtbare Haupt- und Nebenversion, bettet das PNG und die lizenzierte Word-Bibliothek ein und schreibt zusätzlich zwei Dateien nach dist/. Wrangler verweist auf dieses Verzeichnis. Die GitHub-Actions-Datei prüft den Build mit lesenden Rechten und festgelegten Action-Commits. Die App hat keine eigene Server-API, Benutzerverwaltung oder zentrale Datenbank.

Kopf, Firma, Logo, Zweck, Geltung, PSA, Verteiler, Ersteller und Freigabe stehen im Formular. Arbeitsschritte haben stabile IDs und eine veränderbare Reihenfolge. Die Oberfläche unterstützt Navigation, Duplizieren, Löschen, Kurztexte, Werkzeuge, Sicherheitshinweise, Kamera, Datei und Diktat. Der Canvas-Editor verwaltet Kreis, Pfeil, Nummer, Verschieben, Zoom, Rückgängig und Löschen. Entwürfe enthalten Bilder und Bearbeitungsverlauf. Kleine Änderungen werden synchron gespeichert, größere mit 160 ms Verzögerung und zusätzlichem Speicherversuch bei Fokusverlust oder Verlassen. Bei Platzmangel übernimmt IndexedDB. Beim Start entscheidet der Zeitstempel zwischen Speicherständen. V1/V2 können übernommen werden.

Vorschau, kompakte und große Bilddarstellung, A4-Druck und Word verwenden gemeinsame Dokumentdaten. Leere Karten entfallen. Die Vorschau misst Abschnitte im DOM und meldet zu lange Abschnitte. Browserdruck erzeugt die PDF-Ausgabe über die Zielauswahl. DOCX enthält bearbeitbare Tabellen, Bilder, Kopf und Fuß mit Seitenfeldern. Word berechnet Umbrüche selbst. Sicherung und Wiederaufnahme erfolgen über JSON.

## Befunde und Änderungen

| Priorität | Beobachtung und Auswirkung | Umsetzung |
|---|---|---|
| Hoch | Eine formal passende Bildadresse mit unlesbaren Daten ersetzte beim bestätigten Import den gültigen Entwurf. | export.js und app.js prüfen Logo und Fotos vor dem Ersetzen bei Dateiimport und manueller Altübernahme nacheinander. Der Test prüft den Originaltext auch nach Reload. |
| Hoch | Ein lokaler Wert wie JSON null galt als fehlend und konnte unbemerkt überschrieben werden. | storage.js leitet leere oder primitive gespeicherte Werte in die Fehlerbehandlung. Bei fehlender gültiger Ersatzkopie bleibt der Schreibschutz aktiv. |
| Mittel | Die Bildgrößenwahl erschien im Druck und beanspruchte Seitenfläche. | styles.css blendet die Auswahl im Druck aus. export.js verschluckt Dekodierungsfehler vor dem Druck nicht mehr. |
| Mittel | Lange ungetrennte Kennungen in der Kopfzusammenfassung verbreiterten die Seite bei allen vier Testbreiten. | styles.css erlaubt Umbrüche in Zusammenfassungen. Farben, Layoutstruktur und Schaltflächen bleiben bestehen. |
| Mittel | Ungültige XML-Zeichen aus Textdaten gefährdeten die Lesbarkeit der DOCX-Datei. | word.js ersetzt unzulässige Zeichen in Textläufen und Metadaten durch U+FFFD. Der Entwurf bleibt unverändert. |
| Mittel | Unplausible Versionen, Arrays als Schritte und extreme Zeitwerte wurden akzeptiert. | state.js prüft Versionsgrenzen und Schritttyp und normalisiert unsichere Zeitwerte. |
| Wartbarkeit | Jeder Dokumentaufbau kopierte zusätzlich Bildhistorien und erhöhte den Speicherzeitstempel. | form.js und document-model.js trennen Metadaten vom vollständigen Sicherungsstand. Die doppelte Erfassung entfällt. Keine quantitative Laufzeitmessung. |

Paket und Lockfile gemäß README auf Patchstand 3.3.1 gesetzt. Oberfläche weiterhin V3.3. Datenversion, Schlüssel, Logo, Bibliothek, CI und Hosting unverändert. Beide HTML-Dateien neu generiert. Hinzu kamen das npm-Skript test:browser, tests/browser.py, tests/validation.test.mjs, AGENTS.md, Änderungsnotiz und dieser Bericht.

## Testverlauf

Linux, Node 24.22.3, Python 3.12, Playwright 1.62.0, Chromium 156.0.8078.79 und pdftotext. Die lokale HTML-Datei wurde für https://app.test/index.html abgefangen und direkt ausgeliefert. Andere Seitenanfragen wurden blockiert.

1. Ausgangsstand mit npm test erfolgreich, fünf Testdateien. npm run verify:refactor bestand vor den Änderungen.
2. Erster Browserstart durch Sandbox blockiert. Nach genehmigter Ausführung startete Chromium. Import, alle vier Breiten und PDF scheiterten. Word bestand. Die Speicherquotensimulation löste durch die Rückgabe einer Funktion selbst einen Fehler aus. Die Testfunktionen für Quote und Druck wurden explizit gekapselt.
3. Nach den Korrekturen bestanden alle fünf Browserfälle. Beim Ausbau auf acht Fälle bestand die Mehrseitenbedingung zunächst nicht. Die kurzen Zeilen passten auf eine Seite. Mit vier Zeilen pro Wiederholung wurde der Umbruch erzwungen. Zwei anschließende vollständige Durchläufe bestanden.
4. Offline-Installation mit npm ci --ignore-scripts --offline --no-audit --no-fund, npm run build, npm test, Dateivergleich aller vier HTML-Ausgaben und git diff --check erfolgreich. Der historische Test verify:refactor vergleicht den gesamten Build mit V3.2 nach Austausch der Versionsangaben. Nach den fachlichen Änderungen weicht der Hash ab. Referenz und Prüfung blieben unverändert.

### Abschließende Abdeckung

Alle sechs Node-Dateien bestanden. qa_persistence prüft Schreibzeitpunkt, Ausweichspeicher und Rücknahme bei gescheitertem Neustart eines Dokuments. qa_portrait prüft Bildgeometrie, qa_step_ui die Schrittlogik, qa_v3 die Altübernahme und Speicherfehler, word-footer die Word-Fußzeile. validation prüft Versions- und Schrittgrenzen, Zeitwerte, Unicode, XML und SHA-256 des docx-9.6.1-Bundles gegen die im Repository dokumentierte Prüfsumme.

| Chromium-Fall | Erfolgreich geprüfte Eigenschaft |
|---|---|
| mobile | Kein horizontaler Seitenüberlauf mit langen Kopfwerten bei 320, 390, 768 und 1280 CSS-Pixeln |
| storage | Eingabe und Reload, simulierter localStorage-Schreibfehler, echter IndexedDB-Schreibvorgang und erneutes Laden |
| corrupt_storage | Gespeichertes null bleibt nach Eingabe und manuellem Speichern erhalten |
| import | Unlesbares Foto überschreibt den vorhandenen Text nicht |
| backup | PNG, Touch-Nummerierung, JSON-Download, neue AA, Import und Wiederherstellung nach Reload |
| validation | Word ohne Schritte und Druck ohne Nummer werden abgewiesen |
| word | Echter Download, XML- und Beziehungsdateien parsebar, Sonderzeichen, Text beider Schritte und Zeichnung im Dokument |
| pdf | Druckaufruf abgefangen, Chromium-PDF mit CSS-Seitengröße erzeugt, Text extrahiert, 15 Wiederholungen, mehrere Seiten, gleiche Seitenzahl wie Vorschau, keine Bildgrößenwahl |

## Sicherheit und verbleibende Risiken

- **Hohe Priorität bei gemeinsam genutzten Geräten.** Entwürfe und Backups sind unverschlüsselt. Skripte derselben Origin und Nutzer desselben Browserprofils können auf lokale Daten zugreifen. Ein neuer Entwurf löscht ältere Kopien im jeweils anderen Speicher nicht zuverlässig. Getrennte Profile und geschützte Sicherungsorte verwenden.
- **Datenverlust bleibt möglich.** Gleichzeitige Tabs besitzen keine Konflikterkennung. Betriebssystemabbruch, Speicherbereinigung, blockierte IndexedDB oder defekte Altbestände können eine Wiederherstellung verhindern. Die automatische Altübernahme beim Start hat keine neue Bildvorprüfung. Bei bestätigtem Import und anschließendem Schreibfehler bleibt der importierte Stand im Fenster. Vor dem Wechsel sichern.
- **Ressourcenverbrauch.** 120 MB JSON, 45 MB pro hochgeladenem Bild und bis zu 250 Schritte können Mobilgeräte überfordern. Die sequenzielle Bildprüfung kostet zusätzliche Dekodierzeit. Keine Messung am Größenlimit, bei extremen Bildabmessungen oder unter Speicherdruck.
- **Datenschutz.** Browser-Spracherkennung kann externe Dienste nutzen. Keine Mikrofon- oder Kameraaktivierung im Test. Fachliche Freigabefelder sind keine authentifizierte Signatur. Im geprüften App-Code werden dynamische Texte über DOM-Text oder Feldwerte gesetzt. Das Karten-HTML nutzt intern erzeugte Nummern. Keine Aussage über produktive HTTP-Header, Hostingrechte oder aktuelle externe Schwachstellenmeldungen. Der Bundle-Hash belegt nur Übereinstimmung mit der lokalen Referenz.
- **Freigabeprüfung offen.** Reale iOS-/Android-Geräte, Safari, Firefox, native Druckdialoge, Drucker, Microsoft Word, Office-Seitenumbrüche, tatsächliche Kamerabilder, Sprache und Barrierefreiheit mit Screenreader fehlen. Breitenmessung und Textextraktion schließen visuelle Überlagerungen nicht aus. Keine vollständige Interaktionsmatrix aller Editorwerkzeuge. Node 22, externe CI, Cloudflare und GitHub Pages wurden nicht ausgeführt. Vor Freigabe auf Zielgeräten mehrseitige Dokumente einschließlich Hochformat, Freigabezeile, Seitenfeldern und Bildmarkierungen visuell vergleichen.
