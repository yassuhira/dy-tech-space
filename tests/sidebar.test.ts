import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  clampSidebarWidth,
  parseSidebarCollapsed,
  parseSidebarWidth,
  serializeSidebarCollapsed,
  sidebarWidthFromDrag,
  sidebarWidthFromKey,
} from "../lib/sidebar";

describe("largura da barra lateral", () => {
  it("mantém a largura dentro dos limites", () => {
    assert.equal(clampSidebarWidth(100), SIDEBAR_MIN_WIDTH);
    assert.equal(clampSidebarWidth(999), SIDEBAR_MAX_WIDTH);
    assert.equal(clampSidebarWidth(300.6), 301);
    assert.equal(clampSidebarWidth(Number.NaN), SIDEBAR_DEFAULT_WIDTH);
  });

  it("lê o valor salvo e cai no padrão se estiver corrompido", () => {
    assert.equal(parseSidebarWidth(null), SIDEBAR_DEFAULT_WIDTH);
    assert.equal(parseSidebarWidth(""), SIDEBAR_DEFAULT_WIDTH);
    assert.equal(parseSidebarWidth("abc"), SIDEBAR_DEFAULT_WIDTH);
    assert.equal(parseSidebarWidth("340"), 340);
    assert.equal(parseSidebarWidth("100"), SIDEBAR_MIN_WIDTH);
    assert.equal(parseSidebarWidth("999"), SIDEBAR_MAX_WIDTH);
  });

  it("arrastar para a direita aumenta e para a esquerda diminui", () => {
    assert.equal(sidebarWidthFromDrag(296, 300, 360), 356);
    assert.equal(sidebarWidthFromDrag(296, 300, 240), SIDEBAR_MIN_WIDTH);
    assert.equal(sidebarWidthFromDrag(296, 300, 900), SIDEBAR_MAX_WIDTH);
    assert.equal(sidebarWidthFromDrag(296, 300, 0), SIDEBAR_MIN_WIDTH);
  });

  it("setas do teclado ajustam a largura, com passo maior no Shift", () => {
    assert.equal(sidebarWidthFromKey(296, "ArrowRight"), 312);
    assert.equal(sidebarWidthFromKey(296, "ArrowLeft"), 280);
    assert.equal(sidebarWidthFromKey(296, "ArrowRight", true), 344);
    assert.equal(sidebarWidthFromKey(296, "Home"), SIDEBAR_MIN_WIDTH);
    assert.equal(sidebarWidthFromKey(296, "End"), SIDEBAR_MAX_WIDTH);
    assert.equal(sidebarWidthFromKey(296, "Enter"), null);
  });
});

describe("barra lateral recolhida", () => {
  it("a largura mínima não espreme marca, temas e espaços", () => {
    assert.equal(SIDEBAR_MIN_WIDTH, 272);
    assert.equal(parseSidebarWidth("220"), SIDEBAR_MIN_WIDTH);
  });

  it("restaura só o estado recolhido salvo explicitamente", () => {
    assert.equal(parseSidebarCollapsed("1"), true);
    assert.equal(parseSidebarCollapsed("true"), true);
    assert.equal(parseSidebarCollapsed("0"), false);
    assert.equal(parseSidebarCollapsed(null), false);
    assert.equal(parseSidebarCollapsed("qualquer"), false);
    assert.equal(serializeSidebarCollapsed(true), "1");
    assert.equal(serializeSidebarCollapsed(false), "0");
  });
});
