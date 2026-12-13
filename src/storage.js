// Separate V3 draft. localStorage is the primary store. IndexedDB holds the
// complete snapshot if the browser's smaller Web Storage quota is exhausted.
// V1 and V2 records are accessed read-only and never cleared or overwritten.
// Keep the exact local value so a stale tab can also detect changes when
// the browser has delayed its storage events. No extra storage keys.
let expectedLocal = null;
let expectedDbTime = null;
let draftConflict = false;
let draftChannel = null;
let sharedDraft = false;
let replacingDraft = false;

function draftHealth(failed) {
  // Keep the storage warning visible even when preview or Word reports success.
  const label = globalThis.document?.getElementById?.('localDraftHealth');
  if (!label) return;
  label.toggleAttribute('data-error',failed);
  label.textContent = failed
    ? 'Lokal nicht gesichert. Offen lassen und als JSON herunterladen.'
    : 'Nur in diesem Browser · Für den Gerätewechsel eine Datei sichern.';
}

function stopConflictingSave() {
  if (draftConflict) return;
  draftConflict = true;
  clearTimeout(saveTimer);
  saveTimer = null;
  $('draftConflict').hidden = false;
  setBusy(busy);
  setStatus('Der gespeicherte Entwurf hat sich geändert. Automatisches Speichern pausiert.', 'warning');
}

function watchDraft() {
  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    if (localWritable && event.storageArea === localStorage &&
        localStorage.getItem(STORAGE_KEY) !== expectedLocal) stopConflictingSave();
  });
  // IndexedDB commits do not trigger storage events. Broadcast no content.
  try {
    draftChannel = new BroadcastChannel(DB_NAME);
    draftChannel.onmessage = event => {
      if (event.data?.type === 'committed' && event.data.time !== expectedDbTime)
        stopConflictingSave();
      if (event.data?.type === 'hello' || event.data?.type === 'present') {
        sharedDraft = true;
        if (event.data.type === 'hello') draftChannel.postMessage({type:'present'});
      }
    };
    draftChannel.postMessage({type:'hello'});
  } catch (_) { /* BroadcastChannel is optional. */ }
}

function openDraftDB(name=DB_NAME, create=true) {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB nicht verfügbar')); return; }
    let settled = false;
    const request = indexedDB.open(name, 1);
    const timer = setTimeout(() => {
      if (!settled) { settled = true; reject(new Error('Lokaler Speicher antwortet nicht')); }
    }, 3000);
    request.onupgradeneeded = () => {
      if (!create) {
        // The older store does not exist: abort creation, leaving it untouched.
        request.transaction.abort();
        clearTimeout(timer);
        if(!settled){settled=true;resolve(null);}
        return;
      }
      if (!request.result.objectStoreNames.contains('entwuerfe')) request.result.createObjectStore('entwuerfe');
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      if (settled) { request.result.close(); return; }
      settled = true; resolve(request.result);
    };
    request.onerror = () => {
      clearTimeout(timer);
      if (!settled) { settled = true; reject(request.error || new Error('Datenbank gesperrt')); }
    };
    request.onblocked = () => {
      clearTimeout(timer);
      if (!settled) { settled = true; reject(new Error('Datenbank gesperrt')); }
    };
  });
}

function dbRead(connection=db) {
  return new Promise((resolve, reject) => {
    if(!connection){resolve(null);return;}
    const tx = connection.transaction('entwuerfe', 'readonly');
    const req = tx.objectStore('entwuerfe').get('current');
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error || new Error('Entwurf konnte nicht gelesen werden'));
    tx.onabort = () => reject(tx.error || new Error('Entwurf konnte nicht gelesen werden'));
  });
}

function dbWrite(stand) {
  return new Promise((resolve, reject) => {
    let tx;
    // Prefer a durable commit where supported; older browsers use their
    // normal transaction mode.
    try { tx = db.transaction('entwuerfe', 'readwrite', {durability:'strict'}); }
    catch (_) { tx = db.transaction('entwuerfe', 'readwrite'); }
    const store = tx.objectStore('entwuerfe');
    // Keep comparison and write in the same serialized transaction. This
    // also guards two tabs entering the quota fallback at the same time.
    const current = store.get('current');
    current.onsuccess = () => {
      if (draftConflict || (current.result?.updatedAt ?? null) !== expectedDbTime) {
        stopConflictingSave();
        tx.abort();
        return;
      }
      store.put(stand, 'current');
    };
    tx.oncomplete = () => {
      expectedDbTime = stand.updatedAt;
      try { draftChannel?.postMessage({type:'committed', time:expectedDbTime}); }
      catch (_) { /* The write is durable even if the channel has closed. */ }
      resolve();
    };
    tx.onabort = tx.onerror = () => reject(tx.error || new Error('Entwurf konnte nicht gespeichert werden'));
  });
}

function readLocal(key) {
  return parseLocal(localStorage.getItem(key));
}

function parseLocal(raw) {
  if (raw === null) return null;
  const draft = JSON.parse(raw);
  if (!draft || typeof draft !== 'object') throw new Error('Ungültiger lokaler Entwurf.');
  return draft;
}

