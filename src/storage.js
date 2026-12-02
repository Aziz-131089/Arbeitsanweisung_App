// Separate V3 draft. localStorage is the primary store. IndexedDB holds the
// complete snapshot if the browser's smaller Web Storage quota is exhausted.
// V1 and V2 records are accessed read-only and never cleared or overwritten.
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

function dbRead(connection=db, key='current') {
  return new Promise((resolve, reject) => {
    if(!connection){resolve(null);return;}
    const tx = connection.transaction('entwuerfe', 'readonly');
    const req = tx.objectStore('entwuerfe').get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error || new Error('Entwurf konnte nicht gelesen werden'));
    tx.onabort = () => reject(tx.error || new Error('Entwurf konnte nicht gelesen werden'));
  });
}

function dbWrite(stand, key='current') {
  return new Promise((resolve, reject) => {
    let tx;
    // Prefer a durable commit where supported; older browsers use their
    // normal transaction mode.
    try { tx = db.transaction('entwuerfe', 'readwrite', {durability:'strict'}); }
    catch (_) { tx = db.transaction('entwuerfe', 'readwrite'); }
    const store=tx.objectStore('entwuerfe');
    let conflict=false;
    if(key==='current' && dbBaselineKnown){
      const read=store.get(key);
      read.onsuccess=()=>{
        if(snapshotRevision(read.result)!==dbBaselineRevision){conflict=true;tx.abort();return;}
        store.put(stand,key);
      };
    }else store.put(stand,key);
    tx.oncomplete = () => {
      if(key==='current'){dbBaselineKnown=true;dbBaselineRevision=snapshotRevision(stand);}
      resolve();
    };
    tx.onabort = tx.onerror = () => {
      if(conflict)blockDraftWrites('Ein neuerer Entwurf wurde in einem anderen Fenster gespeichert. Deine Änderungen bleiben hier erhalten.');
      reject(tx.error || new Error('Entwurf konnte nicht gespeichert werden'));
    };
  });
}

function readLocal(key) {
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
}

function newestDraft(...drafts) {
  return drafts.filter(Boolean).sort((a,b)=>(Number(b.updatedAt)||0)-(Number(a.updatedAt)||0))[0]||null;
}

function snapshotRevision(stand) {
  return stand==null?null:Number(stand.updatedAt)||0;
}

function blockDraftWrites(reason) {
  draftWritable=false; draftBlockedReason=reason;
  clearTimeout(saveTimer);saveTimer=null;
  if(typeof document!=='undefined'&&$('draftAccessNotice')){
    $('draftAccessText').textContent=reason+' Schließe andere AA-Tabs. Sichere bei Bedarf deinen sichtbaren Entwurf als JSON, bevor du neu lädst.';
    $('draftAccessNotice').hidden=false;
    setBusy(busy);
  }
}

async function acquireDraftLock() {
  // Hold a browser-origin-wide exclusive edit lock. Another V3.4 tab may
  // read the saved draft but cannot write/reset/import or export stale data.
  if(typeof navigator==='undefined'||!navigator.locks?.request)return true;
  return new Promise(resolve=>{
    let settled=false;
    const finish=value=>{if(!settled){settled=true;resolve(value);}};
    try{
      navigator.locks.request(DRAFT_LOCK_NAME,{mode:'exclusive',ifAvailable:true},async lock=>{
        if(!lock){finish(false);return;}
        const hold=new Promise(release=>{draftLockRelease=release;});
        finish(true);await hold;
      }).catch(()=>finish(true)); // older/restricted browsers use revision checks + notices
    }catch(_){finish(true);}
  });
}

function bindDraftNotifications(){
  window.addEventListener('storage',event=>{
    if(event.key===STORAGE_KEY && ready && draftWritable){
      blockDraftWrites('Der gespeicherte Entwurf wurde in einem anderen Fenster geändert. Speichern wurde zum Schutz vor Überschreiben gestoppt.');
    }
  });
  if(typeof BroadcastChannel!=='undefined'){
    try{
      draftChannel=new BroadcastChannel(DRAFT_LOCK_NAME);
      draftChannel.onmessage=event=>{
        if(event.data==='saved'&&ready&&draftWritable)blockDraftWrites('Ein anderes Fenster hat einen Entwurf gespeichert. Speichern wurde gestoppt.');
      };
    }catch(_){}
  }
  window.addEventListener('pageshow',event=>{if(event.persisted)window.location.reload();});
}

function notifyDraftSaved(){try{draftChannel?.postMessage('saved');}catch(_){}}

function checkLocalRevision(){
  if(!localBaselineKnown||!localWritable||storageProtected)return true;
  try{
    if(snapshotRevision(readLocal(STORAGE_KEY))===localBaselineRevision)return true;
  }catch(_){return false;}
  return false;
}

