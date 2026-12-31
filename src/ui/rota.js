'use strict';
/* global sky, SkyFarm, S, $, $$, sel, tab, hov, esc, nf, big, dur, norm, species, profile, myMons, leadMon, toMon, recOpts, ensureBoost, boostKnown, monThumb, monImg, REGION_PT, huntSync */
// Hunts → Simular uma rota: a pessoa escolhe a rota e o Pokémon dela; o app diz o XP por hora e se é seguro.
let huntMode = 'rank', rotaSeq = 0;
const rotaSel = {};
const rotaOf = i => rotaSel[i] || (rotaSel[i] = { mon: null, hunt: null, reg: '', q: '', key: '' });
const rotaHunts = () => Object.entries(S.catalog?.huntNames || {}).filter(([, h]) => h.sim).map(([id, h]) => ({ id, ...h }));
const rotaMon = (i, key) => key === 'form' ? { ...profile(i).mon, where: 'form', key } : myMons(i).find(m => m.key === key);
const VEREDITO = [
  ['SEGURA', 'Pode deixar farmando.'],
  ['CUIDADO', 'Dá para farmar, mas leve poções e acompanhe o começo.'],
  ['ARRISCADA', 'Ele deve desmaiar de vez em quando, e aí a caça para.'],
  ['NÃO AGUENTA', 'Escolha outra rota ou outro Pokémon.'],
];

