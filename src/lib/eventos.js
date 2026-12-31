'use strict';
/* Usado no processo principal (require) e na interface (<script>). */
// Raids e eventos do pokeAFK. Dois tipos de dado:
//  - horário fixo, igual ao do cliente do jogo (conferido em 23/12/2026): dá para avisar com as contas fechadas;
//  - o que o jogo manda para uma conta aberta (raid da guilda, invasão extra, bônus mundial, evento pausado).
const H = 36e5, DAY = 24 * H, WEEK = 7 * DAY, MIN = 6e4;
const INV0 = Date.UTC(2026, 10, 25, 23);          // quarta, 20h de Brasília
const INV_MS = 30 * MIN, INV_LV = 60;             // a luta dura 30 min; treinador nível 60 ou mais
const LEND = [145, 244, 245, 243, 249, 382, 383, 384, 250, 377, 378, 379, 380, 381, 386, 146, 144];
const WAR0 = Date.UTC(2026, 10, 15, 23), WAR_MS = 30 * MIN;   // domingo, 20h
const cup = h => Date.UTC(2026, 10, 7, h + 3);    // sábados; as inscrições fecham 1 hora antes
const CUPS = [['autoOpen', 'Copa Anti-AFK', 10], ['random', 'Copa Aleatória', 12], ['draft', 'Copa Draft', 14], ['open', 'Torneio de sábado', 16], ['roulette', 'Copa Roleta', 18], ['n50', 'Copa nível 100', 20]].map(([id, name, h]) => ({ id, name, t0: cup(h) }));
const BUFF = { shiny: 'Bônus de shiny', capture: 'Bônus de captura', xp: 'Bônus de XP', loot: 'Bônus de drop', ascensao: 'Ascensão' };
const KINDS = ['invasao', 'raidguilda', 'guerra', 'copa', 'bonus'];

// próxima vez de um evento semanal; enquanto ele está acontecendo, devolve a de agora
const weekly = (t0, now, dur) => { const k = Math.max(0, Math.floor((now - t0) / WEEK)), at = t0 + k * WEEK; return now < at + dur ? at : at + WEEK; };
const invasionDex = at => LEND[Math.max(0, Math.round((at - INV0) / WEEK)) % LEND.length];

// Lê as mensagens do jogo. Devolve só o que mudou (ou null). `now` = relógio deste PC
function readEvent(msg, now = Date.now()) {
  if (!msg || typeof msg !== 'object') return null;
  const num = v => Number.isFinite(+v) && v !== null && v !== '' ? +v : null, skew = v => num(v) && Math.abs(v - now) < 7 * DAY ? { skew: v - now } : {};
  if (msg.t === 'moltresRaid' && msg.access && msg.access.event && num(msg.access.event.at)) {
    const e = msg.access.event;
    return { ...skew(msg.serverNow), raid: { at: +e.at, phase: String(e.phase || ''), extra: !!e.extra, dex: num(e.dex), free: !!e.free, name: typeof e.name === 'string' ? e.name.slice(0, 60) : '' } };
  }
  if (msg.t === 'guildWar' && msg.state && typeof msg.state === 'object') {
    const s = msg.state; return { war: { enabled: s.enabled !== false, phase: String(s.phase || ''), startedAt: num(s.startedAt), endAt: num(s.endAt), nextAt: num(s.nextAt) } };
  }
  if (msg.t === 'guild' || msg.t === 'guildView') {
    if (msg.t === 'guild' && !msg.info) return { guild: null };                      // conta sem guilda
    const r = msg.info && msg.info.raid; if (!r || typeof r !== 'object' || msg.t !== 'guild') return null;
    return { guild: { at: num(r.at), done: !!r.done, locked: !!r.locked, live: String(r.live || '') } };
  }
  if (msg.t === 'worldBuffs') {
    let l = msg.list; if (typeof l === 'string') { try { l = JSON.parse(l); } catch { l = []; } }
    return { buffs: (Array.isArray(l) ? l : []).filter(b => b && typeof b.id === 'string' && BUFF[b.kind] && num(b.from) && num(b.until)).slice(0, 20).map(b => ({ id: b.id.slice(0, 40), kind: b.kind, pct: num(b.pct) || 0, from: +b.from, until: +b.until })) };
  }
  return null;
}

// Junta o que cada conta leu: a raid da guilda é de cada conta, o resto vale para o servidor todo
function mergeLive(live, i, patch) {
  const { guild, ...rest } = patch;
  Object.assign(live, rest);
  if (guild !== undefined) (live.guilds || (live.guilds = {}))[i] = guild;
  return live;
}

