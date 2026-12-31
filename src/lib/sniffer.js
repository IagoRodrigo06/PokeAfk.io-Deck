'use strict';
// Leitura passiva das mensagens que o servidor do pokeAFK envia ao jogo (JSON pelo WebSocket).
// Nada é enviado: só lemos o que o jogo já recebe para mostrar o Mercado, o time e o treinador.

const MAX_DEPTH = 9;

function parseFrame(payload) {
  if (typeof payload !== 'string' || payload.length < 2) return [];
  const c = payload[0];
  if (c !== '{' && c !== '[') return [];
  try {
    const d = JSON.parse(payload);
    return Array.isArray(d) ? d.filter(x => x && typeof x === 'object') : [d];
  } catch { return []; }
}

function walk(node, visit, depth = 0, key = '') {
  if (!node || typeof node !== 'object' || depth > MAX_DEPTH) return;
  visit(node, key);
  if (Array.isArray(node)) { for (const v of node) walk(v, visit, depth + 1, key); return; }
  for (const [k, v] of Object.entries(node)) if (v && typeof v === 'object') walk(v, visit, depth + 1, k);
}

const isMon = m => m && typeof m === 'object' && Number.isInteger(m.dex) && m.dex > 0 && Number.isFinite(m.lv);
const ivTotal = m => Array.isArray(m.ivs) ? m.ivs.reduce((a, b) => a + (+b || 0), 0) : null;

// Mercado RMT. Formato conferido no cliente do jogo (21/12/2026): as mensagens "market" e "marketMons" trazem
//   list:  [{ id, seller, price (₽, 0 = só gemas), gems, at, expires, mon:{dex,lv,shiny,ivs,nature,form} }]
//   items: [{ id, item, n, seller, price, gems, at, expires, soon }]   (preço por unidade)
//   mons.soon: { id: ms que faltam para o anúncio aparecer no jogo }
// Vendas do histórico, ofertas e o resto não são anúncios e ficam de fora.
function extractListings(msg) {
  const out = [];
  if (!msg || typeof msg !== 'object' || (msg.t !== 'market' && msg.t !== 'marketMons')) return out;
  const pos = v => Number.isFinite(v) && v > 0 ? v : null;
  const wait = (msg.mons && typeof msg.mons === 'object' && msg.mons.soon) || {};
  const base = (o, uid) => {
    const price = pos(o.price), gems = pos(o.gems);
    return price === null && gems === null ? null : { id: String(o.id ?? o.at ?? `${o.seller || '?'}:${uid}:${price}:${gems}`), seller: typeof o.seller === 'string' ? o.seller : '', price, gems, at: pos(o.at), expires: pos(o.expires) };
  };
  for (const o of Array.isArray(msg.list) ? msg.list : []) {
    if (!o || !isMon(o.mon)) continue;
    const m = o.mon, b = base(o, m.uid ?? m.dex); if (!b) continue;
    out.push({ kind: 'mon', ...b, soon: Math.max(0, +wait[b.id] || 0), dex: m.dex, lv: m.lv, shiny: !!m.shiny, form: m.form || null, nature: Number.isInteger(m.nature) ? m.nature : null, iv: ivTotal(m), ivs: Array.isArray(m.ivs)&&m.ivs.length===6&&m.ivs.every(Number.isFinite)?m.ivs.slice():null });
  }
  if (msg.t === 'market') for (const o of Array.isArray(msg.items) ? msg.items : []) {
    if (!o || typeof o.item !== 'string' || !/^[a-z0-9-]{1,60}$/.test(o.item)) continue;
    const b = base(o, o.item); if (b) out.push({ kind: 'item', ...b, soon: Math.max(0, +o.soon || 0), item: o.item, n: pos(o.n) || 1 });
  }
  return out;
}

// A equipe própria só pode vir do envelope do jogador (welcome/me).
// Nunca procure "team" ou "party" recursivamente em PvP, NPC, mercado ou outros jogadores.
function extractTeam(msg) {
  if (!msg || !['welcome','me'].includes(msg.t)) return null;
  const arr = msg.me?.party ?? msg.party;
  return Array.isArray(arr) ? fullList(arr,6) : null;
}

