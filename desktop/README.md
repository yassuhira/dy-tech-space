# DY Tech Space para Windows

Aplicativo Windows baixável do DY Tech Space, feito com [Tauri v2](https://v2.tauri.app/): uma janela própria, com ícone DY e barra de título no visual do app, que abre o app publicado em <https://dy-tech-space.yassulabs.workers.dev> por dentro.

- **Mesma conta, mesmos dados:** o login acontece na própria tela do app, como no navegador. Nada de token ou senha guardados pelo aplicativo.
- **Atualizações sem reinstalar:** como o conteúdo vem do site publicado, cada melhoria publicada na web aparece no app automaticamente. Só é preciso baixar um instalador novo se a própria janela do app mudar.
- **Links externos** (GitHub, materiais de estudo, links das notas) abrem no navegador padrão do Windows, sem prender a navegação dentro do app.
- **Precisa de internet:** sem conexão, o app mostra uma tela amigável com botão para tentar de novo, em vez de uma página de erro do navegador.
- O instalador é leve porque usa o **WebView2**, o motor do Edge que já vem no Windows 10/11 atualizado. Se ele não estiver presente, o instalador baixa o componente oficial da Microsoft durante a instalação.

## Como baixar e instalar

1. No repositório do GitHub, abra a aba **Releases** e baixe o arquivo **`.exe`** da release "DY Tech Space para Windows" mais recente (o `.msi` é uma alternativa equivalente).
2. Execute o instalador e siga os passos. A instalação é para o seu usuário, sem pedir senha de administrador.
3. Abra o **DY Tech Space** pelo menu Iniciar ou pelo atalho criado e entre com a mesma conta do site/celular.

> **Aviso do SmartScreen:** como o instalador ainda não tem assinatura digital paga, o Windows pode mostrar "O Windows protegeu o seu PC" na primeira execução. Isso é esperado para instaladores sem assinatura. Confira que o arquivo foi baixado da Release oficial deste repositório e, para prosseguir, clique em **Mais informações** e depois em **Executar assim mesmo**.

Para desinstalar: **Configurações do Windows > Aplicativos > DY Tech Space > Desinstalar**. Desinstalar não apaga sua conta nem seus dados, que ficam no Supabase.

## Como gerar o instalador (mantenedor)

O build acontece na nuvem, numa máquina Windows do GitHub Actions — ninguém precisa instalar Rust ou Node no próprio PC:

- **Manual:** aba **Actions** do repositório > workflow **"App Windows (instalador)"** > **Run workflow** > confirmar. Ao terminar, a Release aparece na aba **Releases** com os instaladores anexados.
- **Por tag:** enviar uma tag no formato `desktop-v1.0.0` dispara o mesmo workflow.

## Estrutura

- `ui/titlebar.html` — barra de título local no visual DY (arrastar, minimizar, maximizar/restaurar e fechar). É a única parte com permissão de controlar a janela; o conteúdo remoto não tem acesso ao Tauri.
- `ui/index.html` — tela local de abertura: confere a conexão e abre o site publicado, ou mostra o aviso de sem internet com botão de tentar de novo.
- `src-tauri/` — o aplicativo Tauri (configuração, janela, ícones e a regra de links externos em `src/lib.rs`).
- A versão do desktop acompanha a do app web: **1.0.2** (`package.json`, `src-tauri/Cargo.toml` e `src-tauri/tauri.conf.json`).