// Lista de eventos agora. state: 'on' (acontecendo) | 'soon' (tem hora) | 'off' (sem dado ou fechado)
function listEvents(now, live = {}, opt = {}) {
  const lvs = opt.levels || [], canLv = !lvs.some(l => l > 0) || lvs.some(l => l >= INV_LV), out = [];   // sem nível lido ainda: não dá para dizer que não pode
  // Invasão Lendária: horário fixo; a extra e o fim antecipado vêm do jogo
  const r = live.raid, fix = weekly(INV0, now, INV_MS), ended = at => r && r.at === at && r.phase === 'over';
  let at = ended(fix) ? fix + WEEK : fix, extra = false, dex = invasionDex(at);
  if (r && !ended(r.at) && r.at + INV_MS > now && (r.at <= at || r.at <= now)) { extra = r.extra; at = r.at; dex = r.dex || invasionDex(at); }
  out.push({ kind: 'invasao', id: 'invasao', name: extra ? 'Invasão Lendária extra' : 'Invasão Lendária', dex, at, end: at + INV_MS, state: now >= at ? 'on' : 'soon', can: canLv, need: `treinador nível ${INV_LV}` });
  // Raid da guilda: a hora é marcada pelo líder, então depende de uma conta aberta
  const gs = Object.values(live.guilds || {}).filter(Boolean), g = gs.filter(x => !x.done && x.at && x.at + 10 * MIN > now).sort((a, b) => a.at - b.at)[0], act = gs.find(x => x.live === 'active');
  out.push({ kind: 'raidguilda', id: 'raidguilda', name: 'Raid da guilda', at: g ? g.at : null, state: act ? 'on' : g ? (now >= g.at ? 'on' : 'soon') : 'off', can: true, why: !Object.keys(live.guilds || {}).length ? 'abra uma conta' : !gs.length ? 'sem guilda' : gs.some(x => x.done) ? 'feita hoje' : 'sem horário' });
  // Guerra de guildas
  const w = live.war, wat = w && w.phase === 'idle' && w.nextAt > now ? w.nextAt : weekly(WAR0, now, WAR_MS), won = w && w.phase === 'active' && (!w.endAt || w.endAt > now);
  if (!w || w.enabled) out.push({ kind: 'guerra', id: 'guerra', name: 'Guerra de guildas', at: wat, end: won && w.endAt || wat + WAR_MS, state: won || now >= wat ? 'on' : 'soon', can: true });
  // Copas: a mais próxima com inscrição aberta
  const cups = CUPS.map(c => { let t = weekly(c.t0, now, 0); if (now > t - H) t += WEEK; return { ...c, at: t, close: t - H }; }).sort((a, b) => a.at - b.at);
  out.push({ kind: 'copa', id: 'copa:' + cups[0].id, name: cups[0].name, at: cups[0].at, close: cups[0].close, state: 'soon', can: true });
  // Bônus mundiais
  const bs = (live.buffs || []).filter(b => b.until > now).sort((a, b) => a.from - b.from);
  if (bs.length) for (const b of bs) out.push({ kind: 'bonus', id: 'bonus:' + b.id, name: `${BUFF[b.kind]}${b.pct ? ` +${b.pct}%` : ''}`, at: b.from, end: b.until, state: now >= b.from ? 'on' : 'soon', can: true });
  else out.push({ kind: 'bonus', id: 'bonus', name: 'Bônus mundial', at: null, state: 'off', why: live.buffs ? 'sem bônus' : 'abra uma conta', can: true });
  return out;
}

// Avisos que valem agora. key = para avisar uma vez só; o aviso perde a validade depois de um tempo (app aberto tarde não avisa atrasado)
function dueNotices(now, live, opt = {}) {
  const out = [], off = opt.off || [], within = (t, ms) => t && now >= t && now < t + ms;
  const hm = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  for (const e of listEvents(now, live, opt)) {
    if (off.includes(e.kind)) continue;
    const day = e.at ? Math.round(e.at / MIN) : 0, push = (k, title, text) => out.push({ key: `${e.id}|${k}|${day}`, kind: e.kind, title, text, dex: e.dex || null });
    if (e.kind === 'invasao') {
      if (opt.onlyCan && !e.can) continue;
      const who = opt.nameOf ? opt.nameOf(e.dex) : 'O lendário';
      if (within(e.at - 10 * MIN, 10 * MIN)) push('soon', `${e.name} às ${hm(e.at)}`, `${who} aparece em ${Math.max(1, Math.ceil((e.at - now) / MIN))} min.${e.can ? '' : ` Precisa de ${e.need}.`}`);
      else if (within(e.at, INV_MS)) push('open', `${e.name} aberta!`, `${who} apareceu.${e.can ? ' Ainda dá para entrar.' : ` Precisa de ${e.need}.`}`);
    } else if (e.kind === 'raidguilda') {
      if (e.at && within(e.at - 10 * MIN, 10 * MIN)) push('soon', 'Raid da guilda', `Começa em ${Math.max(1, Math.ceil((e.at - now) / MIN))} min.`);
      else if (e.state === 'on') push('open', 'Raid da guilda começou!', 'A luta está acontecendo agora.');
    } else if (e.kind === 'guerra') {
      if (within(e.at - 10 * MIN, 10 * MIN)) push('soon', 'Guerra de guildas', `Começa em ${Math.max(1, Math.ceil((e.at - now) / MIN))} min.`);
      else if (e.state === 'on') push('open', 'Guerra de guildas aberta!', `Vai até ${hm(e.end)}.`);
    } else if (e.kind === 'copa') {
      if (within(e.close - H, H)) push('close', e.name, `As inscrições fecham às ${hm(e.close)}. Começa às ${hm(e.at)}.`);
    } else if (e.kind === 'bonus' && e.state === 'on') push('on', e.name, `Está valendo até ${hm(e.end)}.`);
  }
  return out;
}

const SkyEventos = { readEvent, mergeLive, listEvents, dueNotices, invasionDex, KINDS, INV_LV };
if (typeof module !== 'undefined' && module.exports) module.exports = SkyEventos; else globalThis.SkyEventos = SkyEventos;