// Treinador: objeto "trainer" com nível (e XP, se vier)
function extractTrainer(msg) {
  let t = null;
  walk(msg, (o, key) => {
    if (t || Array.isArray(o)) return;
    const tr = o.trainer;
    if (tr && typeof tr === 'object' && Number.isFinite(tr.lv) && tr.lv >= 1 && tr.lv <= 5000) {
      t = { lv: tr.lv, xp: Number.isFinite(tr.xp) ? tr.xp : (Number.isFinite(tr.exp) ? tr.exp : null), name: typeof o.name === 'string' ? o.name : null };
    }
  });
  return t;
}

// Pokémon do jogo -> formato interno do Deck
function slimMon(m) {
  return { uid: m.uid ?? null, dex: m.dex, lv: m.lv, shiny: !!m.shiny, form: m.form || null, nick: typeof m.nick === 'string' ? m.nick : '', nature: Number.isInteger(m.nature) && m.nature>=0 && m.nature<25 ? m.nature : null, starSign: m.starSign ?? undefined, ivs: Array.isArray(m.ivs) && m.ivs.length === 6 && m.ivs.every(v=>Number.isInteger(v)&&v>=0&&v<=31) ? m.ivs.slice() : null, moves: Array.isArray(m.moves) ? m.moves.map(x => typeof x === 'object' && x ? (x.id ?? x.move) : x).filter(Number.isInteger).slice(0, 4) : null, fav: !!m.fav };
}

// As listas do jogador carregam snapshots inteiros ou deltas por UID.
// Um delta incompleto nunca pode substituir a lista por uma equipe parcial.
const uidKey = u => (typeof u==='string' && u.length>0 && u.length<=200 || Number.isSafeInteger(u)) ? String(u) : null;
function fullList(arr,max=Infinity) {
  if (!Array.isArray(arr)) return null;
  const rows=arr.filter(x=>x!==null); // slots vazios explícitos
  if (rows.length>max || !rows.every(isMon)) return null;
  const ids=rows.map(m=>uidKey(m.uid)).filter(x=>x!==null);
  if(new Set(ids).size!==ids.length)return null;
  return rows.map(slimMon);
}
function deltaList(list, delta, max=Infinity) {
  if (Array.isArray(delta)) return fullList(delta,max);
  if (!delta || typeof delta!=='object') return null;
  for(const key of ['del','set','order'])if(Object.hasOwn(delta,key)&&!Array.isArray(delta[key]))return null;
  if(!['del','set','order','hp'].some(k=>Object.hasOwn(delta,k)))return null;
  const ids=new Set(), out=[];
  for(const m of list){const id=uidKey(m.uid);if(id===null||ids.has(id))return null;ids.add(id);out.push(m);}
  const del=new Set((delta.del||[]).map(uidKey));if(del.has(null))return null;
  let next=out.filter(m=>!del.has(uidKey(m.uid)));
  for (const m of delta.set||[]) {
    const id=uidKey(m?.uid);if(id===null)return null;
    const k=next.findIndex(x=>uidKey(x.uid)===id), old=k>=0?next[k]:null;
    // A atualização pode trazer só nível/movimentos/etc. Não apague os demais atributos.
    const merged=old?{...old,...m}:m;
    if(!isMon(merged))return null;
    const v=slimMon(merged);if(k>=0)next[k]=v;else next.push(v);
  }
  if (delta.order) {
    const order=delta.order.filter(x=>x!==null).map(uidKey),map=new Map(next.map(m=>[uidKey(m.uid),m]));
    if(order.includes(null)||new Set(order).size!==order.length||order.some(id=>!map.has(id)))return null;
    // A ordem do servidor é autoritativa quando todos os UIDs são conhecidos.
    // Se falta algum UID, preservamos a lista anterior e aguardamos snapshot.
    next=order.map(id=>map.get(id));
  }
  return next.length<=max?next:null;
}
function applyDelta(list,delta){return deltaList(list,delta)??list;}

