# PokeAfk Deck

**Versão 0.2.3 · Matz · Windows x64**

Aplicativo desktop independente para organizar contas do pokeAFK, analisar dados de jogo e acompanhar o progresso. Desenvolvido com Electron e JavaScript.

## Recursos
- Até quatro contas com sessões isoladas, grade, foco e execução em segundo plano.
- Dashboard, Hunts, simulador de rota, calculadora e metas de XP, Laboratório IV com importação de Pokémon e simulações manuais.
- Avaliador de coleção com perfis físico/especial/híbrido/defensivo, pesos por espécie e natureza, inteligência de mercado, finanças e estoque.
- Saúde das contas, notificações locais e integrações Discord/ntfy.
- Gerenciador de lives Twitch/Kick, extensões locais e API de entrada autorizada.
- Perfis de desempenho, central de dados e API local de leitura.

## Navegação do workspace

Contas fica fixo acima da rolagem lateral. Monitoramento reúne Dashboard, Saúde, Alertas e Eventos; Progressão reúne Hunts, Farm XP, Metas XP, Calculadora e Histórico; Coleção e estoque reúne Avaliador, Bolsa e Recursos; Mercado e finanças reúne Mercado e Financeiro; Ferramentas reúne Lives, Extensões, Dados/API e Guia. Ajustes continua disponível. As áreas lembram a seção visitada durante a execução. Ao ocultar o menu, Contas permanece acessível pelo cabeçalho. As sessões e o armazenamento local não mudaram.

## Desenvolvimento

Pré-requisitos: Git, Node.js e npm (versão LTS compatível com as dependências), e Windows para testar a distribuição x64.

```bash
npm install
npm test
npm start
```

Para gerar o instalador Windows:

```bash
npm run build:win
```

O instalador será produzido em `dist/`. O build depende de acesso aos pacotes npm e aos artefatos oficiais do Electron/electron-builder. O instalador novo não foi validado em Windows neste ambiente. A versão portátil 0.2.3 foi empacotada e verificada separadamente. Veja [README.txt](README.txt) para instruções de instalação, atualização e uso.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `src/` | Processo principal, interface, motor, módulos e integrações |
| `assets/` | Identidade visual |
| `data/` | Dados estáticos e curva de XP |
| `docs/` | Documentação funcional |
| `scripts/` | Ferramentas auxiliares de empacotamento e ícone |
| `tests/` | Testes automatizados |

## Documentação

[API local](docs/DATA-API.md) · [Dashboard](docs/DASHBOARD.md) · [Coleção](docs/COLLECTION.md) · [Mercado](docs/MARKET-INTELLIGENCE.md) · [Finanças](docs/FINANCE.md) · [Recursos](docs/RESOURCES.md) · [Saúde](docs/ACCOUNT-HEALTH.md) · [Notificações](docs/NOTIFICATIONS.md) · [Desempenho](docs/PERFORMANCE.md) · [Metas XP](docs/XP-GOALS.md) · [Laboratório IV](docs/POKEMON-LAB.md).

## Privacidade e distribuição

O repositório contém apenas código e arquivos necessários ao projeto. Dados pessoais, sessões, tokens, webhooks, instalações locais e binários não devem ser versionados. A API local exige autenticação e inicia desativada. Os dados do aplicativo permanecem no perfil local do usuário.

O projeto é independente do jogo e das plataformas de streaming. Consulte [LICENSE](LICENSE) e [THIRD_PARTY.md](THIRD_PARTY.md) para atribuições e condições de terceiros. Não publique o código ou redistribua dependências derivadas antes de confirmar os direitos aplicáveis; o repositório inicial é privado.

## Estado da versão

111 testes automatizados aprovados na versão 0.2.3. Validação de execução real em Windows, plataformas externas e extensões individuais continua necessária.
