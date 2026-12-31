'use strict';
/* Usado no processo principal (require) e na interface (<script>). */
// Contas de farm: sessões medidas (com desmaios e tempo parado), risco do modelo e recomendações.

// Faixas de risco a partir do dano que o time leva por abate (fração do HP).
// 0,25 é o limite que o recomendador do jogo chama de seguro; 0,5 é o "perigo" da cura automática do jogo.
const RISK = [
  { max: 0.25, key: 'seguro', label: 'Seguro' },
  { max: 0.5, key: 'moderado', label: 'Moderado' },
  { max: 0.85, key: 'alto', label: 'Alto' },
  { max: Infinity, key: 'inviavel', label: 'Inviável' },
];
const riskOf = hurt => RISK.find(r => hurt <= r.max);

// Segurança de uma caçada para um Pokémon. Junta as três regras do recomendador do próprio jogo (dano por abate até 25% da vida,
// até 14 s por abate, e folga de nível: 20 níveis acima do selvagem mais forte quando vem em bando, 1 quando vem sozinho)
// com o que já aconteceu de verdade: 30 min ou mais ali, com o mesmo Pokémon e no ritmo esperado, provam que ele aguenta.
const GAP = { calm: 1, mob: 20 }, MAX_TTK = 14;
function safety(row, monLv, proven) {
  const base = RISK.indexOf(riskOf(row.hurt)), need = row.pack >= 4 ? GAP.mob : GAP.calm, gap = monLv - (row.top ?? row.lv);
  const why = [];
  if (!(row.kph > 0)) return { idx: 3, risk: RISK[3], gap, need, proven: null, why: ['Os golpes dele não causam dano nesses selvagens.'] };
  if (proven && base < 2) return { idx: 0, risk: RISK[0], gap, need, proven, why: [] };
  let idx = base;
  if (base > 0) why.push(`Perde cerca de ${Math.round(row.hurt * 100)}% da vida por abate. O jogo só chama de segura até 25%.`);
  if (gap < need) { idx = Math.max(idx, 1); why.push(gap < 0 ? `Os selvagens chegam a ${-gap} níveis acima dele.` : `Só ${gap} níveis de folga sobre o selvagem mais forte. O jogo pede ${need} ${row.pack >= 4 ? 'quando eles vêm em bando' : 'aqui'}.`); }
  if ((row.ttkGame ?? row.ttk) > MAX_TTK) { idx = Math.max(idx, 2); why.push('Demora demais para derrubar cada um: eles se juntam em cima dele.'); }
  return { idx, risk: RISK[idx], gap, need, proven: null, why };
}
// Caçadas que o mesmo Pokémon já aguentou: 30 min ou mais, em nível parecido ou menor, com pelo menos 75% do ritmo do modelo
function provenIn(sessions, rows, name, lv) {
  const by = new Map(rows.map(r => [r.id, r])), sum = new Map(), out = new Map();
  for (const s of sameMon(sessions, name, lv)) { if (!s.huntId || !(+s.kills > 0)) continue; const g = sum.get(s.huntId) || { min: 0, kills: 0, deaths: 0 }; g.min += (+s.minutes || 0) + (+s.downMin || 0); g.kills += +s.kills; g.deaths += +s.deaths || 0; sum.set(s.huntId, g); }
  for (const [id, g] of sum) { const r = by.get(id), kph = g.kills * 60 / g.min; if (g.min >= 30 && !g.deaths && r && kph >= r.kph * .75) out.set(id, { min: g.min, kph }); }
  return out;
}

// Cura: o jogo regenera regenPerSec do HP por segundo. O que passar disso sai de poção.
function sustain(row, regenPerSec = 0.01) {
  const regen = regenPerSec * row.ttk;
  const net = Math.max(0, row.hurt - regen);
  return { regenPerKill: regen, potionHpPerHour: net * row.kph, selfSustain: row.hurt <= regen };
}

// Sessão medida: { minutes, xpTrainer, xpMon, kills, deaths, downMin }
function sessionRates(s) {
  const active = Math.max(0, +s.minutes || 0), down = Math.max(0, +s.downMin || 0), total = active + down;
  if (!total) return null;
  const per = v => (v === null || v === undefined || v === '' || !Number.isFinite(+v)) ? null : (+v) * 60 / total;
  return {
    total, active, down,
    trainerXph: per(s.xpTrainer), monXph: per(s.xpMon), kph: per(s.kills), deathsPh: per(s.deaths),
    uptime: total ? active / total : 1,
    xpPerKill: s.kills ? (s.xpTrainer != null && s.xpTrainer !== '' ? +s.xpTrainer / +s.kills : null) : null,
  };
}

