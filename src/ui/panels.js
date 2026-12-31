'use strict';
/* global sky, S, $, $$, esc, save, go, tab, toast, layout, COLORS, ICON, statusClass, STATUS_PT */
// Painéis de outros jogos: cada jogo criado pela pessoa ganha as próprias 4 contas, separadas das do pokeAFK.
const PANEL_COLORS = ['#38e8d6', '#ffab72', '#ff7ac6', '#8fd14f', '#6aa8ff', '#ffd23f', '#b18cff', '#ff6b7d'];
let panelCur = null;      // jogo aberto na tela (null = formulário de criar)
let panelBuilt = null;    // jogo cujas 4 células já estão montadas

const panelGames = () => (S.store && S.store.games) || [];
const panelGame = id => panelGames().find(g => g.id === (id ?? panelCur)) || null;
const panelStates = id => (S.panels || []).filter(a => a.game === id);
const panelColor = id => PANEL_COLORS[Math.max(0, panelGames().findIndex(g => g.id === id)) % PANEL_COLORS.length];
const panelMono = g => esc(([...g.name.trim()][0] || '?').toUpperCase());
const newPanelAccounts = () => [0, 1, 2, 3].map(i => ({ name: 'Conta ' + (i + 1), zoom: 0.67, autostart: false }));

function openPanel(id, focus) {
  panelCur = id && panelGame(id) ? id : null;
  go('jogo');
  if (panelCur && focus !== undefined) panelLayout('focus', focus);
}

