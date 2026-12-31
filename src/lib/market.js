'use strict';
/* Usado no processo principal (require) e na interface (<script>). */
// Mercado RMT: guarda os anúncios que o jogo mostrou nas contas e aplica os filtros da tela.
// Só leitura: nada é pedido ao servidor e nada é comprado.

const KEEP_MS = 30 * 60000;   // anúncio que não aparece há 30 min sai da lista (pode já ter sido vendido)
const MAX = 3000;
const keyOf = l => (l.kind === 'item' ? 'i:' : 'm:') + l.id;

// Junta os anúncios lidos. `item`: a mensagem trouxe TODAS as ofertas desse item, então as que sumiram foram vendidas.
function mergeMarket(map, listings, { account = 0, now = Date.now(), item = null } = {}) {
  if (item) for (const [k, l] of map) if (l.kind === 'item' && l.item === item) map.delete(k);
  for (const l of listings) map.set(keyOf(l), { ...l, account, seenAt: now });
  pruneMarket(map, now);
  return map;
}
function pruneMarket(map, now = Date.now()) {
  for (const [k, l] of map) if (now - l.seenAt > KEEP_MS || (l.expires && l.expires <= now)) map.delete(k);
  if (map.size > MAX) for (const [k] of [...map].sort((a, b) => a[1].seenAt - b[1].seenAt).slice(0, map.size - MAX)) map.delete(k);
}

const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const SORTS = {
  new: (a, b) => (b.at || 0) - (a.at || 0) || b.seenAt - a.seenAt,
  price: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || 0,
  gems: (a, b) => (a.gems ?? Infinity) - (b.gems ?? Infinity) || 0,
  lv: (a, b) => (b.lv || 0) - (a.lv || 0),
  iv: (a, b) => (b.iv ?? -1) - (a.iv ?? -1),
};
// f: { kind:'mon'|'item', q, cur:'all'|'money'|'gems', shiny, maxPrice, maxGems, minIv, minLv, sort }; nameOf(anúncio) -> nome
function filterMarket(list, f, nameOf) {
  const q = plain(f.q), kind = f.kind || 'mon';
  const out = list.filter(l => {
    if (l.kind !== kind) return false;
    if (f.cur === 'money' && l.price === null) return false;
    if (f.cur === 'gems' && l.gems === null) return false;
    // com limite nas duas moedas, basta caber em uma delas
    const useP = f.maxPrice && f.cur !== 'gems', useG = f.maxGems && f.cur !== 'money';
    if (useP || useG) { if (!(useP && l.price !== null && l.price <= f.maxPrice) && !(useG && l.gems !== null && l.gems <= f.maxGems)) return false; }
    if (kind === 'mon') {
      if (f.shiny && !l.shiny) return false;
      if (f.minIv && (l.iv === null || l.iv < f.minIv)) return false;
      if (f.minLv && l.lv < f.minLv) return false;
    }
    return !q || plain(nameOf(l)).includes(q) || plain(l.seller).includes(q);
  });
  const by = SORTS[kind === 'item' && (f.sort === 'lv' || f.sort === 'iv') ? 'new' : f.sort] || SORTS.new;
  // Infinity - Infinity dá NaN: os sem preço na moeda ficam no fim, na ordem de chegada
  return out.sort((a, b) => { const r = by(a, b); return Number.isNaN(r) ? SORTS.new(a, b) : r; });
}

const SkyMarket = { KEEP_MS, mergeMarket, pruneMarket, filterMarket };
if (typeof module !== 'undefined' && module.exports) module.exports = SkyMarket; else globalThis.SkyMarket = SkyMarket;
