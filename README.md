# DY Tech Space

O **DY Tech Space** é um aplicativo web instalável (PWA) de organização pessoal, inspirado no conceito de ferramentas de gestão de projetos como o Azure DevOps, mas pensado para uso individual e para qualquer área da vida — não apenas programação.

A ideia é reunir, em um só lugar, espaços personalizáveis para qualquer área — estudos, projetos, trabalho, vida pessoal ou o que a pessoa quiser — cada um com suas abas de trabalho: visão geral, projetos, board, estudos e snippets. Não há ambiente predefinido: o app começa totalmente vazio e a pessoa cria o primeiro espaço do jeito dela.

## Funcionalidades atuais

- **Início vazio:** na primeira abertura não existe nenhum espaço, projeto, tarefa, plano ou snippet predefinido. Uma tela de boas-vindas convida a criar o primeiro espaço com nome, descrição, cor e símbolo escolhidos pela pessoa; ao criar, ele já abre selecionado e as abas funcionam com estados vazios próprios.
- **Espaços personalizáveis:** crie quantos espaços quiser, selecione um na barra lateral e exclua qualquer espaço (inclusive o último, o que apaga os dados vinculados a ele, com confirmação, e volta à tela inicial vazia).
- **Visão geral:** contagem de espaços, projetos ativos, tarefas abertas e concluídas, snippets e progresso geral dos estudos, com atalhos para as abas, próximas tarefas e planos em andamento.
- **Projetos e laboratórios:** dentro de cada espaço, crie projetos com área/categoria, tipo (Projeto ou Laboratório), status (Ideia, Em andamento, Pausado ou Concluído), descrição, próximo passo, stack/tags e link opcional. O card mostra quantas tarefas vinculadas estão abertas e permite trocar o status.
- **Board por espaço:** colunas **A fazer**, **Fazendo** e **Concluído**; adicione tarefas com título, prioridade, prazo opcional e vínculo opcional a um projeto do espaço; mova tarefas entre colunas com botões (funciona bem no celular) e exclua tarefas. Excluir um projeto não apaga as tarefas: elas ficam sem projeto.
- **Estudos por área:** trilhas vinculadas ao espaço selecionado, com área/categoria e itens em três estados — **A fazer**, **Estudando** e **Concluído** — com barra de progresso por trilha.
- **Snippets:** biblioteca por espaço com título, linguagem, código e anotação; busca por título, linguagem ou código e botão para copiar.
- **PWA:** manifesto, ícones e service worker básico para instalação e cache do app shell.
- **Interface responsiva:** pensada para PC e celular, em português e com visual escuro.

> **Sem IA por enquanto:** por decisão de produto, esta versão não tem mentor, chat nem recursos de IA. Um módulo de IA pode entrar no futuro como opcional, sem mudar a base de organização do app.

> **Nota importante:** nesta versão, os dados ficam salvos **localmente no navegador** (`localStorage`). Não há login nem sincronização entre aparelhos ainda. Limpar os dados do navegador apaga as informações salvas. Quem já testou versões anteriores não perde nada: espaços, projetos, tarefas, planos e snippets salvos são preservados na migração, inclusive os antigos de exemplo. Para ver a experiência de primeira abertura ou recomeçar do zero, use a opção **Apagar dados locais e recomeçar** no rodapé da barra lateral: ela pede confirmação e apaga todos os espaços, projetos, tarefas, planos e snippets deste navegador, voltando à tela vazia.

## Como rodar localmente no Windows

Pré-requisito: [Node.js](https://nodejs.org/) instalado (versão LTS recomendada).

Abra o **CMD** na pasta do projeto e rode:

```bat
npm install
```

Depois, ainda no **CMD**, inicie o servidor de desenvolvimento:

```bat
npm run dev
```

Em seguida, abra no navegador:

```text
http://localhost:3000
```

Para gerar e testar a versão de produção localmente, use no **CMD**:

```bat
npm run build
npm run start
```

## Como testar no celular na mesma rede

1. Conecte o celular e o computador na **mesma rede Wi-Fi**.
2. No **CMD**, na pasta do projeto, inicie o servidor acessível pela rede local:

   ```bat
   npm run dev -- --hostname 0.0.0.0
   ```

3. Descubra o endereço IP local do computador. No **CMD**, rode:

   ```bat
   ipconfig
   ```

   Procure o campo **Endereço IPv4** do adaptador de rede em uso (algo como `192.168.0.10`).
4. No navegador do celular, abra `http://SEU-IP:3000` (por exemplo, `http://192.168.0.10:3000`).
5. Se a página não abrir, verifique se o firewall do Windows liberou o Node.js para redes privadas.

Observação: a instalação como PWA e o service worker normalmente exigem HTTPS ou `localhost`. Ao acessar pelo IP da rede local, o app funciona no navegador, mas o navegador pode não oferecer a instalação até o app ser publicado com HTTPS.

## Roadmap

- **Sprint 1 — Conta, nuvem e instalação:** login de usuário, banco de dados Postgres, migração dos dados locais, publicação em HTTPS e sincronização dos espaços, tarefas e planos entre PC e celular.
- **Sprint 2 — Núcleo estilo Azure DevOps:** backlog em lista, sprints pessoais semanais, tipos de item (tarefa, meta, ideia, estudo, bug), tags, prioridades, prazos, busca, filtros e modelos prontos de espaço.
- **Sprint 3 — Planos de estudo avançados:** trilhas com materiais por link, meta semanal, registro de sessões, revisões programadas e gráficos de progresso.
- **Sprint 4 — Wiki, notas e snippets:** páginas de notas por espaço em Markdown, biblioteca de snippets e comandos, links e anexos organizados e busca global.
- **Sprint 5 — Dashboard personalizável e automações:** widgets configuráveis, tarefas recorrentes, lembretes e notificações do PWA, gráficos de evolução e integração com o GitHub.
- **Sprint 6 — Polimento e v1.0:** testes automatizados, acessibilidade, desempenho, exportação e backup dos dados e README de portfólio.

## Tecnologias

- Next.js (App Router) com React e TypeScript
- CSS próprio, sem framework visual pesado
- PWA com manifesto e service worker
- Persistência local com `localStorage` nesta sprint

## Licença

Este projeto é distribuído sob a licença [MIT](LICENSE).
