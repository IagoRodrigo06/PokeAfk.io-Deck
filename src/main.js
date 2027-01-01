'use strict';
const { app, BrowserWindow, WebContentsView, ipcMain, Notification, shell, session, nativeImage, dialog, Tray, Menu, clipboard, safeStorage } = require('electron');
const path = require('node:path'), fs = require('node:fs');
const { Store } = require('./lib/store');
const sniff = require('./lib/sniffer');
const { leadOf, kitOf } = require('./lib/farm');
const { mergeMarket, pruneMarket } = require('./lib/market');
const games = require('./lib/games');
const evs = require('./lib/eventos');
const updater = require('./updater');
const {LiveDeck}=require('./deck/live-deck');
const {ExtensionsDeck}=require('./deck/extensions-deck');
const {DataCenter}=require('./deck/data-center');
const {MarketIntel}=require('./deck/market-intel');
const {Dashboard}=require('./deck/dashboard');
const {Finance}=require('./deck/finance');
const {ResourceWatch,EGG_MS}=require('./deck/resources');
const {HealthMonitor}=require('./deck/health');
const {NotificationCenter,ValuableWatch}=require('./deck/notifications');
const {createHash}=require('node:crypto');
const {CollectionIntel}=require('./deck/collection-intel');
const pokemonLab=require('./deck/pokemon-lab');
const {cleanPerformance,performanceState,shouldDraw,ViewDrawing,ResourceMonitor}=require('./deck/performance');
const {SocketTracker, accountBounds}=require('./lib/background');

const GAME = 'https://pokeafk.io/';
const SELFTEST = process.argv.includes('--selftest');
const UPDTEST = process.argv.includes('--update-test');
const DIAG = process.argv.includes('--diag');
const ICON = path.join(__dirname, '..', 'assets', 'app-icon.png');
// Load embedded pixels rather than relying on an executable/shortcut icon selected by Windows.
let brandedIcon;
function appIcon() {
  if (!brandedIcon || brandedIcon.isEmpty()) {
    brandedIcon = nativeImage.createFromBuffer(fs.readFileSync(ICON));
    if (brandedIcon.isEmpty()) throw Error('Application icon could not be loaded.');
  }
  return brandedIcon;
}
app.on('browser-window-created', (_event, window) => {
  if (process.platform === 'win32' || process.platform === 'linux') window.setIcon(appIcon());
});

app.setName('PokeAfk Deck');
for(const flag of ['disable-renderer-backgrounding','disable-background-timer-throttling','disable-backgrounding-occluded-windows'])app.commandLine.appendSwitch(flag);
if (SELFTEST || UPDTEST) app.setPath('userData', path.join(app.getPath('temp'), 'pokeafk-deck-selftest-' + Date.now()));
else {
  const communityData = path.join(app.getPath('appData'), 'PokeAfk Deck');
  fs.mkdirSync(communityData, { recursive: true });
  app.setPath('userData', communityData);
}
if (!SELFTEST && !UPDTEST && !app.requestSingleInstanceLock()) { app.quit(); }
app.setAppUserModelId('io.matz.pokeafk.deck');
// Identifica-se como o Chrome em que o Electron se baseia (sem o sufixo "Electron/"), para o login do Google aceitar
app.userAgentFallback = app.userAgentFallback.replace(/\s(Electron|skyafk(?:-community)?|pokeafk-deck)\/\S+/gi, '');

let store, win, engineWin, liveDeck, extensionDeck, dataCenter, marketIntel, dashboard, finance, resources, health, notifications, valuables, collectionIntel, resourceMonitor, tray, quitting=false;
const CURVE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'curve.json'), 'utf8')).curve;
const accounts = [];            // { i, view, popout, state, ... }
let engine = { ready: false, status: 'iniciando', error: null, catalog: null, version: '' };
let gridVisible = false, gridCells = [];
const viewDrawing=new ViewDrawing();
let performanceConfig=cleanPerformance();
let syncLeader = null;            // conta líder da sincronização (cliques espelhados nas outras)

const log = (...a) => { if (SELFTEST || process.env.POKEAFK_DECK_DEBUG) console.log('[pokeafk-deck]', ...a); };
const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };
const windowHidden=()=>!!win&&!win.isDestroyed()&&(!win.isVisible()||win.isMinimized());
const deckPerformance=()=>performanceState(performanceConfig,windowHidden());
function publishPerformance(){
 if(quitting||!win||win.isDestroyed())return;
 send('deck:performance-state',deckPerformance());applyLayout();clearTimeout(stateTimer);sendStates();
}
function performanceRefs(){
 const wcOf=w=>w&&!w.isDestroyed()?w.webContents:null;
 const list=accounts.map(a=>({kind:'account',slot:a.i,label:store.get().accounts[a.i]?.name||'Conta '+(a.i+1),wc:a.view?.webContents,connected:a.wsOpen,drawing:a.drawn??null}));
 for(const a of extras.values())if(a.view)list.push({kind:'extra',label:labelOf(a.i),wc:a.view.webContents});
 for(const r of liveDeck?.runs?.values()||[])list.push({kind:'live',label:'Live '+r.channel,wc:r.view.webContents});
 list.push({kind:'panel',label:'Painel Deck',wc:wcOf(win)},{kind:'engine',label:'Motor de cálculo',wc:wcOf(engineWin)});
 return list;
}

// ---------- Jogos: pokeAFK (integrado) ou outro jogo idle que a pessoa cadastra (regras em lib/games.js) ----------
// Contas do pokeAFK: i = 0 a 3. Contas dos painéis de outros jogos: i = "idDoJogo:0" a "idDoJogo:3".
const extras = new Map();
const inPanel = i => typeof i === 'string';
const panelOf = i => (store.get().games || []).find(g => g.id === i.split(':')[0]);
const cfgOf = i => inPanel(i) ? (panelOf(i) || { accounts: [] }).accounts[+i.split(':')[1]] || { name: '', zoom: 0.67 } : store.get().accounts[i];
const accOf = i => inPanel(i) ? extras.get(i) : accounts[i];
const everyAcc = () => [...accounts, ...extras.values()];
const labelOf = i => inPanel(i) ? `${gameOf(i).name} · Conta ${+i.split(':')[1] + 1}` : `Conta ${i + 1}`;
// Compatibility: preserve the existing session partition IDs to retain account logins and extension data.
const partOf = i => inPanel(i) ? 'persist:skyafk-jogo-' + i.replace(':', '-') : 'persist:skyafk-conta' + (i + 1);
const gameOf = i => inPanel(i) ? games.gameFor({ game: i.split(':')[0] }, store.get().games) : games.POKE;
const isPoke = i => gameOf(i).kind === 'pokeafk';
const hostOkFor = (i, url) => games.hostAllowed(gameOf(i), url);

// ---------- Contas ----------
function accountState(a) {
  const g = gameOf(a.i);
  return { eggs: g.kind === 'pokeafk' ? eggSummary(a.i) : null, i: a.i, name: store.get().accounts[a.i].name, game: { id: g.id, kind: g.kind, name: g.name }, status: a.status, loaded: !!a.view, popout: !!a.popout, restarts: a.restarts, sync: syncLeader === null || !a.view ? null : a.i === syncLeader ? 'lider' : 'segue', lastFrameAgo: a.lastFrame ? Date.now() - a.lastFrame : null, ws: a.wsOpen, trainer: a.trainer || null, trainerAt: a.trainerAt || null, profile: a.profile || null, hunt: a.hunt || null, team: a.team || store.get().teams[a.i]?.team || null, teamFresh: a.col?.partyReady===true, boxFresh: a.col?.boxReady===true, box: (a.col && a.col.box) || store.get().teams[a.i]?.box || [], zoom: store.get().accounts[a.i].zoom, img: store.get().accounts[a.i].img || 'original' };
}
const panelStates = () => [...extras.values()].map(a => ({ i: a.i, game: a.i.split(':')[0], slot: +a.i.split(':')[1], status: a.status, loaded: !!a.view, popout: !!a.popout, restarts: a.restarts }));
// O jogo manda novidades várias vezes por segundo, por conta. A tela recebe a primeira na hora e as seguintes juntas, no máximo 3 por segundo
let stateTimer = null, stateAt = 0;
function sendStates() { stateTimer = null; stateAt = Date.now(); send('accounts:state', accounts.map(accountState)); send('panels:state', panelStates()); }
function pushStates() { if (stateTimer) return; const wait = stateAt + deckPerformance().stateMs - Date.now(); if (wait <= 0) sendStates(); else stateTimer = setTimeout(sendStates, wait); }
function setStatus(a, status, note) {
  if (a.status !== status) { a.status = status; if (note) feed(inPanel(a.i) ? -1 : a.i, 'sistema', note); pushStates(); }
}

function alertCenter(i,category,title,text,extra={}){
 return notifications?.publish({account:i,accountName:Number.isInteger(i)&&i>=0&&i<4?cfgOf(i).name:'',category,title,text,windowsAllowed:!!store.get().settings.notify,...extra});
}
function feed(i, kind, text, extra) {
  const d = store.get();
  const item = { t: Date.now(), i, kind, text, ...extra };
  d.feed.unshift(item); d.feed.length = Math.min(d.feed.length, 400); store.save();
  send('feed:add', item);
  return item;
}

