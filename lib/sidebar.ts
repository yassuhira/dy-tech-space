/**
 * Regras da largura da barra lateral redimensionável.
 *
 * A lógica fica separada do componente para poder ser testada sem
 * navegador: a tela só coleta o arrasto/teclado e o valor salvo, e
 * pergunta aqui qual largura vale.
 */

/** Largura padrão: o nome dos espaços respira sem roubar a tela. */
export const SIDEBAR_DEFAULT_WIDTH = 296;
export const SIDEBAR_MIN_WIDTH = 272;
export const SIDEBAR_MAX_WIDTH = 420;

/** Passo das setas do teclado (com Shift, o passo é maior). */
export const SIDEBAR_KEYBOARD_STEP = 16;
export const SIDEBAR_KEYBOARD_LARGE_STEP = 48;

/** Chaves das preferências no localStorage deste aparelho. */
export const SIDEBAR_WIDTH_STORAGE_KEY = "dy-tech-space:sidebar-width";
export const SIDEBAR_COLLAPSED_STORAGE_KEY =
  "dy-tech-space:sidebar-collapsed";

/** Lê o estado recolhido salvo; qualquer valor inesperado abre a barra. */
export function parseSidebarCollapsed(raw: string | null): boolean {
  return raw === "1" || raw === "true";
}

/** Serializa o estado recolhido de forma curta e estável. */
export function serializeSidebarCollapsed(collapsed: boolean): string {
  return collapsed ? "1" : "0";
}

/** Mantém a largura dentro dos limites, sempre como inteiro. */
export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return SIDEBAR_DEFAULT_WIDTH;
  return Math.min(
    SIDEBAR_MAX_WIDTH,
    Math.max(SIDEBAR_MIN_WIDTH, Math.round(width)),
  );
}

/**
 * Lê a largura salva. Valor ausente, corrompido ou fora dos limites
 * cai no padrão (ou no limite mais próximo), nunca quebra o layout.
 */
export function parseSidebarWidth(raw: string | null): number {
  if (raw === null || raw.trim() === "") return SIDEBAR_DEFAULT_WIDTH;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return SIDEBAR_DEFAULT_WIDTH;
  return clampSidebarWidth(parsed);
}

/** Nova largura a partir do arrasto: início + deslocamento do ponteiro. */
export function sidebarWidthFromDrag(
  startWidth: number,
  startX: number,
  currentX: number,
): number {
  return clampSidebarWidth(startWidth + (currentX - startX));
}

/**
 * Ajuste pelo teclado na alça: setas esquerda/direita movem um passo
 * (maior com Shift), Home/End vão aos limites. Outras teclas não
 * mexem na largura e retornam null.
 */
export function sidebarWidthFromKey(
  currentWidth: number,
  key: string,
  shiftKey = false,
): number | null {
  const step = shiftKey
    ? SIDEBAR_KEYBOARD_LARGE_STEP
    : SIDEBAR_KEYBOARD_STEP;
  switch (key) {
    case "ArrowLeft":
      return clampSidebarWidth(currentWidth - step);
    case "ArrowRight":
      return clampSidebarWidth(currentWidth + step);
    case "Home":
      return SIDEBAR_MIN_WIDTH;
    case "End":
      return SIDEBAR_MAX_WIDTH;
    default:
      return null;
  }
}
