import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  backupFileName,
  buildBackup,
  countBackup,
  mergeBackup,
  parseBackup,
} from "../lib/backup";
import { EMPTY_DASHBOARD_PREFS } from "../lib/dashboard";
import type { AppState } from "../lib/types";

function sampleState(): AppState {
  return {
    spaces: [
      {
        id: "space-1",
        name: "Estudos",
        description: "Área de estudo",
        color: "#38bdf8",
        symbol: "ES",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    projects: [
      {
        id: "project-1",
        spaceId: "space-1",
        title: "Projeto exemplo",
        description: "",
        area: "Geral",
        type: "projeto",
        status: "em_andamento",
        nextStep: "",
        stack: "",
        link: "",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    tasks: [
      {
        id: "task-1",
        spaceId: "space-1",
        projectId: "project-1",
        title: "Revisar conteúdo",
        itemType: "estudo",
        tags: ["revisao"],
        sprintWeek: "2026-12-14",
        priority: "alta",
        dueDate: "2026-12-18",
        status: "todo",
        recurrence: "semanal",
        completedAt: null,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    plans: [
      {
        id: "plan-1",
        spaceId: "space-1",
        title: "Trilha exemplo",
        description: "",
        area: "Geral",
        weeklyGoalMinutes: 150,
        createdAt: "2026-01-01T00:00:00.000Z",
        items: [
          {
            id: "item-1",
            title: "Módulo um",
            status: "estudando",
            materialUrl: "https://exemplo.com/aula",
            reviewDate: "2026-12-20",
          },
        ],
      },
    ],
    sessions: [
      {
        id: "session-1",
        planId: "plan-1",
        itemId: "item-1",
        date: "2026-12-17",
        minutes: 25,
        note: "",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    snippets: [
      {
        id: "snippet-1",
        spaceId: "space-1",
        title: "Comando exemplo",
        language: "powershell",
        code: "Get-Content arquivo.txt",
        note: "",
        tags: ["arquivo"],
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    notes: [
      {
        id: "note-1",
        spaceId: "space-1",
        title: "Nota exemplo",
        content: "# Título\n\nTexto.",
        tags: ["resumo"],
        link: "https://exemplo.com/",
        pinned: true,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      },
    ],
    selectedSpaceId: "space-1",
    dashboardPrefs: {
      order: [...EMPTY_DASHBOARD_PREFS.order],
      hidden: ["github"],
    },
  };
}

describe("backup: exportar e importar", () => {
  test("ida e volta preserva dados e contagens", () => {
    const original = sampleState();
    const text = JSON.stringify(buildBackup(original, "2026-12-17T12:00:00.000Z"));
    const parsed = parseBackup(text);
    assert.ok(parsed.ok);
    if (parsed.ok) {
      assert.deepEqual(parsed.state, original);
      assert.deepEqual(parsed.counts, {
        spaces: 1,
        projects: 1,
        tasks: 1,
        plans: 1,
        studyItems: 1,
        sessions: 1,
        snippets: 1,
        notes: 1,
      });
      assert.equal(parsed.exportedAt, "2026-12-17T12:00:00.000Z");
    }
    assert.deepEqual(countBackup(original).spaces, 1);
    assert.match(
      backupFileName(new Date(2026, 11, 17, 12, 5)),
      /^dy-tech-space-backup-2026-12-17-1205\.json$/,
    );
  });

  test("arquivo inválido é recusado com mensagem amigável", () => {
    for (const text of [
      "não é json",
      "[]",
      JSON.stringify({ app: "outro", kind: "backup", data: {} }),
      JSON.stringify({
        app: "dy-tech-space",
        kind: "backup",
        version: 1,
        data: { spaces: [] },
      }),
    ]) {
      const parsed = parseBackup(text);
      assert.equal(parsed.ok, false);
      if (!parsed.ok) assert.ok(parsed.error.length > 10);
    }
  });

  test("filhos órfãos e valores perigosos são normalizados", () => {
    const state = sampleState();
    state.tasks.push({
      ...state.tasks[0],
      id: "task-orfa",
      spaceId: "nao-existe",
    });
    state.notes[0].link = "javascript:alert(1)";
    const parsed = parseBackup(JSON.stringify(buildBackup(state)));
    assert.ok(parsed.ok);
    if (parsed.ok) {
      assert.equal(parsed.state.tasks.length, 1);
      assert.equal(parsed.state.notes[0].link, "");
    }
  });

  test("mesclar não apaga nada e remapeia todos os ids", () => {
    const current = sampleState();
    const imported = sampleState();
    let counter = 0;
    const merged = mergeBackup(current, imported, () => `novo-${++counter}`);
    assert.equal(merged.spaces.length, 2);
    assert.equal(merged.tasks.length, 2);
    assert.equal(merged.notes.length, 2);
    assert.equal(merged.selectedSpaceId, current.selectedSpaceId);
    assert.deepEqual(merged.dashboardPrefs, current.dashboardPrefs);
    const importedSpace = merged.spaces[1];
    assert.notEqual(importedSpace.id, "space-1");
    assert.equal(merged.tasks[1].spaceId, importedSpace.id);
    assert.equal(merged.tasks[1].projectId, merged.projects[1].id);
    assert.equal(merged.sessions[1].planId, merged.plans[1].id);
    assert.equal(merged.sessions[1].itemId, merged.plans[1].items[0].id);
    const allIds = [
      ...merged.spaces.map((item) => item.id),
      ...merged.projects.map((item) => item.id),
      ...merged.tasks.map((item) => item.id),
      ...merged.plans.map((item) => item.id),
      ...merged.sessions.map((item) => item.id),
      ...merged.snippets.map((item) => item.id),
      ...merged.notes.map((item) => item.id),
    ];
    assert.equal(new Set(allIds).size, allIds.length);
  });
});
