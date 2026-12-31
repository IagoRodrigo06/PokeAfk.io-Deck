# Central de saúde — PokeAfk Deck 0.1.19 (Matz)

A aba **Saúde** monitora as quatro contas e canais de live cadastrados, inclusive quando a janela está oculta ou na bandeja. O processo principal verifica o estado a cada 15 segundos. A Central é passiva: não executa cliques, não muda Hunts, não reabre contas, não rearma resgates e não adiciona consultas ao jogo ou aos players. O watchdog e o gerenciador de lives existentes continuam responsáveis por suas tentativas normais de recuperação.

## Estados e critérios

- **Conectada**: há conexão conhecida e nenhuma condição de alerta detectada. Não comprova que uma Hunt esteja ativa.
- **Fechada / aguardando conexão**: conta fechada pelo usuário é normal; carregamento/login sem conexão confirmada por 3 minutos vira sinal de atenção. Encerramento de todos os sockets conhecidos, com estado reconectando por 30 segundos observados, é falha confirmada. Página caída, não responsiva ou falha de carregamento reportada pelo Electron também é falha confirmada. Silêncio por 3 minutos é somente sinal de atenção, não prova desconexão.
- **Hunt aparentemente parada**: somente após o progresso observado na mesma sessão do analisador; são necessárias leituras repetidas sem aumento dos abates ou XP por pelo menos o limite configurado (padrão 10 min). A ausência de novos dados do analisador por 5 min ou pelo limite de silêncio, se maior, também gera um sinal separado quando havia progresso anteriormente. Pode indicar pausa intencional, mudança de atividade ou uma rota difícil, não necessariamente falha.
- **XP do treinador sem mudança**: exige leituras atuais repetidas de nível/XP iguais por 15 min, e avanço recente da mesma Hunt. Pode ocorrer em um limite de nível ou outra condição normal. Primeira leitura, reset de sessão e reconexão não são considerados ausência de progresso.
- **Lives**: estados de erro já detectados pelo player (falha ao abrir, conexão, player caiu ou sem resposta), sondagem local atrasada (2 min), avanço do vídeo interrompido (90 s) e resgate bloqueado. Canal fora do ar, em fila, desativado ou pausado não gera erro. Não garante presença de bônus/recompensas.
- **Segundo plano**: mostra perfil de desempenho, janela, renderização e estado informado de limitação de timers, quando disponível. Ocultar renderização é normal; não prova que a Hunt esteja parada. Se o intervalo do próprio monitor superar 75 s (ou relógio retroceder), registra interrupção observada e reinicia as bases de progresso para evitar diagnóstico falso após suspensão. O monitor não executa enquanto o computador está suspenso ou o aplicativo fechado.

## Avisos e dados

Os limites de silêncio, Hunt e XP são ajustáveis na própria aba. Avisos do Deck e do Windows (caso habilitados em Ajustes) podem ser desativados independentemente. Agrupamento de notificações, com intervalo mínimo de 2 minutos e sem repetir a mesma ocorrência enquanto permanecer ativa. O histórico registra detecção, mudança de gravidade e encerramento da condição, não garantindo que uma recuperação tenha ocorrido (fechar conta também encerra o monitoramento). A lista mantém até 400 ocorrências de 14 dias. São eventos locais guardados no AppData existente, sem senhas ou conteúdo de mensagens. Exportação JSON pela aba Saúde.

O monitor não inventa progresso ausente: é necessário observar a atividade nesta execução. A saúde de uma conta não substitui confirmação no jogo. As estimativas dependem dos dados que o jogo e o player realmente enviam.
