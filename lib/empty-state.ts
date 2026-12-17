import { EMPTY_DASHBOARD_PREFS } from "./dashboard";
import type { AppState } from "./types";

/**
 * Estado de uma instalação nova: o DY Tech Space começa totalmente vazio.
 * Nenhum espaço, projeto, tarefa, plano, snippet ou nota vem predefinido; a pessoa
 * cria o primeiro espaço do jeito dela na tela de boas-vindas.
 */
export const emptyState: AppState = {
  spaces: [],
  projects: [],
  tasks: [],
  plans: [],
  sessions: [],
  snippets: [],
  notes: [],
  selectedSpaceId: "",
  // Visão geral zerada: nenhum widget ligado até a pessoa personalizar.
  dashboardPrefs: {
    order: [...EMPTY_DASHBOARD_PREFS.order],
    hidden: [...EMPTY_DASHBOARD_PREFS.hidden],
  },
};
