'use strict';
// Autoteste de ponta a ponta: `electron . --selftest`. Usa uma pasta de dados temporária.
const fs = require('node:fs'), path = require('node:path');
const { BrowserWindow } = require('electron');

const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 60000, step = 250) { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await wait(step); } return null; }

async function run(ctx) {
  const out = path.join(process.cwd(), 'test-output');
  fs.mkdirSync(out, { recursive: true });
  const results = [];
  const check = (name, ok, info) => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? 'PASSOU' : 'FALHOU'}  ${name}${info !== undefined ? '  ' + JSON.stringify(info) : ''}`); };
  const ui = js => ctx.win().webContents.executeJavaScript(js, true);
  const shot = async (name) => {
    // a captura de tela falha às vezes se a janela não está desenhada; tenta de novo e não derruba o teste
    for (let k = 0; k < 4; k++) { try { const img = await ctx.win().webContents.capturePage(); fs.writeFileSync(path.join(out, name + '.png'), img.toPNG()); return; } catch (e) { ctx.win().showInactive(); await wait(500); } }
    console.log('aviso: sem captura de ' + name);
  };
  const win = ctx.win();
  win.setSize(1480, 920); win.showInactive?.();
  try {
    check('interface carregou', await until(() => ui('window.__skyReady === true'), 20000));

    // 1. Motor com as funções do jogo
    const eng = await until(() => { const e = ctx.engine(); return (e.ready || e.status === 'erro') && e; }, 90000);
    check('motor de cálculo pronto', eng && eng.ready, eng && (eng.error || eng.version));
    if (eng && eng.ready) { await wait(500); check('motor descansa: página inicial desmontada e contas ainda respondem', (await ctx.engineCall('validate')).ok && await BrowserWindow.getAllWindows().find(w => w !== win).webContents.executeJavaScript('document.body.childElementCount === 0')); }
    if (eng && eng.ready) {
      check('motor confere com a referência (Blastoise 133 no Magcargo, conta do jogo)', eng.check && eng.check.ok, eng.check);
      const blast = await ctx.engineCall('sim', { dex: 9, lv: 133, ivs: [22, 22, 22, 22, 22, 22], nature: 0, moves: [57, 240, 130, 56] }, { regions: ['kanto', 'johto'] });
      const mag = blast.rows.find(r => r.id === 'johto-magcargo');
      check('simulação cobre Kanto e Johto', blast.rows.length > 100, blast.rows.length);
      check('XP/h do Magcargo ≈ 3,54 mi para Blastoise 133 (ritmo medido, abaixo dos 4,0 mi de antes)', mag && Math.abs(mag.xph - 3543210) < 60000, mag && Math.round(mag.xph));
      const tyr = await ctx.engineCall('sim', { dex: 248, lv: 133, ivs: [22, 22, 22, 22, 22, 22], nature: 0, moves: [184, 242, 89, 63] }, { regions: ['johto'] });
      const mt = tyr.rows.find(r => r.id === 'johto-magcargo');
      check('Tyranitar 133 no Magcargo: ritmo entre a conta do jogo e o teto medido', mt && mt.kph > 3600 / mt.ttkGame && mt.kph < 2464 && mt.raw > .35, mt && [Math.round(3600 / mt.ttkGame), Math.round(mt.kph)]);
      const F = require('./lib/farm'), row = (o) => ({ id: 'x', kph: 2000, hurt: .1, top: 100, lv: 95, pack: 6, ttkGame: 2.6, ...o });
      check('segurança: folga de nível, dano, tempo e caça já feita', F.safety(row({}), 130).idx === 0 && F.safety(row({}), 113).idx === 1 && F.safety(row({}), 113, { min: 600 }).idx === 0 && F.safety(row({ pack: 2 }), 101).idx === 0 && F.safety(row({ hurt: .4 }), 130).idx === 1 && F.safety(row({ hurt: 1 }), 130, { min: 600 }).idx === 3 && F.safety(row({ ttkGame: 20 }), 130).idx === 2 && F.safety(row({ kph: 0 }), 130).idx === 3);
      const ses = [{ auto: true, huntId: 'x', mon: 'Alakazam Nv. 110', minutes: 60, kills: 2000, deaths: 0 }];
      check('segurança: só vale como prova caça de 30 min ou mais no ritmo esperado', F.provenIn(ses, [row({})], 'Alakazam', 113).has('x') && !F.provenIn([{ ...ses[0], kills: 900 }], [row({})], 'Alakazam', 113).has('x') && !F.provenIn([{ ...ses[0], minutes: 10, kills: 340 }], [row({})], 'Alakazam', 113).has('x'));
      const st = await ctx.engineCall('stats', { dex: 9, lv: 133, ivs: [22, 22, 22, 22, 22, 22], nature: 0 });
      check('atributos do jogo (Blastoise 133 HP 382)', st.stats.hp === 382, st.stats);
      check('catálogo de espécies e golpes', eng && ctx.engine().catalog && ctx.engine().catalog.species.length > 300 && ctx.engine().catalog.moves.length > 300, ctx.engine().catalog && [ctx.engine().catalog.species.length, ctx.engine().catalog.moves.length]);
    }

    // 2. Leitura passiva: time, treinador e radar com mensagens sintéticas no formato do jogo
    ctx.store.get().watch.push({ dex: 248, shinyOnly: true, maxPrice: 900000, on: true });
    ctx.processFrame(1, JSON.stringify({ t: 'welcome', me: { name: 'Teste', trainer: { lv: 164, xp: 5000 }, party: [{ uid: 'u1', dex: 9, lv: 133, shiny: false, ivs: [20, 21, 22, 23, 24, 25], nature: 3, moves: [57, 56] }], box: [{ uid: 'u2', dex: 248, lv: 120, ivs: [31, 31, 31, 31, 31, 31], nature: 3 }, { uid: 'u3', dex: 6, lv: 90 }] } }));
    check('PC inteiro detectado (2 no PC)', ctx.accounts[1].col && ctx.accounts[1].col.box.length === 2, ctx.accounts[1].col && ctx.accounts[1].col.box.map(m => m.dex));
    check('time detectado nas mensagens', ctx.accounts[1].team && ctx.accounts[1].team[0].dex === 9, ctx.accounts[1].team);
    check('nível do treinador detectado', ctx.accounts[1].trainer && ctx.accounts[1].trainer.lv === 164);
    ctx.processFrame(1, JSON.stringify([{ t: 'market', list: [{ id: 'a1', seller: 'X', price: 800000, mon: { dex: 248, lv: 60, shiny: true, ivs: [31, 31, 31, 31, 31, 31] } }, { id: 'a2', seller: 'Y', price: 950000, mon: { dex: 248, lv: 60, shiny: true } }, { id: 'a3', seller: 'Z', price: 10, mon: { dex: 248, lv: 60, shiny: false } }] }]));
    const hits = ctx.store.get().feed.filter(f => f.kind === 'radar');
    check('radar avisa só o anúncio que bate (shiny e até ₽900 mil)', hits.length === 1 && hits[0].listing.id === 'a1', hits.map(h => h.text));
    ctx.processFrame(1, JSON.stringify({ t: 'market', list: [{ id: 'a1', seller: 'X', price: 800000, mon: { dex: 248, lv: 60, shiny: true } }] }));
    check('radar não repete o mesmo anúncio', ctx.store.get().feed.filter(f => f.kind === 'radar').length === 1);

    // 2a0. Mercado RMT: lista com filtros (Pokémon e itens)
    ctx.processFrame(1, JSON.stringify({ t: 'market', list: [{ id: 'g1', seller: 'Gil', price: 0, gems: 50, mon: { dex: 6, lv: 80, shiny: true } }], items: [{ id: 'it1', item: 'ultra-ball', n: 30, seller: 'Duda', price: 900 }] }));
    await wait(900); await ui("__sky.go('radar')"); await wait(300);
    const rmt = () => ui("document.querySelector('#mTbl').innerText");
    const rmtAll = await rmt();
    check('RMT: mostra os anúncios lidos (4 Pokémon)', await ui("document.querySelectorAll('#mTbl tbody tr').length") === 4, rmtAll);
    await ui("document.querySelector('#mCur [data-v=gems]').click()");
    check('RMT: filtro só gemas', await ui("document.querySelectorAll('#mTbl tbody tr').length") === 1 && /Gil/.test(await rmt()), await rmt());
    await ui("document.querySelector('#mClear').click(); document.querySelector('#mPrice').value = '900000'; document.querySelector('#mPrice').oninput({ target: document.querySelector('#mPrice') }); document.querySelector('#mShiny').click()");
    check('RMT: shiny até ₽900 mil deixa só um', await ui("document.querySelectorAll('#mTbl tbody tr').length") === 1 && /800/.test(await rmt()), await rmt());
    await ui("document.querySelector('#mClear').click(); document.querySelector('#mKind [data-v=item]').click()");
    check('RMT: aba de itens', /Ultra Ball/.test(await rmt()) && /Duda/.test(await rmt()), await rmt());
    await ui("document.querySelector('#mKind [data-v=mon]').click(); document.querySelector('#mClear').click()");

    // 2a. Ovos: avisa uma vez quando fica pronto; a grade mostra quanto falta
    ctx.store.get().settings.notify = false;
    const eggMsg = JSON.stringify({ t: 'me', me: { incubator: { at: Date.now() - 2 * 864e5 - 60000 }, eggs: [{ id: 'e1', inc: 'fast-incubator', incAt: Date.now() - 36e5 }] } });
    ctx.processFrame(1, eggMsg); ctx.processFrame(1, eggMsg);
    const ovos = ctx.store.get().feed.filter(f => f.kind === 'ovo');
    check('ovos: Ovo Misterioso pronto avisa uma vez só', ovos.length === 1 && /Ovo Misterioso/.test(ovos[0].text), ovos.map(f => f.text));
    check('ovos: a linha da conta mostra pronto e quanto falta', await until(() => ui("(document.querySelector('#cell1 .tr').textContent.match(/🥚 1 pronto, próximo em 11 h/) || []).length === 1"), 4000), await ui("document.querySelector('#cell1 .tr').textContent"));

    // 2a'. Bolsa: as 4 contas lado a lado
    ctx.processFrame(1, JSON.stringify({ t: 'me', me: { bag: { 'poke-ball': 340, potion: 0, revive: 12, 'oran-berry': 4 }, money: 125000 } }));
    await wait(1800); await ui("__sky.go('bolsa')"); await wait(400);
    const bagTxt = await ui("document.querySelector('#bagTbl').innerText");
    check('bolsa: mostra Poké Ball, Reviver e dinheiro da conta', /Poké Ball[^\n]*340/.test(bagTxt) && /Reviver[^\n]*12/.test(bagTxt) && /125\.000/.test(bagTxt), bagTxt.slice(0, 400));
    check('bolsa: item zerado em vermelho', await ui("document.querySelectorAll('#bagTbl .bag-zero').length >= 1"));
    await ui("document.querySelector('[data-ball=\"ultra-ball\"]').click()"); await wait(150);
    check('bolsa: escolher só Ultra Ball esconde as outras bolas', await ui("(t => /Ultra Ball/.test(t) && !/Poké Ball/.test(t) && /Reviver/.test(t))(document.querySelector('#bagTbl').innerText)"));
    await ui("document.querySelector('[data-ball=\"\"]').click()"); await wait(150);
    await shot('16-bolsa');
    await ui("__sky.go('contas')"); await wait(300);

    // 2b. Caça: shiny aparecendo, captura com IV, fuga, Analisador do jogo e insígnias da entrada
    ctx.store.get().settings.notify = false;
    const hn = (ctx.engine() && ctx.engine().catalog && ctx.engine().catalog.huntNames) || {};
    const huntId = Object.keys(hn).find(k => /magcargo|burned/i.test(hn[k].name)) || Object.keys(hn)[0] || 'h1';
    ctx.processFrame(0, JSON.stringify({ t: 'welcome', you: 'me1', me: { name: 'Teste', trainer: { lv: 165, exp: 10 }, badgesBy: { kanto: [1, 2, 3, 4, 5, 6, 7, 8], johto: [1, 2, 3, 4, 5, 6, 7, 8] }, vipUntil: Date.now() + 864e5, party: [{ uid: 'p1', dex: 9, lv: 134, ivs: [20, 20, 20, 20, 20, 20], nature: 1 }], box: [] } }));
    ctx.processFrame(0, JSON.stringify({ t: 'analyzer', s: { where: huntId, start: Date.now() - 20 * 60000, ms: 20 * 60000, kills: 400, exp: 600000, monExp: 90000, shinySeen: 1, shinyCaught: 1, nCaught: 1 } }));
    ctx.processFrame(0, JSON.stringify({ t: 'add', e: { id: 'w9', k: 'w', dex: 129, s: true, lv: 120, ow: 'me1' } }));
    ctx.processFrame(0, JSON.stringify({ t: 'add', e: { id: 'w9', k: 'w', dex: 129, s: true, lv: 120, ow: 'me1' } }));
    ctx.processFrame(0, JSON.stringify({ t: 'add', e: { id: 'w8', k: 'w', dex: 41, s: true, lv: 100, ow: 'outro' } }));
    ctx.processFrame(0, JSON.stringify({ t: 'add', e: { id: 'w7', k: 'w', dex: 41, s: false, lv: 100, ow: 'me1' } }));
    ctx.processFrame(0, JSON.stringify({ t: 'ball', from: 'me1', to: 'w7', ball: 'great-ball', shakes: 1, ok: false }));
    ctx.processFrame(0, JSON.stringify({ t: 'ball', from: 'outro', to: 'w8', ball: 'poke-ball', shakes: 3, ok: true }));
    ctx.processFrame(0, JSON.stringify({ t: 'ball', from: 'me1', to: 'w9', ball: 'ultra-ball', shakes: 3, ok: true }));
    ctx.processFrame(0, JSON.stringify({ t: 'me', box: { set: [{ uid: 'n1', dex: 129, lv: 120, shiny: true, ivs: [31, 30, 29, 28, 27, 26], nature: 7 }] } }));
    await wait(300);
    const cs = ctx.store.get().catches[0] || [];
    check('shiny que apareceu para você entra no histórico com hora (uma vez, sem o de outro jogador)', cs.filter(c => c.kind === 'shiny').length === 1 && cs.find(c => c.kind === 'shiny').dex === 129 && cs.find(c => c.kind === 'shiny').t > 0, cs);
    const cat = cs.find(c => c.kind === 'catch');
    check('captura registrada com IV, natureza, bola e local', cat && cat.dex === 129 && cat.shiny && cat.iv === 171 && cat.nature === 7 && cat.ball === 'ultra-ball' && cat.huntId === huntId, cat);
    check('fuga registrada e bola de outro jogador ignorada', cs.filter(c => c.kind === 'escape').length === 1 && cs.filter(c => c.kind === 'catch').length === 1);
    const auto = (ctx.store.get().sessions[0] || []).find(x => x.auto);
    check('Analisador do jogo vira sessão automática (1,8 mi/h)', auto && auto.huntId === huntId && Math.round(auto.xpTrainer * 60 / auto.minutes) === 1800000, auto);
    check('insígnias e VIP lidos do jogo', ctx.accounts[0].profile && ctx.accounts[0].profile.badges.johto === 8 && ctx.accounts[0].profile.vipUntil > Date.now(), ctx.accounts[0].profile);

    const px = require('./lib/sniffer').extractProfile;
    check('insígnias de Hoenn: lidas do lugar certo, ao entrar e quando muda', px({ t: 'welcome', me: { badges: [1, 2, 3, 4, 5, 6, 7, 8], badgesBy: { kanto: [1] } } }).badges.hoenn === 8 && px({ t: 'me', me: { badges: [1, 2] } }).badges.hoenn === 2 && px({ t: 'me', me: { badgesBy: { kanto: [1] } } }).badges.hoenn === undefined);
    // 3. Telas
    await ui("__sky.go('contas')"); await wait(500);
    const attachedNow = () => ctx.accounts.filter(a => a.view && ctx.win().contentView.children.includes(a.view)).length;
    ctx.createAccount(0); ctx.applyLayout(); await wait(2500);
    const openCount = ctx.accounts.filter(a => a.view).length;
    for (let k = 0; k < 15 && attachedNow() !== openCount; k++) await wait(200);
    check('Community: abre contas diretamente sem ativação', openCount > 0 && attachedNow() === openCount && await ui("!document.querySelector('#licGate')"), { openCount, attached: attachedNow() });
    await ui("__sky.go('contas')"); await wait(600); await shot('01-contas');
    if (eng && eng.ready) {
      await ui(`(()=>{const p=__sky.S().store.profile[0] || (__sky.S().store.profile[0]={}); Object.assign(__sky.hov[0],{init:true,trainerLv:true,pct:true,boost:true,regions:true}); p.source='manual'; p.boost=1; p.mon={dex:9,lv:133,ivs:[22,22,22,22,22,22],nature:0,shiny:false,moves:[57,240,130,56]}; p.trainerLv=164; p.goal=175; p.regions=['kanto','johto']; p.badges={kanto:8,johto:8,hoenn:0}; p.maxRisk='moderado'; __sky.go('hunts'); return 1})()`);
      await wait(400); await ui("document.querySelector('#hRun').click()");
      const top = await until(() => ui("document.querySelector('#hHero .t') && document.querySelector('#hHero .t').textContent"), 30000);
      check('Hunts recomenda Magcargo para Blastoise 133', /Magcargo/.test(top || ''), top);
      check('Hunts mostra a caçada atual com XP/h real e insígnias do jogo', await ui("!document.querySelector('#hNow').hidden && /1[,.]8/.test(document.querySelector('#hNow').innerText) && /Johto 8\\/8/.test(document.querySelector('#hFromGame').innerText)"), await ui("document.querySelector('#hNow').innerText + ' | ' + document.querySelector('#hFromGame').innerText"));
      await shot('03b-hunts-agora');
      await wait(500); await shot('02-hunts');
      // Principal da conta: líder, golpes e nível mudam no jogo e a aba acompanha sozinha
      const mon = (uid, dex, lv, moves) => ({ uid, dex, lv, ivs: [21, 30, 13, 19, 24, 29], nature: 15, moves });
      ctx.processFrame(0, JSON.stringify({ t: 'me', me: { trainer: { lv: 253, exp: 2330524040 }, badgesBy: { kanto: [1, 2, 3, 4, 5, 6, 7, 8], johto: [1, 2, 3, 4, 5, 6, 7, 8] }, badges: [1] }, party: [mon('L1', 248, 239, [89, 423, 444, 242]), mon('L2', 9, 134, [57, 56])] }));
      await ui("(()=>{ Object.keys(__sky.hov[0]).forEach(k => k !== 'init' && delete __sky.hov[0][k]); const s=document.querySelector('#hSource'); s.value='lead'; s.dispatchEvent(new Event('change')); return 1})()");
      const card = () => ui("(document.querySelector('.hm')||{}).innerText || ''"), hero = () => ui("document.querySelector('#hHero').innerText");
      check('Hunts segue o principal da conta', !!(await until(async () => /Tyranitar/i.test(await card()) && /Tyranitar Nv\. 239/i.test(await hero()), 8000)), await card());
      check('Hunts: nível, % do nível e insígnia nova vêm do jogo', await ui("document.querySelector('#hTlv').value === '253' && +document.querySelector('#hTpct').value > 60 && document.querySelector('#hBadges [data-r=hoenn], #hFromGame') !== null && /Hoenn 1/.test(document.querySelector('#hFromGame').innerText)"), await ui("document.querySelector('#hTlv').value + ' ' + document.querySelector('#hTpct').value + ' ' + document.querySelector('#hFromGame').innerText"));
      ctx.processFrame(0, JSON.stringify({ t: 'me', me: {}, party: { set: [mon('L1', 248, 240, [89, 423, 444, 399])] } }));
      check('Hunts: golpe trocado e nível novo refazem o ranking sozinhos', !!(await until(async () => { const c = await card(), h = await hero(); return /Dark Pulse/i.test(c) && /saiu Crunch e entrou Dark Pulse/i.test(c) && /Nv\. 240/i.test(h) && /Dark Pulse/i.test(h) && !/Crunch/i.test(h); }, 8000)), await card() + ' | ' + await hero()); await shot('02b-hunts-principal');
      ctx.processFrame(0, JSON.stringify({ t: 'me', me: {}, party: { order: ['L2', 'L1'] } }));
      check('Hunts: trocar o líder no jogo troca o Pokémon da conta', !!(await until(async () => /Blastoise/i.test(await card()) && /Blastoise Nv\. 134/i.test(await hero()), 8000)), await card());
      check('Hunts: mostra os tops', await ui("document.querySelectorAll('#hTops .hh-top').length >= 3"));
      // Simular uma rota: rota + Pokémon escolhidos → XP/h, veredito e o que falta para entrar
      const rout = () => ui("document.querySelector('#rOut').innerText");
      await ui("document.querySelector('#hMode [data-v=rota]').click()");
      const pick = (q, id) => ui("(()=>{const f=document.querySelector('#rFind'); f.value='" + q + "'; f.oninput({target:f}); const b=document.querySelector('#rList [data-id=\"" + id + "\"]') || document.querySelector('#rList button'); b && b.click(); return b && b.innerText})()");
      const picked = await pick('magcargo', 'johto-magcargo');
      const r1 = await until(async () => { const t = await rout(); return /Magcargo/i.test(t) && /XP TREINADOR\/H/i.test(t) && /(SEGURA|CUIDADO|ARRISCADA|NÃO AGUENTA)/.test(t) && t; }, 15000);
      check('Simular rota: mostra XP/h e diz se é segura', !!r1, { picked, r1: (r1 || await rout()).slice(0, 500) });
      await until(() => ui("document.querySelectorAll('#rMine tbody tr').length >= 2"), 15000);
      check('Simular rota: compara os outros Pokémon da conta na mesma rota', await ui("document.querySelectorAll('#rMine tbody tr').length >= 2 && /Tyranitar/.test(document.querySelector('#rMine').innerText)"), await ui("document.querySelector('#rMine').innerText.slice(0,300)")); await shot('02c-simular-rota');
      await ui("(()=>{const s=document.querySelector('#rMon'); s.value=[...s.options].find(o=>/Tyranitar/.test(o.textContent)).value; s.onchange({target:s})})()");
      check('Simular rota: trocar o Pokémon refaz a conta', !!(await until(async () => /Tyranitar Nv\. 240/i.test(await rout()), 10000)), (await rout()).slice(0, 200));
      const sinId = Object.keys(ctx.engine().catalog.huntNames).find(k => ctx.engine().catalog.huntNames[k].region === 'boreal' && ctx.engine().catalog.huntNames[k].sim);
      await ui("(()=>{const s=document.querySelector('#rReg'); s.value='boreal'; s.onchange({target:s})})()"); await pick('', sinId);
      check('Simular rota: rota bloqueada mostra o que falta', !!(await until(async () => /Você ainda não pode farmar aqui/.test(await rout()), 10000)), (await rout()).slice(0, 600)); await shot('02d-rota-bloqueada');
      await ui("document.querySelector('#hMode [data-v=rank]').click()");
      // Moveset perfeito
      const cat = ctx.engine().catalog, PF = { dex: 248, lv: 165, ivs: [22, 22, 22, 22, 22, 22], nature: -1 };
      const pr = await ctx.engineCall('perfect', PF, { regions: ['kanto', 'johto', 'hoenn'] });
      check('Moveset: Tyranitar 165 recebe 4 golpes legais, com Terremoto e golpe Sombrio', pr.coringa.moves.length === 4 && pr.coringa.moves.every(m => m.src) && pr.coringa.moves.some(m => m.id === 89) && pr.coringa.moves.some(m => m.type === 'dark'), pr.coringa.moves.map(m => m.name));
      check('Moveset: 25 naturezas em ordem e a melhor é a usada', pr.coringa.natures.length === 25 && pr.coringa.natures[0].nat === pr.coringa.nature && pr.coringa.natures.every((n, k, l) => !k || l[k - 1].gain >= n.gain), pr.coringa.natures.slice(0, 3));
      const lvl = await ctx.engineCall('perfect', PF, { tm: false, box: false, egg: false, regions: ['kanto'] });
      check('Moveset: sem TM nem ovo só entram golpes de nível', lvl.coringa.moves.every(m => m.src.k === 'lv' && m.src.n <= 165), lvl.coringa.moves.map(m => m.name));
      const sin = await ctx.engineCall('sim', { ...PF, dex: 445, lv: 450, nature: 3, moves: [] }, { regions: ['boreal'] });
      check('Sinnoh: 93 caçadas dentro do teto de XP do jogo (6,5 a 11 mi/h a 2.450 abates)', sin.rows.length === 93 && sin.rows.every(r => r.tx * 2450 > 6.4e6 && r.tx * 2450 < 11.1e6), [sin.rows.length, Math.round(Math.min(...sin.rows.map(r => r.tx * 2450))), Math.round(Math.max(...sin.rows.map(r => r.tx * 2450)))]);
      await ui("__sky.go('calc'); document.querySelector('#cView [data-v=todos]').click()");
      const nList = await ui("(()=>{const f=document.querySelector('#pfFind'); f.value=''; f.dispatchEvent(new Event('input')); return document.querySelectorAll('#pfList button').length})()");
      check('Moveset: a lista tem todos os Pokémon do jogo', nList === cat.species.length && nList >= 493, nList);
      await ui("(()=>{const f=document.querySelector('#pfFind'); f.value='garchomp'; f.dispatchEvent(new Event('input')); document.querySelector('#pfList button').click()})()");
      const pfTxt = await until(() => ui("/Garchomp/i.test((document.querySelector('#pfOut h2')||{}).innerText) && document.querySelectorAll('#pfMore .pf-mv').length === 4 && document.querySelector('#pfOut').innerText"), 15000);
      check('Moveset: a tela mostra 4 golpes, natureza e caçadas do Pokémon escolhido', /Natureza/i.test(pfTxt || '') && /XP\/h/i.test(pfTxt || ''), (pfTxt || '').slice(0, 200)); await shot('03c-moveset');
      // Meu Pokémon, PvP e as listas dos melhores
      const pv = await ctx.engineCall('perfect', PF, { goals: ['pvp'], foes: [{ dex: 257, nature: 3, moves: [] }, { dex: 94, nature: 15, moves: [] }] });
      check('PvP: 4 golpes e porcentagem de duelos', pv.pvp && pv.pvp.moves.length === 4 && pv.pvp.win >= 0 && pv.pvp.win <= 100 && pv.pvp.foes === 2, pv.pvp && [pv.pvp.win, pv.pvp.fears]);
      const du = await ctx.engineCall('duel', { ...PF, moves: [89] }, { dex: 6, lv: 165, ivs: PF.ivs, nature: 0, moves: [53] });
      check('Duelo: Terremoto não acerta Voador, e o outro lado bate', du.a === null && du.b > 0, du);
      await ui("document.querySelector('#cView [data-v=meu]').click()");
      const meu = await until(() => ui("/Blastoise/i.test((document.querySelector('#pfOut h2')||{}).innerText) && document.querySelector('#pfOut').innerText"), 15000);
      check('Calculadora: Meu Pokémon mostra o principal com o bônus medido na conta', /bônus da Conta 1/i.test(meu || ''), (meu || '').slice(0, 300));
      check('Calculadora: listas PvP, Farm e Coringa com 5 cada', await ui("document.querySelectorAll('#pfBest .brow').length") === 15); await shot('03d-meu-pokemon');
      await ui("document.querySelector('#cView [data-v=duelo]').click()"); await wait(400); await ui("document.querySelector('#cHunts') && document.querySelector('#cHunts').click()");
      await until(() => ui("!!document.querySelector('#cHuntOut table')"), 30000); await wait(300); await shot('03-calculadora');
      check('calculadora compara as duas builds', await ui("document.querySelectorAll('#cHuntOut tbody tr').length >= 4"));
    }
    await ui(`(()=>{__sky.go('farm');const set=(id,v)=>document.querySelector(id).value=v;set('#fPaste','Tempo: 00:10:00\\nXP Pokémon: 12.000\\nXP Treinador: 300.000\\nDerrotados: 200\\nDesmaios: 1');document.querySelector('#fParse').click();set('#fHunt','Magcargo · Burned Tower');set('#fMon','Blastoise 133');set('#fDown','2');document.querySelector('#fSave').click();return 1})()`);
    await wait(400);
    const farmTxt = await ui("document.querySelector('#fRank').innerText");
    check('Farm XP: taxa real conta o tempo parado (300 mil em 12 min = 1,5 mi/h)', /1,5 mi XP\/h/.test(farmTxt), farmTxt.split('\n').slice(0, 3));
    const eff = await ui("document.querySelector('#fModel').innerText");
    check('Farm XP compara com o modelo', /efici[eê]ncia/i.test(eff) && /%/.test(eff));
    await shot('04-farm');
    await wait(300);
    check('sessão automática do jogo continua salva depois de gravar uma sessão manual', (ctx.store.get().sessions[0] || []).some(x => x.auto) && (ctx.store.get().sessions[0] || []).some(x => !x.auto), (ctx.store.get().sessions[0] || []).map(x => x.hunt + (x.auto ? ' (jogo)' : '')));
    await ui("__sky.go('radar')"); await wait(400); await shot('05-radar');
    await ui("__sky.go('hist'); __sky.sel.hist=0"); await wait(600); await shot('06-historico');
    check('Histórico mostra capturas e shinies com data e hora', await ui("document.querySelectorAll('#cTable tbody tr').length === 3 && /\\d{2}\\/\\d{2}\\/\\d{4}.*\\d{2}:\\d{2}:\\d{2}/.test(document.querySelector('#cTable tbody tr').innerText) && /171\\/186/.test(document.querySelector('#cTable').innerText)"), await ui("document.querySelector('#cTable').innerText.slice(0,400)"));
    // Raids e eventos: aviso uma vez só, na tela e no registro
    ctx.store.get().settings.evNotify = false;
    const raid = JSON.stringify({ t: 'moltresRaid', serverNow: Date.now(), access: { event: { phase: 'open', at: Date.now() - 6e4, extra: true, dex: 483 } } });
    ctx.processFrame(0, raid); ctx.processFrame(0, raid); await ui("__sky.go('eventos')"); await wait(400);
    check('eventos: invasão aberta avisa uma vez só', ctx.store.get().feed.filter(f => f.kind === 'evento' && /extra aberta/.test(f.text)).length === 1, ctx.store.get().feed.slice(0, 4));
    check('eventos: aviso na tela com o Pokémon e a lista mostra ABERTA', await ui("!document.querySelector('#notice').hidden && /aberta/i.test(document.querySelector('#notice').innerText) && /ABERTA/.test(document.querySelector('#evFull').innerText)")); await shot('17-eventos');
    await ui("hideNotice()"); delete ctx.evLive.raid;
    check('Identidade permanente: nenhum controle sazonal no topo', await ui("!document.querySelector('#ano, #anoCtl, #anoSeg') && typeof applyAno === 'undefined'"));
    // Guia
    await ui("__sky.go('guia')"); await wait(500); await shot('12-guia-comeco');
    const secs = await ui("(()=>{const out={};for(const b of document.querySelectorAll('#gNav button')){b.click();out[b.dataset.s]=document.querySelector('#gBody').innerText.length;}return out})()");
    check('Guia: as 9 seções abrem com conteúdo', Object.keys(secs).length === 9 && Object.values(secs).every(n => n > 300), secs);
    await ui("document.querySelector('#gNav [data-s=tier]').click()"); await wait(300);
    check('Guia: tier list com Pokémon no tier S', await ui("document.querySelectorAll('.tier.tS .tmon').length > 5"), await ui("document.querySelector('#tOut').innerText.slice(0,200)"));
    await shot('13-guia-tier');
    await ui("document.querySelector('.tier.tS .tmon').click()"); await wait(1500);
    check('Guia: clicar na tier list abre o moveset do Pokémon', await ui("document.querySelector('#tab-calc').classList.contains('on') && document.querySelectorAll('#pfMore .pf-mv').length > 0"), await ui("(document.querySelector('#pfOut h2')||{}).innerText"));
    await ui("__sky.go('guia')"); await wait(300);
    await ui("document.querySelector('#gNav [data-s=tipos]').click()"); await wait(300);
    await ui("(()=>{const i=document.querySelector('#tyMon'); i.value='Charizard'; i.dispatchEvent(new Event('input'))})()"); await wait(200);
    const cz = await ui("[...document.querySelectorAll('#tyOut .tyrow')].map(r=>r.innerText.replace(/\\s+/g,' ')).join(' | ')");
    check('Guia: Charizard leva 4× de Pedra, 2× de Água e Elétrico e é imune a Terrestre', /Leva 4× Pedra/i.test(cz) && /Leva 2×[^|]*Água/i.test(cz) && /Leva 2×[^|]*Elétrico/i.test(cz) && /Imune[^|]*Terrestre/i.test(cz), cz);
    await shot('14-guia-tipos');
    await ui("__sky.go('ajustes')"); await wait(300); await shot('07-ajustes');

    // 4. Conta real: sessão isolada, carregamento do site oficial, grade e janela própria
    await ui("__sky.go('contas')");
    ctx.createAccount(0); ctx.createAccount(1);
    const loaded = await until(() => ctx.accounts[0].view && !ctx.accounts[0].view.webContents.isLoading() && ctx.accounts[0].view.webContents.getURL(), 40000);
    check('conta 1 abre o pokeafk.io', /pokeafk\.io/.test(loaded || ''), loaded);
    const sesA = ctx.accounts[0].view.webContents.session, sesB = ctx.accounts[1].view.webContents.session;
    check('cada conta tem sessão própria', sesA !== sesB && sesA.storagePath !== sesB.storagePath, [sesA.storagePath, sesB.storagePath].map(p => p && path.basename(p)));
    await until(() => ctx.accounts[1].view.getBounds().width > 0, 15000); await wait(700);
    const slot = () => ui("(r=>({x:r.x,y:r.y,width:r.width,height:r.height}))(document.querySelector('#cell0 .cell-b').getBoundingClientRect())");
    const fits = (v, c) => v.x >= c.x - 2 && v.y >= c.y - 2 && v.x + v.width <= c.x + c.width + 2 && v.y + v.height <= c.y + c.height + 2 && v.width > c.width - 12 && v.height > c.height - 12;
    const b0 = ctx.accounts[0].view.getBounds(), c0 = await slot(), ev0 = await ui("document.querySelector('#evPanel').getBoundingClientRect().left"), v1 = ctx.accounts[1].view.getBounds();
    check('conta ocupa a célula da grade, sem cobrir o painel de eventos', b0.width > 450 && fits(b0, c0) && v1.x + v1.width <= ev0, { b0, c0, v1, ev0 });
    await ui("document.querySelector('#evToggle').click()"); await wait(500);
    const big = ctx.accounts[0].view.getBounds(), c1 = await slot();
    check('esconder o painel de eventos aumenta as contas', big.width > 600 && fits(big, c1), { big, c1 });
    await ui("document.querySelector('#evToggle').click()"); await wait(400);
    try { const img = await ctx.accounts[0].view.webContents.capturePage(); fs.writeFileSync(path.join(out, '08-conta1-login.png'), img.toPNG()); } catch { console.log('aviso: sem captura da conta 1'); }
    // Abrir as 4: abre as fechadas, tira a conta parada da página inicial e avisa quem não tem login salvo
    const title = k => ctx.accounts[k].view && ctx.accounts[k].view.webContents.executeJavaScript("!!document.querySelector('.title-root [data-oauth], .title-root input[name=name], .title-root [data-cont]')").catch(() => false);
    await ctx.accounts[0].view.webContents.loadURL('https://pokeafk.io/').catch(() => {}); await wait(1200);
    const inicio = await ctx.accounts[0].view.webContents.executeJavaScript("!!document.querySelector('.site [data-play]')");
    await ui("document.querySelector('#openAll').click()");
    const quatro = await until(async () => (await Promise.all([0, 1, 2, 3].map(title))).every(Boolean), 24000);
    check('Abrir as 4: as 4 contas abrem e passam da página inicial para a entrada do jogo', inicio && !!quatro, { inicio, urls: ctx.accounts.map(a => a.view && a.view.webContents.getURL()), telas: await Promise.all([0, 1, 2, 3].map(title)) });
    const aviso = await until(() => ui("/Falta entrar nas contas 1, 2, 3, 4/.test(document.querySelector('#toasts').textContent) && !document.querySelector('#openAll').disabled"), 30000);
    check('Abrir as 4: avisa quais contas ainda precisam de login', !!aviso, await ui("document.querySelector('#toasts').textContent"));
    await ui("sky.close(2).then(() => sky.close(3))"); await wait(300);
    // Imagem 4K: redesenha só o mapa (a camada com nomes logo depois), liga e desliga sem recarregar
    const wc0 = ctx.accounts[0].view.webContents, k4 = () => wc0.executeJavaScript("[...document.querySelectorAll('canvas[data-sky4k]')].map(c => [c.previousElementSibling.id, c.width, c.style.pointerEvents])");
    await wc0.executeJavaScript("(()=>{const h=document.createElement('div'); h.id='tk4'; h.style.cssText='position:fixed;inset:0;z-index:99999;pointer-events:none'; h.innerHTML='<canvas id=tmap width=200 height=120 style=\"position:absolute;width:600px;height:360px\"></canvas><canvas class=scene-names></canvas>'; document.body.appendChild(h); const g=h.firstChild.getContext('2d'); g.fillStyle='#2a8'; g.fillRect(0,0,200,120)})()");
    ctx.store.get().accounts[0].img = '4k'; await ctx.applyImage(ctx.accounts[0]); await wait(400); const on4 = await k4(), inf = await wc0.executeJavaScriptInIsolatedWorld(1001, [{ code: 'window.__sky4k.info()' }]);
    ctx.store.get().accounts[0].img = 'original'; await ctx.applyImage(ctx.accounts[0]); const off4 = await k4();
    check('4K redesenha o mapa sem pegar cliques, e Original volta ao normal', on4.some(x => x[0] === 'tmap' && x[1] >= 400 && x[2] === 'none') && !inf.error && off4.length === 0, { on4, off4, inf });
    await wc0.executeJavaScript("document.querySelector('#tk4').remove()");
    const cont = await wc0.executeJavaScript("(()=>{const b=document.createElement('span'); b.className='bag-n'; b.textContent='x12'; document.body.appendChild(b); const s=getComputedStyle(b), r=[s.webkitTextStrokeWidth, s.color, s.fontWeight]; b.remove(); return r})()");
    check('números do jogo com contorno para ler melhor', parseFloat(cont[0]) > 2 && cont[1] === 'rgb(255, 255, 255)' && cont[2] === '900', cont);
    ctx.popout(0); await wait(800);
    check('conta abre em janela própria', !!ctx.accounts[0].popout && BrowserWindow.getAllWindows().length >= 3);
    ctx.accounts[0].popout.close(); await wait(800);
    check('conta volta para a grade ao fechar a janela', !ctx.accounts[0].popout && ctx.win().contentView.children.includes(ctx.accounts[0].view));
    // Sincronização: conta 1 líder, conta 2 segue (página de teste local com um botão Comprar e um campo de chat)
    const testUrl = 'file:///' + path.join(__dirname, 'selftest-mirror.html').replace(/\\/g, '/');
    await Promise.all([0, 1].map(k => ctx.accounts[k].view.webContents.loadURL(testUrl)));
    await wait(700);
    ctx.setLeader(0); await wait(300);
    ctx.win().focus(); ctx.accounts[0].view.webContents.focus(); await wait(200);
    const L = ctx.accounts[0].view, F = ctx.accounts[1].view, lb = L.getBounds();
    const click = (fx, fy) => { const x = Math.round(fx * lb.width), y = Math.round(fy * lb.height); L.webContents.sendInputEvent({ type: 'mouseMove', x, y }); L.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 }); L.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 }); };
    click(0.3, 0.3); await wait(500);
    click(0.7, 0.67); await wait(500);
    L.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'H' }); L.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'H' }); await wait(300);
    click(0.75, 0.22); await wait(300);
    for (const k of ['O', 'I']) { L.webContents.sendInputEvent({ type: 'keyDown', keyCode: k }); L.webContents.sendInputEvent({ type: 'char', keyCode: k.toLowerCase() }); L.webContents.sendInputEvent({ type: 'keyUp', keyCode: k }); }
    await wait(500);
    const lg = await L.webContents.executeJavaScript('JSON.stringify(log)').then(JSON.parse), fg = await F.webContents.executeJavaScript('JSON.stringify(log)').then(JSON.parse);
    const dbg = await L.webContents.executeJavaScript('JSON.stringify({w:innerWidth,h:innerHeight,el:(document.elementFromPoint(innerWidth*.3,innerHeight*.3)||{}).id,url:location.href.slice(-30),vis:document.visibilityState})');
    check('sincronizar: clique da líder repete na outra conta, no mesmo ponto e como clique real', fg.clicks.length === 1 && Math.abs(fg.clicks[0][0] - 0.3) < 0.02 && Math.abs(fg.clicks[0][1] - 0.3) < 0.02 && fg.clicks[0][2] === true, { lider: lg.clicks, segue: fg.clicks, lb, dbg, vis: L.getVisible ? L.getVisible() : null });
    check('sincronizar: tecla de atalho repete (H)', fg.keys.includes('h') || fg.keys.includes('H'), fg.keys);
    check('sincronizar: botão Comprar NÃO repete', lg.buy === 1 && fg.buy === 0, { lider: lg.buy, segue: fg.buy });
    check('sincronizar: digitação no chat NÃO repete', lg.chat === 'oi' && fg.chat === '', { lider: lg.chat, segue: fg.chat });
    ctx.setLeader(null);
    const muted = () => [0, 1].map(k => ctx.accounts[k].view.webContents.isAudioMuted());
    await ui("document.querySelector('#muteGame').click()"); await wait(400);
    const g1 = muted(), g1s = ctx.store.get().settings;
    check('Mute jogo cala as contas e mantém os avisos do app', g1.every(Boolean) && g1s.muteGame && !g1s.muteAll, { contas: g1, s: [g1s.muteGame, g1s.muteAll] });
    await ui("document.querySelector('#muteGame').click()"); await wait(400);
    check('desligar Mute jogo devolve o som', muted().every(x => !x), muted());
    await ui("document.querySelector('#muteAll').click()"); await wait(400);
    check('Mute all cala as contas e os avisos do app', muted().every(Boolean) && ctx.store.get().settings.muteAll && await ui("document.querySelector('#muteAll').classList.contains('on') && document.querySelector('#muteGame').classList.contains('implied')"), muted());
    await shot('11-mute-all');
    await ui("document.querySelector('#muteAll').click()"); await wait(400);
    check('desligar Mute all devolve o som', muted().every(x => !x), muted());
    await shot('09-grade-com-contas');
    await ui("document.querySelector('#sideToggle').click()"); await wait(900);
    const b1 = ctx.accounts[0].view.getBounds();
    check('esconder a lateral aumenta a área do jogo', b1.width > b0.width + 20, [b0.width, b1.width]);
    await shot('10-sem-lateral');
    await ui("document.querySelector('#sideToggle').click()");
    ctx.win().webContents.send('update:state', { state: 'ready', current: '2.2.0', version: '2.3.0', notes: 'Teste de novidades', percent: 100 });
    await wait(400);
    check('aviso NOVA VERSÃO aparece no topo', await ui("!document.querySelector('#updPill').hidden && document.querySelector('#updPill').innerText.includes('NOVA VERSÃO') && document.querySelector('#updPill').innerText.includes('2.3.0')"));
    check('atualização pronta: o topo vira o botão Reiniciar app', await ui("document.querySelector('#updPill').innerText.includes('Reiniciar app') && document.querySelector('#updPill').classList.contains('go')"));
    await shot('10-nova-versao');
    check('versão nova: alerta grande com o botão Reiniciar app', await ui("!document.querySelector('#notice').hidden && document.querySelector('#notice').classList.contains('update') && !document.querySelector('#notice').classList.contains('off') && /2.3.0/.test(document.querySelector('#notice').innerText) && /Reiniciar app/.test(document.querySelector('#notice .cta').innerText)"));
    ctx.win().webContents.send('update:state', { state: 'downloading', current: '2.2.0', version: '2.3.0', percent: 42, done: 5e7, total: 12e7, speed: 9e6 }); await wait(200);
    check('atualização baixando: barra com a porcentagem', await ui("document.querySelector('#updPill').innerText.includes('42%') && document.querySelector('#updBox .updbar i').style.width === '42%' && !document.querySelector('#updNow')"));
    ctx.win().webContents.send('update:state', { state: 'installing', current: '2.2.0', version: '2.3.0' }); await wait(200);
    const inst = await ui("!document.querySelector('#updScreen').hidden");
    ctx.win().webContents.send('update:state', { state: 'ready', current: '2.2.0', version: '2.3.0', percent: 100 }); await wait(200);
    check('atualização instalando: tela de aviso aparece e some', inst && await ui("document.querySelector('#updScreen').hidden"));
    check('identidade e autoria do Deck', await ui("document.querySelector('.credit').innerText.includes('Matz') && !!document.querySelector('.app-logo') && !document.querySelector('[data-ext*=youtube]')"));
    // Painel de outro jogo: 4 contas próprias, separadas das do pokeAFK
    {
      await ui("sky.set('games', [{ id: 'ruim', name: 'Ruim', url: 'http://example.com' }])"); await wait(300);
      check('jogos: endereço sem https não entra', ctx.store.get().games.length === 0, ctx.store.get().games);
      await ui("document.querySelector('#navNew').click(); document.querySelector('#pName').value = 'Jogo Teste'; document.querySelector('#pUrl').value = 'example.com'; document.querySelector('#pCreate').click()"); await wait(800);
      const g = ctx.store.get().games[0], id = g && g.id;
      check('jogos: criar monta o painel com Conta 1 a Conta 4', g && g.accounts.length === 4 && await ui("[...document.querySelectorAll('#pGrid .cell .nm')].map(x => x.value).join() === 'Conta 1,Conta 2,Conta 3,Conta 4' && !document.querySelector('#pGrid').hidden"), g);
      check('jogos: aparece no menu embaixo de Ajustes, com as 4 contas', await ui("document.querySelectorAll('#navGames .nav-accs button').length === 4 && /Jogo Teste/.test(document.querySelector('#navGames').innerText)"));
      await ui("document.querySelector('#openAll').click()");
      const ex = k => ctx.extras.get(id + ':' + k), host = k => { try { return new URL(ex(k).view.webContents.getURL()).hostname; } catch { return ''; } };
      check('jogos: as 4 contas abrem no site do jogo', await until(() => [0, 1, 2, 3].every(k => host(k) === 'example.com'), 25000), [0, 1, 2, 3].map(host));
      await wait(600);
      const kids = ctx.win().contentView.children;
      check('jogos: na tela só as contas do painel (as do pokeAFK saem da frente)', [0, 1, 2, 3].every(k => kids.includes(ex(k).view)) && !ctx.accounts.some(a => a.view && kids.includes(a.view)));
      check('jogos: login separado por conta e do pokeAFK', new Set([0, 1, 2, 3].map(k => ex(k).view.webContents.session.storagePath).concat(ctx.accounts[0].view.webContents.session.storagePath)).size === 5);
      await shot('17-painel-jogo');
      ctx.setLeader(id + ':0'); await wait(200);
      check('jogos: sincronização não liga em outro jogo', await ui("!document.querySelector('.cell.sync-lider')"));
      await ui("document.querySelector('#layoutSeg [data-f=\"1\"]').click()"); await wait(500);
      check('jogos: ampliar a conta 2 mostra só ela e não mexe na grade do pokeAFK', ctx.win().contentView.children.filter(v => [0, 1, 2, 3].some(k => ex(k).view === v)).length === 1 && ctx.store.get().layout.mode === 'grid', ctx.store.get().layout);
      await ui("__sky.go('ajustes')"); await wait(300); await shot('18-ajustes-jogos');
      await ui("sky.set('games', [])"); await wait(600);
      check('jogos: remover fecha as contas e tira do menu', ctx.extras.size === 0 && await ui("document.querySelectorAll('#navGames .nav-game').length") === 0 && !!ctx.accounts[0].view);
      await ui("document.querySelector('#sView [data-v=upd]').click()"); await wait(200); await shot('19-atualizacoes');
      check('Atualizações: lista as versões e marca a atual', await ui("document.querySelectorAll('#updLog .log').length >= 5 && document.querySelector('#updLog .log.cur b').textContent === document.querySelector('#ver').textContent.slice(1)"));
      await ui("document.querySelector('#sView [data-v=geral]').click(); __sky.go('contas')"); await wait(300);
    }

    // Community: sem API de ativação nem gate no DOM.
    check('Community: sem campos de ativação nem API comercial', await ui("!sky.license && !sky.licenseActivate && !document.querySelector('#licGate') && !document.querySelector('#licSerial')"));
    check('Community: metadados da edição sem serial', await ui("sky.state().then(s => s.edition === 'community' && !('license' in s))"));
    // Depois de atualizar: reabre só as contas que estavam abertas, uma vez
    ctx.store.set('afterUpdate', { from: '0.0.1', at: Date.now(), ids: [3, 'sumiu:0'] }); ctx.resumeAfterUpdate(0);
    const voltou = await until(() => ctx.accounts[3].view, 5000), av = await ui("sky.update()"), av2 = await ui("sky.update()");
    check('depois de atualizar: volta a conta que estava aberta e avisa a versão uma vez', !!voltou && !ctx.store.get().afterUpdate && !!av.just && !av2.just, { just: av.just, depois: av2.just });
  } catch (e) {
    check('sem erro inesperado', false, String(e && e.stack || e));
  }
  const ok = results.every(r => r.ok);
  fs.writeFileSync(path.join(out, 'relatorio.json'), JSON.stringify({ quando: new Date().toISOString(), ok, results }, null, 2));
  console.log(`\n${results.filter(r => r.ok).length}/${results.length} verificações passaram.`);
  ctx.app.exit(ok ? 0 : 1);
}
module.exports = { run };
