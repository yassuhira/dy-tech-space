export type TaskStatus = "todo" | "doing" | "done";
export type TaskPriority = "baixa" | "media" | "alta";
/** Tipo do item de trabalho no backlog/board (Sprint 2). */
export type TaskItemType =
  | "tarefa"
  | "bug"
  | "ideia"
  | "meta"
  | "estudo"
  | "pessoal";

/** Recorrência de um item do backlog/board (Sprint 5). */
export type TaskRecurrence = "nenhuma" | "diaria" | "semanal" | "mensal";

export type ProjectType = "projeto" | "laboratorio";
export type ProjectStatus = "ideia" | "em_andamento" | "pausado" | "concluido";

export type StudyItemStatus = "a_fazer" | "estudando" | "concluido";

export interface Space {
  id: string;
  name: string;
  description: string;
  color: string;
  symbol: string;
  createdAt: string;
}

export interface Project {
  id: string;
  spaceId: string;
  title: string;
  description: string;
  area: string;
  type: ProjectType;
  status: ProjectStatus;
  nextStep: string;
  stack: string;
  link: string;
  createdAt: string;
}

export interface Task {
  id: string;
  spaceId: string;
  /** Projeto vinculado dentro do mesmo espaço; "" quando não há vínculo. */
  projectId: string;
  title: string;
  itemType: TaskItemType;
  tags: string[];
  /**
   * Sprint semanal: data ISO (AAAA-MM-DD) da segunda-feira da semana
   * escolhida, ou null quando o item está no backlog sem sprint.
   */
  sprintWeek: string | null;
  priority: TaskPriority;
  dueDate: string;
  status: TaskStatus;
  /** Sprint 5: ao concluir item recorrente, a próxima ocorrência é criada. */
  recurrence: TaskRecurrence;
  /** Quando foi concluído (ISO); null quando aberto ou concluído antigo. */
  completedAt: string | null;
  createdAt: string;
}

export interface StudyItem {
  id: string;
  title: string;
  status: StudyItemStatus;
  /** Link do material (http/https); "" quando não há material. */
  materialUrl: string;
  /** Data da próxima revisão (AAAA-MM-DD); "" quando não agendada. */
  reviewDate: string;
}

export interface StudyPlan {
  id: string;
  spaceId: string;
  title: string;
  description: string;
  area: string;
  /** Meta semanal em minutos; 0 = sem meta. */
  weeklyGoalMinutes: number;
  items: StudyItem[];
  createdAt: string;
}

/** Sessão de estudo registrada (Sprint 3). */
export interface StudySession {
  id: string;
  planId: string;
  /** Item estudado dentro da trilha; "" quando a sessão é da trilha toda. */
  itemId: string;
  /** Dia da sessão (AAAA-MM-DD). */
  date: string;
  minutes: number;
  note: string;
  createdAt: string;
}

export interface Snippet {
  id: string;
  spaceId: string;
  title: string;
  language: string;
  code: string;
  note: string;
  /** Tags livres do snippet (Sprint 4). */
  tags: string[];
  createdAt: string;
}

/** Página de nota/wiki do espaço, em Markdown (Sprint 4). */
export interface Note {
  id: string;
  spaceId: string;
  title: string;
  /** Conteúdo em Markdown (renderizado com segurança, sem HTML cru). */
  content: string;
  tags: string[];
  /** Link útil opcional (http/https); "" quando não há. */
  link: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Seções configuráveis da Visão geral (Sprint 5). */
export type DashboardWidgetId =
  | "metricas"
  | "lembretes"
  | "graficos"
  | "atalhos"
  | "proximas"
  | "planos"
  | "github";

/**
 * Preferências do dashboard personalizável: ordem das seções e o que
 * está oculto (seções e cartões de métrica individuais, pelo id).
 */
export interface DashboardPrefs {
  order: DashboardWidgetId[];
  hidden: string[];
}

export interface AppState {
  spaces: Space[];
  projects: Project[];
  tasks: Task[];
  plans: StudyPlan[];
  sessions: StudySession[];
  snippets: Snippet[];
  notes: Note[];
  selectedSpaceId: string;
  /** Sprint 5: layout da Visão geral escolhido pela pessoa. */
  dashboardPrefs: DashboardPrefs;
}
