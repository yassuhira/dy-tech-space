/**
 * Renderizador Markdown limitado e seguro para as notas (Sprint 4).
 *
 * Em vez de gerar HTML, o parser devolve uma árvore de blocos/tokens e a
 * tela monta nós React a partir dela. Texto do usuário nunca vira HTML:
 * tags como <script> aparecem como texto comum, porque o React escapa
 * qualquer string renderizada. Links só são aceitos com http/https;
 * qualquer outro esquema (javascript:, data:, file:) fica como texto.
 *
 * Suporta: títulos (# a ######), negrito, itálico, código inline,
 * bloco de código com ```, listas com - ou 1., links [texto](url),
 * citação com > e linha horizontal com ---. Tabelas, imagens e HTML
 * embutido ficam de fora de propósito (simplicidade e segurança).
 */

export type InlineToken =
  | { type: "text"; text: string }
  | { type: "strong"; children: InlineToken[] }
  | { type: "em"; children: InlineToken[] }
  | { type: "code"; text: string }
  | { type: "link"; text: string; href: string };

export type MarkdownBlock =
  | { type: "heading"; level: number; children: InlineToken[] }
  | { type: "paragraph"; children: InlineToken[] }
  | { type: "code"; language: string; code: string }
  | { type: "list"; ordered: boolean; items: InlineToken[][] }
  | { type: "quote"; children: InlineToken[] }
  | { type: "hr" };

/** Só http/https viram link; o resto é recusado e fica como texto. */
export function safeHttpUrl(value: string): string {
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return "";
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.href;
  } catch {
    return "";
  }
}

const INLINE_PATTERN =
  /(`[^`\n]+`)|(\*\*[^*\n]+?\*\*)|(\*[^*\n]+?\*)|(_[^_\n]+?_)|(\[[^\]\n]+\]\([^)\s]+\))/g;

export function parseInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const [raw, code, strong, emStar, emUnderscore, link] = match;
    const index = match.index ?? 0;
    if (index > lastIndex) {
      tokens.push({ type: "text", text: text.slice(lastIndex, index) });
    }
    if (code) {
      tokens.push({ type: "code", text: code.slice(1, -1) });
    } else if (strong) {
      tokens.push({ type: "strong", children: parseInline(strong.slice(2, -2)) });
    } else if (emStar || emUnderscore) {
      const inner = (emStar ?? emUnderscore).slice(1, -1);
      tokens.push({ type: "em", children: parseInline(inner) });
    } else if (link) {
      const parsed = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(link);
      const href = parsed ? safeHttpUrl(parsed[2]) : "";
      if (parsed && href) {
        tokens.push({ type: "link", text: parsed[1], href });
      } else {
        // Link com esquema recusado: mostra o texto original, sem virar link.
        tokens.push({ type: "text", text: raw });
      }
    }
    lastIndex = index + raw.length;
  }
  if (lastIndex < text.length) {
    tokens.push({ type: "text", text: text.slice(lastIndex) });
  }
  return tokens;
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let quote: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({
        type: "paragraph",
        children: parseInline(paragraph.join("\n")),
      });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list) {
      blocks.push({
        type: "list",
        ordered: list.ordered,
        items: list.items.map((item) => parseInline(item)),
      });
      list = null;
    }
  };
  const flushQuote = () => {
    if (quote.length > 0) {
      blocks.push({ type: "quote", children: parseInline(quote.join("\n")) });
      quote = [];
    }
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
    flushQuote();
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    const fence = /^```\s*([\w-]*)\s*$/.exec(trimmed);
    if (fence) {
      flushAll();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      blocks.push({
        type: "code",
        language: fence[1] ?? "",
        code: codeLines.join("\n"),
      });
      continue;
    }

    if (!trimmed) {
      flushAll();
      continue;
    }

    const heading = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (heading) {
      flushAll();
      blocks.push({
        type: "heading",
        level: heading[1].length,
        children: parseInline(heading[2].trim()),
      });
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushAll();
      blocks.push({ type: "hr" });
      continue;
    }

    const quoteLine = /^>\s?(.*)$/.exec(trimmed);
    if (quoteLine) {
      flushParagraph();
      flushList();
      quote.push(quoteLine[1]);
      continue;
    }

    const unordered = /^[-*+]\s+(.+)$/.exec(trimmed);
    const ordered = /^\d+[.)]\s+(.+)$/.exec(trimmed);
    if (unordered || ordered) {
      flushParagraph();
      flushQuote();
      const isOrdered = Boolean(ordered);
      if (!list || list.ordered !== isOrdered) {
        flushList();
        list = { ordered: isOrdered, items: [] };
      }
      list.items.push((unordered ?? ordered)?.[1] ?? "");
      continue;
    }

    flushList();
    flushQuote();
    paragraph.push(line);
  }
  flushAll();
  return blocks;
}

/** Texto puro resumido da nota, para a prévia nos cards da lista. */
export function markdownExcerpt(source: string, maxLength = 180): string {
  const plain = source
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_`~-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength).trimEnd()}…`;
}
