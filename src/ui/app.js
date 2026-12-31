'use strict';
/* global sky, SkyFarm */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n, d = 0) => (n === null || n === undefined || !Number.isFinite(+n)) ? '—' : (+n).toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const big = n => { if (!Number.isFinite(n)) return '—'; const a = Math.abs(n); return a >= 1e9 ? nf(n / 1e9, 2) + ' bi' : a >= 1e6 ? nf(n / 1e6, a >= 1e7 ? 1 : 2) + ' mi' : a >= 1e4 ? nf(n / 1e3, 0) + ' mil' : nf(n, 0); };
const dur = h => { if (!Number.isFinite(h)) return '—'; const m = Math.round(h * 60); if (m < 60) return m + ' min'; if (h < 48) return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); return nf(h / 24, 1) + ' dias'; };
const ago = t => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'agora' : s < 3600 ? Math.round(s / 60) + ' min' : Math.round(s / 3600) + ' h'; };
const hhmm = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const COLORS = ['#8a7cf0', '#25ad9d', '#e88d22', '#e8639f'];
const STAT_KEYS = [['hp', 'HP'], ['atk', 'Ataque'], ['def', 'Defesa'], ['spa', 'Atq. esp.'], ['spd', 'Def. esp.'], ['spe', 'Velocidade']];
const TYPE_PT = { normal: 'Normal', fighting: 'Lutador', flying: 'Voador', poison: 'Venenoso', ground: 'Terrestre', rock: 'Pedra', bug: 'Inseto', ghost: 'Fantasma', steel: 'Aço', fire: 'Fogo', water: 'Água', grass: 'Planta', electric: 'Elétrico', psychic: 'Psíquico', ice: 'Gelo', dragon: 'Dragão', dark: 'Sombrio', fairy: 'Fada' };
const TYPE_COLOR = { normal: '#85845c', fighting: '#c0443e', flying: '#7a67d3', poison: '#a044a0', ground: '#b58722', rock: '#94801f', bug: '#7f9111', ghost: '#6c5598', steel: '#74748f', fire: '#d9621d', water: '#3f73d6', grass: '#4c9a2a', electric: '#b98b00', psychic: '#e0417a', ice: '#3a9a97', dragon: '#6f55dd', dark: '#6b5547', fairy: '#c9609a', crystal: '#2f8fb0' };
const REGION_PT = { kanto: 'Kanto', johto: 'Johto', hoenn: 'Hoenn', outland: 'Outland', frontier: 'Frontier', boreal: 'Sinnoh', orre: 'Orre', nightmare: 'Nightmare' };
// Natureza: índice i aumenta [atk,def,spe,spa,spd][floor(i/5)] e diminui [..][i%5] (neutra quando iguais)
const BADGE_REGIONS = ['kanto', 'johto', 'hoenn', 'boreal'];   // regiões com ginásio (no código do jogo, Sinnoh é "boreal")
const NAT_STATS = ['Atq', 'Def', 'Vel', 'AtE', 'DfE'];
const natLabel = (n, i) => { const up = Math.floor(i / 5), dn = i % 5; return up === dn ? `${n} (neutra)` : `${n} (+${NAT_STATS[up]} −${NAT_STATS[dn]})`; };

let S = { store: null, accounts: [], engine: {}, catalog: null, curve: [] };

// ---------- ícones (menu, títulos e logo) ----------
const NAV_EMOJI = { hunts: '🌿', farm: '📈', eventos: '🔔', radar: '🏷️', bolsa: '🎒', hist: '📜', guia: '📖', ajustes: '⚙️' };
const navIcon = t => t === 'contas' ? pxBall('#e0483e') : t === 'calc' ? monImg(137, false, 'nav-mon') : NAV_EMOJI[t] ? `<i class="nav-em">${NAV_EMOJI[t]}</i>` : '';
$$('#nav button').forEach(b => { const s = b.querySelector('svg'), n = navIcon(b.dataset.tab); if (s && n) s.outerHTML = n; });
const sel = { hunts: 0, farm: 0, hist: 0 };
const lastSim = {};
let tab = 'contas';

// ---------- util ----------
function toast(msg, hit) {
  const t = document.createElement('div'); t.className = 'toast' + (hit ? ' hit' : ''); t.textContent = msg;
  $('#toasts').replaceChildren(t); setTimeout(() => t.remove(), hit ? 9000 : 4200);
}
let audio;
function chime() {
  if (S.store?.settings?.muteAll) return;   // Mute all: nenhum som do PokeAfk Deck
  try {
    audio = audio || new AudioContext(); audio.resume();
    [660, 880, 1175, 1568].forEach((f, j) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + j * .13; o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.connect(audio.destination); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .35); o.start(t); o.stop(t + .4); });
  } catch { }
}
const save = key => sky.set(key, S.store[key]);
const species = dex => S.catalog?.species.find(s => s.dex === +dex);
const speciesByName = name => { const n = norm(name); return S.catalog?.species.find(s => norm(s.name) === n) || S.catalog?.species.find(s => norm(s.name).startsWith(n)); };
const moveById = id => S.catalog?.moves.find(m => m.id === +id);
const typeChips = types => `<span class="types">${(types || []).map(t => `<span class="ty" style="--t:${TYPE_COLOR[t] || '#777'}">${TYPE_PT[t] || t}</span>`).join('')}</span>`;
const accName = i => S.store.accounts[i].name;

// Ajustes feitos à mão valem só enquanto o app está aberto: ao abrir, tudo volta a seguir o jogo
const hov = [{}, {}, {}, {}];
const PASS = { johto: 'johto-pass', hoenn: 'hoenn-pass', boreal: 'sinnoh-pass', outland: 'outland-pass', frontier: 'frontier-pass' };
function profile(i) {
  const p = S.store.profile[i] || (S.store.profile[i] = {}), o = hov[i];
  const d = { trainerLv: 100, pct: 0, goal: 110, regions: ['kanto'], badges: { kanto: 8, johto: 0, hoenn: 0, boreal: 0 }, boost: 1, maxRisk: S.store.settings.maxRisk || 'moderado', metric: 'trainer', source: 'lead', mon: { dex: 9, lv: 50, ivs: [15, 15, 15, 15, 15, 15], nature: 0, shiny: false, moves: [] } };
  for (const k of Object.keys(d)) if (p[k] === undefined) p[k] = structuredClone(d[k]);
  if (!o.init) { o.init = true; p.source = 'lead'; delete p._trainerSet; }
  // nível e % do nível: do jogo ao vivo ou do último XP lido
  const last = (S.store.xpLog?.[i] || []).at(-1), t = S.accounts[i]?.trainer || (last ? { lv: last[1], xp: last[2] } : null);
  if (t && !o.trainerLv) { p.trainerLv = t.lv; if (!o.pct) p.pct = Math.floor((SkyFarm.pctOf(S.curve, t.lv, t.xp) || 0) * 10) / 10; }
  if (p.goal <= p.trainerLv) p.goal = Math.floor(p.trainerLv / 10) * 10 + 10;
  const gb = S.accounts[i]?.profile?.badges;
  if (gb && Object.keys(gb).length) for (const r of BADGE_REGIONS) p.badges[r] = gb[r] ?? 0;   // insígnias lidas do jogo
  // regiões: Kanto, as que têm passe na bolsa, insígnia ou caça já feita
  const bag = S.store.bags?.[i]?.items;
  if (bag && !o.regions) p.regions = (S.catalog?.regions || Object.keys(REGION_PT)).filter(r => r === 'kanto' || bag[PASS[r]] > 0 || p.badges[r] > 0 || (S.store.sessions[i] || []).some(s => s.auto && s.huntId && S.catalog?.huntNames[s.huntId]?.region === r));
  return p;
}

// ---------- navegação ----------
function go(t) {
  tab = t;
  document.body.classList.forEach(c => c.startsWith('t-') && document.body.classList.remove(c)); document.body.classList.add('t-' + t);
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.tab').forEach(s => s.classList.toggle('on', s.id === 'tab-' + t));
  if (t === 'radar') { if ($('#radarBadge').textContent !== '0') radarView('alertas'); fillMarketForm(); renderMarket(); $('#radarBadge').hidden = true; $('#radarBadge').textContent = '0'; renderRadar(); }
  if (t === 'hist') refresh().then(renderHist);
  if (t === 'farm') renderFarm();
  if (t === 'hunts') renderHuntForm();
  if (t === 'calc' && typeof calcView === 'function') calcView(pf.view);
  if (t === 'guia' && typeof renderGuia === 'function') renderGuia();
  if (t === 'ajustes') renderSettings();
  if (t === 'bolsa') renderBag();
  if (t === 'eventos') { $('#evBadge').hidden = true; $('#evBadge').textContent = '0'; renderEvents(); }
  if (typeof placeNotice === 'function') placeNotice();
  if (typeof renderPanel === 'function') renderPanel();   // painel de outro jogo e menu dos meus jogos
  requestAnimationFrame(layout);
  if(window.DeckUI)window.DeckUI.tab(t);
  if(window.DataCenterUI)window.DataCenterUI.tab(t);
  if(window.MarketIntelUI)window.MarketIntelUI.tab(t);
  if(window.DashboardUI)window.DashboardUI.tab(t);
  if(window.FinanceUI)window.FinanceUI.tab(t);
  if(window.ResourcesUI)window.ResourcesUI.tab(t);
  if(window.HealthUI)window.HealthUI.tab(t);
  if(window.NotificationsUI)window.NotificationsUI.tab(t);
  if(window.CollectionUI)window.CollectionUI.tab(t);
  if(window.LevelGoalUI)window.LevelGoalUI.tab(t);
  if(window.DeckPerformance)window.DeckPerformance.tab(t);
}
$$('#nav button').forEach(b => b.onclick = () => go(b.dataset.tab));

function accSegs() {
  $$('.acc-seg').forEach(seg => {
    const target = seg.dataset.target;
    seg.innerHTML = [0, 1, 2, 3].map(i => `<button data-i="${i}" class="${sel[target] === i ? 'on' : ''}"><span style="color:${COLORS[i]}">●</span> ${esc(accName(i))}</button>`).join('');
    seg.querySelectorAll('button').forEach(b => b.onclick = () => { sel[target] = +b.dataset.i; huntView = 'rank'; accSegs(); ({ hunts: renderHuntForm, farm: renderFarm, hist: renderHist })[target](); });
  });
}

// ---------- CONTAS ----------
const ICON_BALL = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-width="4"/><path d="M4 32h18m20 0h18" stroke="currentColor" stroke-width="4"/><circle cx="32" cy="32" r="9" fill="none" stroke="currentColor" stroke-width="4"/></svg>';
function statusClass(st) { return st === 'online' ? 'online' : ['reconectando', 'carregando', 'reabrindo', 'travado', 'aberto'].includes(st) ? 'warn' : ['caiu', 'sem conexão'].includes(st) ? 'bad' : ''; }
const STATUS_PT = { parado: 'Desligada', carregando: 'Carregando', aberto: 'Aberta · aguardando login', online: 'Online', reconectando: 'Reconectando', reabrindo: 'Reabrindo', travado: 'Travada', caiu: 'Caiu', 'sem conexão': 'Sem conexão' };

