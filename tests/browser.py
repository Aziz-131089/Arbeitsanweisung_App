"""Run from repository root with python tests/browser.py."""
import base64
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
        self.errors = []
        self.p = self.isolated_page()
        self.field = self.p.locator('[id^="taetigkeit-"]').first

    def isolated_page(self):
        context = self.browser.new_context(viewport={"width": 360, "height": 780},
                                           is_mobile=True, has_touch=True, service_workers="block")
        self.addCleanup(context.close)
        p = context.new_page()
        p.on("pageerror", lambda error: self.errors.append(str(error)))
        # Fail on network attempts, even if an aborted request would otherwise
        # be silently ignored. Never copy request URLs or payloads into logs.
        def local_only(route):
            request = route.request
            if (request.method == "GET" and request.is_navigation_request()
                    and request.url == "https://app.test/index.html"):
                return route.fulfill(path="index.html")
            self.errors.append(f"Unerwartete Anfrage ({request.method} {request.resource_type})")
            route.abort()

        def block_socket(socket):
            self.errors.append("Unerwartete WebSocket-Verbindung")
            socket.close()

        context.route("**/*", local_only)
        context.route_web_socket("**/*", block_socket)
        p.goto("https://app.test/index.html")
        expect(p.locator("#saveBtn")).to_be_enabled()
        return p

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

    def test_large_draft(self):
        p = self.p
        result = p.evaluate("""async () => {
            const canvas = document.createElement('canvas');
            canvas.width = 800; canvas.height = 600;
            const ctx = canvas.getContext('2d');
            const pixels = ctx.createImageData(800,600);
            let seed = 975;
            for (let i=0;i<pixels.data.length;i++) {
              seed = (Math.imul(seed,1664525)+1013904223)>>>0;
              pixels.data[i] = (i%4===3) ? 255 : seed>>>24;
            }
            ctx.putImageData(pixels,0,0);
            const draft = defaultStand(true);
            draft.schritte = Array.from({length:20},(_,i)=>{
              ctx.fillText(String(i),20,20);
              return {...emptyStep(),taetigkeit:'Bild '+i,
                      bildDataUrl:canvas.toDataURL('image/jpeg',.82),
                      formen:[{typ:'nummer',cx:80,cy:100,r:18,nummer:i+1}]};
            });
            let tries=0;
            const write = Storage.prototype.setItem;
            Storage.prototype.setItem = function(...args) {
              tries++;
              return write.apply(this,args);
            };
            await adoptDraft(draft,'Import');
            const field = document.querySelector('[id^="taetigkeit-"]');
            const start = performance.now();
            for(let i=1;i<=200;i++){
              field.value='Fassung '+i;
              field.dispatchEvent(new Event('input'));
              if(i%50===0)flushPendingDraft();
            }
            return {size:JSON.stringify(draft).length,tries,ms:performance.now()-start};
        }""")
        print('Bildlast',result,flush=True)
        self.assertGreater(result["size"], 5*1024*1024)
        p.wait_for_function("!dirty && !savingSeq && storageMode==='indexedDB'")
        p.reload()
        expect(self.field).to_have_value("Fassung 200")
        p.wait_for_function("Object.values(bildStatus).filter(st=>st.bild).length===20")
        self.assertEqual(p.evaluate("collectStand().schritte[19].formen[0].nummer"),20)
        self.assertLessEqual(result["tries"],1)
        p.once("dialog", lambda dialog: dialog.accept())
        p.click("#resetBtn")
        expect(self.field).to_have_value("")
        self.assertEqual(p.evaluate("storageMode"),"localStorage")
        p.reload()
        expect(self.field).to_have_value("")

    def test_serialized_simultaneous_writes(self):
        p = self.p
        self.field.fill("Ausgangsstand")
        other = self.second_editor()
        for tab in (p, other):
            tab.wait_for_function("sharedDraft", timeout=2500)
        # Hold a real browser lock until both writers have queued their edits.
        p.evaluate("""() => new Promise(ready => {
          navigator.locks.request(STORAGE_KEY,()=>new Promise(release=>{
            window.releaseDraftLock=release;
            ready();
          }));
        })""")
        self.field.fill("Erster Tab")
        p.wait_for_function("async () => (await navigator.locks.query()).pending.length===1")
        other.locator('[id^="taetigkeit-"]').first.fill("Zweiter Tab")
        p.wait_for_function("async () => (await navigator.locks.query()).pending.length===2")
        self.assertEqual(p.evaluate("readLocal(STORAGE_KEY).schritte[0].taetigkeit"),"Ausgangsstand")
        p.evaluate("releaseDraftLock()")
        expect(other.locator("#draftConflict")).to_be_visible(timeout=2500)
        expect(other.locator('[id^="taetigkeit-"]').first).to_have_value("Zweiter Tab")
        p.wait_for_function("!dirty && !savingSeq")
        self.assertEqual(p.evaluate("readLocal(STORAGE_KEY).schritte[0].taetigkeit"),"Erster Tab")

    def upload_jpeg(self, width, height):
        p = self.p
        encoded = p.evaluate("""([width,height]) => {
            const c = document.createElement('canvas');
            c.width = width; c.height = height;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#ececec'; ctx.fillRect(0,0,width,height);
            ctx.fillStyle = '#246'; ctx.fillRect(width/3,height/3,width/3,height/3);
            return c.toDataURL('image/jpeg',.9).split(',')[1];
        }""", [width, height])
        card = p.locator('.step-open')
        card.locator('[id^="datei-"]').set_input_files({
            'name': 'test.jpg', 'mimeType': 'image/jpeg', 'buffer': base64.b64decode(encoded)})
        expect(card.locator('.edit-photo')).to_be_enabled()
        card.locator('.step-image-preview').press('Enter')
        expect(card.locator('.edit-photo')).to_have_attribute('aria-expanded', 'true')

    def touch_drag(self, dx, dy, cancel=False):
        p = self.p
        canvas = p.locator('canvas:visible')
        canvas.evaluate("el=>el.scrollIntoView({block:'center'})")
        box = canvas.bounding_box()
        x, y = box['x']+box['width']/2, box['y']+box['height']/2
        session = p.context.new_cdp_session(p)
        try:
            def touch(event, points):
                session.send('Input.dispatchTouchEvent', {'type':event, 'touchPoints':points})
            touch('touchStart',[{'x':x,'y':y}])
            # Simulate dragging and holding before lift-off. An instantaneous
            # swipe in Chromium can suppress the click from the following tap.
            for i in range(1,5):
                p.wait_for_timeout(70)
                touch('touchMove',[{'x':x+dx*i/4,'y':y+dy*i/4}])
            p.wait_for_timeout(160)
            if cancel:
                # A pending save can finish during a touch gesture.
                p.evaluate("speichernLokal(true)")
            touch('touchCancel' if cancel else 'touchEnd',[])
        finally:
            session.detach()

    def test_number_drag(self):
        p = self.p
        self.upload_jpeg(600,800)
        p.locator('.tool-number').tap()
        p.locator('canvas').tap()
        before = p.evaluate("collectStand().schritte[0].formen[0]")
        self.touch_drag(36,12)
        after = p.evaluate("collectStand().schritte[0].formen[0]")
        self.assertGreater(after['cx'],before['cx']+30)
        self.assertEqual(after['r'],before['r'])
        p.locator('.undo-mark').tap()
        self.assertEqual(p.evaluate("collectStand().schritte[0].formen[0]"),before)

    def test_interrupted_touch(self):
        p = self.p
        self.upload_jpeg(800,600)
        self.touch_drag(50,20,cancel=True)
        self.assertEqual(p.evaluate("collectStand().schritte[0].formen"),[])
        p.reload()
        expect(p.locator('.edit-photo')).to_be_enabled()
        self.assertEqual(p.evaluate("collectStand().schritte[0].formen"),[])

    def test_mobile_step_cycle(self):
        p = self.p
        self.field.fill("Hochformat")
        self.upload_jpeg(600,800)
        p.locator('.tool-number').tap()
        p.locator('canvas').tap()
        zoom=p.locator('input[type="range"]:visible')
        zoom.press('PageUp')
        self.assertGreater(float(zoom.input_value()),1)
        p.locator('.tool-pan').tap()
        self.touch_drag(20,12)
        original = p.evaluate("collectStand().schritte[0]")
        self.assertGreater(original['view']['x'],0)
        p.set_viewport_size({'width':780,'height':360})
        self.assertEqual(p.evaluate("document.documentElement.scrollWidth"),780)
        p.locator('#stepNextBtn').press('Enter')
        expect(p.locator('.step-open .step-toggle')).to_be_focused(timeout=1200)
        p.locator('.step-open [id^="taetigkeit-"]').fill("Querformat")
        self.upload_jpeg(800,600)
        p.locator('.step-open .tool-arrow').press('Space')
        self.touch_drag(38,10)
        p.set_viewport_size({'width':360,'height':780})
        p.locator('.step-open .move-up').tap()
        expect(p.locator('.step-open .move-up')).to_be_disabled()
        saved = p.evaluate('saveSeq')
        p.locator('#saveBtn').tap()
        p.wait_for_function('previous => saveSeq > previous', arg=saved, timeout=2500)
        expect(p.locator('#speicherStatus')).to_have_attribute('data-kind','ok')
        p.reload()
        p.wait_for_function('Object.values(bildStatus).filter(st=>st.bild).length===2')
        steps=p.evaluate("collectStand().schritte")
        self.assertEqual(steps[0]['taetigkeit'],'Querformat')
        self.assertEqual(steps[0]['formen'][0]['typ'],'pfeil')
        self.assertGreater(steps[0]['canvasSize']['w'],steps[0]['canvasSize']['h'])
        self.assertEqual(steps[1]['view'],original['view'])
        self.assertEqual(steps[1]['formen'],original['formen'])
        self.assertEqual(steps[1]['bildDataUrl'],original['bildDataUrl'])

    def test_mobile(self):
        p = self.p
        p.click("#kopfSummary")
        p.fill("#docNr", "A"*60)
        p.fill("#docArbeitsplatz", "B"*180)
        for width in (320, 390, 768, 1280):
            with self.subTest(width=width):
                p.set_viewport_size({"width": width, "height": 820})
                self.assertEqual(p.evaluate("document.documentElement.scrollWidth"), width)

    def test_mobile_toolbar_and_document_style(self):
        p = self.p
        for width in (320, 390, 720, 768, 1280):
            with self.subTest(width=width):
                p.set_viewport_size({"width": width, "height": 820})
                actions = p.locator("#appToolbar > .button-row .btn")
                self.assertEqual(actions.count(), 4)
                boxes = actions.evaluate_all("""buttons => buttons.map(button => {
                  const {left, top, width, height} = button.getBoundingClientRect();
                  return {left, top, width, height, fits:button.scrollWidth<=button.clientWidth+1};
                })""")
                self.assertTrue(all(b['fits'] and b['height']>=44 and b['left']>=0
                                    and b['left']+b['width']<=width+1 for b in boxes))
                if width<=720:
                    self.assertEqual([b['top']==boxes[0]['top'] for b in boxes],
                                     [True, True, False, False])
                    self.assertEqual(boxes[2]['top'],boxes[3]['top'])
                    self.assertAlmostEqual(boxes[0]['width'],boxes[1]['width'],delta=1)
        status = p.locator('#speicherStatus')
        for kind, color in [('warning', 'rgb(146, 64, 14)'), ('error', 'rgb(185, 28, 28)'), ('ok', 'rgb(22, 101, 52)')]:
            status.evaluate('(node, kind) => node.dataset.kind = kind', kind)
            expect(status).to_have_css('color', color)
        p.click("#previewTab")
        sheet = p.locator("#previewSheets .aa-sheet").first
        expect(sheet).to_be_visible()
        self.assertIn('Arial', sheet.evaluate('s => getComputedStyle(s).fontFamily'))
        self.assertEqual(p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--form-blue').trim()"), '#1256ad')
        p.emulate_media(media="print")
        expect(p.locator("#appToolbar")).to_be_hidden()
        self.assertEqual(p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--form-blue')"),'')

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

    def test_import_external_photo(self):
        p = self.p
        self.field.fill("Vorher")
        draft = {"version": 3, "schritte": [{"bildDataUrl": "https://example.invalid/test.jpg"}]}
        p.set_input_files("#restoreFile", {"name": "extern.json", "mimeType": "application/json",
                                           "buffer": json.dumps(draft).encode()})
        expect(p.locator("#speicherStatus")).to_contain_text("nicht unterstütztes Bildformat")
        expect(self.field).to_have_value("Vorher")
        p.reload()
        expect(self.field).to_have_value("Vorher")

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

    def test_backup_new_profile(self):
        p = self.p
        self.field.fill("Prüfprofil A")
        self.upload_jpeg(600,800)
        p.locator(".tool-number").tap()
        p.locator("canvas").tap()
        p.locator('input[type="range"]:visible').press("PageUp")
        original = p.evaluate("collectStand().schritte[0]")
        p.click(".draft-tools summary")
        with p.expect_download() as download:
            p.click("#backupBtn")

        other = self.isolated_page()
        other_field = other.locator('[id^="taetigkeit-"]').first
        expect(other_field).to_have_value("")
        other.once("dialog", lambda dialog: dialog.accept())
        other.set_input_files("#restoreFile", str(download.value.path()))
        expect(other.locator("#speicherStatus")).to_contain_text("aus Sicherung geladen")
        other.reload()
        expect(other.locator(".edit-photo")).to_be_enabled()
        self.assertEqual(other.evaluate("collectStand().schritte[0]"), original)
        other_field.fill("Prüfprofil B")
        p.reload()
        expect(self.field).to_have_value("Prüfprofil A")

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
