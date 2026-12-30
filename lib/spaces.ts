import { normalizeSearchText } from "./search";

/** Limite do nome do espaço: cabe na barra lateral e no cabeçalho. */
export const SPACE_NAME_MAX_LENGTH = 80;

/**
 * Valida o nome de um espaço (novo ou em edição; na edição, o próprio espaço fica fora da checagem de duplicidade). Devolve a mensagem de erro para a
 * tela, ou "" quando está tudo certo. Nome só com espaços e nome
 * repetido (ignorando caixa e acentos) são recusados com explicação,
 * em vez de o formulário simplesmente não fazer nada.
 */
export function validateSpaceName(
  rawName: string,
  existingSpaces: Array<{ name: string; id?: string }>,
  excludeSpaceId = "",
): string {
  const name = rawName.trim();
  if (!name) {
    return "Dê um nome ao espaço para criar. Só espaços não vale.";
  }
  if (name.length > SPACE_NAME_MAX_LENGTH) {
    return `O nome pode ter no máximo ${SPACE_NAME_MAX_LENGTH} caracteres.`;
  }
  const normalized = normalizeSearchText(name);
  const duplicate = existingSpaces.some(
    (space) =>
      space.id !== excludeSpaceId &&
      normalizeSearchText(space.name.trim()) === normalized,
  );
  if (duplicate) {
    return `Já existe um espaço chamado "${name}". Escolha outro nome para não confundir os dois.`;
  }
  return "";
}

/**
 * Símbolo padrão do espaço: iniciais das duas primeiras palavras.
 * Usa Array.from para não quebrar emoji ou letra acentuada composta
 * ao fatiar o texto (slice cortaria o par de surrogates).
 */
export function fallbackSpaceSymbol(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toUpperCase();
  return Array.from(initials).slice(0, 2).join("") || "DY";
}

/** Símbolo digitado, limitado a dois caracteres inteiros. */
export function normalizeSpaceSymbol(value: string, name: string): string {
  const typed = Array.from(value.trim()).slice(0, 2).join("").toUpperCase();
  return typed || fallbackSpaceSymbol(name);
}

/**
 * O "DY" gravado em espaços antigos era o símbolo genérico do produto,
 * não uma escolha do espaço. Ele só continua fazendo sentido quando as
 * iniciais do próprio nome também são DY.
 */
export function isGenericSpaceSymbol(space: {
  name: string;
  symbol: string;
}): boolean {
  return (
    space.symbol.trim().toUpperCase() === "DY" &&
    fallbackSpaceSymbol(space.name) !== "DY"
  );
}

/**
 * Símbolo para mostrar na interface sem alterar o dado salvo: o genérico
 * DY vira as iniciais do espaço; um símbolo próprio continua intacto.
 */
export function displaySpaceSymbol(space: {
  name: string;
  symbol: string;
}): string {
  if (isGenericSpaceSymbol(space)) return fallbackSpaceSymbol(space.name);
  const symbol = Array.from(space.symbol.trim()).slice(0, 2).join("");
  return symbol || fallbackSpaceSymbol(space.name);
}
