'use strict';
/* global sky, S, $, $$, esc, save, go, setLayout, accName, species, typeChips, chime, tab, toast, layout, monFrame, monThumb, SkyEventos, nf */
// Raids e eventos: painel ao lado das contas, aba própria e os avisos na tela.
const EV_ICON = { invasao: ['🔥', '#ffd2bd'], raidguilda: ['⚔️', '#d9d3ff'], guerra: ['🏰', '#cfe3ff'], copa: ['🏆', '#ffeaa3'], bonus: ['✨', '#ffd9ee'] };
const EV_WHEN = { invasao: 'avisa 10 min antes e ao abrir', raidguilda: 'avisa 10 min antes', guerra: 'avisa 10 min antes e ao abrir', copa: 'avisa 1 h antes de fechar a inscrição', bonus: 'avisa ao começar' };
const evLive = () => S.events || {};
const evNow = () => Date.now() + (evLive().skew || 0);
const evOff = () => S.store.settings.evOff || [];
const evLevels = () => [0, 1, 2, 3].map(i => S.accounts[i]?.trainer?.lv || (S.store.xpLog?.[i] || []).at(-1)?.[1] || 0);
const evLeft = ms => { const m = Math.max(1, Math.ceil(ms / 6e4)); return m < 60 ? `em ${m} min` : m < 1440 ? `em ${Math.floor(m / 60)} h${m % 60 && m < 600 ? ' ' + String(m % 60).padStart(2, '0') : ''}` : `em ${Math.floor(m / 1440)} d${Math.floor(m % 1440 / 60) ? ` ${Math.floor(m % 1440 / 60)} h` : ''}`; };
const evDate = t => { const d = new Date(t), s = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''); return `${s} ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`; };

function evRow(e, now, full) {
  const [ic, bg] = EV_ICON[e.kind], off = evOff().includes(e.kind);
  const right = e.state === 'on' ? (e.kind === 'bonus' ? 'no ar' : '<b class="ev-on">ABERTA</b>') : e.state === 'soon' ? evLeft((e.close && e.kind === 'copa' ? e.at : e.at) - now) : esc(e.why || 'fechada');
  const sub = e.kind === 'invasao' ? `${esc(species(e.dex)?.name || '#' + e.dex)} · ${e.can ? 'dá para entrar' : 'precisa de ' + e.need}` : e.kind === 'copa' ? `inscrição até ${evDate(e.close)}` : e.kind === 'bonus' && e.end ? `até ${evDate(e.end)}` : e.at ? evDate(e.at) : EV_WHEN[e.kind];
  return `<div class="evr ${e.state} ${off ? 'mudo' : ''}"><span class="evi" style="background:${bg}">${ic}</span><div class="evt"><b>${esc(e.name)}</b><span>${sub}</span>${full && e.at && e.kind !== 'copa' ? `<span>${EV_WHEN[e.kind]}</span>` : ''}</div><span class="evw">${right}</span><button class="evb" data-ev="${e.kind}" title="${off ? 'Aviso desligado. Clique para ligar' : 'Aviso ligado. Clique para desligar'}" aria-pressed="${!off}">${off ? '🔕' : '🔔'}</button></div>`;
}
function renderEvents() {
  if (!S.store) return;
  const now = evNow(), list = SkyEventos.listEvents(now, evLive(), { levels: evLevels() });
  $('#evSide').innerHTML = list.map(e => evRow(e, now)).join('');
  $('#evFull').innerHTML = list.map(e => evRow(e, now, true)).join('');
  $$('[data-ev]').forEach(b => b.onclick = () => { const k = b.dataset.ev, o = evOff(); S.store.settings.evOff = o.includes(k) ? o.filter(x => x !== k) : [...o, k]; save('settings'); renderEvents(); });
  const st = S.store.settings;
  $$('[data-evs]').forEach(c => { c.checked = c.dataset.evs === 'evOnly' ? !!st.evOnly : st[c.dataset.evs] !== false; });
}
$$('[data-evs]').forEach(c => c.onchange = () => { S.store.settings[c.dataset.evs] = c.checked; save('settings'); renderEvents(); if ($('#tab-ajustes').classList.contains('on')) renderSettings(); });
function applyEvSide() { const hide = !!S.store.layout.evHidden && !updAlert; document.body.classList.toggle('noev', hide); $('#evToggle').classList.toggle('on', !hide); requestAnimationFrame(layout); setTimeout(layout, 120); placeNotice(); }
$('#evToggle').onclick = () => { S.store.layout.evHidden = !S.store.layout.evHidden; save('layout'); applyEvSide(); };
$('#evHide').onclick = () => $('#evToggle').click();