// Menu lateral: embaixo de Ajustes, um botão por jogo com as contas 1 a 4
function renderPanelNav() {
  const box = $('#navGames'); if (!box || !S.store) return;
  box.innerHTML = `<div class="nav-sep"></div><button class="nav-new ${tab === 'jogo' && !panelCur ? 'on' : ''}" id="navNew" title="Criar um painel de 4 contas para outro jogo"><span>+ Jogo</span></button>` + panelGames().map(g => {
    const st = panelStates(g.id), on = tab === 'jogo' && panelCur === g.id;
    return `<div class="nav-game ${on ? 'on' : ''}" style="--gc:${panelColor(g.id)}"><button data-open="${esc(g.id)}" title="${esc(g.name)}"><i class="mono">${panelMono(g)}</i><span>${esc(g.name)}</span></button>
      <div class="nav-accs">${[0, 1, 2, 3].map(k => { const a = st.find(x => x.slot === k); return `<button data-open="${esc(g.id)}" data-slot="${k}" class="${a && a.loaded ? statusClass(a.status) || 'warn' : ''}" title="${esc(g.accounts[k].name)} · ${esc(a ? STATUS_PT[a.status] || a.status : 'Desligada')}" aria-label="${esc(g.name)}, conta ${k + 1}">${k + 1}</button>`; }).join('')}</div></div>`;
  }).join('');
  box.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openPanel(b.dataset.open, b.dataset.slot === undefined ? undefined : +b.dataset.slot));
  $('#navNew').onclick = () => openPanel(null);
  const cur = panelCur + (tab === 'jogo');
  if (box._cur !== cur) { box._cur = cur; const on = box.querySelector('.nav-game.on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
}

function renderPanel() {
  if (!S.store) return;
  const g = panelGame(); if (!g) panelCur = null;
  $('#pNew').hidden = !!g; $('#pGrid').hidden = !g;
  document.body.classList.toggle('panel-open', tab === 'jogo' && !!g);
  if (g && panelBuilt !== g.id) buildPanel(g);
  if (!g) { panelBuilt = null; $('#pGrid').innerHTML = ''; }
  updatePanelCells(); renderPanelNav(); renderLayoutSeg();
}
function buildPanel(g) {
  panelBuilt = g.id;
  $('#pGrid').innerHTML = [0, 1, 2, 3].map(k => `
  <div class="cell" data-slot="${k}">
    <div class="cell-h">
      <span class="num" style="background:${COLORS[k]}">${k + 1}</span>
      <input class="nm" maxlength="24" value="${esc(g.accounts[k].name)}" aria-label="Apelido da conta ${k + 1}">
      <span class="gm custom">${esc(g.name)}</span>
      <span class="st"><i></i><span></span></span><span class="tr"></span>
      <span class="acts">
        <span class="zoom" title="Zoom do jogo na grade">⌕<input type="range" min="0.4" max="1.2" step="0.01" value="${g.accounts[k].zoom}"></span>
        <button class="ib" data-a="reload" title="Recarregar">↻</button>
        <button class="ib" data-a="popout" title="Abrir em janela própria">⧉</button>
        <button class="ib" data-a="focus" title="Ampliar">⤢</button>
        <button class="ib" data-a="close" title="Desligar">⏻</button>
      </span>
    </div>
    <div class="cell-b"><div class="ph"><i class="mono big" style="--gc:${COLORS[k]}">${panelMono(g)}</i><span class="phmsg"></span><button class="cta"></button></div></div>
  </div>`).join('');
  const gid = g.id, now = () => panelGame(gid);
  $$('#pGrid .cell').forEach(c => {
    const k = +c.dataset.slot, id = gid + ':' + k;
    c.querySelector('.nm').onchange = e => { const a = now().accounts[k]; a.name = e.target.value.trim() || 'Conta ' + (k + 1); e.target.value = a.name; save('games'); };
    c.querySelector('input[type=range]').oninput = e => { now().accounts[k].zoom = +e.target.value; clearTimeout(c._z); c._z = setTimeout(() => save('games'), 120); };
    c.querySelector('.ph button').onclick = () => { const a = panelStates(gid).find(x => x.slot === k); (a && a.popout ? sky.popout(id) : sky.open(id)).then(() => setTimeout(layout, 50)); };
    c.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      const a = b.dataset.a, L = now().layout;
      if (a === 'reload') sky.reload(id);
      if (a === 'popout') sky.popout(id);
      if (a === 'close') sky.close(id);
      if (a === 'focus') panelLayout(L.mode === 'focus' && L.focus === k ? 'grid' : 'focus', k);
    });
  });
}
function updatePanelCells() {
  const g = panelGame(); if (!g) return;
  const L = g.layout || { mode: 'grid', focus: 0 };
  $('#pGrid').classList.toggle('focus', L.mode === 'focus');
  $$('#pGrid .cell').forEach(c => {
    const k = +c.dataset.slot, a = panelStates(g.id).find(x => x.slot === k) || { status: 'parado' }, cls = statusClass(a.status);
    c.className = 'cell ' + cls + (L.mode === 'focus' && L.focus === k ? ' f' : '');
    const st = c.querySelector('.st'); st.className = 'st ' + cls; st.querySelector('span').textContent = STATUS_PT[a.status] || a.status;
    c.querySelector('.tr').textContent = a.restarts ? `${a.restarts} reabertura${a.restarts > 1 ? 's' : ''}` : '';
    const ph = c.querySelector('.ph'); ph.style.display = a.loaded && !a.popout ? 'none' : '';
    ph.querySelector('.phmsg').textContent = a.popout ? 'Aberta em janela própria' : 'Conta desligada';
    ph.querySelector('button').textContent = a.popout ? 'Trazer de volta' : `Abrir conta ${k + 1}`;
  });
  layout();
}
function panelLayout(mode, f) {
  const g = panelGame(); if (!g) return;
  g.layout = { mode, focus: f ?? (g.layout ? g.layout.focus : 0) }; save('games');
  updatePanelCells(); renderLayoutSeg(); requestAnimationFrame(layout);
}
// células visíveis do painel, para o processo principal encaixar os jogos
function panelRects() {
  if (!panelCur) return [];
  return panelStates(panelCur).filter(a => a.loaded && !a.popout).map(a => {
    const c = $(`#pGrid .cell[data-slot="${a.slot}"]`); if (!c || c.offsetParent === null) return null;
    const r = c.querySelector('.cell-b').getBoundingClientRect();
    return { i: a.i, x: r.left + 1, y: r.top, w: r.width - 2, h: r.height - 1 };
  }).filter(Boolean);
}

