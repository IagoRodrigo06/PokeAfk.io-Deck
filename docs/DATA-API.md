# PokeAfk Deck · Data API v1 — Matz

A aba Dados observa as mensagens que o cliente já recebe, sem requisitar dados
adicionais ao jogo. O mapa guarda somente tipos, contagens, horários e amostras
limitadas de estruturas (campos e tipos, não os valores). É atualizado enquanto
o Deck roda. A opção Pausar para somente o mapeamento, não o jogo ou os
coletores existentes. Limpar mapa não altera nenhum outro dado.

## API HTTP local
Ative em Dados > Ativar API. Copie a URL e o token. O endereço é 127.0.0.1,
porta dinâmica; não é possível consultar de outra máquina. O token é temporário,
gerado novamente a cada ativação; não é o token do jogo. Não compartilhe.
Somente clientes locais com cabeçalho Bearer, sem CORS e somente GET.
Exemplo no PowerShell (substitua URL e TOKEN):
```powershell
$base = "http://127.0.0.1:PORTA/api/v1"
$headers = @{ Authorization = "Bearer TOKEN" }
Invoke-RestMethod "$base/accounts" -Headers $headers
Invoke-RestMethod "$base/pokemon?account=1" -Headers $headers
```

| Endpoint GET | Dados |
|---|---|
| /dashboard | Dashboard consolidado de 7 dias, com saldos, coleção, XP e Hunts; account filtra a conta |
| /accounts | Estado, nível e última informação de XP, tamanho do time, Hunt |
| /pokemon | Time/caixa observados, nível, espécie, shiny, IV, natureza e golpes |
| /inventory | Bolsa e moedas observadas |
| /market | Anúncios no cache (não o mercado inteiro), preço, IVs quando disponíveis |
| /marketintel | Até 250 ofertas recentes de Pokémon em dinheiro, comparáveis e desconto estimado (filtros padrão) |
| /hunts | Hunt atual, sessões salvas, histórico de XP e capturas observadas |
| /economy | Saldo observado das três moedas (não fluxo contábil) |
| /events | Eventos já recebidos do servidor, não previsões |
| /messages | Mapa estrutural agregado; sem payload bruto |

Use ?account=1 até 4 quando desejar filtrar. O mercado é um cache compartilhado
(a conta é a última que observou o anúncio); eventos globais permanecem globais.
Campos sem informação retornam null; dados salvos podem estar desatualizados,
confira os horários. Estruturas limitadas a 120 tipos e 4 amostras por tipo,
com contagens cumulativas; amostras são coletadas no máximo a cada minuto por tipo.
O mapa usa o armazenamento JSON local já existente, não SQLite nesta versão.
Nenhum endpoint permite ações, compras, batalhas ou comandos para o servidor.
A API não inicia com o Deck e encerra com ele; o mapa continua com a bandeja.
As rotas HTTP são locais ao Deck, não uma API oficial do PokeAFK.

## Mudança na 0.1.14
O endpoint /captures foi retirado junto com o gerenciador de capturas. Os eventos de captura continuam disponíveis em /hunts e no Dashboard.
