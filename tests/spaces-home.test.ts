import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  SPACES_HOME_OPEN_ON_ENTRY,
  shouldShowSpacesHome,
  spaceCardCounts,
} from "../lib/spaces-home";

describe("tela de espaços", () => {
  test("ao entrar, a tela de espaços vem primeiro", () => {
    assert.equal(SPACES_HOME_OPEN_ON_ENTRY, true);
    assert.equal(shouldShowSpacesHome(2, SPACES_HOME_OPEN_ON_ENTRY), true);
  });

  test("sem espaços, a boas-vindas continua no lugar da grade", () => {
    assert.equal(shouldShowSpacesHome(0, true), false);
  });

  test("dentro de um espaço, a grade fica fechada", () => {
    assert.equal(shouldShowSpacesHome(3, false), false);
  });

  test("contadores do card contam só o espaço e tarefas abertas", () => {
    const counts = spaceCardCounts(
      "a",
      [
        { spaceId: "a", status: "todo" },
        { spaceId: "a", status: "doing" },
        { spaceId: "a", status: "done" },
        { spaceId: "b", status: "todo" },
      ],
      [{ spaceId: "a" }, { spaceId: "b" }, { spaceId: "a" }],
      [{ spaceId: "b" }],
    );
    assert.deepEqual(counts, { openTasks: 2, projects: 2, plans: 0 });
  });
});
