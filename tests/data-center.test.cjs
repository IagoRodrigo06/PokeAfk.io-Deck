'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {DataCenter,shape,RESOURCES}=require('../src/deck/data-center');
const sniff=require('../src/lib/sniffer');
const {DEFAULTS}=require('../src/lib/store');
function fixture(now=Date.now){
 const d=DEFAULTS(); const store={get:()=>d,set:(k,v)=>d[k]=v};
 d.teams[0]={team:[{dex:26,lv:173,ivs:[31,0,31,31,31,31],uid:'private-uid',nick:'private-nick'}],box:[],at:100};
 d.bags[0]={money:1000,gems:2,items:{'poke-ball':12},at:123,token:'private-token'};
 d.xpLog[0]=[[100,120,1250]];
 d.sessions[0]=[{start:10,hunt:'Test',minutes:10,xpTrainer:300,xpMon:400}];
 const accounts=()=>[{status:'online',loaded:true,ws:true,trainer:{lv:120,xp:1500,name:'private-name',token:'private-token'}},{}];
 const market=()=>[{kind:'mon',account:0,dex:26,lv:20,iv:186,ivs:[31,31,31,31,31,31],price:1000,seller:'private-seller'},{kind:'item',account:1,item:'poke-ball',price:2}];
 return {d,create:()=>new DataCenter({store,accounts,market,events:()=>({raid:{at:100,phase:'active'},guilds:{0:{at:1,done:false},1:null},secret:'private-event'}),now})};
}
test('observation is bounded, aggregate only, persists and respects pause',()=>{
 let now=123000;const f=fixture(()=>now),c=f.create();
 try{
  c.observe(0,{t:'me',trainer:{lv:120,name:'private-name',password:'private-secret',token:'private-token'},party:[{dex:26,lv:173}]});
  c.observe(1,{t:'me',trainer:{lv:121}});now+=60001;c.observe(0,{t:'me',team:[{dex:26}]});
  assert.equal(c.messages()[0].count,3);assert.deepEqual(c.messages()[0].accounts,[2,1,0,0]);assert.equal(c.messages()[0].samples.length,2);
  assert(!/private-|password|token/.test(JSON.stringify(c.messages())));
  assert.equal(c.messages(2).length,1);assert.equal(c.messages(3).length,0);
  c.setCapture(false);c.observe(0,{t:'ignored'});assert.equal(c.status().sessionCount,3);
  const restored=f.create();try{assert.equal(restored.status().capture,false);assert.equal(restored.status().total,3);}finally{restored.stop();}
  c.setCapture(true);for(let i=0;i<130;i++)c.observe(0,{t:'type'+i});assert.equal(c.status().types,120);assert(c.status().overflow>0);
  c.clear();assert.equal(c.status().total,0);assert.equal(f.d.teams[0].team.length,1);
 }finally{c.stop();}
});
test('normalized data excludes identifiers and unknown data is not fabricated',()=>{
 const c=fixture().create();try{
  assert.equal(c.data('accounts',1)[0].level,120);assert.equal(c.data('accounts',2)[0].boxSize,null);
  assert.deepEqual(c.data('pokemon',1)[0].team[0].ivs,[31,0,31,31,31,31]);assert.equal(c.data('economy',2)[0].money,null);
  assert.equal(c.data('market',1)[0].iv,186);assert.equal(c.data('market',2)[0].item,'poke-ball');
  assert.equal(c.data('hunts',1)[0].sessions[0].xpPokemon,400);assert.equal(c.data('events',1).observed.guilds.length,1);
  for(const r of RESOURCES)assert(!JSON.stringify(c.data(r)).includes('private-'),r);
  assert.throws(()=>c.data('accounts',5));assert.throws(()=>c.data('unknown'));
 }finally{c.stop();}
});
function request(url,{token,method='GET',headers={}}={}){return new Promise((resolve,reject)=>{
 const req=http.request(url,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...headers}},res=>{let data='';res.on('data',s=>data+=s);res.on('end',()=>resolve({code:res.statusCode,body:JSON.parse(data)}));});req.on('error',reject);req.end();
});}
test('API binds loopback, requires temporary token, rejects writes and browser origin',async()=>{
 const c=fixture().create();try{
  assert.equal(c.status().api.running,false);assert.throws(()=>c.key());
  const {api}=await c.startApi();const token=c.key();assert.equal(token.length,64);assert.match(api.url,/^http:\/\/127\.0\.0\.1:\d+\/api\/v1$/);
  const url=api.url+'/pokemon?account=1';assert.equal((await request(url)).code,401);assert.equal((await request(url,{token:'x'})).code,401);
  const got=await request(url,{token});assert.equal(got.code,200);assert.equal(got.body.data[0].team[0].dex,26);
  assert.equal((await request(url,{token,method:'POST'})).code,405);
  assert.equal((await request(url,{token,headers:{Origin:'https://example.com'}})).code,403);
  assert.equal((await request(url,{token,headers:{Host:'example.com'}})).code,403);
  assert.equal((await request(api.url+'/accounts?account=5',{token})).code,400);
  assert.equal((await request(api.url+'/nope',{token})).code,404);
  c.stopApi();assert.equal(c.status().api.running,false);assert.throws(()=>c.key());await c.startApi();assert.notEqual(c.key(),token);
 }finally{c.stop();}
});
test('market preserves per-stat IVs; automatic route module is removed and Hunts retained',()=>{
 const m=sniff.extractListings({t:'marketMons',list:[{id:'a',price:1000,mon:{dex:26,lv:10,ivs:[31,31,31,31,31,31]}}]});
 assert.equal(m[0].iv,186);assert.deepEqual(m[0].ivs,[31,31,31,31,31,31]);
 const src=path.join(__dirname,'../src');for(const f of ['deck/route-deck.js','deck/route-page.js','ui/route-deck-ui.js'])assert(!fs.existsSync(path.join(src,f)));
 const html=fs.readFileSync(path.join(src,'ui/index.html'),'utf8');assert(html.includes('data-tab="dados"'));assert(html.includes('Simular uma rota'));assert(!html.includes('data-tab="rota"'));
});
