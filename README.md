# DY Tech Space

> Um **Azure DevOps pessoal**: aplicativo web instalável (PWA) para organizar projetos, tarefas, estudos e conhecimento em espaços personalizáveis — para qualquer área da vida, não apenas programação.

O DY Tech Space nasceu como projeto de portfólio e uso diário, construído em sprints com aprovação entre cada entrega. A ideia central é simples: **o app começa totalmente vazio**. Não existe ambiente predefinido, espaço de exemplo nem dashboard montado — a pessoa cria o primeiro espaço do jeito dela, liga só os widgets que quiser na Visão geral e organiza cada área com as próprias abas de trabalho.

**Destaques**

- **Espaços personalizáveis** para estudos, projetos, trabalho ou vida pessoal, cada um com Visão geral, Backlog, Projetos, Board, Estudos, Notas e Snippets.
- **Backlog estilo Azure DevOps**, com tipos de item, tags, prioridades, prazos, busca, filtros e **sprints semanais** — itens abertos de semanas passadas passam sozinhos para a semana atual.
- **Estudos avançados**: trilhas com meta semanal, link de material, sessões registradas, revisões programadas e gráficos de progresso.
- **Notas em Markdown** com renderização segura (sem HTML cru) e **busca global** em todos os espaços, sem diferenciar acento.
- **Dashboard personalizável** que começa zerado, tarefas recorrentes, lembretes ao abrir o app e cartões de repositórios públicos do GitHub, sem token.
- **Conta e sincronização** com Supabase (login + Postgres com Row Level Security) ou **modo local** sem nenhuma conta, salvando no navegador.
- **Backup em JSON** com exportação completa e importação validada, mesclando sem apagar nada ou substituindo com confirmação explícita.
- **PWA responsivo** em português, temas DY Paisagens (Praia, Mata e Ipê, claro e escuro) e Padrão claro/escuro, instalável no Android e no PC, com testes automatizados da lógica principal.
- **App Windows baixável** (Tauri v2): janela própria com ícone DY que abre o app publicado, instalador nas Releases do GitHub, mesma conta e mesmos dados.
- **App Android baixável** (TWA/Bubblewrap): APK com ícone DY que abre o app publicado em tela cheia, nas Releases do GitHub para instalar fora da Play Store, mesma conta e mesmos dados.

## Funcionalidades atuais

