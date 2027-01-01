POKEAFK DECK 0.2.3 | Matz
Versão portátil Windows x64 - experimental

1. Extraia TODO o ZIP para uma pasta própria (não execute dentro do ZIP).
2. Abra PokeAfk Deck.exe. Não exige instalação de outro aplicativo.
3. Entre no pokeAFK na aba Contas. O login é independente para cada conta.
4. Em Lives, escolha a conta/plataforma, conecte a sessão oficial, cadastre canais,
   coloque na ordem desejada e inicie a fila. As lives continuam em segundo plano
   enquanto o aplicativo estiver aberto. Limite de 1-3 por conta/plataforma, com
   teto total de 8 players, para reduzir o consumo.
5. Em Extensões, escolha a conta, abra a conta no jogo e instale a pasta extraída
   que contém manifest.json. A extensão só recebe controle de mouse e teclado
   via Input API v1 quando possui o marcador idledeck-input.json e autorização.
   Você pode desativar a extensão ou abrir seu painel se houver um.
6. Fechar a janela agora oculta na bandeja por padrão. Para restaurar,
   clique duas vezes no ícone da bandeja; para encerrar, clique com o botão
   direito e escolha Sair completamente. Ajustes permite desativar a opção
   ou clicar em Ocultar agora na bandeja.
7. Contas abertas permanecem carregadas ao trocar de aba. O watchdog não
   reinicia mais apenas por ausência de mensagens; falhas reais podem
   acionar recuperação se habilitada. A suspensão do Windows ou do servidor
   pode interromper a conexão.
8. Hunts: a simulação selecionada aparece antes das comparações. Se houver
   erro real de cálculo, envie motor-calculo-erro.json da pasta de dados.

9. Dados: consulte os tipos de mensagens, seus campos e contagens por conta.
   A API local, somente leitura, inicia desativada; ative em Dados e copie
   a URL e o token temporário. Veja docs/DATA-API.md. A Rota Inteligente foi removida.
   A simulação de Hunts permanece; rotas iniciadas anteriormente no próprio
   jogo não são canceladas pelo Deck.

10. Mercado > Inteligência: histórico local de preços observados, comparação
    por espécie/forma/shiny e nível/IV próximos, filtros de IV por perfil,
    avisos opcionais e exportação. Abra o mercado no jogo para coletar preços.
    Veja docs/MARKET-INTELLIGENCE.md. Sem compras automáticas.

11. Dashboard: painel consolidado das contas, comparação de saldos, coleção,
    XP, capturas, Hunts, ovos e lives. Filtros por conta e período, exportação
    JSON. Veja docs/DASHBOARD.md. O histórico de saldos começa nesta versão.

12. Progressão > Calculadora > Laboratório IV: importe Pokémon de qualquer
    conta (time ou caixa), simule níveis, IVs, natureza e Shiny, compare A/B
    e avalie os perfis genéticos. Modo manual também disponível. O total
    representa a soma de atributos, não poder oficial. Veja docs/POKEMON-LAB.md.

 RECURSOS
Ferramentas: quatro contas, grade/foco, janelas destacadas, sincronização com
restrições, watchdog, calculadora, hunts, farm XP, eventos, radar de mercado,
bolsa, histórico e guia. O cálculo depende dos arquivos públicos do jogo.
Integrações: lives Twitch/Kick, prioridade, retorno ao canal, retomada
automática, leitura de saldo e coleta de bônus, regras de resgate Twitch,
extensões locais por conta e Input API v1, bandeja opcional.
Resgate de pontos, bônus e extensões ainda dependem do layout real dos sites.
O resgate Twitch é limitado pela autorização em sessão, e não repete uma
operação incerta. Kick não possui resgate de recompensas nesta versão.
Não há bots preinstalados, compra automática de Pokémon ou ativação paga.
A fila de lives inicia pausada a cada abertura; as listas ficam salvas.
O aplicativo não usa a infraestrutura de atualização das versões originais.

DADOS
%APPDATA%\PokeAfk Deck. As instalações antigas não são modificadas.
Atualização da 0.1.0–0.1.9: mantenha a pasta de dados acima. Não é necessário
reinstalar extensões ou apagar logins. Feche a versão antiga incluindo a bandeja,
extraia a nova em outra pasta e abra o novo EXE.
Em Extensões, selecione cada conta e clique Recarregar conta se o painel não
aparecer. O status Carregada na sessão confirma o registro no Chromium, não
a presença visual de um painel.
Motor: use Tentar novamente em Hunts/Calcular; se persistir, envie o erro
mostrado ou o arquivo motor-diagnostico.json da pasta de dados.
O erro Cliente do jogo mudou (pg) não bloqueia mais espécies comuns.
Formas especiais só são calculadas se o seletor do jogo puder ser validado.
O diagnóstico registra o modo de compatibilidade.
O diagnóstico agora é gravado desde a inicialização do motor. Se possível,
abra uma conta no jogo antes de clicar em Recarregar motor nos Ajustes.
Use somente extensões confiáveis e recursos permitidos pelo jogo e serviços.

