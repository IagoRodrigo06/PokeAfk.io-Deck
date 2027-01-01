'use strict';
// CALCULAR: o Pokémon da conta ou qualquer um do jogo, com os 4 golpes de cada objetivo (coringa, farm, PvP), a natureza,
// as caçadas com o XP/h da sua conta e as listas dos melhores.
// A conta roda no motor (__sky.perfect), com as fórmulas de dano, recarga e área do próprio jogo.

const pf = Object.assign({ dex: 248, lv: 165, nature: -1, ivs: [22, 22, 22, 22, 22, 22], tm: true, box: true, egg: true, goal: 'coringa', regions: ['kanto', 'johto', 'hoenn'], view: 'meu', acc: 0 }, JSON.parse(localStorage.getItem('sky-perfeito') || '{}'));
if (!['meu', 'todos', 'duelo', 'laboratorio'].includes(pf.view)) pf.view = 'meu';
if (!(pf.acc >= 0 && pf.acc < 4)) pf.acc = 0;
let pfQ = '', pfType = '', pfOut = null, pfSeq = 0, pfTimer = null;
const pfSave = () => localStorage.setItem('sky-perfeito', JSON.stringify(pf));
const SRC_TXT = s => ({ lv: s.from ? `Nv. ${s.n} (${s.from})` : `Nv. ${s.n}`, hm: 'HM', tm: 'TM', box: 'TM de Sinnoh', egg: 'Ovo' })[s.k];
const SRC_TIP = { lv: 'Aprende sozinho ao subir de nível. Se já passou do nível, dá para relembrar.', hm: 'Ensinado por HM', tm: 'Ensinado por TM', box: 'TM que sai da Sinnoh TM Box (raro)', egg: 'Só por acasalamento, passado pelos pais' };
const typeTag = t => `<span class="ty" style="--t:${TYPE_COLOR[t] || '#777'}">${TYPE_PT[t] || t}</span>`;

