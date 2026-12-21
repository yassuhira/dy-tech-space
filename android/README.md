# DY Tech Space para Android

Aplicativo Android baixável do DY Tech Space, feito como **Trusted Web Activity (TWA)** com [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap): um APK leve, com ícone DY próprio, que abre o app publicado em <https://dy-tech-space.yassulabs.workers.dev> em tela cheia pelo motor do Chrome.

- **Mesma conta, mesmos dados:** o login acontece na própria tela do app, como no navegador. Nada de token ou senha guardados pelo aplicativo.
- **Atualizações sem reinstalar:** como o conteúdo vem do site publicado, cada melhoria publicada na web aparece no app automaticamente. Só é preciso baixar um APK novo se a própria casca do app mudar (ícone, nome, versão).
- **Precisa de internet:** sem conexão, o app mostra a página do navegador indicando falta de rede, como um site.
- **Fora da Play Store:** o APK é baixado das Releases do GitHub e instalado manualmente. Por isso o Android pede uma confirmação extra na instalação (veja abaixo).

## Como baixar e instalar (Redmi/Android)

1. No celular, abra a aba **Releases** do repositório e baixe o arquivo **`DY-Tech-Space-Android-v1.0.0.apk`** da release "DY Tech Space para Android" mais recente.
2. Abra o arquivo baixado. Na primeira vez, o Android avisa que o navegador não tem permissão para instalar aplicativos: toque em **Configurações** na própria janela do aviso e ative **Permitir desta fonte** (no Redmi/MIUI pode aparecer como "Instalar via USB" ou "Fontes desconhecidas", dependendo da versão). Volte e toque em **Instalar**.
3. Se o Play Protect mostrar um aviso de verificação, confira que o arquivo veio da Release oficial deste repositório e toque em **Instalar assim mesmo** / **Mais detalhes > Instalar mesmo assim**.
4. Abra o **DY Tech Space** pelo ícone criado e entre com a mesma conta do site/PC.

Para atualizar: baixe o APK novo da Release e instale por cima, sem desinstalar — desde que assinado com a mesma chave (veja a seção do mantenedor), os dados e o login são mantidos. Para desinstalar: segure o ícone > **Desinstalar** (a conta e os dados, que ficam no Supabase, não são apagados).

## Verificação de domínio (assetlinks)

Para o app abrir **sem a barra de endereço** do navegador, o site precisa provar que pertence ao mesmo dono do app. Isso é o arquivo [`public/.well-known/assetlinks.json`](../public/.well-known/assetlinks.json), publicado em `https://dy-tech-space.yassulabs.workers.dev/.well-known/assetlinks.json`, contendo o package id `com.dytechspace.app` e a **fingerprint SHA-256** da chave que assina o APK.

Enquanto o arquivo estiver com o placeholder `SUBSTITUIR_PELO_SHA256_DA_CHAVE_DE_ASSINATURA`, a verificação falha e o app abre como uma aba do Chrome, **com a barra de endereço visível** — funciona igual, só fica menos parecido com um app. O workflow de build imprime a fingerprint correta no log e no resumo da execução; basta colar o valor no arquivo, publicar o site de novo e reabrir o app.

## Como gerar o APK (mantenedor)

O build acontece na nuvem, numa máquina Linux do GitHub Actions — ninguém precisa instalar Android SDK ou JDK no próprio PC:

- **Manual:** aba **Actions** do repositório > workflow **"App Android (APK)"** > **Run workflow** > confirmar. Ao terminar, a Release aparece na aba **Releases** com o APK anexado.
- **Por tag:** enviar uma tag no formato `android-v1.0.0` dispara o mesmo workflow.

### A chave de assinatura (uma vez só, com cuidado)

Atualizações do Android **precisam ser assinadas com a mesma chave** da primeira instalação. Se a chave mudar, o celular recusa instalar por cima e só resta desinstalar e instalar de novo. Por isso a chave fica guardada como segredo do GitHub, nunca no repositório nem em conversa:

1. Em **Settings > Secrets and variables > Actions > New repository secret**, crie `ANDROID_KEYSTORE_PASSWORD` com uma senha forte inventada por você (guarde também num gerenciador de senhas). Opcionalmente crie `ANDROID_KEY_PASSWORD` com outra senha; se não criar, o build usa a mesma senha para as duas coisas.
2. Rode o workflow pela primeira vez. Como ainda não existe chave guardada, o build **gera uma chave nova**, assina o APK com ela e entrega o arquivo da chave como artefato temporário chamado **`guardar-chave-android`** (fica disponível por 1 dia na página da execução, em **Artifacts**).
3. Baixe esse artefato, guarde o arquivo `android.keystore` num local seguro (backup fora do PC também) e cadastre o conteúdo dele no segredo `ANDROID_KEYSTORE_BASE64`. No Windows, no PowerShell, na pasta onde o arquivo foi baixado:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("android.keystore")) | Set-Clipboard
   ```

   Isso copia o texto em base64; cole como valor do novo segredo `ANDROID_KEYSTORE_BASE64` no GitHub. Depois apague o artefato da execução, se quiser, e nunca envie esse arquivo para ninguém.
4. Nos builds seguintes, o workflow usa a chave dos Secrets automaticamente, sempre a mesma.
5. Copie a fingerprint SHA-256 que o build mostra no resumo da execução para `public/.well-known/assetlinks.json` e publique o site de novo, para o app abrir sem a barra de endereço.

Se a chave for perdida, não há como recuperar: seria preciso gerar outra, trocar a fingerprint no `assetlinks.json` e desinstalar/reinstalar o app nos aparelhos (a conta e os dados na nuvem não se perdem).

## Estrutura

- `twa-manifest.json` — a configuração do app Android (nome, package id `com.dytechspace.app`, host, cores, ícone vindo do site publicado, versão **1.0.0**). É a fonte da verdade: o projeto Android em si é gerado pelo Bubblewrap durante o build na nuvem e não fica versionado.
- O workflow que gera e publica o APK fica em `.github/workflows/android-apk.yml`.
