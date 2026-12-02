import assert from 'node:assert/strict';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {applicationSource,buildHtml,buildHeaders} from '../scripts/build.mjs';
import {wordTestContext,readZipEntry} from './helpers.mjs';

const source=await applicationSource();
const vals=new Map();let full=false,status='';
const localStorage={getItem:k=>vals.get(k)??null,setItem:(k,v)=>{if(full)throw Error('Quota');vals.set(k,v);}};
const ctx=vm.createContext({console,localStorage,atob,setTimeout,clearTimeout});
vm.runInContext(source,ctx);const run=expr=>vm.runInContext(expr,ctx);
ctx.status=v=>status=v;
run("ready=true;setStatus=status;collectStand=()=>({version:3,updatedAt:++lastSnapshotAt,docNr:'AA-TEST',schritte:[{taetigkeit:'old'}]});");
assert.equal(await run('speichernLokal()'),true);
const first=JSON.parse(vals.get('arbeitsanweisung_v3_entwurf'));
vals.set('arbeitsanweisung_v3_entwurf',JSON.stringify({...first,updatedAt:999,docNr:'AA-OTHER'}));
assert.equal(await run('speichernLokal()'),false);
assert.equal(run('draftWritable'),false);
assert.equal(JSON.parse(vals.get('arbeitsanweisung_v3_entwurf')).docNr,'AA-OTHER');
assert.equal(await run('speichernLokal()'),false);

// Exclusive lock: the second tab cannot acquire it, and closing the editor
// releases its lock without touching saved data. No browser-specific mocks
// are silently substituted in production.
run('draftWritable=true;localBaselineKnown=false;db=null;');
ctx.navigator={locks:{request:async(_name,_opts,fn)=>fn(null)}};
assert.equal(await run('acquireDraftLock()'),false);
let released=false;
ctx.navigator={locks:{request:async(_name,_opts,fn)=>{await fn({name:'test'});released=true;}}};
assert.equal(await run('acquireDraftLock()'),true);
assert.equal(released,false);run('draftLockRelease()');await new Promise(r=>setImmediate(r));assert.equal(released,true);

// Backup persists independently from current. If both stores are full,
// a replacement is refused before adopting any new state.
ctx.previous={version:3,updatedAt:1,docNr:'AA-BEFORE',schritte:[{taetigkeit:'keep me',bildDataUrl:null,formen:[]}]};
assert.equal(await run('saveRecovery(previous)'),true);
assert.equal(JSON.parse(vals.get('arbeitsanweisung_v3_rueckfallsicherung')).stand.docNr,'AA-BEFORE');
let adopted=0,restored;ctx.adopt=async()=>{adopted++;return false;};ctx.restore=x=>restored=x;
run('adoptDraft=adopt;applyStand=restore;showPanel=()=>{};');
full=true;assert.equal(await run('replaceDraftSafely(defaultStand(false),"ok",previous)'),false);assert.equal(adopted,0);assert.match(status,/Rückfallsicherung konnte nicht/);
full=false;assert.equal(await run('replaceDraftSafely(defaultStand(false),"ok",previous)'),false);assert.equal(adopted,1);assert.equal(restored,ctx.previous);assert.match(status,/bisherige Entwurf bleibt geöffnet/);

// A draft can be intentionally exported, but is labelled on every page and
// never appears approved merely because a name and a date were typed.
const word=await wordTestContext();const w=expr=>vm.runInContext(expr,word);
word.model=w('defaultStand(false)');Object.assign(word.model,{docNr:'AA-TEST',docTitel:'Fiktiver Test',docFirma:'Muster',docRev:'01',docStand:'2026-12-02',erstelltDurch:'Testperson',erstelltDatum:'2026-12-01',freigegebenDurch:'Testfreigabe',freigegebenDatum:'2026-12-02',verteiler:'AV',psaFeld:'Fiktive Angabe',logo:null,rows:[{number:1,text:'Fiktiver Schritt',image:null}]});
assert.equal(w('reviewDocument(model).draft'),false);assert.match(w('documentApprovalValue(model)'),/Testfreigabe/);assert.equal(w('reviewDocument(model).hints.length'),1);
word.model.psaFeld='';assert.equal(w('reviewDocument(model).draft'),true);assert.equal(w('documentApprovalValue(model)'),'Nicht freigegeben / —');
word.confirm=()=>false;assert.equal(w('confirmExport(model)'),false);word.confirm=()=>true;assert.equal(w('confirmExport(model)'),true);
const blob=await w('docx.Packer.toBlob(buildWordDocument(model,{top:36,bottom:28,pageCount:1}))');
const bytes=await blob.arrayBuffer();assert.match(readZipEntry(bytes,'word/header1.xml').toString('utf8'),/ENTWURF – NICHT FREIGEGEBEN/);assert.match(readZipEntry(bytes,'word/footer1.xml').toString('utf8'),/Nicht freigegeben \/ —/);
word.model.psaFeld='Fiktive Angabe';word.model.freigegebenDatum='2026-11-30';assert.equal(w('reviewDocument(model).draft'),true);
word.model.freigegebenDatum='2026-12-02';word.model.rows[0].text='';assert.equal(w('reviewDocument(model).draft'),true);

const html=await buildHtml(),headers=buildHeaders(html);
for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))assert.ok(headers.includes("'sha256-"+crypto.createHash('sha256').update(m[1]).digest('base64')+"'"));
assert.ok(headers.includes("frame-ancestors 'none'"));assert.ok(!headers.match(/script-src[^;]*unsafe-inline/));
console.log('PASS: Konfliktschutz, exklusive Bearbeitung, automatische Rückfallsicherung, Rückrollschutz, Entwurfskennzeichnung und CSP-Hashes.');