function calcView(v) {
  pf.view = v; pfSave();
  $$('#cView button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $('#cPerfeito').hidden = v === 'duelo' || v === 'laboratorio'; $('#cDuelo').hidden = v !== 'duelo'; $('#cSwap').hidden = v !== 'duelo';
  $('#cMeu').hidden = v !== 'meu'; $('#cPerfeito').classList.toggle('solo', v === 'meu');
  if (v === 'meu') renderMine();
  if (v === 'todos') renderPerfect();
  if(window.PokemonLabUI)window.PokemonLabUI.view(v === 'laboratorio');
}
$$('#cView button').forEach(b => b.onclick = () => calcView(b.dataset.v));

// abre a ferramenta já com um Pokémon (vem da tier list e das naturezas do Guia)
function openPerfect(dex, lv, goal, regions, box) {
  Object.assign(pf, { dex, view: 'todos', nature: -1, mine: null, ivs: [22, 22, 22, 22, 22, 22] }, lv ? { lv } : {}, goal ? { goal } : {}, regions ? { regions: [...regions] } : {}, box === undefined ? {} : { box, tm: true, egg: true });
  pfQ = ''; pfType = ''; pfSave(); go('calc');
}

// ---------- Meu Pokémon ----------
const mineKey = [];   // por conta: o Pokémon escolhido ('' = o principal)
let mineSnap = '';
function renderMine() {
  const i = pf.acc, owned = S.store ? myMons(i) : [], lead = S.store ? leadMon(i) : null;
  const m = owned.find(x => x.key === mineKey[i]) || lead, lbl = x => `${esc(species(x.dex)?.name || '#' + x.dex)}${x.nick ? ` "${esc(x.nick)}"` : ''} Nv. ${x.lv}${x.shiny ? ' ✦' : ''}${x.ivs ? ' · IV ' + ivSum(x) : ''}`;
  const grp = (n, w) => { const l = owned.filter(x => x.where === w).slice(0, 400); return l.length ? `<optgroup label="${n} (${l.length})">${l.map(x => `<option value="${esc(x.key)}" ${m && mineKey[i] === x.key ? 'selected' : ''}>${lbl(x)}</option>`).join('')}</optgroup>` : ''; };
  $('#cMeu').innerHTML = `<div class="seg">${[0, 1, 2, 3].map(k => `<button data-i="${k}" class="${k === i ? 'on' : ''}"><span class="num" style="background:${COLORS[k]}">${k + 1}</span>${esc(S.store ? accName(k) : '')}</button>`).join('')}</div>
    <div class="row"><span class="fine grow">${esc(teamSyncLabel(i))}</span><button class="ghost sm" id="cmSync">Ressincronizar</button></div>
    ${owned.length ? `<label class="grow">Pokémon<select id="cmSel"><option value="">★ Principal da conta${lead ? ': ' + esc(species(lead.dex)?.name || '#' + lead.dex) : ''}</option>${grp('Time', 'time')}${grp('PC', 'pc')}</select></label>` : `<p class="muted">Abra a conta ${i + 1} no PokeAfk Deck para os seus Pokémon aparecerem aqui. Enquanto isso, veja qualquer um em <b>Todos os Pokémon</b>.</p>`}`;
  $$('#cMeu [data-i]').forEach(b => b.onclick = () => { pf.acc = +b.dataset.i; pfSave(); renderMine(); });
  $('#cmSync').onclick=()=>resyncTeam(i);
  if ($('#cmSel')) $('#cmSel').onblur=()=>setTimeout(calcSync,0);
  if ($('#cmSel')) $('#cmSel').onchange = e => { mineKey[i] = e.target.value; renderMine(); };
  mineSnap = mineState();
  if (!m) { pfOut = null; $('#pfOut').innerHTML = '<p class="muted">Nenhum Pokémon lido nesta conta ainda.</p>'; $('#pfMore').innerHTML = ''; drawBest(); return; }
  const p = profile(i);
  Object.assign(pf, { dex: m.dex, lv: m.lv, ivs: m.ivs ? [...m.ivs] : [22, 22, 22, 22, 22, 22], nature: m.nature ?? -1, regions: p.regions.length ? [...p.regions] : ['kanto'], mine: { dex: m.dex, form: m.form, shiny: m.shiny, starSign: m.starSign, moves: (m.moves || []).filter(Boolean) } });
  pfSave(); runPerfect();
}
// o que muda a conta desta tela: Pokémon, nível, golpes, insígnias e regiões
const mineState = () => { const i = pf.acc, m = myMons(i).find(x => x.key === mineKey[i]) || leadMon(i), p = profile(i); return JSON.stringify([i, m && [m.key, m.dex, m.lv, m.moves, m.ivs, m.nature], p.badges, p.regions, ownedSignature(i), (S.store.sessions[i] || []).length]); };
// chamada a cada novidade das contas
function calcSync() { if (tab !== 'calc' || pf.view !== 'meu' || !S.store || (document.activeElement && document.activeElement.id === 'cmSel')) return; if (mineState() !== mineSnap) renderMine(); }

// ---------- Todos os Pokémon ----------
function renderPerfect() {
  if (!S.catalog) { $('#pfForm').innerHTML = ''; showPerfectUnavailable(); return; }
  const mine = S.accounts.flatMap(a => myMons(a.i).map(m => ({ ...m, acc: a.i }))).slice(0, 300);
  $('#pfForm').innerHTML = `
    ${mine.length ? `<label>Dos meus Pokémon<select id="pfMine"><option value="">Escolher…</option>${mine.map((m, k) => `<option value="${k}">${esc(accName(m.acc))} · ${esc(species(m.dex)?.name || '#' + m.dex)} Nv. ${m.lv}${m.shiny ? ' ✦' : ''}</option>`).join('')}</select></label>` : ''}
    <div class="row"><label class="grow">Procurar Pokémon<input id="pfFind" placeholder="Nome ou número" value="${esc(pfQ)}"></label>
      <label>Tipo<select id="pfTy"><option value="">Todos</option>${TYPES.filter(t => t !== 'crystal').map(t => `<option value="${t}" ${t === pfType ? 'selected' : ''}>${TYPE_PT[t]}</option>`).join('')}</select></label></div>
    <div id="pfList" class="pf-list"></div>
    <div class="row"><label>Nível<input id="pfLv" type="number" min="1" max="1000" value="${pf.lv}"></label>
      <label class="grow">Natureza<select id="pfNat"><option value="-1">A melhor (automático)</option>${NAT.map((n, i) => `<option value="${i}" ${pf.nature === i ? 'selected' : ''}>${n} · ${natInfo(i)}</option>`).join('')}</select></label></div>
    <div class="pf-lbl">Golpes que posso usar</div>
    <div class="chips"><span class="chip on fixed">Por nível</span>${[['tm', 'TM e HM'], ['box', 'TM de Sinnoh'], ['egg', 'Ovo']].map(([k, l]) => `<span class="chip ${pf[k] ? 'on' : ''}" data-src="${k}">${l}</span>`).join('')}</div>
    <div class="row"><label class="grow">Bônus e insígnias da conta<select id="pfAcc">${[0, 1, 2, 3].map(k => `<option value="${k}" ${k === pf.acc ? 'selected' : ''}>Conta ${k + 1} · ${esc(accName(k))}</option>`).join('')}</select></label></div>
    <div class="pf-lbl">Regiões para o farm</div>
    <div class="chips">${S.catalog.regions.map(r => `<span class="chip ${pf.regions.includes(r) ? 'on' : ''}" data-reg="${r}">${REGION_PT[r] || r}</span>`).join('')}</div>
    <details class="import" ${pf.ivOpen ? 'open' : ''}><summary>IVs (${pf.ivs.reduce((a, b) => a + b, 0)}/186)</summary><div class="ivs">${['HP', 'Atq', 'Def', 'AtE', 'DfE', 'Vel'].map((l, j) => `<label>IV ${l}<input class="pf-iv" data-j="${j}" type="number" min="0" max="31" value="${pf.ivs[j]}"></label>`).join('')}</div></details>`;
  const ch = () => { pfSave(); runPerfect(); };
  if ($('#pfMine')) $('#pfMine').onchange = e => { const m = mine[+e.target.value]; if (!m) return; Object.assign(pf, { dex: m.dex, lv: m.lv, ivs: m.ivs || pf.ivs, nature: m.nature ?? -1, acc: m.acc, mine: { dex: m.dex, form: m.form, shiny: m.shiny, starSign: m.starSign, moves: (m.moves || []).filter(Boolean) } }); pfSave(); renderPerfect(); };
  $('#pfAcc').onchange = e => { pf.acc = +e.target.value; ch(); };
  $('#pfFind').oninput = e => { pfQ = e.target.value; pfList(); };
  $('#pfFind').onkeydown = e => { if (e.key === 'Enter') { const b = $('#pfList button'); if (b) b.click(); } };
  $('#pfTy').onchange = e => { pfType = e.target.value; pfList(); };
  $('#pfLv').onchange = e => { pf.lv = Math.max(1, Math.min(1000, Math.round(+e.target.value || 1))); e.target.value = pf.lv; ch(); };
  $('#pfNat').onchange = e => { pf.nature = +e.target.value; ch(); };
  $$('#pfForm [data-src]').forEach(c => c.onclick = () => { pf[c.dataset.src] = !pf[c.dataset.src]; c.classList.toggle('on'); ch(); });
  $$('#pfForm [data-reg]').forEach(c => c.onclick = () => { const r = c.dataset.reg, on = pf.regions.includes(r); if (on && pf.regions.length === 1) return toast('Deixe pelo menos uma região.'); pf.regions = on ? pf.regions.filter(x => x !== r) : [...pf.regions, r]; c.classList.toggle('on'); ch(); });
  $('#pfForm details').ontoggle = e => { pf.ivOpen = e.target.open; pfSave(); };
  $$('#pfForm .pf-iv').forEach(i => i.onchange = e => { const v = Math.max(0, Math.min(31, Math.round(+e.target.value || 0))); pf.ivs = pf.ivs.map((x, j) => j === +e.target.dataset.j ? v : x); e.target.value = v; $('#pfForm summary').textContent = `IVs (${pf.ivs.reduce((a, b) => a + b, 0)}/186)`; ch(); });
  pfList(true); runPerfect();
}

function pfList(center) {
  const q = norm(pfQ), list = S.catalog.species.filter(s => (!pfType || s.types.includes(pfType)) && (!q || norm(s.name).includes(q) || String(s.dex) === q.replace('#', '')));
  $('#pfList').innerHTML = list.map(s => `<button data-dex="${s.dex}" class="${s.dex === pf.dex ? 'on' : ''}"><i>#${String(s.dex).padStart(3, '0')}</i>${monImg(s.dex)}<b>${esc(s.name)}</b>${s.types.map(typeTag).join('')}</button>`).join('') || '<p class="muted">Nenhum Pokémon com esse filtro.</p>';
  $$('#pfList button').forEach(b => b.onclick = () => { pf.dex = +b.dataset.dex; pf.mine = null; pfSave(); $$('#pfList button').forEach(x => x.classList.toggle('on', x === b)); runPerfect(); });
  const on = $('#pfList .on'); if (center && on) $('#pfList').scrollTop = on.offsetTop - $('#pfList').offsetTop - 90;
}

function showPerfectUnavailable() { pfSeq++; clearTimeout(pfTimer); pfOut = null; $('#pfMore').innerHTML = ''; engineUnavailable($('#pfOut')); }
function runPerfect() { clearTimeout(pfTimer); pfTimer = setTimeout(doPerfect, 60); }
// Insígnias e passes: valem os da conta. Região que ela ainda não abriu e você marcou aqui entra como simulação (tudo liberado)
function calcOpts(i) {
  const p = profile(i), out = { badges: {}, passes: {}, sim: [] };
  for (const r of pf.regions) { const has = p.regions.includes(r); out.badges[r] = has ? p.badges[r] ?? 8 : 8; out.passes[r] = true; if (!has) out.sim.push(r); }
  out.trainerLv = Math.max(p.trainerLv, ...pf.regions.map(r => S.catalog?.gates?.[r]?.lv || 0));
  return out;
}
const pvpFoes = () => window.GUIA_DATA?.calc?.pvp?.foes || [];
async function doPerfect() {
  const seq = ++pfSeq, own = pf.mine && pf.mine.dex === pf.dex ? pf.mine : {}, i = pf.acc;
  if (!S.engine.ready) { showPerfectUnavailable(); return; }
  try {
    const o = calcOpts(i), mon = { dex: pf.dex, form: own.form || undefined, shiny: !!own.shiny, starSign: own.starSign, lv: pf.lv, ivs: pf.ivs };
    const [r] = await Promise.all([sky.perfect({ ...mon, moves: own.moves || [], nature: pf.nature }, { tm: pf.tm, box: pf.box, egg: pf.egg, regions: pf.regions, badges: o.badges, goals: ['coringa', 'farm', 'pvp'], foes: pvpFoes(), rows: false }), ensureBoost(i)]);
    // as caçadas saem da mesma conta da aba Hunts: bônus, insígnias e ritmo medidos na conta escolhida
    const boost = boostOf(i);
    for (const g of [r.coringa, r.farm]) if (g) {
      const ids = g.moves.map(m => m.id), sim = await sky.sim({ ...mon, nature: g.nature, moves: ids }, { regions: pf.regions });
      const cal = SkyFarm.calibrate(sim.rows, S.store.sessions[i], { name: sim.mon.name, lv: pf.lv, dex: pf.dex, moves: ids });
      g.hunts = SkyFarm.recommend(SkyFarm.withPace(sim.rows, cal.pace), { ...recOpts(i, sim.rows), monLv: pf.lv, metric: 'trainer', maxRisk: 'moderado', regions: pf.regions, badges: o.badges, passes: o.passes, trainerLv: o.trainerLv, boost, limit: 5 });
    }
    if (seq !== pfSeq) return;
    pfOut = Object.assign(r, { boost, known: boostKnown(i), acc: i, simRegs: o.sim, own }); drawPerfect(); drawBest();
  } catch (e) { if (seq === pfSeq) { $('#pfMore').innerHTML = ''; $('#pfOut').innerHTML = `<p class="muted">${esc(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))}</p>`; } }
}

// ---------- melhores do jogo ----------
const scenOf = lv => { const c = window.GUIA_DATA?.calc?.cenarios || []; return c[lv < 125 ? 0 : lv < 250 ? 1 : lv < 400 ? 2 : 3] || c[0]; };
const GOALS = { pvp: ['PvP', 'red'], farm: ['Farm', 'teal'], coringa: ['Coringa', 'roxo'] };
let bestN = 5;
function bestList(goal) {
  if (goal === 'pvp') return (window.GUIA_DATA?.calc?.pvp?.list || []).map(x => ({ ...x, v: x.win, s: x.win + '%' }));
  const sc = scenOf(pf.lv); if (!sc) return [];
  const k = goal === 'farm' ? 'score' : 'power', l = sc.list.filter(x => x.final && !x.lend && x[k] > 0).sort((a, b) => b[k] - a[k]), top = l[0]?.[k] || 1;
  return l.map(x => ({ ...x, v: x[k] / top * 100, s: nf(x[k] / top * 100, goal === 'farm' ? 1 : 0) }));
}
function drawBest() {
  const sc = scenOf(pf.lv), head = { pvp: ['Melhores no PvP', 'duelos ganhos · nível 100'], farm: ['Melhores no Farm', 'nota de XP/h · ' + (sc?.label || '')], coringa: ['Melhores Coringas', 'força geral · nível ' + (sc?.lv || '')] };
  $('#pfBest').innerHTML = ['pvp', 'farm', 'coringa'].map(g => `<div class="panel"><div class="barra ${GOALS[g][1]}">${head[g][0]}<small>${esc(head[g][1])}</small></div>${bestList(g).slice(0, bestN).map((x, k) => `<button class="brow ${x.dex === pf.dex ? 'me' : ''}" data-dex="${x.dex}" data-g="${g}"><span class="n">${k + 1}</span>${monImg(x.dex)}<span class="nm"><b>${esc(x.name)}</b><span>${x.types.map(typeTag).join('')}</span></span><span class="v">${x.s}</span></button>`).join('') || '<p class="muted">Lista ainda não calculada.</p>'}</div>`).join('') + `<button class="ghost more" id="bestMore">${bestN > 5 ? 'Mostrar só os 5 primeiros' : 'Ver os 20 primeiros de cada lista'}</button>`;
  $$('#pfBest .brow').forEach(b => b.onclick = () => { Object.assign(pf, { dex: +b.dataset.dex, goal: b.dataset.g, nature: -1, mine: null, ivs: [22, 22, 22, 22, 22, 22] }); pfQ = ''; pfType = ''; pfSave(); calcView('todos'); $('#main').scrollTop = 0; });
  $('#bestMore').onclick = () => { bestN = bestN > 5 ? 5 : 20; drawBest(); };
}
// posição do Pokémon em cada lista
function placeOf(goal, r) {
  if (goal === 'pvp') { const w = r.pvp ? r.pvp.win : null; return [w === null ? 'sem golpes' : `ganha ${w}%${r.own?.shiny ? ' (shiny ×1,5)' : ' dos duelos'}`, w || 0]; }
  const sc = scenOf(pf.lv), x = sc?.list.find(z => z.dex === r.mon.dex), k = goal === 'farm' ? 'score' : 'power', l = bestList(goal), pos = l.findIndex(z => z.dex === r.mon.dex);
  if (pos >= 0) return [`${pos + 1}º de ${l.length}`, l[pos].v];
  const top = Math.max(1, ...sc?.list.filter(z => z.final && !z.lend).map(z => z[k]) || [1]);
  return [x?.lend ? 'lendário' : 'ainda evolui', Math.min(100, (x?.[k] || 0) / top * 100)];
}

// contra que tipos o conjunto bate forte e onde fica fraco (tabela de tipos do jogo)
function coverage(moves) {
  const best = t => Math.max(...moves.map(m => eff(m.type, t)));
  const real = TYPES.filter(t => t !== 'crystal');
  return { good: real.filter(t => best(t) >= 2), bad: real.filter(t => best(t) < 1) };
}

function drawPerfect() {
  const r = pfOut, box = $('#pfOut'), more = $('#pfMore'); if (!r || !box) return;
  if (!GOALS[pf.goal]) pf.goal = 'coringa';
  const g = r[pf.goal], m = r.mon, my = { dex: m.dex, shiny: !!r.own?.shiny, ivs: pf.ivs }, best = (r.farm || r.coringa)?.hunts?.[0];
  const mvH = x => `<div class="mvb" style="--c:${TYPE_COLOR[x.type] || '#777'}"><b>${esc(x.name)}</b><span>${typeTag(x.type)}Poder ${x.power}${x.area ? ' · área' : ''}</span></div>`;
  const bars = [['farm', 'Farm'], ['coringa', 'Coringa'], ['pvp', 'PvP']].map(([k, l]) => { const [t, v] = placeOf(k, r); return `<div class="rk-b"><div><b>${l}</b><span>${t}</span></div><div class="track"><i class="${GOALS[k][1]}" style="width:${Math.max(2, v).toFixed(0)}%"></i></div></div>`; }).join('');
  const xp = best ? `<div class="xpbox"><span>XP/h ${r.known ? `com o bônus da Conta ${r.acc + 1} (×${nf(r.boost, 2)})` : 'sem bônus'}</span><b>≈ ${big(best.xpEff)}/h</b><span>${esc(best.name)}${r.known ? ` · sem bônus: ${big(best.xpEff / r.boost)}` : '. O bônus é medido depois de uma caça de 10 min'}</span></div>` : '<div class="xpbox no"><span>Nenhuma caçada segura neste nível com essas regiões e insígnias.</span></div>';
  const extra = !g ? '' : pf.goal === 'pvp' ? (g.fears.length ? ` · Cuidado com <b>${esc(g.fears.join(', '))}</b>` : '') : pf.goal === 'farm' ? '' : (r.pvp && r.pvp.fears.length ? ` · No PvP, cuidado com <b>${esc(r.pvp.fears.slice(0, 3).join(', '))}</b>` : '');
  box.innerHTML = `<div class="pf-hero">${monFrame(my)}<div class="pf-mid"><div class="pf-ttl"><h2>${esc(m.name)}</h2>${my.shiny ? '<i class="shy">★ Shiny</i>' : ''}${typeChips(m.types)}<span class="lv">Nv. ${m.lv}</span></div>
      <div class="gtabs pf-goal">${[['coringa', 'Coringa'], ['farm', 'Farm'], ['pvp', 'PvP']].map(([k, l]) => `<button data-g="${k}" class="${pf.goal === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${g ? `<div class="mvs">${g.moves.map(mvH).join('')}</div><p class="pf-nl">Natureza boa: <b>${NAT[g.natures[0].nat]}</b> <span class="muted">${natInfo(g.natures[0].nat)}</span>${extra}</p>` : `<div class="hero-empty">${r.pool ? 'Nenhuma caçada segura nessas regiões com esse Pokémon neste nível. Suba o nível ou escolha outras regiões.' : `${esc(m.name)} não tem golpe de ataque que sirva com essas opções. Ligue TM, Sinnoh ou Ovo em Todos os Pokémon.`}</div>`}</div>
    <div class="pf-side">${bars}${xp}</div></div>`;
  $$('#pfOut .pf-goal button').forEach(b => b.onclick = () => { pf.goal = b.dataset.g; pfSave(); drawPerfect(); });
  if (!g) { more.innerHTML = ''; return; }
  const about = pf.goal === 'coringa' ? 'Os 4 golpes que mais rendem contra <b>todos os tipos</b> do jogo, contra um alvo e contra bando.' : pf.goal === 'farm' ? `Os 4 golpes que dão mais XP nas melhores caçadas de <b>${esc(pf.regions.map(x => REGION_PT[x] || x).join(', '))}</b>, com dano por abate de até 50% do HP.` : `Os 4 golpes que mais ganham duelos de 1 contra 1 no nível 100, contra os ${g.foes} mais fortes do PvP. Sem lendários. Não conta cura, sono nem esquiva.${r.own?.shiny ? ' <b>Seu Pokémon é shiny: no jogo ele tem 1,5× os atributos, e aqui os adversários são comuns.</b>' : ''}`;
  const c = coverage(g.moves), nat = g.natures.find(x => x.nat === g.nature);
  const mv = x => `<div class="pf-mv" style="--c:${TYPE_COLOR[x.type] || '#aaa'}">
      <div class="h"><b>${esc(x.name)}</b>${typeTag(x.type)}</div>
      <div class="d">Poder ${x.power} · ${x.cat === 'physical' ? 'físico' : 'especial'} · recarga ${nf(x.cd, x.cd % 1 ? 1 : 0)} s</div>
      <div class="tg"><span class="src-${x.src.k}" title="${SRC_TIP[x.src.k]}">${esc(SRC_TXT(x.src))}</span>${x.area ? '<span class="ar">Área</span>' : ''}</div>
      ${x.swap ? `<div class="sw">Não tem? Use <b>${esc(x.swap.name)}</b> <span class="muted">${SRC_TXT(x.swap.src)} · −${nf(x.swap.loss, 1)}%</span></div>` : ''}
      ${x.alts && x.alts.length ? `<details><summary>Outras trocas</summary>${x.alts.map(a => `<div>${esc(a.name)} ${typeTag(a.type)} <span class="muted">${SRC_TXT(a.src)} · −${nf(a.loss, 1)}%</span></div>`).join('')}</details>` : ''}</div>`;
  const top = g.natures.slice(0, 5), sameTop = pf.nature >= 0 ? `Sua natureza: <b>${NAT[pf.nature]}</b>. ` : '';
  more.innerHTML = `<div class="barra ${GOALS[pf.goal][1]}">Moveset ${GOALS[pf.goal][0]} completo<small>Nv. ${m.lv}</small></div><p class="fine">${about}</p>
    <div class="pf-moves">${g.moves.map(mv).join('')}</div>
    ${g.mine ? `<div class="pf-mine"><b>Seus golpes hoje rendem ${Math.min(100, g.mine.pct)}% desse conjunto</b> contra todos os tipos.<span class="muted"> ${esc(g.mine.moves.join(', '))}</span></div>` : ''}
    <div class="pf-two">
      <div><div class="pf-lbl">Bate forte em</div><div class="pf-ty">${c.good.map(typeTag).join('') || '<span class="muted">nenhum tipo</span>'}</div>
        <div class="pf-lbl">Rende pouco contra</div><div class="pf-ty">${c.bad.map(typeTag).join('') || '<span class="muted">nada: cobre todos os tipos</span>'}</div>
        <div class="pf-lbl">Atributos com ${NAT[g.nature]}</div><div class="pf-st">${STAT_KEYS.map(([k, l]) => `<span><i>${l}</i><b>${nf(g.stats[k])}</b></span>`).join('')}</div></div>
      <div><div class="pf-lbl">Natureza</div>
        <div class="pf-nat"><b>${NAT[top[0].nat]}</b> ${natInfo(top[0].nat)}</div>
        <p class="fine">${sameTop}${nat && pf.nature >= 0 && nat.nat !== top[0].nat && top[0].gain > 0 ? `${NAT[top[0].nat]} renderia +${nf(top[0].gain, 1)}%.` : pf.nature >= 0 ? 'É a melhor ou empata com ela.' : ''}</p>
        <table class="tbl mini"><tbody>${top.map((n, k) => `<tr class="${n.nat === g.nature ? 'top' : ''}"><td class="rk">${k + 1}</td><td><b>${NAT[n.nat]}</b> <span class="sub">${natInfo(n.nat)}</span></td><td class="n">${n.gain >= 0 ? '+' : ''}${nf(n.gain, 1)}%</td></tr>`).join('')}</tbody></table>
        <details><summary>Ver as 25 naturezas</summary><div class="nat-grid">${g.natures.map(n => `<div class="nat ${n.gain < 0 ? 'neg' : ''}"><b>${NAT[n.nat]}</b><span>${natInfo(n.nat)} · ${n.gain >= 0 ? '+' : ''}${nf(n.gain, 1)}%</span></div>`).join('')}</div></details>
        <p class="fine">Ganho em relação a ${pf.nature >= 0 ? NAT[pf.nature] : 'uma natureza neutra'}${pf.goal === 'coringa' ? ', somando dano e resistência' : pf.goal === 'farm' ? ', em XP/h descontando o dano que ele leva' : ', em duelos ganhos e folga nos duelos'}.</p></div>
    </div>
    ${pf.goal === 'pvp' ? `<div class="pf-two"><div><div class="pf-lbl">Ganha com mais folga de</div><p>${esc(g.beats.join(', ')) || '—'}</p></div><div><div class="pf-lbl">Perde feio para</div><p>${esc(g.fears.join(', ')) || 'ninguém entre os mais fortes'}</p></div></div>` : `<div class="pf-lbl">Melhores caçadas com esse conjunto</div>
    ${g.hunts && g.hunts.length ? `<table class="tbl"><thead><tr><th>Caçada</th><th class="n">Nível</th><th class="n">Abates/h</th><th class="n">Dano/abate</th><th class="n">XP/h</th></tr></thead><tbody>${g.hunts.map((h, k) => `<tr class="${k ? '' : 'top'}"><td class="name">${esc(h.name)}<span class="sub">${REGION_PT[h.region] || h.region}${h.area ? ' · golpe em área' : ''}</span></td><td class="n">${h.lv}</td><td class="n">${nf(h.kph)}</td><td class="n">${nf(h.hurt * 100)}%</td><td class="n"><b>${big(h.xpEff)}</b></td></tr>`).join('')}</tbody></table><p class="fine">XP do treinador por hora ${r.known ? `com o bônus medido na Conta ${r.acc + 1} (×${nf(r.boost, 2)})` : 'sem bônus'} e as insígnias dela.${r.simRegs.length ? ` ${esc(r.simRegs.map(x => REGION_PT[x] || x).join(', '))}: simulação com tudo liberado.` : ''}</p>` : '<p class="muted">Nenhuma caçada segura nessas regiões neste nível.</p>'}`}
    <div class="row pf-act"><button class="cta" id="pfToHunt">Usar nas Hunts</button><button class="ghost" id="pfToDuel">Comparar com outro</button></div>
    <p class="fine">É uma estimativa com as fórmulas do jogo. Só entram golpes de ataque: cura, status e golpes que fazem o Pokémon desmaiar ficam de fora. Hunts mostra todas as caçadas, com as suas insígnias.</p>`;
  const asMon = () => ({ dex: pf.dex, lv: pf.lv, ivs: [...pf.ivs], nature: g.nature, shiny: !!r.own?.shiny, moves: g.moves.map(x => x.id) });
  $('#pfToHunt').onclick = () => { sel.hunts = r.acc; accSegs(); const p = profile(sel.hunts); p.mon = asMon(); p.source = 'manual'; hov[sel.hunts].regions = true; p.regions = [...pf.regions]; huntView = 'rank'; save('profile'); go('hunts'); };
  $('#pfToDuel').onclick = () => { calc.A = asMon(); localStorage.setItem('sky-calc', JSON.stringify(calc)); renderCalc(); calcView('duelo'); };
}
