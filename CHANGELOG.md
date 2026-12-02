# Änderungshistorie

## V3.5.0 – Optionale KI-Textassistenz (Kandidat, Anbindung deaktiviert)

- KI-Textoptimierung je Tätigkeit und übergreifendem bzw. schrittspezifischem Sicherheitshinweis. Vergleich mit Original, bearbeitbarer Vorschlag, optionale Übernahme und Abbruch ohne Änderung.
- Bestätigte Stichpunkte werden formuliert; fachliche, numerische und sicherheitsbezogene Angaben dürfen nicht erfunden oder verändert werden. Änderungen numerischer Ausdrücke führen zur Zurückweisung; veränderte Vorschläge setzen vorhandene Freigabedaten zurück.
- Geschützter Worker-Endpunkt für die OpenAI Responses API, ohne Schlüssel im Browser. Maximal 3000 Zeichen, nur ausgewählter Text nach ausdrücklichem Klick, kein Chatverlauf. Standardmäßig deaktiviert und nur mit gültigem Access-Token, Rate-Limiting-Binding und serverseitigem Secret nutzbar.
- Tests für deaktivierte KI, Signatur-/Zielgruppenprüfung, API-Payload, Fehler, Texteingabe und Übernahme. Echte Modellanfrage, betriebliche Datenfreigabe und Zugangs-/Kostenkonfiguration sind gesonderte Abnahmeschritte.
- Unterstützt auch den Cloudflare Secrets Store: serverseitiger Abruf je berechtigter Anfrage nach Rate-Limit-Prüfung; fehlende oder leere Secrets führen zu einem sicheren Abbruch. Diagnose ohne Text- oder Schlüsselwerte.

## V3.4.0 – Stabilität und Sicherheit (Kandidat)

- Exklusive Bearbeitung pro Browser-Origin über Web Locks; bei einem zweiten Fenster sichtbarer Sicherungsmodus. Revisionsprüfung und Speicherbenachrichtigungen ergänzen den Schutz bei älteren Browsern und Alt-Tabs.
- Automatische lokale Rückfallsicherung vor neuer AA, JSON-Import und Übernahme älterer Entwürfe. Abbruch ohne Überschreiben bei fehlendem Speicherplatz; sichtbaren alten Entwurf bei fehlgeschlagenem Wechsel behalten.
- Gemeinsame Vollständigkeitsprüfung für Vorschau, Word und Druck. Unvollständige Dokumente nach Bestätigung als Entwurf mit Kennzeichnung in allen Kopfzeilen und Dateinamen ausgeben. Das ersetzt keine fachliche Freigabe.
- Reproduzierbare Cloudflare-Sicherheitsheader mit Hashes der eingebetteten Skripte. Lokale Bildbearbeitung und optionale Spracheingabe weiterhin vorgesehen.
- Zusätzliche Regressionstests. Bestehende Entwürfe, Speicherschlüssel, Bilddaten und das Layout vollständiger Dokumente bleiben kompatibel.
- Zugriffsschutz, Repository-Sichtbarkeit und Produktionsfreigabe sind separate Maßnahmen; dieser Kandidat verändert keine Produktiveinstellungen.

## V3.3.0 – Strukturmigration (Freigegeben am 25.11.2026)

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
