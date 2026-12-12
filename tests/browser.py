"""Run from repository root with python tests/browser.py."""
import json
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path
from xml.etree import ElementTree

from playwright.sync_api import sync_playwright, expect


class Editor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.runtime = sync_playwright().start()
        cls.browser = cls.runtime.chromium.launch(executable_path="/usr/bin/chromium")
        cls.addClassCleanup(cls.runtime.stop)
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        context = self.browser.new_context(viewport={"width": 360, "height": 780},
                                          is_mobile=True, has_touch=True)
        self.addCleanup(context.close)
        p = self.p = context.new_page()
        self.errors = []
        p.on("pageerror", lambda error: self.errors.append(str(error)))
        context.route("**/*", lambda route: route.fulfill(path="index.html")
                if route.request.url == "https://app.test/index.html" else route.abort())
        p.goto("https://app.test/index.html")
        expect(p.locator("#saveBtn")).to_be_enabled()
        self.field = p.locator('[id^="taetigkeit-"]').first

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def second_editor(self):
        second = self.p.context.new_page()
        second.on("pageerror", lambda error: self.errors.append(str(error)))
        second.goto(self.p.url)
        expect(second.locator("#saveBtn")).to_be_enabled()
        return second

    def test_other_tab(self):
        self.field.fill("Ausgangsstand")
        other = self.second_editor()
        self.field.fill("Neuer Stand")
        expect(other.locator("#draftConflict")).to_be_visible(timeout=2000)
        expect(other.locator("#saveBtn")).to_be_disabled()
        other.set_viewport_size({"width": 320, "height": 730})
        self.assertEqual(other.evaluate("document.documentElement.scrollWidth"), 320)
        other.locator('[id^="taetigkeit-"]').first.fill("Abweichende Fassung")
        other.evaluate("flushPendingDraft()")
        with other.expect_download() as download:
            other.click("#conflictBackup")
        copy = json.loads(download.value.path().read_text())
        self.assertEqual(copy["schritte"][0]["taetigkeit"], "Abweichende Fassung")
        self.p.reload()
        expect(self.field).to_have_value("Neuer Stand")

    def test_changed_during_save(self):
        # Write without a storage event, as happens with a suspended tab.
        self.field.fill("Ausgangsstand")
        self.p.evaluate("""() => {
            const saved = readLocal(STORAGE_KEY);
            saved.docTitel = 'Anderer Stand';
            localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
        }""")
        self.field.fill("Änderung")
        expect(self.p.locator("#draftConflict")).to_be_visible(timeout=2000)
        self.assertEqual(self.p.evaluate("readLocal(STORAGE_KEY).docTitel"), "Anderer Stand")

    def test_other_tab_indexeddb(self):
        self.field.fill("Ausgangsstand")
        other = self.second_editor()
        self.p.evaluate("() => { Storage.prototype.setItem = () => { throw Error('quota') } }")
        self.field.fill("Neuer Bildspeicher")
        expect(self.p.locator("#speicherStatus")).to_contain_text("großer Bildspeicher")
        expect(other.locator("#draftConflict")).to_be_visible(timeout=2000)
        other.locator('[id^="taetigkeit-"]').first.fill("Veraltet")
        other.evaluate("flushPendingDraft()")
        self.p.reload()
        expect(self.field).to_have_value("Neuer Bildspeicher")

    def test_indexeddb_transaction_without_broadcast(self):
        # Without inter-tab messaging, serialised IndexedDB transactions
        # must still compare the committed revision before writing.
        self.p.context.add_init_script("""
            window.BroadcastChannel = undefined;
            Storage.prototype.setItem = () => { throw Error('quota') };
        """)
        self.p.reload()
        expect(self.p.locator("#saveBtn")).to_be_enabled()
        other = self.second_editor()
        self.field.fill("Neue Datenbankfassung")
        expect(self.p.locator("#speicherStatus")).to_contain_text("großer Bildspeicher")
        other.locator('[id^="taetigkeit-"]').first.fill("Veraltete Datenbankfassung")
        expect(other.locator("#draftConflict")).to_be_visible(timeout=2000)
        self.p.reload()
        expect(self.field).to_have_value("Neue Datenbankfassung")

    def test_mobile(self):
        p = self.p
        p.click("#kopfSummary")
        p.fill("#docNr", "A"*60)
        p.fill("#docArbeitsplatz", "B"*180)
        for width in (320, 390, 768, 1280):
            with self.subTest(width=width):
                p.set_viewport_size({"width": width, "height": 820})
                self.assertEqual(p.evaluate("document.documentElement.scrollWidth"), width)

    def test_storage(self):
        p = self.p
        self.field.fill("lokal")
        p.reload()
        expect(self.field).to_have_value("lokal")
        p.evaluate("() => { Storage.prototype.setItem = () => { throw new Error('quota') } }")
        self.field.fill("Fallback")
        p.click("#saveBtn")
        expect(p.locator("#speicherStatus")).to_contain_text("großer Bildspeicher")
        p.reload()
        expect(self.field).to_have_value("Fallback")

    def test_import_quota(self):
        p = self.p
        self.field.fill("Vorher")
        p.evaluate("() => { db.close(); db=null; Storage.prototype.setItem=()=>{throw Error('quota')} }")
        p.on("dialog", lambda dialog: dialog.accept())
        draft = {"version":3, "schritte":[{"taetigkeit":"Anderer Entwurf"}]}
        p.set_input_files("#restoreFile", {"name":"neu.json","mimeType":"application/json",
                                           "buffer":json.dumps(draft).encode()})
        expect(p.locator("#speicherStatus")).to_contain_text("vorherige Entwurf")
        expect(self.field).to_have_value("Vorher")
        p.reload()
        expect(self.field).to_have_value("Vorher")

    def test_import(self):
        p = self.p
        self.field.fill("Original")
        p.on("dialog", lambda dialog: dialog.accept())
        data = {"version": 3, "schritte": [{"bildDataUrl": "data:image/png;base64,AAAA"}]}
        p.set_input_files("#restoreFile", {"name": "bild.json", "mimeType": "application/json",
                                           "buffer": json.dumps(data).encode()})
        expect(p.locator("#saveBtn")).to_be_enabled()
        self.assertEqual(self.field.input_value(), "Original")
        p.reload()
        expect(self.field).to_have_value("Original")

    def test_corrupt_storage(self):
        p = self.p
        key = "arbeitsanweisung_v3_entwurf"
        p.evaluate("key => localStorage.setItem(key, 'null')", key)
        p.reload()
        expect(p.locator("#speicherStatus")).to_contain_text("nicht geladen")
        self.field.fill("Ersatz")
        p.click("#saveBtn")
        self.assertEqual(p.evaluate("key => localStorage.getItem(key)", key), "null")

    def test_backup(self):
        p = self.p
        self.field.fill("Markierung")
        p.set_input_files('[id^="datei-"]', "assets/logo-esw.png")
        p.locator(".edit-photo").click(timeout=4000)
        p.locator(".tool-number").tap()
        p.locator("canvas").tap()
        p.click(".draft-tools summary")
        with p.expect_download() as download:
            p.click("#backupBtn")
        path = download.value.path()
        data = json.loads(path.read_text())
        self.assertEqual(data["schritte"][0]["formen"][0]["nummer"], 1)
        p.on("dialog", lambda dialog: dialog.accept())
        p.click("#resetBtn")
        expect(self.field).to_have_value("")
        p.set_input_files("#restoreFile", str(path))
        expect(self.field).to_have_value("Markierung")
        expect(p.locator("#saveBtn")).to_be_enabled()
        p.reload()
        expect(self.field).to_have_value("Markierung")
        self.assertEqual(p.evaluate("collectStand().schritte[0].formen[0].nummer"), 1)

    def test_validation(self):
        p = self.p
        p.click("#wordBtn")
        expect(p.locator("#speicherStatus")).to_contain_text("mindestens einen")
        self.field.fill("Prüfen")
        p.click("#kopfSummary")
        p.fill("#docNr", "")
        p.click("#printBtn")
        expect(p.locator("#speicherStatus")).to_contain_text("Dokumenten-Nr.")

    def prepare(self):
        p = self.p
        self.field.fill("Prüftext & Montage <Teil>")
        p.set_input_files('[id^="datei-"]', "assets/logo-esw.png")
        p.click("#addStepBtn")
        p.locator('[id^="taetigkeit-"]').last.fill("Endkontrolle")

    def test_word(self):
        self.prepare()
        self.field.evaluate(r"""el => { el.value += "\u0001😀"; el.dispatchEvent(new Event("input")) }""")
        with self.p.expect_download(timeout=6000) as download:
            self.p.click("#wordBtn")
        with zipfile.ZipFile(download.value.path()) as archive:
            for name in archive.namelist():
                if name.endswith((".xml", ".rels")):
                    ElementTree.fromstring(archive.read(name))
            body = ElementTree.fromstring(archive.read("word/document.xml"))
            self.assertIn("Prüftext & Montage <Teil>", "".join(body.itertext()))
            self.assertTrue(body.findall(".//{*}drawing"))
            self.assertIn("Endkontrolle", "".join(body.itertext()))

    def test_pdf(self):
        self.prepare()
        p = self.p
        p.locator('[id^="taetigkeit-"]').last.fill("Endkontrolle\nZeile zwei\nZeile drei\nZeile vier")
        for _ in range(14):
            p.locator(".duplicate-step:visible").click()
        p.evaluate("() => { window.print = () => { window.printCalled = true } }")
        p.click("#printBtn")
        p.wait_for_function("window.printCalled", timeout=6000)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "druck.pdf"
            p.pdf(path=path, prefer_css_page_size=True)
            content = subprocess.check_output(["pdftotext", str(path), "-"], text=True)
            self.assertIn("Prüftext", content)
            self.assertIn("Endkontrolle", content)
            self.assertNotIn("Bildgröße", content)
            self.assertGreater(content.count("\f"), 1)
            self.assertEqual(content.count("Endkontrolle"), 15)
            self.assertEqual(content.count("\f"), p.locator("#previewSheets .aa-sheet").count())


if __name__ == "__main__":
    unittest.main(verbosity=2)
