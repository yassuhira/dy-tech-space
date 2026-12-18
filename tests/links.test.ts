import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { normalizeExternalUrl } from "../lib/links";
import { safeHttpUrl } from "../lib/markdown";

describe("links inseridos", () => {
  test("domínio sem protocolo ganha https://", () => {
    assert.equal(
      normalizeExternalUrl("github.com/usuario/repo"),
      "https://github.com/usuario/repo",
    );
    assert.equal(
      normalizeExternalUrl("www.exemplo.com/aula?x=1"),
      "https://www.exemplo.com/aula?x=1",
    );
    assert.equal(
      normalizeExternalUrl("//exemplo.com/pagina"),
      "https://exemplo.com/pagina",
    );
    assert.equal(
      normalizeExternalUrl("  exemplo.com  "),
      "https://exemplo.com/",
    );
  });

  test("http/https e mailto válidos são preservados", () => {
    assert.equal(
      normalizeExternalUrl("https://exemplo.com/a"),
      "https://exemplo.com/a",
    );
    assert.equal(
      normalizeExternalUrl("http://exemplo.com/a"),
      "http://exemplo.com/a",
    );
    assert.equal(
      normalizeExternalUrl("mailto:alguem@exemplo.com"),
      "mailto:alguem@exemplo.com",
    );
  });

  test("esquemas perigosos e textos inválidos são recusados", () => {
    assert.equal(normalizeExternalUrl("javascript:alert(1)"), "");
    assert.equal(normalizeExternalUrl("data:text/html,oi"), "");
    assert.equal(normalizeExternalUrl("file:///etc/passwd"), "");
    assert.equal(normalizeExternalUrl("texto solto"), "");
    assert.equal(normalizeExternalUrl(""), "");
    assert.equal(normalizeExternalUrl(null), "");
    assert.equal(normalizeExternalUrl(undefined), "");
  });

  test("Markdown aceita domínio sem protocolo e recusa javascript:", () => {
    assert.equal(safeHttpUrl("exemplo.com/aula"), "https://exemplo.com/aula");
    assert.equal(safeHttpUrl("javascript:alert(1)"), "");
    assert.equal(safeHttpUrl("mailto:alguem@exemplo.com"), "");
  });
});