// ---------- aviso grande na tela ----------
// Os jogos abertos são janelas por cima do launcher: na aba Contas o aviso mora no painel de eventos; nas outras, no canto.
let noticeTimer = null;
var updAlert = false, updLater = null;   // alerta de versão nova aberto (abre o painel lateral se estiver escondido) e versão que a pessoa fechou no ✕
const accToSee = i => i !== undefined && S.accounts[i]?.loaded ? i : S.accounts.findIndex(a => a.loaded);
function placeNotice() { const n = $('#notice'), side = tab === 'contas' && !document.body.classList.contains('noev'); const host = side ? $('#evNote') : document.body; if (n.parentElement !== host) host.appendChild(n); n.classList.toggle('float', !side); n.classList.toggle('off', tab === 'contas' && !side); }
function showNotice({ kind, title, html, dex, shiny, ivs, btn, go: act, ms = 30000 }) {
  if (kind !== 'update' && updAlert) { updAlert = false; if (S.store.layout.evHidden) applyEvSide(); }
  const n = $('#notice');
  n.className = 'notice ' + kind; n.hidden = false;
  n.innerHTML = `<button class="ib nx" title="Fechar aviso">✕</button>${dex ? (shiny ? monFrame({ dex, shiny: true, ivs }, 'small blink') : `<div class="npic">${monImg(dex)}</div>`) : ''}<div class="ntx"><b>${esc(title)}</b>${html}${btn ? `<button class="cta">${esc(btn)}</button>` : ''}</div>`;
  n.querySelector('.nx').onclick = hideNotice;
  const b = n.querySelector('.cta'); if (b) b.onclick = () => { hideNotice(); act(); };
  placeNotice(); clearTimeout(noticeTimer); noticeTimer = setTimeout(hideNotice, ms);
}
function hideNotice() {
  clearTimeout(noticeTimer); $('#notice').hidden = true;
  if (updAlert) { updAlert = false; if (S.store.layout.evHidden) applyEvSide(); }
  else if (upd.state === 'ready' && updLater !== upd.version) setTimeout(updateAlert, 400);   // outro aviso passou por cima: o da versão nova volta
}
// versão nova pronta: fica na tela até a pessoa reiniciar ou fechar
function updateAlert() {
  if (upd.state !== 'ready' || updLater === upd.version) return;
  updAlert = true; if (S.store.layout.evHidden) applyEvSide();
  showNotice({ kind: 'update', title: `Versão ${upd.version} disponível`, html: '<p>Já está baixada. O app fecha, instala sozinho e volta com as mesmas contas em cerca de 30 segundos.</p>', btn: 'Reiniciar app', go: () => updNow(), ms: 2 ** 31 - 1 });
  $('#notice .nx').onclick = () => { updLater = upd.version; hideNotice(); };
}
const seeAcc = i => () => { go('contas'); if (i >= 0) setLayout('focus', i); };
function onEventHit(h) {
  toast(`${h.title} ${h.text}`, true); if (h.sound) chime();
  const i = accToSee();
  showNotice({ kind: 'raid', title: h.title, html: `<p>${esc(h.text)}</p>`, dex: h.dex, btn: i >= 0 ? 'Ver no jogo' : 'Abrir contas', go: seeAcc(i), ms: 90000 });
  if (tab !== 'eventos' && tab !== 'contas') { const b = $('#evBadge'); b.hidden = false; b.textContent = String(+b.textContent + 1); }
  renderEvents();
}
function onShinySeen(i, ev) {
  if (ev.kind !== 'shiny' && !(ev.kind === 'catch' && ev.shiny)) return;
  const s = species(ev.dex);
  showNotice({ kind: 'shiny', title: ev.kind === 'shiny' ? 'Shiny apareceu!' : 'Shiny capturado!', html: `<p class="nn">${esc(s?.name || 'Pokémon')} shiny</p>${typeChips(s?.types)}<p>${esc(accName(i))}${ev.lv ? ` · Nv. ${ev.lv}` : ''}</p>`, dex: ev.dex || null, shiny: true, ivs: ev.ivs, btn: 'Ver a conta ' + (i + 1), go: seeAcc(i), ms: 45000 });
}
setInterval(() => { if (S.store && !document.hidden && !window.DeckPerformance?.pauseVisuals()) renderEvents(); }, 20000);