function newestDraft(...drafts) {
  return drafts.filter(Boolean).sort((a,b)=>(Number(b.updatedAt)||0)-(Number(a.updatedAt)||0))[0]||null;
}

async function readPreviousDrafts() {
  let v1=null, v2Local=null, v2Database=null, previousDb=null;
  try {v1=readLocal(STORAGE_KEY_V1);} catch (_) {}
  try {v2Local=readLocal(STORAGE_KEY_V2);} catch (_) {}
  try {
    previousDb=await openDraftDB(DB_NAME_V2,false);
    v2Database=await dbRead(previousDb);
  } catch (_) {}
  finally {if(previousDb)previousDb.close();}
  previousDrafts={v1,v2:newestDraft(v2Local,v2Database)};
  return previousDrafts;
}

function updatePreviousDraftControls(){
  const labels=[['v1','legacyV1Btn','GitHub-Version V1'],['v2','legacyV2Btn','Testversion V2']];
  let found=false;
  for(const [key,id,label] of labels){
    const draft=previousDrafts[key];
    $(id).hidden=!draft;found=found||Boolean(draft);
    if(draft){
      $(id).textContent=label+' übernehmen';
      const info=[str(draft.docNr),Array.isArray(draft.schritte)?draft.schritte.length+' Schritte':''].filter(Boolean).join(' · ');
      $(id).title=info;
    }
  }
  $('legacyDraftControls').hidden=!found;
}

async function loadInitialStand() {
  let savedIDB=null, savedLocal=null, readFailed=false;
  let localReadable=true;
  try {
    expectedLocal = localStorage.getItem(STORAGE_KEY);
    savedLocal = parseLocal(expectedLocal);
  }
  catch(e){
    readFailed=true;
    // A JSON-corrupt current snapshot must not be silently replaced.
    try{localReadable=localStorage.getItem(STORAGE_KEY)===null;}catch(_){localReadable=false;localWritable=false;}
  }
  try {
    db = await openDraftDB();
    savedIDB = await dbRead();
    expectedDbTime = savedIDB?.updatedAt ?? null;
  } catch (e) {
    if (db) db.close();
    db = null;
  }
  const old=await readPreviousDrafts();
  const stored=newestDraft(savedLocal,savedIDB);
  storageMode=localWritable?'localStorage':db?'indexedDB':'none';
  if(stored){
    // A readable fallback may be the only copy. Retain damaged primary
    // storage and continue exclusively in the independently readable store.
    if (!localReadable && stored === savedIDB) localWritable = false;
    storageMode=stored===savedLocal?'localStorage':'indexedDB';
    if(stored===savedLocal)lastSnapshotSize=JSON.stringify(savedLocal).length;
    return {stand:normalizeStand(stored),migrated:false,readFailed,existing:true};
  }
  if(!localReadable&&localWritable)throw new Error('Der gespeicherte V3-Entwurf ist beschädigt.');
  const source=old.v2?'v2':old.v1?'v1':null;
  if(source)return {stand:normalizeStand(old[source]),migrated:true,source,readFailed,existing:true};
  return { stand: defaultStand(true), migrated: false, readFailed, existing: false };
}

function scheduleSave(immediate = false) {
  if (!ready || applyingData || replacingDraft) return;
  if (typeof navigator!=='undefined' && navigator.userActivation?.isActive) requestPersistentStorage();
  const previousResult = globalThis.document?.getElementById?.('backupResult');
  if (previousResult) previousResult.hidden = true;
  dirty = true;
  previewCurrent = false;
  document.body.removeAttribute('data-print-ready');
  if (draftConflict) return;
  if (!busy) setStatus('Änderungen werden gespeichert …');
  // A small draft is saved synchronously at each input. For large pictures,
  // save on a short timer to keep typing responsive, and flush on exit.
  // Unlike a debounce, continuous typing cannot postpone the first write.
  if (immediate || (!storageProtected&&localWritable&&storageMode==='localStorage'&&lastSnapshotSize<=512*1024)) {
    void speichernLokal(); return;
  }
  if (saveTimer === null) saveTimer = setTimeout(() => { void speichernLokal(); }, 160);
}

