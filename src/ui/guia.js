'use strict';
// Aba GUIA: guia do iniciante montado a partir da Poképédia oficial (pokeafk.io/pokepedia), dos Termos de Uso
// e das contas do motor do PokeAfk Deck (as fórmulas do próprio cliente do jogo). Dados calculados em guia-data.js.

const GD = window.GUIA_DATA || { calc: { cenarios: [] }, types: { ordem: [], pt: {}, ataque: {} } };
const NAT = ['Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax', 'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky'];
const NAT_STAT = ['Ataque', 'Defesa', 'Velocidade', 'At. Esp.', 'Def. Esp.'];
const natInfo = i => { const up = Math.floor(i / 5), dn = i % 5; return up === dn ? 'neutra' : `+${NAT_STAT[up]} −${NAT_STAT[dn]}`; };
TYPE_PT.crystal = 'Cristal'; TYPE_COLOR.crystal = TYPE_COLOR.crystal || '#9fe8ff';
const TYPES = GD.types.ordem.length ? GD.types.ordem : Object.keys(TYPE_PT);
const eff = (atk, def) => (GD.types.ataque[atk] || {})[def] ?? 1;
const tchip = t => `<span class="ty" style="--t:${TYPE_COLOR[t] || '#777'}">${TYPE_PT[t] || t}</span>`;
const PP = p => `<a class="src" data-pp="${p}">Poképédia: ${esc(p.split('/').pop().replace(/-/g, ' '))} ↗</a>`;

const GUIA_SECOES = [
  { id: 'comeco', nome: 'Começo', ic: '🌱' },
  { id: 'novo', nome: 'Mapas e ovos', ic: '🆕' },
  { id: 'xp', nome: 'Farm de XP', ic: '⚡' },
  { id: 'dinheiro', nome: 'Farm de ₽', ic: '💰' },
  { id: 'contas', nome: 'Contas alts', ic: '👥' },
  { id: 'tier', nome: 'Tier list', ic: '🏆' },
  { id: 'nature', nome: 'Naturezas', ic: '🧬' },
  { id: 'tipos', nome: 'Tipos', ic: '🔥' },
  { id: 'mecanica', nome: 'Mecânicas', ic: '⚙️' },
];
let guiaSec = 'comeco';

const card = (t, body, cls = '') => `<div class="g-card ${cls}"><h3>${t}</h3>${body}</div>`;
const ul = items => `<ul>${items.map(x => `<li>${x}</li>`).join('')}</ul>`;

