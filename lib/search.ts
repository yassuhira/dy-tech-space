/**
 * Busca sem acento e sem diferenciar maiúsculas (Sprint 4), usada na
 * busca global e nas buscas locais de notas e snippets: "revisao"
 * encontra "Revisão", "SQL" encontra "sql".
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** true se todos os termos da busca aparecem no texto (já normalizado). */
export function matchesSearch(haystack: string, query: string): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;
  const normalizedHaystack = normalizeSearchText(haystack);
  return normalizedQuery
    .split(/\s+/)
    .every((term) => normalizedHaystack.includes(term));
}
