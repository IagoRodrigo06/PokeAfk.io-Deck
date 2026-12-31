'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const events=require('../src/lib/eventos'),{Store,DEFAULTS}=require('../src/lib/store');
const root=path.join(__dirname,'..');
test('seasonal dates cannot trigger Deck event cards or notices; normal events remain',()=>{
 const now=Date.UTC(2026,11,30,20),old={natal:{start:now-86400000,end:now+1000},buffs:[{id:'x',kind:'xp',from:now-1000,until:now+1000,pct:10}]};
 assert.equal(events.readEvent({t:'natal',start:now-1,end:now+1},now),null);
 assert(!events.KINDS.includes('natal'));
 for(const at of [now,Date.UTC(2027,0,1),Date.UTC(2027,0,7)]) assert(!events.listEvents(at,old).some(x=>x.kind==='natal'));
 assert(!events.dueNotices(now,old).some(x=>x.kind==='natal'));
 for(const k of ['invasao','raidguilda','guerra','copa','bonus'])assert(events.listEvents(now,old).some(x=>x.kind===k));
 assert(events.dueNotices(now,old).some(x=>x.kind==='bonus'));
});
test('old preference migration removes only festival controls, preserving account settings',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'deck-identity-'));try{
  const d=DEFAULTS();d.accounts[0].name='My account';d.settings.anoNovo=true;d.settings.evOff=['natal','guerra'];d.settings.trayOnClose=false;d.settings.muteGame=true;d.feed=[{text:'Old history'}];
  fs.writeFileSync(path.join(dir,'pokeafk-deck-dados.json'),JSON.stringify(d));
  const s=new Store(dir);assert(!Object.hasOwn(s.get().settings,'anoNovo'));assert.deepEqual(s.get().settings.evOff,['guerra']);assert.equal(s.get().accounts[0].name,'My account');assert.equal(s.get().settings.trayOnClose,false);assert.equal(s.get().settings.muteGame,true);assert.equal(s.get().feed[0].text,'Old history');s.close();
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('no seasonal renderer entry point and permanent icon supplied to tray and all windows',()=>{
 const html=fs.readFileSync(path.join(root,'src/ui/index.html'),'utf8'),js=fs.readFileSync(path.join(root,'src/main.js'),'utf8');
 assert(!/anonovo\.js|id="ano(?:Ctl|Seg)?"/i.test(html));assert(!fs.existsSync(path.join(root,'src/ui/anonovo.js')));
 assert(js.includes("app.on('browser-window-created'"));assert(js.includes('window.setIcon(appIcon())'));
 const code=js.slice(js.indexOf('let brandedIcon;'),js.indexOf("app.on('browser-window-created'"))+js.slice(js.indexOf('function ensureTray(){'),js.indexOf('function createWindow()'));
 const pixels=fs.readFileSync(path.join(root,'assets/app-icon.png'));const icon={isEmpty:()=>false};let reads=0,images=0,created=0;
 const ctx={ICON:'expected',fs:{readFileSync:p=>{assert.equal(p,'expected');reads++;return pixels;}},nativeImage:{createFromBuffer:b=>{assert.deepEqual(b,pixels);return icon;}},tray:null,Tray:class{constructor(i){assert.equal(i,icon);created++;}isDestroyed(){return false;}setImage(i){assert.equal(i,icon);images++;}setToolTip(){}setContextMenu(){}on(){}},Menu:{buildFromTemplate:()=>null},showWin(){},hideToTray(){},notifications:null};
 vm.createContext(ctx);vm.runInContext(code+';ensureTray();ensureTray();',ctx);assert.equal(created,1);assert.equal(reads,1);assert.equal(images,2);
});
