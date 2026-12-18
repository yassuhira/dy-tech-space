use tauri::webview::NewWindowResponse;
use tauri::{WebviewUrl, WebviewWindowBuilder};

/// Endereço publicado do DY Tech Space. O app Windows é uma janela
/// própria em volta do site: mesma conta, mesmos dados, e as
/// atualizações do site chegam sem precisar reinstalar nada.
const APP_HOST: &str = "dy-tech-space.netlify.app";

/// Decide o que pode navegar dentro da janela do app.
/// - A tela local de abertura (tauri.localhost) e o site publicado
///   navegam dentro do app.
/// - Qualquer outro endereço http/https (GitHub, materiais de estudo,
///   links das notas) abre no navegador padrão do Windows.
/// - Esquemas desconhecidos são bloqueados.
fn allow_navigation(url: &tauri::Url) -> bool {
    match url.scheme() {
        "http" | "https" => {
            let host = url.host_str().unwrap_or_default();
            if host == APP_HOST || host == "tauri.localhost" || host == "localhost" {
                true
            } else {
                let _ = open::that(url.as_str());
                false
            }
        }
        "about" => true,
        _ => false,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("DY Tech Space")
                .inner_size(1280.0, 820.0)
                .min_inner_size(420.0, 600.0)
                .center()
                .on_navigation(allow_navigation)
                // Links com target="_blank" (projeto, material de estudo,
                // nota, GitHub) pedem uma janela nova ao WebView2. Sem
                // este tratador o clique não faz nada; aqui o endereço
                // externo abre no navegador padrão, como na navegação
                // comum, e nenhuma janela extra é criada no app.
                .on_new_window(|url, _features| {
                    if matches!(url.scheme(), "http" | "https" | "mailto") {
                        let host = url.host_str().unwrap_or_default();
                        if host != APP_HOST {
                            let _ = open::that(url.as_str());
                        }
                    }
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o DY Tech Space");
}