// A primeira leitura completa de cada lista valida o cache desta conexão.
// Após lacuna/desconexão, somente snapshots validam novamente o cache.
function invalidateCollection(col){if(col){col.partyReady=false;col.boxReady=false;}}
function updateCollection(col, msg) {
  if (!msg || !['welcome','me'].includes(msg.t)) return false;
  let changed=false;
  for(const [name,max] of [['party',6],['box',Infinity]]){
    const ready=name+'Ready';
    const inner=msg.me && typeof msg.me==='object' && Object.hasOwn(msg.me,name);
    const outer=Object.hasOwn(msg,name);
    if(!inner&&!outer)continue;
    // Se o mesmo envelope contém uma lista inteira e um delta, use a lista inteira.
    const raw=inner&&Array.isArray(msg.me[name])?msg.me[name]:outer&&Array.isArray(msg[name])?msg[name]:inner?msg.me[name]:msg[name];
    const full=Array.isArray(raw);
    if(!full&&col[ready]===false)continue;
    if(!full&&raw&&typeof raw==='object'&&Object.hasOwn(raw,'hp')&&!['del','set','order'].some(k=>Object.hasOwn(raw,k)))continue;
    const next=full?fullList(raw,max):deltaList(col[name]||[],raw,max);
    if(next===null){if(col[ready]!==false){col[ready]=false;changed=true;}continue;}
    if(full&&col[ready]!==true){col[ready]=true;changed=true;}
    // hp-only e retransmissões não exigem gravação/atualização desnecessária.
    if(JSON.stringify(col[name]||[])!==JSON.stringify(next)){col[name]=next;changed=true;}
  }
  return changed;
}

function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }

// Regra do radar: { dex, shinyOnly, maxPrice, maxGems, minIv, minLv, on }
function matchRule(rule, l) {
  if (!rule || rule.on === false) return false;
  if (rule.dex && +rule.dex !== l.dex) return false;
  if (rule.shinyOnly !== false && !l.shiny) return false;
  const priceOk = rule.maxPrice ? (l.price !== null && l.price <= rule.maxPrice) : null;
  const gemsOk = rule.maxGems ? (l.gems !== null && l.gems <= rule.maxGems) : null;
  if (priceOk === false && gemsOk !== true) return false;
  if (gemsOk === false && priceOk !== true) return false;
  if (rule.minIv && (l.iv === null || l.iv < rule.minIv)) return false;
  if (rule.minLv && l.lv < rule.minLv) return false;
  return true;
}


// ---------- Eventos de caça: shiny que apareceu, Pokébola lançada, Analisador do jogo ----------
// ctx por conta: { you: id do seu treinador no mapa, ents: Map(id -> selvagem) }
function newCtx() { return { you: null, ents: new Map(), lastShinyAdd: 0 }; }
function extractEvents(msg, ctx) {
  const out = [];
  if (!msg || typeof msg !== 'object') return out;
  const t = msg.t;
  if (t === 'welcome' && typeof msg.you === 'string') ctx.you = msg.you;
  else if (t === 'add' && msg.e && typeof msg.e === 'object' && msg.e.k === 'w' && Number.isInteger(msg.e.dex)) {
    const e = msg.e, w = { dex: e.dex, lv: +e.lv || 0, shiny: !!e.s, ow: e.ow || null, at: Date.now() };
    const known = ctx.ents.has(e.id);
    ctx.ents.set(e.id, w);
    if (known) return out;                                    // o mesmo selvagem reapareceu na tela
    if (ctx.ents.size > 600) ctx.ents.delete(ctx.ents.keys().next().value);
    // shiny que nasceu para você (ow = dono do selvagem); sem dono conhecido também conta
    if (w.shiny && (!w.ow || !ctx.you || w.ow === ctx.you)) { ctx.lastShinyAdd = Date.now(); out.push({ kind: 'shiny', dex: w.dex, lv: w.lv }); }
  } else if (t === 'shinySeen') {
    if (Date.now() - ctx.lastShinyAdd > 4000) out.push({ kind: 'shiny', dex: null, lv: null });
  } else if (t === 'ball' && typeof msg.to === 'string') {
    if (ctx.you && msg.from !== ctx.you) return out;          // bola de outro jogador
    const w = ctx.ents.get(msg.to) || {};
    out.push({ kind: msg.ok ? 'catch' : 'escape', own: !!ctx.you && msg.from === ctx.you, target: msg.to, dex: w.dex ?? null, lv: w.lv ?? null, shiny: !!w.shiny, ball: typeof msg.ball === 'string' ? msg.ball : null, shakes: +msg.shakes || 0 });
  } else if (t === 'analyzer' && msg.s && typeof msg.s === 'object' && typeof msg.s.where === 'string') {
    const a = msg.s, n = v => Number.isFinite(+v) ? +v : 0;
    out.push({ kind: 'session', where: a.where, start: n(a.start), ms: n(a.ms), offMs: n(a.offMs), kills: n(a.kills), exp: n(a.exp), monExp: n(a.monExp), shinySeen: n(a.shinySeen), shinyCaught: n(a.shinyCaught), caught: n(a.nCaught) });
  }
  return out;
}

