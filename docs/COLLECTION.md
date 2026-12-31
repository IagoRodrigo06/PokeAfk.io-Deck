# Coleção inteligente — PokeAfk Deck 0.1.15 | Matz

Abra Coleção no menu lateral. É utilizada a última coleção recebida pelo cliente de cada conta, em mensagens welcome/me (e o cache local existente), incluindo time e caixa. Não é necessário abrir a caixa, o mercado ou cada Pokémon. A coleta existente continua mesmo em outras abas e na bandeja; a tela calcula as notas a partir dos dados disponíveis ao abrir e se atualiza automaticamente enquanto visível, respeitando o perfil de desempenho. Sem ações ou novas consultas ao servidor. Frequência da tela: cerca de 5 segundos, ou maior no perfil econômico.

## Critérios

* IV total: soma dos seis atributos (0–186). IV 186 é perfeito; IV 170+ é destaque pelo total, não uma promessa de preço.
* Perfil: físico se ATQ base >= 1,15 × ATE base; especial se ATE base >= 1,15 × ATQ base; misto nos demais. O catálogo é o do motor do jogo. Formas especiais só usam atributos confirmados pelo seletor do motor; sem confirmação, perfil e nota ficam indisponíveis até uma leitura válida.
* IV útil: média ponderada dos IVs em percentagem. Ordem HP, ATQ, DEF, ATE, DFE, VEL. Pesos físico [16,40,12,0,12,20], especial [16,0,12,40,12,20], misto [15,25,10,25,10,15]. As notas são uma heurística de qualidade genética, não fórmula oficial de combate. 95+ elite, 88+ excelente, 78+ bom. Nível, shiny e natureza não alteram a nota.
* Comparação entre iguais: maior IV útil observado entre Pokémon da mesma espécie, forma e condição shiny. Empates são destacados; não mede a força absoluta entre espécies. IV sem informação não ganha nota.
* Destaques: shiny, IV 170+ ou IV útil >= 88. Outros filtros estão disponíveis em Exibir. Exportar JSON salva a coleção observada completa (não apenas o filtro).
* A soma é por slot da conta. Duplicatas transitórias no time/caixa são removidas quando existe UID, sem expor esse identificador na exportação. Sem UID não é possível deduplicar com segurança. A leitura anterior pode estar desatualizada e corresponder ao login anterior do slot; confira o horário e espere a próxima informação do jogo.

A atualização não apaga logins nem configurações. Não reinstale extensões. O mapa JSON estrutural enviado pelo usuário não contém os IVs reais e não é importado para a coleção. O avaliador não executa compras, vendas, solturas, trocas ou mudanças nas contas.