// ---------- criar e remover ----------
async function createPanelGame(name, raw) {
  name = String(name || '').trim(); raw = String(raw || '').trim();
  if (!name) return 'Dê um nome ao jogo.';
  let url = null; try { const u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : 'https://' + raw); if (u.protocol === 'https:' && u.hostname.includes('.')) url = u.href; } catch { }
  if (!url) return 'Endereço inválido: use o link do jogo começando com https://';
  if (/(^|\.)pokeafk\.io$/i.test(new URL(url).hostname)) return 'O pokeAFK já tem o próprio painel, na aba Contas.';
  if (panelGames().length >= 30) return 'Você já tem 30 jogos. Remova um para criar outro.';
  const id = (name.normalize('NFD').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 16) || 'jogo') + '-' + Math.random().toString(36).slice(2, 6);
  S.store.games = [...panelGames(), { id, name, url, accounts: newPanelAccounts(), layout: { mode: 'grid', focus: 0 } }];
  await save('games');
  // o app confere o endereço de novo e só guarda o que é válido
  if (!panelGame(id)) return 'Esse endereço não pode ser usado. Use o site público do jogo, com https://';
  openPanel(id); toast(`Painel de ${name} criado com 4 contas.`); return null;
}
function removePanelGame(id) {
  const g = panelGame(id); if (!g) return;
  if (!confirm(`Remover ${g.name}?\n\nAs 4 contas desse painel fecham e o login salvo delas neste app é apagado. Suas contas no jogo não são afetadas.`)) return;
  S.store.games = panelGames().filter(x => x.id !== id);
  if (panelCur === id) { panelCur = null; panelBuilt = null; }
  save('games').then(() => { renderPanel(); if (tab === 'ajustes') renderSettings(); });
}
$('#pCreate').onclick = async () => {
  const err = $('#pErr'); err.hidden = true;
  const why = await createPanelGame($('#pName').value, $('#pUrl').value);
  if (why) { err.textContent = why; err.hidden = false; return; }
  $('#pName').value = ''; $('#pUrl').value = '';
};
for (const id of ['#pName', '#pUrl']) $(id).onkeydown = e => { if (e.key === 'Enter') $('#pCreate').click(); };

// Ajustes → Meus jogos: cada jogo com as contas 1 a 4
function renderPanelSettings() {
  $('#sGames').innerHTML = (panelGames().map(g => `<div class="pg-card" style="--gc:${panelColor(g.id)}">
      <div class="pg-h"><i class="mono">${panelMono(g)}</i><b>${esc(g.name)}</b><span class="muted gm-url">${esc(new URL(g.url).hostname)}</span><button class="ghost sm" data-gopen="${esc(g.id)}">Abrir painel</button><button class="ghost sm" data-gdel="${esc(g.id)}">Remover</button></div>
      ${g.accounts.map((a, k) => `<div class="acc-row"><span class="num" style="background:${COLORS[k]}">${k + 1}</span><b style="flex:1">${esc(a.name)}</b><label class="check" style="margin:0"><input type="checkbox" data-pauto="${esc(g.id)}:${k}" ${a.autostart ? 'checked' : ''}> abrir ao iniciar</label><button class="ghost sm" data-pout="${esc(g.id)}:${k}">Sair da conta</button></div>`).join('')}
    </div>`).join('') || '<p class="muted gm-note">Nenhum jogo criado ainda. Cada jogo que você criar ganha um painel com 4 contas, igual ao do pokeAFK.</p>') + '<button class="ghost" id="gAdd">+ Criar jogo</button>';
  $('#gAdd').onclick = () => openPanel(null);
  $$('[data-gopen]').forEach(b => b.onclick = () => openPanel(b.dataset.gopen));
  $$('[data-gdel]').forEach(b => b.onclick = () => removePanelGame(b.dataset.gdel));
  $$('[data-pauto]').forEach(c => c.onchange = () => { const [id, k] = c.dataset.pauto.split(':'); panelGame(id).accounts[+k].autostart = c.checked; save('games'); });
  $$('[data-pout]').forEach(b => b.onclick = () => sky.logout(b.dataset.pout));
}
