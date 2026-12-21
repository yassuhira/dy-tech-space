import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  INSTALL_DISMISS_DAYS,
  decideInstallButtonMode,
  detectInstallPlatform,
  hasEmbeddedAppMarker,
  installInstructions,
  isDismissalActive,
  type InstallEnvironment,
} from "../lib/install";

const NOW = Date.UTC(2026, 11, 21, 22, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

function env(overrides: Partial<InstallEnvironment> = {}): InstallEnvironment {
  return {
    standalone: false,
    embeddedApp: false,
    installed: false,
    hasPrompt: false,
    dismissedAt: null,
    now: NOW,
    ...overrides,
  };
}

describe("botão de instalação", () => {
  test("com prompt guardado, clicar dispara a instalação nativa", () => {
    assert.equal(decideInstallButtonMode(env({ hasPrompt: true })), "prompt");
  });

  test("sem prompt do navegador, clicar abre instruções manuais", () => {
    assert.equal(decideInstallButtonMode(env()), "instructions");
  });

  test("já instalado (standalone) esconde o botão", () => {
    assert.equal(
      decideInstallButtonMode(env({ standalone: true, hasPrompt: true })),
      "hidden",
    );
  });

  test("dentro do app Windows/APK esconde o botão", () => {
    assert.equal(
      decideInstallButtonMode(env({ embeddedApp: true, hasPrompt: true })),
      "hidden",
    );
  });

  test("após instalar nesta sessão, o botão some", () => {
    assert.equal(
      decideInstallButtonMode(env({ installed: true, hasPrompt: true })),
      "hidden",
    );
  });

  test("dispensa esconde por 30 dias e depois o botão volta", () => {
    const dismissedAt = NOW - DAY;
    assert.equal(
      decideInstallButtonMode(env({ hasPrompt: true, dismissedAt })),
      "hidden",
    );
    assert.equal(
      decideInstallButtonMode(
        env({
          hasPrompt: true,
          dismissedAt: NOW - (INSTALL_DISMISS_DAYS + 1) * DAY,
        }),
      ),
      "prompt",
    );
    assert.equal(isDismissalActive(null, NOW), false);
    assert.equal(isDismissalActive(Number.NaN, NOW), false);
    // Dispensa "no futuro" (relógio errado) não esconde para sempre.
    assert.equal(isDismissalActive(NOW + DAY, NOW), false);
  });

  test("plataforma é detectada pelo user agent, incluindo iPad disfarçado", () => {
    assert.equal(
      detectInstallPlatform(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
      ),
      "ios",
    );
    assert.equal(
      detectInstallPlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
        5,
      ),
      "ios",
    );
    assert.equal(
      detectInstallPlatform(
        "Mozilla/5.0 (Linux; Android 14; Redmi Note 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36",
        5,
      ),
      "android",
    );
    assert.equal(
      detectInstallPlatform(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36",
      ),
      "desktop",
    );
  });

  test("marcador dos apps instalados é reconhecido na URL", () => {
    assert.equal(hasEmbeddedAppMarker("?dy-app=windows"), true);
    assert.equal(hasEmbeddedAppMarker("?dy-app=android"), true);
    assert.equal(hasEmbeddedAppMarker("?dy-app=outro"), false);
    assert.equal(hasEmbeddedAppMarker(""), false);
    assert.equal(hasEmbeddedAppMarker("?outra-coisa=1"), false);
  });

  test("instruções manuais existem para cada plataforma", () => {
    for (const platform of ["ios", "android", "desktop"] as const) {
      const instructions = installInstructions(platform);
      assert.ok(instructions.title.length > 0);
      assert.ok(instructions.steps.length >= 2);
    }
    assert.match(installInstructions("ios").steps.join(" "), /Tela de Início/);
    assert.match(installInstructions("android").steps.join(" "), /Chrome/);
    assert.match(
      installInstructions("desktop").steps.join(" "),
      /Chrome ou no Edge/,
    );
  });
});
