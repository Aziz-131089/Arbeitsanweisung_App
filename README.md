# DEDAK2 – Arbeitsanweisungs-App

Mobile deutschsprachige Web-App zur Erstellung bebilderter Arbeitsanweisungen. Mit DIN-A4-Vorschau, Bildmarkierungen, nativem Word-Export und lokaler Entwurfssicherung. V3.5 ergänzt V3.4 um eine optionale, zunächst deaktivierte KI-Textassistenz. Produktivfreigabe und KI-Aktivierung erfolgen separat.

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
| `src/ai.js` / `worker/index.js` | Optionale KI-Textassistenz, geschützte serverseitige API |
| `src/document-model.js` | Gemeinsames Dokumentmodell, Maße und Vollständigkeitsprüfung |
| `src/preview.js` / `src/word.js` | A4-Vorschau und native Word-Generierung |
| `src/export.js` / `src/app.js` | Export, Druck, JSON-Sicherung und UI-Steuerung |
| `assets/` / `vendor/` | Logo sowie unveränderte Word-Bibliothek docx 9.6.1 inkl. Lizenz |
| `scripts/` / `tests/` | Reproduzierbarer Build, Sicherheitsheader und Regressionstests |
| `.github/workflows/ci.yml` | GitHub Actions, Node 22 und 24, nur Tests |
| `wrangler.jsonc` | Cloudflare-Worker, statische Ausgabe aus `dist/`, abgeschaltete KI und Vorschau |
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
- Fotos und vollständige Entwürfe werden von der App nicht an GitHub oder Cloudflare hochgeladen. Die optionale Browser-Spracheingabe kann Dienste des Browseranbieters verwenden. Bei aktivierter KI wird ausschließlich der ausgewählte Text nach ausdrücklichem Klick über Cloudflare an OpenAI übermittelt. Browserdaten können gelöscht werden oder bei einem Gerätewechsel fehlen. Keine vertraulichen Daten allein im Browser aufbewahren.

## 5. Optionale KI-Textassistenz V3.5

- Je Tätigkeit, übergreifender PSA und optionaler schrittspezifischer Sicherheit: „KI-Text optimieren“ öffnet den Vergleich. Vor „Vorschlag erstellen“ wird kein Entwurfstext gesendet. Übernehmen ist eine eigene Entscheidung; Abbrechen oder Fehler lassen den Originaltext unverändert. Übernahme eines geänderten Vorschlags leert vorhandene Freigabedaten und löst die normale lokale Speicherung aus.
- Die KI formuliert bestätigte Stichpunkte oder diktierte Inhalte um; sie erzeugt keine neuen fachlichen oder sicherheitsbezogenen Anweisungen. Der Worker verwirft Vorschläge mit geänderten numerischen Ausdrücken. Das kann auch harmlose Zahlenformatänderungen zurückweisen. Die Prüfung deckt nicht alle möglichen Sinnänderungen ab; fachliche Prüfung bleibt erforderlich.
- Der Worker übermittelt nur `kind` und `text` (max. 3000 Zeichen, keine Bilder, Namen aus Metadaten oder sonstige Dokumentfelder). API-Aufruf: OpenAI Responses, Modell `gpt-6-luna`, `store:false`, Antwortlimit 1000 Tokens. Keine Protokollierung von Original- oder Antworttexten durch die App. `store:false` schließt allgemeine API-Sicherheitsprotokolle nicht aus. Datenschutz und betriebliche Freigabe vor Nutzung realer Daten klären.
- **Die mitgelieferte Konfiguration schaltet KI sowohl in Produktion als auch Vorschau aus.** Ohne vollständige Aktivierung bleibt der Editor einschließlich Word, Druck, Spracheingabe und lokaler Sicherung funktionsfähig. GitHub Pages bietet keine serverseitige KI-Funktion.

### Aktivierung in der geschützten Testumgebung (separater Schritt)

