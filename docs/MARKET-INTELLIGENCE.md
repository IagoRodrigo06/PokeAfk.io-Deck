# PokeAfk Deck 0.1.9 · Inteligência de mercado — Matz
Abra Mercado > Inteligência. Abra o RMT normalmente em uma ou mais contas para
coletar os anúncios que o jogo já envia. O Deck não solicita páginas, não simula
cliques e não compra. Nenhum histórico anterior à versão 0.1.9 é inventado.

- O histórico registra no máximo uma observação do mesmo anúncio por dia UTC;
  atualiza o preço se mudar. IDs são transformados em hash. As quatro contas
  compartilham o histórico. Não guardamos o vendedor, nome do jogador ou token.
- Retenção: até 30 dias UTC e 30.000 registros anúncio-dia, prevalecendo o limite
  atingido primeiro. Gravação a cada 30 segundos e ao fechar o Deck, em
  %APPDATA%\PokeAfk Deck\mercado-inteligencia-v1.json, separado dos outros dados.
- Referência: mediana dos últimos preços de anúncios distintos no período
  selecionado, excluindo o próprio anúncio. Usa até os 1.000 anúncios mais
  recentes por espécie/forma/shiny (ou item). Pokémon: nível próximo (diferença
  máxima de 5 ou 20% do menor nível) e diferença de IV total de até 12.
  Pelo menos 5 anúncios comparáveis; 5–14 = amostra moderada, 15+ = alta
  amostragem, não promessa de preço justo. Natureza, golpes, raridade de
  vendedor e outros atributos não são avaliados. Não calcula preço de venda.
- Moeda selecionada é avaliada separadamente, sem conversão entre dinheiro
  e gemas. O filtro de preço máximo limita as oportunidades, não a referência.
- Perfis: físico Atq>=29/Vel>=25; especial AtE>=29/Vel>=25; defensivo
  HP/Def/DfE>=29; perfeito todos 31. Ajuste cada mínimo manualmente usando
  Personalizado/todos. IV ausente não atende a um mínimo individual.
  Ordem dos IVs: HP, Atq, Def, AtE, DfE, Vel.
- Desconto = (1 - preço/mediana) × 100; positivo indica oferta abaixo da mediana.
  Apenas anúncios recentes no cache (até 30 minutos) são candidatos; mesmo
  esses podem já ter sido vendidos. Para o alerta opcional, só são usados
  anúncios vistos nos últimos 2 minutos, com intervalo mínimo de 1 minuto.
  Ativar alertas salva os filtros atuais; desative e reative para mudar a regra.
  Notificação Windows respeita Ajustes > Notificações. Alertas não compram.
- Escolha a espécie/item e a variante para ver a mediana diária. Os filtros de
  nível e IV reduzem diferenças, mas a série pode misturar níveis e IVs nela.
- O JSON exportado contém apenas o histórico normalizado, não os valores
  brutos das mensagens WebSocket. API local /api/v1/marketintel: comparação
  padrão de Pokémon em dinheiro (14 dias, 30% de desconto, sem filtro por
  espécie), até 250 linhas; account filtra as linhas retornadas, não a base
  de comparação global. A API continua opcional e autenticada.
- Não há confirmação de venda, volume real negociado, preço justo garantido
  ou leitura de páginas que o usuário não abriu.