- **Início vazio:** na primeira abertura não existe nenhum espaço, projeto, tarefa, plano, snippet ou nota predefinido. Uma tela de boas-vindas convida a criar o primeiro espaço com nome, descrição, cor e símbolo escolhidos pela pessoa; ao criar, ele já abre selecionado e as abas funcionam com estados vazios próprios.
- **Conta e nuvem (Sprint 1):** cadastro com confirmação de e-mail (link ou código), login, **Esqueci minha senha** com recuperação por e-mail e **exclusão da própria conta** com todos os dados, por e-mail e senha com [Supabase](https://supabase.com/) (autenticação + banco Postgres). Com login, espaços, projetos, tarefas, planos de estudo, itens, snippets e notas ficam salvos na conta e sincronizam entre PC e celular. Cada usuário só enxerga os próprios dados, garantido pelo Row Level Security do banco.
- **Importação dos dados locais:** quem já usava o app antes do login, ao entrar pela primeira vez com a conta ainda vazia, recebe a oferta de importar os dados salvos naquele navegador para a conta, sem apagar a cópia local.
- **Espaços personalizáveis:** ao entrar, a primeira tela mostra todos os espaços em quadrados arredondados com botão **Criar mais**; clicar num quadrado entra no espaço e clicar em **DY Tech Space** no topo da barra volta para essa tela. Crie quantos espaços quiser, selecione um na barra lateral ou na grade, edite nome, descrição, símbolo e cor de qualquer espaço pelo botão de editar e exclua qualquer espaço (inclusive o último, o que apaga os dados vinculados a ele, com confirmação, e volta à tela inicial vazia). A barra lateral é redimensionável arrastando a borda direita (duplo clique volta ao tamanho padrão), com largura mínima que não espreme o conteúdo; no desktop, o botão de três listras recolhe a barra inteira numa bolinha flutuante no canto superior esquerdo, com animação ondulada e fluida (só `transform`/`opacity`, sem borrar o conteúdo), e clicar na bolinha reabre. Largura e estado recolhido ficam salvos neste aparelho.
- **Visão geral personalizável (Sprint 5):** a Visão geral é montada por seções (widgets) — cartões de métricas, lembretes, gráficos de itens, atalhos, próximas tarefas, planos em andamento e repositórios do GitHub. No botão **Personalizar**, cada seção pode ser mostrada/ocultada e reordenada com botões subir/descer (funciona bem no celular, sem arrastar), e cada cartão de métrica (sprint atual, atrasados, estudo na semana, revisões, notas etc.) pode ser ocultado individualmente. Todos os números e listas são do **espaço selecionado** (cada espaço tem a própria Visão geral). Quem começa a usar encontra a Visão geral zerada, sem nenhuma seção ou cartão ligado, e personaliza do zero ligando só o que quiser. A preferência fica salva na conta (modo nuvem) ou no navegador (modo local), com botão para zerar a personalização.
- **Tarefas recorrentes (Sprint 5):** cada item pode repetir **todo dia, toda semana ou todo mês**. Ao concluir um item recorrente, a próxima ocorrência é criada automaticamente — mesmo título, tipo, tags, projeto, prioridade e recorrência, status **A fazer** e prazo avançado pelo período (a partir do prazo atual ou de hoje; se estava muito atrasado, avança até cair em hoje ou no futuro, para não nascer vencida). A sprint acompanha a semana do novo prazo quando o item tinha sprint. Um aviso confirma a criação, e alternar o status de um item já concluído não duplica nada. A data de conclusão fica registrada e alimenta o gráfico de concluídos.
- **Lembretes (Sprint 5):** painel na Visão geral com prazos vencendo (hoje ou atrasados), revisões pendentes e itens abertos da sprint atual. Com o botão **Ativar lembretes**, o navegador pede permissão de notificação e, ao abrir o app, dispara no máximo **um resumo por dia** do que está vencendo. É um lembrete **ao abrir o app**, não um push com o app fechado — push de verdade exigiria um servidor de notificações e ficou fora desta versão.
- **Gráficos de itens (Sprint 5):** barras em CSS, sem biblioteca, com os itens concluídos por dia nos últimos 7 dias (pela data de conclusão registrada a partir desta versão) e a distribuição dos itens do espaço por status, somando-se ao gráfico de estudo da Sprint 3.
- **Integração com o GitHub (Sprint 5):** projeto cujo link aponta para `github.com/owner/repo` ganha um cartão com os dados **públicos** do repositório — descrição, linguagem principal, estrelas, issues abertas e último push — buscados na API pública do GitHub, **sem token** (nunca pedimos nem guardamos token), com cache curto. Repositório privado ou inexistente mostra só o link, com aviso discreto. A Visão geral tem uma seção listando os repositórios dos projetos do espaço.
- **Backlog e sprints semanais (Sprint 2):** lista de itens de trabalho do espaço com busca por texto e filtros por projeto (inclusive sem projeto), status, tipo, prioridade, tag e sprint; o mesmo filtro de projeto vale no board. Cada item tem tipo (Tarefa, Bug, Ideia, Meta, Estudo ou Pessoal), tags livres separadas por vírgula, prioridade, prazo opcional, projeto vinculado opcional e sprint semanal opcional — sprint atual, próxima semana, outra semana escolhida por data, ou nenhuma (fica no backlog). A lista ordena por prazo e prioridade, com concluídos por último e atrasados destacados, e permite trocar o status, editar todos os campos e excluir direto na lista. Ao abrir o app, itens não concluídos de semanas passadas entram sozinhos na sprint da semana atual; concluídos ficam na semana da entrega, como histórico.
- **Projetos e laboratórios:** dentro de cada espaço, crie projetos com área/categoria, tipo (Projeto ou Laboratório), status (Ideia, Em andamento, Pausado ou Concluído), descrição, próximo passo, stack/tags e link opcional. O card mostra quantas tarefas vinculadas estão abertas, permite trocar o status e tem botão **Editar** para alterar todos os campos depois de criado.
- **Board por espaço:** colunas **A fazer**, **Fazendo** e **Concluído** com os mesmos itens do backlog; os cards mostram tipo, sprint, tags, prioridade, projeto e prazo (atrasados em destaque). Adicione itens pelo mesmo formulário do backlog, mova entre colunas com botões (funciona bem no celular), edite pelo backlog e exclua. Excluir um projeto não apaga os itens: eles ficam sem projeto.
- **Estudos avançados (Sprint 3):** trilhas vinculadas ao espaço selecionado, com área/categoria, **meta semanal em minutos** editável (0 = sem meta) e itens em três estados — **A fazer**, **Estudando** e **Concluído**. Cada item pode ter **link do material** (http/https, abre em nova aba) e **revisão programada**: ao concluir, agende para daqui a 1, 7 ou 30 dias ou numa data livre; a seção **Revisões** mostra as vencidas e as de hoje primeiro, e marcar como feita reagenda para 7 dias ou encerra, à escolha. O **registro de sessões** guarda trilha, item opcional, minutos (com atalhos de 15, 25 e 50), data e anotação, com lista de sessões recentes e exclusão. Os **gráficos de progresso** (barras em CSS, sem biblioteca) mostram os minutos por dia nos últimos 7 dias, o total da semana de segunda a domingo contra a meta de cada trilha e a sequência de dias seguidos estudando.
- **Notas / wiki (Sprint 4):** páginas por espaço em **Markdown** (títulos, negrito, itálico, código inline e em bloco, listas, citação, linha horizontal e links http/https), com editor **Escrever/Visualizar**, tags, **link útil opcional** e **notas fixadas** no topo da lista. A renderização é feita por um parser próprio que monta a página sem HTML cru: qualquer tag digitada na nota aparece como texto, e links com esquema diferente de http/https não viram link. Busca local por título, conteúdo e tag, sem diferenciar acento ou maiúsculas.
- **Snippets aprimorados (Sprint 4):** biblioteca por espaço com título, linguagem, código, anotação e **tags**, **edição completa**, filtros por linguagem e por tag além da busca (sem acento/caixa) e botão para copiar.
- **Links organizados (Sprint 4):** cada nota pode guardar um link útil validado (http/https), aberto em nova aba pelo botão na nota; projetos e itens de estudo já tinham os seus links. **Anexos de arquivo ficam fora por enquanto**: eles exigiriam um serviço de armazenamento (storage) e entram como limitação explícita desta versão.
- **Busca global (Sprint 4):** campo no topo do app que procura em **todos os espaços** — itens do backlog, projetos, trilhas e itens de estudo, notas e snippets — sem diferenciar acento ou maiúsculas, agrupando os resultados por tipo com o nome do espaço. Ao clicar, o app troca para o espaço e a aba certos, abre a nota (quando é nota) e destaca o item encontrado.
- **Exportação e backup (Sprint 6):** na barra lateral, **Exportar backup** baixa um JSON com todos os dados (espaços, projetos, itens, trilhas e seus itens, sessões, notas, snippets e a personalização da Visão geral), com a data no nome do arquivo. **Importar backup** valida o arquivo, mostra o resumo do conteúdo e só então pergunta: **mesclar** (adiciona cópias com ids novos e não apaga nada, mantendo a personalização atual) ou **substituir tudo** (apaga os dados atuais e restaura os do arquivo, incluindo a personalização dele, sempre com confirmação explícita). Arquivo inválido é recusado com mensagem amigável, sem tocar nos dados. Funciona nos modos local e nuvem — na nuvem, a importação grava primeiro com ids novos, então uma falha no meio não apaga o que já existia.
- **PWA:** manifesto, ícones e service worker básico para instalação e cache do app shell. Publicado com HTTPS (Netlify), pode ser instalado no Android e no PC.
- **Interface responsiva:** pensada para PC e celular, em português e com temas DY Paisagens: Praia como padrão, Mata e Ipê como alternativas e Padrão claro/escuro em azul/violeta DY, sempre com modo claro e escuro, com paisagem própria em SVG na barra lateral e preferência salva neste aparelho. No celular, navegação inferior de vidro sempre ao alcance do polegar, espaços em rolagem horizontal, board uma coluna por vez com encaixe, fontes e alvos de toque maiores e transições suaves entre áreas (com respeito a movimento reduzido). No desktop e no celular, visual refinado de vidro e paisagem temática: barra lateral flutuante, abas em pílula, cards com elevação discreta no hover e entrada em cascata curta, tudo animando só `transform`/`opacity`.

> **Sem IA por enquanto:** por decisão de produto, esta versão não tem mentor, chat nem recursos de IA. Um módulo de IA pode entrar no futuro como opcional, sem mudar a base de organização do app.

> **Modo local:** sem as variáveis do Supabase configuradas, o app continua funcionando como antes, salvando os dados **localmente no navegador** (`localStorage`), com um aviso discreto na barra lateral. É assim que ele roda ao clonar o repositório sem nenhuma conta. Nesse modo, limpar os dados do navegador apaga as informações salvas, e a opção **Apagar dados locais e recomeçar** volta à tela vazia. Com o Supabase configurado, o login é obrigatório e os dados vivem na conta.

## Como publicar (Supabase + Netlify, planos gratuitos)

### 1. Criar o projeto no Supabase

1. Crie uma conta gratuita em [supabase.com](https://supabase.com/) e clique em **New project**.
2. Nome sugerido: `dy-tech-space`. Defina uma senha forte para o banco e guarde-a (ela não é usada pelo app, só para administração).
3. Em **Region**, escolha **South America (São Paulo)** para o banco ficar perto do Brasil.
4. Aguarde o projeto terminar de ser criado.

### 2. Criar as tabelas

1. No painel do projeto, abra **SQL Editor** e clique em **New query**.
2. Abra o arquivo [`supabase/schema.sql`](supabase/schema.sql) deste repositório, copie o conteúdo inteiro, cole no editor e clique em **Run**.
3. Deve aparecer uma mensagem de sucesso. O script cria as tabelas `spaces`, `projects`, `tasks`, `study_plans`, `study_items`, `study_sessions`, `snippets`, `notes` e `user_preferences` (já com as colunas das Sprints 2, 3, 4 e 5: tipo, tags, sprint, recorrência e data de conclusão dos itens; meta semanal, material, revisão e sessões de estudo; tags dos snippets e a tabela de notas; preferências do dashboard), com índices e Row Level Security para cada usuário só acessar os próprios dados. Ele pode ser rodado de novo sem quebrar nada.

> **Atualizando da Sprint 5 para a Sprint 6 (v1.0.0):** não há script SQL novo. Testes, backup, acessibilidade e polimento não mudam o banco; basta publicar a versão nova.
>
> **Atualizando da Sprint 4 para a Sprint 5:** quem já tinha o banco criado não precisa recriar nada. Antes de publicar/testar a versão 0.6.0, rode o arquivo [`supabase/sprint-5.sql`](supabase/sprint-5.sql) no **SQL Editor** do Supabase (cole o conteúdo inteiro e clique em **Run**). Ele adiciona as colunas `recurrence` e `completed_at` à tabela `tasks` e cria a tabela `user_preferences` das preferências do dashboard, com Row Level Security, sem apagar nenhum dado, e pode ser rodado mais de uma vez. Se a versão nova for publicada antes desse passo, o app continua abrindo normalmente e os itens salvam como antes, mas a recorrência, a data de conclusão e a personalização do dashboard só persistem na nuvem depois que o script for rodado.
>
> **Atualizando da Sprint 3 para a Sprint 4:** quem já tinha o banco criado não precisa recriar nada. Antes de publicar/testar a versão 0.5.0, rode o arquivo [`supabase/sprint-4.sql`](supabase/sprint-4.sql) no **SQL Editor** do Supabase (cole o conteúdo inteiro e clique em **Run**). Ele cria a tabela `notes` das notas/wiki e adiciona a coluna `tags` aos snippets, com Row Level Security, sem apagar nenhum dado, e pode ser rodado mais de uma vez. Se a versão nova for publicada antes desse passo, o app continua abrindo normalmente e os snippets salvam sem as tags, mas criar nota avisa que falta rodar o script.
>
> **Atualizando da Sprint 2 para a Sprint 3:** quem já tinha o banco criado não precisa recriar nada. Antes de publicar/testar a versão 0.4.0, rode o arquivo [`supabase/sprint-3.sql`](supabase/sprint-3.sql) no **SQL Editor** do Supabase (cole o conteúdo inteiro e clique em **Run**). Ele adiciona a meta semanal às trilhas, material e data de revisão aos itens e cria a tabela `study_sessions` das sessões, com Row Level Security, sem apagar nenhum dado, e pode ser rodado mais de uma vez. Se a versão nova for publicada antes desse passo, o app continua abrindo e salvando trilhas e itens como antes, mas meta, material e revisão só persistem depois que o script for rodado, e registrar sessão avisa que falta rodar o script.
>
> **Atualizando da Sprint 1 para a Sprint 2:** quem já tinha o banco criado não precisa recriar nada. Antes de publicar/testar a versão 0.3.0, rode o arquivo [`supabase/sprint-2.sql`](supabase/sprint-2.sql) no **SQL Editor** do Supabase (cole o conteúdo inteiro e clique em **Run**). Ele só adiciona as colunas `item_type`, `tags` e `sprint_week` à tabela `tasks`, com padrões para os itens existentes, sem apagar nenhum dado, e pode ser rodado mais de uma vez. Se a versão nova for publicada antes desse passo, o app continua abrindo e salvando os itens como antes, mas tipo, tags e sprint só passam a persistir depois que o script for rodado.

### 3. Ajustar o login por e-mail (confirmação, recuperação e exclusão)

O app espera a **confirmação de e-mail ligada**: quem cria conta confirma pelo link ou pelo código do e-mail antes do primeiro acesso, quem esquece a senha usa **Esqueci minha senha** na tela de entrada e quem quer sair de vez usa **Excluir minha conta** na barra lateral. Para isso funcionar de verdade, ajuste no painel do Supabase:

1. **Confirm email ligado:** abra **Authentication > Providers > Email** (em painéis novos, **Authentication > Sign In / Providers > Email**), ligue **Confirm email** e salve. Com ele desligado, a conta entra direto sem confirmar e a tela de confirmação do app não aparece.
2. **URLs de retorno:** abra **Authentication > URL Configuration**. Em **Site URL**, coloque o endereço publicado do app (ex.: `https://dy-tech-space.yassulabs.workers.dev`). Em **Redirect URLs**, adicione esse mesmo endereço com `/**` no fim (`https://dy-tech-space.yassulabs.workers.dev/**`) e, para testar local, `http://localhost:3000/**`. Sem isso, o link do e-mail não volta para o app.
3. **Código no e-mail (opcional, recomendado):** por padrão o Supabase manda só um **link**. Para o e-mail trazer também o **código numérico** que o app aceita digitar, abra **Authentication > Email Templates**, edite **Confirm signup** e **Reset Password** e inclua `{{ .Token }}` no texto (ex.: "Seu código é: {{ .Token }}"), mantendo o link `{{ .ConfirmationURL }}` se quiser os dois caminhos.
4. **Exclusão de conta:** rode o script [`supabase/conta.sql`](supabase/conta.sql) no **SQL Editor** (cole o conteúdo inteiro e clique em **Run**). Ele cria a função que apaga somente a conta de quem está logado, com todos os dados dela. Quem roda o `schema.sql` completo já ganha a função junto. Sem esse passo, o botão do app avisa que a exclusão ainda não está ativada e nada é apagado.
5. **Conta criada direto no banco/painel:** contas criadas por SQL ou pelo painel, sem senha conhecida, são excluídas pelo próprio painel: **Authentication > Users**, localize o usuário, abra o menu dele e escolha **Delete user**. Os dados dela somem junto (cascade). O botão do app cobre as contas normais, com confirmação por e-mail + senha.

> O serviço de e-mail padrão do Supabase tem limite baixo de envios por hora e a mensagem pode cair em spam. Para uso além do pessoal, configure um SMTP próprio em **Authentication > Emails > SMTP Settings**.

### 4. Copiar as chaves do projeto

1. Abra **Settings > API**.
2. Copie o **Project URL** (botão **Connect** no topo do projeto) e a **Publishable key** em **Settings > API Keys** (é a chave pública, chamada de `anon` nas versões antigas do painel).
3. Nunca use a **Secret key** no app: ela ignora a segurança do banco. A chave publicável pode ser pública porque quem protege os dados é o Row Level Security.

### 5. Publicar na Netlify

1. Crie uma conta gratuita em [netlify.com](https://www.netlify.com/) (dá para entrar com o GitHub).
2. Clique em **Add new site > Import an existing project**, escolha o GitHub e importe o repositório `dy-tech-space`.
3. O framework **Next.js** e o comando de build são detectados automaticamente; não mude as configurações de build.
4. Antes de publicar, cadastre as duas variáveis de ambiente com os valores copiados do Supabase (na tela de importação, em **Add environment variables**, ou depois em **Site configuration > Environment variables**):
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = Publishable key
5. Clique em **Deploy site** e aguarde. No fim, a Netlify mostra o endereço do app (algo como `https://dy-tech-space.netlify.app`). Se quiser, troque o nome do site em **Site configuration > General > Site details > Change site name**.
6. Projetos novos na Netlify podem nascer **privados**, acessíveis só para quem está logado na conta da Netlify. Para o app abrir para qualquer visitante (a tela de login do próprio app é quem protege os dados), torne o projeto público em **Project configuration > General > Visitor access > Project visibility**, escolhendo **Public** para os deploys de produção e salvando.

A partir daí, cada `git push` na branch principal publica uma nova versão automaticamente.

### 6. Instalar como aplicativo (PWA)

O caminho mais fácil é o botão **Instalar app** no topo da barra lateral: no Chrome/Edge ele abre a instalação nativa com um clique; nos navegadores que não oferecem esse prompt (Safari, Firefox), ele mostra as instruções manuais do aparelho. O botão some sozinho quando o app já está instalado (ou dentro do app Windows/APK) e pode ser dispensado pelo "×", voltando após 30 dias.

Manual, se preferir:

- **Android:** abra o endereço do app no Chrome, toque no menu de três pontos e escolha **Instalar app** (ou **Adicionar à tela inicial**).
- **PC:** abra o endereço no Chrome ou Edge e clique no ícone de instalação na barra de endereço.
- **iPhone/iPad:** abra o endereço no Safari, toque em **Compartilhar** e escolha **Adicionar à Tela de Início**.

Depois de instalar, entre com a mesma conta nos dois aparelhos: os dados são os mesmos, sincronizados pelo banco.

> Observação do plano gratuito do Supabase: projetos gratuitos podem ser pausados após cerca de uma semana sem uso. Os dados não são apagados; basta abrir o painel do Supabase e reativar o projeto.

## App Windows (baixável)

Além do PWA, o DY Tech Space tem um **aplicativo Windows de verdade**, feito com [Tauri v2](https://v2.tauri.app/) e com o código em [`desktop/`](desktop/README.md). Ele é uma janela própria, com ícone DY, que abre o app publicado por dentro: **mesma conta, mesmos dados** do site e do celular, login na própria tela do app (sem token nem senha guardados pelo aplicativo) e **atualizações do site sem precisar reinstalar**. Links externos (GitHub, materiais de estudo) abrem no navegador padrão, e sem internet o app mostra uma tela amigável com botão para tentar de novo. O instalador é leve porque usa o WebView2, o motor do Edge que já vem no Windows 10/11 atualizado; se ele não estiver presente, o instalador baixa o componente oficial da Microsoft.

**Como baixar e instalar:**

1. Na aba **Releases** deste repositório, baixe o arquivo **`.exe`** da release "DY Tech Space para Windows" mais recente (o `.msi` é uma alternativa equivalente).
2. Execute o instalador e siga os passos — a instalação é para o seu usuário, sem pedir senha de administrador.
3. Abra o **DY Tech Space** pelo menu Iniciar e entre com a mesma conta.

> **Aviso do SmartScreen:** como o instalador ainda não tem assinatura digital paga, o Windows pode mostrar "O Windows protegeu o seu PC" na primeira execução. Isso é esperado para instaladores sem assinatura. Confira que o arquivo foi baixado da Release oficial deste repositório e, para prosseguir, clique em **Mais informações** e depois em **Executar assim mesmo**.

O instalador é gerado na nuvem pelo GitHub Actions (workflow **"App Windows (instalador)"**, acionado manualmente na aba **Actions** ou por uma tag `desktop-v*`), numa máquina Windows — ninguém precisa instalar Rust ou Node para gerar o instalador, é só baixar o arquivo da Release. Para desinstalar: **Configurações do Windows > Aplicativos > DY Tech Space > Desinstalar** (a conta e os dados, que ficam no Supabase, não são apagados).

## App Android (baixável)

Além do PWA e do app Windows, o DY Tech Space tem um **aplicativo Android de verdade**, feito como Trusted Web Activity (TWA) com [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) e com a configuração em [`android/`](android/README.md). É um APK leve, com ícone DY próprio, que abre o app publicado em tela cheia pelo motor do Chrome: **mesma conta, mesmos dados** do site e do PC, login na própria tela do app (sem token nem senha guardados pelo aplicativo) e **atualizações do site sem precisar reinstalar**. Precisa de internet, como o site.

**Como baixar e instalar (Redmi/Android):**

1. No celular, na aba **Releases** deste repositório, baixe o arquivo **`DY-Tech-Space-Android-v1.0.0.apk`** da release "DY Tech Space para Android" mais recente.
2. Abra o arquivo baixado. Como a instalação é fora da Play Store, o Android pede uma confirmação: na janela do aviso, toque em **Configurações** e ative **Permitir desta fonte** para o navegador, volte e toque em **Instalar**. Se o Play Protect avisar, confira que o arquivo veio da Release oficial deste repositório e toque em **Instalar assim mesmo**.
3. Abra o **DY Tech Space** pelo ícone criado e entre com a mesma conta.

O APK é gerado na nuvem pelo GitHub Actions (workflow **"App Android (APK)"**, acionado manualmente na aba **Actions** ou por uma tag `android-v*`), numa máquina Linux — ninguém precisa instalar Android SDK para gerar o APK, é só baixar o arquivo da Release. A chave de assinatura fica guardada nos Secrets do GitHub (nunca no repositório), para as atualizações instalarem por cima sem desinstalar; o passo a passo completo, incluindo a verificação de domínio (`assetlinks.json`) para o app abrir sem a barra de endereço, está em [`android/README.md`](android/README.md). Para desinstalar: segure o ícone > **Desinstalar** (a conta e os dados, que ficam no Supabase, não são apagados).

## Testes automatizados

A lógica principal (sprints semanais, passagem automática, recorrência, estudos e revisões, Markdown seguro, busca sem acento, preferências do dashboard, parse de URL do GitHub e exportação/importação de backup) tem testes com o runner nativo do Node, sem dependência nova. No **CMD**, na pasta do projeto:

```bat
npm test
```

O comando compila os módulos puros e os testes de `tests/` para `.test-dist/` e roda a suíte. Para conferir os tipos do projeto inteiro:

```bat
npm run typecheck
```

## Como rodar localmente no Windows

Pré-requisito: [Node.js](https://nodejs.org/) instalado (versão LTS recomendada).

Abra o **CMD** na pasta do projeto e rode:

```bat
npm install
```

Para rodar em **modo local** (sem login, dados no navegador), basta iniciar:

```bat
npm run dev
```

Para testar o **modo nuvem** localmente, crie o arquivo `.env.local` a partir do exemplo e preencha com o Project URL e a Publishable key do seu projeto Supabase. No **CMD**:

```bat
copy .env.example .env.local
```

Edite o `.env.local` com os valores reais (ele já está no `.gitignore`, então não vai para o GitHub) e depois rode `npm run dev`.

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

Com o app publicado na Netlify, o celular acessa direto pelo endereço HTTPS. O passo a passo abaixo serve para testar a versão local ainda não publicada:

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

- ✅ **Sprint 0 — Fundação:** Next.js/TypeScript, identidade DY, espaços personalizáveis, dashboard, board, planos de estudo, dados locais e base PWA.
- ✅ **Sprint 0.1 — Paridade e início vazio:** abas Visão geral, Projetos, Board, Estudos e Snippets, projetos e laboratórios, trilhas por área, snippets com busca e cópia, e sistema começando totalmente vazio, sem espaços predefinidos.
- ✅ **Sprint 1 — Conta, nuvem e instalação:** login por e-mail e senha, banco Postgres no Supabase com Row Level Security, importação dos dados locais, publicação em HTTPS na Netlify e instalação PWA com sincronização entre PC e celular.
- ✅ **Sprint 2 — Núcleo estilo Azure DevOps:** backlog em lista com busca e filtros (status, tipo, prioridade, tag e sprint), sprints pessoais semanais, tipos de item (tarefa, bug, ideia, meta, estudo e pessoal), tags, prioridades, prazos, edição completa do item e indicadores de sprint atual e atrasados na visão geral. Sem modelos prontos de espaço, por decisão de produto: o sistema continua começando vazio. Bancos da Sprint 1 precisam rodar `supabase/sprint-2.sql` uma vez (veja a seção de publicação).
- ✅ **Sprint 3 — Planos de estudo avançados:** trilhas com materiais por link, meta semanal em minutos, registro de sessões com atalhos, revisões programadas (1, 7, 30 dias ou data livre, com seção de vencidas/hoje) e gráficos de progresso em CSS (últimos 7 dias, semana contra a meta e sequência de dias). Bancos da Sprint 2 precisam rodar `supabase/sprint-3.sql` uma vez (veja a seção de publicação).
- ✅ **Sprint 4 — Wiki, notas e snippets:** páginas de notas por espaço em Markdown com editor Escrever/Visualizar e renderização segura sem HTML cru, tags, link útil e notas fixadas; snippets com edição completa, tags e filtros por linguagem/tag; busca global em todos os espaços, sem acento/caixa, com navegação para o espaço e a aba do resultado. Anexos de arquivo ficaram fora (exigiriam storage). Bancos da Sprint 3 precisam rodar `supabase/sprint-4.sql` uma vez (veja a seção de publicação).
- ✅ **Sprint 5 — Dashboard personalizável e automações:** Visão geral por widgets configuráveis (mostrar/ocultar e reordenar seções e cartões de métrica, preferência salva na conta ou no navegador), tarefas recorrentes (diária, semanal, mensal) com criação automática da próxima ocorrência ao concluir, painel de lembretes com notificação ao abrir o app (no máximo um resumo por dia, sem push com o app fechado), gráficos de itens concluídos por dia e por status e integração de leitura com o GitHub (dados públicos do repositório, sem token; privado mostra só o link). Bancos da Sprint 4 precisam rodar `supabase/sprint-5.sql` uma vez (veja a seção de publicação).
- ✅ **App Windows:** aplicativo baixável com Tauri v2 (janela e ícone próprios, instalador `.exe`/`.msi` nas Releases gerado pelo GitHub Actions), abrindo o app publicado com a mesma conta e os mesmos dados.
- ✅ **App Android:** aplicativo baixável como Trusted Web Activity (TWA) com Bubblewrap (APK nas Releases gerado pelo GitHub Actions, instalação manual fora da Play Store, chave de assinatura nos Secrets e verificação de domínio via `assetlinks.json`), abrindo o app publicado em tela cheia com a mesma conta e os mesmos dados.
- ✅ **Sprint 6 — Polimento e v1.0:** testes automatizados com o runner nativo do Node (`npm test`), exportação e importação de backup em JSON com validação e modos mesclar/substituir, revisão de acessibilidade (foco visível, navegação das abas por setas, alvos de toque de 44px, contraste de textos secundários, `prefers-reduced-motion` e link para pular ao conteúdo), ajustes de desempenho e README de portfólio. Sem script SQL novo: o banco não mudou nesta sprint.

### Ideias futuras (opcionais)

- **Mentor de IA** como módulo opcional, dependente de decisão sobre provedor, chave e custo — a base de organização não depende dele.
- **Notificações push com o app fechado**, com servidor de notificações próprio (hoje o lembrete dispara ao abrir o app).
- **Anexos de arquivo** nas notas, com serviço de armazenamento (storage).
- Arrastar e soltar no board, sincronização em tempo real entre aparelhos abertos e histórico mensal de estudos.

## Limitações conhecidas

- Sem IA, mentor ou chat nesta versão, por decisão de produto.
- Lembretes disparam ao abrir o app (no máximo um resumo por dia e por aparelho); não há push com o app fechado.
- A integração com o GitHub é só leitura de dados públicos, sem token: repositório privado mostra apenas o link.
- Notas não têm anexos de arquivo, e o Markdown é limitado de propósito (sem tabelas, imagens nem HTML embutido).
- Não há sincronização em tempo real entre aparelhos abertos ao mesmo tempo; a gravação é por ação, com recarregamento em caso de falha.
- O board move itens por botões, sem arrastar e soltar.
- No plano gratuito do Supabase, o projeto pode pausar após cerca de uma semana sem uso (os dados não são apagados) e os e-mails de confirmação são limitados.

## Tecnologias

- Next.js (App Router) com React e TypeScript
- Supabase (autenticação por e-mail e senha + Postgres com Row Level Security)
- Hospedagem na Netlify (HTTPS e deploy automático pelo GitHub)
- CSS próprio, sem framework visual pesado
- PWA com manifesto e service worker
- Tauri v2 no app Windows (`desktop/`), com instalador gerado pelo GitHub Actions
- Trusted Web Activity (TWA) com Bubblewrap no app Android (`android/`), com APK gerado pelo GitHub Actions
- Modo local com `localStorage` quando a nuvem não está configurada
- Testes com o runner nativo do Node (`node:test`), sem framework de teste externo

## Licença

Este projeto é distribuído sob a licença [MIT](LICENSE).