// "#play" é a rota do próprio jogo que pula a página inicial e continua com o login salvo naquela conta.
// Sem login salvo, ela mostra a tela de entrada do jogo. O PokeAfk Deck não lê nem guarda senha.
const playUrl = game => game.kind === 'pokeafk' ? game.url + '#play' : game.url;
// Conta já aberta, mas parada na página inicial ou em "Continuar": entra com o login salvo
async function enterGame(a) {
  const wc = a.view.webContents;
  finance?.gap(a.i); resources?.gap(a.i); health?.gap(a.i); valuables?.gap(a.i); sniff.invalidateCollection(a.col); a.wsOpen = false; a.lastFrame = 0;
  setStatus(a, 'carregando');
  if (wc.getURL().split('#')[0] !== gameOf(a.i).url) return wc.loadURL(playUrl(gameOf(a.i))).catch(() => {});
  await wc.executeJavaScriptInIsolatedWorld(1001, [{ code: "if (location.protocol === 'https:') history.replaceState(null, '', '#play')" }]).catch(() => {});
  if (a.view) wc.reload();
}
// Abrir as 4: abre as que estão fechadas e entra nas que ainda não entraram. Um intervalo curto entre elas, para o servidor não recusar por excesso
let openingAll = false, justUpdated = null;
async function openAll(ids) {
  if (openingAll) return { busy: true };
  openingAll = true;
  try {
    let first = true;
    for (const id of ids) {
      const a = accOf(id); if (!a || (a.view && (a.wsOpen || gameOf(id).kind !== 'pokeafk'))) continue;
      if (!first) await new Promise(r => setTimeout(r, 1200)); first = false;
      try { if (a.view) await enterGame(a); else createAccount(id); } catch (e) { log('abrir as 4', id, e.message); }   // uma conta com erro não impede as outras
      applyLayout(); pushStates();
    }
    const poke = ids.map(accOf).filter(a => a && a.view && gameOf(a.i).kind === 'pokeafk'), end = Date.now() + 25000;
    while (Date.now() < end && poke.some(a => a.view && !a.wsOpen)) await new Promise(r => setTimeout(r, 500));
    return { missing: poke.filter(a => a.view && !a.wsOpen).map(a => partNum(a.i)) };
  } finally { openingAll = false; }
}
const partNum = i => inPanel(i) ? +String(i).split(':')[1] + 1 : i + 1;

