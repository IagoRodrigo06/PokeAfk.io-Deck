'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const on = ch => cb => { const f = (_e, d) => cb(d); ipcRenderer.on(ch, f); return () => ipcRenderer.removeListener(ch, f); };

contextBridge.exposeInMainWorld('sky', {
  deck: (action,payload) => {
    const names=['lives-get','lives-config','lives-add','lives-action','lives-layout','lives-login','lives-reward','extensions-get','extensions-install','extensions-toggle','extensions-remove','extensions-popup','extensions-reload','data-get','data-capture','data-clear','data-api','data-copy-key','data-copy-url','data-export','intel-query','intel-config','intel-export','dashboard-query','dashboard-export','finance-query','finance-export','resources-query','resources-config','resources-export','health-query','health-config','health-export','notifications-query','notifications-config','notifications-webhook','notifications-remove-webhook','notifications-test','notifications-ntfy-generate','notifications-ntfy-save','notifications-ntfy-remove','notifications-ntfy-copy','notifications-ntfy-qr','notifications-ntfy-test','notifications-read','notifications-export','collection-query','collection-export','pokemon-lab-data','pokemon-lab-roster','pokemon-lab-simulate','performance-get','performance-config'];
    if(!names.includes(action))return Promise.reject(new Error('Ação desconhecida'));
    return ipcRenderer.invoke('deck:'+action,payload);
  },
  onNotifications: on('notifications:status'),
  onHealth: on('health:status'),
  onResources: on('resources:status'),
  onPerformance: on('deck:performance-state'),
  onIntelHit: on('intel:hit'),
  onDeckLives: on('deck:lives-state'),
  onDeckExtensions: on('deck:extensions-state'),
  state: () => ipcRenderer.invoke('state:get'),
  hideTray: () => ipcRenderer.invoke('app:tray'),
  set: (key, value) => ipcRenderer.invoke('store:set', key, value),
  layout: (visible, cells) => ipcRenderer.invoke('grid:layout', visible, cells),
  open: i => ipcRenderer.invoke('acc:open', i),
  openAll: id => ipcRenderer.invoke('acc:openAll', id),
  reload: i => ipcRenderer.invoke('acc:reload', i),
  close: i => ipcRenderer.invoke('acc:close', i),
  popout: i => ipcRenderer.invoke('acc:popout', i),
  logout: i => ipcRenderer.invoke('acc:clear', i),
  syncAll: () => ipcRenderer.invoke('acc:syncAll'),
  syncToggle: i => ipcRenderer.invoke('sync:toggle', i),
  onToast: on('toast'),
  engineRetry: () => ipcRenderer.invoke('engine:retry'),
  sim: (mon, opt) => ipcRenderer.invoke('engine:sim', mon, opt),
  perfect: (mon, opt) => ipcRenderer.invoke('engine:perfect', mon, opt),
  duel: (a, b) => ipcRenderer.invoke('engine:duel', a, b),
  onEvents: on('events'),
  onEventHit: on('event:hit'),
  stats: mon => ipcRenderer.invoke('engine:stats', mon),
  radarTest: () => ipcRenderer.invoke('radar:test'),
  external: url => ipcRenderer.invoke('open:external', url),
  feedClear: () => ipcRenderer.invoke('feed:clear'),
  onAccounts: on('accounts:state'),
  onEngine: on('engine:state'),
  onFeed: on('feed:add'),
  onRadar: on('radar:hit'),
  onMarket: on('market:seen'),
  onMarketList: on('market:list'),
  onNav: on('nav'),
  panelRefresh: id => ipcRenderer.invoke('panel:refresh', id),
  onPanels: on('panels:state'),
  onHuntEvent: on('hunt:event'),
  onStorePatch: on('store:patch'),
  onBags: on('bags'),
  onUpdate: on('update:state'),
  update: () => ipcRenderer.invoke('update:get'),
  updateCheck: () => ipcRenderer.invoke('update:check'),
  updateInstall: () => ipcRenderer.invoke('update:install'),
  onZoom: on('accounts:zoom'),
});
