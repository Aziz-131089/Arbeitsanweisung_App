import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {applicationSource} from './helpers.mjs';

// The same parser handles historical downloads, new checksummed files and
// JSON copies created offline in browsers without Web Crypto.
const context=vm.createContext({TextEncoder,TextDecoder,Uint8Array});
vm.runInContext(await applicationSource(),context);
const read=draft=>context.readBackup(new Blob([JSON.stringify(draft)]));
const draft={version:3,docStand:'2024-02-29',schritte:[{taetigkeit:'Prüfen 🧰'}]};
const json=JSON.stringify(draft);
const sum=createHash('sha256').update(json).digest('hex');
const copy={...draft,pruefsummeSha256:sum};
assert.equal(await context.backupDigest(json),null);
await assert.rejects(read(copy),/nicht prüfbar/);
for (const version of [undefined,1,2,3]) {
  const {stand,source}=await read({...draft,version});
  assert.equal(stand.schritte[0].taetigkeit,draft.schritte[0].taetigkeit);
  assert.match(source,/ohne Prüfsumme/);
}
context.crypto=webcrypto;
assert.equal(await context.backupDigest(json),sum);
assert.equal((await read(copy)).stand.docStand,'2024-02-29');
await assert.rejects(read({...copy,docStand:'2024-02-28'}),/Prüfsumme stimmt nicht/);
await assert.rejects(read({...copy,pruefsummeSha256:null}),/Ungültige Prüfsumme/);
await assert.rejects(context.readBackup({size:120*1024*1024+1}),/120 MiB/);
await assert.rejects(context.readBackup(new Blob([new Uint8Array([0x22,0xff,0x22])])),/nicht lesbar/);
await assert.rejects(read({...draft,schritte:Array(251).fill({})}),/250/);
await assert.rejects(read({...draft,schritte:[{verlauf:[{formen:[{typ:'nummer'}]}]}]}),/Markierungen/);
await assert.rejects(read({...draft,schritte:[{kurztitel:'A'.repeat(121)}]}),/Schritt 1/);
