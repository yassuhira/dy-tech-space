import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  markdownExcerpt,
  parseInline,
  parseMarkdown,
  safeHttpUrl,
} from "../lib/markdown";
import { matchesSearch, normalizeSearchText } from "../lib/search";

describe("Markdown seguro", () => {
  test("HTML digitado na nota fica como texto, nunca como marcação", () => {
    const blocks = parseMarkdown(
      "# Título <script>alert(1)</script>\n\n<img src=x onerror=alert(1)>",
    );
    assert.equal(blocks[0].type, "heading");
    if (blocks[0].type === "heading") {
      const text = blocks[0].children
        .map((token) => (token.type === "text" ? token.text : ""))
        .join("");
      assert.ok(text.includes("<script>alert(1)</script>"));
    }
    assert.equal(blocks[1].type, "paragraph");
    if (blocks[1].type === "paragraph") {
      assert.deepEqual(blocks[1].children, [
        { type: "text", text: "<img src=x onerror=alert(1)>" },
      ]);
    }
  });

  test("link javascript: é recusado e https vira link", () => {
    assert.equal(safeHttpUrl("javascript:alert(1)"), "");
    assert.equal(safeHttpUrl("data:text/html,oi"), "");
    assert.equal(safeHttpUrl("https://exemplo.com"), "https://exemplo.com/");
    const tokens = parseInline(
      "[mau](javascript:alert(1)) e [bom](https://exemplo.com/a)",
    );
    assert.ok(
      tokens.some(
        (token) => token.type === "text" && token.text.includes("javascript:"),
      ),
    );
    assert.ok(
      tokens.some(
        (token) =>
          token.type === "link" && token.href === "https://exemplo.com/a",
      ),
    );
  });

  test("blocos básicos: lista, citação, código e linha", () => {
    const blocks = parseMarkdown(
      [
        "- um",
        "- dois **forte**",
        "",
        "> citação",
        "",
        "---",
        "",
        "```sql",
        "select '<script>';",
        "```",
      ].join("\n"),
    );
    assert.deepEqual(
      blocks.map((block) => block.type),
      ["list", "quote", "hr", "code"],
    );
    const code = blocks[3];
    if (code.type === "code") {
      assert.equal(code.language, "sql");
      assert.equal(code.code, "select '<script>';");
    }
  });

  test("prévia em texto puro remove marcação", () => {
    assert.equal(
      markdownExcerpt("# Título\n\nTexto com **negrito** e [link](https://exemplo.com)."),
      "Título Texto com negrito e link.",
    );
  });
});

describe("busca sem acento", () => {
  test("normaliza acento e caixa", () => {
    assert.equal(normalizeSearchText("  Revisão SQL "), "revisao sql");
    assert.equal(matchesSearch("Revisão de SQL", "revisao sql"), true);
    assert.equal(matchesSearch("Revisão de SQL", "SQL revisao"), true);
    assert.equal(matchesSearch("Revisão de SQL", "redes"), false);
    assert.equal(matchesSearch("qualquer coisa", ""), true);
  });
});