async function loadRecovery(){
  let a=null,b=null;
  try{a=readLocal(RECOVERY_KEY);}catch(_){}
  try{b=await dbRead(db,'recovery');}catch(_){}
  const valid=x=>x&&x.stand&&Array.isArray(x.stand.schritte)&&Number.isFinite(x.savedAt);
  recoveryRecord=[a,b].filter(valid).sort((x,y)=>y.savedAt-x.savedAt)[0]||null;
  updateRecoveryUI();
}

function updateRecoveryUI(){
  if(typeof document==='undefined'||!$('recoverySummary'))return;
  $('recoveryBtn').disabled=!recoveryRecord;
  $('recoverySummary').textContent=recoveryRecord
    ? 'Letzte Rückfallsicherung: '+(str(recoveryRecord.stand.docNr)||'Ohne Dokumenten-Nr.')+' · '+new Date(recoveryRecord.savedAt).toLocaleString('de-DE')
    : 'Noch keine automatische Rückfallsicherung vorhanden.';
}

async function saveRecovery(stand){
  if(!draftWritable)return false;
  if(!checkLocalRevision()){
    blockDraftWrites('Der gespeicherte Entwurf hat sich seit dem Öffnen geändert. Die Rückfallsicherung wurde zum Schutz vor Überschreiben gestoppt.');
    return false;
  }
  const record={stand,savedAt:Math.max(Date.now(),(recoveryRecord?.savedAt||0)+1)};
  let saved=false;
  if(db){try{await dbWrite(record,'recovery');saved=true;}catch(_){}}
  if(!saved){try{localStorage.setItem(RECOVERY_KEY,JSON.stringify(record));saved=true;}catch(_){}}
  if(saved){recoveryRecord=record;updateRecoveryUI();}
  return saved;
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
  try { savedLocal=readLocal(STORAGE_KEY);localBaselineKnown=true;localBaselineRevision=snapshotRevision(savedLocal); }
  catch(e){
    readFailed=true;
    // A JSON-corrupt current snapshot must not be silently replaced.
    try{localReadable=localStorage.getItem(STORAGE_KEY)===null;}catch(_){localReadable=false;localWritable=false;}
  }
  try {
    db = await openDraftDB();
    savedIDB = await dbRead();
    dbBaselineKnown=true;dbBaselineRevision=snapshotRevision(savedIDB);
  } catch (e) {
    if (db) db.close();
    db = null;
  }
  const old=await readPreviousDrafts();
  const stored=newestDraft(savedLocal,savedIDB);
  storageMode=localWritable?'localStorage':db?'indexedDB':'none';
  if(stored){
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
  if (!ready || applyingData || !draftWritable) return;
  if (typeof navigator!=='undefined' && navigator.userActivation?.isActive) requestPersistentStorage();
  dirty = true;
  previewCurrent = false;
  document.body.removeAttribute('data-print-ready');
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
  if (!ready || applyingData || !draftWritable) return Promise.resolve(false);
  if(!checkLocalRevision()){
    blockDraftWrites('Der gespeicherte Entwurf hat sich seit dem Öffnen geändert. Speichern wurde zum Schutz vor Überschreiben gestoppt.');
    dirty=true;return Promise.resolve(false);
  }
  const snapshot = collectStand(), seq = ++saveSeq;
  dirty=true;
  const finish=(success,mode)=>{
    if (savingSeq === seq) savingSeq = 0;
    if (seq === saveSeq && saveTimer === null) {
      dirty = !success;
      if (success) {
        storageMode=mode;
        notifyDraftSaved();
        if (!busy || manual) {
          const time = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
          setStatus('Automatisch gespeichert · '+time+(mode==='indexedDB'?' · großer Bildspeicher':'')+' · bleibt beim nächsten Öffnen erhalten','ok');
        }
      } else if(draftWritable) {
        setStatus('Entwurf konnte nicht gespeichert werden. Bitte als JSON sichern; der aktuelle Inhalt bleibt im geöffneten Fenster erhalten.', 'error');
      }
    }
    return success;
  };
  // Start the synchronous write now, including on focus loss or exit.
  if(!storageProtected&&localWritable){
    try {
      const serialized=JSON.stringify(snapshot);
      lastSnapshotSize=serialized.length;
      localStorage.setItem(STORAGE_KEY,serialized);
      localBaselineKnown=true;localBaselineRevision=snapshotRevision(snapshot);
      savingSeq=0;
      return Promise.resolve(finish(true,'localStorage'));
    } catch (_) {
      // Retain the previous snapshot and try IndexedDB. Never purge old keys.
    }
  }
  if(storageProtected||!db)return Promise.resolve(finish(false,'none'));
  // IndexedDB itself serializes overlapping readwrite transactions. Create
  // the transaction immediately, not in a later promise queue: a closing
  // mobile browser might suspend the JS context before that queue runs.
  savingSeq=seq;
  return dbWrite(snapshot).then(()=>finish(true,'indexedDB'),()=>finish(false,'none'));
}

function flushPendingDraft() {
  if(ready&&draftWritable&&!applyingData&&dirty&&(saveTimer!==null||!savingSeq)) void speichernLokal();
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