// Agrupa as sessões de uma conta por caçada e soma o tempo (taxa = soma XP × 60 / soma minutos)
function aggregate(sessions, key = 'xpTrainer') {
  const map = new Map();
  for (const s of sessions) {
    const v = s[key];
    if (v === null || v === undefined || v === '' || !Number.isFinite(+v)) continue;
    const id = (s.hunt || '?') + '|' + (s.mon || '');
    const total = (+s.minutes || 0) + (+s.downMin || 0);
    if (!total) continue;
    const g = map.get(id) || { hunt: s.hunt, huntId: s.huntId || null, mon: s.mon, xp: 0, min: 0, kills: 0, killsOk: true, deaths: 0, down: 0, rates: [] };
    g.xp += +v; g.min += total; g.down += +s.downMin || 0; g.deaths += +s.deaths || 0;
    if (s.kills === null || s.kills === undefined || s.kills === '') g.killsOk = false; else g.kills += +s.kills;
    g.rates.push(+v * 60 / total);
    map.set(id, g);
  }
  return [...map.values()].map(g => ({
    ...g, rate: g.xp * 60 / g.min, uptime: 1 - g.down / g.min,
    kph: g.killsOk ? g.kills * 60 / g.min : null, deathsPh: g.deaths * 60 / g.min,
    lo: Math.min(...g.rates), hi: Math.max(...g.rates), n: g.rates.length,
    solid: g.rates.length >= 3 && g.min >= 30,
  })).sort((a, b) => b.rate - a.rate);
}

// Recomendação: XP/h do modelo × fator de bônus × tempo em atividade medido (se houver histórico)
function recommend(rows, opt) {
  const o = Object.assign({ trainerLv: 1, monLv: 1, badges: {}, passes: {}, regions: null, maxRisk: 'moderado', boost: 1, history: [], deathPenaltyS: 30, limit: 25, metric: 'trainer', share: 1, proven: null }, opt);
  const maxIdx = RISK.findIndex(r => r.key === o.maxRisk);
  const hist = new Map();
  for (const g of o.history) if (g.huntId) hist.set(g.huntId, g);
  return rows
    .filter(r => !o.regions || o.regions.includes(r.region))
    .filter(r => o.trainerLv >= (r.gate || 0))
    .filter(r => !r.pass || r.region === 'kanto' || o.passes[r.region])
    .filter(r => r.badge < 0 || r.badge <= (o.badges[r.region] ?? 8))
    .filter(r => r.kph > 0)
    .map(r => {
      const safe = safety(r, o.monLv, o.proven && o.proven.get(r.id)), risk = safe.risk, base = (o.metric === 'mon' ? r.mxph * vetMult(o.trainerLv, o.monLv, o.veteran || undefined) * o.share : r.xph) * o.boost;
      // desmaio esperado: só nas faixas alto/inviável; cada um custa deathPenaltyS de tempo parado
      const faintPh = risk.key === 'alto' ? r.kph * Math.min(1, Math.max(0, r.hurt - 0.5) / 0.35) * 0.02 : risk.key === 'inviavel' ? r.kph : 0;
      const modelUptime = Math.max(0, 1 - faintPh * o.deathPenaltyS / 3600);
      const h = hist.get(r.id);
      const uptime = h ? h.uptime : modelUptime;
      return { ...r, risk, safe, xpEff: base * uptime, uptime, faintPh, measured: h ? h.rate : null };
    })
    .filter(r => RISK.findIndex(x => x.key === r.risk.key) <= maxIdx)
    .sort((a, b) => b.xpEff - a.xpEff)
    .slice(0, o.limit);
}

// Bônus de veterano: +bonus a cada perLevels níveis que o treinador está acima do Pokémon (até max)
function vetMult(trainerLv, monLv, v = { perLevels: 10, bonus: 0.1, max: 2 }) {
  const steps = Math.floor(Math.max(0, trainerLv - monLv) / v.perLevels);
  return 1 + Math.min(v.max, steps * v.bonus);
}

// Quem luta: o primeiro da equipe que não passa do nível do treinador (regra do jogo). Sem nenhum, vale o primeiro.
function leadOf(team, trainerLv) {
  const l = team || [];
  return l.find(m => !trainerLv || m.lv <= trainerLv) || l[0] || null;
}

// Sessões do mesmo Pokémon (mesma espécie, nível parecido ou menor), juntas por caçada
const monOf = s => { const m = /^(.*) Nv\. (\d+)/.exec(s.mon || ''); return m ? { name: m[1], lv: +m[2] } : null; };
function sameMon(sessions, name, lv) {
  return (sessions || []).filter(s => { const m = monOf(s); return m && m.name === name && m.lv >= lv * 0.8 && m.lv <= lv * 1.05; }).map(s => ({ ...s, mon: name }));
}

// Identidade do conjunto: espécie + golpes (sem ordem)
const kitOf = m => m && m.dex && m.moves && m.moves.filter(Boolean).length ? m.dex + ':' + m.moves.filter(Boolean).map(Number).sort((a, b) => a - b).join() : null;

