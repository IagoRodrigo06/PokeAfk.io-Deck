'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {SocketTracker,accountBounds}=require('../src/lib/background');
const {Store}=require('../src/lib/store');
test('hidden account remains at a nonzero offscreen size and restores to visible cell',()=>{
 const first=accountBounds({x:30,y:40,w:820,h:610});
 const hidden=accountBounds(null,first.last);
 assert.equal(hidden.bounds.width,820);assert.equal(hidden.bounds.height,610);
 assert(hidden.bounds.x+hidden.bounds.width<0);assert(hidden.bounds.y+hidden.bounds.height<0);
 assert.deepEqual(accountBounds({x:12,y:34,w:900,h:700},hidden.last).bounds,{x:12,y:34,width:900,height:700});
});
test('sockets with same request ID in different workers remain independent',()=>{
 const t=new SocketTracker(),a=t.key('worker-a','1'),b=t.key('worker-b','1');t.created(a);t.created(b);t.opened(a);t.opened(b);
 assert(t.closed(a));assert(t.hasOpen());assert(!t.closed(a));assert(t.closed(b));assert(!t.hasOpen());
});
test('an unopened socket failure does not trigger reconnect of a running game',()=>{
 const t=new SocketTracker(),a=t.key('a','1'),b=t.key('b','2');t.created(a);t.opened(a);t.created(b);assert(!t.closed(b));assert(t.hasOpen());t.dropSession('a');assert(!t.hasOpen());
});
test('tray default migrates old app once and respects later user choice',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'deck-tray-'));try{
 const file=path.join(dir,'pokeafk-deck-dados.json');
 fs.writeFileSync(file,JSON.stringify({settings:{trayOnClose:false}}));
 const old=new Store(dir);assert.equal(old.get().settings.trayOnClose,true);
 old.get().settings.trayOnClose=false;old.close();
 const recent=new Store(dir);assert.equal(recent.get().settings.trayOnClose,false);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