function buildGrid() {
  $('#grid').innerHTML = [0, 1, 2, 3].map(i => `
  <div class="cell" id="cell${i}" data-i="${i}">
    <div class="cell-h">
      <span class="num" style="background:${COLORS[i]}">${i + 1}</span>
      <input class="nm" maxlength="24" value="${esc(accName(i))}" aria-label="Apelido da conta ${i + 1}">
      <span class="st"><i></i><span></span></span>
      <span class="tr"></span>
      <span class="acts">
        <button class="syncb" data-a="sync" title="Liga a sincronização: o que você fizer nesta conta, as outras repetem (Ctrl+Shift+S desliga)">⇆ Sincronizar</button>
        <button class="k4b" data-a="img" title="Imagem do jogo nesta conta: Original ou 4K (contorno mais nítido e cores mais fortes)"></button>
        <span class="zoom" title="Zoom do jogo na grade">⌕<input type="range" min="0.4" max="1.2" step="0.01" value="${S.store.accounts[i].zoom}"></span>
        <button class="ib" data-a="reload" title="Recarregar">↻</button>
        <button class="ib" data-a="popout" title="Abrir em janela própria">⧉</button>
        <button class="ib" data-a="focus" title="Ampliar">⤢</button>
        <button class="ib" data-a="close" title="Desligar">⏻</button>
      </span>
    </div>
    <div class="cell-b">${sceneSvg}<div class="ph"><span class="ph-ball">${pxBall(COLORS[i])}</span><span class="phmsg">Conta desligada</span><button class="cta">Abrir conta ${i + 1}</button></div></div>
  </div>`).join('');
  $$('#grid .cell').forEach(c => {
    const i = +c.dataset.i;
    c.querySelector('.nm').onchange = e => { S.store.accounts[i].name = e.target.value.trim() || 'Conta ' + (i + 1); e.target.value = S.store.accounts[i].name; save('accounts'); accSegs(); };
    c.querySelector('input[type=range]').oninput = e => { S.store.accounts[i].zoom = +e.target.value; clearTimeout(c._z); c._z = setTimeout(() => save('accounts'), 120); };
    c.querySelector('.ph button').onclick = () => sky.open(i).then(() => setTimeout(layout, 50));
    c.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'sync') sky.syncToggle(i).then(() => setTimeout(layout, 60));
      if (a === 'img') setImage(i, S.store.accounts[i].img === '4k' ? 'original' : '4k');
      if (a === 'reload') sky.reload(i);
      if (a === 'popout') sky.popout(i);
      if (a === 'close') sky.close(i);
      if (a === 'focus') setLayout(S.store.layout.mode === 'focus' && S.store.layout.focus === i ? 'grid' : 'focus', i);
    });
  });
  applyLayoutMode();
}
function updateCells() {
  for (const a of S.accounts) {
    const c = $('#cell' + a.i); if (!c) continue;
    const cls = statusClass(a.status);
    c.className = 'cell ' + cls + (S.store.layout.mode === 'focus' && S.store.layout.focus === a.i ? ' f' : '') + (a.sync ? ' sync-' + a.sync : '');
    const sb = c.querySelector('.syncb'); sb.classList.toggle('on', a.sync === 'lider'); sb.textContent = a.sync === 'lider' ? '⇆ LÍDER · parar' : a.sync === 'segue' ? '⇆ seguindo' : '⇆ Sincronizar';
    const kb = c.querySelector('.k4b'), k4 = S.store.accounts[a.i].img === '4k'; kb.textContent = k4 ? '4K' : 'Original'; kb.classList.toggle('on', k4);
    const st = c.querySelector('.st'); st.className = 'st ' + cls; st.querySelector('span').textContent = STATUS_PT[a.status] || a.status;
    const team = a.team && a.team[0] ? ` · ${species(a.team[0].dex)?.name || '#' + a.team[0].dex} ${a.team[0].lv}` : '';
    c.querySelector('.tr').textContent = a.trainer ? `Treinador ${a.trainer.lv}${team}${a.hunt ? ' · ' + a.hunt.name + (a.hunt.xph ? ' ' + big(a.hunt.xph) + '/h' : '') : ''}` : (a.restarts ? `${a.restarts} reaberturas` : '');
    if (a.eggs) {
      const e = a.eggs, left = e.next ? e.next - Date.now() : 0, h = Math.max(1, Math.ceil(left / 36e5));
      c.querySelector('.tr').textContent += ` · 🥚 ${e.ready ? `${e.ready} pronto${e.ready > 1 ? 's' : ''}` : ''}${e.ready && e.next ? ', ' : ''}${e.next ? `próximo em ${h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : `${h} h`}` : ''}`;
    }
    c.querySelector('.tr').title = c.querySelector('.tr').textContent;
    const ph = c.querySelector('.ph');
    ph.style.display = (a.loaded && !a.popout) ? 'none' : '';
    ph.querySelector('.phmsg').textContent = a.popout ? 'Aberta em janela própria' : 'Conta desligada';
    ph.querySelector('button').textContent = a.popout ? 'Trazer de volta' : `Abrir conta ${a.i + 1}`;
    ph.querySelector('button').onclick = a.popout ? () => sky.popout(a.i) : () => sky.open(a.i).then(() => setTimeout(layout, 50));
  }
  layout();
}
// Imagem do jogo: Original ou 4K, por conta. O botão do topo muda as quatro de uma vez.
function setImage(i, v) { for (const k of i === null ? [0, 1, 2, 3] : [i]) S.store.accounts[k].img = v; save('accounts'); renderImage(); updateCells(); }
function renderImage() { const v = S.store.accounts.map(a => a.img === '4k' ? '4k' : 'original'); $$('#imgSeg button').forEach(b => b.classList.toggle('on', v.every(x => x === b.dataset.v))); }
$$('#imgSeg button').forEach(b => b.onclick = () => setImage(null, b.dataset.v));
function setLayout(mode, f) { S.store.layout = { ...S.store.layout, mode, focus: f ?? S.store.layout.focus }; save('layout'); applyLayoutMode(); }
function applyLayoutMode() {
  const L = S.store.layout;
  $('#grid').classList.toggle('focus', L.mode === 'focus');
  renderLayoutSeg();
  updateCellsClassOnly();
  requestAnimationFrame(layout);
}
// os botões do topo valem para o painel que está na tela: pokeAFK ou outro jogo
const inGamePanel = () => tab === 'jogo' && !!panelCur;
function renderLayoutSeg() {
  const L = inGamePanel() ? panelGame().layout : S.store.layout;
  $$('#layoutSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === L.mode && (L.mode === 'grid' || +b.dataset.f === L.focus)));
}
function updateCellsClassOnly() { $$('#grid .cell').forEach(c => c.classList.toggle('f', S.store.layout.mode === 'focus' && S.store.layout.focus === +c.dataset.i)); }
$$('#layoutSeg button').forEach(b => b.onclick = () => (inGamePanel() ? panelLayout : setLayout)(b.dataset.mode, b.dataset.f !== undefined ? +b.dataset.f : undefined));
$('#syncAll').onclick = async () => {
  const b = $('#syncAll'); if (b.classList.contains('busy')) return;
  b.classList.add('busy'); toast('Atualizando todas as contas…');
  try { if (inGamePanel()) { await sky.panelRefresh(panelCur); setTimeout(layout, 80); return; } await sky.syncAll(); setTimeout(layout, 80); toast('Todas as contas foram atualizadas juntas. Time e PC são relidos ao entrar.'); }
  finally { setTimeout(() => b.classList.remove('busy'), 3000); }
};
function applySide() { document.body.classList.toggle('noside', !!S.store.layout.sideHidden); setTimeout(layout, 120); setTimeout(layout, 300); }
$('#main').addEventListener('transitionend', e => { if (e.target.id === 'main') layout(); });
$('#main').addEventListener('animationend', e => { if (e.target.classList.contains('tab')) layout(); });   // a aba desliza ao abrir: mede de novo quando ela para
$('#sideToggle').onclick = () => { S.store.layout.sideHidden = !S.store.layout.sideHidden; save('layout'); applySide(); };
$('#openAll').onclick = async () => {
  const b = $('#openAll'); if (b.disabled) return;
  b.disabled = true; b.textContent = 'Abrindo…'; const t = setInterval(layout, 600);
  try {
    const r = await sky.openAll(inGamePanel() ? panelCur : null);
    if (r?.missing?.length) toast(`Falta entrar na${r.missing.length > 1 ? 's contas' : ' conta'} ${r.missing.join(', ')}. Faça o login no jogo uma vez: depois ela entra sozinha.`.replace('ela entra sozinha', r.missing.length > 1 ? 'elas entram sozinhas' : 'ela entra sozinha'), true);
    else if (r?.missing) toast(inGamePanel() ? 'Contas abertas.' : 'As 4 contas entraram no jogo.');
  } finally { clearInterval(t); b.disabled = false; b.textContent = 'Abrir as 4'; layout(); }
};

function layout() {
  if (!S.store) return;
  const visible = tab === 'contas' || tab === 'jogo';
  const cells = visible && tab === 'jogo' ? panelRects() : [];
  if (visible && tab === 'contas') for (const a of S.accounts) {
    if (!a.loaded || a.popout) continue;
    const c = $('#cell' + a.i); if (!c || c.offsetParent === null) continue;
    const r = c.querySelector('.cell-b').getBoundingClientRect();
    cells.push({ i: a.i, x: r.left + 1, y: r.top, w: r.width - 2, h: r.height - 1 });
  }
  sky.layout(visible, cells);
}
for (const id of ['grid', 'pGrid']) new ResizeObserver(() => layout()).observe(document.getElementById(id));
window.addEventListener('resize', layout);

// ---------- formulário de Pokémon (Hunts e Calculadora) ----------
function monForm(root, mon, onChange, prefix) {
  const sp = species(mon.dex);
  const natures = (S.catalog?.natures || ['Hardy']).map((n, i) => `<option value="${i}" ${i === mon.nature ? 'selected' : ''}>${natLabel(n, i)}</option>`).join('');
  root.innerHTML = `
    <div class="row"><label class="grow">Espécie<input class="m-sp" list="speciesList" value="${esc(sp ? sp.name : '')}" placeholder="Digite o nome"></label></div>
    <div class="row"><label>Nível<input class="m-lv" type="number" min="1" max="1000" value="${mon.lv}"></label><label>Natureza<select class="m-nat">${natures}</select></label></div>
    <label class="check"><input type="checkbox" class="m-shiny" ${mon.shiny ? 'checked' : ''}> Shiny</label>
    <div class="ivs">${['HP', 'Atq', 'Def', 'AtE', 'DfE', 'Vel'].map((l, j) => `<label title="IV de ${STAT_KEYS[j][1]}">IV ${l}<input class="m-iv" data-j="${j}" type="number" min="0" max="31" value="${mon.ivs[j]}"></label>`).join('')}</div>
    <p class="fine m-ivt"></p>
    <div class="row">${[0, 1, 2, 3].map(k => `<label class="grow" style="flex:1 1 45%">Golpe ${k + 1}<select class="m-mv" data-k="${k}"></select></label>`).join('')}</div>
    <p class="fine m-tip"></p>`;
  const fillMoves = () => {
    const s = species(mon.dex), ls = (S.catalog?.learnsets?.[mon.dex] || []);
    const learned = [...new Map(ls.filter(x => x[0] <= mon.lv).map(x => [x[1], x])).values()].reverse();
    const all = S.catalog?.moves || [];
    const opt = m => { const mv = moveById(m); return mv ? `<option value="${mv.id}">${esc(mv.name)} · ${TYPE_PT[mv.type] || mv.type}${mv.power ? ' ' + mv.power : ''}${mv.shape && mv.shape !== 'single' ? ' · área' : ''}</option>` : ''; };
    root.querySelectorAll('.m-mv').forEach(selEl => {
      const k = +selEl.dataset.k;
      selEl.innerHTML = `<option value="">${k === 0 ? '(golpes padrão do nível)' : '—'}</option><optgroup label="Aprende por nível">${learned.map(x => opt(x[1])).join('')}</optgroup><optgroup label="Todos os golpes (TM e outros)">${all.filter(m => m.power > 0).map(m => opt(m.id)).join('')}</optgroup>`;
      selEl.value = mon.moves[k] ? String(mon.moves[k]) : '';
    });
    root.querySelector('.m-tip').textContent = s ? `Golpes vazios = o jogo usa os ${Math.min(4, learned.length)} últimos que ${s.name} aprende até o nível ${mon.lv}. Golpes marcados "área" acertam o bando inteiro.` : '';
  };
  const ivt = () => { root.querySelector('.m-ivt').textContent = `IV total ${mon.ivs.reduce((a, b) => a + b, 0)}/186`; };
  fillMoves(); ivt();
  const ch = () => onChange(mon);
  root.querySelector('.m-sp').onchange = e => { const s = speciesByName(e.target.value); if (s) { mon.dex = s.dex; e.target.value = s.name; mon.moves = []; fillMoves(); ch(); } else { toast('Espécie não encontrada.'); } };
  root.querySelector('.m-lv').onchange = e => { mon.lv = Math.max(1, Math.min(1000, +e.target.value || 1)); e.target.value = mon.lv; fillMoves(); ch(); };
  root.querySelector('.m-nat').onchange = e => { mon.nature = +e.target.value; ch(); };
  root.querySelector('.m-shiny').onchange = e => { mon.shiny = e.target.checked; ch(); };
  root.querySelectorAll('.m-iv').forEach(inp => inp.onchange = e => { mon.ivs[+e.target.dataset.j] = Math.max(0, Math.min(31, Math.round(+e.target.value || 0))); e.target.value = mon.ivs[+e.target.dataset.j]; ivt(); ch(); });
  root.querySelectorAll('.m-mv').forEach(s => s.onchange = e => { mon.moves[+e.target.dataset.k] = e.target.value ? +e.target.value : null; mon.moves = mon.moves.slice(0, 4); ch(); });
}

// ---------- HUNTS ----------
// Todos os Pokémon da conta (time + PC), lidos das mensagens do jogo
function myMons(i) {
  const a = S.accounts[i] || {};
  const tag = (list, where) => (list || []).map((m, k) => ({ ...m, where, key: m.uid != null ? String(m.uid) : where + k }));
  return [...tag(a.team, 'time'), ...tag(a.box, 'pc').sort((x, y) => y.lv - x.lv)];
}
// IDs, membership, order and fields visible in the selector; not just the number of Pokémon.
const ownedSignature = (i,owned=myMons(i)) => [S.accounts[i]?.teamFresh===true,S.accounts[i]?.boxFresh===true,owned.map(m=>[m.key,m.where,m.dex,m.lv,m.nick,m.shiny,m.ivs])];
function teamSyncLabel(i){const a=S.accounts[i];return a?.teamFresh ? 'Equipe sincronizada · '+(a.team?.length||0)+' Pokémon' : 'Equipe: última leitura não confirmada nesta conexão.';}
function resyncTeam(i){if(!confirm('Reabrir somente '+accName(i)+' para receber a equipe atualizada? A conta pode ficar desconectada por alguns segundos.'))return;sky.reload(i);}
const leadMon = i => { const t = myMons(i).filter(m => m.where === 'time'); return SkyFarm.leadOf(t, profile(i).trainerLv); };
const toMon = m => ({ dex: m.dex, lv: m.lv, ivs: m.ivs || [15, 15, 15, 15, 15, 15], nature: m.nature || 0, shiny: !!m.shiny, form: m.form || undefined, starSign: m.starSign, moves: (m.moves || []).filter(Boolean) });
// O Pokémon da aba Hunts sempre vem da conta (o principal, ou o escolhido na lista). Só a simulação manual é fixa.
function syncMon(i) {
  const p = profile(i);
  if (p.source === 'manual') return null;
  let m = p.source === 'lead' ? leadMon(i) : myMons(i).find(x => 'mon:' + x.key === p.source);
  if (!m && p.source !== 'lead') { p.source = 'lead'; m = leadMon(i); }
  if (m) p.mon = toMon(m);
  return m;
}
const huntNote = {};     // última mudança percebida em cada conta
const huntKeys = {};     // o que estava na tela da última vez
let huntView = 'rank', huntSeq = 0;
const monKey = (p, m) => JSON.stringify([p.source, m?.key, p.mon]);
function noteChange(i, was, m, mon) {
  if (!was || !m) return;
  const at = hhmm(Date.now());
  if (was.key !== m.key) { huntNote[i] = `${at} · ${species(mon.dex)?.name} entrou no lugar de ${species(was.mon.dex)?.name}`; return; }
  const nm = id => moveById(id)?.name || id, out = [];
  const add = mon.moves.filter(x => !was.mon.moves.includes(x)), rem = was.mon.moves.filter(x => !mon.moves.includes(x));
  if (mon.dex !== was.mon.dex) out.push(`evoluiu para ${species(mon.dex)?.name}`);
  if (add.length || rem.length) out.push([rem.length ? 'saiu ' + rem.map(nm).join(', ') : '', add.length ? 'entrou ' + add.map(nm).join(', ') : ''].filter(Boolean).join(' e '));
  if (mon.nature !== was.mon.nature) out.push('natureza nova');
  if (mon.ivs.join() !== was.mon.ivs.join()) out.push('IV novo');
  if (mon.lv !== was.mon.lv) out.push('nível ' + mon.lv);
  if (out.length) huntNote[i] = at + ' · ' + out.join(' · ');
}
// Chamada a cada novidade do jogo: se algo que muda a conta mudou, refaz sozinha
function huntSync() {
  if (tab !== 'hunts' || !S.store) return;
  const i = sel.hunts, p = profile(i), m = syncMon(i), k = huntKeys[i];
  renderHuntNow(i);
  const side = JSON.stringify([p.trainerLv, Math.floor(p.pct), p.badges, p.regions, ownedSignature(i), (S.store.sessions[i] || []).length]);
  if (k && k.mon === monKey(p, m) && k.side === side) return;
  const el = document.activeElement;
  if (el && /INPUT|SELECT/.test(el.tagName) && ($('#huntForm').contains(el) || $('#rotaBox').contains(el))) return;   // você está mexendo no formulário: espera
  renderHuntForm();
}
function monCard(m, mon, isLead) {
  const s = species(mon.dex), iv = mon.ivs.reduce((a, b) => a + b, 0);
  const mv = id => { const x = moveById(id); return `<span class="hm-mv" style="--c:${TYPE_COLOR[x?.type] || '#aaa'}"><b>${esc(x?.name || id)}</b><i>${x ? (x.power > 1 ? nf(x.power) : 'status') : ''}</i></span>`; };
  return `<div class="hm">${monFrame(mon, 'wide')}<div class="hm-h"><b>${esc(s?.name || '#' + mon.dex)}${mon.shiny ? ' <i class="shy">★ Shiny</i>' : ''}</b><span>Nv. ${mon.lv}</span></div>${typeChips(s?.types)}
    <div class="hm-s">${esc(natLabel(S.catalog?.natures?.[mon.nature] || '', mon.nature))} · IV ${iv}/186</div>
    <div class="hm-m">${mon.moves.length ? mon.moves.map(mv).join('') : '<span class="muted">Golpes padrão do nível</span>'}</div>
    <p class="fine"><span class="live"></span>${isLead ? 'Seguindo o principal da conta' : 'Seguindo este Pokémon'}: nível, golpes, natureza e IV atualizam sozinhos.${huntNote[m.acc] ? `<br><b class="hm-n">${esc(huntNote[m.acc])}</b>` : ''}</p>
    <div class="row"><button class="ghost sm" id="hEdit">Simular com mudanças</button><button class="ghost sm" id="hPerfect">Moveset perfeito</button></div></div>`;
}
function renderHuntForm() {
  if (!S.store) return;
  const i = sel.hunts, p = profile(i), acc = S.accounts[i], m = syncMon(i), was = huntKeys[i];
  const owned = myMons(i), lead = leadMon(i), key = monKey(p, m);
  if (was && was.mon !== key && was.src === p.source) noteChange(i, was.snap, m, p.mon);
  huntKeys[i] = { mon: key, src: p.source, side: JSON.stringify([p.trainerLv, Math.floor(p.pct), p.badges, p.regions, ownedSignature(i,owned), (S.store.sessions[i] || []).length]), snap: m ? { key: m.key, mon: structuredClone(p.mon) } : null };
  const lbl = m => `${esc(species(m.dex)?.name || '#' + m.dex)}${m.nick ? ' "' + esc(m.nick) + '"' : ''} Nv. ${m.lv}${m.shiny ? ' ✦' : ''}${m.ivs ? ' · IV ' + m.ivs.reduce((a, b) => a + b, 0) : ''}`;
  const grp = (name, list) => list.length ? `<optgroup label="${name} (${list.length})">${list.map(m => `<option value="mon:${esc(m.key)}">${lbl(m)}</option>`).join('')}</optgroup>` : '';
  $('#hSource').innerHTML = `<option value="lead">★ Principal da conta${lead ? ': ' + esc(species(lead.dex)?.name || '') : ''}</option>` + grp('Time', owned.filter(m => m.where === 'time')) + grp('PC', owned.filter(m => m.where === 'pc')) + '<option value="manual">Simulação manual</option>';
  $('#hSource').value = p.source;
  $('#hTeamStatus').textContent=teamSyncLabel(i);$('#hTeamSync').onclick=()=>resyncTeam(i);
  $('#hSource').onblur=()=>setTimeout(huntSync,0);
  $('#hSource').onchange = e => { p.source = e.target.value; e.target.blur(); huntView = 'rank'; save('profile'); renderHuntForm(); };
  if (m) {
    $('#hMonFields').innerHTML = monCard({ ...m, acc: i }, p.mon, p.source === 'lead');
    $('#hEdit').onclick = () => { p.source = 'manual'; save('profile'); renderHuntForm(); };
    $('#hPerfect').onclick = () => { openPerfect(p.mon.dex, p.mon.lv, 'farm', p.regions); Object.assign(pf, { acc: i, ivs: [...p.mon.ivs], nature: p.mon.nature, mine: { dex: p.mon.dex, form: p.mon.form, shiny: p.mon.shiny, starSign: p.mon.starSign, moves: [...p.mon.moves] } }); pfSave(); renderPerfect(); };
  } else {
    monForm($('#hMonFields'), p.mon, () => { p.source = 'manual'; $('#hSource').value = 'manual'; save('profile'); queueHunt(); });
    $('#hMonFields').insertAdjacentHTML('afterbegin', p.source === 'manual' ? (lead ? '<button class="ghost sm" id="hBack" style="width:100%;margin-bottom:10px">★ Voltar ao principal da conta</button>' : '') : '<p class="fine">Abra esta conta no PokeAfk Deck para o principal aparecer aqui sozinho. Enquanto isso, dá para simular:</p>');
    if ($('#hBack')) $('#hBack').onclick = () => { p.source = 'lead'; save('profile'); renderHuntForm(); };
  }
  $('#hTlv').value = p.trainerLv; $('#hTpct').value = p.pct; $('#hGoal').value = p.goal; $('#hRisk').value = p.maxRisk; $('#hMetric').value = p.metric;
  const redo = () => { save('profile'); huntView = 'rank'; if (lastSim[i]) renderHuntResults(i); };
  const bind = (id, k, f = Number) => $(id).onchange = e => { p[k] = f(e.target.value); if (k === 'trainerLv' || k === 'pct' || k === 'boost') hov[i][k] = true; redo(); };
  bind('#hTlv', 'trainerLv'); bind('#hTpct', 'pct'); bind('#hGoal', 'goal'); bind('#hBoost', 'boost'); bind('#hRisk', 'maxRisk', String); bind('#hMetric', 'metric', String);
  const regs = S.catalog?.regions || ['kanto', 'johto', 'hoenn'];
  const gates = S.catalog?.gates || {};
  $('#hRegions').innerHTML = regs.map(r => `<span class="chip ${p.regions.includes(r) ? 'on' : ''}" data-r="${r}">${REGION_PT[r] || r}${gates[r]?.lv ? ` <small>Nv ${gates[r].lv}+</small>` : gates[r]?.pass ? ' <small>passe</small>' : ''}</span>`).join('');
  $$('#hRegions .chip').forEach(c => c.onclick = () => { const r = c.dataset.r; hov[i].regions = true; p.regions = p.regions.includes(r) ? p.regions.filter(x => x !== r) : [...p.regions, r]; c.classList.toggle('on'); renderBadges(); redo(); });
  const renderBadges = () => {
    $('#hBadges').innerHTML = BADGE_REGIONS.filter(r => p.regions.includes(r)).map(r => `<label>Insígnias ${REGION_PT[r]}<input type="number" min="0" max="8" data-r="${r}" value="${p.badges[r] ?? 0}"></label>`).join('');
    $$('#hBadges input').forEach(inp => inp.onchange = e => { p.badges[e.target.dataset.r] = Math.max(0, Math.min(8, +e.target.value || 0)); redo(); });
  };
  renderBadges();
  const pgm = acc?.profile;
  $('#hFromGame').textContent = pgm ? `Lido do jogo: insígnias ${BADGE_REGIONS.map(r => `${REGION_PT[r]} ${pgm.badges[r] ?? 0}/8`).join(' · ')}${pgm.vipUntil > Date.now() ? ` · VIP até ${new Date(pgm.vipUntil).toLocaleDateString('pt-BR')}` : ' · sem VIP'}${acc.trainer && !hov[i].trainerLv ? ` · treinador nível ${acc.trainer.lv}` : ''}.` : 'Abra a conta no PokeAfk Deck para o nível, as insígnias e o VIP virem do jogo.';
  renderHuntNow(i); fillBoost(i);
  if (lastSim[i]?.key === JSON.stringify(p.mon)) { if (huntView === 'rank') renderHuntResults(i); } else queueHunt();
  renderRota();
}
const calBoost = {};   // bônus medido por conta, sem precisar abrir a aba Hunts
const boostOf = i => { const p = profile(i); return hov[i].boost ? p.boost || 1 : lastSim[i]?.cal?.boost || calBoost[i]?.boost || p.boost || 1; };
const boostKnown = i => !!(hov[i].boost || lastSim[i]?.cal?.boost || calBoost[i]?.boost);
let xpRows = null;   // XP base de cada caçada: não depende do Pokémon
async function ensureBoost(i) {
  const ss = S.store.sessions[i] || [], k = ss.length + ':' + (ss.at(-1)?.minutes || 0);
  if (calBoost[i]?.k === k || !S.engine.ready) return;
  xpRows = xpRows || (await sky.sim({ dex: 248, lv: 100 }, {})).rows;
  calBoost[i] = { k, boost: SkyFarm.calibrate(xpRows, ss, { name: '', lv: 1 }).boost };
}
function fillBoost(i) {
  const c = lastSim[i]?.cal, auto = !hov[i].boost && c?.boost;
  if (document.activeElement !== $('#hBoost')) $('#hBoost').value = +boostOf(i).toFixed(2);
  $('#hBoostTip').textContent = auto ? `Bônus medido na sua última caça (${c.boostHunt}): VIP, eventos e guilda já entram.` : hov[i].boost ? 'Bônus digitado por você. Volta ao medido quando o app reabrir.' : 'O bônus é medido sozinho depois de uma caça de 10 minutos.';
}

function engineNotice(){return S.engine.error ? 'Não foi possível iniciar o motor: '+S.engine.error : 'Motor de cálculo: '+(S.engine.status||'carregando')+'…'+(S.engine.lastError?' Última falha: '+S.engine.lastError:'');}
function engineUnavailable(box){box.innerHTML='<div class="hero-empty">'+esc(engineNotice())+' <button class="ghost sm" data-retry-motor>Tentar novamente</button></div>';box.querySelector('[data-retry-motor]').onclick=()=>sky.engineRetry();}
let huntTimer = null;
function queueHunt() { clearTimeout(huntTimer); huntTimer = setTimeout(() => runHunt(), 150); }
async function runHunt() {
  const i = sel.hunts, p = profile(i), seq = ++huntSeq, key = JSON.stringify(p.mon);
  if (!S.engine.ready) { engineUnavailable($('#hHero')); $('#hTops').innerHTML = $('#hTable').innerHTML = ''; return; }
  try {
    const res = await sky.sim({ ...p.mon, moves: (p.mon.moves || []).filter(Boolean) }, {});
    lastSim[i] = { ...res, raw: res.rows, key, at: Date.now(), monSnap: structuredClone(JSON.parse(key)) };
    if (seq !== huntSeq || sel.hunts !== i) return;
    if (huntView === 'rank') renderHuntResults(i);
    fillHuntList();
  } catch (e) { if (seq === huntSeq) { $('#hHero').innerHTML = `<div class="hero-empty">${esc(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))}</div>`; $('#hTops').innerHTML = $('#hTable').innerHTML = ''; } }
}
$('#hRun').onclick = () => { huntView = 'rank'; return runHunt(); };

// Opções comuns do ranking desta conta (insígnias, regiões, risco, bônus)
function recOpts(i, rows, extra) {
  const p = profile(i);
  return { trainerLv: p.trainerLv, monLv: p.mon.lv, badges: SkyFarm.badgesFrom(p.badges, rows, S.store.sessions[i]), passes: Object.fromEntries(p.regions.map(r => [r, true])), regions: p.regions, maxRisk: p.maxRisk, boost: boostOf(i), deathPenaltyS: S.store.settings.deathPenaltyS, metric: p.metric, veteran: S.catalog?.veteran, ...extra };
}

$('#hAll').onclick = async () => {
  const i = sel.hunts, p = profile(i), owned = myMons(i);
  if (!owned.length) return toast('Nenhum Pokémon lido ainda: abra a conta no PokeAfk Deck e entre no jogo.');
  const list = owned.slice(0, 60), btn = $('#hAll'); btn.disabled = true; huntView = 'all'; ++huntSeq;
  const out = [];
  try {
    for (const [k, m] of list.entries()) {
      btn.textContent = `Simulando ${k + 1}/${list.length}…`;
      const r = await sky.sim({ dex: m.dex, lv: m.lv, ivs: m.ivs || undefined, nature: m.nature || 0, shiny: m.shiny, form: m.form || undefined, starSign: m.starSign, moves: (m.moves || []).filter(Boolean) }, {});
      const cal = SkyFarm.calibrate(r.rows, S.store.sessions[i], { name: r.mon.name, lv: m.lv, dex: m.dex, moves: r.mon.moves.map(x => x.id) }, p.trainerLv);
      const rec = SkyFarm.recommend(SkyFarm.withPace(r.rows, cal.pace), recOpts(i, r.rows, { monLv: m.lv, limit: 1, share: cal.share, proven: SkyFarm.provenIn(S.store.sessions[i], r.rows, r.mon.name, m.lv), ...(hov[i].boost || !cal.boost ? {} : { boost: cal.boost }) }));
      out.push({ m, best: rec[0] || null, moves: r.mon.moves.map(x => x.name).join(', ') });
    }
  } catch (e) { toast(String(e.message || e)); }
  finally { btn.disabled = false; btn.textContent = 'Comparar todos os meus Pokémon'; }
  out.sort((a, b) => (b.best?.xpEff || 0) - (a.best?.xpEff || 0));
  const top = out[0]?.best?.xpEff || 1; $('#hTops').innerHTML = '';
  if (sel.hunts !== i) return;
  $('#hHero').innerHTML = out[0]?.best ? `<div class="k">Seu melhor Pokémon para farmar (${out.length} testados)</div><div class="t">${esc(species(out[0].m.dex)?.name)} Nv. ${out[0].m.lv}${out[0].m.shiny ? ' ✦' : ''}</div><div class="s">em ${esc(out[0].best.name)} · ${big(out[0].best.xpEff)} ${p.metric === 'mon' ? 'XP do Pokémon' : 'XP treinador'}/h · dano ${nf(out[0].best.hurt * 100)}% <span class="risk ${out[0].best.risk.key}">${out[0].best.risk.label}</span></div>` : '<div class="hero-empty">Nenhum dos seus Pokémon tem hunt dentro do risco escolhido.</div>';
  $('#hTable').innerHTML = `<thead><tr><th>#</th><th>Pokémon</th><th>Onde</th><th>Melhor hunt</th><th>Dano/abate</th><th class="n">XP/h</th><th style="width:120px"></th></tr></thead><tbody>` + out.map((o, k) => `<tr class="${k === 0 ? 'top' : ''}"><td class="rk">${k + 1}</td><td class="name">${monThumb(o.m)}${esc(species(o.m.dex)?.name || '#' + o.m.dex)} Nv. ${o.m.lv}${o.m.shiny ? ' ✦' : ''}<span class="sub">${esc(o.moves)}</span></td><td>${o.m.where === 'time' ? 'Time' : 'PC'}</td><td class="name">${o.best ? esc(o.best.name) + `<span class="sub">Nv ${o.best.lv} · ${nf(o.best.kph)} abates/h</span>` : '<span class="muted">nenhuma no risco escolhido</span>'}</td><td>${o.best ? `<span class="risk ${o.best.risk.key}">${nf(o.best.hurt * 100)}%</span>` : ''}</td><td class="n"><b>${o.best ? big(o.best.xpEff) : '—'}</b></td><td><div class="bar"><i style="width:${o.best ? (o.best.xpEff / top * 100).toFixed(1) : 0}%"></i></div></td></tr>`).join('') + '</tbody>';
};

function renderHuntNow(i) {
  const h = S.accounts[i]?.hunt, box = $('#hNow'); if (!box) return;
  if (!h || !h.ms) { box.hidden = true; return; }
  const pm = profile(i).mon, mine = SkyFarm.aggregate(SkyFarm.sameMon(S.store.sessions[i], species(pm.dex)?.name, pm.lv).filter(s => s.huntId === h.id), 'xpTrainer')[0];
  box.hidden = false;
  box.innerHTML = `<div><div class="k"><span class="live"></span>Caçando agora · ${esc(accName(i))}</div><div class="t">${esc(h.name)}</div></div>
    <div><div class="v">${h.xph ? big(h.xph) : '—'}</div><div class="m">XP treinador/h nesta sessão (Analisador do jogo)</div></div>
    <div><div class="v">${dur(h.ms / 3.6e6)}</div><div class="m">de caça · ${big(h.exp)} XP</div></div>
    ${mine && mine.n > 1 ? `<div><div class="v">${big(mine.rate)}</div><div class="m">sua média aqui (${mine.n} sessões)</div></div>` : ''}
    <p class="fine" style="flex-basis:100%;margin:0">O número é atualizado quando o jogo envia o Analisador (ao entrar e quando você abre o Analisador com H). Sessões de 5 min ou mais viram histórico sozinhas e entram na coluna "Medido".</p>`;
}

function renderHuntResults(i) {
  const p = profile(i), sim = lastSim[i], m = sim.mon;
  sim.cal = SkyFarm.calibrate(sim.raw, S.store.sessions[i], { name: m.name, lv: m.lv, dex: m.dex, moves: m.moves.map(x => x.id) }, p.trainerLv);
  sim.rows = SkyFarm.withPace(sim.raw, sim.cal.pace); fillBoost(i);
  const all = SkyFarm.recommend(sim.rows, recOpts(i, sim.rows, { limit: 999, share: sim.cal.share, proven: SkyFarm.provenIn(S.store.sessions[i], sim.raw, m.name, m.lv) })), rec = all.slice(0, 30);
  const bd = SkyFarm.badgesFrom(p.badges, sim.raw, S.store.sessions[i]);
  $$('#hBadges input').forEach(x => { if (x !== document.activeElement) x.value = bd[x.dataset.r] ?? 0; });
  // "Medido" só conta sessões do mesmo Pokémon em nível parecido; não mexe na ordem do modelo
  const hist = new Map(SkyFarm.aggregate(SkyFarm.sameMon(S.store.sessions[i], m.name, m.lv), p.metric === 'mon' ? 'xpMon' : 'xpTrainer').map(g => [g.huntId, g.rate]));
  for (const r of all) r.measured = hist.get(r.id) ?? null;
  const curve = S.curve, toNext = SkyFarm.xpToLevel(curve, p.trainerLv, p.pct, p.trainerLv + 1), toGoal = SkyFarm.xpToLevel(curve, p.trainerLv, p.pct, Math.max(p.goal, p.trainerLv + 1));
  const best = rec[0];
  if (!best) { $('#hHero').innerHTML = '<div class="hero-empty">Nenhuma caçada passa nos filtros. Aumente o risco aceito, libere regiões ou confira as insígnias.</div>'; $('#hTops').innerHTML = $('#hTable').innerHTML = ''; return; }
  const xpT = p.metric === 'mon' ? null : best.xpEff, unit = p.metric === 'mon' ? 'XP do Pokémon/h' : 'XP treinador/h';
  // vale a pena sair de onde está? compara modelo com modelo
  const h = S.accounts[i]?.hunt, here = h && p.source === 'lead' ? all.find(r => r.id === h.id) : null, gain = here ? (best.xpEff / here.xpEff - 1) * 100 : 0;
  const tip = !here ? '' : here.id === best.id ? 'Você já está na melhor.' : gain < 3 ? `Você está em ${esc(here.name)}: diferença de só ${nf(gain, 1)}%, não compensa trocar.` : `Você está em ${esc(here.name)} (${big(here.xpEff)}/h): trocar rende +${nf(gain)}%.`;
  $('#hHero').innerHTML = `
    <div class="k">Melhor farm para ${esc(m.name)} Nv. ${m.lv} · ${esc(m.moves.map(x => x.name).join(', '))}</div>
    <div class="t">${esc(best.name)}</div>
    <div class="s">Nível ${best.lv} · ${nf(best.kph)} abates/h${best.area ? ' · golpe em área no bando' : ''} · dano por abate ${nf(best.hurt * 100)}% do HP <span class="risk ${best.risk.key}">${best.risk.label}</span></div>
    <div class="kpis">
      <div class="kpi"><b>${big(best.xpEff)}</b><span>${unit}</span></div>
      ${xpT ? `<div class="kpi"><b>${dur(toNext / xpT)}</b><span>até o nível ${p.trainerLv + 1}</span></div><div class="kpi"><b>${dur(toGoal / xpT)}</b><span>até o nível ${Math.max(p.goal, p.trainerLv + 1)}</span></div>` : ''}
      ${best.measured ? `<div class="kpi"><b>${big(best.measured)}</b><span>sua média medida</span></div>` : ''}
    </div>${tip ? `<div class="hh-tip">${tip}</div>` : ''}`;
  // Tops: os 3 de mais XP, e a mais segura entre as que rendem pelo menos 85% da melhor
  const near = all.filter(r => r.xpEff >= best.xpEff * .85), safe = [...near].sort((a, b) => a.safe.idx - b.safe.idx || a.hurt - b.hurt || b.xpEff - a.xpEff)[0];
  const card = (r, tag, c) => `<div class="hh-top ${c}"><div class="k">${tag}</div><b>${esc(r.name)}</b><span class="v">${big(r.xpEff)}<i>/h</i></span><span class="m">Nv ${r.lv} · ${REGION_PT[r.region] || r.region} · ${r.risk.label.toLowerCase()}</span></div>`;
  $('#hTops').innerHTML = rec.slice(0, 3).map((r, k) => card(r, 'Top ' + (k + 1) + (r === safe ? ' · mais segura' : ''), 'p' + (k + 1))).join('') + (rec.slice(0, 3).includes(safe) ? '' : card(safe, 'Mais segura', 'sf'));
  const top = rec[0].xpEff;
  $('#hTable').innerHTML = `<thead><tr><th>#</th><th>Caçada</th><th class="n">Nível</th><th class="n">Abates/h</th><th>Segurança</th><th class="n">XP/abate</th><th class="n">${p.metric === 'mon' ? 'XP Poké/h' : 'XP/h'}</th><th style="width:120px"></th><th class="n">Medido</th></tr></thead><tbody>` +
    rec.map((r, k) => `<tr class="${k === 0 ? 'top' : ''}"><td class="rk">${k + 1}</td><td class="name">${esc(r.name)}${r.area ? '<span class="tag">ÁREA</span>' : ''}${here && r.id === here.id ? '<span class="tag">VOCÊ ESTÁ AQUI</span>' : ''}<span class="sub">${REGION_PT[r.region] || r.region} · bando de ${r.pack} · ${typeChips(r.types)}</span></td><td class="n">${r.lv}</td><td class="n">${nf(r.kph)}</td><td title="${esc(r.safe.why.join(' ') || (r.safe.proven ? 'Você já farmou aqui com ele, no ritmo esperado.' : 'Dentro das regras de segurança do jogo.'))}"><span class="risk ${r.risk.key}">${r.risk.label}</span><span class="sub">dano ${nf(r.hurt * 100)}%${r.safe.gap < r.safe.need ? ` · folga ${nf(r.safe.gap)} nv` : ''}</span></td><td class="n">${nf((p.metric === 'mon' ? r.mx : r.tx) * boostOf(i))}</td><td class="n"><b>${big(r.xpEff)}</b></td><td><div class="bar"><i style="width:${(r.xpEff / top * 100).toFixed(1)}%"></i></div></td><td class="n">${r.measured ? big(r.measured) : '—'}</td></tr>`).join('') + '</tbody>';
  $('#hWhen').textContent = `Calculado às ${hhmm(sim.at)}. ${sim.cal.paceN ? `Ritmo ajustado com ${sim.cal.paceN} ${sim.cal.paceN === 1 ? 'sessão sua' : 'sessões suas'} com ${m.name} e estes golpes.` : 'Ritmo pela média de caças reais; fica mais certo depois da sua primeira caça de 10 minutos com estes golpes.'}`;
}

function fillHuntList() {
  const rows = Object.values(lastSim).flatMap(s => s.rows.map(r => r.name));
  $('#huntList').innerHTML = [...new Set(rows)].map(n => `<option value="${esc(n)}">`).join('');
}

// ---------- CALCULADORA ----------
const calc = JSON.parse(localStorage.getItem('sky-calc') || 'null') || { A: { dex: 9, lv: 133, ivs: [22, 22, 22, 22, 22, 22], nature: 0, shiny: false, moves: [] }, B: { dex: 248, lv: 133, ivs: [22, 22, 22, 22, 22, 22], nature: 3, shiny: false, moves: [] } };
const calcOut = {};
function renderCalc() {
  for (const k of ['A', 'B']) {
    const root = $('#build' + k);
    root.innerHTML = `<div class="tagA">POKÉMON ${k}</div><div class="mf"></div>`;
    monForm(root.querySelector('.mf'), calc[k], () => { localStorage.setItem('sky-calc', JSON.stringify(calc)); computeCalc(); }, k);
  }
  computeCalc();
}
let calcSeq = 0;
async function computeCalc() {
  const seq = ++calcSeq;
  if (!S.engine.ready) { engineUnavailable($('#cResult')); return; }
  try {
    const [a, b] = await Promise.all(['A', 'B'].map(k => sky.stats({ ...calc[k], moves: calc[k].moves.filter(Boolean) })));
    if (seq !== calcSeq) return;
    calcOut.A = a; calcOut.B = b;
    const nameA = species(calc.A.dex)?.name || 'A', nameB = species(calc.B.dex)?.name || 'B';
    const bulk = s => s.hp * Math.sqrt(s.def * s.spd);
    const rows = STAT_KEYS.map(([k, l]) => { const x = a.stats[k], y = b.stats[k], mx = Math.max(x, y) || 1; return `<span class="l">${l}</span><div class="bar"><i style="width:${x / mx * 100}%"></i></div><span class="v ${x > y ? 'win' : ''}">${nf(x)}</span><div class="bar"><i style="width:${y / mx * 100}%;background:var(--red)"></i></div><span class="v ${y > x ? 'win' : ''}">${nf(y)}</span>`; }).join('');
    const tot = s => STAT_KEYS.reduce((t, [k]) => t + s[k], 0);
    $('#cResult').innerHTML = `
      <div class="ph"><h2>Atributos finais (fórmula do jogo)</h2><button class="ghost sm" id="cHunts">Comparar nas hunts</button></div>
      <div class="stats"><span></span><b style="grid-column:span 2;color:var(--cyan)">A · ${esc(nameA)} ${calc.A.lv}${calc.A.shiny ? ' ✦' : ''}</b><b style="grid-column:span 2;color:var(--pink)">B · ${esc(nameB)} ${calc.B.lv}${calc.B.shiny ? ' ✦' : ''}</b>${rows}
      <span class="l">Total</span><span></span><span class="v">${nf(tot(a.stats))}</span><span></span><span class="v">${nf(tot(b.stats))}</span>
      <span class="l">Resistência</span><span class="fine" style="margin:0">HP × √(Def × Def esp.)</span><span class="v ${bulk(a.stats) > bulk(b.stats) ? 'win' : ''}">${big(bulk(a.stats))}</span><span></span><span class="v ${bulk(b.stats) > bulk(a.stats) ? 'win' : ''}">${big(bulk(b.stats))}</span></div>
      <p class="fine">Golpes: A = ${esc(a.moves.map(id => moveById(id)?.name || id).join(', '))} · B = ${esc(b.moves.map(id => moveById(id)?.name || id).join(', '))}</p>
      <div id="cDuel"></div><div id="cHuntOut"></div>`;
    drawDuel(seq, nameA, nameB);
    $('#cHunts').onclick = compareHunts;
  } catch (e) { $('#cResult').innerHTML = `<p class="muted">${esc(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))}</p>`; }
}
// Duelo 1 contra 1 com os golpes de cada um: quem derruba o outro primeiro
async function drawDuel(seq, nameA, nameB) {
  const m = k => ({ ...calc[k], moves: calc[k].moves.filter(Boolean) }), r = await sky.duel(m('A'), m('B')).catch(() => null), box = $('#cDuel');
  if (seq !== calcSeq || !r || !box) return;
  const sec = v => v === null ? 'não consegue' : `${nf(v, v < 10 ? 1 : 0)} s`, a = r.a ?? Infinity, b = r.b ?? Infinity;
  const win = a === b ? null : a < b ? 'A' : 'B', nm = win === 'A' ? nameA : nameB;
  box.innerHTML = `<div class="duelo"><div class="${win === 'A' ? 'w' : ''}">${monThumb(calc.A)}<b>${esc(nameA)}</b><span>derruba em ${sec(r.a)}</span></div><strong>${win ? `${esc(nm)} (${win}) vence` : 'Empate'}</strong><div class="${win === 'B' ? 'w' : ''}">${monThumb(calc.B)}<b>${esc(nameB)}</b><span>derruba em ${sec(r.b)}</span></div></div><p class="fine">Duelo de 1 contra 1 com os golpes acima. Não conta cura, sono nem esquiva.</p>`;
}
async function compareHunts() {
  const out = $('#cHuntOut'); out.innerHTML = '<p class="muted">Simulando as duas builds em todas as caçadas…</p>';
  const p = profile(sel.hunts);
  try {
    await ensureBoost(sel.hunts); const bo = boostOf(sel.hunts);
    const [a, b] = await Promise.all(['A', 'B'].map(k => sky.sim({ ...calc[k], moves: calc[k].moves.filter(Boolean) }, { regions: p.regions })));
    const opt = { trainerLv: p.trainerLv, monLv: 1, badges: p.badges, passes: Object.fromEntries(p.regions.map(r => [r, true])), regions: p.regions, maxRisk: p.maxRisk, boost: bo, limit: 6 };
    const ra = SkyFarm.recommend(a.rows, opt), rb = SkyFarm.recommend(b.rows, opt);
    const byId = (rows, id) => rows.find(r => r.id === id);
    const line = (r, other, c) => `<tr><td class="name">${esc(r.name)}<span class="sub">Nv ${r.lv} · <span class="risk ${r.risk.key}">${nf(r.hurt * 100)}%</span></span></td><td class="n" style="color:${c}"><b>${big(r.xpEff)}</b></td><td class="n">${other ? big(other.xph * bo) : '—'}</td></tr>`;
    out.innerHTML = `<div class="cols even" style="margin-top:14px">
      <div><h2 style="color:var(--cyan)">Melhores para A</h2><table class="tbl"><thead><tr><th>Caçada</th><th class="n">A XP/h</th><th class="n">B na mesma</th></tr></thead><tbody>${ra.map(r => line(r, byId(b.rows, r.id), 'var(--cyan)')).join('')}</tbody></table></div>
      <div><h2 style="color:var(--pink)">Melhores para B</h2><table class="tbl"><thead><tr><th>Caçada</th><th class="n">B XP/h</th><th class="n">A na mesma</th></tr></thead><tbody>${rb.map(r => line(r, byId(a.rows, r.id), 'var(--pink)')).join('')}</tbody></table></div></div>
      <p class="fine">Regiões, insígnias, nível do treinador e risco aceito vêm da aba Hunts (${esc(accName(sel.hunts))}). ${boostKnown(sel.hunts) ? `XP/h com o bônus medido nessa conta (×${nf(bo, 2)}).` : 'XP/h sem bônus: ele é medido depois de uma caça de 10 minutos.'}</p>`;
  } catch (e) { out.innerHTML = `<p class="muted">${esc(String(e.message || e))}</p>`; }
}
$('#cSwap').onclick = () => { [calc.A, calc.B] = [calc.B, calc.A]; localStorage.setItem('sky-calc', JSON.stringify(calc)); renderCalc(); };

// ---------- FARM ----------
$('#fParse').onclick = () => {
  const r = SkyFarm.parseAnalyzer($('#fPaste').value);
  const set = (id, v) => { if (v !== null && v !== undefined) $(id).value = v; };
  set('#fTx', r.xpTrainer); set('#fMx', r.xpMon); set('#fKills', r.kills); set('#fDeaths', r.deaths); set('#fMin', r.minutes);
  const n = ['xpTrainer', 'xpMon', 'kills', 'deaths', 'minutes'].filter(k => r[k] !== null).length;
  $('#fParsed').textContent = n ? `${n} valores reconhecidos. Confira antes de salvar.` : 'Nada reconhecido. Preencha à mão.';
};
$('#fSave').onclick = () => {
  const i = sel.farm, v = id => { const x = $(id).value.trim(); return x === '' ? null : +x; };
  const s = { t: Date.now(), hunt: $('#fHunt').value.trim(), mon: $('#fMon').value.trim(), minutes: v('#fMin'), downMin: v('#fDown') || 0, xpTrainer: v('#fTx'), xpMon: v('#fMx'), kills: v('#fKills'), deaths: v('#fDeaths') || 0 };
  if (!s.hunt || !s.minutes || (s.xpTrainer === null && s.xpMon === null)) return toast('Informe a caçada, os minutos e pelo menos um XP.');
  const row = Object.values(lastSim).flatMap(x => x.rows).find(r => norm(r.name) === norm(s.hunt));
  if (row) s.huntId = row.id;
  (S.store.sessions[i] = S.store.sessions[i] || []).push(s); save('sessions');
  ['#fTx', '#fMx', '#fKills', '#fDeaths', '#fDown', '#fPaste'].forEach(id => $(id).value = ''); $('#fParsed').textContent = '';
  toast('Sessão salva em ' + accName(i) + '.'); renderFarm();
};
function renderFarm() {
  if (!S.store) return;
  const i = sel.farm, ss = S.store.sessions[i] || [];
  const g = SkyFarm.aggregate(ss, 'xpTrainer');
  if (!g.length) { $('#fRank').innerHTML = `<h2>Ranking real · ${esc(accName(i))}</h2><p class="empty">Registre a primeira sessão. Para comparar duas caçadas, mantenha o mesmo time e bônus, e faça 3 sessões de 10 min em cada, alternando.</p>`; $('#fModel').innerHTML = ''; return; }
  const top = g[0].rate;
  const [a, b] = g;
  const verdict = !b ? 'Teste outra caçada para comparar.' : `${esc(a.hunt)} lidera por ${big(a.rate - b.rate)} XP/h (+${nf((a.rate / b.rate - 1) * 100, 1)}%). ` + (!a.solid || !b.solid ? 'Resultado preliminar: faça pelo menos 3 sessões e 30 min em cada.' : a.lo > b.hi ? 'A líder venceu até na pior sessão: diferença confiável.' : 'As faixas se sobrepõem: repita os testes.');
  $('#fRank').innerHTML = `<h2>Ranking real · ${esc(accName(i))}</h2><p>${verdict}</p>` + g.map((r, k) => `
    <div style="margin:12px 0"><div class="ph" style="margin:0"><b>${k + 1}. ${esc(r.hunt)} <span class="muted">· ${esc(r.mon || '')}</span></b><b style="color:var(--cyan)">${big(r.rate)} XP/h</b></div>
    <div class="bar" style="margin:6px 0"><i style="width:${r.rate / top * 100}%"></i></div>
    <span class="fine">${r.n} sessão(ões) · ${nf(r.min)} min · faixa ${big(r.lo)}–${big(r.hi)} · tempo ativo ${nf(r.uptime * 100)}% · ${nf(r.deathsPh, 1)} desmaios/h${r.kph ? ' · ' + nf(r.kph) + ' abates/h' : ''}</span></div>`).join('');
  // Comparação com o modelo
  const sim = lastSim[sel.hunts === i ? i : i] || Object.values(lastSim)[0];
  const boost = boostOf(i);
  const lines = g.map(r => {
    const m = sim && (sim.rows.find(x => x.id === r.huntId) || sim.rows.find(x => norm(x.name) === norm(r.hunt)));
    if (!m) return `<tr><td class="name">${esc(r.hunt)}</td><td colspan="4" class="muted">Calcule na aba Hunts com o mesmo Pokémon para comparar com o modelo.</td></tr>`;
    const eff = r.rate / (m.xph * boost), kEff = r.kph ? r.kph / m.kph : null;
    const why = r.uptime < .9 ? `perde ${nf((1 - r.uptime) * 100)}% do tempo parado (cura, desmaio, volta)` : kEff !== null && kEff < .8 ? 'mata mais devagar que o modelo: confira golpes, IVs e se o time está inteiro' : eff > 1.15 ? 'rende acima do modelo: bônus não informados ou caçada melhor que a média' : 'dentro do esperado';
    return `<tr><td class="name">${esc(r.hunt)}</td><td class="n">${big(m.xph * boost)}</td><td class="n">${big(r.rate)}</td><td class="n"><b style="color:${eff >= .85 ? 'var(--green)' : eff >= .6 ? 'var(--gold)' : 'var(--red)'}">${nf(eff * 100)}%</b></td><td class="muted" style="white-space:normal">${why}</td></tr>`;
  }).join('');
  $('#fModel').innerHTML = `<h2>Real × modelo</h2><table class="tbl"><thead><tr><th>Caçada</th><th class="n">Modelo XP/h</th><th class="n">Real XP/h</th><th class="n">Eficiência</th><th>Leitura</th></tr></thead><tbody>${lines}</tbody></table><p class="fine">Modelo = simulação da aba Hunts × bônus de XP informado. A diferença mostra o que se perde com desmaios, cura e tempo fora da caçada.</p>`;
}

// ---------- MERCADO RMT: anúncios lidos do jogo, com filtros ----------
const RMT0 = { kind: 'mon', q: '', cur: 'all', shiny: false, maxPrice: null, maxGems: null, minIv: null, minLv: null, sort: 'new' };
const rmtF = () => Object.assign({}, RMT0, S.store.settings.rmt || {});
function setRmt(patch) { S.store.settings.rmt = { ...rmtF(), ...patch }; save('settings'); renderMarket(); }
function radarView(v) {
  $$('#rView button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $('#rmtBox').hidden = v !== 'rmt'; $('#radarBox').hidden = v !== 'alertas'; $('#rTest').hidden = v !== 'alertas';
  $('#intelBox').hidden = v !== 'intel';
  if(window.MarketIntelUI)window.MarketIntelUI.view(v);
}
const rmtName = l => l.kind === 'item' ? itemInfo(l.item).name : (species(l.dex)?.name || '#' + l.dex);
function fillMarketForm() {
  const f = rmtF();
  $('#mQ').value = f.q; $('#mSort').value = f.sort;
  for (const [id, k] of [['#mPrice', 'maxPrice'], ['#mGems', 'maxGems'], ['#mIv', 'minIv'], ['#mLv', 'minLv']]) $(id).value = f[k] || '';
}
function renderMarket() {
  if (!S.store) return;
  const f = rmtF(), all = (S.market || []).filter(l => Date.now() - l.seenAt < SkyMarket.KEEP_MS && !(l.expires && l.expires <= Date.now())), mon = f.kind === 'mon';
  $$('#mKind button').forEach(b => b.classList.toggle('on', b.dataset.v === f.kind));
  $$('#mCur button').forEach(b => b.classList.toggle('on', b.dataset.v === f.cur));
  $('#mShiny').classList.toggle('on', f.shiny);
  $$('#rmtBox .mon-only').forEach(e => e.hidden = !mon);
  $$('#mSort option').forEach(o => { if (o.value === 'iv' || o.value === 'lv') o.hidden = !mon; });
  $('#mPrice').parentElement.hidden = f.cur === 'gems'; $('#mGems').parentElement.hidden = f.cur === 'money';
  const total = all.filter(l => l.kind === f.kind).length, rows = SkyMarket.filterMarket(all, f, rmtName);
  $('#mCount').textContent = `${nf(rows.length)} de ${nf(total)} anúncio${total === 1 ? '' : 's'}`;
  const last = all.reduce((m, l) => Math.max(m, l.seenAt), 0);
  $('#mSeen').textContent = last ? 'Última leitura às ' + hhmm(last) : '';
  const price = l => [l.price !== null ? `<span class="pr">${ICON.coin()}<b title="₽ ${nf(l.price)}">${big(l.price)}</b></span>` : '', l.gems !== null ? `<span class="pr g">${ICON.gem()}<b>${nf(l.gems)}</b></span>` : ''].filter(Boolean).join('<i>ou</i>');
  const tail = l => `<td class="price">${price(l)}</td><td>${esc(l.seller) || '—'}</td><td class="muted"><span class="dot" style="background:${COLORS[l.account]}"></span>${esc(accName(l.account))} · ${ago(l.seenAt)}</td>`;
  const box = $('#mTbl');
  if (!rows.length) { box.innerHTML = `<tbody><tr><td class="empty">${total ? 'Nenhum anúncio com esses filtros.' : `Nenhum anúncio lido ainda. Abra o RMT no jogo, em ${mon ? 'Pokémon' : 'Itens'}, com qualquer conta.`}</td></tr></tbody>`; return; }
  box.innerHTML = mon
    ? '<thead><tr><th>Pokémon</th><th class="n">Nível</th><th class="n">IV</th><th class="price">Preço</th><th>Vendedor</th><th>Visto em</th></tr></thead><tbody>' + rows.slice(0, 200).map(l => `<tr class="${l.shiny ? 'shiny' : ''}"><td>${monThumb(l)}<b>${esc(rmtName(l))}</b>${l.shiny ? ' <i class="shy">★ Shiny</i>' : ''}${l.form ? ` <span class="muted">${esc(l.form)}</span>` : ''} ${typeChips(species(l.dex)?.types)}</td><td class="n">${nf(l.lv)}</td><td class="n">${l.iv === null ? '—' : `${l.iv}<span class="muted">/186</span>`}</td>${tail(l)}</tr>`).join('') + '</tbody>'
    : '<thead><tr><th>Item</th><th class="n">Unidades</th><th class="price">Preço por unidade</th><th>Vendedor</th><th>Visto em</th></tr></thead><tbody>' + rows.slice(0, 200).map(l => `<tr><td><span class="it">${ICON.item(l.item, itemInfo(l.item).cat)}<b>${esc(rmtName(l))}</b></span></td><td class="n">${nf(l.n)}</td>${tail(l)}</tr>`).join('') + '</tbody>';
  if (rows.length > 200) box.insertAdjacentHTML('beforeend', '<tfoot><tr><td colspan="6" class="muted">Mostrando os 200 primeiros. Use os filtros para reduzir a lista.</td></tr></tfoot>');
}
$$('#rView button').forEach(b => b.onclick = () => radarView(b.dataset.v));
$$('#mKind button').forEach(b => b.onclick = () => setRmt({ kind: b.dataset.v }));
$$('#mCur button').forEach(b => b.onclick = () => setRmt({ cur: b.dataset.v }));
$('#mShiny').onclick = () => setRmt({ shiny: !rmtF().shiny });
$('#mQ').oninput = e => setRmt({ q: e.target.value });
$('#mSort').onchange = e => setRmt({ sort: e.target.value });
for (const [id, k] of [['#mPrice', 'maxPrice'], ['#mGems', 'maxGems'], ['#mIv', 'minIv'], ['#mLv', 'minLv']]) $(id).oninput = e => setRmt({ [k]: +e.target.value > 0 ? +e.target.value : null });
$('#mClear').onclick = () => { setRmt({ ...RMT0, kind: rmtF().kind }); fillMarketForm(); };

// ---------- RADAR ----------
function renderRadar() {
  if (!S.store) return;
  const rules = S.store.watch;
  $('#rRules').innerHTML = rules.length ? rules.map((r, k) => `<div class="rule"><label class="switch"><input type="checkbox" data-k="${k}" ${r.on !== false ? 'checked' : ''}><span></span></label>
    <div class="info"><b>${r.shinyOnly !== false ? '✦ Shiny ' : ''}${esc(species(r.dex)?.name || 'Qualquer Pokémon')}</b><span>${[r.maxPrice ? 'até ₽' + nf(r.maxPrice) : null, r.maxGems ? 'até ' + nf(r.maxGems) + ' gemas' : null, r.minIv ? 'IV ≥ ' + r.minIv : null, r.minLv ? 'Nv ≥ ' + r.minLv : null].filter(Boolean).join(' · ') || 'qualquer preço'}</span></div>
    <button class="ib" data-del="${k}" title="Remover">✕</button></div>`).join('') : '<p class="empty">Nenhum alerta. Crie um ao lado.</p>';
  $$('#rRules input[type=checkbox]').forEach(c => c.onchange = () => { rules[+c.dataset.k].on = c.checked; save('watch'); });
  $$('#rRules [data-del]').forEach(b => b.onclick = () => { rules.splice(+b.dataset.del, 1); save('watch'); renderRadar(); });
  const hits = S.store.feed.filter(f => f.kind === 'radar');
  $('#rFeed').innerHTML = hits.length ? hits.slice(0, 80).map(evHtml).join('') : '<p class="empty">Quando um anúncio bater com um alerta, ele aparece aqui, com som e notificação.</p>';
}
$('#rAdd').onclick = () => {
  const name = $('#rSpecies').value.trim(), sp = name ? speciesByName(name) : null;
  if (name && !sp) return toast('Espécie não encontrada.');
  const v = id => { const x = +$(id).value; return x > 0 ? x : null; };
  S.store.watch.push({ dex: sp ? sp.dex : null, shinyOnly: $('#rShiny').checked, maxPrice: v('#rPrice'), maxGems: v('#rGems'), minIv: v('#rIv'), minLv: v('#rLv'), on: true });
  save('watch'); ['#rSpecies', '#rPrice', '#rGems', '#rIv', '#rLv'].forEach(id => $(id).value = ''); renderRadar(); toast('Alerta criado.');
};
$('#rTest').onclick = () => sky.radarTest();
const evHtml = f => `<div class="ev ${f.kind}"><time>${hhmm(f.t)}</time><span class="who" style="color:${COLORS[f.i] || '#a99bff'}">${f.i >= 0 ? esc(accName(f.i)) : 'PokeAfk Deck'}</span><span>${esc(f.text)}</span></div>`;

// ---------- CAPTURAS E SHINIES ----------
const cf = { kind: 'all', period: 7 };
const EVK = { shiny: 'Shiny visto', catch: 'Capturado', escape: 'Fugiu' };
const fullTime = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const natName = n => n === null || n === undefined ? '' : natLabel((S.catalog?.natures || [])[n], n);
const ballName = b => b ? b.replace(/-ball$/, '').replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()) + ' Ball' : '';
function catchRows(i) {
  const since = cf.period ? (cf.period === 1 ? new Date().setHours(0, 0, 0, 0) : Date.now() - cf.period * 864e5) : 0;
  return (S.store.catches?.[i] || []).filter(c => c.t >= since);
}
function renderCatches() {
  if (!S.store) return;
  const i = sel.hist, all = catchRows(i);
  const rows = all.filter(c => cf.kind === 'all' || (cf.kind === 'shiny' ? (c.kind === 'shiny' || c.shiny) : c.kind === cf.kind)).slice().reverse();
  const n = k => all.filter(c => c.kind === k).length, shC = all.filter(c => c.kind === 'catch' && c.shiny).length;
  const thrown = n('catch') + n('escape'), lastSh = (S.store.catches?.[i] || []).filter(c => c.kind === 'shiny').pop();
  $('#cStats').innerHTML = `<div class="kpi"><b class="gold">${n('shiny')}</b><span>shinies vistos</span></div><div class="kpi"><b class="gold">${shC}</b><span>shinies capturados</span></div><div class="kpi"><b>${n('catch')}</b><span>capturas</span></div><div class="kpi"><b>${thrown ? nf(n('catch') / thrown * 100) + '%' : '—'}</b><span>bolas que pegaram</span></div><div class="kpi"><b>${lastSh ? fullTime(lastSh.t) : '—'}</b><span>último shiny${lastSh && lastSh.dex ? ' · ' + esc(species(lastSh.dex)?.name || '') : ''}</span></div>`;
  $('#cTable').innerHTML = rows.length ? `<thead><tr><th>Data e hora</th><th>Evento</th><th>Pokémon</th><th class="n">Nível</th><th class="n">IV</th><th>Natureza</th><th>Bola</th><th>Local</th></tr></thead><tbody>` +
    rows.slice(0, 400).map(c => `<tr class="${c.kind === 'shiny' || c.shiny ? 'shinyrow' : ''}"><td>${fullTime(c.t)}</td><td><span class="evk ${c.kind}">${EVK[c.kind] || c.kind}</span></td><td class="name">${c.dex ? monThumb(c) : ''}${c.dex ? esc(species(c.dex)?.name || '#' + c.dex) + (c.shiny ? ' <i class="shy">★ Shiny</i>' : '') : '<span class="muted">desconhecido</span>'}</td><td class="n">${c.lv || ''}</td><td class="n">${c.iv != null ? c.iv + '/186' : ''}</td><td>${esc(natName(c.nature))}</td><td>${esc(ballName(c.ball))}</td><td>${esc(c.hunt || '')}</td></tr>`).join('') + '</tbody>'
    : '<tbody><tr><td class="empty">Nada neste período. Shinies que aparecem para você e cada Pokébola lançada entram aqui sozinhos, com data e hora, enquanto a conta está aberta no PokeAfk Deck.</td></tr></tbody>';
}
for (const [id, key] of [['#cKind', 'kind'], ['#cPeriod', 'period']]) $$(id + ' button').forEach(b => b.onclick = () => { cf[key] = key === 'period' ? +b.dataset.v : b.dataset.v; $$(id + ' button').forEach(x => x.classList.toggle('on', x === b)); renderCatches(); });
$('#cExport').onclick = () => {
  const i = sel.hist, rows = catchRows(i);
  if (!rows.length) return toast('Nada para exportar neste período.');
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = ['Data e hora;Evento;Pokémon;Shiny;Nível;IV;Natureza;Bola;Local'].concat(rows.map(c => [fullTime(c.t), EVK[c.kind] || c.kind, c.dex ? species(c.dex)?.name || c.dex : '', c.shiny ? 'sim' : 'não', c.lv || '', c.iv ?? '', natName(c.nature), ballName(c.ball), c.hunt || ''].map(q).join(';'))).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = `pokeafk-deck-captures-${accName(i).replace(/\W+/g, '-')}.csv`; a.click(); URL.revokeObjectURL(a.href);
};

// ---------- HISTÓRICO ----------
function renderHist() {
  if (!S.store) return;
  renderCatches();
  const i = sel.hist, log = (S.store.xpLog[i] || []);
  const pts = log.filter(x => Number.isFinite(x[1]));
  if (pts.length < 2) { $('#xpChart').innerHTML = '<p class="empty">Os pontos aparecem sozinhos enquanto a conta fica aberta no PokeAfk Deck (um por minuto), se o jogo enviar o nível e o XP do treinador.</p>'; $('#xpInfo').textContent = ''; }
  else {
    // XP acumulado = curva acumulada do nível + XP dentro do nível
    const cum = L => S.curve[Math.max(0, Math.min(S.curve.length - 1, L - 1))] || 0;
    // o jogo pode mandar o XP dentro do nível ou o total acumulado: total se já passa da base do nível
    const data = pts.map(([t, lv, xp]) => [t, !Number.isFinite(xp) ? cum(lv) : xp >= cum(lv) && lv > 1 ? xp : cum(lv) + xp, lv]);
    const t0 = data[0][0], t1 = data[data.length - 1][0], y0 = data[0][1], y1 = Math.max(...data.map(d => d[1]));
    const W = 1000, H = 220, X = t => 40 + (t - t0) / Math.max(1, t1 - t0) * (W - 60), Y = y => H - 24 - (y - y0) / Math.max(1, y1 - y0) * (H - 44);
    const path = data.map((d, k) => (k ? 'L' : 'M') + X(d[0]).toFixed(1) + ' ' + Y(d[1]).toFixed(1)).join(' ');
    $('#xpChart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="gA" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6d60c4" stop-opacity=".45"/><stop offset="1" stop-color="#6d60c4" stop-opacity="0"/></linearGradient></defs>
      <path d="${path} L ${X(t1)} ${H - 24} L ${X(t0)} ${H - 24} Z" fill="url(#gA)"/><path d="${path}" fill="none" stroke="#a99bff" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
      <text x="40" y="${H - 6}" fill="#b9b4e0" font-size="12">${new Date(t0).toLocaleString('pt-BR')}</text><text x="${W - 20}" y="${H - 6}" fill="#b9b4e0" font-size="12" text-anchor="end">${new Date(t1).toLocaleString('pt-BR')}</text></svg>`;
    const hrs = (t1 - t0) / 3.6e6;
    $('#xpInfo').textContent = `Nível ${data[0][2]} → ${data[data.length - 1][2]} · ${big(data[data.length - 1][1] - y0)} XP em ${dur(hrs)} · média ${big((data[data.length - 1][1] - y0) / Math.max(hrs, 1e-6))}/h`;
  }
  const ss = (S.store.sessions[i] || []).map((s, k) => ({ s, k })).reverse();
  $('#hSessions').innerHTML = ss.length ? ss.map(({ s, k }) => { const r = SkyFarm.sessionRates(s); return `<div class="sess"><b>${esc(s.hunt)}${s.auto ? ' <span class="tag">JOGO</span>' : ''}</b><b style="color:var(--cyan)">${r && r.trainerXph !== null ? big(r.trainerXph) + ' XP/h' : '—'}</b><button class="ib" data-k="${k}" title="Excluir">✕</button><span class="m">${new Date(s.t).toLocaleString('pt-BR')} · ${esc(s.mon || '')} · ${nf(s.minutes, 1)} min${s.downMin ? ' + ' + nf(s.downMin, 1) + ' parado' : ''} · ${s.deaths || 0} desmaios</span></div>`; }).join('') : '<p class="empty">Nenhuma sessão registrada nesta conta.</p>';
  $$('#hSessions [data-k]').forEach(b => b.onclick = () => { if (!confirm('Excluir esta sessão?')) return; const gone = S.store.sessions[i][+b.dataset.k]; if (gone && gone.auto) gone.deleted = true; else S.store.sessions[i].splice(+b.dataset.k, 1); save('sessions'); renderHist(); });
  const ev = S.store.feed.filter(f => f.i === i);
  $('#hFeed').innerHTML = ev.length ? ev.slice(0, 150).map(evHtml).join('') : '<p class="empty">Sem eventos ainda: quedas, reaberturas e alertas do radar aparecem aqui.</p>';
}
$('#feedClear').onclick = async () => { if (!confirm('Limpar todos os eventos?')) return; await sky.feedClear(); S.store.feed = []; renderHist(); renderRadar(); };

// ---------- BOLSA: itens das 4 contas lado a lado ----------
// Nomes e categorias vêm do catálogo do jogo (motor); sem catálogo, usa os nomes principais.
const BAG_NAMES = { 'poke-ball': ['Poké Ball', 'ball'], 'great-ball': ['Great Ball', 'ball'], 'ultra-ball': ['Ultra Ball', 'ball'], 'net-ball': ['Super Ball', 'ball'], 'afk-ball': ['AFK Ball', 'ball'],
  potion: ['Poção', 'heal'], 'super-potion': ['Superpoção', 'heal'], 'hyper-potion': ['Hiperpoção', 'heal'], revive: ['Reviver', 'heal'], 'sacred-potion': ['Poção Sagrada', 'heal'], 'sacred-revive': ['Reviver Sagrado', 'heal'], 'mist-potion': ['Poção da Névoa', 'heal'] };
const BAG_GROUPS = [['ball', 'Pokébolas'], ['heal', 'Cura e reviver'], ['berry', 'Frutas']];
const BAG_ORDER = ['poke-ball', 'great-ball', 'net-ball', 'ultra-ball', 'afk-ball', 'potion', 'super-potion', 'hyper-potion', 'revive', 'sacred-potion', 'sacred-revive', 'mist-potion'];
const BAG_OTHER = { misc: 'Diversos', stone: 'Pedras', treasure: 'Tesouros', held: 'Itens de segurar', evo: 'Evolução', material: 'Materiais' };
function itemInfo(k) {
  const c = S.catalog && S.catalog.items, v = (c && c[k]) || BAG_NAMES[k];
  return v ? { name: v[0], cat: v[1] } : { name: k.replace(/-/g, ' ').replace(/\b\w/g, m => m.toUpperCase()), cat: /-ball$/.test(k) ? 'ball' : /-berry$/.test(k) ? 'berry' : /potion|revive/.test(k) ? 'heal' : 'misc' };
}
// Pokébolas escolhidas para ver (Ajustes: bagBalls). Vazio = todas.
function ballKeys() {
  const ks = new Set(BAG_ORDER.filter(k => BAG_NAMES[k][1] === 'ball'));
  for (const b of Object.values(S.store.bags || {})) for (const k of Object.keys(b.items || {})) if (itemInfo(k).cat === 'ball') ks.add(k);
  return [...ks];
}
function renderBallPick(balls, pick) {
  $('#ballPick').innerHTML = `<span class="muted">Pokébolas:</span><button class="chip ${pick.length ? '' : 'on'}" data-ball="" aria-pressed="${!pick.length}">Todas</button>` + balls.map(k => `<button class="chip ${pick.includes(k) ? 'on' : ''}" data-ball="${k}" aria-pressed="${pick.includes(k)}">${ICON.item(k, 'ball')}${esc(itemInfo(k).name)}</button>`).join('');
  $$('#ballPick [data-ball]').forEach(b => b.onclick = () => {
    const k = b.dataset.ball;
    S.store.settings.bagBalls = !k ? [] : pick.includes(k) ? pick.filter(x => x !== k) : [...pick, k];
    save('settings'); renderBag();
  });
}
function renderBag() {
  const box = $('#bagTbl'); if (!box) return;
  const bags = S.store.bags || {}, idx = [0, 1, 2, 3].filter(i => (S.store.accounts[i].game || 'pokeafk') === 'pokeafk');
  const all = $('#bagAll').checked, keys = new Set();
  const qty = (i, k) => ((bags[i] || {}).items || {})[k] || 0;
  for (const i of idx) for (const k of Object.keys((bags[i] || {}).items || {})) keys.add(k);
  for (const k of BAG_ORDER.slice(0, 9)) keys.add(k);   // as básicas aparecem mesmo zeradas
  const groups = new Map(BAG_GROUPS.map(([c, n]) => [c, { c, n, list: [] }]));
  if (all) for (const [c, n] of Object.entries(BAG_OTHER)) groups.set(c, { c, n, list: [] });
  for (const k of keys) { const inf = itemInfo(k), g = groups.get(inf.cat) || (all ? groups.get('misc') : null); if (g) g.list.push([k, inf.name, inf.cat]); }
  const balls = ballKeys(), pick = (S.store.settings.bagBalls || []).filter(k => balls.includes(k)), shown = pick.length ? balls.filter(k => pick.includes(k)) : balls;
  renderBallPick(balls, pick);
  if (pick.length) groups.get('ball').list = groups.get('ball').list.filter(([k]) => pick.includes(k));
  const ord = k => { const p = BAG_ORDER.indexOf(k); return p < 0 ? 999 : p; };
  const n = v => v === undefined ? '<span class="muted">—</span>' : v.toLocaleString('pt-BR');
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} d`; };

  // resumo: um cartão por conta, com o que mais importa
  const sumCat = (i, test) => Object.entries((bags[i] || {}).items || {}).reduce((s, [k, v]) => s + (test(k, itemInfo(k).cat) ? v : 0), 0);
  const isRev = k => /revive/.test(k), isBall = (k, c) => c === 'ball' && shown.includes(k), isHeal = (k, c) => c === 'heal' && !isRev(k) && k !== 'sacred-ash';
  const stat = (ic, v, label) => `<div class="bs ${v ? '' : 'zero'}">${ic}<b>${n(v)}</b><span>${label}</span></div>`;
  $('#bagCards').innerHTML = idx.map(i => {
    const b = bags[i];
    const head = `<div class="bc-h"><span class="num" style="background:${COLORS[i]}">${i + 1}</span><b>${esc(accName(i))}</b><span class="muted">${b ? 'lida ' + ago(b.at) : ''}</span></div>`;
    if (!b) return `<div class="bag-card off" style="--acc:${COLORS[i]}">${head}<div class="bc-off">${ICON.ballIcon('x', COLORS[i])}<span>Abra a conta para ler a bolsa</span></div></div>`;
    return `<div class="bag-card" style="--acc:${COLORS[i]}">${head}
      <div class="bc-money">${ICON.coin()}<b>₽ ${n(b.money || 0)}</b>${b.gems !== undefined ? `<span class="gems">${ICON.gem()}${n(b.gems)}</span>` : ''}</div>
      <div class="bc-stats">${stat(ICON.item(pick.length === 1 ? pick[0] : 'poke-ball', 'ball'), sumCat(i, isBall), pick.length === 1 ? esc(itemInfo(pick[0]).name) : 'Pokébolas')}${stat(ICON.item('potion', 'heal'), sumCat(i, isHeal), 'Poções')}${stat(ICON.item('revive', 'heal'), sumCat(i, isRev), 'Reviver')}</div>
      <div class="bc-balls">${shown.map(k => `<span class="${qty(i, k) ? '' : 'zero'}" title="${esc(itemInfo(k).name)}">${ICON.item(k, 'ball')}<b>${n(qty(i, k))}</b></span>`).join('')}</div></div>`;
  }).join('') || '<p class="muted">Nenhuma conta está no pokeAFK.</p>';

  // tabela completa
  const cell = (i, v) => { const has = !!bags[i]; return `<td class="${has && !v ? 'bag-zero' : ''}">${has ? n(v || 0) : '<span class="muted">—</span>'}</td>`; };
  const head = `<thead><tr><th>Item</th>${idx.map(i => `<th><span class="dot" style="background:${COLORS[i]}"></span>${esc(accName(i))}</th>`).join('')}<th>Total</th></tr></thead>`;
  const MONEY = [['money', 'Dinheiro ₽', ICON.coin()], ['gems', 'Gemas', ICON.gem()], ['diamonds', 'Diamantes', ICON.gem('#ffffff', '#b9c6ff')]];
  const money = MONEY.filter(([k]) => idx.some(i => bags[i] && bags[i][k] !== undefined))
    .map(([k, label, ic]) => `<tr><td><span class="it">${ic}<b>${label}</b></span></td>${idx.map(i => `<td>${bags[i] && bags[i][k] !== undefined ? n(bags[i][k]) : '<span class="muted">—</span>'}</td>`).join('')}<td><b>${n(idx.reduce((s, i) => s + ((bags[i] || {})[k] || 0), 0))}</b></td></tr>`).join('');
  const GI = { ball: ICON.item('poke-ball', 'ball'), heal: ICON.item('potion', 'heal'), berry: ICON.item('oran-berry', 'berry') };
  const grp = (ic, name) => `<tr class="bag-grp"><td colspan="${idx.length + 2}"><span class="it">${ic || ''}${name}</span></td></tr>`;
  let body = money ? grp(ICON.coin(), 'Dinheiro') + money : '';
  for (const [, g] of groups) {
    if (!g.list.length) continue;
    g.list.sort((a, b) => ord(a[0]) - ord(b[0]) || a[1].localeCompare(b[1], 'pt-BR'));
    body += grp(GI[g.c] || ICON.item('x', g.c), g.n) + g.list.map(([k, name, cat]) => {
      const tot = idx.reduce((s, i) => s + qty(i, k), 0);
      return `<tr><td><span class="it">${ICON.item(k, cat)}${esc(name)}</span></td>${idx.map(i => cell(i, ((bags[i] || {}).items || {})[k])).join('')}<td><b>${n(tot)}</b></td></tr>`;
    }).join('');
  }
  box.innerHTML = idx.length ? head + `<tbody>${body}</tbody>` : '';
  $('#bagNote').textContent = 'A bolsa é lida quando a conta entra no jogo e sempre que muda. Número em vermelho: item acabou.';
}
$('#bagAll').onchange = renderBag;

// ---------- AJUSTES ----------
function renderSettings() {
  const s = S.store.settings;
  $('#sWatch').checked = s.watchdog; $('#sNotify').checked = s.notify; $('#sSound').checked = s.sound; $('#sDeath').value = s.deathPenaltyS;
  $('#sHideTray').onclick=()=>sky.hideTray().catch(e=>toast(e.message));
  $('#sTray').checked=!!s.trayOnClose; $('#sTray').onchange=e=>{s.trayOnClose=e.target.checked;s.trayPreferenceVersion=1;save('settings');};
  $('#sWatch').onchange = e => { s.watchdog = e.target.checked; save('settings'); };
  $('#sNotify').onchange = e => { s.notify = e.target.checked; save('settings'); };
  $('#sSound').onchange = e => { s.sound = e.target.checked; save('settings'); };
  $('#sDeath').onchange = e => { s.deathPenaltyS = Math.max(0, +e.target.value || 0); save('settings'); };
  renderPanelSettings();
  $('#sAccounts').innerHTML = S.store.accounts.map((a, i) => `<div class="acc-row"><span class="num" style="background:${COLORS[i]}">${i + 1}</span><b style="flex:1">${esc(a.name)}</b><label class="check" style="margin:0"><input type="checkbox" data-auto="${i}" ${a.autostart ? 'checked' : ''}> abrir ao iniciar</label><button class="ghost sm" data-out="${i}">Sair da conta</button></div>`).join('');
  $$('[data-auto]').forEach(c => c.onchange = () => { S.store.accounts[+c.dataset.auto].autostart = c.checked; save('accounts'); });
  $$('[data-out]').forEach(b => b.onclick = () => sky.logout(+b.dataset.out));
  renderEngine();
}
// Ajustes: Geral | Atualizações
function settingsView(v) {
  $$('#sView button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $('#sGeral').hidden = v !== 'geral'; $('#sUpd').hidden = v !== 'upd'; $('#sPerf').hidden = v !== 'perf';
  window.DeckPerformance?.view(v);
  if (v === 'upd') renderLog();
}
$$('#sView button').forEach(b => b.onclick = () => settingsView(b.dataset.v));
function renderLog() {
  const T = { novo: 'Novo', melhor: 'Melhorou', corrigido: 'Corrigido' }, cur = $('#ver').textContent.slice(1);
  $('#updLog').innerHTML = NOVIDADES.map(n => `<article class="log ${n.v === cur ? 'cur' : ''}"><header><b>${esc(n.v)}</b><span>${esc(n.t)}</span>${n.v === cur ? '<em>sua versão</em>' : ''}<time>${esc(n.d)}</time></header><ul>${n.i.map(([k, x]) => `<li><i class="lg-${k}">${T[k]}</i><span>${esc(x)}</span></li>`).join('')}</ul></article>`).join('');
}
function renderEngine() {
  const e = S.engine, chip = $('#engineChip');
  chip.className = 'engine ' + (e.ready && !e.error ? 'ok' : e.status === 'erro' ? 'err' : '');
  chip.querySelector('span').textContent = e.ready ? (e.error ? 'Motor: conferir' : 'Motor pronto') : e.status === 'erro' ? 'Motor com erro' : 'Motor carregando…';
  chip.title = e.error || e.version || '';
  const box = $('#sEngine');
  if (box) box.innerHTML = e.ready ? `Usando os arquivos do jogo ${esc(e.version || '')}. Conferência: Blastoise 133 no Magcargo = ${nf(e.check?.magcargo?.kph)} abates/h (${e.check?.ok ? 'bate com a referência' : 'diferente da referência'}).${e.error ? '<br>' + esc(e.error) : ''}${e.formsMode === 'base-only' ? '<br>Espécies comuns (incluindo shiny) disponíveis. Formas especiais aguardam compatibilidade.' : ''}` : esc(engineNotice());
}
$('#sEngineRetry').onclick = () => sky.engineRetry();
$$('[data-ext]').forEach(b => b.onclick = () => sky.external(b.dataset.ext));

// ---------- mudo ----------
function renderMute() {
  const st = S.store?.settings || {};
  $('#muteAll').classList.toggle('on', !!st.muteAll);
  $('#muteGame').classList.toggle('on', !!st.muteGame);
  $('#muteGame').classList.toggle('implied', !!st.muteAll && !st.muteGame);   // com Mute all o jogo também fica mudo
  $('#muteAll').querySelector('span').textContent = st.muteAll ? 'Som desligado' : 'Mute all';
  $('#muteGame').querySelector('span').textContent = st.muteGame || st.muteAll ? 'Jogo mudo' : 'Mute jogo';
}
for (const [id, key, msg] of [['#muteGame', 'muteGame', ['Som dos jogos desligado. Os avisos do PokeAfk Deck continuam tocando.', 'Som dos jogos ligado.']], ['#muteAll', 'muteAll', ['Tudo em silêncio: jogos e avisos do PokeAfk Deck.', 'Som ligado de novo.']]])
  $(id).onclick = () => { const st = S.store.settings; st[key] = !st[key]; save('settings'); renderMute(); toast(st[key] ? msg[0] : msg[1]); };

// ---------- atualizações ----------
let upd = { state: 'idle' };
const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',') + ' MB';
function updNow() {
  if (upd.state !== 'ready') return;
  go('ajustes'); settingsView('upd');            // as contas ficam por cima da tela: sai delas para o aviso aparecer
  sky.updateInstall();
}
function renderUpdate(u) {
  if (!u) return; const was = upd.state; upd = u;
  if (u.just) toast(`PokeAfk Deck atualizado para a versão ${u.just}. Veja o que mudou em Ajustes → Atualizações.`, true);
  const pill = $('#updPill'), pct = u.percent || 0, on = ['downloading', 'ready', 'installing'].includes(u.state);
  pill.hidden = !on; pill.classList.toggle('go', u.state === 'ready'); pill.style.setProperty('--p', (u.state === 'downloading' ? pct : 100) + '%');
  pill.querySelector('b').textContent = u.state === 'ready' ? 'Reiniciar app' : 'NOVA VERSÃO';
  pill.querySelector('span').textContent = u.state === 'ready' ? `NOVA VERSÃO ${u.version}` : u.state === 'installing' ? 'instalando…' : `baixando ${pct}%`;
  pill.title = u.state === 'ready' ? 'Fecha, instala sozinho e abre de novo. As contas continuam logadas.' : 'Ver a atualização';
  if (u.state === 'ready' && was !== 'ready') { chime(); updateAlert(); }
  if (u.state !== 'ready' && updAlert) hideNotice();
  $('#updScreen').hidden = u.state !== 'installing';
  if (u.state === 'installing') $('#updScreen b').textContent = `Instalando a versão ${u.version}`;
  const box = $('#updBox'); if (!box) return;
  const head = { dev: 'Atualizações manuais nesta edição Community. O canal próprio será configurado em uma próxima versão.', idle: 'Ainda não verificado.', checking: 'Procurando versão nova…', latest: `Você está na versão mais recente (${u.current}).`, downloading: 'Baixando. Pode continuar usando o app.', ready: 'Baixada. Reinicie o app para instalar: ele fecha, instala sozinho e abre de novo com as mesmas contas.', installing: 'Instalando…', error: 'Não deu para atualizar agora.' }[u.state] || '';
  box.innerHTML = `<div class="v">${on ? 'NOVA VERSÃO ' + esc(u.version) : 'Versão ' + esc(u.current || '')}</div><p class="muted" style="margin:4px 0">${esc(head)}${u.error ? ' ' + esc(u.error) : ''}</p>
    ${on ? `<div class="updbar"><i style="width:${u.state === 'downloading' ? pct : 100}%"></i><em>${u.state === 'downloading' ? pct + '%' : u.state === 'ready' ? 'Download concluído' : 'Instalando…'}</em></div>` : ''}
    ${u.state === 'downloading' && u.total ? `<p class="fine" style="margin:4px 0">${mb(u.done)} de ${mb(u.total)} · ${mb(u.speed || 0)}/s</p>` : ''}
    ${u.notes && on ? `<pre>${esc(u.notes)}</pre>` : ''}
    <div class="row">${u.state === 'ready' ? '<button class="cta" id="updNow" style="margin:0">Reiniciar app</button>' : on ? '' : `<button class="ghost" id="updCheck" ${u.state === 'dev' || u.state === 'checking' ? 'disabled' : ''}>${u.state === 'error' ? 'Tentar de novo' : 'Procurar atualização'}</button>`}</div>
    <p class="fine">A edição Community não consulta nem instala atualizações do PokeAfk Deck original. Aplica-se somente a um futuro canal de distribuição próprio.</p>`;
  const now = $('#updNow'); if (now) now.onclick = updNow;
  const ck = $('#updCheck'); if (ck) ck.onclick = () => sky.updateCheck().then(renderUpdate);
}
$('#updPill').onclick = () => { if (upd.state === 'ready') updNow(); else { go('ajustes'); settingsView('upd'); } };

// ---------- dados ----------
function fillSpecies() { $('#speciesList').innerHTML = (S.catalog?.species || []).map(s => `<option value="${esc(s.name)}">`).join(''); }
async function refresh() { const st = await sky.state(); S.store = st.store; S.accounts = st.accounts; S.panels = st.panels || []; S.engine = st.engine; S.catalog = st.catalog || S.catalog; S.curve = st.curve; S.market = st.market || []; S.events = st.events || {}; setArt(st.engine?.art); return st; }

(async () => {
  if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));   // espera panels.js e guia.js
  const st = await refresh();
  $('#ver').textContent = 'v' + st.version;
  renderMute(); renderImage(); applyEvSide();
  fillSpecies(); buildGrid(); applySide(); updateCells(); accSegs(); renderEngine(); renderCalc();
  sky.onAccounts(list => { S.accounts = list; if(window.DeckPerformance?.pauseVisuals())return; updateCells(); huntSync(); calcSync(); });
  sky.onEvents(l => { S.events = l; renderEvents(); }); sky.onEventHit(onEventHit); renderEvents();
  renderPanel();
  sky.onPanels(l => { S.panels = l; renderPanelNav(); if (tab === 'jogo') updatePanelCells(); });
  sky.onEngine(async e => { S.engine = e; setArt(e.art); renderEngine(); if (e.ready) { xpRows=null; await refresh(); if(S.engine!==e&&!S.engine.ready)return; fillSpecies(); renderCalc(); if (tab === 'hunts') renderHuntForm(); if (tab === 'calc') calcView(pf.view); } else { if(tab==='hunts'){runHunt();renderRota();} if(tab==='calc'){if(pf.view==='duelo')computeCalc();else showPerfectUnavailable();} } });
  sky.onFeed(f => { S.store.feed.unshift(f); if (tab === 'hist') renderHist(); if (tab === 'radar') renderRadar(); if (f.kind === 'sistema') toast(f.text); });
  sky.onRadar(h => { toast(h.text, true); if (h.sound) chime(); if (tab !== 'radar') { const b = $('#radarBadge'); b.hidden = false; b.textContent = String(+b.textContent + 1); } else renderRadar(); });
  sky.onMarket(m => { $('#rSeen').textContent = `${accName(m.i)} leu ${m.n} anúncio(s) às ${hhmm(m.t)}.`; });
  sky.onToast(t => toast(t));
  sky.onMarketList(l => { S.market = l; if (tab === 'radar') renderMarket(); });
  sky.onBags(b => { S.store.bags = b; huntSync(); if (tab === 'bolsa') renderBag(); });
  sky.onStorePatch(({ key, value }) => {
    if (key === 'accounts' || key === 'games') { S.store[key] = value; updateCells(); renderPanel(); if (tab === 'ajustes') renderSettings(); return; }
    if (key !== 'sessions') return; S.store.sessions = value; huntSync(); if (tab === 'hist') renderHist(); if (tab === 'farm') renderFarm(); });
  sky.onHuntEvent(({ i, ev, update }) => {
    const l = S.store.catches[i] || (S.store.catches[i] = []);
    if (update) { const k = l.findIndex(c => c.t === ev.t && c.kind === ev.kind); if (k >= 0) l[k] = ev; } else { l.push(ev); onShinySeen(i, ev); }
    if (tab === 'hist' && sel.hist === i) renderCatches();
  });
  sky.onUpdate(renderUpdate); sky.update().then(renderUpdate);
  sky.onZoom(z => { S.store.accounts.forEach(a => a.zoom = z); $$('#grid .cell input[type=range]').forEach(r => r.value = z); });
  sky.onNav(n => { go(n.tab); if(n.intel&&n.tab==='radar')radarView('intel'); if (n.focus !== undefined) setLayout('focus', n.focus); });
  window.__skyReady = true;
})();
window.__sky = { hov, runHunt, go, setLayout, lastSim, sel, calc, compareHunts, S: () => S };
