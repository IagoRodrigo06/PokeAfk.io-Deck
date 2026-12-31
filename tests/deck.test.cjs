'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const old=Module._load;
const electron={app:{once(){},getPath(){return require('os').tmpdir();}},ipcMain:{handle(){}},BrowserWindow:class{},WebContentsView:class{},session:{},dialog:{}};
Module._load=function(id,...args){return id==='electron'?electron:old.call(this,id,...args)};
const {LiveDeck,parseChannel,cleanConfig}=require('../src/deck/live-deck');
const {LiveRewards,validRule}=require('../src/deck/live-rewards');
const {validateCommand}=require('../src/deck/idledeck-input-api');
const {applyShim}=require('../src/deck/ext-shim');
const {ExtensionsDeck}=require('../src/deck/extensions-deck');
Module._load=old;
test('accepted channel formats; invalid URL/domain rejected',()=>{assert.equal(parseChannel('twitch','https://www.twitch.tv/TestChannel'),'testchannel');assert.equal(parseChannel('kick','@test-channel'),'test-channel');assert.equal(parseChannel('twitch','https://evil.test/x'),null);assert.equal(parseChannel('twitch','https://twitch.tv/login'),null);assert.equal(parseChannel('twitch','a-b'),null);});
test('cleaned config limits and unique channels',()=>{const c={id:'a',platform:'twitch',slotId:'0',channel:'tester'};const d=cleanConfig({enabled:true,limit:100,checkMin:1,channels:[c,{...c,id:'b'},{...c,slotId:'bad'}]});assert.equal(d.channels.length,1);assert.equal(d.limit,2);assert.equal(d.checkMin,1);});
test('queue prioritizes and releases offline channels',()=>{const data={};const deck=new LiveDeck({store:{get:()=>data,set:(k,v)=>data[k]=v},win:()=>null,send(){}});deck.open=c=>{deck.runs.set(c.id,{...c});};deck.close=id=>deck.runs.delete(id);deck.configure({enabled:true,limit:1});deck.add({platform:'twitch',channel:'alpha',slotId:'0'});deck.add({platform:'twitch',channel:'beta',slotId:'0'});deck.add({platform:'kick',channel:'gamma',slotId:'0'});const [a,b,c]=deck.config.channels;assert.deepEqual([...deck.runs.keys()],[a.id,c.id]);deck.runtimeOf(a.id).retryAt=Date.now()+60000;deck.reconcile();assert(deck.runs.has(b.id));assert(!deck.runs.has(a.id));deck.configure({enabled:false});assert.equal(deck.runs.size,0);});
test('rules are capped and validated',()=>{assert.equal(validRule('Boost',200,2,5).cost,200);assert.equal(validRule('Boost',200,21,5),null);assert.equal(validRule('Boost',0,1,5),null);});
test('input API only accepts bounded input methods',()=>{const good=validateCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:3,y:5});assert.equal(good.x,3);assert.throws(()=>validateCommand('Runtime.evaluate',{expression:'1+1'}));assert.throws(()=>validateCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:-1,y:3}));});
test('opt-in classic background generated without duplicate worker',()=>{const files=new Map([['manifest.json',Buffer.from(JSON.stringify({manifest_version:3,name:'Test',version:'1',permissions:['debugger'],background:{service_worker:'worker.js'}}))],['idledeck-input.json',Buffer.from('{"api":1,"background":"page"}')],['worker.js',Buffer.from('/* worker */')]]);const patched=applyShim(files);assert(patched.has('idledeck-input-background.html'));assert(!JSON.parse(patched.get('manifest.json')).background);});
test('extension assignment remains per account',()=>{const id='a'.repeat(32);const e=new ExtensionsDeck({store:{get:()=>({deckExtensions:[{id,version:'0.1.2.3',hash:'a'.repeat(64),slots:[1]}],accounts:[{},{name:'Alt'}]}),set(){}},win:()=>null,gameWc:()=>null,partition:()=>'',send(){}});assert.equal(e.slot(0).extensions.length,0);assert.equal(e.slot(1).extensions[0].id,id);assert.equal(e.slot(4),null);});
test('four accounts load independently; changing one reloads only that account',async()=>{
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),local=require('../src/deck/ext-local');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'deck-ext-test-'));
 const id='b'.repeat(32),version='0.1.2.3',files=new Map([['manifest.json',Buffer.from('{"name":"test","version":"1","manifest_version":3}')]]),hash=local.contentVersion(files).sha256;
 const data={accounts:[{},{},{},{}],deckExtensions:[{id,version,hash,name:'test',slots:[0]}]}, calls=[],sessions=new Map(),wcs=Array.from({length:4},(_,i)=>({isDestroyed:()=>false,getURL:()=> 'https://pokeafk.io/#play',reload:()=>calls.push(i)}));
 electron.session.fromPartition=part=>{if(!sessions.has(part)){const all=[];sessions.set(part,{extensions:{getAllExtensions:()=>all,loadExtension:async dir=>{assert(fs.existsSync(path.join(dir,'manifest.json')));const e={id,path:dir};all.push(e);return e;},removeExtension:id=>{const i=all.findIndex(x=>x.id===id);if(i>=0)all.splice(i,1);}}});}return sessions.get(part);};
 const deck=new ExtensionsDeck({store:{get:()=>data,set:(k,v)=>data[k]=v},win:()=>null,gameWc:i=>wcs[i],partition:i=>'persist:test'+i,send(){}});deck.root=root;
 try{
  const source=deck.versionDir(id,version);fs.mkdirSync(source,{recursive:true});fs.writeFileSync(path.join(source,'manifest.json'),files.get('manifest.json'));
  await deck.prepare(0);assert.deepEqual(calls,[]);
  for(let i=1;i<4;i++){await deck.toggle(i,id,true);assert.equal(deck.state()[0].runtime[i].status,'reloading');await deck.prepare(i);}
  assert.deepEqual(calls,[1,2,3]);assert.equal(new Set([...sessions.values()].map(s=>s.extensions.getAllExtensions()[0].path)).size,4);
  assert(deck.state()[0].runtime.every(r=>r.status==='loaded'));
  await deck.reload(2);await deck.prepare(2);assert.deepEqual(calls,[1,2,3,2]);
  await deck.toggle(1,id,false);assert.equal(deck.state()[0].runtime[1].status,'disabled');assert(deck.ses(0).extensions.getAllExtensions().length===1);assert.deepEqual(calls,[1,2,3,2,1]);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