function createAccount(i) {
  const a = accOf(i);
  if (!a || a.view) return a;
  const game = gameOf(i), part = partOf(i);
  const ses = session.fromPartition(part);
  hardenSession(ses);
  if (!inPanel(i) && !ses.__mirror) { ses.__mirror = true; const f = path.join(__dirname, 'mirror-preload.js'); if (ses.registerPreloadScript) ses.registerPreloadScript({ type: 'frame', filePath: f }); else ses.setPreloads([f]); }
  const view = new WebContentsView({ webPreferences: { partition: part, contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false } });
  view.setBackgroundColor('#0b0a14');
  a.view = view; a.status = 'carregando'; a.restarts = a.restarts || 0;
  const wc = view.webContents;
  wc.setBackgroundThrottling(false);
  const recover=(why,ms,field)=>{clearTimeout(a[field]);if(!store.get().settings.watchdog||quitting)return;a[field]=setTimeout(()=>{if(!quitting&&a.view===view&&store.get().settings.watchdog)restart(a,why);},ms);};
  wc.setZoomFactor(cfgOf(i).zoom || 0.67);
  applyMute(wc);
  wc.on('before-input-event', (e, inp) => { if (syncLeader === i && inp.type === 'keyDown' && inp.control && inp.shift && inp.key.toLowerCase() === 's') { e.preventDefault(); setLeader(null); } });
  wc.on('did-finish-load', () => { clearTimeout(a.retryTimer); wc.setBackgroundThrottling(false); wc.send('mirror:role', syncLeader === i); wc.setZoomFactor(cfgOf(i).zoom || 0.67); applyImage(a); applyNumbers(a); if (a.status !== 'online') setStatus(a, game.kind === 'pokeafk' ? 'aberto' : 'online'); a.failCount = 0; if(!inPanel(i)&&extensionDeck)extensionDeck.prepare(i).catch(()=>{}); });
  wc.on('did-fail-load', (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return;
    a.failCount = (a.failCount || 0) + 1;
    const wait = [5, 15, 30, 60, 120][Math.min(a.failCount - 1, 4)] * 1000;
    setStatus(a, 'sem conexão', `${labelOf(i)}: falha ao carregar (${desc}).${store.get().settings.watchdog ? " Nova tentativa em "+wait/1000+" s." : ""}`);
    recover('falha de carregamento',wait,'retryTimer');
  });
  wc.on('render-process-gone', (_e, d) => { setStatus(a, 'caiu', `${labelOf(i)}: a página do jogo fechou (${d.reason}).${store.get().settings.watchdog ? " Reabrindo." : ""}`); recover('página fechou',3000,'retryTimer'); });
  wc.on('unresponsive', () => { setStatus(a, 'travado'); recover('página travada por 45 s',45000,'hangTimer'); });
  wc.on('responsive', () => { clearTimeout(a.hangTimer); setStatus(a, a.wsOpen || game.kind !== 'pokeafk' ? 'online' : 'aberto'); });
  wc.on('will-navigate', (e, url) => { if (!hostOkFor(i, url)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  wc.setWindowOpenHandler(({ url }) => {
    if (hostOkFor(i, url)) return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true, backgroundColor: '#0b0a14', webPreferences: { partition: part, contextIsolation: true, sandbox: true } } };
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  if (game.kind === 'pokeafk') attachSniffer(a);
  applyLayout();
  if(!inPanel(i)&&extensionDeck){
    const current=view;
    extensionDeck.prepare(i).catch(e=>log('extensões',e.message)).finally(()=>{
      if(a.view===current&&!wc.isDestroyed())wc.loadURL(playUrl(game)).catch(()=>{});
    });
  } else wc.loadURL(playUrl(game)).catch(()=>{});
  return a;
}

function hardenSession(ses) {
  if (ses.__sky) return; ses.__sky = true;
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(['clipboard-sanitized-write', 'fullscreen'].includes(perm)));
  ses.setPermissionCheckHandler((_wc, perm) => ['clipboard-sanitized-write', 'fullscreen'].includes(perm));
  ses.on('will-download', e => e.preventDefault());
}

function restart(a, why) {
  if (!a.view || a.view.webContents.isDestroyed()) return;
  a.restarts++; feed(inPanel(a.i) ? -1 : a.i, 'sistema', `${labelOf(a.i)}: reabrindo o jogo (${why}).`);
  setStatus(a, 'reabrindo');
  finance?.gap(a.i); resources?.gap(a.i); health?.gap(a.i); valuables?.gap(a.i); sniff.invalidateCollection(a.col); a.wsOpen = false; a.lastFrame = 0;
  clearTimeout(a.wsTimer);clearTimeout(a.retryTimer);clearTimeout(a.hangTimer);
  a.socketTracker?.clear();
  a.view.webContents.loadURL(playUrl(gameOf(a.i))).catch(e=>log('reabrir',e.message));
}

// Leitura passiva do WebSocket do jogo via protocolo de depuração do próprio Chromium
function attachSniffer(a) {
  const wc = a.view.webContents;
  const dlog = (...x) => { log(...x); if (DIAG) fs.appendFileSync(path.join(app.getPath('userData'), 'diagnostico-rede.log'), new Date().toISOString() + ' conta' + (a.i + 1) + ' ' + x.join(' ') + '\n'); };
  try { wc.debugger.attach('1.3'); dlog('debugger ligado'); } catch (e) { dlog('debugger falhou', e.message); return; }
  wc.debugger.sendCommand('Network.enable', {}).then(() => dlog('Network.enable ok')).catch(e => dlog('Network.enable falhou', e.message));
  // O jogo abre o WebSocket dentro de um worker (netWorker, criado num iframe escondido): liga a leitura também nele
  const autoAttach = sid => wc.debugger.sendCommand('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sid).catch(e => dlog('autoAttach falhou', e.message));
  autoAttach();
  let nFrames = 0;
  const tracker=a.socketTracker=new SocketTracker();
  wc.debugger.on('message', (_e, method, p, sid) => {
    if (method === 'Target.attachedToTarget') {
      const ns = p.sessionId, type = p.targetInfo && p.targetInfo.type;
      dlog('alvo ligado', type, (p.targetInfo && p.targetInfo.url || '').replace(/\?.*$/, ''));
      const go = () => wc.debugger.sendCommand('Runtime.runIfWaitingForDebugger', {}, ns).catch(() => {});
      if (['worker', 'iframe', 'service_worker', 'shared_worker'].includes(type)) {
        Promise.all([wc.debugger.sendCommand('Network.enable', {}, ns).catch(() => {}), autoAttach(ns)]).finally(go);
      } else go();
      return;
    }
    const key=tracker.key(sid,p.requestId);
    if (method === 'Network.webSocketCreated') { if (/pokeafk/.test(p.url||'')) tracker.created(key); }
    else if(method==='Network.webSocketHandshakeResponseReceived'&&tracker.opened(key)){a.wsOpen=true;a.lastFrame=Date.now();clearTimeout(a.wsTimer);setStatus(a,'online');}
    else if(method==='Network.webSocketClosed'&&tracker.closed(key)){
      if(tracker.hasOpen())return;
      finance?.gap(a.i); resources?.gap(a.i); health?.gap(a.i); valuables?.gap(a.i); sniff.invalidateCollection(a.col);a.wsOpen=false;setStatus(a,'reconectando');clearTimeout(a.wsTimer);
      // só uma desconexão observada de todos os sockets de jogo, nunca silêncio.
      if(store.get().settings.watchdog)a.wsTimer=setTimeout(()=>{if(!quitting&&a.view?.webContents===wc&&!a.wsOpen&&!tracker.hasOpen()&&store.get().settings.watchdog)restart(a,'conexão realmente encerrada e não voltou em 2 min');},120000);
    } else if(method==='Target.detachedFromTarget'){tracker.dropSession(p.sessionId);if(!tracker.hasOpen()){finance?.gap(a.i); resources?.gap(a.i); health?.gap(a.i); valuables?.gap(a.i); sniff.invalidateCollection(a.col);a.wsOpen=false;clearTimeout(a.wsTimer);setStatus(a,'aberto');}}
    else if(method==='Network.webSocketFrameReceived'&&tracker.knows(key)){tracker.opened(key);a.wsOpen=true;clearTimeout(a.wsTimer);if(a.status!=='online')setStatus(a,'online');if(++nFrames%200===1)dlog('mensagens recebidas',nFrames,'opcode',p.response&&p.response.opcode);a.lastFrame=Date.now();if(p.response&&p.response.opcode===1)processFrame(a.i,p.response.payloadData);}
  });
  wc.debugger.on('detach', () => {tracker.clear();clearTimeout(a.wsTimer);finance?.gap(a.i); resources?.gap(a.i); health?.gap(a.i); valuables?.gap(a.i); sniff.invalidateCollection(a.col);a.wsOpen=false;pushStates();log('debugger detach',a.i);});
}

const seen = new Set();
// Diagnóstico (--diag): grava só a estrutura (chaves e tipos) de cada tipo de mensagem, sem valores
const diagSeen = new Set();
function skeleton(v, depth = 0) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return v.length ? [skeleton(v[0], depth + 1), '×' + v.length] : [];
  if (typeof v === 'object') { if (depth > 4) return '{…}'; const o = {}; for (const k of Object.keys(v).slice(0, 60)) o[k] = skeleton(v[k], depth + 1); return o; }
  return typeof v;
}
function diag(i, msg, found) {
  if (!DIAG) return;
  const sk = skeleton(msg), key = (msg.t || '?') + JSON.stringify(sk).length;
  if (diagSeen.has(key) && !found) return;
  diagSeen.add(key);
  fs.appendFileSync(path.join(app.getPath('userData'), 'diagnostico.jsonl'), JSON.stringify({ at: new Date().toISOString(), conta: i + 1, t: msg.t || null, estrutura: sk, achou: found || null }) + '\n');
}

let bagDirty = false;
setInterval(() => { if (bagDirty) { bagDirty = false; send('bags', store.get().bags); } }, 1500).unref?.();
function processFrame(i, payload) {
  const a = accounts[i], d = store.get();
  // a maioria das mensagens é só movimento no mapa: sem estas palavras não há time nem treinador para procurar dentro dela
  const maybeTr = payload.includes('"trainer"');
  for (const msg of sniff.parseFrame(payload)) {
    if (!msg || typeof msg !== "object" || Array.isArray(msg)) continue;
    dataCenter?.observe(i,msg);
    health?.observe(i,msg);
    finance?.observeMessage(i,msg);
    if(msg.t==='welcome')resources?.welcome(i,msg);
    if (DIAG) { const tm = sniff.extractTeam(msg), tr = sniff.extractTrainer(msg), ls = sniff.extractListings(msg); diag(i, msg, (tm || tr || ls.length) ? { time: tm && tm.map(m => [m.dex, m.lv, m.moves]), treinador: tr && { lv: tr.lv, temXp: tr.xp !== null }, anuncios: ls.length, exemplo: ls[0] ? { dex: ls[0].dex, lv: ls[0].lv, shiny: ls[0].shiny, temPreco: ls[0].price !== null, temGemas: ls[0].gems !== null, iv: ls[0].iv } : null } : null); }
    a.col = a.col || { party: d.teams[i]?.team || [], box: d.teams[i]?.box || [], partyReady:false, boxReady:false };
    const before = a.col.partyReady && a.col.boxReady && msg.t!=='welcome' && a.pendingCatch && a.pendingCatch.length ? new Set([...(a.col.party || []), ...(a.col.box || [])].map(m => m.uid)) : null;
    const priorParty=a.col.party,priorBox=a.col.box,priorTeamReady=a.col.partyReady,priorBoxReady=a.col.boxReady;
    if(msg.t==='welcome'){valuables?.gap(i);sniff.invalidateCollection(a.col);}
    if (sniff.updateCollection(a.col, msg)) {
      if(a.col.partyReady&&a.col.boxReady)valuables?.observe(i,msg,a.col); else valuables?.gap(i);
      if (before && a.col.partyReady && a.col.boxReady) enrichCatches(i, [...(a.col.party || []), ...(a.col.box || [])].filter(m => !before.has(m.uid)));
      a.team = a.col.party;
      if((a.col.partyReady&&(a.col.party!==priorParty||!priorTeamReady||msg.t==='welcome'))||(a.col.boxReady&&(a.col.box!==priorBox||!priorBoxReady||msg.t==='welcome'))){d.teams[i] = { team: a.col.party, box: a.col.box, at: Date.now() }; store.save();}
      pushStates();
    } else if(priorTeamReady!==a.col.partyReady||priorBoxReady!==a.col.boxReady)pushStates();
    const tr = maybeTr ? sniff.extractTrainer(msg) : null;
    if (tr) {
      a.trainer = tr; a.trainerAt=Date.now();
      const xl = d.xpLog[i] || (d.xpLog[i] = []), last = xl[xl.length - 1];
      if (!last || Date.now() - last[0] > 60000 || last[1] !== tr.lv) { xl.push([Date.now(), tr.lv, tr.xp]); if (xl.length > 5000) xl.splice(0, xl.length - 5000); store.save(); }
      pushStates();
    }
    const listings = sniff.extractListings(msg);
    if (listings.length || (msg.t === 'market' && typeof msg.item === 'string')) market(i, listings, msg.t === 'market' && typeof msg.item === 'string' ? msg.item : null);
    const bg = sniff.extractBag(msg);
    if (bg) { dashboard?.observeBag(i,bg); finance?.observe(i,bg); if(bg.items)resources?.observe(i,bg.items); const cur = d.bags[i] || (d.bags[i] = {}); Object.assign(cur, bg, { at: Date.now() }); store.save(); bagDirty = true; }
    const eg = sniff.extractEggs(msg);
    if (eg) { resources?.observeEggs(i,eg); const cur = d.eggs[i] || (d.eggs[i] = { eggs: [], incubator: null }); Object.assign(cur, eg, { at: Date.now() }); store.save(); checkEggs(); }
    const pr = sniff.extractProfile(msg);
    if (pr) { const old = a.profile || { badges: {}, vipUntil: 0 }; a.profile = { ...old, ...pr, badges: { ...old.badges, ...pr.badges } }; pushStates(); }
    const wev = evs.readEvent(msg);
    if (wev) { evs.mergeLive(evLive, i, wev); send('events', evLive); checkEvents(); }
    for (const ev of sniff.extractEvents(msg, a.ctx || (a.ctx = sniff.newCtx()))) huntEvent(i, ev);
  }
}

// ---------- Ovos: avisa uma vez quando cada ovo fica pronto para chocar ----------
// Tempos do cliente do jogo (21/12/2026): Ovo Misterioso 2 dias na Incubadora Shiny; incubadoras de acasalamento
// Velha 48 h, de Ovo 24 h, Rápida 12 h.

function eggTimes(i) {
  const e = store.get().eggs[i]; if (!e) return [];
  const out = [];
  if (e.incubator && e.incubator.at) out.push({ key: 'mystery:' + e.incubator.at, ready: e.incubator.at + EGG_MS.mystery, label: 'O Ovo Misterioso' });
  for (const g of e.eggs || []) if (g.inc && g.incAt && EGG_MS[g.inc]) out.push({ key: 'egg:' + (g.id || g.incAt), ready: g.incAt + EGG_MS[g.inc], label: g.gmax ? 'Um Ovo Gigantamax' : g.shiny ? 'Um ovo brilhante' : 'Um ovo' });
  return out;
}
function eggSummary(i) {
  const t = eggTimes(i); if (!t.length) return null;
  const now = Date.now(), ready = t.filter(x => x.ready <= now).length, next = Math.min(...t.filter(x => x.ready > now).map(x => x.ready));
  return { n: t.length, ready, next: Number.isFinite(next) ? next : null };
}
// ---------- Raids e eventos: horário fixo do jogo + o que as contas abertas recebem ----------
const evLive = {};
function checkEvents() {
  if (!store) return;
  const d = store.get(), st = d.settings, now = Date.now() + (evLive.skew || 0), told = d.evTold || (d.evTold = []);
  const levels = accounts.map((a, i) => (a.trainer && a.trainer.lv) || ((d.xpLog[i] || []).at(-1) || [])[1] || 0);
  for (const n of evs.dueNotices(now, evLive, { levels, onlyCan: !!st.evOnly, off: st.evOff || [], nameOf: speciesName })) {
    if (told.includes(n.key)) continue;
    told.push(n.key); if (told.length > 300) told.splice(0, 100); store.save();
    feed(-1, 'evento', `${n.title} ${n.text}`);
    alertCenter(-1,'event',n.title,n.text,{key:n.key,windowsAllowed:st.evNotify!==false});
    if (win && !win.isFocused()) win.flashFrame(true);
    send('event:hit', { ...n, sound: st.evSound !== false });
  }
}
setInterval(checkEvents, 20000).unref?.();

// ---------- Imagem do jogo: Original ou 4K ----------
// O 4K redesenha só o mapa, dentro da página, com o contorno alisado, sombra e cor (src/k4-page.js). Não mexe no jogo nem manda nada.
const K4_JS = fs.readFileSync(path.join(__dirname, 'k4-page.js'), 'utf8');
async function applyImage(a) {
  if (!a || inPanel(a.i) || !a.view || a.view.webContents.isDestroyed()) return;
  try { await a.view.webContents.executeJavaScriptInIsolatedWorld(1001, [{ code: cfgOf(a.i).img === '4k' ? K4_JS : 'window.__sky4k && window.__sky4k.off()' }]); } catch (e) { log('4k', e.message); }
}

// números da loja, bolsa e mercado do jogo com contorno, para dar para ler
const NUM_CSS = fs.readFileSync(path.join(__dirname, 'numeros.css'), 'utf8');
const applyNumbers = a => { if (a && !inPanel(a.i) && a.view && !a.view.webContents.isDestroyed() && gameOf(a.i).kind === 'pokeafk') a.view.webContents.insertCSS(NUM_CSS).catch(e => log('numeros', e.message)); };

function checkEggs() {
  const d = store.get(), now = Date.now(), told = d.eggTold || (d.eggTold = []);
  for (let i = 0; i < 4; i++) for (const e of eggTimes(i)) {
    const k = i + '|' + e.key;
    if (e.ready > now || told.includes(k)) continue;
    told.push(k); if (told.length > 400) told.splice(0, 100); store.save();
    if (now - e.ready > 7 * 864e5) continue;   // pronto faz tempo (app ficou fechado): só marca, sem avisar
    const text = `🥚 ${e.label} está pronto para chocar na ${d.accounts[i].name}.`;
    feed(i, 'ovo', text);
    alertCenter(i,'egg','Ovo pronto',text,{key:k});
    if (win && !win.isFocused()) win.flashFrame(true);
    send('radar:hit', { i, text, sound: d.settings.sound });
  }
  pushStates();
}

// Mercado RMT: anúncios lidos das contas (só na memória). O que o jogo ainda não mostra espera a mesma hora aqui.
const marketMap = new Map();
let marketTimer = null;
const marketList = () => { pruneMarket(marketMap); return [...marketMap.values()]; };
function market(i, listings, item) {
  const now = listings.filter(l => !l.soon), later = listings.filter(l => l.soon && l.soon <= 36e5);
  for (const l of later) setTimeout(() => market(i, [{ ...l, soon: 0 }], null), l.soon + 500).unref?.();
  const observed=now.filter(l => !l.id.startsWith('teste-'));
  mergeMarket(marketMap, observed, { account: i, item });
  marketIntel?.observe(observed);
  const mons = now.filter(l => l.kind === 'mon');
  if (mons.length) radar(i, mons);
  if (!marketTimer) marketTimer = setTimeout(() => { marketTimer = null; send('market:list', marketList()); }, 500);
}

function radar(i, listings) {
  const d = store.get();
  send('market:seen', { i, n: listings.length, t: Date.now() });
  for (const l of listings) {
    const key = l.id + '|' + l.price + '|' + l.gems;
    if (seen.has(key)) continue;
    seen.add(key);
    const rule = d.watch.find(r => sniff.matchRule(r, l));
    if (!rule) continue;
    if (d.seen.includes(key)) continue;
    d.seen.push(key); if (d.seen.length > 3000) d.seen.splice(0, 1000); store.save();
    const name = speciesName(l.dex);
    const price = [l.price !== null ? '₽' + l.price.toLocaleString('pt-BR') : null, l.gems !== null ? l.gems + ' gemas' : null].filter(Boolean).join(' ou ');
    const text = `${l.shiny ? '✦ Shiny ' : ''}${name} Nv. ${l.lv}${l.iv !== null ? ` · IV ${l.iv}/186` : ''} por ${price}${l.seller ? ` · vendedor ${l.seller}` : ''}`;
    feed(i, 'radar', text, { listing: l });
    const test=l.id.startsWith('teste-'),marketId=createHash('sha256').update('mon|'+l.id).digest('hex').slice(0,32);
    alertCenter(i,'market',test?'Teste do radar':'Oportunidade no radar',test?'Exemplo de teste: '+text:text,{key:marketId+'|'+l.price+'|'+l.gems,discordAllowed:!test,discordText:text.split(' · vendedor ')[0],priority:'high'});
    if (win && !win.isFocused()) win.flashFrame(true);
    send('radar:hit', { i, text, sound: d.settings.sound });
  }
}

// ---------- Caça: capturas, shinies e sessões do Analisador do jogo ----------
function huntName(id) { const h = engine.catalog && engine.catalog.huntNames && engine.catalog.huntNames[id]; return h ? h.name : id; }
function huntEvent(i, ev) {
  const a = accounts[i], d = store.get();
  if (ev.kind === 'session') {
    // o Analisador do jogo: XP real da caçada atual (vira uma sessão automática no Farm XP e no Histórico)
    a.hunt = { id: ev.where, name: huntName(ev.where), ms: ev.ms, exp: ev.exp, xph: ev.ms > 60000 ? ev.exp * 3.6e6 / ev.ms : null, at: Date.now() };
    if (ev.ms >= 5 * 60000 && ev.start) {
      const list = d.sessions[i] || (d.sessions[i] = []);
      const main = leadOf(a.team, a.trainer && a.trainer.lv), lead = main ? speciesName(main.dex) + ' Nv. ' + main.lv : '';
      const rec = { auto: true, start: ev.start, t: ev.start, huntId: ev.where, hunt: huntName(ev.where), mon: lead, kit: kitOf(main), minutes: +(ev.ms / 60000).toFixed(1), downMin: 0, kills: ev.kills, xpTrainer: ev.exp, xpMon: ev.monExp, deaths: 0, shinySeen: ev.shinySeen, caught: ev.caught };
      if ((d.autoGone || []).includes(ev.where + '|' + ev.start)) { pushStates(); return; }   // sessão que você excluiu
      const k = list.findIndex(x => x.auto && x.start === ev.start && x.huntId === ev.where);
      if (k >= 0) list[k] = { ...list[k], ...rec, mon: list[k].mon || lead, kit: !list[k].kit || list[k].kit === rec.kit ? rec.kit : rec.kit ? 'misto' : list[k].kit };   // trocou de golpe ou de Pokémon no meio: não serve para medir ritmo
      else list.push(rec);
      if (list.length > 1000) list.splice(0, list.length - 1000);
      store.save(); send('store:patch', { key: 'sessions', value: d.sessions });
    }
    pushStates(); return;
  }
  const c = { t: Date.now(), kind: ev.kind, dex: ev.dex, lv: ev.lv, shiny: !!ev.shiny || ev.kind === 'shiny', ball: ev.ball || null, hunt: a.hunt ? a.hunt.name : null, huntId: a.hunt ? a.hunt.id : null };
  const list = d.catches[i] || (d.catches[i] = []);
  list.push(c); if (list.length > 5000) list.splice(0, list.length - 5000);
  store.save();
  if (ev.kind === 'catch') { (a.pendingCatch || (a.pendingCatch = [])).push(c); setTimeout(() => { if (a.pendingCatch) a.pendingCatch = a.pendingCatch.filter(x => x !== c); }, 15000); }
  send('hunt:event', { i, ev: c });
  if (ev.kind === 'shiny' || (ev.kind === 'catch' && c.shiny)) {
    const name = ev.dex ? speciesName(ev.dex) : 'Pokémon';
    const text = ev.kind === 'shiny' ? `✦ Shiny apareceu: ${name}${ev.lv ? ' Nv. ' + ev.lv : ''}${c.hunt ? ' em ' + c.hunt : ''}` : `✦ Shiny capturado: ${name}${ev.lv ? ' Nv. ' + ev.lv : ''}!`;
    feed(i, 'shiny', text);
    if(ev.kind==='shiny')alertCenter(i,'seen','Shiny observado',text,{priority:'high',key:i+'|'+ev.dex+'|'+ev.lv,dedupeMs:30000});
    else if(ev.own)alertCenter(i,'shiny','Shiny capturado',text,{priority:'high',key:i+'|'+ev.target,dedupeMs:5*60000});
    if (win && !win.isFocused()) win.flashFrame(true);
    send('radar:hit', { i, text, sound: d.settings.sound });
  }
}
// Pokémon novo no time/PC logo depois de uma captura: guarda IV e natureza nela
function enrichCatches(i, fresh) {
  const a = accounts[i]; if (!fresh.length || !a.pendingCatch) return;
  for (const m of fresh) {
    const c = a.pendingCatch.find(x => x.dex === m.dex) || (a.pendingCatch.length === 1 && x0(a.pendingCatch[0]) ? a.pendingCatch[0] : null);
    if (!c) continue;
    Object.assign(c, { dex: m.dex, lv: m.lv, shiny: !!m.shiny || c.shiny, iv: m.ivs ? m.ivs.reduce((s, v) => s + v, 0) : null, ivs: m.ivs || null, nature: m.nature ?? null });
    a.pendingCatch = a.pendingCatch.filter(x => x !== c);
    send('hunt:event', { i, ev: c, update: true });
  }
  store.save();
}
const x0 = c => c.dex === null;

// Mudo: "Mute jogo" cala o som das contas; "Mute all" cala também os avisos do PokeAfk Deck
function applyMute(wc) { if (!wc || wc.isDestroyed()) return; const st = store.get().settings; wc.setAudioMuted(!!(st.muteAll || st.muteGame)); }

// ---------- Encerramento das contas ----------
function closeAccount(i) {
  const a = accOf(i); if (!a || !a.view) return true;
  if (!inPanel(i)&&extensionDeck)extensionDeck.closeSlot(i);
  if (a.popout) a.popout.close();
  if (win.contentView.children.includes(a.view)) win.contentView.removeChildView(a.view);
  try { a.view.webContents.debugger.detach(); } catch { }
  if (syncLeader === i) setLeader(null);
  finance?.gap(i); resources?.gap(i); health?.gap(i); valuables?.gap(i); sniff.invalidateCollection(a.col); a.socketTracker?.clear(); a.view.webContents.close(); a.view = null; a.status = 'parado'; a.wsOpen = false; clearTimeout(a.wsTimer); clearTimeout(a.retryTimer); clearTimeout(a.hangTimer);
  pushStates(); return true;
}
// Acompanha os jogos cadastrados: cria as 4 contas de cada um; jogo removido fecha as contas e apaga o login salvo delas
function syncPanels() {
  const ids = new Set(store.get().games.flatMap(g => [0, 1, 2, 3].map(k => g.id + ':' + k)));
  for (const i of ids) if (!extras.has(i)) extras.set(i, { i, view: null, popout: null, status: 'parado', restarts: 0 });
  for (const i of [...extras.keys()]) if (!ids.has(i)) { closeAccount(i); extras.delete(i); session.fromPartition(partOf(i)).clearStorageData().catch(() => {}); }
}
function speciesName(dex) {
  const s = engine.catalog && engine.catalog.species.find(x => x.dex === dex);
  return s ? s.name : '#' + dex;
}

// ---------- Sincronização (espelhar a conta líder nas outras) ----------
function setLeader(i) {
  if (i !== null && i !== undefined && syncLeader !== i && !isPoke(i)) { send('toast', 'Sincronizar só funciona nas contas de pokeAFK.'); return; }
  syncLeader = (i === null || i === undefined || syncLeader === i) ? null : i;
  for (const a of accounts) if (a.view && !a.view.webContents.isDestroyed()) a.view.webContents.send('mirror:role', a.i === syncLeader);
  feed(syncLeader ?? -1, 'sistema', syncLeader === null ? 'Sincronização desligada.' : `Sincronização ligada: o que você fizer na Conta ${syncLeader + 1} as outras contas abertas repetem. Compra, venda, troca, envio e chat não são repetidos. Ctrl+Shift+S desliga.`);
  applyLayout();pushStates();
}
const KEYMAP = { ' ': 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Escape: 'Escape', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown' };
const keyCode = k => KEYMAP[k] || (/^F\d{1,2}$/.test(k) ? k : k.length === 1 ? k.toUpperCase() : null);
const DANGER_CHECK = `(function(x,y){var el=document.elementFromPoint(x*innerWidth,y*innerHeight);var A=/^data-(buy|sell|trade|pay|deposit|unlist|offer-go|offer-hold|list$|gift|send|withdraw|saque|confirm|accept|bid)/i,T=/\\b(comprar|compra|vender|venda|anunciar|trocar|troca|enviar|pagar|doar|sacar|depositar|aceitar|confirmar|buy|sell|trade|send|pay|confirm|accept)\\b/i;for(var n=el,d=0;n&&n.nodeType===1&&d<8;n=n.parentElement,d++){for(var i=0;i<n.attributes.length;i++)if(A.test(n.attributes[i].name))return true;if((n.tagName==='BUTTON'||n.getAttribute('role')==='button'||n.tagName==='A')&&T.test((n.innerText||n.getAttribute('aria-label')||'').slice(0,80)))return true;if(n.getAttribute('role')==='alertdialog')return true;if(/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName)||n.isContentEditable)return true}return false})`;
let lastBlockedToast = 0;
async function mirrorTo(f, ev) {
  const wc = f.view.webContents; if (wc.isDestroyed()) return;
  const b = f.view.getBounds(), x = Math.round(ev.fx * b.width), y = Math.round(ev.fy * b.height);
  try {
    if (ev.kind === 'down') {
      // trava também do lado da conta que segue: se ali houver um botão de compra/venda/troca, não clica
      const bad = await wc.executeJavaScriptInIsolatedWorld(1001, [{ code: `${DANGER_CHECK}(${ev.fx},${ev.fy})` }]).catch(() => false);
      f.skipUp = !!bad; if (bad) return;
      wc.sendInputEvent({ type: 'mouseMove', x, y });
      wc.sendInputEvent({ type: 'mouseDown', x, y, button: ev.button, clickCount: ev.clicks || 1, modifiers: ev.mods });
    } else if (ev.kind === 'up') {
      if (f.skipUp) { f.skipUp = false; return; }
      wc.sendInputEvent({ type: 'mouseUp', x, y, button: ev.button, clickCount: ev.clicks || 1, modifiers: ev.mods });
    } else if (ev.kind === 'move') {
      wc.sendInputEvent({ type: 'mouseMove', x, y, ...(ev.buttons & 1 ? { button: 'left' } : {}) });
    } else if (ev.kind === 'wheel') {
      wc.sendInputEvent({ type: 'mouseWheel', x, y, deltaX: ev.dx, deltaY: ev.dy, canScroll: true });
    } else if (ev.kind === 'keyDown' || ev.kind === 'keyUp') {
      const kc = keyCode(ev.key); if (!kc) return;
      wc.sendInputEvent({ type: ev.kind, keyCode: kc, modifiers: ev.mods });
    }
  } catch (e) { log('mirror', e.message); }
}

// ---------- Layout ----------
function applyLayout() {
  if (!win || win.isDestroyed()) return;
  const cv = win.contentView;
  for (const a of everyAcc()) {
    if (!a.view || a.popout) continue;
    const cell = gridVisible && gridCells.find(c => c.i === a.i);
    const attached = cv.children.includes(a.view);
    if(!attached)cv.addChildView(a.view);
    const placement=accountBounds(cell,a.lastGameBounds);a.lastGameBounds=placement.last;
    // Continua anexado e com tamanho válido, fora do retângulo visível da janela.
    a.view.setBounds(placement.bounds);
    const state=deckPerformance(),draw=shouldDraw(state,{visible:!!cell&&!state.hidden,sync:syncLeader!==null,slot:a.i});
    if(viewDrawing.apply(a.view,draw))a.drawn=draw;
  }
}

function popout(i) {
  const a = createAccount(i); if (!a) return;
  if (a.popout) { a.popout.focus(); return; }
  if (win.contentView.children.includes(a.view)) win.contentView.removeChildView(a.view);
  const pw = new BrowserWindow({ width: 1100, height: 760, title: `PokeAfk Deck · ${cfgOf(i).name}`, backgroundColor: '#0b0a14', icon: appIcon(), autoHideMenuBar: true });
  viewDrawing.apply(a.view,true);a.drawn=true;
  pw.contentView.addChildView(a.view);
  const fit = () => { const [w, h] = pw.getContentSize(); a.view.setBounds({ x: 0, y: 0, width: w, height: h }); };
  fit(); pw.on('resize', fit);
  a.view.webContents.setZoomFactor(1);
  pw.on('close', () => { if (!pw.isDestroyed() && a.view) pw.contentView.removeChildView(a.view); });
  pw.on('closed', () => { a.popout = null; a.trayHidden=false; if (a.view && !a.view.webContents.isDestroyed()) a.view.webContents.setZoomFactor(cfgOf(i).zoom || 0.67); applyLayout(); pushStates(); });
  a.popout = pw; pushStates(); applyLayout();
}

// ---------- Motor de cálculo ----------
// O motor vive em uma sessão independente, sem interferir nas contas.
let engineFails = 0, engineRetryTimer, engineGeneration = 0;
const bounded = (promise,ms,label) => {let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' excedeu '+ms/1000+' s.')),ms);})]).finally(()=>clearTimeout(timer));};
// Só URLs públicas de módulos JS, obtidas das contas já abertas. Nunca lê cookies,
// dados de Pokémon, tokens ou credenciais. A execução de cálculo continua isolada.
const MODULE_HINTS_JS = `(() => [...new Set([...document.querySelectorAll('script[src],link[rel=modulepreload][href]')].map(e=>e.src||e.href).concat(performance.getEntriesByType('resource').map(e=>e.name)))].filter(x=>{try{const u=new URL(x);return u.origin==='https://pokeafk.io'&&/\\/assets\\/.*\\.m?js$/.test(u.pathname);}catch{return false;}}).map(x=>{const u=new URL(x);return u.origin+u.pathname;}).slice(0,240))()`;
async function publicModuleHints(){
  const active=accounts.map(a=>a.view?.webContents).filter(wc=>wc&&!wc.isDestroyed()&&wc.getURL().startsWith(GAME));
  const list=await Promise.all(active.map(wc=>bounded(wc.executeJavaScriptInIsolatedWorld(1002,[{code:MODULE_HINTS_JS}]),3000,'Ler referências públicas').catch(()=>[])));
  return [...new Set(list.flat().filter(x=>typeof x==='string'&&/^https:\/\/pokeafk\.io\/(?:[^?#]*\/)?assets\/[^?#]+\.m?js$/.test(x)))].slice(0,300);
}
function startEngine(manual=false) {
  if(quitting)return;
  clearTimeout(engineRetryTimer);
  if(manual)engineFails=0;
  const generation=++engineGeneration, attempt=engineFails+1, timeline=[];
  const current=()=>generation===engineGeneration&&!quitting;
  let w, wc, stage='iniciando', finished=false;
  const record=(name,error=null,extra={})=>{
    if(!current())return;
    stage=name;
    timeline.push({stage:name,at:new Date().toISOString(),...(error?{error}:{}),...extra});
    // Cria o arquivo ANTES de abrir a janela. Também registra progresso e falhas síncronas.
    try{fs.writeFileSync(path.join(app.getPath('userData'),'motor-diagnostico.json'),JSON.stringify({version:app.getVersion(),attempt,status:name,error,timeline},null,2));}catch(e){log('diagnóstico',e.message);}
  };
  const publish=()=>{if(current())try{send('engine:state',engineInfo());}catch(e){log('motor UI',e.message);}};
  const step=(name,extra={})=>{engine={...engine,status:name};record(name,null,extra);publish();};
  const fail=e=>{
    if(!current()||finished)return;
    finished=true;
    const message=stage+': '+String(e.message||e);
    engine={...engine,ready:false,status:'erro',error:message,lastError:message};
    record('erro',message);log('engine error',message);publish();
    engineFails++;
    if(engineFails<=3)engineRetryTimer=setTimeout(()=>{if(current()&&!engine.ready)startEngine();},10000*engineFails);
  };
  engine={...engine,ready:false,status:'iniciando',error:null};
  record('iniciando');publish();
  void (async()=>{
    try{
      const old=engineWin;engineWin=null;
      if(old&&!old.isDestroyed())old.destroy();
      step('criando janela do motor');
      w=engineWin=new BrowserWindow({show:false,webPreferences:{partition:'persist:skyafk-motor',contextIsolation:true,sandbox:true,backgroundThrottling:false}});
      wc=w.webContents;
      w.once('closed',()=>{if(current()&&(!finished||engine.ready)){finished=false;fail(Error('Janela do motor foi encerrada'));}});
      wc.on('render-process-gone',(_e,d)=>{if(current()&&(!finished||engine.ready)){finished=false;fail(Error('Processo do motor encerrado: '+d.reason));}});
      hardenSession(wc.session);wc.setAudioMuted(true);
      const code=fs.readFileSync(path.join(__dirname,'engine','inject.js'),'utf8');
      const execute=(js,ms,label)=>bounded(wc.executeJavaScript(js,true),ms,label);
      // Se a página inicial não carrega os módulos do jogo, a referência de uma
      // conta conectada pode fornecer os nomes atuais; a sessão continua separada.
      step('abrindo página pública');
      await bounded(w.loadURL(attempt===2?GAME+'#play':GAME),30000,'Abrir página pública do jogo');
      if(!current()||finished)return;
      const hints=await publicModuleHints();
      if(!current()||finished)return;
      step('localizando módulos',{referenciasPublicas:hints.length});
      const st=await execute('window.__pokeDeckModuleHints='+JSON.stringify(hints)+';\n'+code,70000,'Localizar e importar o motor');
      if(!current()||finished)return;
      step('validando catálogo');
      const catalog=await execute('window.__sky.catalog()',15000,'Catálogo');
      if(!catalog||!Array.isArray(catalog.species)||!catalog.species.length||!catalog.huntNames||!Object.keys(catalog.huntNames).length)throw Error('Catálogo incompleto');
      step('validando cálculo');
      const val=await execute('window.__sky.validate()',15000,'Conferência');
      const art=await execute('window.__sky.art',10000,'Imagens');
      if(!current()||finished)return;
      engine={ready:true,status:val.ok?'pronto':'pronto (conferir)',error:val.ok?null:'A conferência com os números de referência não bateu: o jogo pode ter mudado as fórmulas.',catalog,version:st.version,check:val,art,lastError:null,formsMode:st.formsMode};
      engineFails=0;finished=true;
      record(engine.status,engine.error,{species:catalog.species.length,routes:Object.keys(catalog.huntNames).length,gameVersion:st.version,formsMode:st.formsMode||'unknown',formCandidates:st.formCandidates??null});publish();
      try{fs.writeFileSync(path.join(app.getPath('userData'),'catalogo.json'),JSON.stringify(catalog));}catch(e){log('catálogo',e.message);}
      wc.setBackgroundThrottling(true);
    }catch(e){fail(e);}
  })();
}
function engineInfo() { return { ready: engine.ready, status: engine.status, error: engine.error, lastError: engine.lastError, version: engine.version, check: engine.check, art: engine.art, formsMode: engine.formsMode }; }
async function engineCall(fn, ...args) {
  if (!engine.ready) throw new Error('O motor de cálculo ainda não está pronto: ' + (engine.error || engine.status));
  const code=`(async()=>{try{return {ok:true,value:await window.__sky.${fn}(${args.map(a=>JSON.stringify(a)).join(',')})};}catch(e){return {ok:false,error:String(e&&e.message||e)};}})()`;
  const result=await bounded(engineWin.webContents.executeJavaScript(code,true),30000,'Cálculo');
  if(!result?.ok){const error=result?.error||'O motor não retornou um resultado.';try{fs.writeFileSync(path.join(app.getPath('userData'),'motor-calculo-erro.json'),JSON.stringify({version:app.getVersion(),operation:fn,error,date:new Date().toISOString()},null,2));}catch{}throw Error(error);}
  return result.value;
}

// ---------- Janela principal ----------
function showWin() { if (!win||win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); for(const a of everyAcc())if(a.trayHidden&&a.popout&&!a.popout.isDestroyed()){a.trayHidden=false;a.popout.showInactive();}applyLayout();win.focus(); }
function hideToTray(){if(!win||win.isDestroyed())return false;ensureTray();for(const a of everyAcc())if(a.popout&&!a.popout.isDestroyed()&&a.popout.isVisible()){a.trayHidden=true;a.popout.hide();}win.hide();return true;}
function ensureTray(){
 if(tray&&!tray.isDestroyed()){tray.setImage(appIcon());return;}
 tray=new Tray(appIcon());tray.setImage(appIcon());tray.setToolTip('PokeAfk Deck · Matz');
 tray.setContextMenu(Menu.buildFromTemplate([{label:'Abrir PokeAfk Deck',click:showWin},{label:'Central de notificações',click:()=>{showWin();send('nav',{tab:'notificacoes'});}},{label:'Ocultar na bandeja',click:hideToTray},{label:'Sair completamente',click:()=>{quitting=true;app.quit();}}]));
 tray.on('double-click',showWin);
 if(notifications)tray.setToolTip('PokeAfk Deck · '+notifications.snapshot().unread+' notificações não lidas');
}
function createWindow() {
  win = new BrowserWindow({
    width: 1480, height: 920, minWidth: 1100, minHeight: 700, show: false, backgroundColor: '#17191c', icon: appIcon(), title: 'PokeAfk Deck',
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#202226', symbolColor: '#ffffff', height: 44 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling:false },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.on('resize',()=>{applyLayout();liveDeck?.applyLayout();});
  for(const e of ['show','hide','minimize','restore'])win.on(e,publishPerformance);
  win.webContents.on('did-finish-load',()=>send('deck:performance-state',deckPerformance()));
  win.once('ready-to-show', () => { if (SELFTEST) win.showInactive(); else win.show(); });
  win.on('focus', () => win.flashFrame(false));
  win.on('close',e=>{if(!quitting&&!SELFTEST&&store?.get().settings.trayOnClose){e.preventDefault();try{hideToTray();}catch(e){log('bandeja',e.message);win.minimize();}}});
  win.on('closed', () => { win = null; app.quit(); });
}

// ---------- IPC ----------
function ipc() {
  const deckHandle=(name,fn)=>ipcMain.handle('deck:'+name,async(e,p={})=>{
    if(!win||win.isDestroyed()||e.sender!==win.webContents||!e.senderFrame||e.senderFrame.routingId!==e.sender.mainFrame.routingId||e.senderFrame.processId!==e.sender.mainFrame.processId)throw Error('Operação restrita ao painel principal.');
    try{return {ok:true,data:await fn(p&&typeof p==='object'?p:{})};}catch(err){return {ok:false,error:String(err.message||err).slice(0,400)};}
  });
  deckHandle('lives-get',()=>liveDeck.state());
  deckHandle('lives-config',p=>liveDeck.configure(p));
  deckHandle('lives-add',p=>liveDeck.add(p));
  deckHandle('lives-action',p=>liveDeck.action(p));
  deckHandle('lives-layout',p=>{liveDeck.layout(p.id,p.rect);return true;});
  deckHandle('lives-login',p=>{liveDeck.loginFor(p.slotId,p.platform);return true;});
  deckHandle('lives-reward',p=>{const r=p.on===false?liveDeck.rewards.disarm(p.id):liveDeck.rewards.arm(p.id,p.name,p.cost,p.limit,p.interval);if(!r.ok)throw Error(r.error);return liveDeck.state();});
  deckHandle('performance-get',()=>({state:deckPerformance(),metrics:resourceMonitor.sample()}));
  deckHandle('performance-config',p=>{performanceConfig=cleanPerformance(p);store.set('deckPerformance',performanceConfig);publishPerformance();return deckPerformance();});
  deckHandle('collection-query',()=>collectionIntel.query());
  deckHandle('pokemon-lab-data',()=>({ ...pokemonLab.catalogEntries(engine.catalog), accounts:pokemonLab.roster(store.get(),engine.catalog), rosterVersion:pokemonLab.rosterVersion(store.get()), engineReady:engine.ready, natures:pokemonLab.NAMES }));
  deckHandle('pokemon-lab-roster',p=>{const d=store.get(),version=pokemonLab.rosterVersion(d);return {version,accounts:version===p.version?null:pokemonLab.roster(d,engine.catalog)};});
  deckHandle('pokemon-lab-simulate',p=>pokemonLab.simulate(p,engine.catalog,engine.ready?mon=>engineCall('stats',mon):null));
  deckHandle('collection-export',async()=>{const r=await dialog.showSaveDialog(win,{defaultPath:'pokeafk-colecao.json',filters:[{name:'JSON',extensions:['json']}]});if(r.canceled)return false;fs.writeFileSync(r.filePath,JSON.stringify(collectionIntel.query(),null,2));return true;});
  deckHandle('notifications-query',()=>notifications.snapshot());
  deckHandle('notifications-config',p=>notifications.configure(p));
  deckHandle('notifications-webhook',p=>notifications.setWebhook(p.url));
  deckHandle('notifications-remove-webhook',()=>notifications.removeWebhook());
  deckHandle('notifications-ntfy-generate',()=>notifications.generateNtfy());
  deckHandle('notifications-ntfy-save',p=>notifications.setNtfy(p.topic,p.token));
  deckHandle('notifications-ntfy-remove',()=>notifications.removeNtfy());
  deckHandle('notifications-ntfy-qr',()=>notifications.mobile.qr());
  deckHandle('notifications-ntfy-copy',()=>{clipboard.writeText(notifications.mobile.topic());return true;});
  deckHandle('notifications-ntfy-test',()=>notifications.testNtfy());
  deckHandle('notifications-test',()=>notifications.test());
  deckHandle('notifications-read',p=>notifications.read(p.all===true?null:p.id));
  deckHandle('notifications-export',async()=>{const r=await dialog.showSaveDialog(win,{defaultPath:'pokeafk-notificacoes.json',filters:[{name:'JSON',extensions:['json']}]});if(r.canceled)return false;const q=notifications.snapshot();fs.writeFileSync(r.filePath,JSON.stringify({version:q.version,generatedAt:q.generatedAt,rows:q.rows},null,2));return true;});
  deckHandle('health-query',()=>health.query());
  deckHandle('health-config',p=>health.configure(p));
  deckHandle('health-export',async()=>{const r=await dialog.showSaveDialog(win,{defaultPath:'pokeafk-saude.json',filters:[{name:'JSON',extensions:['json']}]});if(r.canceled)return false;fs.writeFileSync(r.filePath,JSON.stringify(health.query(),null,2));return true;});
  deckHandle('resources-query',()=>resources.query());
  deckHandle('resources-config',p=>resources.configure(p));
  deckHandle('resources-export',async()=>{const r=await dialog.showSaveDialog(win,{defaultPath:'pokeafk-recursos.json',filters:[{name:'JSON',extensions:['json']}]});if(r.canceled)return false;fs.writeFileSync(r.filePath,JSON.stringify(resources.query(),null,2));return true;});
  deckHandle('finance-query',p=>finance.query(p));
  deckHandle('finance-export',async p=>{const r=await dialog.showSaveDialog(win,{defaultPath:'pokeafk-financeiro.json',filters:[{name:'JSON',extensions:['json']}]});if(r.canceled)return false;fs.writeFileSync(r.filePath,JSON.stringify(finance.query(p),null,2));return true;});
  deckHandle('dashboard-query',p=>dashboard.query(p));
  deckHandle('dashboard-export',async p=>{const r=await dialog.showSaveDialog(win,{defaultPath:'pokeafk-dashboard.json',filters:[{name:'JSON',extensions:['json']}]});if(r.canceled)return false;fs.writeFileSync(r.filePath,JSON.stringify(dashboard.query(p),null,2));return true;});
  deckHandle('intel-query',p=>marketIntel.query(p));
  deckHandle('intel-config',p=>marketIntel.configure(p));
  deckHandle('intel-export',async()=>{const r=await dialog.showSaveDialog(win,{defaultPath:'pokeafk-historico-mercado.json',filters:[{name:'JSON',extensions:['json']}]});if(r.canceled)return false;fs.writeFileSync(r.filePath,JSON.stringify(marketIntel.exportData(),null,2));return true;});
  deckHandle('data-get',()=>dataCenter.snapshot());
  deckHandle('data-capture',p=>dataCenter.setCapture(p.on===true));
  deckHandle('data-clear',()=>dataCenter.clear());
  deckHandle('data-api',p=>p.on===true?dataCenter.startApi():dataCenter.stopApi());
  deckHandle('data-copy-key',()=>{clipboard.writeText(dataCenter.key());return true;});
  deckHandle('data-copy-url',()=>{const u=dataCenter.status().api.url;if(!u)throw Error('Ative a API primeiro.');clipboard.writeText(u);return true;});
  deckHandle('data-export',async()=>{const r=await dialog.showSaveDialog(win,{defaultPath:'pokeafk-mapa-de-dados.json',filters:[{name:'JSON',extensions:['json']}]});if(r.canceled)return false;fs.writeFileSync(r.filePath,JSON.stringify({version:app.getVersion(),generatedAt:Date.now(),status:dataCenter.status(),messages:dataCenter.messages()},null,2));return true;});
  deckHandle('extensions-get',()=>extensionDeck.state());
  deckHandle('extensions-install',p=>extensionDeck.install(p.slot));
  deckHandle('extensions-toggle',p=>extensionDeck.toggle(p.slot,p.id,p.on===true));
  deckHandle('extensions-remove',p=>extensionDeck.remove(p.id));
  deckHandle('extensions-popup',p=>extensionDeck.popup(p.slot,p.id));
  deckHandle('extensions-reload',p=>extensionDeck.reload(p.slot));

  ipcMain.handle('state:get', () => ({ market: marketList(), edition: 'community', events: evLive, curve: CURVE, store: store.get(), accounts: accounts.map(accountState), panels: panelStates(), engine: engineInfo(), catalog: engine.catalog, version: app.getVersion() }));
  ipcMain.handle('store:set', (_e, key, value) => {
    if (!['accounts', 'layout', 'watch', 'sessions', 'profile', 'settings', 'games'].includes(key)) throw new Error('chave inválida');
    if (key === 'games') value = games.cleanGames(value);
    if (key === 'accounts' && Array.isArray(value)) value.forEach(acc => { if (acc) acc.game = 'pokeafk'; });
    if (key === 'sessions' && value && typeof value === 'object') {
      // a tela pode ter uma cópia antiga: sessões automáticas (Analisador do jogo) gravadas aqui nunca se perdem
      const cur = store.get().sessions || {}, gone = store.get().autoGone || (store.get().autoGone = []), del = new Set(Object.values(value).flat().filter(x => x && x.auto && x.deleted).map(x => x.huntId + '|' + x.start));
      for (const k of Object.keys(cur)) {
        const mine = value[k] || (value[k] = []);
        for (const s of cur[k] || []) if (s.auto && !del.has(s.huntId + '|' + s.start) && !mine.some(x => x.auto && x.start === s.start && x.huntId === s.huntId)) mine.push(s);
        for (const x of mine) if (x.auto && x.deleted) { gone.push(x.huntId + '|' + x.start); if (gone.length > 2000) gone.splice(0, 500); }
        value[k] = mine.filter(x => !x.deleted).sort((a, b) => (a.t || 0) - (b.t || 0));
      }
    }
    store.set(key, value);
    if (key === 'sessions') send('store:patch', { key: 'sessions', value: store.get().sessions });
    if (key === 'settings') everyAcc().forEach(a => { if (a.view) applyMute(a.view.webContents); });
    if (key === 'accounts') accounts.forEach(a => { if (a.view && !a.popout) a.view.webContents.setZoomFactor(value[a.i].zoom || 0.67); if (a.popout) a.popout.setTitle('PokeAfk Deck · ' + value[a.i].name); applyImage(a); });
    if (key === 'games') {
      syncPanels();
      for (const a of extras.values()) { if (a.view && !a.popout) a.view.webContents.setZoomFactor(cfgOf(a.i).zoom); if (a.popout) a.popout.setTitle('PokeAfk Deck · ' + cfgOf(a.i).name); }
      send('store:patch', { key: 'games', value: store.get().games });
    }
    pushStates();
    return true;
  });
  ipcMain.handle('app:tray', e=>{if(e.sender!==win?.webContents)return false;return hideToTray();});
  ipcMain.handle('grid:layout', (_e, visible, cells) => { gridVisible = !!visible; gridCells = Array.isArray(cells) ? cells : []; applyLayout(); return true; });
  ipcMain.handle('acc:open', (_e, i) => { createAccount(i); applyLayout(); pushStates(); return true; });
  ipcMain.handle('acc:openAll', (_e, id) => openAll([0, 1, 2, 3].map(k => id ? id + ':' + k : k)));
  ipcMain.handle('acc:reload', (_e, i) => { const a = accOf(i); if (!a) return false; if (a.view) { if (a.wsOpen || gameOf(i).kind !== 'pokeafk') restart(a, 'pedido manual'); else enterGame(a); } else createAccount(i); applyLayout(); return true; });
  ipcMain.handle('acc:close', (_e, i) => closeAccount(i));
  // Atualizar todas de um painel: recarrega as abertas e abre as fechadas
  ipcMain.handle('panel:refresh', (_e, id) => { for (const a of extras.values()) if (a.i.split(':')[0] === id) { if (a.view) restart(a, 'pedido manual'); else createAccount(a.i); } applyLayout(); pushStates(); return true; });
  // Sincronizar: abre as fechadas, recarrega as 4 ao mesmo tempo e iguala o zoom pela Conta 1
  ipcMain.handle('acc:syncAll', () => {
    const d = store.get(), z = d.accounts[0].zoom || 0.67;
    d.accounts.forEach(acc => { acc.zoom = z; }); store.save();
    for (const a of accounts) { if (a.view) restart(a, 'sincronização'); else createAccount(a.i); if (a.view && !a.popout) a.view.webContents.setZoomFactor(z); }
    applyLayout(); pushStates(); send('accounts:zoom', z);
    return true;
  });
  ipcMain.handle('sync:toggle', (_e, i) => { if (!accounts[i].view) createAccount(i); setLeader(i); return syncLeader; });
  ipcMain.on('mirror:input', (e, ev) => {
    const lead = accounts.find(a => a.view && a.view.webContents === e.sender);
    if (!lead || lead.i !== syncLeader || !ev || typeof ev !== 'object') return;
    if (ev.kind === 'blocked') { if (Date.now() - lastBlockedToast > 4000) { lastBlockedToast = Date.now(); send('toast', `Sincronização: clique em ${ev.why} não é repetido nas outras contas.`); } return; }
    for (const f of accounts) if (f.view && f.i !== lead.i && isPoke(f.i)) mirrorTo(f, ev);
  });
  ipcMain.handle('acc:popout', (_e, i) => { popout(i); return true; });
  ipcMain.handle('acc:clear', async (_e, i) => {
    const r = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Cancelar', 'Sair e apagar'], defaultId: 0, cancelId: 0, title: 'Sair da conta', message: `Apagar a sessão salva: ${labelOf(i)}?`, detail: 'O login dessa conta neste app será esquecido. Dados do jogo não são afetados.' });
    if (r.response !== 1) return false;
    const a = accOf(i); if (!a) return false;
    closeAccount(i);
    finance?.reset(i); resources?.reset(i); health?.gap(i); valuables?.gap(i);
    await session.fromPartition(partOf(i)).clearStorageData();
    a.status = 'parado'; a.team = null; a.col=null; a.trainer = null; if(!inPanel(i)){delete store.get().teams[i];store.save();} pushStates(); return true;
  });
  ipcMain.handle('engine:retry', () => { startEngine(true); return true; });
  ipcMain.handle('update:get', () => { const just = justUpdated; justUpdated = null; return { ...updater.get(), just }; });
  ipcMain.handle('update:check', () => updater.check().then(() => updater.get()));
  ipcMain.handle('update:install', () => updater.install(() => {
    const ids = [...accounts, ...extras.values()].filter(a => a.view && !a.view.webContents.isDestroyed()).map(a => a.i);
    store.set('afterUpdate', { from: app.getVersion(), at: Date.now(), ids }); store.flush();
  }));
  ipcMain.handle('engine:sim', (_e, mon, opt) => { return engineCall('sim', mon, opt || {}); });
  ipcMain.handle('engine:perfect', (_e, mon, opt) => { return engineCall('perfect', mon, opt || {}); });
  ipcMain.handle('engine:duel', (_e, a, b) => { return engineCall('duel', a, b); });
  ipcMain.handle('engine:stats', (_e, mon) => engineCall('stats', mon));
  ipcMain.handle('radar:test', () => { radarTest(); return true; });
  ipcMain.handle('open:external', (_e, url) => { if (/^https:\/\/pokeafk\.io\//.test(url)) shell.openExternal(url); return true; });
  ipcMain.handle('feed:clear', () => { store.get().feed = []; store.save(); return true; });
}

function radarTest() {
  const fake = { t: 'market', list: [{ id: 'teste-' + Date.now(), seller: 'Exemplo', price: 1000, mon: { dex: 248, lv: 50, shiny: true, ivs: [31, 31, 31, 31, 31, 31], nature: 3 } }] };
  const d = store.get();
  const rule = { dex: 248, shinyOnly: true, maxPrice: 5000, on: true, test: true };
  d.watch.push(rule);
  try { processFrame(0, JSON.stringify(fake)); } finally { d.watch.splice(d.watch.indexOf(rule), 1); }
}

setInterval(() => { if (store) checkEggs(); }, 60000).unref?.();
setInterval(()=>{
  if(!marketIntel?.cfg.enabled)return;
  try{
    const r=marketIntel.alert();if(!r)return;
    const name=r.kind==='mon'?speciesName(r.dex):r.item,cur=marketIntel.cfg.filters.currency==='gems'?' gemas':' ₽';
    const message=name+' · '+r.priceValue.toLocaleString('pt-BR')+cur+' · '+r.discount+'% abaixo da mediana de '+r.peerCount+' anúncios comparáveis.';
    send('intel:hit',{text:message});
    alertCenter(Number.isInteger(r.account)?r.account-1:-1,'market','Oportunidade de mercado',message,{key:r.id+'|'+r.price+'|'+r.gems,priority:'high'});
  }catch(e){log('inteligência de mercado',e.message);}
},15000).unref?.();

// Saúde: observação local, independente do perfil, sem ações de recuperação próprias.
function checkHealth(){
 if(!health||quitting)return;
 try{const {snapshot,notices}=health.tick();send('health:status',snapshot.summary.critical+snapshot.summary.warning);
  if(notices.length){const labels=notices.slice(0,3).map(n=>{
   const owner=n.scope==='account'?snapshot.accounts.find(a=>a.account===n.id)?.name:n.scope==='live'?snapshot.lives.find(a=>a.id===n.id)?.channel:'Deck';
   return (owner||'Deck')+': '+n.title;
  });const message=labels.join(' · ')+(notices.length>3?' · mais '+(notices.length-3):'');
   feed(-1,'saude',message);send('toast',message);
   alertCenter(-1,'health','Saúde das contas',message,{priority:notices.some(n=>n.level==='critical')?'high':'normal'});
  }
 }catch(e){log('saúde',e.message);}
}
setInterval(checkHealth,15000).unref?.();

// Estoques: alerta agrupado por conta, independente da aba ou perfil de desempenho.
setInterval(()=>{
  if(!resources)return;
  try{const r=resources.poll();send('resources:status',r.count);
   for(const n of r.notices){const list=n.items.slice(0,4).map(x=>x.name+' ('+x.quantity.toLocaleString('pt-BR')+')').join(', '),text=n.name+': estoque baixo — '+list+(n.items.length>4?' e mais '+(n.items.length-4):'')+'.';
    feed(n.account-1,'recurso',text);send('toast',text);
    alertCenter(n.account-1,'resource','Estoque baixo',text);
   }
  }catch(e){log('recursos',e.message);}
},15000).unref?.();

// A ausência de mensagens não prova desconexão. O watchdog observa falhas reais.
setInterval(() => {if(store)pushStates();},30000).unref?.();

// versão nova pronta: aviso do Windows, uma vez por versão. O alerta grande dentro do app é da tela (renderUpdate)
let toldUpdate = null;
function onUpdateState(ch, st) {
  send(ch, st);
  if (st.state !== 'ready' || toldUpdate === st.version) return;
  toldUpdate = st.version;
  if (win && !win.isFocused()) win.flashFrame(true);
  alertCenter(-1,'system','Atualização disponível','PokeAfk Deck '+st.version+' já está baixado. Abra o Deck para atualizar.',{key:'update|'+st.version});
}

// voltou de uma atualização: reabre as contas que estavam abertas
function resumeAfterUpdate(ms) {
  const au = store.get().afterUpdate; if (!au) return;
  store.set('afterUpdate', null);
  if (au.from === app.getVersion() || Date.now() - au.at > 15 * 60000) return;
  justUpdated = app.getVersion();
  const ids = (Array.isArray(au.ids) ? au.ids : []).filter(accOf);
  if (ids.length) setTimeout(() => openAll(ids).catch(e => log('reabrir', e.message)), ms);
}

app.whenReady().then(() => {
  store = new Store(app.getPath('userData'));
  performanceConfig=cleanPerformance(store.get().deckPerformance);
  games.migrateGames(store.get()); store.save(); syncPanels();
  try { engine.catalog = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'catalogo.json'), 'utf8')); } catch { }
  for (let i = 0; i < 4; i++) accounts.push({ i, view: null, popout: null, status: 'parado', restarts: 0, team: store.get().teams[i]?.team || null });
  liveDeck=new LiveDeck({store,win:()=>win,send});
  extensionDeck=new ExtensionsDeck({store,win:()=>win,send,partition:partOf,gameWc:i=>accounts[i]?.view?.webContents});
  marketIntel=new MarketIntel({dir:app.getPath('userData'),market:marketList});
  dashboard=new Dashboard({dir:app.getPath('userData'),store,curve:CURVE,accounts:()=>accounts.map(a=>({...accountState(a),trainerAt:a.trainerAt,box:a.col?.box??store.get().teams[a.i]?.box??null})),lives:()=>liveDeck.state().channels});
  finance=new Finance({dir:app.getPath('userData'),dashboard});
  resources=new ResourceWatch({store,accounts:()=>accounts.map(a=>accountState(a)),catalog:()=>engine.catalog});
  health=new HealthMonitor({store,accounts:()=>accounts.map(a=>{
    const wc=a.view?.webContents;let throttling=null,rendererGone=false;
    try{if(wc){rendererGone=wc.isDestroyed();if(!rendererGone){const v=typeof wc.getBackgroundThrottling==='function'?wc.getBackgroundThrottling():wc.backgroundThrottling;if(typeof v==='boolean')throttling=v;}}}catch{}
    return {name:cfgOf(a.i).name,status:a.status,loaded:!!a.view,ws:!!a.wsOpen,lastFrameAt:a.lastFrame||null,restarts:a.restarts,drawn:a.drawn??null,throttling,rendererGone};
   }),lives:()=>liveDeck.healthState(),performance:deckPerformance,routeName:huntName});
  collectionIntel=new CollectionIntel({store,catalog:()=>engine.catalog,accounts:()=>accounts});
  notifications=new NotificationCenter({store,dir:app.getPath('userData'),cryptoStorage:safeStorage,windows:r=>{
   if(!Notification.isSupported())return false;const n=new Notification({title:'PokeAfk Deck · '+r.title,body:r.text,icon:appIcon(),silent:true});n.on('click',()=>{showWin();send('nav',{tab:'notificacoes'});});n.show();return true;
  },onChange:n=>{send('notifications:status',n);if(tray&&!tray.isDestroyed())tray.setToolTip('PokeAfk Deck · '+n+' notificações não lidas');}});
  valuables=new ValuableWatch({catalog:()=>engine.catalog,config:()=>notifications.cfg,onValue:(i,v,key)=>{
    const name=v.name||speciesName(v.dex),parts=[(v.shiny?'✦ Shiny ':'')+name,v.level!==null?'Nv. '+v.level:null,v.total!==null?'IV '+v.total+'/186':null,v.score!==null?'Perfil '+v.score+'%':null].filter(Boolean),message=parts.join(' · ')+' — novo na coleção; origem não confirmada.';
    if(alertCenter(i,'valuable','Pokémon valioso na coleção',message,{key:i+'|'+key,priority:v.shiny||v.perfect?'high':'normal'}))send('toast',message);
  }});
  dataCenter=new DataCenter({store,dashboard:account=>dashboard.query({account,days:7}),marketIntel:()=>marketIntel.query({}),accounts:()=>accounts.map(a=>({...accountState(a),box:a.col?.box??store.get().teams[a.i]?.box??null})),market:marketList,events:()=>evLive,version:app.getVersion()});
  resourceMonitor=new ResourceMonitor({metrics:()=>app.getAppMetrics(),refs:performanceRefs});
  ipc();
  createWindow();
  liveDeck.start();
  checkHealth();
  startEngine();
  if (UPDTEST) {
    updater.init((ch, st) => { send(ch, st); console.log('[update-test]', JSON.stringify({ state: st.state, current: st.current, version: st.version, percent: st.percent, error: st.error })); if (['ready', 'latest', 'error', 'dev'].includes(st.state)) setTimeout(() => app.exit(0), 500); });
    setTimeout(() => { console.log('[update-test] tempo esgotado'); app.exit(1); }, 240000);
  } else if (!SELFTEST) updater.init(onUpdateState);
  if (!SELFTEST && !UPDTEST) resumeAfterUpdate(2500);
  store.get().accounts.forEach((acc, i) => { if (acc.autostart) createAccount(i); });
  for (const i of extras.keys()) if (cfgOf(i).autostart) createAccount(i);
  if (SELFTEST) require('./selftest').run({ app, extras, setLeader, win: () => win, accounts, engine: () => engine, engineCall, processFrame, store, popout, createAccount, applyLayout, checkEvents, evLive, applyImage, openAll, resumeAfterUpdate });
});
app.on('second-instance', showWin);
app.on('before-quit', () => {quitting=true;try {liveDeck?.stop();dataCenter?.stop();marketIntel?.stop();dashboard?.stop();finance?.stop();notifications?.stop();extensionDeck?.stop();store?.close();tray?.destroy();} catch {} });
app.on('window-all-closed', () => app.quit());

module.exports = { processFrame };
