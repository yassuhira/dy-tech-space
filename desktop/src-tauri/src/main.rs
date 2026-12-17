// Impede uma janela de console extra no Windows na versão final.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    dy_tech_space_desktop_lib::run();
}
