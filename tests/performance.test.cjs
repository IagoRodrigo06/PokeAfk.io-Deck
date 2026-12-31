'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {cleanPerformance,performanceState,shouldDraw,ViewDrawing,ResourceMonitor}=require('../src/deck/performance');
test('automatic tray mode preserves chosen mode and restores it after show',()=>{
 const cfg=cleanPerformance({mode:'maximum',autoTray:true});assert.equal(performanceState(cfg,false).effective,'maximum');assert.equal(performanceState(cfg,true).effective,'economy');assert.equal(performanceState(cfg,false).effective,'maximum');assert.equal(performanceState({...cfg,autoTray:false},true).effective,'maximum');
 assert.equal(performanceState({mode:'invalid'},false).effective,'balanced');assert.equal(cleanPerformance({hideRendering:'yes'}).hideRendering,false);
});
test('view display opt-in protects visible, synchronized, popout and individually protected accounts',()=>{
 const s=performanceState({mode:'economy',hideRendering:true,protect:[true,false,false,false]},true);
 assert.equal(shouldDraw(s,{slot:0}),true);assert.equal(shouldDraw(s,{slot:1}),false);
 for(const flags of [{visible:true},{popout:true},{sync:true},{slot:'extra'}])assert.equal(shouldDraw(s,{slot:1,...flags}),true);
 assert.equal(shouldDraw(performanceState({mode:'economy'},true),{slot:1}),true);
 assert.equal(shouldDraw(performanceState({mode:'balanced',hideRendering:true},false),{slot:1}),true);
 const values=[],view={setVisible(v){values.push(v);},webContents:{close(){throw Error('must not close');},setBackgroundThrottling(){throw Error('must not throttle');}}};
 const draw=new ViewDrawing();draw.apply(view,false);draw.apply(view,false);draw.apply(view,true);assert.deepEqual(values,[false,true]);
});
test('monitor reports CPU intervals, shared renderer PID, total memory once and GPU process not utilization',()=>{
 let now=10000,usage=4;
 const wc={isDestroyed:()=>false,getOSProcessId:()=>10};
 const refs=()=>[{kind:'account',slot:0,label:'Principal',wc,connected:true},{kind:'account',slot:1,label:'Alt 01',wc,connected:true},{kind:'account',slot:2,label:'Alt 02',wc:null}];
 const metrics=()=>[{pid:10,type:'Tab',creationTime:1,cpu:{percentCPUUsage:6,cumulativeCPUUsage:usage},memory:{workingSetSize:102400,privateBytes:50000}},{pid:20,type:'GPU',creationTime:1,cpu:{percentCPUUsage:2,cumulativeCPUUsage:usage},memory:{workingSetSize:20480,privateBytes:10000}}];
 const m=new ResourceMonitor({metrics,refs,now:()=>now,cores:()=>4,totalmem:()=>8*1024**3,freeMem:()=>4*1024**3});
 const first=m.sample();assert.equal(first.cpu,null);assert.equal(first.ramKiB,122880);assert(first.accounts[0].shared);assert.equal(first.accounts[2].ramKiB,null);assert.equal(first.gpu.utilization,null);
 now+=5000;usage+=1;const second=m.sample();assert.equal(second.cpu,8);assert.equal(second.machineCpu,10);assert.equal(second.gpu.ramKiB,20480);assert.equal(second.accounts[0].machineCpu,5);assert.equal(second.sampleSeconds,5);
});
test('actual preload invokes registered performance IPC handlers and stores selected mode',async()=>{
 const src=path.join(__dirname,'../src'),code=p=>fs.readFileSync(path.join(src,p),'utf8');
 const main=code('main.js'),body=main.slice(main.indexOf('function ipc() {'),main.indexOf('\nfunction radarTest()'));
 const handlers=new Map(),sender={mainFrame:{routingId:1,processId:1}},event={sender,senderFrame:sender.mainFrame};let saved,published=0,sky;
 const ctx={ipcMain:{handle:(k,fn)=>handlers.set(k,fn),on(){}},win:{webContents:sender,isDestroyed:()=>false},performanceConfig:cleanPerformance(),cleanPerformance,deckPerformance:()=>performanceState(ctx.performanceConfig,false),resourceMonitor:{sample:()=>({accounts:[],processes:[]})},store:{set:(key,value)=>{assert.equal(key,'deckPerformance');saved=value;}},publishPerformance:()=>published++};
 vm.runInNewContext(body+'\nipc();',ctx);
 vm.runInNewContext(code('preload.js'),{require:()=>({ipcRenderer:{invoke:(ch,p)=>handlers.get(ch)(event,p)},contextBridge:{exposeInMainWorld:(_k,v)=>sky=v}})});
 const r=await sky.deck('performance-config',{mode:'economy',hideRendering:true});assert(r.ok);assert.equal(r.data.effective,'economy');assert.equal(saved.hideRendering,true);assert.equal(published,1);
 assert((await sky.deck('performance-get')).ok);assert.match(main,/backgroundThrottling: false/);assert.match(main,/wc\.setBackgroundThrottling\(false\)/);
});
test('performance UI renders metrics, handles controls and skips hidden polling',async()=>{
 const src=path.join(__dirname,'../src/ui'),html=fs.readFileSync(path.join(src,'index.html'),'utf8'),nodes=new Map();
 class Node{constructor(){this.children=[];this.dataset={};this.classList={toggle(){}};this.checked=false;this.textContent='';}append(...n){this.children.push(...n);}replaceChildren(...n){this.children=n;}setAttribute(){}}
 for(const m of html.matchAll(/\bid="([^"]+)"/g))nodes.set(m[1],new Node());
 const modeButtons=['maximum','balanced','economy'].map(mode=>Object.assign(new Node(),{dataset:{perfMode:mode}}));
 let state=performanceState({mode:'balanced'},false),listener,saved,window={};
 const ctx={window,document:{getElementById:id=>nodes.get(id),createElement:()=>new Node(),querySelectorAll:s=>s==='[data-perf-mode]'?modeButtons:nodes.get('perfProtect').children.map(l=>l.children[0])},sky:{onPerformance:f=>listener=f,deck:async(action,p)=>{if(action==='performance-config'){saved=p;state=performanceState(p,false);return {ok:true,data:state};}return {ok:true,data:{state,metrics:{at:Date.now(),processCount:1,ramKiB:102400,gpu:{ramKiB:2048},accounts:[{name:'Principal',connected:true,loaded:true,ramKiB:102400,drawing:true}],processes:[]}}};}},S:{store:{accounts:[{name:'Principal'}]}},Date,setInterval(){}};
 vm.runInNewContext(fs.readFileSync(path.join(src,'performance-ui.js'),'utf8'),ctx);await new Promise(r=>setImmediate(r));
 window.DeckPerformance.tab('ajustes');window.DeckPerformance.view('perf');await new Promise(r=>setImmediate(r));assert.equal(nodes.get('perfMetrics').children.length,4);
 modeButtons[2].onclick();nodes.get('perfHide').checked=true;nodes.get('perfHide').onchange();await nodes.get('perfSave').onclick();assert.equal(saved.mode,'economy');assert(saved.hideRendering);
 listener(performanceState(saved,true));assert.equal(window.DeckPerformance.allowPoll('dashboard'),false);listener(performanceState(saved,false));assert.equal(window.DeckPerformance.allowPoll('dashboard'),true);
});
