// Portable copies remain plain V3 JSON. A checksum on new files detects
// accidental changes, never the identity or permission of the author.
const BACKUP_LIMIT = 120 * 1024 * 1024;

async function backupDigest(json) {
  if (!globalThis.crypto?.subtle) return null;
  const bytes = new TextEncoder().encode(json);
  const digest = await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

function backupSummary(stand) {
  const count = stand.schritte.length;
  const photos = stand.schritte.filter(s=>s.bildDataUrl).length;
  const annotations = stand.schritte.reduce((n,s)=>n+s.formen.length,0);
  return [
    count + (count===1?' Arbeitsschritt':' Arbeitsschritte'),
    photos + (photos===1?' Foto':' Fotos'),
    annotations + (annotations===1?' Markierung':' Markierungen')
  ].join(' · ');
}

function backupStatus(text,kind='') {
  const result = $('backupResult');
  result.hidden=false;
  result.textContent=text;
  result.dataset.kind=kind;
  setStatus(text,kind);
}

async function backupDraft() {
  if (!ready || busy) return;
  setBusy(true);
  try {
    backupStatus('Fotos und Entwurf werden geprüft …');
    let unreadable=false;
    try {
      await waitForImages();
      if (logoDataUrl) await loadImage(logoDataUrl);
    } catch {unreadable=true;}
    const stand = collectStand();
    const json = JSON.stringify(stand);
    const plain = new Blob([json],{type:'application/json'});
    if (unreadable || plain.size>BACKUP_LIMIT) {
      // Preserve the ability to rescue text and intact photos, even if a
      // damaged local draft cannot be imported as a whole.
      const problem=plain.size>BACKUP_LIMIT
        ? 'Der Entwurf ist größer als die Ladegrenze von 120 MiB.'
        : 'Mindestens ein Foto oder Logo ist nicht lesbar.';
      const accepted=confirm(problem+' Die App kann diese Datei so nicht wiederherstellen. Trotzdem eine Rohkopie mit den vorhandenen Texten und Bilddaten herunterladen?');
      if (accepted) downloadBlob(plain,fileBase(stand)+'_Rohkopie.json');
      backupStatus(problem+(accepted?' Nur Rohkopie angefordert.':' Keine Datei angefordert.')+
        ' Entwurf offen lassen und die Bilder prüfen.','error');
      return;
    }
    const sum = await backupDigest(json);
    const checked = sum && new Blob([plain.slice(0,-1),',"pruefsummeSha256":"'+sum+'"}'],{type:plain.type});
    // A copy just below the import limit must remain readable even when the
    // checksum would bring its size over the limit.
    const blob = checked && checked.size<=BACKUP_LIMIT ? checked : plain;
    downloadBlob(blob,fileBase(stand)+'_Entwurf.json');
    backupStatus(backupSummary(stand)+' · Download gestartet'+(blob===plain?' ohne Prüfsumme':'')+
      '. Bitte Datei prüfen und geschützt außerhalb des Geräts sichern.',blob===plain?'warning':'ok');
  } catch {
    backupStatus('Sicherung fehlgeschlagen. Fotos und Logo prüfen, Entwurf offen lassen und erneut versuchen.','error');
  } finally {setBusy(false);}
}

// Normalisation remains tolerant when reading historical V1/V2 data. For
// portable V3 copies reject invalid values that would silently disappear.
function validateBackupFields(raw,stand) {
  if (Number(raw.version)!==DATA_VERSION) return;
  if (!raw.schritte.length) throw Error('Die Sicherung enthält keine Arbeitsschritte.');
  for (const id of [...META_IDS,'verteilerAlt']) {
    if (raw[id]!==undefined && typeof raw[id]!=='string') throw Error('Ungültiges Textfeld in den Dokumentdaten.');
  }
  for (const id of ['docStand','erstelltDatum','freigegebenDatum']) {
    const day = stand[id];
    if (day && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith('0000-') ||
      !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10)!==day)) {
      throw Error('Ungültiges Datum in den Dokumentdaten. Die Übernahme wurde abgebrochen.');
    }
  }
  raw.schritte.forEach((s,i)=>{
    const step = stand.schritte[i];
    const badText = ['kurztitel','taetigkeit','werkzeuge','sicherheit']
      .some(id=>s[id]!==undefined && s[id]!==step[id]);
    const badForms = s.formen!==undefined && (!Array.isArray(s.formen) || s.formen.length!==step.formen.length);
    const badHistory = s.verlauf!==undefined && (!Array.isArray(s.verlauf) || s.verlauf.length!==step.verlauf.length ||
      s.verlauf.some((h,j)=>h.formen.length!==step.verlauf[j].formen.length));
    if (badText || badForms || badHistory) throw Error('Text oder Markierungen in Schritt '+(i+1)+' sind unvollständig. Bitte eine andere Sicherung wählen.');
  });
}