// Perfil do treinador: insígnias por região e VIP. Inteiro no welcome; o "me" traz só o que mudou (ex.: insígnia nova)
function extractProfile(msg) {
  if (!msg || (msg.t !== 'welcome' && msg.t !== 'me') || !msg.me || typeof msg.me !== 'object') return null;
  const me = msg.me, full = msg.t === 'welcome', out = {};
  const by = me.badgesBy && typeof me.badgesBy === 'object' ? me.badgesBy : null;
  if (full || by) { out.badges = {}; for (const [r, v] of Object.entries(by || {})) if (Array.isArray(v)) out.badges[r] = Math.min(8, v.length); }
  // Hoenn fica fora do badgesBy: o jogo guarda as insígnias de lá em me.badges
  if (Array.isArray(me.badges)) (out.badges || (out.badges = {})).hoenn = Math.min(8, me.badges.length);
  if (full || 'vipUntil' in me) out.vipUntil = Number.isFinite(+me.vipUntil) ? +me.vipUntil : 0;
  return Object.keys(out).length ? out : null;
}

// Ovos: o save do jogo traz `eggs` (ovos de acasalamento; `inc` = incubadora, `incAt` = quando entrou)
// e `incubator` (Ovo Misterioso na Incubadora Shiny; `at` = quando entrou). Chega inteiro no welcome
// e como remendo (só as chaves que mudaram) nas mensagens "me".
function extractEggs(msg) {
  if (!msg || typeof msg !== 'object' || !msg.me || typeof msg.me !== 'object') return null;
  const me = msg.me, full = msg.t === 'welcome';
  if (!full && msg.t !== 'me') return null;
  const out = {};
  if (full || 'eggs' in me) out.eggs = (Array.isArray(me.eggs) ? me.eggs : []).filter(e => e && typeof e === 'object').slice(0, 50)
    .map(e => ({ id: String(e.id ?? e.uid ?? ''), inc: typeof e.inc === 'string' ? e.inc : null, incAt: Number.isFinite(+e.incAt) ? +e.incAt : null, shiny: !!(e.shiny || e.shinyEgg), gmax: !!e.gmax }));
  if (full || 'incubator' in me) out.incubator = me.incubator && Number.isFinite(+me.incubator.at) ? { at: +me.incubator.at } : null;
  return Object.keys(out).length ? out : null;
}

// Bolsa: o save traz `bag` ({ item: quantidade }) e o dinheiro (`money`, `gems`, `diamonds`). O jogo manda a bolsa
// inteira sempre que ela muda (welcome e remendo "me"), então dá para trocar a cópia de uma vez.
function extractBag(msg) {
  if (!msg || typeof msg !== 'object' || !msg.me || typeof msg.me !== 'object' || (msg.t !== 'welcome' && msg.t !== 'me')) return null;
  const me = msg.me, out = {};
  if (me.bag && typeof me.bag === 'object' && !Array.isArray(me.bag)) {
    out.items = {};
    for (const [k, v] of Object.entries(me.bag).slice(0, 600)) if (/^[a-z0-9-]{1,40}$/.test(k) && Number.isFinite(+v) && +v > 0) out.items[k] = Math.floor(+v);
  }
  for (const k of ['money', 'gems', 'diamonds']) if (Number.isFinite(+me[k]) && me[k] !== null && me[k] !== '') out[k] = +me[k];
  return Object.keys(out).length ? out : null;
}

module.exports = { extractBag, extractEggs, newCtx, extractEvents, extractProfile, parseFrame, extractListings, extractTeam, extractTrainer, matchRule, norm, applyDelta, updateCollection, invalidateCollection, slimMon };
