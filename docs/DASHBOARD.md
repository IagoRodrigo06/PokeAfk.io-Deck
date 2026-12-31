# Dashboard geral — PokeAfk Deck 0.1.10 — Matz

Acesse a aba Dashboard. O painel é somente leitura, atualizado a cada 5 s
enquanto visível. O histórico de saldos é coletado mesmo na bandeja.

- Selecione todas as contas ou uma individual, e Hoje, 7 ou 30 dias
  (dias corridos do fuso horário local). O saldo atual, coleção e estado da
  conta mostram o último dado conhecido, independentemente do período.
- Totais têm cobertura por conta. Valores ausentes não são substituídos
  por zero. Saldo em cache de versões anteriores é identificado.
- Historiza somente campos de dinheiro, gemas e diamantes explicitamente
  observados nas mensagens da bolsa, por conta e moeda. Guarda a última
  observação de cada janela de 15 minutos e o último valor recebido por
  moeda. Não faz interpolação de dias não observados. Retenção de até
  90 dias e 34.564 registros; grava cada 30 s e ao fechar. Arquivo:
  %APPDATA%\PokeAfk Deck\dashboard-contas-v1.json.
- Não há histórico de saldos retroativo. O delta é líquido entre a
  primeira e a última observação retida no intervalo, não lucro de farm.
  Pode haver gastos, vendas, ajustes ou transferências. Se só houver
  uma leitura, aparece —. Os horários de comparação podem variar por conta.
- O painel usa o histórico de XP existente (até 5.000 leituras por slot).
  Só calcula XP acumulado observado quando o valor corresponde à curva
  do nível do treinador. Uma queda torna o delta indisponível. Níveis
  podem ser comparados independentemente do XP. Não soma XP das sessões
  para evitar contagem dupla. Capturas são eventos recebidos, não um
  total garantido da conta. Sessões exibidas são as iniciadas no período.
- A coleção usa o último time e caixa observados, deduplicando UID se
  disponível; contagens de IV 186 incluem apenas IVs individuais completos.
  O Pokémon indicado é a liderança calculada com a regra já usada pelo Deck.
- Rendimento XP/h é a média recebida do Analisador; o ranking só usa contas
  conectadas com leitura da Hunt nos últimos 3 minutos. Não verifica se a
  caça continua ativa. Ovos/lives refletem os últimos estados conhecidos.
- Gráficos exibem até 30 datas, sem preencher lacunas. Se só existir uma
  leitura diária, mostra um ponto. A tabela informa valores exatos.
- Histórico é por slot do Deck. Trocar um login no mesmo slot pode misturar
  dados históricos; não se presume que sejam a mesma identidade.
- Exportar JSON salva a seleção atual sem dados brutos de login, senha,
  token, ID de Pokémon ou nomes de jogadores provenientes do jogo.
  O endpoint autenticado /api/v1/dashboard usa 7 dias e aceita ?account=1–4.
- Não são feitas compras, automações de rota nem requisições ao jogo.