function setHuntMode(v) {
  huntMode = v;
  $$('#hMode button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $('#huntCols').hidden = v !== 'rank'; $('#rotaBox').hidden = v !== 'rota';
  renderRota();
}
$$('#hMode button').forEach(b => b.onclick = () => setHuntMode(b.dataset.v));

function renderRota() {
  if (huntMode !== 'rota' || !S.store) return;
  const i = sel.hunts, r = rotaOf(i), owned = myMons(i), all = rotaHunts(), p = profile(i);
  if (!r.mon || !rotaMon(i, r.mon)) r.mon = leadMon(i)?.key || 'form';
  if (!all.some(h => h.id === r.hunt)) r.hunt = all.find(h => h.id === S.accounts[i]?.hunt?.id)?.id || null;
  const lbl = m => `${esc(species(m.dex)?.name || '#' + m.dex)} Nv. ${m.lv}${m.shiny ? ' ✦' : ''}`;
  const grp = (n, l) => l.length ? `<optgroup label="${n} (${l.length})">${l.map(m => `<option value="${esc(m.key)}">${lbl(m)}</option>`).join('')}</optgroup>` : '';
  $('#rMon').innerHTML = grp('Time', owned.filter(m => m.where === 'time')) + grp('PC', owned.filter(m => m.where === 'pc')) + `<option value="form">Simulado: ${lbl(p.mon)}</option>`;
  $('#rMon').value = r.mon;
  $('#rReg').innerHTML = '<option value="">Todas as regiões</option>' + [...new Set(all.map(h => h.region))].map(x => `<option value="${x}">${REGION_PT[x] || x}</option>`).join('');
  $('#rReg').value = r.reg;
  if (document.activeElement !== $('#rFind')) $('#rFind').value = r.q;
  rotaList();
  const m = rotaMon(i, r.mon), key = JSON.stringify([i, r.hunt, toMon(m), p.trainerLv, p.badges, p.regions, S.engine.ready, S.engine.status, S.engine.error]);
  if (key !== r.key || !$('#rOut').children.length || $('#rOut').dataset.acc !== String(i)) { r.key = key; calcRota(); }
}
function rotaList() {
  const r = rotaOf(sel.hunts), q = norm(r.q), all = rotaHunts();
  const list = all.filter(h => (!r.reg || h.region === r.reg) && (!q || norm(h.name).includes(q) || (h.wild || []).some(d => norm(species(d)?.name).includes(q)))).sort((a, b) => a.lv - b.lv);
  $('#rList').innerHTML = list.map(h => `<button data-id="${esc(h.id)}" class="${h.id === r.hunt ? 'on' : ''}">${monImg(h.dex)}<span><b>${esc(h.name)}</b><i>Nv ${h.lv} · ${REGION_PT[h.region] || h.region}</i></span></button>`).join('')
    || `<p class="fine" style="padding:8px">${all.length ? 'Nenhuma rota com esse nome.' : S.engine.error ? 'Motor indisponível. Confira o diagnóstico ao lado.' : 'As rotas aparecem quando o motor de cálculo terminar de carregar.'}</p>`;
}
$('#rList').onclick = e => { const b = e.target.closest('button'); if (!b) return; rotaOf(sel.hunts).hunt = b.dataset.id; $$('#rList button').forEach(x => x.classList.toggle('on', x === b)); renderRotaKeep(); };
$('#rMon').onchange = e => { rotaOf(sel.hunts).mon = e.target.value; e.target.blur(); renderRotaKeep(); };
$('#rReg').onchange = e => { rotaOf(sel.hunts).reg = e.target.value; e.target.blur(); rotaList(); };
$('#rFind').oninput = e => { rotaOf(sel.hunts).q = e.target.value; rotaList(); };
// refaz a conta sem perder a posição da lista
function renderRotaKeep() { const l = $('#rList'), y = l.scrollTop; renderRota(); l.scrollTop = y; }

// Conta de um Pokémon numa rota, sem os filtros de acesso (o que falta para entrar é mostrado à parte)
function rotaEval(i, m, res, id, fullRanking = false) {
  const p = profile(i), ss = S.store.sessions[i] || [], name = res.mon.name;
  const cal = SkyFarm.calibrate(res.rows, ss, { name, lv: m.lv, dex: m.dex, moves: res.mon.moves.map(x => x.id) }, p.trainerLv);
  const rows = SkyFarm.withPace(res.rows, cal.pace), row = rows.find(r => r.id === id); if (!row) return null;
  const o = recOpts(i, rows, { monLv: m.lv, limit: 1, metric: 'trainer', share: cal.share, ...(cal.boost && !hov[i].boost ? {boost:cal.boost} : {}), proven: SkyFarm.provenIn(ss, res.rows, name, m.lv) });
  const free = [{ ...row, gate: 0, badge: -1, pass: false }], open = { ...o, regions: null, maxRisk: 'inviavel' };
  const hit = SkyFarm.recommend(free, open)[0] || { ...row, xpEff: 0, safe: SkyFarm.safety(row, m.lv), uptime: 0 };
  const seen = SkyFarm.aggregate(SkyFarm.sameMon(ss, name, m.lv).filter(s => s.huntId === id), 'xpTrainer')[0];
  return { row, hit, xp: hit.xpEff, mon: SkyFarm.recommend(free, { ...open, metric: 'mon' })[0]?.xpEff || 0, best: fullRanking ? SkyFarm.recommend(rows, o)[0] : null, fullRanking, cal, badges: o.badges, seen };
}
function rotaFalta(i, m, e) {
  const p = profile(i), r = e.row, out = [], reg = REGION_PT[r.region] || r.region;
  if (p.trainerLv < (r.gate || 0)) out.push(`treinador nível ${r.gate} (você está no ${p.trainerLv})`);
  if (r.pass && r.region !== 'kanto' && !p.regions.includes(r.region)) out.push(`passe de ${reg}`);
  if (r.badge > (e.badges[r.region] ?? 8)) out.push(`${r.badge} insígnias de ${reg} (você tem ${e.badges[r.region] ?? 0})`);
  if (m.lv > p.trainerLv) out.push(`treinador no nível do Pokémon ou acima (${m.lv})`);
  return out;
}
async function calcRota() {
  const i = sel.hunts, r = rotaOf(i), m = rotaMon(i, r.mon), id = r.hunt, seq = ++rotaSeq, box = $('#rOut'), p = profile(i);
  const say = t => { box.innerHTML = `<div class="hero"><div class="hero-empty">${esc(t)}</div></div>`; box.dataset.acc = i; $('#rMine').innerHTML = ''; };
  if (!S.engine.ready) {engineUnavailable(box);box.dataset.acc=i;$('#rMine').innerHTML='';return;}
  if (!id) return say('Escolha uma rota na lista ao lado.');
  let displayed=false;
  try {
    if(!m) return say('Escolha o Pokémon novamente.');
    // A rota selecionada é independente do ranking global e dos demais Pokémon.
    say('Calculando a rota selecionada…');
    const mon = toMon(m), selected = await sky.sim(mon, {only:[id]});
    if (seq !== rotaSeq) return;
    const draw=(res,fullRanking)=>{
    const e = rotaEval(i, m, res, id, fullRanking); if (!e) return null;
    const { row, hit, best } = e, s = hit.safe, v = VEREDITO[s.idx], falta = rotaFalta(i, m, e), h = S.catalog.huntNames[id];
    const next = SkyFarm.xpToLevel(S.curve, p.trainerLv, p.pct, p.trainerLv + 1), slow = row.pack >= 4 && row.raw > .6 && !e.cal.paceN;
    const plus = best && e.xp > 0 ? (best.xpEff / e.xp - 1) * 100 : null;
    const why = s.idx || !(row.kph > 0) ? s.why : [
      s.proven ? `Você já farmou ${dur(s.proven.min / 60)} aqui com ele, no ritmo esperado.` : `Tem ${nf(s.gap)} níveis de folga sobre o selvagem mais forte.`,
      `Perde cerca de ${nf(row.hurt * 100)}% da vida por abate.`];
    box.dataset.acc = i;
    box.innerHTML = `<div class="hero rt-hero">
      <div class="k">${esc(res.mon.name)} Nv. ${m.lv} · ${esc(res.mon.moves.map(x => x.name).join(', '))}</div>
      <div class="t">${monImg(h.dex)}${esc(row.name)}</div>
      <div class="s">${REGION_PT[row.region] || row.region} · selvagens até o nível ${row.top} · ${row.pack >= 4 ? `bando de ${row.pack}` : 'poucos por vez'}${row.area ? ' · golpe em área' : ''}</div>
      <div class="kpis"><div class="kpi"><b>${big(e.xp)}</b><span>XP treinador/h</span></div><div class="kpi"><b>${big(e.mon)}</b><span>XP do Pokémon/h</span></div><div class="kpi"><b>${nf(row.kph)}</b><span>abates/h</span></div>
        ${e.xp > 0 ? `<div class="kpi"><b>${dur(next / e.xp)}</b><span>até o nível ${p.trainerLv + 1}</span></div>` : ''}${e.seen ? `<div class="kpi"><b>${big(e.seen.rate)}</b><span>sua média medida</span></div>` : ''}</div></div>
      <div class="rt-v v${s.idx}"><b>${v[0]}</b><div><strong>${v[1]}</strong><ul>${why.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></div>
      ${falta.length ? `<div class="rt-v v2"><b>FALTA</b><div><strong>Você ainda não pode farmar aqui. Precisa de:</strong><ul>${falta.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></div>` : ''}
      <div class="panel rt-tip">${!e.fullRanking ? 'Simulação da rota selecionada concluída. Ranking complementar em análise ou indisponível.' : !best ? 'Nenhuma rota liberada para você fica dentro do risco aceito com esse Pokémon.' : best.id === id ? 'Essa já é a melhor rota para ele entre as que você pode entrar.' : plus !== null && plus < 3 ? 'Está entre as melhores para ele: trocar de rota quase não muda.' : `Para ele, rende mais em <b>${esc(best.name)}</b>: ${big(best.xpEff)}/h${plus !== null ? ` (+${nf(plus)}%)` : ''}. <button class="ghost sm" id="rBest">Ver essa rota</button>`}
        <p class="fine">${boostKnown(i) ? 'Já conta o bônus de XP medido na sua última caça.' : 'Sem o seu bônus de XP: ele é medido sozinho depois de uma caça de 10 minutos.'}${e.cal.share < 1 ? ' XP do Pokémon já dividido pelo Exp. Share.' : ''}${slow ? ' Ele demora um pouco para derrubar os selvagens daqui, então o ritmo real pode variar mais.' : ''}</p></div>`;
    if ($('#rBest')) $('#rBest').onclick = () => { Object.assign(r, { hunt: best.id, q: '', reg: '' }); $('#rFind').value = ''; renderRota(); $('#rList .on')?.scrollIntoView({ block: 'center' }); };
    return e;
    };
    let e=draw(selected,false);if(!e)return say('Essa rota não entra na conta.');displayed=true;
    try { const all=await sky.sim(mon, {}); if(seq!==rotaSeq)return; if(all.rows.some(x=>x.id===id)){e=draw(all,true)||e;} } catch(err){ console.warn('Ranking complementar indisponível:',err.message); }
    if(seq!==rotaSeq)return;
    // os outros Pokémon da conta nesta mesma rota
    const out = [{ m, e }]; let skipped=0;
    for (const x of myMons(i).filter(x => x.key !== m.key && x.lv <= p.trainerLv).slice(0, 40)) {
      try { const q = await sky.sim(toMon(x), { only: [id] }); if (seq !== rotaSeq) return;
      const y = rotaEval(i, x, q, id); if (y) out.push({ m: x, e: y }); } catch(err){if(seq!==rotaSeq)return;skipped++;console.warn('Pokémon não simulado:',err.message);}
    }
    out.sort((a, b) => (a.e.hit.safe.idx > 1) - (b.e.hit.safe.idx > 1) || Math.round(b.e.xp / 1000) - Math.round(a.e.xp / 1000) || a.e.row.hurt - b.e.row.hurt);
    $('#rMine').innerHTML = out.length < 2 ? '' : `<h2>Seus Pokémon nesta rota</h2><div class="table-wrap"><table class="tbl"><thead><tr><th>Pokémon</th><th>Segurança</th><th class="n">Abates/h</th><th class="n">XP treinador/h</th></tr></thead><tbody>${out.slice(0, 8).map(o => `<tr class="lnk ${o.m.key === m.key ? 'top' : ''}" data-k="${esc(o.m.key)}"><td class="name">${monThumb(o.m)}${esc(species(o.m.dex)?.name || '#' + o.m.dex)} Nv. ${o.m.lv}</td><td><span class="risk ${o.e.hit.safe.risk.key}">${VEREDITO[o.e.hit.safe.idx][0]}</span></td><td class="n">${nf(o.e.row.kph)}</td><td class="n"><b>${big(o.e.xp)}</b></td></tr>`).join('')}</tbody></table></div>`;
    if(skipped) $('#rMine').insertAdjacentHTML('beforeend', '<p class="fine">'+skipped+' Pokémon da comparação não puderam ser simulados. O resultado da rota selecionada foi mantido.</p>');
    $$('#rMine tr.lnk').forEach(tr => tr.onclick = () => { r.mon = tr.dataset.k; renderRotaKeep(); });
  } catch (err) { if (seq === rotaSeq) { if(displayed){$('#rMine').innerHTML='<p class="fine">Comparação complementar indisponível. A simulação acima foi mantida.</p>';return;} say(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); const b=document.createElement('button');b.className='ghost sm';b.textContent='Tentar novamente';b.onclick=()=>{r.key='';renderRota();};box.append(b); } }
}