1. Eigenes OpenAI-API-Projekt `DEDAK2-AA` mit dem zulässigen Modell, einem geringen Projekt-Kostenlimit und dessen tatsächlicher Durchsetzung einrichten. Separaten Testschlüssel erstellen. Kostenlimits können zeitverzögert durchgesetzt werden.
2. Geschützte Cloudflare-Access-Anwendung für die konkrete Testadresse mit einer ausdrücklichen Benutzer-Allowlist einrichten. `ACCESS_TEAM` (Teamname ohne Domain) und `ACCESS_AUD` (AUD-Tag genau dieser Access-Anwendung) als nicht sensible Worker-Konfiguration vorsehen. Keine globale oder öffentliche Bypass-Regel. Worker prüft die signierte Anwendungs-JWT selbst anhand des Access-Zertifikats, ihrer Zielgruppe und Gültigkeit.
3. Secret `OPENAI_API_KEY` **nur** im konkreten geschützten Worker/Preview hinterlegen. Alternativ einen eigenen Secrets-Store-Eintrag für die Testumgebung (Scope `workers`) erstellen und ausschließlich an diesen Preview als `OPENAI_API_KEY` vom Typ `secrets_store_secret` binden. Der Worker unterstützt sowohl direkte Worker-Secrets als auch den asynchronen Secrets-Store-Zugriff. Nicht im Chat, GitHub, Browsercode, Kommandozeilenargument oder öffentlichen Variablen speichern. Keine Produktionscredentials in der Vorschau verwenden. Nach jedem neuen Preview-Build die isolierten Bindings und den Aktivierungszustand kontrollieren; das Repository bleibt standardmäßig deaktiviert.
4. Eine eigens für diese Umgebung reservierte Cloudflare Rate Limiting Binding `AI_RATE_LIMIT` einrichten (`simple.limit: 10`, `simple.period: 60`, eindeutige `namespace_id`). Deren Werte gelten pro Cloudflare-Standort; sie ersetzen kein hartes Kostenlimit. Vor Aktivierung prüfen, ob das Binding für den gewählten Preview-Typ unterstützt wird. Bei nicht unterstützter Isolation einen separaten geschützten Test-Worker verwenden. Erst nach gültiger Access-Konfiguration, Secret, Rate Limiter und Kostenlimit `AI_ENABLED` für die konkrete Umgebung auf `true` setzen. Das Backend verweigert Anfragen, falls auch nur eine Voraussetzung fehlt.
5. Teste mit fiktiven Texten: Anmeldung, Vorschlag/Abbruch, korrigierte Zahlen, PSA, Rate Limit, falsche/fehlende Identität, API-Ausfall. Kein Produktivdeployment oder KI-Aktivierung ohne fachliche und betriebliche Freigabe. Produktion später mit eigener Zugangskontrolle, eigener Konfiguration und einem getrennten Schlüssel einrichten.

Weiterführend: [OpenAI-Datenkontrollen](https://developers.openai.com/api/docs/guides/your-data), [Worker-Secrets](https://developers.cloudflare.com/workers/configuration/secrets/), [Access-JWT-Verifikation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/), [Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/).

## 6. Abnahmecheckliste V3.4 / V3.5

- [ ] GitHub CI: Node 22 und 24 grün, Build reproduzierbar.
- [ ] V3.3-JSON mit Fotos/Markierungen in V3.4 importieren, Identität der Inhalte prüfen.
- [ ] Im ersten Tab bearbeiten; zweiten Tab derselben Vorschau öffnen – Bearbeitung gesperrt, JSON-Sicherung verfügbar. Ersten Tab schließen, neu laden und weiterbearbeiten.
- [ ] Neue AA beginnen; Rückfallsicherung herunterladen und wieder importieren.
- [ ] Unvollständigen Entwurf als Word und Druck ausgeben: Abbrechen möglich, Entwurfskennzeichnung auf jeder Seite sichtbar, Datei mit `_ENTWURF`.
- [ ] Vollständige Muster-AA: keine Entwurfskennzeichnung, bisheriges Kopf-/Fußlayout, Hochformatbilder und Seitenzahlen korrekt.
- [ ] Browser schließen und erneut öffnen: letzter Entwurf wieder vorhanden.
- [ ] Vorschau mit CSP-Headern prüfen (Bildladen, Markierungen, Word-Download, optional Spracheingabe).
- [ ] KI-Dialog in jedem Textfeld: ohne aktivierte Verbindung keine Übermittlung. In geschützter Testumgebung anschließend echte Vorschlagsqualität, Abbruch, Übernahme, Freigabe-Rücksetzung kontrollieren.
- [ ] Nach fachlicher Freigabe Produktivdeployment verifizieren.
