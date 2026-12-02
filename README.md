# DEDAK2 – Arbeitsanweisungs-App

Mobile deutschsprachige Web-App zur Erstellung bebilderter Arbeitsanweisungen. Mit DIN-A4-Vorschau, Bildmarkierungen, nativem Word-Export und lokaler Entwurfssicherung. Die laufende V3.3 ist freigegeben; V3.4 ist bis zur Abnahme der Kandidat für Stabilität und Sicherheit.

- Produktion: https://arbeitsanweisung.dedak2.workers.dev/
- Quellcode: https://github.com/Aziz-131089/Arbeitsanweisung_App
- Entwicklungsprozess: Branch → automatisierte Tests → Cloudflare-Vorschau → fachliche Abnahme → Pull Request in `main`.

## 1. Entwicklungsstruktur

| Datei / Ordner | Aufgabe |
|---|---|
| `src/index.html` / `src/styles.css` | Oberfläche, responsive Darstellung und DIN-A4-Layout |
| `src/config.js` / `src/state.js` | Layout, Speicherschlüssel, Standarddaten und Normalisierung |
| `src/verteiler.js` / `src/form.js` | Verteilerauswahl, Formulardaten und Status |
| `src/storage.js` | Speicherung, Tab-Konfliktschutz, Migration und Rückfallsicherung |
| `src/steps.js` / `src/bildeditor.js` | Arbeitsschritte, Fotos, Markierungen, Zoom, Rückgängig |
| `src/speech.js` | Optionale Spracheingabe |
| `src/document-model.js` | Gemeinsames Dokumentmodell, Maße und Vollständigkeitsprüfung |
| `src/preview.js` / `src/word.js` | A4-Vorschau und native Word-Generierung |
| `src/export.js` / `src/app.js` | Export, Druck, JSON-Sicherung und UI-Steuerung |
| `assets/` / `vendor/` | Logo sowie unveränderte Word-Bibliothek docx 9.6.1 inkl. Lizenz |
| `scripts/` / `tests/` | Reproduzierbarer Build, Sicherheitsheader und Regressionstests |
| `.github/workflows/ci.yml` | GitHub Actions, Node 22 und 24, nur Tests |
| `wrangler.jsonc` | Cloudflare-Worker, statische Ausgabe aus `dist/` und Vorschau |
| `package.json` / `CHANGELOG.md` | App-Version und Änderungshistorie |

Die fachlich getrennten JS-Dateien teilen den bisherigen Anwendungskontext. Der Build fügt sie in definierter Reihenfolge zu einem klassischen Skript zusammen. Keine zusätzliche UI-Bibliothek oder Laufzeit-API erforderlich.

## 2. Bauen und prüfen

Node.js >=22. Die erprobte Word-Bibliothek ist im Repository enthalten; keine externen npm-Pakete für den Build.

```sh
npm ci --ignore-scripts
npm run build
npm test
```

Der Build generiert `index.html` und `vorschau.html` in `dist/` und im Stammverzeichnis für die bisherige Pages-Kompatibilität. `dist/_headers` enthält die Cloudflare-Sicherheitsheader mit zwei SHA-256-Skripthashes. Stammdateien ausschließlich aus den Quellen generieren und mitcommitten. `dist/` ist nicht versioniert. Die historischen V3.2/V3.3-Paritätsdaten sind in Git erhalten; der einmalige Paritätsbefehl ist nur für V3.3 bestimmt und nicht mehr Teil der V3.4-Abnahme.

## 3. Hosting und Veröffentlichung

| Cloudflare – Builds | Produktion | Vorschau |
|---|---|---|
| Branch | `main` | Entwicklungsbranch |
| Build-Befehl | `npm run build` | `npm run build` |
| Bereitstellungsbefehl | `npx wrangler deploy` | `npx wrangler preview` |
| Stammverzeichnis | `/` | `/` |
| Statische Assets | `./dist` | `./dist` |

Vor jeder Freigabe einen Entwicklungsbranch vom aktuellen `main` anlegen. Nur Quellen ändern, `package.json` und `package-lock.json` konsistent halten, Build durchführen und Tests prüfen. Bei grünen CI-Checks die Cloudflare-Vorschau mit fiktiven Daten abnehmen. Erst nach fachlicher Freigabe in `main` zusammenführen; Cloudflare baut automatisch neu. Produktionsadresse und Version nach dem Deployment prüfen. Rollback durch Rücknahme des freigegebenen Commits oder bekannte Cloudflare-Version; Browserdaten werden dabei nicht zurückgerollt.