const GUIA_HTML = {
  novo: () => {
    // Caças em prédios (mapas internos), lidas do cliente do jogo de 21/12/2026
    const M = [
      ['Kanto', 'Power Plant', 'Usina elétrica: Elétrico.', [['Voltorb', 18, 1], ['Magnemite', 23, 1], ['Electrode', 35, 5], ['Magneton', 35, 5], ['Raichu', 45, 5], ['Jolteon', 55, 8], ['Electabuzz', 55, 8]]],
      ['Kanto', 'Pokémon Tower', 'Torre de Lavender: Fantasma.', [['Gastly', 23, 3], ['Haunter', 33, 3]]],
      ['Kanto', 'Pokémon Mansion', 'Mansão de Cinnabar: Veneno, Fogo e mais, em 4 andares.', [['Grimer', 28, 4], ['Koffing', 33, 4], ['Ponyta', 40, 6], ['Weezing', 40, 6], ['Ninetales', 45, 6], ['Pidgeot', 48, 6], ['Nidoking', 50, 6], ['Nidoqueen', 50, 6], ['Muk', 50, 6]]],
      ['Guildas', 'Castelos', 'Caça do castelo de cada cidade de Kanto (Viridian, Pewter, Cerulean, Vermilion, Celadon, Fuchsia, Saffron, Cinnabar).', [['Caça do Castelo', 100, -1]]],
      ['Orre', 'Cipher Lab', 'Região de Orre (treinador 500).', [['Mega Ampharos', 560, -1], ['Mega Manectric', 560, -1], ['Mega Metagross', 560, -1]]],
      ['Orre', 'Citadark Isle', 'Região de Orre (treinador 500).', [['Mega Gengar', 640, -1], ['Mega Banette', 640, -1], ['Mega Houndoom', 640, -1]]],
      ['Nightmare', 'Torre do Nightmare', 'Treinador 1.000. Todos shiny.', [['Gengar', 1030, -1], ['Dusclops', 1030, -1], ['Absol', 1030, -1], ['Umbreon', 1030, -1]]],
      ['Nightmare', 'Mansão do Nightmare', 'Treinador 1.000. Todos shiny.', [['Charizard', 1095, -1], ['Ninetales', 1095, -1], ['Houndoom', 1095, -1], ['Mightyena', 1095, -1]]],
    ];
    const rows = M.map(([reg, nome, nota, hs]) => `<tr><td><b>${nome}</b><br><small class="muted">${reg} · ${nota}</small></td><td>${hs.map(([n, lv, b]) => `${n} <small class="muted">Nv. ${lv}${b > 0 ? ` · ${b}ª insígnia` : ''}</small>`).join('<br>')}</td></tr>`).join('');
    return `
    <div class="g-hero"><div class="k">Atualização do jogo · 21/12/2026</div><div class="t">Caças dentro de prédios e ovos com hora marcada.</div>
    <p>Na versão de 21/12 o jogo passou a tratar estes mapas internos como arenas de caça fechadas. As caças, o XP e a resistência dos selvagens não mudaram: as contas do Farm de XP e da Tier list continuam valendo.</p></div>
    <div class="g-grid">
    ${card('Mapas internos de caça', `<table class="tbl mini g-tab"><thead><tr><th>Mapa</th><th>Caças (nível recomendado)</th></tr></thead><tbody>${rows}</tbody></table>`, 'wide')}
    ${card('Ovos: quanto tempo para chocar', ul([
      '<b>Ovo Misterioso</b> na <b>Incubadora Shiny</b>: 2 dias.',
      'Ovos do acasalamento (Criador): <b>Incubadora Velha</b> 48 h, <b>Incubadora de Ovo</b> 24 h, <b>Incubadora Rápida</b> 12 h.',
      'Até 20 ovos guardados por vez. O resultado do casal do Criador sai em 24 h.',
      '<b>O PokeAfk Deck avisa</b>: quando um ovo de qualquer conta fica pronto, chega uma notificação e o aviso vai para o Histórico. Na grade, a linha da conta mostra 🥚 e quanto falta.',
    ]))}
    </div>`;
  },
  comeco: () => `
    <div class="g-hero"><div class="k">A ideia do jogo</div><div class="t">Seu time caça sozinho, até com o jogo fechado.</div>
    <p>O pokeAFK é um MMO idle: você escolhe a caça, o Pokémon luta no automático e ganha EXP e loot. O seu trabalho é escolher <b>onde</b> caçar, <b>com quem</b> e <b>quando</b> voltar para vender, evoluir e subir de região. O resto roda sozinho.</p></div>
    <div class="g-grid">
    ${card('Primeira hora', ul([
      'Inicial: <b>Charmander, Squirtle ou Bulbasaur</b>, Nv. 5, IV 22 em tudo (132/186) e natureza sorteada. Nunca é shiny.',
      'Kit de começo: 100 Poké Balls, 100 Poções e 20 Reviver (vinculados). Conta nova ganha <b>24 h de VIP</b> uma vez: aproveite para caçar o máximo.',
      'Tutorial: no Instrutor da Rota 1, ligue em AUTOMAÇÕES <b>"Usar Poção abaixo de"</b> e aperte CAÇAR. Depois: 10 abates, 1 captura, vender o loot e vencer o treinador da Rota 1.',
      'Missões 4, 5 e 6: Vara Velha (pescar), 10 Great Balls e 3.000 de EXP para você e para o Pokémon. Vêm logo no começo e valem muito.',
    ]) + PP('guia/primeiros-passos'))}
    ${card('As 10 dicas que mais rendem', ul([
      '<b>Capture espécies novas.</b> A primeira captura de cada espécie dá de 3.000 a 300.000 de EXP de treinador: ×5 nas de Johto e ×8 nas de Hoenn.',
      '<b>Golpe em área é rei.</b> Golpe que acerta 2 ou mais alvos tira 75% em cada um, e as caças de nível alto vêm em bandos.',
      '<b>Golpe corpo a corpo e que segue o alvo nunca é esquivado.</b> Nas faixas 4 a 6, os selvagens esquivam 30% a 50% de projéteis, feixes, cones e áreas.',
      '<b>Entre no jogo todo dia.</b> Com o jogo fechado a caça rende no máximo 24 h; cada entrada libera mais 24 h.',
      '<b>Use a janela MECÂNICAS → Caças.</b> Ela mostra, para cada Pokémon seu, a caça de mais XP/h, a de mais dinheiro (já descontando poções) e a mais segura.',
      '<b>Vença os ginásios na ordem.</b> Cada insígnia libera teleporte e caças novas. A Rota automática, nas MISSÕES, enfrenta os treinadores do caminho por você.',
      '<b>Exp. Share</b> nos Pokémon do banco: quem segura divide metade da EXP de quem luta. Ótimo para subir o time todo.',
      '<b>Centro Pokémon cura de graça</b>, e fora da caça o time recupera 1% da vida por segundo.',
      '<b>Shiny é 1 em 2.000</b> e tem todos os status ×1,5. Nunca venda no balconista: vale 5× o normal no MERCADO.',
      '<b>VIP</b> dá +25% de EXP, captura automática e "Continuar caçando após descansar" (o time descansa e volta sozinho, também offline).',
    ]))}
    ${card('Ordem de progresso', ul([
      '<b>Kanto</b> com as 8 insígnias → <b>Johto</b> (passe de Johto) → <b>Hoenn</b> (passe de Hoenn).',
      '<b>Outland</b> e <b>Batalha da Fronteira</b> a partir do treinador Nv. 300 (caças do Nv. 290 ao 400).',
      '<b>Orre</b> pede treinador Nv. 500 e <b>Nightmare</b>, Nv. 1.000.',
      'Um Pokémon nunca passa do nível do treinador. Teto 100; com o <b>Doce Dourado</b>, 300; com a <b>Semente de Arceus</b>, 1.000.',
      'Laboratório do Elm (treinador Nv. 90): +1 IV em todos os status por etapa, até +10, para sempre.',
    ]) + PP('guia/regioes'))}
    </div>`,

  xp: () => `
    <div class="g-grid">
    ${card('Como a EXP funciona', ul([
      'Cada selvagem derrotado dá EXP pela EXP base da espécie e pelo nível dele. O treinador ganha <b>10% a mais</b> que o Pokémon.',
      '<b>Treinador experiente:</b> +10% de EXP do Pokémon a cada 10 níveis que você está acima dele, até ×3.',
      'Batalhas contra treinadores, líderes e Liga dão EXP (nunca dinheiro). Chefes, Ranqueada e duelos não dão EXP.',
      'Acima do Nv. 225, cada nível do treinador pede 30% a mais. Do 340 ao 400, +2,18% por nível.',
    ]) + PP('guia/experiencia'))}
    ${card('Some os bônus (até +125%)', `<table class="tbl mini"><tbody>
      <tr><td>Boost de XP (loja/Passe)</td><td class="n">+50%</td></tr><tr><td>VIP</td><td class="n">+25%</td></tr>
      <tr><td>Boost da Guilda (gold doado na semana)</td><td class="n">até +10%</td></tr><tr><td>Live de parceiro (Twitch/Kick)</td><td class="n">+10%</td></tr>
      <tr><td>Hora do castelo de Cerulean (guilda dona)</td><td class="n">+10%</td></tr><tr><td>Boost do Clã (Pedido do Clã)</td><td class="n">+10%</td></tr>
      <tr><td>Voto no TopIdle (12 h por voto)</td><td class="n">+5%</td></tr><tr><td>Discord vinculado</td><td class="n">+5%</td></tr>
      <tr><td>Buff de mundo</td><td class="n">o do evento</td></tr></tbody></table>
      <p class="fine">Os grátis que todo mundo deve ter ligados: <b>votar no TopIdle</b> a cada 12 h e <b>vincular o Discord</b>. A EXP da primeira captura e das missões não recebe bônus.</p>`)}
    ${card('Escolhendo a caça', ul([
      'O que manda é <b>abates por hora × EXP por abate</b>. Um abate leva no mínimo 1,8 s (2,6 s quando vem bando): passar disso é força sobrando.',
      'Se o seu Pokémon já mata no tempo mínimo, suba para uma caça de nível maior, que dá mais EXP por abate, até o dano começar a pesar.',
      'Dano por abate até ~25% da vida é seguro. Acima de 50%, os desmaios e as curas comem o tempo ganho.',
      'Faixa 6 (Nv. recomendado 56+): 9 selvagens por treinador, em bandos de 2 ou 3, cada um batendo 17% do normal. É onde golpe em área brilha.',
      '<b>No PokeAfk Deck:</b> a aba <b>Hunts</b> simula o seu Pokémon em todas as caças e mostra XP/h, risco e tempo até o próximo nível. "Comparar todos os meus Pokémon" acha o melhor do seu time.',
    ]) + `<button class="ghost sm" data-go="hunts">Abrir Hunts →</button>`)}
    ${card('EXP longe do jogo', ul([
      'Por uns 5 minutos depois de fechar a aba, a caça segue ao vivo. O resto é calculado no seu próximo login.',
      'Fechado, rende no máximo <b>24 h</b>; cada entrada libera mais 24 h. Entre pelo menos uma vez por dia.',
      'Sem VIP, a caça acaba quando o time inteiro desmaia. Com VIP e "Continuar caçando após descansar", ele descansa e volta.',
      'Ligue <b>Reviver ao desmaiar</b> e <b>Usar Poção abaixo de 50%</b> em AUTOMAÇÕES antes de sair.',
    ]) + PP('guia/caca'))}
    ${card('Subindo o time inteiro', ul([
      '<b>Exp. Share:</b> cada um que segura divide metade da EXP de quem lutou. Missão 35 (vencer o Blue) ou 50 diamantes.',
      '<b>Faixa do Sensei:</b> um Pokémon acima do seu nível luta no seu nível, sem perder IV nem natureza.',
      'Pokémon com Semente de Arceus ganha só 10% da EXP em Kanto, Johto, Hoenn e castelos: suba ele na Outland e adiante.',
    ]))}
    </div>`,

  dinheiro: () => `
    <div class="g-grid">
    ${card('De onde vem o ₽', ul([
      'Selvagens <b>não dão dinheiro</b>: dão EXP e loot. O ₽ vem de <b>vender loot</b>, <b>vender Pokémon</b> ao balconista, vender no <b>MERCADO</b> e de missões.',
      'Passe de Batalha também paga: ₽ 815 mil por ciclo no grátis e mais ₽ 5 milhões no Premium.',
    ]) + PP('guia/economia'))}
    ${card('Rotina de dinheiro', ul([
      '<b>VENDER LOOT</b> na Poké Mart vende de uma vez tesouros, materiais e frutas. Ele não mexe em bolas, curas, Escama Coração nem pedras.',
      '<b>Pedras de evolução</b> e a <b>Escama Coração</b> (rara, de Johto em diante) valem mais no MERCADO do que no balconista. A escama só vende no MERCADO.',
      'Em Kanto, Pokémon básicos não soltam pedras: os evoluídos e os fortes sem evolução, sim.',
      '<b>Venda Pokémon repetidos do PC</b>: o valor vem do nível e do grupo da espécie. Shiny e favoritos não são vendidos, e a última venda pode ser desfeita por 1 hora.',
      'Abaixo do treinador Nv. 20, as caças de Caterpie, Weedle, Pidgey, Rattata, Spearow e Mankey têm drop cheio. Depois disso, vale 25% da tabela.',
    ]))}
    ${card('Gastar menos é ganhar mais', ul([
      'Cada cura dá PS fixo: fruta 10, Poção 20, Superpoção 60, Hiperpoção 200, com espera de 7 s entre elas. Em nível alto, a Poção comum quase não faz diferença.',
      'Caça com dano alto queima poção e Reviver. A janela MECÂNICAS → Caças mostra a de mais dinheiro <b>já descontando as poções</b>.',
      'O Centro Pokémon cura de graça. Pare a caça para curar entre sessões em vez de gastar poção.',
      'Bolas: Poké ₽ 5 · Great ₽ 20 (Nv. 20) · Super ₽ 60 (Nv. 30) · Ultra ₽ 130 (Nv. 40).',
    ]))}
    ${card('MERCADO', ul([
      'Taxa de <b>5%</b> para quem vende; anunciar e retirar é grátis. Comece com 10 anúncios ao mesmo tempo.',
      'Shiny vale 5× o normal; IV Tier 1 (163+) aparece 1 em cada ~922 selvagens. Os dois vendem bem.',
      'Gemas: 100 gemas = 1 USDT. O saque tem taxa de 10% e é revisado à mão.',
      '<b>Compra automática no MERCADO dá bloqueio permanente do comércio.</b> Compre sempre com a sua mão. O radar do PokeAfk Deck só avisa.',
    ]) + `<button class="ghost sm" data-go="radar">Abrir o Radar →</button>`)}
    </div>`,

  contas: () => `
    <div class="g-alert"><b>Regra dos Termos de Uso:</b> cada pessoa pode ter até <b>4 contas</b>, e até 4 podem ficar online na mesma rede. <b>É proibido passar ₽, gemas, Pokémon ou itens entre as suas contas</b> para juntar valor numa conta só. A punição é o bloqueio do comércio de <b>todas</b> elas e a recusa dos saques. Também vale uma aba do jogo por perfil de navegador (o PokeAfk Deck já dá um perfil separado para cada conta).</div>
    <div class="g-grid">
    ${card('Para que servem as alts', ul([
      '<b>Mais encontros de shiny.</b> Shiny é 1 em 2.000 por selvagem: 4 contas caçando são 4× mais selvagens por hora, e cada shiny é da conta que pegou.',
      '<b>Mais primeiras capturas.</b> Cada conta ganha a EXP de primeira captura de cada espécie.',
      '<b>Testar caças e times</b> sem arriscar a principal.',
      '<b>Mais loot para vender</b>: cada conta vende o próprio loot e usa o próprio dinheiro.',
    ]))}
    ${card('Estratégia que respeita as regras', ul([
      'Cada alt é uma conta independente: o dinheiro, os itens e os Pokémon de cada uma ficam nela.',
      'Divida as caças: cada conta numa região ou num tipo de shiny que você quer. Assim nenhuma disputa a mesma arena.',
      'Use a grade 2×2, o <b>ATUALIZAR TODAS</b> e o <b>Histórico por conta</b> do PokeAfk Deck para ver quem está rendendo.',
      'Ligue "Reviver ao desmaiar" e as curas em todas antes de sair. Elas caçam fechadas até 24 h.',
      'A <b>Sincronização</b> do PokeAfk Deck serve para navegar nas 4 ao mesmo tempo. Ela trava compra, venda, troca e envio. Mesmo assim, faça cada negociação em uma conta só, com calma.',
    ]))}
    ${card('O que não fazer', ul([
      'Não mande Pokémon, itens, ₽ nem gemas de uma conta sua para outra, nem por troca, nem por ENVIAR, nem comprando um anúncio da própria alt.',
      'Não passe de 4 contas.',
      'Não use programa que compra no MERCADO sozinho.',
      'Não venda contas: o chat pune venda de conta.',
    ]))}
    </div>`,

  tier: () => {
    const cs = GD.calc.cenarios || [];
    if (!cs.length) return '<p class="empty">Tier list ainda não gerada.</p>';
    return `<div class="g-hero slim"><div class="k">Tier list · ${cs[0].list.length} Pokémon do jogo</div>
      <p><b>Farm de XP</b>: quem rende mais nas 5 melhores caças seguras, descontando o dano que leva. <b>Força geral</b>: dano do moveset coringa contra todos os tipos, somado à resistência. Clique em um Pokémon para ver os golpes e a natureza dele.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><div class="seg" id="tMode"><button data-m="tf" class="${tierState.m === 'tf' ? 'on' : ''}">⚡ Farm de XP</button><button data-m="tw" class="${tierState.m === 'tw' ? 'on' : ''}">🃏 Força geral</button></div>
      <div class="seg" id="tScen">${cs.map((c, k) => `<button data-k="${k}" class="${k === tierState.k ? 'on' : ''}">${esc(c.label)}</button>`).join('')}</div></div>
      <div class="g-filt" style="margin-top:10px"><select id="tType"><option value="">Todos os tipos</option>${TYPES.filter(t => t !== 'crystal').map(t => `<option value="${t}" ${tierState.type === t ? 'selected' : ''}>${TYPE_PT[t]}</option>`).join('')}</select>
      <input id="tFind" placeholder="Procurar Pokémon…" value="${esc(tierState.q || '')}"><label class="check" style="margin:0"><input type="checkbox" id="tFinal" ${tierState.fin ? 'checked' : ''}> só formas finais</label><label class="check" style="margin:0"><input type="checkbox" id="tLend" ${tierState.lend ? 'checked' : ''}> mostrar lendários</label></div></div>
      <div id="tOut"></div>
      <p class="fine">Condições: ${esc(GD.calc.regra || '')} Os níveis 350 e 450 contam os TMs de Sinnoh; os outros, não.</p>`;
  },

  nature: () => {
    return `<div class="g-grid">
    ${card('Como a natureza funciona', ul([
      'São 25: aumenta um status em <b>10%</b> e diminui outro em 10%. As 5 neutras (Hardy, Docile, Serious, Bashful, Quirky) não mudam nada. Nunca mexe nos PS.',
      'Atacante físico (golpes como Earthquake, Waterfall, Brick Break): <b>Adamant</b> (+Atq −AtE) ou <b>Jolly</b> (+Vel −AtE).',
      'Atacante especial (Surf, Flamethrower, Thunderbolt, Psychic): <b>Modest</b> (+AtE −Atq) ou <b>Timid</b> (+Vel −Atq).',
      'Velocidade diminui o intervalo geral entre golpes (0,7 s a 2 s): conta mais para quem ainda não mata no tempo mínimo.',
      'Diminua sempre o ataque que o seu Pokémon <b>não usa</b>.',
    ]) + PP('guia/ivs-naturezas'))}
    ${card('O que a conta mostrou', ul([
      'No <b>farm</b>, a natureza muda pouco: em geral de 0% a 5% do XP/h. IV, nível, golpes e a caça certa pesam muito mais.',
      'Na <b>força geral</b> (todos os tipos, dano e resistência), a natureza certa rende cerca de 10%: aumente o ataque que o moveset usa e diminua o outro.',
      'Quando o Pokémon já mata no tempo mínimo, o ganho vem de <b>tomar menos dano</b>: naturezas de +Def ou +Def. Esp. (tirando do ataque que ele não usa) ficam na frente.',
      'Trocar natureza custa caro: Menta da Natureza ₽ 5 mi (1 sorteio), Especial ₽ 18 mi (3), Suprema ₽ 32 mi (5), no Laboratório Natural de Goldenrod (treinador Nv. 90).',
    ]))}
    </div>
    <div class="panel" style="margin-bottom:14px"><div class="ph"><h2>Melhor natureza de cada Pokémon</h2><div class="g-filt"><input id="nFind" placeholder="Procurar Pokémon…" value="${esc(natState.q)}"><div class="seg" id="nMode"><button data-m="wild" class="${natState.m === 'wild' ? 'on' : ''}">🃏 Força geral</button><button data-m="farm" class="${natState.m === 'farm' ? 'on' : ''}">⚡ Farm de XP</button></div></div></div><div id="nOut"></div></div>
    <div class="panel"><h2>Todas as naturezas</h2><div class="nat-grid">${NAT.map((n, i) => `<div class="nat ${Math.floor(i / 5) === i % 5 ? 'neu' : ''}"><b>${n}</b><span>${natInfo(i)}</span></div>`).join('')}</div></div>`;
  },

  tipos: () => `
    <div class="g-hero slim"><div class="k">Calculadora de tipos</div><p>Escolha o Pokémon (ou os tipos dele) e veja contra quem ele bate forte e de quem ele leva 2× e 4×. Tabela oficial do pokeAFK, com os 19 tipos (inclui o <b>Cristal</b>).</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end">
        <label>Pokémon<input id="tyMon" list="tyMons" placeholder="ex.: Blastoise"></label><datalist id="tyMons"></datalist>
        <label>Tipo 1<select id="ty1">${TYPES.map(t => `<option value="${t}">${TYPE_PT[t]}</option>`).join('')}</select></label>
        <label>Tipo 2<select id="ty2"><option value="">—</option>${TYPES.map(t => `<option value="${t}">${TYPE_PT[t]}</option>`).join('')}</select></label>
      </div></div>
    <div id="tyOut"></div>
    <div class="panel"><h2>Tabela completa</h2><p class="fine">Linha: tipo do golpe. Coluna: tipo de quem recebe. Um alvo com dois tipos multiplica os dois (2 × 2 = 4×).</p><div class="table-wrap"><table class="tchart"><thead><tr><th></th>${TYPES.map(t => `<th title="${TYPE_PT[t]}"><span style="color:${TYPE_COLOR[t]}">${TYPE_PT[t].slice(0, 3)}</span></th>`).join('')}</tr></thead><tbody>${TYPES.map(a => `<tr><th>${tchip(a)}</th>${TYPES.map(d => { const v = eff(a, d); return `<td class="e${String(v).replace('.', '')}">${v === 1 ? '' : v === 0.5 ? '½' : v}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></div>`,

  mecanica: () => `
    <div class="g-grid">
    ${card('Igual aos jogos clássicos', ul([
      'Tabela de tipos da 6ª geração em diante (com Fada) e mais o tipo <b>Cristal</b>.',
      'Golpe do mesmo tipo do Pokémon (STAB): <b>1,5×</b>. Vantagem de tipo: 2×, ½ ou 0 por tipo do alvo.',
      'Físico ou especial é de cada golpe (como da 4ª geração em diante): Shadow Ball é especial, Waterfall é físico.',
      'Crítico 1 em 16 (1 em 8 nos de crítico alto). Chuva e sol mudam Água e Fogo em 50%.',
      'IVs de 0 a 31, 25 naturezas de ±10% e as fórmulas de status das gerações modernas.',
      'Fogo não queima, Gelo não congela, Veneno e Aço não envenenam, Terra ignora Thunder Wave.',
    ]) + PP('guia/combate'))}
    ${card('Diferente no pokeAFK', ul([
      '<b>Combate em tempo real</b>, sem PP: cada golpe tem recarga e há um intervalo geral de 0,7 s a 2 s, menor com Velocidade.',
      '<b>Formas de golpe</b>: corpo a corpo, alvo, projétil, feixe, cone, círculo, área e salto. Golpe em 2+ alvos tira 75% em cada.',
      'Os selvagens <b>esquivam</b> projéteis, feixes, cones e áreas (30% a 50% nas faixas 4 a 6). Corpo a corpo e alvo nunca são esquivados.',
      '<b>Não há EVs.</b> No lugar deles: Classe de IV (Tier 1 dá até ×1,025; IV 100% dá ×1,05) e o Laboratório (+IV fixo).',
      '<b>Shiny seu tem todos os status ×1,5</b> e no mínimo 133 de IV.',
      'Status duram segundos: paralisia 6 s, sono 2,5 s, congelamento 2 s, queimadura 8 s, veneno 10 s, confusão 4 s.',
      'O Pokémon nunca passa do nível do treinador. O treinador passa do 100.',
      'Golpes como Guillotine e Fissure derrubam de uma vez um selvagem de nível igual ou menor.',
    ]))}
    ${card('Captura e shiny', ul([
      'Shiny: 1 em 2.000 por selvagem. O Boost de shiny dobra; com os impulsos no Discord, o teto é ×2,1.',
      'VIP e outros boosts <b>não</b> mudam a chance de shiny.',
      '1 em 10.000 selvagens nasce com IV 100%, e ~1 em 922 com IV Tier 1.',
      'Na Outland, cada selvagem tem 1 em 2.000 de vir como shiny de <b>qualquer</b> espécie (menos lendários).',
    ]) + PP('guia/shiny'))}
    </div>`,
};

const tierState = { k: 1, m: 'tf', type: '', q: '', lend: false, fin: true }, natState = { m: 'wild', q: '' };
function renderTierList() {
  const sc = (GD.calc.cenarios || [])[tierState.k]; if (!sc) return;
  const q = norm(tierState.q || ''), M = tierState.m, farm = M === 'tf', key = farm ? 'score' : 'power';
  const rows = sc.list.filter(x => (tierState.lend || q || !x.lend) && (!tierState.fin || q || x.final) && (!tierState.type || x.types.includes(tierState.type)) && (!q || norm(x.name).includes(q))).sort((a, b) => b[key] - a[key]);
  const pos = new Map(sc.list.filter(x => !x.lend && (!tierState.fin || x.final) && x[M].rank).sort((a, b) => b[key] - a[key]).map((x, k) => [x.dex, k + 1]));
  const by = {}; for (const x of rows) (by[x[M].tier] = by[x[M].tier] || []).push(x);
  const order = ['S', 'A', 'B', 'C', 'D', 'L'], label = { S: 'S · os melhores', A: 'A · ótimos', B: 'B · bons', C: 'C · medianos', D: farm ? 'D · fracos para caçar' : 'D · fracos', L: 'Lendários (à parte)' };
  const showAll = !!(q || tierState.type), max = Math.max(1, ...sc.list.map(x => x.power));
  const line = x => farm ? (x.xph ? `${big(x.xph)}/h · ${esc(x.hunt.split(' · ')[0])}` : 'sem caça segura') : `força ${nf(x.power / max * 100)} de 100`;
  $('#tOut').innerHTML = order.filter(t => by[t]).map(t => {
    const list = showAll || t === 'S' || t === 'A' || t === 'L' ? by[t] : by[t].slice(0, 24);
    return `<div class="tier t${t}"><div class="tl">${t}<small>${label[t]}</small></div><div class="tm">${list.map(x => { const g = farm ? x.farm : x.wild; return `<button class="tmon" data-dex="${x.dex}" title="${esc(g ? g.m.join(', ') + ' · ' + NAT[g.n[0][0]] : 'sem golpe de ataque para caçar')}">${monImg(x.dex)}<b>${pos.has(x.dex) ? '#' + pos.get(x.dex) + ' ' : ''}${esc(x.name)}</b>${typeChips(x.types)}<span>${line(x)}</span></button>`; }).join('')}${list.length < by[t].length ? `<div class="tmore">+${by[t].length - list.length} (procure pelo nome ou filtre por tipo)</div>` : ''}</div></div>`;
  }).join('') || '<p class="empty">Nada encontrado.</p>';
  $$('#tOut .tmon').forEach(b => b.onclick = () => openPerfect(+b.dataset.dex, sc.lv, farm ? 'farm' : 'coringa', sc.regions, !!sc.box));
}

function renderNatures() {
  const sc = (GD.calc.cenarios || [])[1]; if (!sc) { $('#nOut').innerHTML = ''; return; }
  const q = norm(natState.q), key = natState.m === 'farm' ? 'score' : 'power';
  const all = sc.list.filter(x => x[natState.m] && (q ? norm(x.name).includes(q) : x.final && !x.lend)).sort((a, b) => b[key] - a[key]), rows = all.slice(0, 40), pct = v => `${v >= 0 ? '+' : ''}${nf(v, 1)}%`;
  $('#nOut').innerHTML = rows.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Pokémon</th><th>Golpes</th><th>1ª</th><th>2ª</th><th>3ª</th><th>Pior</th></tr></thead><tbody>${rows.map(x => { const g = x[natState.m]; return `<tr class="lnk" data-dex="${x.dex}"><td class="name">${monThumb(x)}${esc(x.name)}<span class="sub">${typeChips(x.types)}</span></td><td class="muted">${esc(g.m.join(', '))}</td>${g.n.map(([n, v]) => `<td><b>${NAT[n]}</b> <span class="sub">${natInfo(n)} · ${pct(v)}</span></td>`).join('')}<td class="muted">${NAT[g.w[0]]} <span class="sub">${pct(g.w[1])}</span></td></tr>`; }).join('')}</tbody></table></div><p class="fine">Nível 150, em relação a uma natureza neutra. ${all.length > rows.length ? `Mostrando 40 de ${all.length}: procure pelo nome para ver os outros. ` : ''}Clique em um Pokémon para ver as 25 naturezas.</p>` : '<p class="empty">Nada encontrado.</p>';
  $$('#nOut [data-dex]').forEach(tr => tr.onclick = () => openPerfect(+tr.dataset.dex, sc.lv, natState.m === 'farm' ? 'farm' : 'coringa', sc.regions, !!sc.box));
}

function renderTypeCalc() {
  const t1 = $('#ty1').value, t2 = $('#ty2').value && $('#ty2').value !== t1 ? $('#ty2').value : '';
  const mine = [t1, t2].filter(Boolean);
  const defMult = a => mine.reduce((m, d) => m * eff(a, d), 1);
  const groups = { 4: [], 2: [], 0.5: [], 0.25: [], 0: [] };
  for (const a of TYPES) { const m = defMult(a); if (groups[m]) groups[m].push(a); }
  const strong = mine.map(t => ({ t, vs: TYPES.filter(d => eff(t, d) === 2), weak: TYPES.filter(d => eff(t, d) === 0.5), none: TYPES.filter(d => eff(t, d) === 0) }));
  const line = (title, list, cls) => `<div class="tyrow ${cls}"><span class="lbl">${title}</span><span>${list.length ? list.map(tchip).join('') : '<span class="muted">nenhum</span>'}</span></div>`;
  $('#tyOut').innerHTML = `<div class="g-grid two">
    <div class="g-card"><h3>Ataca forte (golpes dos tipos dele)</h3>${strong.map(s => `<div class="tyrow good"><span class="lbl">${tchip(s.t)} dá 2× em</span><span>${s.vs.length ? s.vs.map(tchip).join('') : '<span class="muted">nenhum</span>'}</span></div><div class="tyrow"><span class="lbl">${tchip(s.t)} dá ½ em</span><span>${s.weak.map(tchip).join('') || '<span class="muted">nenhum</span>'}${s.none.length ? ' · <b>0×</b> em ' + s.none.map(tchip).join('') : ''}</span></div>`).join('')}
      <p class="fine">Com STAB, golpe do mesmo tipo do Pokémon ainda ganha 1,5×.</p></div>
    <div class="g-card"><h3>Defendendo: quanto ele leva</h3>${line('Leva 4×', groups[4], 'bad4')}${line('Leva 2×', groups[2], 'bad')}${line('Leva ½', groups[0.5], 'good')}${line('Leva ¼', groups[0.25], 'good')}${line('Imune (0×)', groups[0], 'imm')}</div></div>`;
}

function bindGuia() {
  $$('#gNav button').forEach(b => b.onclick = () => { guiaSec = b.dataset.s; renderGuia(); });
  $$('#gBody [data-pp]').forEach(a => a.onclick = () => sky.external('https://pokeafk.io/pokepedia/' + a.dataset.pp));
  $$('#gBody [data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  if (guiaSec === 'tier') {
    $$('#tScen button').forEach(b => b.onclick = () => { tierState.k = +b.dataset.k; $$('#tScen button').forEach(x => x.classList.toggle('on', x === b)); renderTierList(); });
    $$('#tMode button').forEach(b => b.onclick = () => { tierState.m = b.dataset.m; $$('#tMode button').forEach(x => x.classList.toggle('on', x === b)); renderTierList(); });
    $('#tFinal').onchange = e => { tierState.fin = e.target.checked; renderTierList(); };
    $('#tType').onchange = e => { tierState.type = e.target.value; renderTierList(); };
    $('#tFind').oninput = e => { tierState.q = e.target.value; renderTierList(); };
    $('#tLend').onchange = e => { tierState.lend = e.target.checked; renderTierList(); };
    renderTierList();
  }
  if (guiaSec === 'nature') {
    $('#nFind').oninput = e => { natState.q = e.target.value; renderNatures(); };
    $$('#nMode button').forEach(b => b.onclick = () => { natState.m = b.dataset.m; $$('#nMode button').forEach(x => x.classList.toggle('on', x === b)); renderNatures(); });
    renderNatures();
  }
  if (guiaSec === 'tipos') {
    const sp = S.catalog?.species || [];
    $('#tyMons').innerHTML = sp.map(s => `<option value="${esc(s.name)}">`).join('');
    const own = S.accounts?.[0]?.team?.[0] && species(S.accounts[0].team[0].dex);
    const start = own || sp.find(s => s.dex === 9) || { types: ['water'] };
    $('#ty1').value = start.types[0]; $('#ty2').value = start.types[1] || ''; if (start.name) $('#tyMon').value = start.name;
    $('#tyMon').oninput = e => { const s = sp.find(x => x.name.toLowerCase() === e.target.value.trim().toLowerCase()); if (s) { $('#ty1').value = s.types[0]; $('#ty2').value = s.types[1] || ''; renderTypeCalc(); } };
    $('#ty1').onchange = $('#ty2').onchange = () => { $('#tyMon').value = ''; renderTypeCalc(); };
    renderTypeCalc();
  }
}

function renderGuia() {
  $('#gNav').innerHTML = GUIA_SECOES.map(s => `<button data-s="${s.id}" class="${s.id === guiaSec ? 'on' : ''}"><i>${s.ic}</i>${s.nome}</button>`).join('');
  $('#gBody').innerHTML = GUIA_HTML[guiaSec]();
  $('#gBody').scrollTop = 0;
  bindGuia();
}
