# Desempenho — PokeAfk Deck 0.1.14 | Matz

Em Ajustes > Desempenho, selecione o perfil e salve. Pode mudar durante o uso, sem reiniciar as contas.
O padrão é Equilibrado com modo econômico automático ao minimizar ou ocultar na bandeja. O perfil anterior é restaurado ao mostrar a janela.

| Perfil | Atualizações de estado (mín.) | Consultas periódicas do painel |
|---|---|---|
| Máximo | 330 ms | intervalo original |
| Equilibrado | 800 ms | 5 s ou mais |
| Econômico | 2 s | 10 s ou mais |

Em segundo plano, Equilibrado/Econômico evitam atualizações meramente visuais e consultas repetidas das abas. Os estados e dados recebidos continuam sendo processados, assim como mercado, eventos, recompensas, captura, sessões e extensões. Nenhum perfil muda backgroundThrottling dos jogos, fecha contas ou pausa os timers do jogo. Não há garantia contra desconexões externas, suspensão do Windows ou bugs do cliente.

## Ocultar renderização (experimental, desativado por padrão)
Opcionalmente, o Deck pode ocultar a apresentação nativa de contas do pokeAFK que não estão visíveis. O WebContents permanece anexado, com o mesmo tamanho, sessão e temporizadores. Equilibrado aplica isso quando a janela está oculta; Econômico também quando a conta está fora da aba visível. Contas visíveis, destacadas, em sincronização ou protegidas individualmente não são ocultadas. Não é um limitador de FPS; o Electron só permite setFrameRate em renderização offscreen, que esta arquitetura não utiliza. Se uma extensão, animação ou Hunt não funcionar corretamente, desative a opção ou proteja a conta. Não foi testado no jogo real.

## Monitor
RAM é memória residente dos processos do Electron, somada sem deduplicar páginas compartilhadas. CPU usa medidas cumulativas normalizadas pelos processadores lógicos quando disponíveis; caso contrário, usa o percentual reportado pelo Electron, identificado com (E). Primeira amostra e processos novos podem não ter CPU. Os números por conta são do processo principal da página; compartilhamento de PID é sinalizado e a soma geral não duplica esse processo. Workers/extensões podem usar outros processos. O processo GPU mostra RAM e CPU do processo se disponível, não utilização física de GPU/VRAM. Para isso, consulte o Gerenciador de Tarefas do Windows. A qualidade da live é controlada manualmente no player para não afetar recompensas. O motor de cálculo já usa throttling em sua janela isolada após carregar, mas não é descarregado neste lançamento.

A economia real depende dos jogos, lives e hardware. Nenhum percentual de redução é prometido sem medição. Compare as amostras no monitor com o mesmo conjunto de contas/lives e aguarde alguns minutos em cada modo.

A leitura periódica do painel nativo de captura foi retirada na 0.1.14. O histórico de capturas recebidas do jogo continua.
