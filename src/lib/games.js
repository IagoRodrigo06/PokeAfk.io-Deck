'use strict';
// Jogos: pokeAFK (integrado, nas 4 contas da aba Contas) e os painéis que a pessoa cria, cada um com as próprias 4 contas.
// Outros jogos só ganham a central (4 contas, grade, zoom, som, reabrir sozinho). Leitura de caça,
// histórico, radar, ovos e sincronização de cliques são do pokeAFK: as regras de outros jogos a gente não conhece.

const POKE_URL = 'https://pokeafk.io/';
const POKE = { id: 'pokeafk', kind: 'pokeafk', name: 'pokeAFK', url: POKE_URL };
// Login com Google/Discord/etc. passa por domínios próprios no caminho
const LOGIN_HOSTS = [/^challenges\.cloudflare\.com$/, /(^|\.)google\.com(\.br)?$/, /(^|\.)gstatic\.com$/, /(^|\.)googleusercontent\.com$/, /^accounts\.youtube\.com$/, /(^|\.)discord(app)?\.com$/,
  /(^|\.)facebook\.com$/, /(^|\.)twitch\.tv$/, /^appleid\.apple\.com$/, /(^|\.)x\.com$/, /(^|\.)twitter\.com$/, /(^|\.)steamcommunity\.com$/, /^login\.(live|microsoftonline)\.com$/, /(^|\.)hcaptcha\.com$/, /(^|\.)recaptcha\.net$/];
const POKE_HOSTS = [/(^|\.)pokeafk\.io$/, ...LOGIN_HOSTS.slice(0, 6)];

// meujogo.com.br → meujogo.com.br; play.meujogo.com → meujogo.com
const baseDomain = h => { const p = h.split('.'); return p.slice(p.length > 2 && p[p.length - 1].length === 2 && p[p.length - 2].length <= 3 ? -3 : -2).join('.'); };

// Só https e endereço público com domínio (nada de localhost, IP, arquivo ou usuário:senha no link)
function cleanGameUrl(raw) {
  const txt = String(raw ?? '').trim(); if (!txt) return null;
  let u; try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(txt) ? txt : 'https://' + txt); } catch { return null; }
  if (u.protocol !== 'https:' || !u.hostname.includes('.') || /^(localhost|[\d.]+|\[.*\])$/i.test(u.hostname) || /\.(local|localhost|internal)$/i.test(u.hostname) || u.username || u.password) return null;
  return u.href;
}

// As 4 contas de um painel (apelido, zoom, abrir ao iniciar) e a grade
function cleanAccounts(list) {
  return [0, 1, 2, 3].map(i => { const a = (Array.isArray(list) && list[i]) || {}, z = +a.zoom; return { name: String(a.name || '').trim().slice(0, 24) || 'Conta ' + (i + 1), zoom: z >= 0.4 && z <= 1.2 ? z : 0.67, autostart: !!a.autostart }; });
}
const cleanLayout = l => ({ mode: l && l.mode === 'focus' ? 'focus' : 'grid', focus: l && [0, 1, 2, 3].includes(l.focus) ? l.focus : 0 });

// Até a 2.5.2 o outro jogo ocupava uma das 4 contas do pokeAFK: agora vai para o painel dele e a conta volta ao pokeAFK
function migrateGames(data) {
  data.games = cleanGames(data.games);
  (data.accounts || []).forEach((acc, i) => {
    if (!acc.game || acc.game === 'pokeafk') return;
    const g = data.games.find(x => x.id === acc.game);
    if (g) g.accounts[i] = cleanAccounts([acc])[0];
    acc.game = 'pokeafk'; acc.autostart = false;
  });
  return data;
}

function cleanGames(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).slice(0, 30)
    .map(g => ({ id: String(g && g.id || '').replace(/[^a-z0-9-]/gi, '').slice(0, 24), name: String(g && g.name || '').trim().slice(0, 30), url: cleanGameUrl(g && g.url), accounts: cleanAccounts(g && g.accounts), layout: cleanLayout(g && g.layout) }))
    .filter(g => g.id && g.id !== 'pokeafk' && g.name && g.url && !/(^|\.)pokeafk\.io$/i.test(new URL(g.url).hostname) && !seen.has(g.id) && seen.add(g.id));
}

function gameFor(account, games) {
  const id = account && account.game || 'pokeafk';
  const g = id !== 'pokeafk' && (games || []).find(x => x.id === id);
  return g ? { ...g, kind: 'custom' } : POKE;
}

function hostAllowed(game, url) {
  let h; try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) return false; h = u.hostname; } catch { return false; }
  if (game.kind === 'pokeafk') return POKE_HOSTS.some(r => r.test(h));
  const b = baseDomain(new URL(game.url).hostname);
  return h === b || h.endsWith('.' + b) || LOGIN_HOSTS.some(r => r.test(h));
}

module.exports = { migrateGames, POKE, POKE_URL, baseDomain, cleanGameUrl, cleanGames, gameFor, hostAllowed };
