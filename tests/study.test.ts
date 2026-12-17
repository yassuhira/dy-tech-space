import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  addDaysISO,
  formatMinutes,
  lastSevenDays,
  minutesBetween,
  normalizeDateISO,
  normalizeMaterialUrl,
  normalizeSessionMinutes,
  normalizeWeeklyGoal,
  studyStreak,
} from "../lib/study";
import { todayISO } from "../lib/work-items";
import type { StudySession } from "../lib/types";

function session(date: string, minutes: number): StudySession {
  return {
    id: `s-${date}-${minutes}`,
    planId: "p1",
    itemId: "",
    date,
    minutes,
    note: "",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("estudos", () => {
  test("meta e minutos são normalizados com limites", () => {
    assert.equal(normalizeWeeklyGoal(150), 150);
    assert.equal(normalizeWeeklyGoal("90"), 90);
    assert.equal(normalizeWeeklyGoal(0), 0);
    assert.equal(normalizeWeeklyGoal(-10), 0);
    assert.equal(normalizeWeeklyGoal("abc"), 0);
    assert.equal(normalizeWeeklyGoal(999999), 7 * 24 * 60);
    assert.equal(normalizeSessionMinutes(25), 25);
    assert.equal(normalizeSessionMinutes(0), 0);
    assert.equal(normalizeSessionMinutes(99999), 24 * 60);
  });

  test("link de material só aceita http/https", () => {
    assert.equal(
      normalizeMaterialUrl("exemplo.com/aula"),
      "https://exemplo.com/aula",
    );
    assert.equal(
      normalizeMaterialUrl("https://exemplo.com/aula"),
      "https://exemplo.com/aula",
    );
    assert.equal(normalizeMaterialUrl("javascript:alert(1)"), "");
    assert.equal(normalizeMaterialUrl("data:text/html,oi"), "");
    assert.equal(normalizeMaterialUrl("file:///etc/passwd"), "");
    assert.equal(normalizeMaterialUrl(""), "");
    assert.equal(normalizeMaterialUrl(null), "");
  });

  test("datas de revisão são validadas e somadas", () => {
    assert.equal(normalizeDateISO("2026-12-17"), "2026-12-17");
    assert.equal(normalizeDateISO("2026-02-30"), "");
    assert.equal(normalizeDateISO("17/12/2026"), "");
    assert.equal(addDaysISO("2026-12-17", 7), "2026-12-24");
    assert.equal(addDaysISO("2026-12-31", 1), "2027-01-01");
    assert.equal(addDaysISO("2026-01-31", 30), "2026-03-02");
  });

  test("formatMinutes lê rápido", () => {
    assert.equal(formatMinutes(0), "0 min");
    assert.equal(formatMinutes(45), "45 min");
    assert.equal(formatMinutes(60), "1h");
    assert.equal(formatMinutes(90), "1h30");
    assert.equal(formatMinutes(125), "2h05");
  });

  test("minutos entre datas e gráfico dos últimos 7 dias", () => {
    const today = todayISO();
    const sessions = [
      session(today, 30),
      session(addDaysISO(today, -1), 20),
      session(addDaysISO(today, -10), 99),
    ];
    assert.equal(
      minutesBetween(sessions, addDaysISO(today, -6), today),
      50,
    );
    const days = lastSevenDays(sessions);
    assert.equal(days.length, 7);
    assert.equal(days[6].date, today);
    assert.equal(days[6].isToday, true);
    assert.equal(days[6].minutes, 30);
    assert.equal(days[5].minutes, 20);
    assert.equal(days.reduce((total, day) => total + day.minutes, 0), 50);
  });

  test("sequência de dias mantém ontem e zera com buraco", () => {
    const today = todayISO();
    assert.equal(studyStreak([]), 0);
    assert.equal(studyStreak([session(today, 10)]), 1);
    assert.equal(
      studyStreak([
        session(addDaysISO(today, -1), 10),
        session(addDaysISO(today, -2), 10),
      ]),
      2,
    );
    assert.equal(
      studyStreak([
        session(today, 10),
        session(addDaysISO(today, -2), 10),
      ]),
      1,
    );
  });
});
