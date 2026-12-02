import assert from 'node:assert/strict';
import vm from 'node:vm';
import {handleRequest} from '../worker/index.js';
import {applicationSource,buildHtml} from '../scripts/build.mjs';

const origin = 'https://test.example';
const audience = '1'.repeat(64);
const cfg={AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-test-value',ACCESS_TEAM:'test-team',ACCESS_AUD:audience,AI_RATE_LIMIT:{limit:async()=>({success:true})}};
const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',keys.publicKey),kid:'local-test-key',alg:'RS256'};
const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
const now=Math.floor(Date.now()/1000);
async function token(overrides={}) {
  const head=encode({alg:'RS256',kid:jwk.kid,typ:'JWT'});
  const body=encode({iss:'https://test-team.cloudflareaccess.com',aud:[audience],type:'app',sub:'test-subject',email:'synthetic@example.test',iat:now,nbf:now,exp:now+300,...overrides});
  const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,Buffer.from(head+'.'+body));
  return head+'.'+body+'.'+Buffer.from(sig).toString('base64url');
}
const valid=await token();
const post=(body={kind:'taetigkeit',text:'Fiktives Teil 12 prüfen'},jwt=valid,headers={})=>new Request(origin+'/api/ki/optimize',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','Cf-Access-Jwt-Assertion':jwt,...headers},body:JSON.stringify(body)});
let calls=0, apiCalls=0, sent, suggestion='Teil 12 prüfen.', providerStatus=200, responseStatus='completed';
async function fakeFetch(url, options){
  calls++;
  if(url.endsWith('/cdn-cgi/access/certs'))return Response.json({keys:[jwk]});
  assert.equal(url,'https://api.openai.com/v1/responses');apiCalls++;
  assert.equal(options.headers.Authorization,'Bearer synthetic-test-value');
  sent=JSON.parse(options.body);
  return Response.json({status:responseStatus,output:[{type:'message',role:'assistant',content:[{type:'output_text',text:suggestion}]}]},{status:providerStatus});
}
const status=ctx=>handleRequest(new Request(origin+'/api/ki/status'),ctx,fakeFetch);
assert.deepEqual(await (await status({})).json(),{enabled:false});
assert.deepEqual(await (await status(cfg)).json(),{enabled:true});
assert.equal((await handleRequest(post(),{...cfg,AI_ENABLED:'false'},fakeFetch)).status,503);
assert.equal((await handleRequest(post(),{...cfg,AI_RATE_LIMIT:undefined},fakeFetch)).status,503);
assert.equal((await handleRequest(post(),{...cfg,OPENAI_API_KEY:undefined},fakeFetch)).status,503);
assert.equal(calls,0);
assert.equal((await handleRequest(post(undefined,'',{}),cfg,fakeFetch)).status,401);
assert.equal((await handleRequest(post(undefined,valid,{Origin:'https://other.example'}),cfg,fakeFetch)).status,403);
assert.equal((await handleRequest(post(undefined,await token({aud:['another']})),cfg,fakeFetch)).status,401);
assert.equal((await handleRequest(post(undefined,await token({exp:now-1})),cfg,fakeFetch)).status,401);
assert.equal((await handleRequest(post(undefined,await token({type:'org'})),cfg,fakeFetch)).status,401);
assert.equal((await handleRequest(post(undefined,valid.slice(0,-14)+'abcdefghijklmn'),cfg,fakeFetch)).status,401);
assert.equal(apiCalls,0);
const rateLimited={...cfg,AI_RATE_LIMIT:{limit:async()=>({success:false})}};
assert.equal((await handleRequest(post(),rateLimited,fakeFetch)).status,429);
assert.equal((await handleRequest(post({kind:'taetigkeit',text:'x'.repeat(3001)}),cfg,fakeFetch)).status,400);
assert.equal((await handleRequest(post({kind:'sicherheit',text:'x',photo:'not allowed'}),cfg,fakeFetch)).status,400);
assert.equal(apiCalls,0);
const ok=await handleRequest(post(),cfg,fakeFetch);assert.equal(ok.status,200);assert.equal(ok.headers.get('Cache-Control'),'no-store');
assert.deepEqual(await ok.json(),{suggestion:'Teil 12 prüfen.'});
assert.equal(sent.model,'gpt-6-luna');assert.equal(sent.store,false);assert.equal(sent.max_output_tokens,1000);
assert.deepEqual(JSON.parse(sent.input),{kind:'taetigkeit',text:'Fiktives Teil 12 prüfen'});
assert.match(sent.instructions,/Erfinde keine Tätigkeiten/);assert.match(sent.instructions,/Korrigiere ausschließlich Rechtschreibung/);
// Secrets Store binding is never read for status, unauthenticated, disabled,
// malformed or rate-limited requests. A valid request resolves it once.
let secretReads=0;
const storeCfg={...cfg,OPENAI_API_KEY:{get:async()=>{secretReads++;return 'synthetic-test-value';}}};
assert.deepEqual(await (await status(storeCfg)).json(),{enabled:true});assert.equal(secretReads,0);
assert.equal((await handleRequest(post(undefined,''),storeCfg,fakeFetch)).status,401);
assert.equal((await handleRequest(post(),{...storeCfg,AI_ENABLED:'false'},fakeFetch)).status,503);
assert.equal((await handleRequest(post(),{...storeCfg,AI_RATE_LIMIT:rateLimited.AI_RATE_LIMIT},fakeFetch)).status,429);
assert.equal((await handleRequest(post({kind:'taetigkeit',text:''}),storeCfg,fakeFetch)).status,400);
assert.equal(secretReads,0);
const viaStore=await handleRequest(post(),storeCfg,fakeFetch);
assert.equal(viaStore.status,200);assert.deepEqual(await viaStore.json(),{suggestion:'Teil 12 prüfen.'});assert.equal(secretReads,1);
const previousApiCalls=apiCalls;
for(const bad of [{get:async()=>null},{get:async()=>''},{get:async()=>{throw new Error('synthetic store unavailable');}}]){
  const unavailable=await handleRequest(post(),{...storeCfg,OPENAI_API_KEY:bad},fakeFetch);
  assert.equal(unavailable.status,503);assert.ok(!(await unavailable.text()).includes('synthetic'));assert.equal(apiCalls,previousApiCalls);
}
suggestion='Teil 13 prüfen.';assert.equal((await handleRequest(post(),cfg,fakeFetch)).status,422);
responseStatus='incomplete';assert.equal((await handleRequest(post(),cfg,fakeFetch)).status,422);
providerStatus=429;assert.equal((await handleRequest(post(),cfg,fakeFetch)).status,503);
assert.equal((await handleRequest(new Request(origin+'/api/ki/optimize'),cfg,fakeFetch)).status,405);

// The actual browser code, with only DOM and API calls simulated. No live
// provider requests, user content or valid credentials are used by tests.
const nodes=new Map();let message, events=0, statusCalls=0, posts=0, body;
const make=id=>({id,value:'',textContent:'',dataset:{},hidden:false,disabled:false,focus(){},showModal(){this.open=true;},close(){this.open=false;},dispatchEvent(){events++;}});
const ctx=vm.createContext({console,Event,AbortController,AbortSignal,setTimeout,clearTimeout,document:{getElementById(id){if(!nodes.has(id))nodes.set(id,make(id));return nodes.get(id);}},fetch:async(url,options)=>{
  if(url.endsWith('/status')){statusCalls++;assert.equal(options.body,undefined);return Response.json({enabled:true});}
  posts++;body=JSON.parse(options.body);return Response.json({suggestion:'Fiktiver optimierter Text.'});
}});
vm.runInContext(await applicationSource(),ctx);const run=code=>vm.runInContext(code,ctx);
ctx.statusFn=(text)=>{message=text;};
run('ready=true;setStatus=statusFn; $("taetigkeit-1").value="Fiktiver Text"; $("taetigkeit-2").value="Unberührter Text"; $("freigegebenDurch").value="Fiktive Freigabe"; $("freigegebenDatum").value="2026-12-01";');
await run('openAiDialog("taetigkeit-1")');assert.equal(statusCalls,1);assert.equal(posts,0);
await run('generateAiSuggestion()');assert.equal(posts,1);assert.deepEqual(body,{kind:'taetigkeit',text:'Fiktiver Text'});
assert.equal(run('$("taetigkeit-1").value'),'Fiktiver Text');assert.equal(run('$("taetigkeit-2").value'),'Unberührter Text');
run('closeAiSession()');assert.equal(run('$("freigegebenDurch").value'),'Fiktive Freigabe');assert.equal(events,0);
await run('openAiDialog("taetigkeit-1")');await run('generateAiSuggestion()');run('$("taetigkeit-1").value="Zwischenzeitlich bearbeitet"; applyAiSuggestion()');
assert.equal(run('$("taetigkeit-1").value'),'Zwischenzeitlich bearbeitet');assert.match(run('$("aiMessage").textContent'),/inzwischen geändert/);
run('closeAiSession();');await run('openAiDialog("taetigkeit-1")');await run('generateAiSuggestion()');
run('$("aiResult").value="Manuell korrigierter Vorschlag."; applyAiSuggestion();');
assert.equal(run('$("taetigkeit-1").value'),'Manuell korrigierter Vorschlag.');assert.equal(run('$("freigegebenDurch").value'),'');assert.equal(run('$("freigegebenDatum").value'),'');assert.equal(events,1);assert.match(message,/Fachliche Freigabe/);
run('closeAiSession(); $("psaFeld").value="Fiktiver Sicherheitshinweis.";');await run('openAiDialog("psaFeld")');await run('generateAiSuggestion()');assert.deepEqual(body,{kind:'sicherheit',text:'Fiktiver Sicherheitshinweis.'});run('closeAiSession()');
const html=await buildHtml();assert.match(html,/data-ai-field="psaFeld"/);assert.match(html,/data-ai-field="' \+ id\('taetigkeit'\)/);assert.ok(!html.includes('api.openai.com')&&!html.includes('OPENAI_API_KEY'));
console.log('PASS: optionale KI, geschützter Worker, Datenminimierung, Kostenbremse, Zahlenprüfung, isolierte Textvorschläge, manuelle Übernahme und Freigabe-Rücksetzung.');
