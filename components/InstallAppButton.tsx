"use client";

import { useEffect, useState } from "react";
import {
  INSTALL_DISMISS_DAYS,
  decideInstallButtonMode,
  detectInstallPlatform,
  hasEmbeddedAppMarker,
  installInstructions,
  type InstallPlatform,
} from "@/lib/install";

/**
 * Botão "Instalar app" em destaque no topo da barra lateral.
 *
 * O evento beforeinstallprompt pode disparar antes de a pessoa
 * logar (a barra lateral só aparece depois), então a captura fica
 * num componente separado montado no layout (InstallPromptCapture),
 * que guarda o prompt e avisa o botão quando ele aparece.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "dy-tech-space:install-dismissed-at";
const EMBEDDED_KEY = "dy-tech-space:embedded-app";
const PROMPT_READY_EVENT = "dy-tech-space:install-prompt-ready";
const INSTALLED_EVENT = "dy-tech-space:app-installed";

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let captureStarted = false;

function startInstallCapture() {
  if (captureStarted || typeof window === "undefined") return;
  captureStarted = true;

  window.addEventListener("beforeinstallprompt", (event) => {
    // Segura o prompt nativo para disparar no clique do botão,
    // em vez de o navegador mostrar a própria barrinha.
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    window.dispatchEvent(new Event(PROMPT_READY_EVENT));
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    window.dispatchEvent(new Event(INSTALLED_EVENT));
  });
}

/** Montado no layout: só captura o prompt, não desenha nada. */
export function InstallPromptCapture() {
  useEffect(() => {
    startInstallCapture();
  }, []);
  return null;
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    nav.standalone === true
  );
}

function isEmbeddedApp(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as unknown as Record<string, unknown>;
  // App Windows (Tauri): o global pode existir mesmo no conteúdo
  // remoto; o marcador na URL é a garantia (ver desktop/ui).
  if ("__TAURI__" in win || "__TAURI_INTERNALS__" in win) return true;
  // APK Android (TWA): o Chrome indica a origem android-app://.
  if (document.referrer.startsWith("android-app://")) return true;
  try {
    if (hasEmbeddedAppMarker(window.location.search)) {
      window.sessionStorage.setItem(EMBEDDED_KEY, "1");
      return true;
    }
    return window.sessionStorage.getItem(EMBEDDED_KEY) === "1";
  } catch {
    return hasEmbeddedAppMarker(window.location.search);
  }
}

function readDismissedAt(): number | null {
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

export default function InstallAppButton() {
  const [hasPrompt, setHasPrompt] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [embeddedApp, setEmbeddedApp] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const [platform, setPlatform] = useState<InstallPlatform>("desktop");
  const [showInstructions, setShowInstructions] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    startInstallCapture();

    const sync = () => {
      setHasPrompt(deferredPrompt !== null);
      setStandalone(isStandalone());
      setEmbeddedApp(isEmbeddedApp());
      setDismissedAt(readDismissedAt());
      setPlatform(
        detectInstallPlatform(
          window.navigator.userAgent,
          window.navigator.maxTouchPoints ?? 0,
        ),
      );
      setReady(true);
    };
    sync();

    const onPromptReady = () => setHasPrompt(deferredPrompt !== null);
    const onInstalled = () => {
      setInstalled(true);
      setHasPrompt(false);
      setShowInstructions(false);
    };
    const media = window.matchMedia("(display-mode: standalone)");
    const onMediaChange = () => setStandalone(isStandalone());

    window.addEventListener(PROMPT_READY_EVENT, onPromptReady);
    window.addEventListener(INSTALLED_EVENT, onInstalled);
    media.addEventListener?.("change", onMediaChange);
    return () => {
      window.removeEventListener(PROMPT_READY_EVENT, onPromptReady);
      window.removeEventListener(INSTALLED_EVENT, onInstalled);
      media.removeEventListener?.("change", onMediaChange);
    };
  }, []);

  // Antes de ler o ambiente no cliente, não desenha nada: evita o
  // botão piscar para quem já tem o app instalado.
  if (!ready) return null;

  const mode = decideInstallButtonMode({
    standalone,
    embeddedApp,
    installed,
    hasPrompt,
    dismissedAt,
    now: Date.now(),
  });
  if (mode === "hidden") return null;

  const instructions = installInstructions(platform);

  async function handleInstallClick() {
    if (mode === "instructions" || !deferredPrompt) {
      setShowInstructions((value) => !value);
      return;
    }
    const promptEvent = deferredPrompt;
    // O prompt guardado só pode ser usado uma vez.
    deferredPrompt = null;
    setHasPrompt(false);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
        setShowInstructions(false);
      }
      // Se a pessoa cancelar o prompt nativo, o botão continua
      // visível e passa a abrir as instruções manuais. Só o "×"
      // dispensa o botão (por 30 dias).
    } catch {
      // Prompt recusado pelo navegador: cai para as instruções.
      setShowInstructions(true);
    }
  }

  function handleDismiss() {
    const now = Date.now();
    try {
      window.localStorage.setItem(DISMISSED_KEY, String(now));
    } catch {
      // Sem localStorage, a dispensa vale só para esta sessão.
    }
    setDismissedAt(now);
    setShowInstructions(false);
  }

  return (
    <div className="install-box">
      <div className="install-row">
        <button
          type="button"
          className="install-button"
          onClick={handleInstallClick}
          aria-expanded={mode === "instructions" ? showInstructions : undefined}
          aria-controls={
            mode === "instructions" ? "install-instructions" : undefined
          }
        >
          <span className="install-icon" aria-hidden="true">
            ↓
          </span>
          Instalar app
        </button>
        <button
          type="button"
          className="install-dismiss"
          onClick={handleDismiss}
          aria-label={`Ocultar o botão de instalação por ${INSTALL_DISMISS_DAYS} dias`}
          title={`Ocultar por ${INSTALL_DISMISS_DAYS} dias`}
        >
          ×
        </button>
      </div>
      <p className="install-hint">
        {mode === "prompt"
          ? "Instale para abrir como aplicativo, com ícone próprio."
          : "Veja como instalar como aplicativo neste aparelho."}
      </p>
      {mode === "instructions" && showInstructions && (
        <div
          className="install-instructions"
          id="install-instructions"
          role="region"
          aria-label={instructions.title}
        >
          <strong>{instructions.title}</strong>
          <ol>
            {instructions.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
