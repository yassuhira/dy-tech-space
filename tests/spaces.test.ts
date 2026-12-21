import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  fallbackSpaceSymbol,
  normalizeSpaceSymbol,
  validateSpaceName,
} from "../lib/spaces";

describe("criação de espaços", () => {
  test("nome vazio ou só com espaços é recusado com explicação", () => {
    assert.match(validateSpaceName("", []), /nome/);
    assert.match(validateSpaceName("   ", []), /nome/);
  });

  test("nome repetido é recusado ignorando caixa e acentos", () => {
    const existing = [{ name: "Programação" }];
    assert.match(validateSpaceName("programacao", existing), /Já existe/);
    assert.match(validateSpaceName(" PROGRAMAÇÃO ", existing), /Já existe/);
    assert.equal(validateSpaceName("Redes", existing), "");
  });

  test("nome longo demais é recusado", () => {
    assert.match(validateSpaceName("a".repeat(81), []), /80/);
    assert.equal(validateSpaceName("a".repeat(80), []), "");
  });

  test("símbolo padrão usa as iniciais sem quebrar emoji", () => {
    assert.equal(fallbackSpaceSymbol("Ambiente de TI"), "AD");
    assert.equal(fallbackSpaceSymbol("Redes"), "R");
    assert.equal(fallbackSpaceSymbol("🚀 Projetos"), "🚀P");
    assert.equal(normalizeSpaceSymbol("ab", "Redes"), "AB");
    assert.equal(normalizeSpaceSymbol("  ", "Redes"), "R");
    assert.equal(normalizeSpaceSymbol("🚀x", "Redes"), "🚀X");
  });
});
