# Metas XP
Abra Metas XP no menu lateral. Automático usa o nível e XP total recebidos
da conta escolhida, atualizados passivamente. Informe a meta e as horas de
farm diárias (24 por padrão). O ritmo vem da última média de XP/h do
Analisador; o painel mostra a data e sinaliza leituras antigas ou offline.
Pode substituir somente o ritmo por XP/h ou XP/dia manual.

Manual permite simular sem abrir uma conta. Informe nível e progresso em
percentual, XP adquirido naquele nível ou XP acumulado (treinador).
O botão Usar dados da conta copia os dados recebidos, sem alterar o jogo.
XP/dia corresponde às horas de farm configuradas. A meta automática de cada
conta é guardada no navegador local. O tempo em dias é uma estimativa da
duração em dias equivalentes de farm, não uma data garantida.

A curva acumulada local foi conferida exatamente com os nove exemplos de
XP total e XP para o próximo nível fornecidos pelo jogo (50, 100, 150, 200,
225, 250, 300, 400, 500). Ela possui níveis 1 a 1001; não extrapolamos além.
XP restante = XP acumulado no nível de destino menos XP já adquirido.
O percentual digitado é convertido em XP inteiro, arredondado para baixo.
Tempo de farm = XP restante / XP por hora; dias = tempo / horas diárias.
O cálculo não reaplica bônus de XP que já estejam presentes no ritmo lido.

Pokémon: a regra mostrada pelo jogo iguala o custo de cada nível acima do
225 ao do treinador. Por isso, no modo manual, só calculamos a partir
de Nv. 226, até Nv. 1000, assumindo o teto liberado conforme os itens do
jogo; não estimamos a curva desconhecida dos níveis anteriores. Informe
o nível do treinador e o XP/h efetivo do Pokémon, com bônus e penalidades.
O Deck não usa a média de XP do treinador para prever evolução do Pokémon.
