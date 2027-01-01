'use strict';
// Tudo que entrou em cada versão (Ajustes → Atualizações). Mais nova primeiro. Tipos: novo, melhor, corrigido.
const NOVIDADES = [
  { v: "0.2.3", d: "01/01/2027", t: "Laboratório de atributos e IVs", i: [
    ["novo", "Importe Pokémon do time ou da caixa de qualquer conta, com nível, natureza, IVs e variante."],
    ["novo", "Simulação de nível, comparação A/B, modos manuais e avaliação por quatro perfis."],
    ["melhor", "Motor do jogo e modelos da calculadora fornecida, com bases históricas e modernas."]] },
  { v: "0.2.2", d: "01/01/2027", t: "Avaliação individualizada por espécie", i: [
    ["melhor", "Pesos de IV adaptados aos atributos base de cada espécie e forma."],
    ["novo", "Perfis híbrido e defensivo, com indicação dos perfis elegíveis e novos filtros."],
    ["melhor", "Sete faixas de qualidade e nota 100 reservada aos IVs relevantes perfeitos."]] },
  { v: "0.2.1", d: "31/12/2026", t: "Avaliação inteligente de Pokémon", i: [
    ["melhor", "Perfis físico, especial e misto com leitura de natureza e IVs estratégicos."],
    ["corrigido", "Pokémon de base mista recebem a função mais adequada; o ataque não utilizado não penaliza a nota."],
    ["melhor", "Shinies e IV total continuam destacados independentemente da qualidade do perfil."]] },
  { v: "0.2.0", d: "31/12/2026", t: "Novo workspace", i: [
    ["novo", "Identidade visual minimalista, navegação por áreas e seções contextuais."],
    ["melhor", "Contas fixas no menu e acesso rápido no cabeçalho; todos os módulos continuam disponíveis."]] },
  { v: "0.1.25", d: "30/12/2026", t: "Identidade permanente", i: [
    ["melhor", "Tema permanente, sem animações ou calendário de decorações sazonais."],
    ["corrigido", "Ícone do Deck carregado explicitamente da própria distribuição para a bandeja e todas as janelas."],
    ["melhor", "Eventos regulares, alertas e ferramentas de conta continuam disponíveis."]] },
  { v: "0.1.24", d: "30/12/2026", t: "Identidade visual e distribuição", i: [
    ["novo", "Novo ícone exclusivo do Deck na janela, bandeja e executável Windows."],
    ["melhor", "Identidade PokeAfk Deck por Matz, documentação organizada e pacote com idiomas essenciais."],
    ["corrigido", "Metadados do executável agora usam PokeAfk Deck e a versão correta. Contas e extensões preservam os identificadores de sessão existentes."]] },
  { v: "0.1.23", d: "30/12/2026", t: "Metas de nível e previsão de XP", i: [
    ["novo", "Calculadora automática por conta e modo manual, com XP restante, horas, dias e marcos até o nível desejado."],
    ["novo", "Ritmo da Hunt ou XP/h e XP/dia manual, horas de farm configuráveis e meta por conta."],
    ["melhor", "Curva do treinador conferida com a tabela de XP do jogo; modo manual de Pokémon a partir do Nv. 226."]] },
  { v: "0.1.22", d: "30/12/2026", t: "Correção da equipe por conta", i: [
    ["corrigido", "Time e PC só são atualizados por mensagens da própria conta; listas de adversários e outras fontes não substituem a equipe."],
    ["corrigido", "Hunts e Calculadora detectam trocas mesmo com o mesmo número de Pokémon. Deltas incompletos preservam a última lista e sinalizam leitura não confirmada."],
    ["novo", "Indicador de sincronização e botão para atualizar somente a conta selecionada."]] },
  { v: "0.1.21", d: "29/12/2026", t: "Notificações móveis com ntfy", i: [
    ["novo", "Integração ntfy independente do Discord, com tópico aleatório, QR local, cópia, teste e autenticação opcional."],
    ["novo", "Seleção de categorias e estado de entrega móvel na Central de alertas, inclusive em segundo plano."]] },
  { v: "0.1.20", d: "29/12/2026", t: "Central de notificações + Discord", i: [
    ["novo", "Caixa de entrada, categorias, prioridades, contagem de não lidas e acesso pela bandeja."],
    ["novo", "Alertas de Pokémon novos na coleção, IV alto, Shiny, mercado, estoques, eventos, ovos e saúde."],
    ["novo", "Webhook Discord protegido, seleção de categorias e teste de entrega; integração opcional para notificações no celular."]] },
  { v: "0.1.19", d: "29/12/2026", t: "Central de saúde das contas", i: [
    ["novo", "Monitoramento de conexão, página, Hunt, XP, lives e funcionamento em segundo plano a cada 15 segundos."],
    ["novo", "Alertas diferenciados entre falhas confirmadas e condições suspeitas, histórico de ocorrências e exportação de diagnóstico."],
    ["melhor", "Monitor passivo, sem recargas adicionais ou alterações nas Hunts e recompensas. Limites configuráveis e avisos agrupados."]] },
  { v: "0.1.18", d: "29/12/2026", t: "Monitor inteligente de recursos", i: [
    ["novo", "Estoque das quatro contas, Pokébolas, cura, frutas, demais itens e ovos, com filtros e exportação."],
    ["novo", "Alertas agrupados por conta, limites editáveis e previsão de duração conforme as reduções observadas."],
    ["melhor", "Coleta passiva em segundo plano, sem abrir a bolsa nem requisitar dados ao servidor."]] },
  { v: "0.1.17", d: "29/12/2026", t: "Financeiro automático", i: [
    ["novo", "Histórico de saldos por conta, ranking de variação líquida, aumentos e reduções observados, desempenho diário e exportação."],
    ["novo", "Compras e vendas de mercado identificadas quando o histórico recebido confirma a identidade e as moedas da conta."],
    ["melhor", "Otimizador removido; Hunts original preservada. Coleta financeira passiva, inclusive com a aba em segundo plano."]] },
  { v: "0.1.16", d: "29/12/2026", t: "Otimizador de Hunts", i: [
    ["novo", "Análise das quatro contas em paralelo visual e fila de simulação, usando o Pokémon principal e rotas acessíveis pelo nível, passes e insígnias conhecidos."],
    ["novo", "XP/h observado separado de estimativas; comparação entre simulações, risco seguro/moderado e objetivo treinador/Pokémon."],
    ["melhor", "Recalcula quando o Pokémon muda, com cache e frequência ajustada ao perfil de desempenho. Nenhuma rota é trocada automaticamente."]] },
  { v: "0.1.15", d: "29/12/2026", t: "Coleção inteligente", i: [
    ["novo", "Avaliação automática dos IVs do time e caixa de todas as contas, com perfil físico, especial ou misto pelo catálogo."],
    ["novo", "Destaques de shiny, IV 186, IV útil, melhores entre exemplares comparáveis, filtros e exportação."],
    ["melhor", "Leitura local, sem abrir menus do jogo; IVs e formas sem dados válidos não recebem notas inventadas."]] },
  { v: "0.1.14", d: "29/12/2026", t: "Simplificação do Deck", i: [
    ["melhor", "Gerenciador de capturas retirado, incluindo leitura periódica de painéis do jogo."],
    ["melhor", "Histórico, Dashboard, perfis de desempenho, lives e extensões preservados. Endpoint /captures removido; /hunts mantém os eventos."]] },
  { v: "0.1.13", d: "28/12/2026", t: "Desempenho e economia", i: [
    ["novo", "Três perfis, modo econômico automático na bandeja e monitor de CPU/RAM por processo."],
    ["novo", "Ocultação experimental da renderização fora da tela com proteção individual de contas."],
    ["melhor", "Menos atualizações do painel em segundo plano, sem suspender conexões, timers do jogo ou lives."]] },
  { v: "0.1.12", d: "28/12/2026", t: "Correção do gerenciador de capturas", i: [
    ["corrigido", "Autoriza as três operações de capturas na ponte interna; quatro contas visíveis sem abrir o painel nativo."],
    ["melhor", "Diagnóstico de leitura por conta, controles corrigidos e mensagem de erro explícita."]] },
  { v: '0.1.11', d: '28/12/2026', t: 'Gerenciador de capturas Shiny', i: [
    ['corrigido', 'Indicador Online do dashboard não é mais comprimido pelo estilo do indicador de lives.'],
    ['novo', 'Alvos por conta, sorte e garantia lidas do painel do jogo, tentativas observadas e previsão de tempo.'],
    ['novo', 'Configuração independente de alvo e ritmo; exportação JSON e endpoint captures.']] },
  { v: '0.1.10', d: '28/12/2026', t: 'Dashboard geral de contas', i: [
    ['novo', 'Painel consolidado das quatro contas: moedas, coleção, shinies, IV 186, treinador, Hunts, ovos e lives.'],
    ['novo', 'Histórico de saldos por moeda, gráficos diários, períodos e rendimento observado de XP.'],
    ['novo', 'Exportação JSON e endpoint dashboard da Data API local.']] },
  { v: '0.1.9', d: '28/12/2026', t: 'Inteligência de mercado', i: [
    ['novo', 'Histórico local de ofertas observadas, sem duplicar o mesmo anúncio entre contas.'],
    ['novo', 'Mediana de anúncios semelhantes, oportunidades, perfis de IV, filtros individuais e alertas opcionais.'],
    ['novo', 'Histórico diário por variante, exportação JSON e endpoint local marketintel.']] },
  { v: '0.1.8', d: '28/12/2026', t: 'Central de dados e API local', i: [
    ['novo', 'Mapa de mensagens recebidas, contagens por conta e exportação de estrutura JSON.'],
    ['novo', 'API local autenticada, somente leitura, com dados de contas, Pokémon, inventário, mercado, Hunts, economia e eventos.'],
    ['melhor', 'Rota Inteligente removida; Hunts, calculadora e extensões mantidas.']] },
  { v: '0.1.7', d: '27/12/2026', t: 'Abertura aprendida da rota', i: [
    ['corrigido', 'Reconhecimento do botão QUEST e envio de clique nativo em controles verificados.'],
    ['novo', 'Aprender abertura registra uma sequência curta de navegação por conta, sem iniciar a rota durante o aprendizado.']] },
  { v: '0.1.6', d: '27/12/2026', t: 'Abertura automática da rota', i: [
    ['corrigido', 'Procura o painel Rota automática através do menu Missões, sem exigir abertura manual a cada execução.'],
    ['melhor', 'Verifica seleção do modo gratuito e confirmação separada antes de iniciar.'],
    ['melhor', 'Diagnóstico com sequência de ações e controles identificados.']] },
  { v: '0.1.5', d: '27/12/2026', t: 'Rota Inteligente', i: [
    ['novo', 'Rotas NPC: configuração independente por conta, seleção de regiões e agendamento diário do modo gratuito.'],
    ['novo', 'Acompanhamento de execução, histórico e diagnóstico sem enviar comandos diretos ao servidor.'],
    ['melhor', 'Retomada da Hunt original somente quando o destino puder ser identificado; não aciona VIP ou compras.']] },
  { v: '0.1.4', d: '27/12/2026', t: 'Rotas e contas em segundo plano', i: [
    ['corrigido', 'Simulação da rota selecionada não depende do ranking nem dos outros Pokémon.'],
    ['corrigido', 'Contas continuam anexadas ao trocar de aba; silêncio de rede não reinicia o jogo.'],
    ['melhor', 'Bandeja ativada por padrão, botão para ocultar e opção para sair completamente.'],
    ['melhor', 'Mensagens de erro de cálculo preservadas e diagnóstico por operação.']] },
  { v: '0.1.3', d: '27/12/2026', t: 'Correção do erro pg', i: [
    ['corrigido', 'Motor de cálculo não bloqueia espécies comuns se o seletor de formas do jogo mudar.'],
    ['melhor', 'Busca seletor de formas nos módulos disponíveis e bloqueia apenas a forma especial não validada.']] },
  { v: '0.1.2', d: '27/12/2026', t: 'Recuperação e diagnóstico do motor', i: [
    ['corrigido', 'Meu Pokémon e Todos os Pokémon exibem o estado real do motor.'],
    ['melhor', 'Diagnóstico criado desde o começo da inicialização.'],
    ['melhor', 'Busca referências públicas de módulos nas contas abertas sem compartilhar logins.']] },
  { v: '0.1.1', d: '27/12/2026', t: 'Correções do motor e multi-conta', i: [
    ['corrigido', 'Extensões carregadas por sessão, com recarga apenas da conta alterada.'],
    ['melhor', 'Estado real de carregamento e recarga manual por conta.'],
    ['corrigido', 'Motor busca módulos em caminhos versionados e dependências transitivas.'],
    ['melhor', 'Diagnóstico de falha e nova tentativa diretamente em Hunts e Calcular.']] },
  { v: '0.1.0', d: '27/12/2026', t: 'Primeira edição Community', i: [
    ['novo', 'Todos os recursos do aplicativo gratuitos, sem chave ou expiração.'],
    ['novo', 'Dados e identidade independentes da versão original.'],
    ['melhor', 'Canal de atualizações original desativado.']] },
  { v: '2.6.1', d: '26/12/2026', t: 'Insígnias de Hoenn', i: [
    ['corrigido', 'As insígnias de Hoenn agora são lidas do jogo. Antes apareciam como 0, e as hunts de lá que pedem insígnia ficavam de fora.']] },
  { v: '2.6.0', d: '26/12/2026', t: 'Simulador de rota e hunts mais certeiras', i: [
    ['novo', 'Hunts → Simular uma rota: escolha a rota e o seu Pokémon e veja o XP por hora, se é segura e por quê. Mostra também o que falta para entrar e qual dos seus Pokémon rende mais ali.'],
    ['melhor', 'Ritmo das hunts refeito com caçadas de verdade: ficou bem mais perto do real para quem demora mais de um golpe para derrubar.'],
    ['melhor', 'Segurança das hunts agora olha também a folga de nível e o tempo de cada luta, como o jogo faz.'],
    ['corrigido', 'XP do Pokémon por hora já desconta o Exp. Share.'],
    ['melhor', 'App mais leve: o motor de cálculo descansa depois de carregar, e o app grava e redesenha menos vezes.']] },
  { v: '2.5.12', d: '24/12/2026', t: 'Fim da piscada no 4K e alerta de versão nova', i: [
    ['corrigido', '4K: a tela não pisca mais quando o personagem corre. A luz agora acompanha o mapa.'],
    ['novo', 'Alerta grande quando sai versão nova, com o botão Reiniciar app, e aviso do Windows. O app procura sozinho a cada 10 minutos.']] },
  { v: '2.5.11', d: '24/12/2026', t: 'Árvores do 4K corrigidas e números legíveis', i: [
    ['corrigido', '4K: árvores não piscam nem tremem mais quando o mapa anda. A copa balança inteira, mais suave.'],
    ['novo', 'Números da loja, da bolsa e do mercado do jogo maiores, com letra limpa e contorno escuro, fáceis de ler.'],
    ['corrigido', 'Versão nova aparece mais rápido: o app procura a cada 20 minutos e quando você volta para a janela. Antes era só a cada 4 horas.']] },
  { v: '2.5.10', d: '23/12/2026', t: '4K com personagens originais e árvores nítidas', i: [
    ['melhor', '4K: personagens e Pokémon ficam com o desenho original, só com a cor um pouco mais viva.'],
    ['melhor', '4K: árvores em pixel nítido, com folhas mais detalhadas, luz e sombra em cada tufo. Funciona também nos mapas de neve.'],
    ['melhor', '4K: o brilho que passa pela tela ficou mais fraco, e as cavernas ganharam luz própria, sem sol.']] },
  { v: '2.5.9', d: '23/12/2026', t: 'Atualização sem instalador', i: [
    ['novo', 'Atualização dentro do app: barra de download no topo e em Ajustes, e um botão Reiniciar app. A janela do instalador não aparece mais.'],
    ['novo', 'Depois de atualizar, o app abre sozinho com as contas que estavam abertas.']] },
  { v: '2.5.8', d: '23/12/2026', t: '4K com iluminação estilo RTX', i: [
    ['melhor', '4K refeito com iluminação estilo RTX: sol entrando pelo canto, sombras longas, brilho nos vidros e reflexo com ondas na água.'],
    ['melhor', 'No 4K, as árvores balançam com o vento, nuvens passam e partículas de luz flutuam no ar. Em lugar escuro, o sol some.']] },
  { v: '2.5.7', d: '23/12/2026', t: '4K sem serrilhado e abas escuras', i: [
    ['melhor', '4K refeito: o mapa é redesenhado com contorno liso, sem serrilhado, com sombra e cores mais fortes. Nomes e números continuam nítidos.'],
    ['melhor', 'Todas as abas em tons escuros, com o mesmo estilo de GBA.']] },
  { v: '2.5.6', d: '23/12/2026', t: 'Visual de GBA, calculadora nova e raids', i: [
    ['novo', 'Visual novo inspirado nos jogos de GBA da Nintendo, no app inteiro: caixas, cores, letras e as figuras dos Pokémon.'],
    ['novo', 'Calculadora com três telas: Meu Pokémon, Todos os Pokémon e Comparar A × B, que agora mostra quem vence o duelo.'],
    ['novo', 'Listas dos melhores Pokémon para PvP, Farm e Coringa, e a posição do seu em cada uma. Cada Pokémon ganha um moveset próprio de PvP.'],
    ['corrigido', 'Calculadora mostrava XP/h sem o bônus da conta e ignorava insígnias. Agora usa a mesma conta da aba Hunts.'],
    ['corrigido', 'Abrir as 4 agora entra no jogo em todas as contas com login salvo, e avisa em quais falta entrar. Antes, cada uma parava na página inicial.'],
    ['novo', 'Moldura animada para shiny, com brilho e estrelas, e dourada para shiny com IV perfeito. Vale também no Mercado e no Histórico.'],
    ['novo', 'Raids e eventos: painel com o que vem por aí e avisos da Invasão Lendária, raid e guerra da guilda, copas e bônus mundiais.'],
    ['novo', 'Imagem do jogo Original ou 4K em cada conta: contorno mais nítido e cores mais fortes.']] },
  { v: '2.5.5', d: '23/12/2026', t: 'Hunts sempre com o seu Pokémon principal', i: [
    ['novo', 'Hunts segue o principal da conta: trocou o líder, subiu de nível ou mudou um golpe, e o ranking se refaz sozinho.'],
    ['novo', 'Tops: as 3 caçadas com mais XP e a mais segura, e um aviso se compensa sair de onde você está.'],
    ['melhor', 'XP/h mais perto do real: o ritmo em bando agora vem de caças medidas, e o seu bônus (VIP, eventos, guilda) é medido sozinho.'],
    ['melhor', 'Nível, % do nível, insígnias e regiões vêm do jogo em cada conta.'],
    ['corrigido', 'Hunts calculava com uma cópia antiga do Pokémon, às vezes de antes de evoluir.'],
    ['corrigido', 'A coluna Medido misturava caças de Pokémon diferentes.']] },
  { v: '2.5.4', d: '22/12/2026', t: 'Moveset perfeito, tier list nova e Sinnoh', i: [
    ['novo', 'Calcular → Moveset perfeito: escolha qualquer um dos 493 Pokémon do jogo e veja os 4 melhores golpes, a natureza e as melhores caçadas.'],
    ['novo', 'Dois conjuntos para cada Pokémon: Coringa (contra todos os tipos) e Farm de XP.'],
    ['novo', 'Cada golpe mostra de onde vem (nível, TM, TM de Sinnoh ou ovo) e o que usar se você não tiver.'],
    ['novo', 'Sinnoh nas Hunts: as 93 caçadas, com o XP e a resistência próprios da região.'],
    ['melhor', 'Tier list com todos os Pokémon, em 4 faixas de nível, por Farm de XP ou por Força geral. Clique em um para abrir o moveset dele.'],
    ['melhor', 'Naturezas: as 25 em ordem para cada Pokémon, com o ganho de cada uma.']] },
  { v: '2.5.3', d: '22/12/2026', t: 'Painel para outros jogos e mais privacidade', i: [
    ['novo', 'Criar jogo: monte um painel de 4 contas, igual ao do pokeAFK, para o jogo que você quiser. Ele fica no menu, embaixo de Ajustes.'],
    ['novo', 'Aba Atualizações, com tudo que entrou em cada versão.'],
    ['corrigido', 'O motor de cálculo voltou a funcionar com o jogo atualizado em 22/12. A região Sinnoh ainda não entrava nas Hunts recomendadas.'],
    ['melhor', 'Guia: tier list refeita com os Pokémon novos (485 espécies), e Fantasma e Sombrio agora batem normal em Aço.']] },
  { v: '2.5.2', d: '22/12/2026', t: 'Filtro de Pokébolas e Mercado RMT', i: [
    ['novo', 'Mercado RMT: lista dos anúncios que você viu no jogo, com filtros de nome, shiny, moeda, preço, IV e nível.'],
    ['novo', 'Bolsa: escolha quais Pokébolas quer ver (Ultra, AFK e outras).'],
    ['corrigido', 'Radar: anúncio só em gemas não conta mais como ₽ 0, e vendas antigas não disparam alerta.']] },
  { v: '2.5.1', d: '21/12/2026', t: 'Visual novo e Bolsa', i: [
    ['novo', 'Bolsa das 4 contas lado a lado: dinheiro, Pokébolas, Poções e Reviver.'],
    ['novo', 'Aviso quando um ovo está pronto para chocar.'],
    ['melhor', 'Ícone novo e telas mais leves, com ícones coloridos.'],
    ['corrigido', 'O motor de cálculo voltou a funcionar com o jogo atualizado.']] },
  { v: '2.4.0', d: '20/12/2026', t: 'Guia do treinador', i: [
    ['novo', 'Guia com começo, farm de XP, farm de ₽, contas alts, tier list, naturezas, tipos e mecânicas.']] },
  { v: '2.3.0', d: '20/12/2026', t: 'Histórico de capturas e shinies', i: [
    ['novo', 'Capturas, fugas e shinies salvos com data, hora, IV, natureza e local.'],
    ['novo', 'Aviso com som quando aparece um shiny.'],
    ['novo', 'Hunt atual com o XP/h medido pelo próprio jogo.'],
    ['novo', 'Botões Mute jogo e Mute all.']] },
  { v: '2.2.0', d: '20/12/2026', t: 'Atualização automática', i: [
    ['novo', 'Aviso NOVA VERSÃO: as atualizações baixam sozinhas.']] },
];
