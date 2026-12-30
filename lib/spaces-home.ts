/**
 * Regras da tela de espaços (quadrados) mostrada ao entrar no app e
 * ao clicar na marca. Lógica pura para testar sem navegador.
 */

/** Estado inicial ao abrir/logar: a tela de espaços vem primeiro. */
export const SPACES_HOME_OPEN_ON_ENTRY = true;

/**
 * A tela de espaços só aparece quando há pelo menos um espaço e ela
 * está aberta. Conta nova sem espaços continua na boas-vindas de
 * criar o primeiro espaço, nunca numa grade vazia.
 */
export function shouldShowSpacesHome(
  spacesCount: number,
  homeOpen: boolean,
): boolean {
  return homeOpen && spacesCount > 0;
}

export interface SpaceCardCounts {
  openTasks: number;
  projects: number;
  plans: number;
}

/** Contadores do card de um espaço, só com dados que já existem. */
export function spaceCardCounts(
  spaceId: string,
  tasks: Array<{ spaceId: string; status: string }>,
  projects: Array<{ spaceId: string }>,
  plans: Array<{ spaceId: string }>,
): SpaceCardCounts {
  return {
    openTasks: tasks.filter(
      (task) => task.spaceId === spaceId && task.status !== "done",
    ).length,
    projects: projects.filter((project) => project.spaceId === spaceId)
      .length,
    plans: plans.filter((plan) => plan.spaceId === spaceId).length,
  };
}
