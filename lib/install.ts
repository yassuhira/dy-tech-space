/**
 * Regras do botão "Instalar app" (PWA).
 *
 * A lógica de decisão fica separada do componente para poder ser
 * testada sem navegador: o componente só coleta os sinais do
 * ambiente (prompt disponível, modo standalone, dispensa anterior)
 * e pergunta aqui o que mostrar.
 */

/** Plataforma aproximada, só para escolher as instruções manuais. */
export type InstallPlatform = "ios" | "android" | "desktop";

/**
 * O que o botão de instalação deve fazer agora:
 * - "hidden": não mostrar (já instalado, dentro do app Windows/APK
 *   ou dispensado recentemente);
 * - "prompt": há um prompt nativo guardado, clicar dispara a
 *   instalação de verdade;
 * - "instructions": o navegador não ofereceu prompt (Safari,
 *   Firefox, prompt já usado), clicar abre instruções manuais.
 */
export type InstallButtonMode = "hidden" | "prompt" | "instructions";

export interface InstallEnvironment {
  /** Rodando como app instalado (display-mode standalone etc.). */
  standalone: boolean;
  /** Dentro do app Windows (Tauri) ou do APK Android (TWA). */
  embeddedApp: boolean;
  /** Instalação concluída nesta sessão (evento appinstalled). */
  installed: boolean;
  /** Há um beforeinstallprompt guardado, pronto para disparar. */
  hasPrompt: boolean;
  /** Quando o usuário dispensou o botão (ms desde epoch), se dispensou. */
  dismissedAt: number | null;
  /** Agora (ms desde epoch), injetado para o teste ser determinístico. */
  now: number;
}

/**
 * Dispensa não é para sempre: o botão some por 30 dias e depois
 * volta, para ninguém perder a instalação por um clique no "×".
 */
export const INSTALL_DISMISS_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export function isDismissalActive(
  dismissedAt: number | null,
  now: number,
): boolean {
  if (dismissedAt === null || !Number.isFinite(dismissedAt)) return false;
  // Relógio adiantado/atrasado não pode esconder o botão para sempre:
  // dispensa "no futuro" é ignorada.
  if (dismissedAt > now) return false;
  return now - dismissedAt < INSTALL_DISMISS_DAYS * DAY_MS;
}

export function decideInstallButtonMode(
  env: InstallEnvironment,
): InstallButtonMode {
  if (env.standalone || env.embeddedApp || env.installed) return "hidden";
  if (isDismissalActive(env.dismissedAt, env.now)) return "hidden";
  return env.hasPrompt ? "prompt" : "instructions";
}

/**
 * Plataforma a partir do user agent. iPad moderno se apresenta como
 * Macintosh; o toque (maxTouchPoints > 1) denuncia que é iPadOS,
 * onde a instalação é pelo Safari (Compartilhar > Tela de Início).
 */
export function detectInstallPlatform(
  userAgent: string,
  maxTouchPoints = 0,
): InstallPlatform {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (ua.includes("macintosh") && maxTouchPoints > 1) return "ios";
  if (ua.includes("android")) return "android";
  return "desktop";
}

/**
 * O app Windows e o APK abrem o site com um marcador na URL
 * (?dy-app=windows / ?dy-app=android) para o site saber que já está
 * dentro do app instalado e não oferecer instalação de novo.
 */
export function hasEmbeddedAppMarker(search: string): boolean {
  try {
    const value = new URLSearchParams(search).get("dy-app");
    return value === "windows" || value === "android";
  } catch {
    return false;
  }
}

export interface InstallInstructions {
  title: string;
  steps: string[];
}

/**
 * Instruções manuais quando o navegador não oferece o prompt
 * nativo. Nada aqui promete instalação onde o navegador não
 * suporta: no desktop sem prompt, o caminho honesto é Chrome/Edge
 * (ou o Safari no Mac, que adiciona ao Dock).
 */
export function installInstructions(
  platform: InstallPlatform,
): InstallInstructions {
  switch (platform) {
    case "ios":
      return {
        title: "Instalar no iPhone/iPad",
        steps: [
          "Abra este endereço no Safari.",
          "Toque em Compartilhar (o quadrado com a seta para cima).",
          "Escolha “Adicionar à Tela de Início” e confirme em “Adicionar”.",
        ],
      };
    case "android":
      return {
        title: "Instalar no Android",
        steps: [
          "Abra este endereço no Chrome.",
          "Toque no menu de três pontos, no canto superior.",
          "Escolha “Instalar app” (ou “Adicionar à tela inicial”) e confirme.",
        ],
      };
    case "desktop":
      return {
        title: "Instalar no computador",
        steps: [
          "Abra este endereço no Chrome ou no Edge.",
          "Clique no ícone de instalação na barra de endereço, ou abra o menu do navegador e escolha “Instalar DY Tech Space”.",
          "No Mac com Safari: menu Arquivo > “Adicionar ao Dock”.",
        ],
      };
  }
}
