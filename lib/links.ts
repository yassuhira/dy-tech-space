/**
 * Normalização de links inseridos pela pessoa (projeto, material de
 * estudo, nota e Markdown).
 *
 * Quem cola só o domínio (ex.: github.com/usuario/repo) ganha o
 * https:// na frente — sem isso o navegador trata o endereço como
 * caminho relativo do próprio app e o clique "não abre" o destino.
 * Só http/https (e mailto:, para contato) viram link; qualquer outro
 * esquema (javascript:, data:, file:) é recusado e vira "".
 */
export function normalizeExternalUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return "";
  if (/^mailto:/i.test(trimmed)) {
    const address = trimmed.slice("mailto:".length);
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)
      ? `mailto:${address}`
      : "";
  }
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.startsWith("//")
      ? `https:${trimmed}`
      : /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed)
        ? `https://${trimmed}`
        : "";
  if (!candidate) return "";
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    if (!url.hostname.includes(".")) return "";
    return url.href;
  } catch {
    return "";
  }
}