Die alte GitHub-Pages-Adresse bleibt eine separate öffentliche Kopie, bis sie ausdrücklich abgeschaltet wird. Die Cloudflare-Header gelten nur auf Cloudflare. Repository-Sichtbarkeit, Zugriffsschutz (Cloudflare Access), Branch-Schutz und firmenbezogene Konfiguration werden separat abgestimmt. Keine betrieblichen Entwürfe, Zugangsdaten oder API-Schlüssel committen.

## 4. Lokale Daten und Freigabe

- Es gibt weiterhin genau einen aktiven Entwurf pro Browser und Webadresse. `localStorage` ist primär, IndexedDB dient als Fallback. Datenformatversion 3 und die bisherigen Speicherschlüssel bleiben erhalten. Die Test- und Produktivadresse speichern getrennt.
- Ein aktueller Browser hält über Web Locks eine exklusive Bearbeitungssperre. Andere Tabs sind bis zum Schließen des Bearbeitungstabs und Neuladen gesperrt. In Browsern ohne Web Locks greifen Revisionsprüfung und Speicherbenachrichtigungen als zusätzlicher Schutz; dort nur einen Tab verwenden. Vor einem Versionswechsel alte App-Tabs schließen und wichtige Entwürfe als JSON sichern.
- Vor „Neue AA“, JSON-Import oder Übernahme einer älteren AA wird der bisherige Entwurf in einem separaten, lokalen Rückfallsicherungsspeicher gesichert. Schlägt die Sicherung fehl, wird der Wechsel abgebrochen. Die letzte Rückfallsicherung kann in „Entwurf verwalten“ heruntergeladen und über „Entwurf laden“ wieder importiert werden. Sie ist kein dauerhaftes Archiv; die nächste erfolgreiche Ersetzung aktualisiert diesen Sicherungspunkt. Wichtige AA zusätzlich außerhalb des Browsers sichern.
- Vor Druck/Word wird die Vollständigkeit geprüft. Entwürfe bleiben exportierbar, sofern Nummer, Titel und mindestens ein Schritt vorhanden sind. Fehlende Pflichtangaben führen nach Bestätigung zu einer klaren Entwurfskennzeichnung auf jeder Seite, auch im Word-Export; Bilder sind optional. Freigabedaten sind manuell zu erfassen und ersetzen keine fachliche Prüfung durch berechtigte Personen. Das Dokumentenmanagement bleibt die freigabeführende Stelle.
- Fotos und Entwürfe werden von der App nicht an GitHub oder Cloudflare hochgeladen. Die optionale Browser-Spracheingabe kann Dienste des Browseranbieters verwenden. Browserdaten können gelöscht werden oder bei einem Gerätewechsel fehlen. Keine vertraulichen Daten allein im Browser aufbewahren.

## 5. Abnahmecheckliste V3.4

- [ ] GitHub CI: Node 22 und 24 grün, Build reproduzierbar.
- [ ] V3.3-JSON mit Fotos/Markierungen in V3.4 importieren, Identität der Inhalte prüfen.
- [ ] Im ersten Tab bearbeiten; zweiten Tab derselben Vorschau öffnen – Bearbeitung gesperrt, JSON-Sicherung verfügbar. Ersten Tab schließen, neu laden und weiterbearbeiten.
- [ ] Neue AA beginnen; Rückfallsicherung herunterladen und wieder importieren.
- [ ] Unvollständigen Entwurf als Word und Druck ausgeben: Abbrechen möglich, Entwurfskennzeichnung auf jeder Seite sichtbar, Datei mit `_ENTWURF`.
- [ ] Vollständige Muster-AA: keine Entwurfskennzeichnung, bisheriges Kopf-/Fußlayout, Hochformatbilder und Seitenzahlen korrekt.
- [ ] Browser schließen und erneut öffnen: letzter Entwurf wieder vorhanden.
- [ ] Vorschau mit CSP-Headern prüfen (Bildladen, Markierungen, Word-Download, optional Spracheingabe).
- [ ] Nach fachlicher Freigabe Produktivdeployment verifizieren.
