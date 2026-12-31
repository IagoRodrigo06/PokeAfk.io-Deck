'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),https=require('node:https'),{EventEmitter}=require('node:events');
const {NotificationCenter}=require('../src/deck/notifications'),{credentials,sendNtfy}=require('../src/deck/ntfy');
function fixture(){
 let now=Date.now(),state={},sent=[],discord=[],result={status:200};
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'deck-mobile-')),store={get:()=>state,set:(k,v)=>state[k]=v},cryptoStorage={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s).map(x=>x^91),decryptString:b=>Buffer.from(b).map(x=>x^91).toString()};
 const build=()=>new NotificationCenter({dir,store,cryptoStorage,now:()=>now,ntfyTransport:async(s,p)=>{sent.push([s,p]);return result;},transport:async(...a)=>{discord.push(a);return {status:200};}});
 let c=build();return {get c(){return c;},dir,state,sent,discord,advance:n=>now+=n,result:r=>result=r,restart(){c.stop();c=build();},close(){c.stop();fs.rmSync(dir,{recursive:true,force:true});}};
}
test('mobile setup: random secret, QR local, encrypted storage, explicit toggle, no disclosure in snapshot',async()=>{const f=fixture();try{
 const c=f.c;c.generateNtfy();const topic=c.mobile.topic();assert.match(topic,/^pokeafk-[a-f0-9]{40}$/);assert.equal(c.snapshot().config.ntfy,false);assert.equal(c.snapshot().mobile.configured,true);assert(c.mobile.qr().length>=29);assert(!JSON.stringify(c.snapshot()).includes(topic));assert(!JSON.stringify(f.state).includes(topic));assert(!fs.readFileSync(path.join(f.dir,'ntfy-connection.enc')).includes(Buffer.from(topic)));
 c.publish({category:'shiny',text:'Teste'});assert.equal(c.snapshot().mobile.queue,0);c.testNtfy();await new Promise(r=>setImmediate(r));assert.equal(f.sent.length,1);assert.equal(f.sent[0][1].priority,4);assert.equal(c.snapshot().mobile.status,'Teste aceito pelo ntfy');assert.throws(()=>c.testNtfy());
 c.configure({ntfy:true});f.advance(2000);const a=c.publish({category:'shiny',account:1,title:'Shiny!',text:'Kingdra',key:'a',priority:'high'});assert.equal(a.ntfy,'fila');await c.mobile.drain();assert.equal(a.ntfy,'enviado');assert.match(f.sent[1][1].message,/Conta 2 · Kingdra/);assert.equal(f.discord.length,0);assert.equal(c.publish({category:'shiny',text:'x',key:'a'}),null);
 f.restart();assert.equal(f.c.mobile.topic(),topic);assert.equal(f.c.snapshot().config.ntfy,true);assert.equal(f.c.snapshot().rows[0].ntfy,'enviado');
 }finally{f.close();}});
test('mobile filters, protected token and independent Discord destination; fake radar suppressed',async()=>{const f=fixture();try{
 const c=f.c;c.setNtfy('private-topic','tk_example');assert(c.snapshot().mobile.authenticated);assert(!JSON.stringify(c.snapshot()).includes('tk_example'));c.setWebhook('https://discord.com/api/webhooks/123456789012345678/'+'x'.repeat(40));c.configure({ntfy:true,discord:true,categories:{resource:{windows:true,discord:true,ntfy:false}}});
 assert.equal(c.publish({category:'resource',text:'Estoque'}).ntfy,'desativado');assert.equal(c.publish({category:'market',text:'Radar de teste',discordAllowed:false}).ntfy,'desativado');
 const r=c.publish({category:'market',text:'Preço · vendedor Alice',discordText:'Preço https://example.org/secret'});await c.mobile.drain();assert.equal(r.ntfy,'enviado');assert(!f.sent[0][1].message.includes('Alice'));assert(!f.sent[0][1].message.includes('https:'));assert.equal(f.sent[0][0].token,'tk_example');assert.equal(c.snapshot().queue,2);c.removeNtfy();assert.equal(c.snapshot().config.discord,true);assert.equal(c.snapshot().mobile.configured,false);
 }finally{f.close();}});
test('mobile rate limit, auth failure, no retries of uncertain sends, restart history',async()=>{const f=fixture();try{
 const c=f.c;c.generateNtfy();c.configure({ntfy:true});const a=c.publish({category:'health',text:'Desconectou'});f.result({status:429,retryAfter:2});await c.mobile.drain();assert.equal(a.ntfy,'fila');await c.mobile.drain();assert.equal(f.sent.length,1);f.advance(2100);f.result({status:403});await c.mobile.drain();assert.equal(a.ntfy,'falhou 403');assert.equal(c.snapshot().config.ntfy,false);
 c.configure({ntfy:true});f.advance(2000);f.result({status:0});const b=c.publish({category:'shiny',text:'Captura'});await c.mobile.drain();assert.equal(b.ntfy,'sem confirmação');f.advance(10000);await c.mobile.drain();assert.equal(f.sent.length,3);
 const d=c.publish({category:'shiny',text:'Pendente'});assert.equal(d.ntfy,'fila');f.restart();assert.equal(f.c.snapshot().rows[0].ntfy,'interrompido');
 }finally{f.close();}});
test('ntfy JSON POST fixed host, credentials rejected for URL injection, no redirect',async()=>{
 for(const t of ['','https://evil.example','a/b','a?b','x'.repeat(65)])assert.throws(()=>credentials(t));
 assert.throws(()=>credentials('foo','abc\r\nInjected'));
 const original=https.request;let url,opts,body;https.request=(u,o,cb)=>{url=u;opts=o;const req=new EventEmitter();req.destroy=()=>{};req.end=data=>{body=JSON.parse(data);const res=new EventEmitter();res.statusCode=302;res.headers={location:'https://other.example/'};res.resume=()=>{};cb(res);res.emit('end');};return req;};
 try{assert.equal((await sendNtfy({topic:'foo',token:'tk_x'},{title:'Pokémon',message:'Shiny',priority:4})).status,302);assert.equal(url,'https://ntfy.sh/');assert.equal(opts.method,'POST');assert.equal(opts.headers.Authorization,'Bearer tk_x');assert.deepEqual(body,{title:'Pokémon',message:'Shiny',priority:4,topic:'foo'});}finally{https.request=original;}
});
