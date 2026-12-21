import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  advanceRecurrenceDate,
  buildNextOccurrence,
  carryOverOpenTasks,
  currentSprintWeek,
  matchesProjectFilter,
  mondayOf,
  nextOccurrenceDueDate,
  normalizeSprintWeek,
  normalizeTags,
  parseTags,
  toISODate,
} from "../lib/work-items";
import type { Task } from "../lib/types";

function task(partial: Partial<Task>): Task {
  return {
    id: "t1",
    spaceId: "s1",
    projectId: "",
    title: "Item",
    itemType: "tarefa",
    tags: [],
    sprintWeek: null,
    priority: "media",
    dueDate: "",
    status: "todo",
    recurrence: "nenhuma",
    completedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

describe("sprints semanais", () => {
  test("segunda-feira da semana, inclusive no domingo", () => {
    // 2026-12-17 é quinta; a segunda da semana é 2026-12-14.
    assert.equal(toISODate(mondayOf(new Date(2026, 11, 17))), "2026-12-14");
    // Domingo pertence à semana que começou na segunda anterior.
    assert.equal(toISODate(mondayOf(new Date(2026, 11, 20))), "2026-12-14");
    assert.equal(toISODate(mondayOf(new Date(2026, 11, 14))), "2026-12-14");
  });

  test("normalizeSprintWeek aceita qualquer dia e recusa data inválida", () => {
    assert.equal(normalizeSprintWeek("2026-12-17"), "2026-12-14");
    assert.equal(normalizeSprintWeek("2026-02-30"), null);
    assert.equal(normalizeSprintWeek("17/12/2026"), null);
    assert.equal(normalizeSprintWeek(null), null);
    assert.equal(normalizeSprintWeek(undefined), null);
  });

  test("passagem automática só move abertos de semanas passadas", () => {
    const thisWeek = currentSprintWeek();
    const past = task({ id: "past", sprintWeek: "2000-01-03" });
    const donePast = task({
      id: "done",
      sprintWeek: "2000-01-03",
      status: "done",
    });
    const future = task({ id: "future", sprintWeek: "2999-01-04" });
    const noSprint = task({ id: "none", sprintWeek: null });
    const { tasks, moved } = carryOverOpenTasks([
      past,
      donePast,
      future,
      noSprint,
    ]);
    assert.deepEqual(moved.map((item) => item.id), ["past"]);
    assert.equal(tasks[0].sprintWeek, thisWeek);
    assert.equal(tasks[1].sprintWeek, "2000-01-03");
    assert.equal(tasks[2].sprintWeek, "2999-01-04");
    assert.equal(tasks[3].sprintWeek, null);
  });

  test("tags são limpas, sem duplicadas e com limite", () => {
    assert.deepEqual(parseTags(" sql, Redes ,sql,, ,api "), [
      "sql",
      "Redes",
      "api",
    ]);
    assert.deepEqual(normalizeTags(["a", "A", 42, "b"]), ["a", "b"]);
    assert.deepEqual(normalizeTags(null), []);
  });
});

describe("recorrência", () => {
  test("avanço diário, semanal e mensal com trava de fim de mês", () => {
    assert.equal(advanceRecurrenceDate("diaria", "2026-12-31"), "2027-01-01");
    assert.equal(advanceRecurrenceDate("semanal", "2026-12-17"), "2026-12-24");
    assert.equal(advanceRecurrenceDate("mensal", "2026-01-31"), "2026-02-28");
    assert.equal(advanceRecurrenceDate("mensal", "2024-01-31"), "2024-02-29");
    assert.equal(advanceRecurrenceDate("mensal", "2026-12-15"), "2027-01-15");
  });

  test("próximo prazo não nasce vencido quando estava muito atrasado", () => {
    assert.equal(
      nextOccurrenceDueDate(
        { recurrence: "semanal", dueDate: "2026-11-02" },
        "2026-12-17",
      ),
      "2026-12-21",
    );
    assert.equal(
      nextOccurrenceDueDate({ recurrence: "diaria", dueDate: "" }, "2026-12-17"),
      "2026-12-18",
    );
    assert.equal(
      nextOccurrenceDueDate(
        { recurrence: "nenhuma", dueDate: "2026-12-20" },
        "2026-12-17",
      ),
      "2026-12-20",
    );
  });

  test("próxima ocorrência mantém campos e ajusta sprint/status", () => {
    const original = task({
      recurrence: "semanal",
      dueDate: "2026-12-18",
      sprintWeek: "2026-12-14",
      status: "done",
      completedAt: "2026-12-17T10:00:00.000Z",
      tags: ["rotina"],
    });
    const next = buildNextOccurrence(
      original,
      "t2",
      "2026-12-17T10:00:00.000Z",
      "2026-12-17",
    );
    assert.ok(next);
    assert.equal(next.id, "t2");
    assert.equal(next.status, "todo");
    assert.equal(next.dueDate, "2026-12-25");
    assert.equal(next.sprintWeek, "2026-12-21");
    assert.equal(next.completedAt, null);
    assert.deepEqual(next.tags, ["rotina"]);

    const noSprint = buildNextOccurrence(
      task({ recurrence: "diaria", dueDate: "2026-12-17" }),
      "t3",
      "2026-12-17T10:00:00.000Z",
      "2026-12-17",
    );
    assert.equal(noSprint?.sprintWeek, null);
    assert.equal(
      buildNextOccurrence(task({}), "t4", "2026-12-17T10:00:00.000Z"),
      null,
    );
  });
});

describe("filtro de projeto", () => {
  test("all mostra tudo, none só sem projeto, id só daquele projeto", () => {
    const linked = task({ projectId: "p1" });
    const loose = task({ projectId: "" });
    assert.equal(matchesProjectFilter(linked, "all"), true);
    assert.equal(matchesProjectFilter(loose, "all"), true);
    assert.equal(matchesProjectFilter(linked, "none"), false);
    assert.equal(matchesProjectFilter(loose, "none"), true);
    assert.equal(matchesProjectFilter(linked, "p1"), true);
    assert.equal(matchesProjectFilter(linked, "p2"), false);
    assert.equal(matchesProjectFilter(loose, "p1"), false);
  });
});
