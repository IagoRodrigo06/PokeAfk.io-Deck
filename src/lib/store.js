'use strict';
const fs = require('node:fs'), path = require('node:path');

const DEFAULTS = () => ({
  v: 2,
  accounts: [0, 1, 2, 3].map(i => ({ name: ['Principal', 'Alt 01', 'Alt 02', 'Alt 03'][i], zoom: 0.67, autostart: false, game: 'pokeafk' })),
  dataCenter: {},
  deckLives: {},
  deckExtensions: [],
  games: [],                                   // outros jogos idle cadastrados: { id, name, url }
  layout: { mode: 'grid', focus: 0 },
  watch: [],
  sessions: { 0: [], 1: [], 2: [], 3: [] },
  teams: {},
  xpLog: { 0: [], 1: [], 2: [], 3: [] },
  feed: [],
  catches: { 0: [], 1: [], 2: [], 3: [] },   // capturas, fugas e shinies vistos, com horário
  seen: [],
  profile: { 0: {}, 1: {}, 2: {}, 3: {} },
  bags: {},                                    // bolsa por conta: { items, money, gems, diamonds, at } (lida do jogo)
  eggs: {},                                    // ovos por conta: { eggs, incubator, at } (lidos do jogo)
  eggTold: [],                                 // ovos já avisados
  settings: { trayOnClose: true, trayPreferenceVersion: 1, muteAll: false, muteGame: false, sound: true, notify: true, watchdog: true, deathPenaltyS: 30, maxRisk: 'moderado', evNotify: true, evSound: true, evOnly: false, evOff: [] },
  evTold: [],                                  // raids e eventos já avisados
});

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'pokeafk-deck-dados.json');
    this.data = DEFAULTS();
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = Object.assign(DEFAULTS(), raw);
      for (const k of ['sessions', 'xpLog', 'profile', 'catches']) this.data[k] = Object.assign(DEFAULTS()[k], raw[k] || {});
      this.data.settings = Object.assign(DEFAULTS().settings, raw.settings || {});
      // Retire obsolete seasonal preferences without touching account data.
      delete this.data.settings.anoNovo;
      if (Array.isArray(this.data.settings.evOff)) this.data.settings.evOff = this.data.settings.evOff.filter(k => k !== "natal");
      // 0.1.4: ativa bandeja uma vez; escolhas feitas nesta versão permanecem.
      if(raw.settings?.trayPreferenceVersion!==1){this.data.settings.trayOnClose=true;this.data.settings.trayPreferenceVersion=1;}
      this.data.accounts = DEFAULTS().accounts.map((d, i) => Object.assign(d, (raw.accounts || [])[i] || {}));
    } catch { /* primeiro uso ou arquivo ilegível: começa do padrão */ }
    this.timer = null; this.last = 0; this.busy = null;
  }
  get() { return this.data; }
  set(key, value) { this.data[key] = value; this.save(); return value; }
  // As contas mandam novidades o tempo todo: grava no máximo uma vez a cada 3 s, sem travar o app enquanto escreve.
  // Ao fechar, flush() grava na hora o que faltar.
  save() {
    this.dirty = true;
    if (!this.timer) this.timer = setTimeout(() => this.write(), Math.max(400, this.last + 3000 - Date.now()));
  }
  async write() {
    this.timer = null;
    if (this.busy) { this.save(); return; }
    this.dirty = false; this.last = Date.now();
    const tmp = this.file + '.novo';
    this.busy = (async () => {
      try { await fs.promises.mkdir(path.dirname(this.file), { recursive: true }); await fs.promises.writeFile(tmp, JSON.stringify(this.data)); if (!this.closed) await fs.promises.rename(tmp, this.file); }
      catch { this.dirty = true; }
      this.busy = null;
      if (this.dirty && !this.timer && !this.closed) this.save();
    })();
  }
  // só no fim: daqui em diante uma gravação que estava no meio não passa por cima desta
  close() { this.closed = true; this.flush(); }
  flush() {
    clearTimeout(this.timer); this.timer = null; this.dirty = false; this.last = Date.now();
    const tmp = this.file + '.tmp';
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Store, DEFAULTS };