function speichernLokal(manual = false) {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!ready || applyingData) return Promise.resolve(false);
  dirty=true;
  if (draftConflict) return Promise.resolve(false);
  const snapshot = collectStand(), seq = ++saveSeq;
  const finish=(success,mode)=>{
    if (savingSeq === seq) savingSeq = 0;
    if (draftConflict) return false;
    if (seq === saveSeq && saveTimer === null) {
      dirty = !success;
      draftHealth(!success);
      if (success) {
        storageMode=mode;
        if (!busy || manual) {
          const time = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
          setStatus((manual?'Lokal gespeichert · ':'Automatisch gespeichert · ')+time+(mode==='indexedDB'?' · großer Bildspeicher':''),'ok');
        }
      } else {
        setStatus('Entwurf konnte nicht gespeichert werden. Bitte als JSON sichern und Fenster offen lassen.', 'error');
      }
    }
    return success;
  };
  // For large drafts already in IndexedDB avoid serializing all JPEGs and
  // retrying a failed Web Storage write on every short burst of typing.
  // Once enough images are removed the normal primary store is tried again.
  const largePhotos = db && storageMode==='indexedDB' &&
    snapshot.schritte.reduce((sum,step)=>sum+(step.bildDataUrl?.length||0),0) >= 5*1024*1024;

  // Single-tab writes remain synchronous, especially on mobile page exit.
  // Participating tabs use the same lock for both storage backends.
  if (sharedDraft && navigator.locks?.request) {
    savingSeq=seq;
    return navigator.locks.request(STORAGE_KEY, async () => {
      if (draftConflict || seq !== saveSeq) return finish(false,'none');
      if (db && !largePhotos && ((await dbRead())?.updatedAt ?? null) !== expectedDbTime) {
        stopConflictingSave();
        return finish(false,'none');
      }
      return writeSnapshot(snapshot,seq,finish,largePhotos);
    }).catch(()=>finish(false,'none'));
  }
  return writeSnapshot(snapshot,seq,finish,largePhotos);
}

function writeSnapshot(snapshot,seq,finish,largePhotos) {
  if(!storageProtected&&localWritable){
    try {
      if (localStorage.getItem(STORAGE_KEY) !== expectedLocal) {
        stopConflictingSave();
        return Promise.resolve(finish(false,'none'));
      }
      if (!largePhotos) {
        const serialized=JSON.stringify(snapshot);
        lastSnapshotSize=serialized.length;
        localStorage.setItem(STORAGE_KEY,serialized);
        expectedLocal=serialized;
        savingSeq=0;
        return Promise.resolve(finish(true,'localStorage'));
      }
    } catch (_) {
      // Retain the previous snapshot and try IndexedDB. Never purge old keys.
    }
  }
  if(storageProtected||!db)return Promise.resolve(finish(false,'none'));
  savingSeq=seq;
  return dbWrite(snapshot).then(()=>finish(true,'indexedDB'),()=>finish(false,'none'));
}

function flushPendingDraft() {
  if(ready&&!applyingData&&!replacingDraft&&dirty&&(saveTimer!==null||!savingSeq)) void speichernLokal();
}

function requestPersistentStorage() {
  // Best effort only. Browsers may decline or still clear data at the user's
  // request. Ask from the explicit Save action, never block the editor.
  if(persistentStorageRequested||!navigator.storage?.persist) return;
  persistentStorageRequested=true;
  try { void navigator.storage.persist().catch(()=>{}); } catch (_) {}
}

async function waitForImages() {
  const waits = Object.values(bildStatus).map(st => st.pending).filter(Boolean);
  if (logoPending) waits.push(logoPending);
  if (waits.length) await Promise.allSettled(waits);
  const invalid = Object.values(bildStatus).find(st => st.bildDataUrl && !st.bild);
  if (invalid) throw new Error('Mindestens ein gespeichertes Foto konnte nicht geladen werden. Bitte das betreffende Bild ersetzen.');
}

function updateLogoUI() {
  const img = $('logoPreview');
  img.hidden = !logoDataUrl;
  $('logoEmpty').hidden = Boolean(logoDataUrl);
  $('logoRemoveBtn').hidden = !logoDataUrl;
  if (logoDataUrl) img.src = logoDataUrl; else img.removeAttribute('src');
}

function applyStand(stand) {
  applyingData = true;
  try {
    logoLoadToken++;
    logoPending = null;
    lastSnapshotAt=Math.max(lastSnapshotAt,Number(stand.updatedAt)||0);
    for (const id of META_IDS) $(id).value = str(stand[id]);
    $('docBildgroesse').value=stand.docBildgroesse==='kompakt'?'kompakt':'gross';
    $('previewImageSize').value=$('docBildgroesse').value;
    $('psaDetails').open=!str(stand.psaFeld).trim();
    $('psaHeading').textContent='Sicherheit / PSA · '+(str(stand.psaFeld).trim()?'erfasst':'fehlt');
    syncVerteilerUI(stand.verteiler, stand.verteilerAlt);
    logoDataUrl = stand.logoDataUrl || '';
    updateLogoUI();
    $('schritteListe').replaceChildren();
    activeStepId=null; activeStepOpen=true;
    for (const key of Object.keys(bildStatus)) delete bildStatus[key];
    for (const step of stand.schritte) schrittHinzufuegen(step, false);
    if (!$('schritteListe').children.length) schrittHinzufuegen(emptyStep(), false);
    aktualisiereKopfKurz();
    schrittNummernAktualisieren();
    const firstIncomplete=stepCards().find(card=>!stepComplete(Number(card.dataset.stepId)));
    setActiveStep(Number((firstIncomplete||stepCards()[0]).dataset.stepId));
    previewCurrent = false;
    document.body.removeAttribute('data-print-ready');
  } finally {
    applyingData = false;
  }
}