VALIDAÇÃO
Sintaxe JavaScript, testes simulados de fila, regras de recompensa e compatibilidade
de extensão/Input API. Não foi executado em Windows/Electron nem em serviços reais.
A compatibilidade de todas as extensões do Chrome não é garantida. O executável inclui nome, versão, autor e ícone próprios do PokeAfk Deck.

Licenças e avisos de terceiros: consulte docs/THIRD_PARTY.md.

0.1.14: Gerenciador de capturas removido, incluindo leitura periódica e
endpoint /captures. Histórico e Dashboard preservados. Dados antigos não são apagados.

Ajustes > Desempenho: perfis, modo automático na bandeja e monitor de CPU/RAM. Consulte docs/PERFORMANCE.md.

0.1.15: Coleção inteligente — avaliação automática de IVs das quatro contas,
perfis de ataque, destaques, filtros e exportação. Veja docs/COLLECTION.md.

0.1.17: Financeiro automático. Abra Financeiro no menu lateral. Histórico
de saldos reaproveitado, novos registros automáticos e ranking por conta.
Otimizador de Hunts removido; Hunts original preservada. Veja docs/FINANCE.md.

0.1.18: Monitor de recursos automático. Abra Recursos no menu lateral.
Estoques, ovos, limites e avisos de falta por conta. Veja docs/RESOURCES.md.

0.1.19: Central de saúde automática. Abra Saúde no menu lateral.
Conexões, Hunts, XP, lives, segundo plano e diagnóstico. Veja docs/ACCOUNT-HEALTH.md.

0.1.20: Central de notificações. Abra Alertas no menu lateral.
Discord opcional via webhook protegido; veja docs/NOTIFICATIONS.md.

0.1.21: Notificações móveis via ntfy. Alertas → Notificações no celular.
Gere conexão, copie o tópico ou leia o QR local, inscreva-se no ntfy e envie teste.
Escolha categorias, marque envio automático para celular e salve preferências.
Discord permanece independente. Leia docs/NOTIFICATIONS.md para detalhes de acesso e privacidade.

0.1.22: Correção da equipe. Após abrir a conta, o Deck espera a lista própria
do jogo antes de aplicar remendos. Listas de outras origens são descartadas.
Hunts e Calculadora mostram se a equipe foi confirmada na conexão atual.
Caso necessário, use Ressincronizar; reabre só a conta selecionada, sob confirmação.
A última lista conhecida fica disponível quando a nova leitura ainda não chegou.
O Deck não envia comandos de troca de Pokémon nem de caça por este recurso.

0.1.23: Metas XP. Escolha a conta e o nível desejado no modo Automático;
o Deck usa XP total recebido e a última média de Hunt. No modo Manual,
informe nível, XP/progresso, ganho por hora ou por dia e horas de farm.
Curva de treinador conferida com os nove níveis da tabela do jogo.
Pokémon: modo manual de Nv. 226 até 1000, respeitando o treinador,
com limite liberado e taxa após bônus/penalidades. Sem curva abaixo de
226 ou acima de Nv. 1001 do treinador. Veja docs/XP-GOALS.md.

0.1.24: identidade do executável e ícone renovados. Distribuição enxuta com inglês, português e espanhol. Extraia em pasta nova; o perfil AppData permanece o mesmo.

0.1.25: identidade permanente, sem animações ou calendário sazonal. A bandeja e as janelas carregam diretamente o ícone do Deck. Para atualizar, encerre completamente a versão anterior e extraia em pasta nova. Se o Windows conservar o ícone de um atalho fixado antigo, desafixe-o e fixe o novo executável.

0.2.0: nova interface de workspace, seis áreas de navegação e acesso fixo a Contas. Os recursos existentes são mantidos em subabas.

0.2.1: avaliador com notas por perfil e natureza; Shinies e IV total independentes da nota competitiva.

0.2.2: pesos por espécie e forma, perfis híbrido e defensivo elegíveis, sete faixas de avaliação e pesos dos IVs visíveis.
