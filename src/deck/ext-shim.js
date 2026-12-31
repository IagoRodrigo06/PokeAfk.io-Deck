"use strict";const SHIM_VERSION=6,SHIM_FILE="idledeck-compat.js",BG_WRAPPER="idledeck-background.js",ACTION_PAGE="idledeck-action.html",ACTION_SCRIPT="idledeck-action.js",SOURCE=`/* IdleDeck: APIs do Chrome que o navegador das contas não tem, com respostas vazias (não muda o que a extensão faz). */
(() => {
  const c = globalThis.chrome;
  if (!c) return;
  const ev = () => {
    const l = new Set();
    return { addListener: (f) => l.add(f), removeListener: (f) => l.delete(f), hasListener: (f) => l.has(f), hasListeners: () => l.size > 0, list: () => [...l] };
  };
  const reply = (value, args) => {
    const cb = [...args].reverse().find((a) => typeof a === 'function');
    if (cb) setTimeout(() => cb(value), 0);
    return Promise.resolve(value);
  };
  const fn = (value) => (...args) => reply(typeof value === 'function' ? value(...args) : value, args);
  const def = (name, api) => {
    if (c[name]) return;
    try {
      Object.defineProperty(c, name, { value: api, configurable: true, enumerable: true });
    } catch {}
  };
  const WIN = { id: 1, focused: true, top: 0, left: 0, width: 1280, height: 720, incognito: false, type: 'normal', state: 'normal', alwaysOnTop: false };
  // janela/aba nova pedida logo depois de um clique no ícone: só página da própria extensão, repassada à página auxiliar
  const relay = { nonce: '', until: 0 };
  const root = (() => { try { return c.runtime.getURL('/'); } catch { return ''; } })();
  const isPage = typeof ServiceWorkerGlobalScope === 'undefined' && typeof location !== 'undefined' && !location.pathname.endsWith('/_generated_background_page.html') && location.pathname !== '/idledeck-input-background.html';
  const ownUrl = (url) => {
    try {
      const u = new URL(String(url || ''), root);
      return root && u.href.startsWith(root) ? u.href : '';
    } catch {
      return '';
    }
  };
  const webUrl = (url) => {
    try {
      const u = new URL(String(url || ''));
      return u.protocol === 'https:' ? u.href : '';
    } catch {
      return '';
    }
  };
  const num = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n)) : 0);
  // o clique da pessoa nesta página, como no Chrome: sem ele, nada abre
  const clicked = () => {
    try {
      return !!navigator.userActivation.isActive;
    } catch {
      return false;
    }
  };
  const openHere = (url, width, height) => window.open(url, '_blank', 'popup,width=' + num(width) + ',height=' + num(height));
  const opened = (props) => {
    const p = props && typeof props === 'object' ? props : {};
    const raw = Array.isArray(p.url) ? p.url[0] : p.url;
    const url = ownUrl(raw);
    const to = url || webUrl(raw);
    if (to && isPage) {
      if (clicked()) openHere(to, p.width, p.height);
    } else if (to) {
      const viaIcon = url && relay.nonce && Date.now() < relay.until;
      const ask = viaIcon ? { __idledeck: 'open', nonce: relay.nonce, url } : { __idledeck: 'open-page', url: to };
      try {
        c.runtime.sendMessage({ ...ask, width: num(p.width), height: num(p.height) }, () => void c.runtime.lastError);
      } catch {}
    }
    return url;
  };
  // o script de fundo não abre janela: pede à página dela em que a pessoa acabou de clicar (painel, opções)
  if (isPage && c.runtime && c.runtime.onMessage) {
    // o painel que se fecha logo depois do clique: depois do close(), a página já não abre janela. Espera o pedido chegar
    const close = window.close.bind(window);
    let closing = false;
    window.close = () => {
      if (!clicked()) return close();
      closing = true;
      setTimeout(close, 800);
    };
    c.runtime.onMessage.addListener((m, sender) => {
      if (!m || m.__idledeck !== 'open-page' || !sender || !String(sender.url || '').startsWith(root) || !clicked()) return;
      const to = ownUrl(m.url) || webUrl(m.url);
      if (to) openHere(to, m.width, m.height);
      if (closing) close();
    });
  }
  // painel lateral: a página de agora (manifesto ou setOptions) e se o clique no ícone abre o painel
  const manifest = (() => { try { return c.runtime.getManifest() || {}; } catch { return {}; } })();
  // Only the isolated extension background window receives this bridge. No game page gets it.
  const inputBridge = globalThis.__idledeckInputBridge;
  if (inputBridge && inputBridge.version === 1 && (manifest.permissions || []).includes('debugger')) {
    const detached = ev();
    inputBridge.onDetach((target, reason) => { for (const f of detached.list()) { try { f(target, reason); } catch (e) { console.error(e); } } });
    // Promise is the canonical API; callbacks use runtime.lastError if it is configurable.
    const invoke = (req, cb) => {
      const p = inputBridge.request(req);
      if (typeof cb !== 'function') return p;
      p.then(value => cb(value), error => {
        const message = String(error && error.message || error);
        const old = Object.getOwnPropertyDescriptor(c.runtime, 'lastError');
        try {
          Object.defineProperty(c.runtime, 'lastError', { value: { message }, configurable: true });
        } catch (_) {
          console.error('IdleDeck input callback failed; use the Promise API:', message);
          // Do not report a successful callback when the error cannot be represented.
          return;
        }
        try { cb(); } finally {
          try { if (old) Object.defineProperty(c.runtime, 'lastError', old); else delete c.runtime.lastError; } catch (_) {}
        }
      });
      return undefined;
    };
    const api = {
      idledeckInputAPI: 1,
      getTargets: cb => invoke({ op: 'getTargets' }, cb),
      attach: (target, version, cb) => invoke({ op: 'attach', target, version }, cb),
      detach: (target, cb) => invoke({ op: 'detach', target }, cb),
      sendCommand: (target, method, params, cb) => invoke({ op: 'sendCommand', target, method, params: typeof params === 'function' ? {} : (params || {}) }, typeof params === 'function' ? params : cb),
      onDetach: detached,
      onEvent: ev(), // No privileged CDP event stream is exposed.
    };
    def('idledeckInput', api); // explicit alias if Chromium does not allow replacing chrome.debugger
    try { Object.defineProperty(c, 'debugger', { value: api, configurable: true, enumerable: true }); }
    catch (error) { console.error('IdleDeck: could not install debugger input API', error); }
  }

  const side = { path: (manifest.side_panel && manifest.side_panel.default_path) || '', enabled: true, onClick: false };
  const PANEL = 'idledeck-sidepanel';
  const openPanel = (path) => {
    const url = ownUrl(path || side.path);
    if (!url || !side.enabled) return false;
    if (isPage && typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(url, '_blank', PANEL); // página da extensão (painel, balão): o clique da pessoa vale aqui
      return true;
    }
    if (!relay.nonce || Date.now() >= relay.until) return false; // script de fundo: só logo depois de um clique no ícone
    try {
      c.runtime.sendMessage({ __idledeck: 'panel', nonce: relay.nonce, url }, () => void c.runtime.lastError);
    } catch {}
    return true;
  };
  def('sidePanel', {
    Side: { LEFT: 'left', RIGHT: 'right' },
    open: (opts, ...rest) => reply((openPanel(), undefined), [opts, ...rest]),
    close: (...args) => reply(undefined, args),
    setOptions: (opts, ...rest) => {
      const o = opts && typeof opts === 'object' ? opts : {};
      if (typeof o.path === 'string') side.path = o.path;
      if (typeof o.enabled === 'boolean') side.enabled = o.enabled;
      return reply(undefined, [opts, ...rest]);
    },
    getOptions: (...args) => reply({ path: side.path, enabled: side.enabled }, args),
    setPanelBehavior: (b, ...rest) => {
      if (b && typeof b.openPanelOnActionClick === 'boolean') side.onClick = b.openPanelOnActionClick;
      return reply(undefined, [b, ...rest]);
    },
    getPanelBehavior: (...args) => reply({ openPanelOnActionClick: side.onClick }, args),
    setLayout: (...args) => reply(undefined, args),
    getLayout: (...args) => reply({ side: 'right' }, args),
    onOpened: ev(),
    onClosed: ev(),
  });
  // a aba ativa é a página do jogo desta conta (o Electron diria: a que tem o foco)
  if (c.tabs && typeof c.tabs.query === 'function') {
    const query = c.tabs.query.bind(c.tabs);
    const FOCUS = ['active', 'currentWindow', 'lastFocusedWindow', 'windowId', 'highlighted'];
    const asks = (q) => q.active === true || q.highlighted === true || q.currentWindow === true || q.lastFocusedWindow === true;
    // nas páginas da extensão abertas pelo app (painel, balão, janelas), o main diz qual aba é o jogo desta conta
    // (__idledeckGameTab, logo que a página carrega): sem a permissão "tabs", as abas vêm sem endereço
    const inPage = typeof ServiceWorkerGlobalScope === 'undefined';
    let waited = false;
    const hinted = async () => {
      for (let i = 0; inPage && !waited && i < 20 && !(globalThis.__idledeckGameTab > 0); i++) await new Promise((r) => setTimeout(r, 50));
      waited = true;
      return Number(globalThis.__idledeckGameTab) || 0;
    };
    const run = async (q) => {
      if (!asks(q)) return query(q);
      const rest = { ...q };
      for (const k of FOCUS) delete rest[k];
      const all = ((await query(rest)) || []).filter((t) => t && typeof t.id === 'number');
      const hint = await hinted();
      let pick = hint ? all.find((t) => t.id === hint) : null;
      if (!pick) {
        const games = all.filter((t) => typeof t.url === 'string' && /^https?:/i.test(t.url) && !t.url.startsWith(root));
        if (games.length) pick = games.find((t) => t.active) || games.reduce((a, b) => (a.id < b.id ? a : b));
      }
      if (!pick) return query(q); // sem como saber: a resposta do Electron, como antes
      const page = pick.id === hint && globalThis.__idledeckGamePage; // só com activeTab (quem decide é o main)
      return [{ ...pick, ...(page && !pick.url ? page : {}), active: true, highlighted: true }];
    };
    try {
      Object.defineProperty(c.tabs, 'query', {
        configurable: true,
        enumerable: true,
        value: (info, cb) => {
          const p = run(info && typeof info === 'object' ? info : {});
          if (typeof cb === 'function') {
            p.then((r) => cb(r), () => cb([]));
            return undefined;
          }
          return p;
        },
      });
    } catch {}
  }
  const newWindow = (props) => {
    const url = opened(props);
    return { ...WIN, id: 2, type: (props && props.type) || 'normal', tabs: [{ id: -1, windowId: 2, index: 0, url, active: true, highlighted: true, pinned: false, incognito: false }] };
  };
  def('windows', {
    WINDOW_ID_NONE: -1,
    WINDOW_ID_CURRENT: -2,
    WindowType: { NORMAL: 'normal', POPUP: 'popup', PANEL: 'panel', APP: 'app', DEVTOOLS: 'devtools' },
    WindowState: { NORMAL: 'normal', MINIMIZED: 'minimized', MAXIMIZED: 'maximized', FULLSCREEN: 'fullscreen' },
    get: fn(WIN), getCurrent: fn(WIN), getLastFocused: fn(WIN), getAll: fn([WIN]), update: fn(WIN),
    create: (props, ...rest) => reply(newWindow(props), [props, ...rest]), remove: (...args) => reply(undefined, args),
    onCreated: ev(), onRemoved: ev(), onFocusChanged: ev(), onBoundsChanged: ev(),
  });
  def('commands', { getAll: fn([]), onCommand: ev() });
  const menus = {
    ContextType: { ALL: 'all', PAGE: 'page', FRAME: 'frame', SELECTION: 'selection', LINK: 'link', EDITABLE: 'editable', IMAGE: 'image', VIDEO: 'video', AUDIO: 'audio', ACTION: 'action' },
    ItemType: { NORMAL: 'normal', CHECKBOX: 'checkbox', RADIO: 'radio', SEPARATOR: 'separator' },
    create: (props, cb) => { if (typeof cb === 'function') setTimeout(cb, 0); return (props && props.id) || 1; },
    update: fn(undefined), remove: fn(undefined), removeAll: fn(undefined), onClicked: ev(),
  };
  def('contextMenus', menus);
  def('permissions', { contains: fn(true), getAll: fn({ permissions: [], origins: [] }), request: fn(false), remove: fn(false), onAdded: ev(), onRemoved: ev() });
  def('notifications', { create: fn(''), update: fn(false), clear: fn(true), getAll: fn({}), getPermissionLevel: fn('denied'), onClicked: ev(), onClosed: ev(), onButtonClicked: ev(), onPermissionLevelChanged: ev(), onShowSettings: ev() });
  def('fontSettings', { getFontList: fn([]), getFont: fn({ fontId: '' }), setFont: fn(undefined), clearFont: fn(undefined), getDefaultFontSize: fn({ pixelSize: 16 }), getDefaultFixedFontSize: fn({ pixelSize: 13 }), getMinimumFontSize: fn({ pixelSize: 0 }), onFontChanged: ev(), onDefaultFontSizeChanged: ev() });
  // storage.sync existe mas recusa tudo ("sync is not available"): fica no armazenamento local da extensão, no PC
  if (c.storage && c.storage.local) {
    try {
      Object.defineProperty(c.storage, 'sync', { value: c.storage.local, configurable: true, enumerable: true });
    } catch {}
  }
  // pedaços de APIs que existem pela metade aqui
  const fill = (obj, name, value) => {
    if (obj && typeof obj[name] !== 'function') {
      try {
        Object.defineProperty(obj, name, { value, configurable: true });
      } catch {}
    }
  };
  fill(c.extension, 'isAllowedFileSchemeAccess', fn(false));
  fill(c.extension, 'isAllowedIncognitoAccess', fn(false));
  // existe no Electron, mas sempre recusa ("Could not create an options page")
  try {
    const options = (manifest.options_ui && manifest.options_ui.page) || manifest.options_page || '';
    Object.defineProperty(c.runtime, 'openOptionsPage', { value: fn(() => void (options && opened({ url: options }))), configurable: true, enumerable: true });
  } catch {}
  fill(c.runtime, 'setUninstallURL', fn(undefined));
  fill(c.tabs, 'create', (props, ...rest) => reply({ id: -1, windowId: 1, index: 0, url: opened(props), active: true, highlighted: true, pinned: false, incognito: false }, [props, ...rest]));
  // o clique no ícone, só no script de fundo (as páginas da extensão também carregam este arquivo)
  const background = typeof location !== 'undefined' && location.pathname === '/idledeck-input-background.html' || (typeof ServiceWorkerGlobalScope !== 'undefined' ? self instanceof ServiceWorkerGlobalScope : typeof location !== 'undefined' && /\\/_generated_background_page\\.html$/.test(location.pathname));
  if (background && c.runtime && c.runtime.onMessage) {
    const clicks = [];
    for (const name of ['action', 'browserAction']) {
      if (!c[name]) continue;
      const event = ev();
      try {
        Object.defineProperty(c[name], 'onClicked', { value: event, configurable: true, enumerable: true });
        clicks.push(event);
      } catch {}
    }
    const helper = root + '${ACTION_PAGE}';
    c.runtime.onMessage.addListener((m, sender, respond) => {
      if (!m || m.__idledeck !== 'action-click' || !sender || !String(sender.url || '').startsWith(helper)) return;
      const fns = clicks.flatMap((e) => e.list());
      relay.nonce = String(m.nonce || '');
      relay.until = Date.now() + 10000;
      // openPanelOnActionClick: como no Chrome, o clique abre o painel e não chega a quem escuta
      if (side.onClick && side.enabled && side.path) {
        respond({ handled: 1 });
        openPanel();
        return;
      }
      respond({ handled: fns.length });
      const tab = m.tab && typeof m.tab === 'object' ? m.tab : {};
      for (const f of fns) {
        try {
          const r = f(tab, { modifiers: [], button: 0 });
          if (r && typeof r.catch === 'function') r.catch((err) => console.error(err));
        } catch (err) {
          console.error(err);
        }
      }
    });
  }
  def('idle', { queryState: fn('active'), setDetectionInterval: () => {}, onStateChanged: ev() });
})();
`,SHIMMED=new Set(["storage.sync","windows","commands","contextMenus","permissions","notifications","fontSettings","idle","sidePanel"]),ACTION_HTML=`<!doctype html><meta charset="utf-8"><title>IdleDeck</title><script src="/${ACTION_SCRIPT}"><\/script>`,ACTION_SOURCE=`/* IdleDeck: repassa o clique no ícone ao script de fundo e pede a janela que ele abrir (ext-shim.js). */
(() => {
  const q = new URLSearchParams(location.hash.slice(1));
  const nonce = q.get('n') || '';
  const tabId = Number(q.get('tab'));
  const size = (n) => (Number.isFinite(n) && n > 0 ? Math.round(n) : 0);
  chrome.runtime.onMessage.addListener((m) => {
    if (!m || m.nonce !== nonce || typeof m.url !== 'string') return;
    if (m.__idledeck === 'open') window.open(m.url, '_blank', 'popup,width=' + size(m.width) + ',height=' + size(m.height));
    else if (m.__idledeck === 'panel') window.open(m.url, '_blank', 'idledeck-sidepanel');
  });
  const send = (tab) =>
    chrome.runtime.sendMessage({ __idledeck: 'action-click', nonce, tab }, (r) => {
      void chrome.runtime.lastError;
      document.title = r && r.handled ? 'idledeck:ok' : 'idledeck:none';
    });
  if (Number.isInteger(tabId) && tabId > 0 && chrome.tabs && chrome.tabs.get) {
    chrome.tabs.get(tabId, (tab) => {
      void chrome.runtime.lastError;
      send(tab || { id: tabId });
    });
  } else send({});
})();
`;
const INPUT_MARKER = "idledeck-input.json", INPUT_PAGE = "idledeck-input-background.html", INPUT_ORIGINAL = "idledeck-input-original-bg.json";
function inputBackground(files, manifest, bg) {
  // Reserved files cannot be supplied by an extension to claim a native bridge.
  files.delete(INPUT_PAGE); files.delete(INPUT_ORIGINAL);
  let opt; try { opt=JSON.parse(files.get(INPUT_MARKER)?.toString("utf8")||"null"); } catch { return; }
  if (opt?.api!==1 || opt?.background!=="page" || !manifest.permissions?.includes("debugger")) return;
  let scripts=[];
  if(typeof bg.service_worker==="string" && bg.type!=="module")scripts=[bg.service_worker];
  else if(Array.isArray(bg.scripts))scripts=bg.scripts;
  if(!scripts.length || scripts.some(x=>typeof x!=="string" || !/^[A-Za-z0-9_./-]+\.js$/.test(x) || x.split("/").includes("..") || !files.has(x.replace(/^\//,""))))return;
  files.set(INPUT_ORIGINAL,Buffer.from(JSON.stringify(bg)));
  files.delete(BG_WRAPPER);
  delete manifest.background;
  // Prevent duplicate execution of a native worker and the compatibility background page.
  const paths=[SHIM_FILE,...scripts.map(x=>x.replace(/^\//,""))];
  files.set(INPUT_PAGE,Buffer.from('<!doctype html><meta charset="utf-8"><title>IdleDeck Input API</title>'+paths.map(x=>'<script src="/'+x+'"></script>').join('')));
}

function applyShim(i){const n=new Map(i);let o;try{o=JSON.parse(n.get("manifest.json").toString("utf8").replace(/^﻿/,""))}catch{return n}n.set(SHIM_FILE,Buffer.from(SOURCE));const e=o.background||{};if((e.service_worker||Array.isArray(e.scripts)||e.page)&&(n.set(ACTION_PAGE,Buffer.from(ACTION_HTML)),n.set(ACTION_SCRIPT,Buffer.from(ACTION_SOURCE))),typeof e.service_worker=="string"&&e.service_worker){const t=e.service_worker.replace(/^\//,""),a=e.type==="module"?`import './${SHIM_FILE}';
import './${t}';
`:`importScripts('/${SHIM_FILE}', '/${t}');
`;n.set(BG_WRAPPER,Buffer.from(`/* IdleDeck: carrega a compatibilidade e depois o script de fundo da extensão, sem mudar ele (${t}) */
${a}`)),o.background={...e,service_worker:BG_WRAPPER}}else Array.isArray(e.scripts)&&(o.background={...e,scripts:[SHIM_FILE,...e.scripts]});inputBackground(n,o,e);n.set("manifest.json",Buffer.from(JSON.stringify(o,null,2)));for(const[t,a]of n){if(!/\.html?$/i.test(t)||t===ACTION_PAGE)continue;const r=a.toString("utf8");if(r.includes(SHIM_FILE))continue;const s=`<script src="/${SHIM_FILE}"><\/script>`,c=/<head[^>]*>/i.test(r)?r.replace(/<head[^>]*>/i,l=>`${l}${s}`):`${s}${r}`;n.set(t,Buffer.from(c))}return n}function unshim(i){const n=new Map(i);n.delete(SHIM_FILE),n.delete(ACTION_PAGE),n.delete(ACTION_SCRIPT);const o=n.get(BG_WRAPPER),inputOriginal=n.get(INPUT_ORIGINAL);n.delete(BG_WRAPPER);n.delete(INPUT_PAGE);n.delete(INPUT_ORIGINAL);try{const e=JSON.parse(n.get("manifest.json").toString("utf8"));if(inputOriginal){e.background=JSON.parse(inputOriginal.toString("utf8"))}else if(e.background&&e.background.service_worker===BG_WRAPPER&&o){const t=/\(([^)]+)\)\s*\*\//.exec(o.toString("utf8"));t&&(e.background.service_worker=t[1])}else e.background&&Array.isArray(e.background.scripts)&&(e.background.scripts=e.background.scripts.filter(t=>t!==SHIM_FILE));n.set("manifest.json",Buffer.from(JSON.stringify(e,null,2)))}catch{}for(const[e,t]of n)/\.html?$/i.test(e)&&n.set(e,Buffer.from(t.toString("utf8").split(`<script src="/${SHIM_FILE}"><\/script>`).join("")));return n}module.exports={SHIM_VERSION:6,SHIM_FILE,BG_WRAPPER,ACTION_PAGE,SHIMMED,applyShim,unshim};
