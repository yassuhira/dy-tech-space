use tauri::webview::{NewWindowResponse, WebviewBuilder};
use tauri::window::WindowBuilder;
use tauri::{LogicalPosition, LogicalSize, WebviewUrl, WindowEvent};

/// Endereço publicado do DY Tech Space. O app Windows é uma janela
/// própria em volta do site: mesma conta, mesmos dados, e as
/// atualizações do site chegam sem precisar reinstalar nada.
const APP_HOST: &str = "dy-tech-space.yassulabs.workers.dev";

/// Altura da barra de título própria (webview local no topo da janela).
const TITLEBAR_HEIGHT: f64 = 40.0;
const INITIAL_WIDTH: f64 = 1280.0;
const INITIAL_HEIGHT: f64 = 820.0;

/// Decide o que pode navegar dentro da webview de conteúdo.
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
            // Janela sem a barra padrão do Windows: a barra de título é
            // uma faixa local (ui/titlebar.html) no topo e o conteúdo
            // (tela de abertura -> site publicado) ocupa o restante.
            // Assim a barra continua visível com o site carregado e o
            // conteúdo remoto não recebe nenhuma permissão do Tauri:
            // só a webview local "titlebar" pode minimizar, maximizar,
            // fechar e arrastar (ver capabilities/default.json).
            let window = WindowBuilder::new(app, "main")
                .title("DY Tech Space")
                .inner_size(INITIAL_WIDTH, INITIAL_HEIGHT)
                .min_inner_size(420.0, 600.0)
                .center()
                .decorations(false)
                .build()?;

            let titlebar = window.add_child(
                WebviewBuilder::new("titlebar", WebviewUrl::App("titlebar.html".into())),
                LogicalPosition::new(0.0, 0.0),
                LogicalSize::new(INITIAL_WIDTH, TITLEBAR_HEIGHT),
            )?;

            let content = window.add_child(
                WebviewBuilder::new("content", WebviewUrl::App("index.html".into()))
                    .on_navigation(allow_navigation)
                    // Links com target="_blank" (projeto, material de
                    // estudo, nota, GitHub) pedem uma janela nova ao
                    // WebView2. Sem este tratador o clique não faz
                    // nada; aqui o endereço externo abre no navegador
                    // padrão, como na navegação comum, e nenhuma
                    // janela extra é criada no app.
                    .on_new_window(|url, _features| {
                        if matches!(url.scheme(), "http" | "https" | "mailto") {
                            let host = url.host_str().unwrap_or_default();
                            if host != APP_HOST {
                                let _ = open::that(url.as_str());
                            }
                        }
                        NewWindowResponse::Deny
                    }),
                LogicalPosition::new(0.0, TITLEBAR_HEIGHT),
                LogicalSize::new(INITIAL_WIDTH, INITIAL_HEIGHT - TITLEBAR_HEIGHT),
            )?;

            // As webviews filhas têm posição/tamanho fixos: ao
            // redimensionar a janela, a barra mantém 40px de altura e
            // o conteúdo ocupa todo o restante.
            let window_for_resize = window.clone();
            window.on_window_event(move |event| {
                if let WindowEvent::Resized(size) = event {
                    let scale = window_for_resize.scale_factor().unwrap_or(1.0);
                    let width = size.width as f64 / scale;
                    let height = size.height as f64 / scale;
                    let _ = titlebar.set_size(LogicalSize::new(width, TITLEBAR_HEIGHT));
                    let _ = content.set_position(LogicalPosition::new(0.0, TITLEBAR_HEIGHT));
                    let _ = content
                        .set_size(LogicalSize::new(width, (height - TITLEBAR_HEIGHT).max(0.0)));
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o DY Tech Space");
}
