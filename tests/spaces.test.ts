import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  displaySpaceSymbol,
  fallbackSpaceSymbol,
  isGenericSpaceSymbol,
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

  test("na edição, o próprio espaço não conta como duplicado", () => {
    const existing = [
      { id: "espaco-1", name: "Programação" },
      { id: "espaco-2", name: "Redes" },
    ];
    // Manter o nome (ou só mudar caixa/acento) é permitido.
    assert.equal(validateSpaceName("Programação", existing, "espaco-1"), "");
    assert.equal(validateSpaceName("programacao", existing, "espaco-1"), "");
    // Renomear para o nome de outro espaço continua recusado.
    assert.match(validateSpaceName("redes", existing, "espaco-1"), /Já existe/);
    // Sem excluir ninguém, o comportamento de criação não muda.
    assert.match(validateSpaceName("Programação", existing), /Já existe/);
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

describe("símbolo mostrado do espaço", () => {
  test("DY genérico vira as iniciais do espaço sem apagar símbolo próprio", () => {
    assert.equal(isGenericSpaceSymbol({ name: "Yahino", symbol: "DY" }), true);
    assert.equal(displaySpaceSymbol({ name: "Yahino", symbol: "DY" }), "Y");
    assert.equal(
      displaySpaceSymbol({ name: "Espaço pessoal", symbol: "DY" }),
      "EP",
    );
    assert.equal(displaySpaceSymbol({ name: "Yahino", symbol: "🚀" }), "🚀");
    assert.equal(displaySpaceSymbol({ name: "Yahino", symbol: "AB" }), "AB");
  });

  test("DY continua quando são as iniciais do próprio nome", () => {
    assert.equal(
      isGenericSpaceSymbol({ name: "Design YAML", symbol: "DY" }),
      false,
    );
    assert.equal(
      displaySpaceSymbol({ name: "Design YAML", symbol: "DY" }),
      "DY",
    );
    assert.equal(displaySpaceSymbol({ name: "Redes", symbol: "" }), "R");
  });
});
