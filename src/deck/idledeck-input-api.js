"use strict";
// Generic, opt-in extension input bridge. No game code and no web-page IPC.
const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const PAGE = "idledeck-input-background.html";
const CHANNEL = "idledeck-input:request";
const EVENT = "idledeck-input:detached";
const clients = new Map();
const owners = new Map();
const managers = new WeakMap();
const extensionURL = id => `chrome-extension://${id}/${PAGE}`;
const fail = msg => { throw new Error(msg); };
const cleanText = (v, n=128) => String(v ?? "").replace(/[\x00-\x1f\x7f]/g," ").slice(0,n);
function webOrigin(url) {
  try {const u=new URL(url); return ["https:","http:"].includes(u.protocol)?u.origin:null;} catch {return null;}
}
function active(client) {
  if (client.closed || client.win.isDestroyed() || client.win.webContents.isDestroyed()) return false;
  const slot=client.manager.o.findSlot(client.slotId);
  const item=slot?.extensions?.find(x=>x.id===client.id && x.version===client.version && x.enabled);
  if (!item) return false;
  return !!client.ses.extensions.getAllExtensions().find(x=>x.id===client.id);
}
function target(client) {
  if (!active(client)) fail("Extensão desativada ou conta encerrada.");
  const wc=client.manager.o.gameWc?.(client.slotId);
  if (!wc || wc.isDestroyed() || wc.session!==client.ses || !webOrigin(wc.getURL())) fail("Abra uma página HTTP(S) na conta correspondente.");
  return wc;
}
function sameTarget(client,wc,origin) {
  return active(client) && !wc.isDestroyed() && client.manager.o.gameWc?.(client.slotId)===wc && wc.session===client.ses && webOrigin(wc.getURL())===origin;
}
function validSender(event,client) {
  if(!client || !active(client) || event.sender!==client.win.webContents) return false;
  const f=event.senderFrame, m=event.sender.mainFrame;
  return !!f && !!m && f.processId===m.processId && f.routingId===m.routingId && f.url===extensionURL(client.id) && event.sender.getURL()===extensionURL(client.id);
}
async function authorize(client,wc) {
  const origin=webOrigin(wc.getURL());
  if (!origin) fail("Origem não autorizada.");
  if(client.grants.get(origin)===false) fail("Permissão negada. Desative e reative a extensão para solicitar novamente.");
  if(client.grants.get(origin)===true) return origin;
  if(!client.pending.has(origin)) {
    const slot=client.manager.o.findSlot(client.slotId);
    const opts={type:"warning",title:"IdleDeck — Permissão de entrada",message:`Autorizar ${cleanText(client.name)} a controlar mouse e teclado?`,detail:`Conta: ${cleanText(slot?.name||client.slotId)}\nSite: ${origin}\n\nA autorização permite ações automatizadas nesta conta e neste site até fechar/desativar a extensão. Não permite leitura de cookies, execução de JavaScript via depurador ou acesso a outras contas.`,buttons:["Não permitir","Autorizar nesta sessão"],defaultId:0,cancelId:0,noLink:true};
    const promise=(async()=>{
      const parent=client.manager.o.mainWin?.();
      const r=parent && !parent.isDestroyed()?await dialog.showMessageBox(parent,opts):await dialog.showMessageBox(opts);
      if(!sameTarget(client,wc,origin)) fail("A conta ou página mudou durante a autorização.");
      const yes=r.response===1; client.grants.set(origin,yes); return yes;
    })();
    client.pending.set(origin,promise);
    promise.finally(()=>client.pending.delete(origin)).catch(()=>{});
  }
  if(!await client.pending.get(origin)) fail("Permissão negada pelo usuário.");
  if(!sameTarget(client,wc,origin)) fail("A conta ou página mudou.");
  return origin;
}
function notify(client,tabId,reason){
  try {if(!client.win.isDestroyed())client.win.webContents.send(EVENT,{tabId},reason);}catch{}
}
function release(state,reason="canceled_by_user",notifyClient=true) {
  if(!state || owners.get(state.wc.id)!==state) return;
  owners.delete(state.wc.id); state.valid=false; clearTimeout(state.timer);
  const wc=state.wc;
  try{wc.removeListener("did-start-navigation",state.navigation);wc.removeListener("render-process-gone",state.gone);wc.removeListener("destroyed",state.gone);wc.debugger.removeListener("detach",state.detached);}catch{}
  try{if(state.own && !wc.isDestroyed() && wc.debugger.isAttached())wc.debugger.detach();}catch{}
  if(notifyClient)notify(state.client,wc.id,reason);
}
function touch(state){clearTimeout(state.timer);state.timer=setTimeout(()=>release(state,"canceled_by_user"),90000);state.timer.unref?.();}
function getState(client,wc){const s=owners.get(wc.id);if(!s || s.client!==client || !s.valid || !sameTarget(client,wc,s.origin) || !wc.debugger.isAttached())fail("Sessão de entrada não conectada; chame attach novamente.");return s;}
function number(v,min,max,label,integer=false){if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))fail(`Parâmetro inválido: ${label}`);return v;}
function str(v,n,label){if(typeof v!=="string"||v.length>n)fail(`Parâmetro inválido: ${label}`);return v;}
function enumValue(v,values,label){if(!values.includes(v))fail(`Parâmetro inválido: ${label}`);return v;}
function fieldsOnly(p,allowed){for(const k of Object.keys(p))if(!allowed.includes(k))fail(`Parâmetro não suportado: ${k}`);}
// Never forward an arbitrary CDP method or arbitrary parameter object.
function validateCommand(method,p={}){
  if(!p||typeof p!=="object"||Array.isArray(p))fail("Parâmetros inválidos.");
  const out={};
  const optNum=(k,a,b,int=false)=>{if(p[k]!==undefined)out[k]=number(p[k],a,b,k,int);};
  const optStr=(k,n)=>{if(p[k]!==undefined)out[k]=str(p[k],n,k);};
  const optBool=k=>{if(p[k]!==undefined){if(typeof p[k]!=="boolean")fail(`Parâmetro inválido: ${k}`);out[k]=p[k];}};
  if(method==="Input.dispatchMouseEvent"){
    fieldsOnly(p,["type","x","y","button","buttons","clickCount","modifiers","deltaX","deltaY"]);
    out.type=enumValue(p.type,["mousePressed","mouseReleased","mouseMoved","mouseWheel"],"type");
    out.x=number(p.x,0,32768,"x");out.y=number(p.y,0,32768,"y");
    if(p.button!==undefined)out.button=enumValue(p.button,["none","left","middle","right","back","forward"],"button");
    optNum("buttons",0,31,true);optNum("clickCount",0,3,true);optNum("modifiers",0,15,true);
    if(out.type==="mouseWheel"){out.deltaX=number(p.deltaX,-100000,100000,"deltaX");out.deltaY=number(p.deltaY,-100000,100000,"deltaY");}
    else if(p.deltaX!==undefined||p.deltaY!==undefined)fail("delta só é permitido em mouseWheel.");
  } else if(method==="Input.dispatchKeyEvent"){
    fieldsOnly(p,["type","key","code","text","unmodifiedText","windowsVirtualKeyCode","nativeVirtualKeyCode","modifiers","autoRepeat","isKeypad","location"]);
    out.type=enumValue(p.type,["keyDown","keyUp","rawKeyDown","char"],"type");
    for(const k of ["key","code","text","unmodifiedText"])optStr(k,128);
    for(const k of ["windowsVirtualKeyCode","nativeVirtualKeyCode"])optNum(k,0,65535,true);
    optNum("modifiers",0,15,true);optNum("location",0,3,true);optBool("autoRepeat");optBool("isKeypad");
  }else if(method==="Input.insertText"){
    fieldsOnly(p,["text"]);out.text=str(p.text,2048,"text");
  }else fail("Método CDP não autorizado. A API permite apenas entrada de mouse e teclado.");
  return out;
}
async function handle(event,req){
  const client=clients.get(event.sender.id);
  if(!validSender(event,client))fail("Contexto de extensão não autorizado.");
  if(!req||typeof req!=="object")fail("Solicitação inválida.");
  const wc=target(client);
  if(req.op==="getTargets"){
    await authorize(client,wc);
    return [{id:String(wc.id),tabId:wc.id,type:"page",url:wc.getURL(),title:wc.getTitle(),attached:owners.get(wc.id)?.client===client}];
  }
  if(!req.target || !Number.isInteger(req.target.tabId) || req.target.tabId!==wc.id || Object.keys(req.target).some(k=>k!=="tabId"))fail("Aba fora da conta autorizada.");
  if(req.op==="attach"){
    if(req.version!=="1.3")fail("Versão CDP suportada: 1.3.");
    const origin=await authorize(client,wc);
    if(!sameTarget(client,wc,origin))fail("A conta ou página mudou.");
    const existing=owners.get(wc.id);
    if(existing){if(existing.client!==client)fail("Outra extensão já controla a entrada desta conta.");getState(client,wc);touch(existing);return;}
    const own=!wc.debugger.isAttached();if(own)wc.debugger.attach("1.3");
    const state={wc,client,origin,own,valid:true,queue:Promise.resolve(),queued:0};
    state.navigation=(ev,...args)=>{const d=typeof ev?.isMainFrame==="boolean"?ev:typeof args[0]==="object"?args[0]:null;const main=d?d.isMainFrame!==false:args[2]!==false;const same=d?d.isSameDocument===true:args[1]===true;if(main&&!same)release(state,"target_closed");};
    state.gone=()=>release(state,"target_closed");state.detached=()=>release(state,"canceled_by_user");
    owners.set(wc.id,state);wc.on("did-start-navigation",state.navigation);wc.on("render-process-gone",state.gone);wc.once("destroyed",state.gone);wc.debugger.on("detach",state.detached);touch(state);return;
  }
  if(req.op==="detach"){
    const s=owners.get(wc.id);if(s?.client===client)release(s,"canceled_by_user",false);return;
  }
  if(req.op!=="sendCommand")fail("Operação não suportada.");
  const params=validateCommand(req.method,req.params),s=getState(client,wc);
  if(s.queued>=32)fail("Fila de entrada cheia.");
  s.queued++;const run=s.queue.catch(()=>{}).then(async()=>{
    if(getState(client,wc)!==s)fail("Sessão de entrada encerrada.");
    touch(s);return await wc.debugger.sendCommand(req.method,params);
  });s.queue=run.catch(()=>{});try{return await run;}finally{s.queued--;}
}
ipcMain.handle(CHANNEL,async(event,req)=>{try{return {ok:true,value:await handle(event,req)};}catch(error){return {ok:false,error:cleanText(error?.message||error,400)};}});
function closeClient(c){
  if(c.closed)return;c.closed=true;clients.delete(c.senderId);
  for(const s of [...owners.values()])if(s.client===c)release(s,"target_closed",false);
  try{if(!c.win.isDestroyed())c.win.destroy();}catch{}
}
function mapFor(manager){let map=managers.get(manager);if(!map)managers.set(manager,map=new Map());return map;}
function closeSlot(manager,slotId){const map=mapFor(manager);for(const [k,c] of map)if(c.slotId===slotId){map.delete(k);closeClient(c);}}
async function sync(manager,slot,ses,loaded){
  const map=mapFor(manager),prefix=slot.id+"|",wanted=new Map();
  if(!manager.o.gameWc?.(slot.id)){closeSlot(manager,slot.id);return;}
  for(const [id,version] of loaded){
    if(!slot.extensions?.some(x=>x.id===id&&x.version===version&&x.enabled))continue;
    if(!fs.existsSync(path.join(manager.versionDir(id,version),PAGE)))continue;
    const files=manager.checkedFiles(id,version);if(!files?.has(PAGE))continue;
    let manifest;try{manifest=JSON.parse(files.get("manifest.json").toString("utf8"));}catch{continue;}
    let opt;try{opt=JSON.parse(files.get("idledeck-input.json")?.toString("utf8")||"null");}catch{continue;}
    if(!manifest.permissions?.includes("debugger")||opt?.api!==1||opt?.background!=="page"||!files.has("idledeck-input-original-bg.json"))continue;
    wanted.set(prefix+id,{id,version,name:manifest.name});
  }
  for(const [k,c] of map)if(k.startsWith(prefix)&&(!wanted.has(k)||wanted.get(k).version!==c.version||c.closed||c.win.isDestroyed())){map.delete(k);closeClient(c);}
  for(const [k,e] of wanted){
    if(map.has(k))continue;
    if(!manager.o.gameWc?.(slot.id))break;
    const win=new BrowserWindow({show:false,focusable:false,skipTaskbar:true,width:160,height:120,webPreferences:{session:ses,preload:path.join(__dirname,"../preload/idledeck-input.js"),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,webviewTag:false,backgroundThrottling:false}});
    const wc=win.webContents,c={...e,slotId:slot.id,ses,win,manager,grants:new Map(),pending:new Map(),closed:false,senderId:wc.id};
    clients.set(wc.id,c);map.set(k,c);
    const url=extensionURL(e.id);wc.setWindowOpenHandler(()=>({action:"deny"}));
    const nav=(event,to)=>{const next=typeof to==="string"?to:to?.url;if(next!==url)event.preventDefault();};
    wc.on("will-navigate",nav);wc.on("will-redirect",nav);wc.on("will-attach-webview",event=>event.preventDefault());
    win.once("closed",()=>{if(map.get(k)===c)map.delete(k);closeClient(c);});
    wc.once("render-process-gone",()=>{if(map.get(k)===c)map.delete(k);closeClient(c);});
    try{await win.loadURL(url);}catch(error){map.delete(k);closeClient(c);manager.o.logEvent?.({type:"extension",level:"error",slot,message:`API de entrada: não foi possível iniciar ${cleanText(e.name)} (${cleanText(error.message)}).`});}
  }
}
app.once("before-quit",()=>{for(const c of [...clients.values()])closeClient(c);});
module.exports={sync,closeSlot,validateCommand};
