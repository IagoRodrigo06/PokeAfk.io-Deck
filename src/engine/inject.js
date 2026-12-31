// Motor de cálculo: roda dentro de uma página pública do pokeafk.io (sem login) e usa as funções do
// próprio cliente do jogo (atributos, dano, recarga, bando, XP). Nada é enviado ao servidor do jogo.
// As peças do cliente são achadas pelo conteúdo (os nomes curtos mudam a cada versão); validate() confere o resultado.
(async () => {
  if (window.__sky && window.__sky.ready) return window.__sky.status;
  // A instalação pode usar /assets/ ou /v/<build>/assets/. Preserve o endereço real
  // de cada módulo, inclusive os imports transitivos e os preloads do bundler.
  const RE = { ss: /\/selectStyle-[\w-]+\.js(?:[?#].*)?$/, sl: /\/socialLinks-[\w-]+\.js(?:[?#].*)?$/, ro: /\/roster-[\w-]+\.js(?:[?#].*)?$/ };
  const urls = {}, seen = new Set(), queue = [], deadline = Date.now() + 45000;
  const add = (raw, base = location.href) => {
    try {
      // Vite puts bare chunk names in its dynamic-import dependency list.
      const u = new URL(raw, base);
      if (u.origin !== location.origin || !/\.m?js$/.test(u.pathname)) return;
      for (const k in RE) if (!urls[k] && RE[k].test(u.href)) urls[k] = u.href;
      if (!seen.has(u.href) && seen.size < 240) { seen.add(u.href); queue.push(u.href); }
    } catch {}
  };
  const scan = () => {
    for (const e of document.querySelectorAll('script[src],link[href]')) add(e.src || e.href);
    for (const e of performance.getEntriesByType('resource')) add(e.name);
    for (const u of Array.isArray(window.__pokeDeckModuleHints) ? window.__pokeDeckModuleHints : []) add(u);
  };
  const complete = () => !!(urls.ss && urls.sl && urls.ro);
  const scanFile = async url => {
    try {
      const res = await fetch(url, {signal: AbortSignal.timeout(7000)});
      if (!res.ok) return;
      const content = await res.text();
      // Match explicit module paths as well as Vite's dependency table.
      for (const m of content.matchAll(/["']((?:\.\.?\/|\/|https?:\/\/)?[\w@./-]+\.(?:m?js))(?:\?[^"']*)?["']/g)) add(m[1], res.url || url);
      for (const m of content.matchAll(/\b(?:selectStyle|socialLinks|roster)-[\w-]+\.js\b/g)) add(m[0], res.url || url);
    } catch {}
  };
  while (Date.now() < deadline && !complete()) {
    scan();
    if (complete()) break;
    if (queue.length) {
      const batch = queue.splice(0, 8);
      await Promise.all(batch.map(scanFile));
    } else await new Promise(r => setTimeout(r, 500));
  }
  if (!complete()) throw new Error('Módulos públicos não encontrados (' + Object.keys(RE).filter(k => !urls[k]).join(', ') + '). Arquivos examinados: ' + seen.size + '. Página: ' + location.pathname);
  const load = async (k) => { try { return await import(urls[k]); } catch (e) { throw Error('Falha ao importar '+k+' ('+new URL(urls[k]).pathname+'): '+e.message); } };
  const [ss, sl, ro] = await Promise.all([load('ss'), load('sl'), load('ro')]);

  // Os nomes curtos dos exports mudam a cada versão do jogo (19/12 → 21/12 trocou quase todos),
  // então cada peça é achada pelo conteúdo. Cada padrão precisa achar exatamente uma.
  const obj = v => v && typeof v === 'object' && !Array.isArray(v);
  const src = f => { try { return Function.prototype.toString.call(f) } catch (e) { return '' } };
  const one = list => { const u = [...new Set(list)]; return u.length === 1 ? u[0] : undefined };
  const fn = (m, re) => one(Object.values(m).filter(v => typeof v === 'function' && re.test(src(v))));
  const val = (m, test) => one(Object.values(m).filter(v => { try { return test(v) } catch (e) { return false } }));
  // o roster exporta a tabela de espécies duas vezes (mesmo conteúdo): vale a primeira
  const zs = Object.values(ro).find(v => obj(v) && obj(v['1']) && 'expYield' in v['1'] && v['1'].learnset);
  const joe = val(ro, v => obj(v) && obj(v['1']) && v['1'].key === 'POUND' && 'category' in v['1']);
  const ie = val(sl, v => obj(v) && 'koExpMult' in v && 'koExpCut' in v);
  const dataMod = val(sl, v => v && v.default && Array.isArray(v.default.hunts));
  const HUNTS = dataMod && dataMod.default.hunts;
  // O seletor de formas é opcional para espécies comuns. Em builds recentes
  // ele pode ter sido movido, renomeado ou dividido em mais de um export.
  // Nunca bloqueie todo o motor por esse componente e nunca use os atributos
  // da forma padrão para uma forma especial sem identificação confiável.
  function makeFormResolver(modules) {
    const candidates = [...new Set(modules.flatMap(m => Object.values(m)).filter(v => typeof v === 'function' && /formMoves/.test(src(v))))];
    const strong = candidates.filter(v => /(?:\.forms\b|\[['"]forms['"]\])/.test(src(v)));
    const native = one(strong.length ? strong : candidates);
    const validSpecies = v => obj(v) && obj(v.base) && ['hp','atk','def','spa','spd','spe'].every(k => Number.isFinite(v.base[k])) && Array.isArray(v.types) && v.types.length > 0 && Array.isArray(v.learnset);
    const resolve = (base, form) => {
      if (!base) throw Error('Espécie desconhecida.');
      if (form === undefined || form === null || form === '' || form === 0) return base;
      const key = String(form);
      const hasVariant = obj(base.forms) && Object.hasOwn(base.forms,key);
      if (!hasVariant && ['normal','base','default','standard'].includes(key.toLowerCase())) return base;
      if (!hasVariant || !native) throw Error('Forma especial '+key+' de '+base.name+' ainda não é compatível com este motor.');
      try {
        const result = native(base, form);
        if (!validSpecies(result) || result === base || result.id !== base.id) throw Error('seletor incompatível');
        // Confirma os campos explícitos da forma quando presentes no catálogo.
        const variant = base.forms[key];
        if (obj(variant?.base) && Object.entries(variant.base).some(([k,v])=>Number.isFinite(v)&&result.base[k]!==v)) throw Error('atributos da forma divergentes');
        if (Array.isArray(variant?.types) && JSON.stringify(result.types)!==JSON.stringify(variant.types)) throw Error('tipos da forma divergentes');
        return result;
      } catch (e) { throw Error('Forma especial '+key+' de '+base.name+' não pôde ser validada: '+e.message); }
    };
    return {resolve,mode:native?'native':'base-only',candidates:candidates.length};
  }
  const forms = makeFormResolver([ss, sl, ro]), pg = forms.resolve;
  const f = {
    h5: fn(ss, /koExpMult/), hc: fn(ss, /^e=>e>0\?Math\.max\(e\+1,Math\.round\(e\*/),
    Ofe: val(sl, v => obj(v) && obj(Object.values(v)[0]) && 'dex' in Object.values(v)[0] && 'ko' in Object.values(v)[0] && 'cut' in Object.values(v)[0]),
    Cfe: fn(sl, /\.ko\/[\w$]+\*1e3/),
    c5: val(ss, v => Array.isArray(v) && obj(v[0]) && v[0].tier && v[0].species),
    TK: fn(ss, /outland\.bulk/),
    Sle: val(ss, v => obj(v) && Object.keys(v).some(k => k.startsWith('frontier-')) && 'ko' in Object.values(v)[0] && 'bulk' in Object.values(v)[0]),
    Ale: fn(ss, /\.ko\/[\w$]+\*1e5/),
    ib: fn(ss, /shinyStats/),
    A5: fn(ss, /\.gcd,[\w$]+=[\w$]+\([\w$]+\.min,[\w$]+\.max,[\w$]+\.base\*Math\.sqrt/),
    iue: fn(ss, /dmgScale/), GX: fn(ss, /dodgeSoften/), nue: fn(ss, /1\/\[16,8,4,3,2\]/),
    ds: one(Object.values(ss).filter(v => typeof v === 'function' && /^function [\w$]+\(e\)\{return [\w$]+\[e\]\}$/.test(src(v)) && (() => { try { const r = v(89); return obj(r) && 'shape' in r } catch (e) { return false } })())),
    Kr: fn(ss, /arena\.battleCd/),
    oue: fn(ss, /\)\*\*-(1\}|[\w$]+\}$)/),
    sue: fn(ss, /^e=>e&&Object\.hasOwn\([\w$]+,e\)\?[\w$]+\([\w$]+\[e\]\):0$/),
    // Sinnoh (no código do jogo: "boreal"): teto de XP por caçada, resistência e a função que transforma o teto em multiplicador
    sinCap: val(ss, v => obj(v) && Object.keys(v).length > 20 && Object.entries(v).every(([k, x]) => k.startsWith('boreal-') && obj(x) && 'teto' in x)),
    sinBulk: val(ss, v => obj(v) && Object.keys(v).length > 3 && Object.entries(v).every(([k, x]) => k.startsWith('boreal-') && typeof x === 'number')),
    sinXp: fn(ss, /\.teto\*1e6\/[\w$]+/),
    Mle: fn(ss, /length>4&&[\w$]+\.shift\(\)\)\}return/),
    Jd: fn(ss, /!=="hoenn"\?[\w$]+:Math\.round/), xY: fn(ss, /Math\.ceil\(\(e-5\)\/10\)/),
  };
  const NATURES = val(ss, v => Array.isArray(v) && v.length === 25 && v[0] === 'Hardy');
  const ITEMS = Object.values(ss).find(v => obj(v) && obj(v['poke-ball']) && 'cat' in v['poke-ball'] && 'name' in v['poke-ball']) || {};
  const problems = [];
  for (const [k, v] of Object.entries(f)) if (k === 'c5' ? !Array.isArray(v) : ['Ofe', 'Sle', 'sinCap', 'sinBulk'].includes(k) ? typeof v !== 'object' : typeof v !== 'function') problems.push(k);
  if (!zs || !zs['248'] || !joe || !joe['89'] || !ie || !ie.koExpCut || !Array.isArray(HUNTS) || !Array.isArray(NATURES)) problems.push('dados');
  if (problems.length) throw new Error('Cliente do jogo mudou (' + problems.join(', ') + ')');
  const { h5, hc, Ofe, Cfe, c5, TK, Sle, Ale, ib, A5, iue, GX, nue, ds, Kr, oue, sue, Mle, Jd, xY, sinCap, sinBulk, sinXp } = f;

  // Regras de XP/resistência por caçada (porte de $J do cliente)
  const ER = new Map(Object.values(zs).map(a => [a.key.toLowerCase(), a.id])), bbe = new Map(Object.values(zs).map(a => [a.id, a]));
  const wbe = a => { const e = ie.outland.xpLadder; if (!a) return 1; let t = 1; for (const [s, i] of e.steps) a[0] >= s && (t = i); return t * e.ref / ((a[0] + a[1]) / 2) };
  const ybe = (a, e) => { const t = bbe.get(a), s = t ? t.expYield * (ie.koExpCut[a] ?? 1) : 100; return e * 100 / Math.max(1, s) };
  const h9 = { wild: (a, e, t) => h5(bbe.get(a), e, t), trainer: hc };
  const Sbe = { 'johto-typhlosion': { dex: 157, bulk: .63 }, 'johto-politoed': { dex: 186, bulk: .51 }, 'johto-blissey': { dex: 242, bulk: .53 }, 'johto-magcargo': { dex: 219, bulk: .72, xp: 1.49 }, 'johto-kingdra': { dex: 230, bulk: .58 }, 'johto-tyranitar': { dex: 248, bulk: .68 }, 'johto-scizor': { dex: 212, bulk: .9 }, 'johto-qwilfish': { dex: 211, xp: 1.8 } };
  // Golpes que o jogo dá aos selvagens de algumas caçadas de Sinnoh e da Outland (e a resposta que eles usam às vezes na Outland)
  const SIN_MOVES = {"starly":[413,332,370,211],"kricketot":[404,405,400,163],"mime-jr":[94,345,3,280],"budew":[345,202,72,40],"buizel":[453,250,280,129],"shellos":[352,426,34,237],"buneary":[26,146,7,9],"burmy":[450,318,332,60],"kricketune":[404,400,163,210],"combee":[454,450,314,408],"bronzor":[326,430,94,247],"staravia":[413,332,370,38],"piplup":[57,250,65,56],"turtwig":[452,242,89,402],"stunky":[398,400,163,53],"chingling":[93,253,387,326],"lopunny":[146,26,7,9],"wormadam":[450,93,75,412],"happiny":[69,38,94,53],"shinx":[87,422,242,231],"grotle":[452,242,89,402],"munchlax":[38,242,387,7],"finneon":[127,57,401,352],"glameow":[163,421,332,231],"skorupi":[398,400,404,401],"toxicroak":[398,280,389,188],"weavile":[400,8,280,399],"chatot":[448,304,257,332],"ambipom":[458,387,421,280],"mantyke":[57,332,352,58],"gallade":[370,427,348,400],"honchkrow":[400,399,65,332],"dusknoir":[325,280,89,8],"mismagius":[345,60,149,310],"gastrodon":[57,89,34,58],"snover":[452,59,420,75],"abomasnow":[452,59,8,420],"magnezone":[443,430,129,324]};
  const OUT_MOVES = { 101: [209, 85, 129, 205], 81: [85, 192, 209, 129], 82: [85, 192, 161, 209], 239: [9, 8, 85, 98], 125: [9, 8, 85, 98], 181: [9, 7, 85, 231], 26: [85, 231, 280, 98] };
  const OUT_COUNTER = { 240: [280, 53, 109, 126], 157: [280, 172, 129, 53], 117: [57, 58, 56, 349], 230: [57, 58, 56, 349], 148: [97, 219, 231, 63], 107: [327, 5, 7, 9] };
  const L = new Map([['kanto-gengar', { moves: new Map([[94, [95, 325, 109, 138]]]), xp: new Map([[94, .85]]) }], ['johto-delibird', { xp: new Map([[225, .85]]) }],
    ...Object.entries(Ofe).map(([a, e]) => [a, Cfe(a, h9), e]).filter(([, a, e]) => a !== 1 || (e.bulk ?? 1) !== 1).map(([a, e, t]) => [a, { ...e !== 1 ? { xp: new Map([[t.dex, e]]) } : {}, ...t.bulk !== void 0 && t.bulk !== 1 ? { bulk: t.bulk } : {} }]),
    ...[['kanto-kingler', 99, .8], ['kanto-tangela', 114, .8], ['kanto-weepinbell', 70, .8], ['kanto-graveler', 75, .8], ['kanto-pinsir', 127, .8], ['kanto-beedrill', 15, .8], ['johto-heracross', 214, .85], ['kanto-kadabra', 64, .9], ['kanto-magneton', 82, .9], ['kanto-rhydon', 112, .9], ['kanto-primeape', 57, .9], ['kanto-krabby', 98, .9], ['kanto-pikachu', 25, .9], ['kanto-haunter', 93, .9], ['kanto-dugtrio', 51, .9]].map(([a, e, t]) => [a, { xp: new Map([[e, t]]) }]),
    ...Object.entries(Sbe).map(([a, e]) => [a, { ...e.bulk ? { bulk: e.bulk } : {}, ...e.xp ? { xp: new Map([[e.dex, e.xp]]) } : {} }]),
    ...c5.map(a => [a, TK(a.tier) * ((ie.outland.tune[a.id]?.bulk) ?? 1), (ie.outland.xpRate[a.tier] ?? 1) * wbe(a.levels ?? ie.outland.levels[a.tier])]).map(([a, e, t]) => [a.id, { ...e !== 1 ? { bulk: e } : {}, xp: new Map(a.species.map(s => [ER.get(s), ybe(ER.get(s), t)])), moves: new Map(a.species.map(s => ER.get(s)).filter(d => OUT_MOVES[d]).map(d => [d, OUT_MOVES[d]])) }]),
    ...Object.entries(Sle).map(([a, e]) => [a, { bulk: e.bulk, xp: new Map([[e.dex, Ale(a, h9)]]) }]),
    ...Object.entries(sinCap).map(([a, e]) => [a, { xp: new Map([[e.dex, sinXp(a, h9)]]), ...sinBulk[a] ? { bulk: sinBulk[a] } : {}, ...SIN_MOVES[a.slice(7)] ? { moves: new Map([[e.dex, SIN_MOVES[a.slice(7)]]]) } : {} }])]);
  const outTier = new Map(c5.map(a => [a.id, a.tier]));
  const bulkOf = id => { const t = outTier.get(id); return t ? TK(t) * ((ie.outland.tune[id]?.bulk) ?? 1) : L.get(id)?.bulk ?? 1 };
  const D5 = (h, dex, x) => { const s = L.get(h)?.xp?.get(dex); return s !== undefined && x > 0 ? Math.max(1, Math.round(x * s)) : x };
  const wildMoves = (hid, k, y) => { const o = L.get(hid)?.moves?.get(k.id); return o ? [...o] : Mle(k, y) };

  // zO do cliente: dano por segundo com prioridade de golpes, recarga e golpes em área
  const UKe = a => ({ EFFECT_MULTI_HIT: 3, EFFECT_DOUBLE_HIT: 2, EFFECT_TWINEEDLE: 2, EFFECT_TRIPLE_KICK: 3 })[a.effect] ?? 1;
  const AREA = new Set(['cone', 'circle', 'area', 'beam']);
  function dps(a, e, t, s = {}) {
    const i = A5(a.stats.spe, a.lv), n = t.map(l => joe[String(l)]).filter(l => !!l && l.power > 0 && (!s.area || AREA.has(ds(l.id)?.shape ?? '')))
      .map(l => ({ d: iue(l, a, e, { rand: 92.5, pack: s.pack, targets: s.area ? 2 : 1 }) * GX(l, ds(l.id)) * (1 + nue(l)) * (s.blows ? UKe(l) : 1), cd: Kr(l.id, i) })).sort((l, d) => d.d - l.d);
    let o = 1 / i, r = 0; for (const l of n) { const d = Math.min(o, 1 / l.cd); if (r += d * l.d, o -= d, o <= 0) break } return r * 1e3;
  }
  const km = { setupS: 1.4, perTtk: 1.2, floorS: 1.8, floorPackS: 2.6, areaTargets: .65, mob: [1, 1, 1.35, 3, 4.4, 5.6, 5.2] };
  const regionGate = r => (ie.regionGates || {})[r] ?? ({ outland: 300, frontier: 300 })[r] ?? 0;
  const regionPass = r => !!(ie.regionPass || {})[r];

  const huntList = HUNTS.filter(e => e.mode !== 'fish' && e.region !== 'castelo');
  const speciesName = (dex, form) => { const base = zs[String(dex)]; return base ? pg(base, form)?.name || base.name || '#' + dex : '#' + dex };

  function build(mon) {
    const base = zs[String(mon.dex)]; if (!base) throw new Error('Espécie desconhecida: ' + mon.dex);
    const sp = pg(base, mon.form), lv = Math.max(1, Math.min(1000, Math.round(mon.lv || 1)));
    const ivs = (mon.ivs && mon.ivs.length === 6 ? mon.ivs : [15, 15, 15, 15, 15, 15]).map(v => Math.max(0, Math.min(31, Math.round(+v || 0))));
    const nature = Math.max(0, Math.min(24, mon.nature | 0));
    const stats = ib(sp, lv, ivs, nature, !!mon.shiny, mon.starSign);
    const learned = Mle(sp, lv);
    const moves = (mon.moves && mon.moves.filter(Boolean).length ? mon.moves.filter(Boolean).map(Number) : learned).slice(0, 4);
    return { sp, lv, ivs, nature, stats, moves, learned };
  }

  // Adversários de cada caçada (nível, status, XP): não dependem do seu Pokémon, então são montados uma vez só
  const foeCache = new Map();
  function foesOf(e) {
    if (foeCache.has(e.id)) return foeCache.get(e.id);
    const slots = e.slots.map(m => ({ ...m, on: m.on === 'water' ? 'surf' : m.on }));
    const table = slots.some(m => m.on === 'land') ? 'land' : 'surf';
    const r = slots.filter(w => w.on === table), wsum = r.reduce((w, k) => w + k.w, 0) || 1, iv = [15, 15, 15, 15, 15, 15], list = [];
    const E = bulkOf(e.id), counter = outTier.has(e.id) ? (ie.outland.counterMoves?.chance || 0) : 0;
    let tx = 0, mx = 0;
    for (const w of r) {
      const k = zs[String(w.dex)]; if (!k) continue;
      const y = Jd(e.region, Math.round((w.lv[0] + w.lv[1]) / 2)), S = ib(k, y, iv, 0, !1, sue(e.region));
      if (E !== 1) for (const R of ['hp', 'def', 'spd']) S[R] = Math.max(1, Math.round(S[R] * E));
      list.push({ w: w.w / wsum, T: { lv: y, types: k.types, stats: S }, moves: wildMoves(e.id, k, y), counter: counter && OUT_COUNTER[k.id] ? { p: counter, moves: OUT_COUNTER[k.id] } : null });
      const nl = w.lv[1] - w.lv[0] + 1;
      for (let lv = w.lv[0]; lv <= w.lv[1]; lv++) { const x = D5(e.id, k.id, h5(k, lv, e.region)); mx += w.w / wsum / nl * x; tx += w.w / wsum / nl * hc(x); }
    }
    const o = xY(e.recLv), out = { list, tx, mx, o, c: 1 + km.areaTargets * (Math.min(o, 6) - 1), first: r[0], top: Jd(e.region, Math.max(0, ...r.map(w => w.lv[1]))) };
    foeCache.set(e.id, out); return out;
  }
  const foeHit = (F, n) => F.list.reduce((t, x) => { const h = m => dps(x.T, n, m, { pack: oue(F.o) }); return t + x.w * (x.counter ? (1 - x.counter.p) * h(x.moves) + x.counter.p * h(x.counter.moves) : h(x.moves)); }, 0);
  const floorOf = o => o >= 4 ? km.floorPackS : km.floorS;
  // Tempo por abate na conta do jogo (MECÂNICAS → Caças): supõe até 1.385 abates/h em bando
  const gameTtk = (o, raw) => Math.max(floorOf(o), km.setupS + km.perTtk * raw);
  // Tempo por abate de verdade, medido no Analisador (13 caçadas de 12 a 4.757 min, dez/2026). raw = segundos de dano até derrubar.
  // Em bando, quem derruba quase na hora leva 1,28 s; acima de 0,35 s de dano o tempo sobe e encosta na conta do jogo.
  // (até a 2.5.12 o app só dobrava a conta do jogo: ficava otimista demais para quem demora a derrubar)
  const RITMO = { bando: 1.28, joelho: .35, sobe: 1.3, solo: 1.65 };
  const realTtk = (o, raw) => o >= 4 ? RITMO.bando + RITMO.sobe * Math.max(0, raw - RITMO.joelho) : Math.max(RITMO.solo, km.setupS + km.perTtk * raw);

  function sim(mon, opt = {}) {
    const b = build(mon), n = { lv: b.lv, types: b.sp.types, stats: b.stats }, rows = [];
    const regions = opt.regions || null, only = opt.only ? new Set(opt.only) : null;
    for (const e of huntList) {
      if ((regions && !regions.includes(e.region)) || (only && !only.has(e.id))) continue;
      try {
      const F = foesOf(e), { o, c, tx, mx } = F;
      let ttkRaw = 0, area = false;
      for (const { w, T } of F.list) {
        const single = dps(n, T, b.moves, { blows: !0 }), aoe = o > 1 ? dps(n, T, b.moves, { blows: !0, area: !0 }) * c : 0, best = Math.max(single, aoe);
        if (aoe > single) area = true;
        ttkRaw += w * (best > 0 ? T.stats.hp / best : 1 / 0);
      }
      const hit = foeHit(F, n), ttk = Number.isFinite(ttkRaw) ? gameTtk(o, ttkRaw) : 1 / 0;
      const real = Number.isFinite(ttkRaw) ? realTtk(o, ttkRaw) : 1 / 0, kph = Number.isFinite(real) ? 3600 / real : 0, dmg = Number.isFinite(ttk) ? km.mob[Math.min(o, 6)] * hit * ttk : b.stats.hp;
      rows.push({ id: e.id, name: e.name, region: e.region, recLv: e.recLv, lv: Jd(e.region, e.recLv), badge: e.badge ?? -1, gate: regionGate(e.region), pass: regionPass(e.region), pack: o, area, raw: ttkRaw, ttk: real, ttkGame: ttk, top: F.top, kph, hurt: dmg / b.stats.hp, tx, mx, xph: kph * tx, mxph: kph * mx, types: e.types || [], main: e.main ? speciesName(e.main) : (F.first ? speciesName(F.first.dex) : '') });
      } catch(err){throw Error('Rota '+e.id+': '+String(err.message||err));}
    }
    return { mon: { dex: mon.dex, name: speciesName(mon.dex, mon.form), lv: b.lv, types: b.sp.types, stats: b.stats, moves: b.moves.map(id => ({ id, name: joe[String(id)]?.name || String(id) })), learned: b.learned }, rows };
  }

  // ---------- Moveset perfeito ----------
  // De onde vem cada golpe: nível (contando as formas anteriores), HM, TM, TM da caixa de Sinnoh ou ovo.
  const TMS = val(ss, v => obj(v) && obj(v['tm-fire-punch']) && Array.isArray(v['tm-fire-punch'].dex) && 'hm-cut' in v) || {};
  const SIN_BOX = new Set(val(ss, v => Array.isArray(v) && v.includes('tm-focus-blast') && v.every(x => typeof x === 'string') && !v.includes('tm-chatter')) || []);
  const eggOf = fn(ss, /Object\.hasOwn\([\w$]+,e\)\?[\w$]+\[e\]:\[\]\)\.filter/) || (() => []);
  const TM_ORDER = Object.keys(TMS), SIN_FROM = TM_ORDER.indexOf('tm-focus-blast');   // os TMs de Sinnoh vêm em bloco
  const SIN_ALL = new Set(TM_ORDER.filter((k, i) => k.startsWith('tm-') && SIN_FROM >= 0 && i >= SIN_FROM));
  const prevOf = new Map(); for (const s of Object.values(zs)) for (const v of s.evolutions || []) if (!prevOf.has(v.into)) prevOf.set(v.into, s.id);
  function legal(dex, lv, form) {
    const out = new Map(), chain = [], sp = pg(zs[String(dex)], form);
    for (let d = dex; d && !chain.includes(d); d = prevOf.get(d)) chain.push(d);
    const put = (id, src) => { const o = out.get(id), rank = { lv: 0, hm: 1, tm: 2, box: 3, egg: 4 }; if (joe[String(id)] && (!o || rank[src.k] < rank[o.k])) out.set(id, src); };
    for (const id of sp.formMoves || []) put(id, { k: 'lv', n: 1 });
    for (const d of chain) for (const [n, id] of (d === dex ? sp : zs[String(d)]).learnset || []) if (n <= lv) put(id, { k: 'lv', n, ...d !== dex ? { from: zs[String(d)].name } : {} });
    for (const [item, t] of Object.entries(TMS)) if (t.dex.includes(dex)) {
      if (item.startsWith('hm-')) put(t.move, { k: 'hm' });
      else if (SIN_BOX.has(item)) put(t.move, { k: 'box' });
      else if (!SIN_ALL.has(item)) put(t.move, { k: 'tm' });   // os outros TMs de Sinnoh não têm fonte conhecida no jogo: ficam de fora
    }
    for (const d of chain) { try { for (const id of eggOf(d) || []) put(id, { k: 'egg' }); } catch (e) { /* sem golpes de ovo */ } }
    return out;
  }
  // Golpes que a conta de dano não representa bem numa caça: ficam de fora (poder variável, só em condição, desmaia quem usa…)
  const SKIP_FX = /EXPLOSION|DREAM_EATER|SNORE|FOCUS_PUNCH|SPIT_UP|COUNTER|MIRROR_COAT|BIDE|OHKO|PERISH|PAIN_SPLIT|ENDEAVOR|SUPER_FANG|HIDDEN_POWER|FLAIL|FALSE_SWIPE|ERUPTION|FAKE_OUT|FUTURE_SIGHT|BEAT_UP|PRESENT|ROAR$|SKULL_BASH|RAZOR_WIND|SKY_ATTACK|ROLLOUT|FURY_CUTTER|RAGE$|UPROAR/;
  const SKIP_KEY = new Set(['STRUGGLE', 'LAST_RESORT', 'NATURAL_GIFT', 'FLING', 'SUCKER_PUNCH', 'TRUMP_CARD', 'WRING_OUT', 'CRUSH_GRIP', 'PUNISHMENT', 'GYRO_BALL', 'METAL_BURST', 'ME_FIRST', 'COPYCAT', 'SHADOW_FORCE', 'BRINE']);
  // Custo que não aparece no dano: recuo, status que cai depois de usar, prender o Pokémon no golpe
  const COST = { EFFECT_DOUBLE_EDGE: .75, EFFECT_RECOIL: .82, EFFECT_RECOIL_IF_MISS: .92, EFFECT_OVERHEAT: .6, EFFECT_SUPERPOWER: .72, EFFECT_RAMPAGE: .85, EFFECT_SEMI_INVULNERABLE: .9, EFFECT_ABSORB: 1.06 };
  const usable = m => m && m.power > 1 && !SKIP_FX.test(m.effect || '') && !SKIP_KEY.has(m.key);
  const cost = m => COST[m.effect] ?? 1;
  const RECHARGE = ie.combat?.rechargeMs ?? 1500;
  // vetor de cada golpe contra um adversário: dano por uso, tempo ocupado, recarga
  const vec = (n, T, ids, gcd, area, pack) => ids.map(id => {
    const l = joe[String(id)], d = ds(id);
    if (area && !AREA.has(d?.shape ?? '')) return null;
    const dmg = iue(l, n, T, { rand: 92.5, pack, targets: area ? 2 : 1 }) * GX(l, d) * (1 + nue(l)) * UKe(l) * cost(l), t = Math.max(gcd, (d?.cast || 0) * 1000) + (l.effect === 'EFFECT_RECHARGE' ? RECHARGE : 0);
    return dmg > 0 ? { e: dmg / t, f: Math.min(1, t / Kr(id, gcd)) } : null;
  });
  // dano por segundo de um conjunto: usa sempre o golpe mais eficiente que já recarregou
  function rate(v, set) {
    let left = 1, sum = 0, used = 0;
    for (let k = 0; k < set.length && left > 0; k++) {
      let best = -1, be = 0;
      for (let j = 0; j < set.length; j++) { if (used & (1 << j)) continue; const x = v[set[j]]; if (x && x.e > be) { be = x.e; best = j; } }
      if (best < 0) break;
      used |= 1 << best; const f = Math.min(left, v[set[best]].f); sum += f * be; left -= f;
    }
    return sum * 1e3;
  }
  const combos = (n, k = 4) => { const out = [], go = (a, c) => { if (c.length === k || (n < k && c.length === n)) { out.push(c); return; } for (let i = a; i < n; i++) go(i + 1, [...c, i]); }; go(0, []); return out; };
  const comboCache = new Map(); const combosOf = n => { if (!comboCache.has(n)) comboCache.set(n, combos(n)); return comboCache.get(n); };
  // todas as combinações de tipo que aparecem nas caçadas, com status médios: é contra elas que o "coringa" é medido
  let typeSet = null;
  const allTypes = () => typeSet || (typeSet = [...new Map(huntList.flatMap(e => foesOf(e).list.map(x => [[...x.T.types].sort().join('/'), x.T.types]))).values()]);
  const neutralStats = lv => ib({ ...zs['151'], base: { hp: 80, atk: 80, def: 80, spa: 80, spd: 80, spe: 80 } }, lv, [15, 15, 15, 15, 15, 15], 0, !1);
  const PACK = 3, PACK_C = 1 + km.areaTargets * (PACK - 1);

  const foeMem = new Map();
  const foePvp = f => {
    const k = [f.dex, f.nature, f.moves].join('|'); if (foeMem.has(k)) return foeMem.get(k);
    const b = build({ ...f, lv: 100, ivs: f.ivs || [22, 22, 22, 22, 22, 22] }), T = { lv: 100, types: b.sp.types, stats: b.stats };
    const o = { T, moves: b.moves, gcd: A5(b.stats.spe, 100), all: b.moves.map((_, i) => i), name: b.sp.name }; foeMem.set(k, o); return o;
  };
  // Duelo entre dois Pokémon prontos (Comparar A × B): segundos para cada um derrubar o outro
  function duel(A, B) {
    const a = build(A), b = build(B), x = { lv: a.lv, types: a.sp.types, stats: a.stats }, y = { lv: b.lv, types: b.sp.types, stats: b.stats };
    const da = dps(x, y, a.moves, { blows: !0 }), db = dps(y, x, b.moves, { blows: !0 });
    return { a: da > 0 ? b.stats.hp / da : null, b: db > 0 ? a.stats.hp / db : null };
  }

  function perfect(mon, opt = {}) {
    const base = build({ ...mon, moves: [] }), src = legal(Number(mon.dex), base.lv, mon.form);
    const allow = { lv: true, hm: opt.tm !== false, tm: opt.tm !== false, box: opt.box !== false, egg: opt.egg !== false };
    const pool = [...src].filter(([id, s]) => allow[s.k] && usable(joe[String(id)])).map(([id]) => id);
    const auto = mon.nature === null || mon.nature === undefined || mon.nature < 0, maxHurt = opt.maxHurt ?? .5, width = opt.width || 16;
    const own = nature => { const b = build({ ...mon, nature, moves: [] }); return { lv: b.lv, types: b.sp.types, stats: b.stats }; };
    const st = neutralStats(base.lv), targets = allTypes().map(types => ({ lv: base.lv, types, stats: st }));
    const gcdOf = n => A5(n.stats.spe, n.lv), bulk = s => s.hp * Math.sqrt(s.def * s.spd);

    // coringa: média harmônica contra todos os tipos (um tipo que resiste a tudo pesa), metade alvo único e metade bando
    const wildPrep = (n, ids) => { const g = gcdOf(n); return targets.map(T => [vec(n, T, ids, g, false), vec(n, T, ids, g, true)]); };
    const wildEval = (prep, set) => {
      let inv = 0; for (const [a, b] of prep) { const one1 = rate(a, set), many = Math.max(one1, rate(b, set) * PACK_C); inv += 1 / (Math.sqrt(one1 * many) + 1e-3 * st.hp); }
      return prep.length / inv;
    };
    // farm: as 5 melhores caçadas seguras das regiões escolhidas
    const rowsAll = huntList.filter(e => (!opt.regions || opt.regions.includes(e.region)) && (!opt.badges || (e.badge ?? -1) < 0 || e.badge <= (opt.badges[e.region] ?? 8)) && (!opt.trainerLv || regionGate(e.region) <= opt.trainerLv));
    const farmRow = (R, set) => {
      let raw = 0; for (const x of R.v) { const r1 = rate(x.a, set), r2 = x.b ? rate(x.b, set) * R.F.c : 0, r = Math.max(r1, r2); if (!(r > 0)) return 0; raw += x.w * x.hp / r; }
      const hurt = km.mob[Math.min(R.F.o, 6)] * R.hit * gameTtk(R.F.o, raw) / R.hp;
      return hurt <= maxHurt ? 3600 / realTtk(R.F.o, raw) * R.F.tx * (1 - .3 * hurt) : 0;
    };
    const farmPrep = (n, ids, only) => {
      const g = gcdOf(n), all = ids.map((_, i) => i);
      const rows = (only || rowsAll).map(e => { const F = foesOf(e); return { e, F, hp: n.stats.hp, hit: foeHit(F, n), v: F.list.map(x => ({ w: x.w, hp: x.T.stats.hp, a: vec(n, x.T, ids, g, false), b: F.o > 1 ? vec(n, x.T, ids, g, true) : null })) }; });
      return rows.map(R => [farmRow(R, all), R]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 18).map(x => x[1]);   // com todos os golpes juntos = teto: o resto não alcança
    };
    const farmEval = (rows, set) => { const s = rows.map(R => farmRow(R, set)).sort((a, b) => b - a); return ((s[0] || 0) + (s[1] || 0) + (s[2] || 0) + (s[3] || 0) + (s[4] || 0)) / 5; };

    // só os candidatos que podem entrar: os 2 melhores de cada tipo e os mais fortes no geral
    const trim = n => {
      const prep = wildPrep(n, pool), solo = pool.map((id, i) => [i, prep.reduce((t, [a, b]) => t + (a[i] ? a[i].e * a[i].f : 0) + (b[i] ? b[i].e * b[i].f * PACK_C : 0), 0)]).sort((a, b) => b[1] - a[1]);
      const per = {}, first = [], rest = [];
      for (const [i, v] of solo) { if (!(v > 0)) continue; const t = joe[String(pool[i])].type; per[t] = (per[t] || 0) + 1; (per[t] <= 2 ? first : rest).push(i); }
      return [...first, ...rest].slice(0, width).map(i => pool[i]);
    };
    const search = (goal, nature) => {
      const n = own(nature), ids = trim(n); if (!ids.length) return null;
      const wp = wildPrep(n, ids), fp = goal === 'farm' ? farmPrep(n, ids) : null; if (fp && !fp.length) return null;
      let best = null, top = -1; const list = combosOf(ids.length);
      if (!fp) { for (const c of list) { const v = wildEval(wp, c); if (v > top) { top = v; best = c; } } }
      else {   // muitos conjuntos empatam no tempo mínimo por abate: entre os 40 melhores, fica o mais versátil
        const sc = list.map(c => [farmEval(fp, c), c]).sort((a, b) => b[0] - a[0]), lim = sc[0][0] * .995;
        for (const [v, c] of sc.slice(0, 40)) { if (v < lim) break; const w = wildEval(wp, c); if (w > top) { top = w; best = c; } }
      }
      return best.map(i => ids[i]);
    };
    // naturezas: mesmo conjunto de golpes, 25 contas. No coringa a resistência conta junto com o dano
    const natures = (goal, ids) => {
      const set = ids.map((_, i) => i), rows0 = goal === 'farm' ? farmPrep(own(0), ids).map(R => R.e) : null;
      const list = NATURES.map((_, i) => { const n = own(i); return { nat: i, s: goal === 'farm' ? farmEval(farmPrep(n, ids, rows0), set) : wildEval(wildPrep(n, ids), set) * Math.sqrt(bulk(n.stats)) }; });
      const ref = (list.find(x => x.nat === (auto ? 0 : mon.nature)) || list[0]).s || 1;
      return list.map(x => ({ nat: x.nat, gain: +((x.s / ref - 1) * 100).toFixed(1) })).sort((a, b) => b.gain - a.gain || a.nat - b.nat);
    };
    const info = id => { const m = joe[String(id)], d = ds(id); return { id, name: m.name, type: m.type, power: m.power, acc: m.accuracy, cat: m.category, area: AREA.has(d?.shape ?? ''), cd: d?.cd, src: src.get(id) }; };
    const solve = goal => {
      let nature = auto ? 0 : mon.nature, ids = search(goal, nature); if (!ids) return null;
      let nats = natures(goal, ids);
      if (auto) { nature = nats[0].nat; const again = search(goal, nature); if (again && again.join() !== ids.join()) { ids = again; nats = natures(goal, ids); nature = nats[0].nat; } }
      const n = own(nature), wild = wildEval(wildPrep(n, ids), ids.map((_, i) => i));
      const out = { nature, natures: nats, wild, power: wild * Math.sqrt(bulk(n.stats)), stats: n.stats };
      const g = gcdOf(n), avg = vec(n, { lv: base.lv, types: [], stats: st }, ids, g, false);
      out.moves = ids.map((id, i) => ({ ...info(id), v: avg[i] ? avg[i].e * avg[i].f : 0 })).sort((a, b) => b.v - a.v);
      // trocas: para cada golpe, quanto o conjunto perde com outro no lugar (alts = quaisquer; swap = só os que ele aprende por nível)
      if (opt.swaps !== false) {
        const all = [...new Set([...ids, ...pool])], wp = wildPrep(n, all), val = set => wildEval(wp, set), others = all.map((_, i) => i).slice(ids.length);
        for (const m of out.moves) {
          const rest = ids.map((_, i) => i).filter(i => ids[i] !== m.id), r = others.map(i => [i, val([...rest, i])]).sort((a, b) => b[1] - a[1]);
          const alt = ([i, v]) => ({ id: all[i], name: joe[String(all[i])].name, type: joe[String(all[i])].type, src: src.get(all[i]), loss: +Math.max(0, (1 - v / wild) * 100).toFixed(1) });
          m.alts = r.slice(0, 3).map(alt);
          const f = m.src.k !== 'lv' && r.find(([i]) => src.get(all[i]).k === 'lv'); if (f) m.swap = alt(f);
        }
        const now = (mon.moves || []).filter(Boolean).map(Number).slice(0, 4);
        if (now.length) { const u = now.filter(id => usable(joe[String(id)])); out.mine = { moves: now.map(id => joe[String(id)]?.name || String(id)), pct: u.length ? Math.round(wildEval(wildPrep(own(mon.nature > -1 ? mon.nature : nature), u), u.map((_, i) => i)) / wild * 100) : 0 }; }
      }
      if (opt.rows !== false) {
        const allowed = new Set(rowsAll.map(e => e.id)), r = sim({ ...mon, nature, moves: ids }, { regions: opt.regions });
        out.hunts = r.rows.filter(x => allowed.has(x.id) && x.kph > 0 && x.hurt <= maxHurt).sort((a, b) => b.xph * (1 - .3 * b.hurt) - a.xph * (1 - .3 * a.hurt)).slice(0, 5).map(x => ({ id: x.id, name: x.name, region: x.region, lv: x.lv, kph: x.kph, hurt: x.hurt, xph: x.xph, mxph: x.mxph, area: x.area }));
        out.score = out.hunts.reduce((t, x) => t + x.xph * (1 - .3 * x.hurt), 0) / 5;
      }
      return out;
    };
    // PvP: duelo 1 contra 1 no nível 100 (o das Copas) contra os adversários de opt.foes. Vence quem derruba o outro primeiro;
    // cura, sono e esquiva ficam de fora
    const solvePvp = () => {
      const foes = (opt.foes || []).filter(f => +f.dex !== +mon.dex).map(foePvp); if (!foes.length) return null;
      const me = nature => { const b = build({ ...mon, lv: 100, nature, moves: [] }); return { lv: 100, types: b.sp.types, stats: b.stats }; };
      const prep = (n, ids) => { const g = gcdOf(n); return foes.map(f => { const d = rate(vec(f.T, n, f.moves, f.gcd, false), f.all); return { f, v: vec(n, f.T, ids, g, false), die: d > 0 ? n.stats.hp / d : 1e6 }; }); };
      const each = (p, set) => { const r = rate(p.v, set), kill = r > 0 ? p.f.T.stats.hp / r : 1e6; return p.die / (p.die + kill); };
      const score = (ps, set) => { let s = 0, w = 0; for (const p of ps) { const x = each(p, set); s += x; if (x > .5) w++; } return (s + w) / ps.length; };
      const find = nature => { const n = me(nature), ids = trim(n); if (!ids.length) return null; const ps = prep(n, ids); let best = null, top = -1; for (const c of combosOf(ids.length)) { const v = score(ps, c); if (v > top) { top = v; best = c; } } return best.map(i => ids[i]); };
      const nats = ids => { const set = ids.map((_, i) => i), list = NATURES.map((_, i) => ({ nat: i, s: score(prep(me(i), ids), set) })), ref = (list.find(x => x.nat === (auto ? 0 : mon.nature)) || list[0]).s || 1; return list.map(x => ({ nat: x.nat, gain: +((x.s / ref - 1) * 100).toFixed(1) })).sort((a, b) => b.gain - a.gain || a.nat - b.nat); };
      let nature = auto ? 0 : mon.nature, ids = find(nature); if (!ids) return null;
      let ns = nats(ids);
      if (auto) { nature = ns[0].nat; const again = find(nature); if (again && again.join() !== ids.join()) { ids = again; ns = nats(ids); nature = ns[0].nat; } }
      const n = me(nature), ps = prep(n, ids), set = ids.map((_, i) => i), res = ps.map(p => [each(p, set), p.f.name]).sort((a, b) => a[0] - b[0]);
      const val = i => ps.reduce((t, p) => t + (p.v[i] ? p.v[i].e * p.v[i].f : 0), 0);
      return { nature, natures: ns, stats: n.stats, moves: ids.map((id, i) => ({ ...info(id), v: val(i) })).sort((a, b) => b.v - a.v), win: Math.round(res.filter(x => x[0] > .5).length / res.length * 100), foes: res.length, fears: res.filter(x => x[0] < .5).slice(0, 4).map(x => x[1]), beats: res.filter(x => x[0] > .5).slice(-4).reverse().map(x => x[1]) };
    };
    const goals = opt.goals || ['coringa', 'farm'], res = { mon: { dex: base.sp.id ?? mon.dex, name: speciesName(mon.dex, mon.form), lv: base.lv, types: base.sp.types, base: base.sp.base }, pool: pool.length, auto };
    for (const g of goals) res[g] = g === 'pvp' ? solvePvp() : solve(g);
    return res;
  }

  function catalog() {
    const species = Object.values(zs).map(s => ({ dex: s.id, name: s.name, types: s.types, base: s.base, forms: s.forms ? Object.keys(s.forms) : [], formBases: Object.fromEntries(Object.keys(s.forms || {}).flatMap(key => { try { const f = pg(s,key); return f !== s ? [[key,f.base]] : []; } catch { return []; } })), final: !(s.evolutions || []).some(v => zs[String(v.into)]) })).sort((a, b) => a.dex - b.dex);
    const moves = Object.values(joe).map(m => ({ id: m.id, name: m.name, type: m.type, power: m.power, category: m.category, shape: ds(m.id)?.shape || 'single', cd: ds(m.id)?.cd })).sort((a, b) => a.name.localeCompare(b.name));
    const learnsets = {}; for (const s of Object.values(zs)) learnsets[s.id] = (s.learnset || []).filter(x => Array.isArray(x) && joe[String(x[1])]);
    const regions = [...new Set(huntList.map(h => h.region))];
    const items = Object.fromEntries(Object.entries(ITEMS).map(([k, v]) => [k, [v.name, v.cat]]));
    return { items, species, moves, learnsets, natures: NATURES, regions, hunts: huntList.length, tmOk: Object.keys(TMS).length > 100 && SIN_BOX.size > 10, huntNames: Object.fromEntries(HUNTS.map(h => [h.id, { name: h.name, region: h.region, ...(huntList.includes(h) ? { sim: true, lv: Jd(h.region, h.recLv), dex: h.main || (h.slots[0] || {}).dex || null, wild: [...new Set(h.slots.map(s => s.dex))] } : {}) }])), veteran: ie.veteran || null, regenPerSec: ie.regenPerSec ?? 0.01, heal: { cooldownMs: ie.healCooldownMs, dangerFrac: ie.healDangerFrac }, gates: Object.fromEntries(regions.map(r => [r, { lv: regionGate(r), pass: regionPass(r) }])) };
  }

  function stats(mon) { const b = build(mon); return { stats: b.stats, moves: b.moves, learned: b.learned, types: b.sp.types, name: b.sp.name } }

  // Conferência com números de referência (Blastoise 133, IV 22). Golpes fixos: os padrão mudam quando o jogo ganha golpes novos
  function validate() {
    const r = sim({ dex: 9, lv: 133, ivs: [22, 22, 22, 22, 22, 22], nature: 0, moves: [57, 240, 130, 56] }, { regions: ['johto'] }).rows.find(x => x.id === 'johto-magcargo');
    return { ok: !!r && Math.round(3600 / r.ttkGame) === 1385 && Math.abs(r.hurt - 0.164) < 0.02, magcargo: r && { kph: Math.round(r.kph), hurt: +r.hurt.toFixed(3), xph: Math.round(r.xph) } };
  }

  const version = (document.querySelector('script[src*="/assets/main-"]') || {}).src || '';
  // Pasta das figuras do jogo: o código do meio do endereço muda a cada versão
  const art = (() => { const all = [...document.images].map(i => i.src).concat(performance.getEntriesByType('resource').map(e => e.name)); const u = all.find(x => /\/v\/[0-9a-f]{6,}\/assets\/mon\//.test(x)) || all.find(x => /\/v\/[0-9a-f]{6,}\/assets\//.test(x)); const m = u && u.match(/^https:\/\/pokeafk\.io\/v\/[0-9a-f]+\/assets\//); return m ? m[0] : ''; })();
  window.__sky = { ready: true, art, duel, sim, perfect, legal: (dex, lv) => [...legal(dex, lv)], stats, catalog, validate, status: { ok: true, formsMode: forms.mode, formCandidates: forms.candidates, version: urls.ss.split('/').pop() + ' ' + version.split('/').pop() } };
  return window.__sky.status;
})()