async function readBackup(file) {
  if (file.size>BACKUP_LIMIT) throw Error('Die Sicherung ist größer als 120 MiB.');
  let raw;
  try {
    const bytes=await file.arrayBuffer();
    raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  } catch {
    throw Error('Die JSON-Datei ist unvollständig oder nicht lesbar. Bitte eine andere Sicherung wählen.');
  }
  const hasDigest = raw!==null && typeof raw==='object' && Object.hasOwn(raw,'pruefsummeSha256');
  if (hasDigest) {
    const expected = raw.pruefsummeSha256;
    delete raw.pruefsummeSha256;
    if (typeof expected!=='string' || !/^[a-f0-9]{64}$/.test(expected)) throw Error('Ungültige Prüfsumme.');
    const actual = await backupDigest(JSON.stringify(raw));
    if (!actual) throw Error('Prüfsumme nicht prüfbar. Bitte die App über ihre geschützte Adresse öffnen.');
    if (actual!==expected) throw Error('Prüfsumme stimmt nicht. Die Sicherung wurde verändert oder beschädigt.');
  }
  const stand = normalizeStand(raw);
  validateBackupFields(raw,stand);
  return {stand,source:hasDigest?'Prüfsumme stimmt.':'Datei ohne Prüfsumme.'};
}

async function validateDraftImages(stand) {
  if (stand.logoDataUrl) {
    try {await loadImage(stand.logoDataUrl);}
    catch {throw Error('Das Logo in der Sicherung ist nicht lesbar.');}
  }
  for (const [index,step] of stand.schritte.entries()) {
    if (!step.bildDataUrl) continue;
    try {await loadImage(step.bildDataUrl);}
    catch {throw Error('Foto in Schritt '+(index+1)+' ist nicht lesbar.');}
  }
}

async function replaceFromBackup(stand,message,source) {
  await validateDraftImages(stand);
  // Limit untrusted labels to one line in the native confirmation dialog.
  const name=[stand.docNr,stand.docTitel].filter(Boolean).join(' · ')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,' ').slice(0,120) || 'Ohne Bezeichnung';
  if (!confirm([name,backupSummary(stand),source,'',
    'Den aktuellen Entwurf ersetzen? Bei Abbrechen bleibt er geöffnet.'].join('\n'))) {
    backupStatus('Übernahme abgebrochen. Der aktuelle Entwurf bleibt geöffnet.');
    return;
  }
  const pending=Object.values(bildStatus).map(st=>st.pending).filter(Boolean);
  if (logoPending) pending.push(logoPending);
  await Promise.allSettled(pending);
  const previous=collectStand(), protectedBefore=storageProtected, wasDirty=dirty;
  if (await adoptDraft(stand,message)) {
    backupStatus(message+' '+backupSummary(stand),'ok');
    return;
  }
  storageProtected=protectedBefore;
  applyStand(previous);
  dirty=wasDirty;
  if (wasDirty) scheduleSave();
  backupStatus('Übernahme nicht gespeichert. Der vorherige Entwurf bleibt geöffnet. Bitte als JSON sichern.','error');
}

async function adoptDraft(stand,successMessage) {
  if (draftConflict) return false;
  cancelDictation();
  clearTimeout(saveTimer);
  saveTimer=null;
  replacingDraft=true;
  try {
    storageProtected=false;
    // Trust the receiving browser's clock for the new local revision.
    applyStand({...stand,updatedAt:0});
    showPanel('edit',true);
    // A second decode may still fail under memory pressure. Do not let a
    // pending autosave or pagehide commit a partially restored document.
    await waitForImages();
    const saved=await speichernLokal(true);
    if (saved) setStatus(successMessage,'ok');
    return saved;
  } catch {
    return false;
  } finally {replacingDraft=false;}
}

async function importDraft(event) {
  const file=event.target.files && event.target.files[0];
  event.target.value='';
  if (!file || !ready || busy || draftConflict) return;
  setBusy(true);
  try {
    backupStatus('Sicherung und Fotos werden geprüft …');
    const {stand,source}=await readBackup(file);
    await replaceFromBackup(stand,'Entwurf aus Sicherung geladen.',source);
  } catch (error) {backupStatus(error.message || 'Sicherung konnte nicht geladen werden.','error');}
  finally {setBusy(false);}
}
