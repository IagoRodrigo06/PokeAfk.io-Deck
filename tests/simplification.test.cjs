'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {DataCenter,RESOURCES}=require('../src/deck/data-center');
const {DEFAULTS}=require('../src/lib/store');
const code=p=>fs.readFileSync(path.join(__dirname,'../src',p),'utf8');
test('retired capture manager has no navigation, polling or IPC; remaining bridge matches main',async()=>{
 const html=code('ui/index.html'),main=code('main.js');
 assert.doesNotMatch(html,/tab-capturas|data-tab="capturas"|capture-ui\.js/);
 assert.match(html,/Capturas e shinies/);
 assert.doesNotMatch(main,/captureManager|PANEL_JS|capturePollAt/);
 const handlers=new Map(),sender={mainFrame:{routingId:1,processId:1}};
 const body=main.slice(main.indexOf('function ipc() {'),main.indexOf('\nfunction radarTest()'));
 vm.runInNewContext(body+'\nipc();',{ipcMain:{handle:(name,fn)=>handlers.set(name,fn),on(){}},win:{webContents:sender,isDestroyed:()=>false}});
 let sky;const invoked=[];
 vm.runInNewContext(code('preload.js'),{require:()=>({ipcRenderer:{invoke:(name)=>{invoked.push(name);return Promise.resolve({ok:true});}},contextBridge:{exposeInMainWorld:(k,v)=>{sky=v;}}})});
 for(const name of handlers.keys())if(name.startsWith('deck:'))await sky.deck(name.slice(5),{account:1});
 assert(invoked.includes('deck:dashboard-query'));
 for(const op of ['capture-query','capture-config','capture-export']){assert(!handlers.has('deck:'+op));await assert.rejects(sky.deck(op),/Ação desconhecida/);}
 await assert.rejects(handlers.get('deck:dashboard-query')({sender:{},senderFrame:{}},{}),/restrita/);
});
test('historical capture data still available through hunts, old manager data untouched',()=>{
 const d=DEFAULTS();d.captureManager={legacy:true};d.catches[0]=[{t:100,kind:'catch',dex:230,lv:12,shiny:true,iv:186}];
 const c=new DataCenter({store:{get:()=>d,set:(k,v)=>d[k]=v},accounts:()=>[{},{},{},{}],market:()=>[],events:()=>({})});
 try{assert(!RESOURCES.includes('captures'));assert.throws(()=>c.data('captures',1),/desconhecido/);const h=c.data('hunts',1);assert.equal(h[0].captures[0].dex,230);assert.equal(h[0].captures[0].shiny,true);assert.deepEqual(d.captureManager,{legacy:true});}finally{c.stop();}
});