// Ajusta o modelo com o que o Analisador do jogo mediu nesta conta:
//   boost = XP por abate de verdade ÷ XP base (VIP, eventos, guilda…), da sessão mais recente
//   pace  = abates/h de verdade ÷ modelo, em bando e só de caças feitas com o mesmo Pokémon e os mesmos golpes (mediana).
//           Com outros golpes o modelo é outro: comparar os dois faria o conjunto pior parecer melhor.
function calibrate(rows, sessions, mon, trainerLv) {
  const by = new Map(rows.map(r => [r.id, r]));
  const ok = (sessions || []).filter(s => by.has(s.huntId) && +s.kills >= 200 && +s.minutes >= 10);
  const out = { boost: null, boostHunt: null, pace: 1, paceN: 0, share: 1 };
  const last = ok.filter(s => +s.xpTrainer > 0 && by.get(s.huntId).tx > 0).sort((a, b) => (b.t + b.minutes * 6e4) - (a.t + a.minutes * 6e4))[0];
  if (last) { const b = last.xpTrainer / last.kills / by.get(last.huntId).tx; if (b >= 0.5 && b <= 60) { out.boost = b; out.boostHunt = by.get(last.huntId).name; } }
  // Exp. Share ligado: quem luta fica com metade da EXP. Aparece na última caça como XP do Pokémon bem abaixo do XP do treinador
  if (last && +last.xpMon > 0) { const r = by.get(last.huntId), who = monOf(last), q = last.xpMon / last.xpTrainer / (r.mx / r.tx * vetMult(trainerLv || 1, who ? who.lv : trainerLv || 1)); if (q < .8) out.share = Math.max(.2, q); }
  const kit = kitOf(mon), rs = sameMon(ok, mon.name, mon.lv).filter(s => kit && s.kit === kit && by.get(s.huntId).pack >= 4 && by.get(s.huntId).kph > 0)
    .map(s => s.kills * 60 / ((+s.minutes || 0) + (+s.downMin || 0)) / by.get(s.huntId).kph).sort((a, b) => a - b);
  if (rs.length) { const h = rs.length >> 1; out.pace = Math.max(0.4, Math.min(1.6, rs.length % 2 ? rs[h] : (rs[h - 1] + rs[h]) / 2)); out.paceN = rs.length; }
  return out;
}
const MAX_KPH = 3000;   // o mais rápido já medido em bando foi 2.927 abates/h
const withPace = (rows, pace) => rows.map(r => {
  if (r.pack < 4 || pace === 1 || !(r.kph > 0)) return r;
  const f = pace > 1 ? Math.max(1, Math.min(pace, MAX_KPH / r.kph)) : pace;
  return { ...r, kph: r.kph * f, xph: r.xph * f, mxph: r.mxph * f, ttk: r.ttk / f };
});

// Insígnias: as do jogo, e no mínimo as que as caçadas já feitas exigem
function badgesFrom(badges, rows, sessions) {
  const out = { ...badges }, by = new Map(rows.map(r => [r.id, r]));
  for (const s of sessions || []) { const r = by.get(s.huntId); if (s.auto && r && r.badge > (out[r.region] ?? 0)) out[r.region] = r.badge; }
  return out;
}

// Quanto do nível já foi feito (%), pelo XP total
function pctOf(curve, lv, xp) {
  const a = curve[lv - 1], b = curve[lv];
  return Number.isFinite(xp) && b > a && xp >= a && xp <= b ? (xp - a) / (b - a) * 100 : null;
}

// Curva acumulada do jogo: curve[L-1] = XP total para estar no nível L
function xpToLevel(curve, fromLv, pct, toLv) {
  const at = L => curve[Math.max(0, Math.min(curve.length - 1, L - 1))];
  const now = at(fromLv) + (at(fromLv + 1) - at(fromLv)) * (pct || 0) / 100;
  return Math.max(0, at(toLv) - now);
}

// Lê o texto do botão COPIAR do Analisador do jogo
function parseAnalyzer(text) {
  const lines = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/\r?\n/);
  const num = l => { const m = l.match(/(\d[\d.,]*)\s*([^\d]*)/); if (!m) return null; if (!/^\d+(?:[.,]\d{3})*$/.test(m[1])) return null; if (/^(k|mi|m|b|\/h|por hora|%)/.test(m[2].trim())) return null; return +m[1].replace(/\D/g, ''); };
  const find = (re, extra) => { const l = lines.find(x => re.test(x) && (!extra || extra(x)) && !/share/.test(x)); return l ? num(l.replace(/^[^:]*:/, '')) ?? num(l) : null; };
  const out = {
    xpMon: find(/pokemon/, x => /xp|exp/.test(x)),
    xpTrainer: find(/treinador|trainer/, x => /xp|exp/.test(x)),
    kills: find(/derrotados|defeated|abates|kills/),
    deaths: find(/desmai|faint|mortes|deaths/),
  };
  const d = lines.find(l => /tempo|time|duration|duracao|sessao|session/.test(l));
  const hm = d && d.match(/(\d+):(\d\d):(\d\d)/), mm = d && d.match(/(\d+)\s*min/);
  out.minutes = hm ? +(+hm[1] * 60 + +hm[2] + hm[3] / 60).toFixed(3) : mm ? +mm[1] : null;
  return out;
}

const SkyFarm = { safety, provenIn, GAP, kitOf, leadOf, sameMon, calibrate, withPace, badgesFrom, pctOf, RISK, riskOf, sustain, sessionRates, aggregate, recommend, vetMult, xpToLevel, parseAnalyzer };
if (typeof module !== 'undefined' && module.exports) module.exports = SkyFarm; else globalThis.SkyFarm = SkyFarm;
