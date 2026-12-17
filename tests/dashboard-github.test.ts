import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  DASHBOARD_METRICS,
  DASHBOARD_WIDGETS,
  EMPTY_DASHBOARD_PREFS,
  normalizeDashboardPrefs,
} from "../lib/dashboard";
import { parseGithubRepo } from "../lib/github";

describe("preferências do dashboard", () => {
  test("pessoa nova começa zerada, sem nenhum interruptor ligado", () => {
    const prefs = normalizeDashboardPrefs(null, { startEmpty: true });
    assert.deepEqual(prefs.order, EMPTY_DASHBOARD_PREFS.order);
    for (const widget of DASHBOARD_WIDGETS) {
      assert.ok(prefs.hidden.includes(widget.id), widget.id);
    }
    for (const metric of DASHBOARD_METRICS) {
      assert.ok(prefs.hidden.includes(metric.id), metric.id);
    }
  });

  test("quem já usava mantém o layout completo sem preferência salva", () => {
    const prefs = normalizeDashboardPrefs(null);
    assert.deepEqual(prefs.hidden, []);
    assert.equal(prefs.order.length, DASHBOARD_WIDGETS.length);
  });

  test("preferência salva é respeitada e ids inválidos saem", () => {
    const prefs = normalizeDashboardPrefs({
      order: ["github", "metricas", "inexistente", "github"],
      hidden: ["lembretes", "metrica-notas", "lixo", "lembretes"],
    });
    assert.equal(prefs.order[0], "github");
    assert.equal(prefs.order[1], "metricas");
    assert.equal(new Set(prefs.order).size, prefs.order.length);
    assert.ok(prefs.hidden.includes("lembretes"));
    assert.ok(prefs.hidden.includes("metrica-notas"));
    assert.ok(!prefs.hidden.includes("lixo"));
  });

  test("seção ausente da ordem salva entra desligada no fim", () => {
    const prefs = normalizeDashboardPrefs({
      order: ["metricas", "lembretes"],
      hidden: [],
    });
    // Simula uma seção criada numa versão futura em relação ao que foi salvo.
    for (const widget of DASHBOARD_WIDGETS) {
      if (widget.id !== "metricas" && widget.id !== "lembretes") {
        assert.ok(prefs.hidden.includes(widget.id), widget.id);
      }
    }
    assert.ok(!prefs.hidden.includes("metricas"));
    assert.ok(!prefs.hidden.includes("lembretes"));
  });
});

describe("parse de URL do GitHub", () => {
  test("formas válidas viram owner/repo canônicos", () => {
    assert.deepEqual(parseGithubRepo("https://github.com/dono/projeto"), {
      owner: "dono",
      repo: "projeto",
      url: "https://github.com/dono/projeto",
    });
    assert.equal(
      parseGithubRepo("github.com/dono/projeto.git")?.repo,
      "projeto",
    );
    assert.equal(
      parseGithubRepo("www.github.com/dono/projeto/tree/main")?.url,
      "https://github.com/dono/projeto",
    );
    assert.equal(
      parseGithubRepo("https://github.com/dono/projeto?tab=readme")?.repo,
      "projeto",
    );
  });

  test("formas inválidas são recusadas", () => {
    assert.equal(parseGithubRepo(""), null);
    assert.equal(parseGithubRepo("https://exemplo.com/dono/projeto"), null);
    assert.equal(parseGithubRepo("https://github.com/dono"), null);
    assert.equal(parseGithubRepo("javascript:alert(1)"), null);
    assert.equal(parseGithubRepo("https://github.com/-dono-/projeto"), null);
    assert.equal(parseGithubRepo("não é um link"), null);
  });
});
