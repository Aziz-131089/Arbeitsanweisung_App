// Optional, explicitly requested editing assistance. This transient UI is never
// part of the stored draft. There is no client-side OpenAI key or direct API call.
let aiSession = null;
const AI_MAX_TEXT = 3000;

function aiMessage(text, kind = '') {
  $('aiMessage').textContent = text;
  $('aiMessage').dataset.kind = kind;
}

function aiFieldKind(id) {
  if (id === 'psaFeld' || /^sicherheit-\d+$/.test(id)) return 'sicherheit';
  if (/^taetigkeit-\d+$/.test(id)) return 'taetigkeit';
  return null;
}

async function openAiDialog(id) {
  if (!ready || busy || !draftWritable || aiSession) return;
  const field = $(id), kind = aiFieldKind(id);
  if (!field || !kind) return;
  if (recognition) { setStatus('Bitte zuerst die Spracheingabe beenden.', 'warning'); return; }
  const original = field.value;
  if (!original.trim()) { setStatus('Bitte zuerst Stichpunkte eingeben oder den Text einsprechen.', 'warning'); field.focus(); return; }
  if (original.length > AI_MAX_TEXT) { setStatus('Der Text ist zu lang für einen einzelnen KI-Vorschlag (max. 3000 Zeichen).', 'warning'); field.focus(); return; }
  if (typeof $('aiDialog').showModal !== 'function') { setStatus('Dieser Browser unterstützt den KI-Dialog nicht. Die manuelle Bearbeitung bleibt verfügbar.', 'warning'); return; }
  const session = {field, kind, original, controller: null, enabled: false};
  aiSession = session;
  $('aiTitle').textContent = kind === 'sicherheit' ? 'KI-Text optimieren · Sicherheit / PSA' : 'KI-Text optimieren · Tätigkeit';
  $('aiOriginal').value = original;
  $('aiResult').value = '';
  $('aiResultArea').hidden = true;
  $('aiApply').hidden = true;
  $('aiApply').disabled = true;
  $('aiGenerate').disabled = true;
  aiMessage('KI-Verfügbarkeit wird geprüft …');
  $('aiDialog').showModal();
  // Availability check contains no document content.
  try {
    const response = await fetch('/api/ki/status', {cache:'no-store', credentials:'same-origin', redirect:'error', signal:AbortSignal.timeout(6000)});
    if (!response.ok) throw new Error('status');
    const data = await response.json();
    if (aiSession !== session) return;
    session.enabled = data.enabled === true;
    $('aiGenerate').disabled = !session.enabled;
    aiMessage(session.enabled ? 'Bereit. Mit „Vorschlag erstellen“ sendest du den Originaltext an OpenAI.' : 'KI noch nicht aktiviert. Die manuelle Bearbeitung und Spracheingabe bleiben verfügbar.', session.enabled ? '' : 'warning');
  } catch (_) {
    if (aiSession === session) aiMessage('KI-Dienst nicht verfügbar. Die manuelle Bearbeitung bleibt verfügbar.', 'warning');
  }
}

async function generateAiSuggestion() {
  const session = aiSession;
  if (!session?.enabled || session.controller || !draftWritable || busy) return;
  const controller = new AbortController();
  session.controller = controller;
  const timeout = setTimeout(()=>controller.abort(), 25000);
  $('aiGenerate').disabled = true;
  $('aiApply').disabled = true;
  $('aiResultArea').hidden = true;
  $('aiApply').hidden = true;
  $('aiResult').value = '';
  aiMessage('KI-Vorschlag wird erstellt …');
  try {
    const response = await fetch('/api/ki/optimize', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({kind:session.kind,text:session.original}),
      credentials:'same-origin', cache:'no-store', redirect:'error', signal:controller.signal
    });
    const data = await response.json();
    if (aiSession !== session || controller.signal.aborted) return;
    if (!response.ok || typeof data.suggestion !== 'string' || !data.suggestion.trim() || data.suggestion.length > 6000) {
      const message = typeof data.error === 'string' && data.error.length < 240 ? data.error : 'Kein gültiger KI-Vorschlag verfügbar.';
      aiMessage(message, 'warning'); return;
    }
    $('aiResult').value = data.suggestion;
    $('aiResultArea').hidden = false;
    $('aiApply').hidden = false;
    $('aiApply').disabled = false;
    aiMessage('Vorschlag erstellt. Bitte fachlich mit dem Original abgleichen.');
  } catch (_) {
    if (aiSession === session) aiMessage('KI-Anfrage fehlgeschlagen oder Zeitlimit erreicht. Der Originaltext bleibt unverändert.', 'warning');
  } finally {
    clearTimeout(timeout);
    if (aiSession === session) { session.controller = null; $('aiGenerate').disabled = !session.enabled; }
  }
}

function applyAiSuggestion() {
  const session = aiSession;
  if (!session || session.controller || !ready || !draftWritable || busy || $('aiApply').disabled) return;
  const suggestion = $('aiResult').value.trim();
  if (!suggestion || suggestion.length > 6000) { aiMessage('Bitte einen gültigen Vorschlag eingeben.', 'warning'); return; }
  if ($(session.field.id) !== session.field || session.field.value !== session.original) {
    aiMessage('Der ursprüngliche Text hat sich inzwischen geändert. Bitte den Dialog schließen und erneut öffnen.', 'warning'); return;
  }
  const changed = suggestion !== session.original.trim();
  if (changed) {
    // A changed AA must not inherit a previously recorded release.
    $('freigegebenDurch').value = '';
    $('freigegebenDatum').value = '';
    session.field.value = suggestion;
    session.field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  $('aiDialog').close();
  setStatus(changed ? 'KI-Vorschlag übernommen. Fachliche Freigabe erforderlich.' : 'Text unverändert.', 'ok');
}

function closeAiSession() {
  if (aiSession?.controller) aiSession.controller.abort();
  aiSession = null;
  $('aiOriginal').value = '';
  $('aiResult').value = '';
}

function bindAiUI() {
  $('editorPanel').addEventListener('click', event=>{
    const button = event.target.closest('[data-ai-field]');
    if (button) void openAiDialog(button.dataset.aiField);
  });
  $('aiGenerate').addEventListener('click', ()=>{ void generateAiSuggestion(); });
  $('aiApply').addEventListener('click', applyAiSuggestion);
  $('aiCancel').addEventListener('click', ()=>$('aiDialog').close());
  $('aiDialog').addEventListener('close', closeAiSession);
}

