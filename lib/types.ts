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
  createdAt: string;
}

export interface StudyItem {
  id: string;
  title: string;
  status: StudyItemStatus;
}

export interface StudyPlan {
  id: string;
  spaceId: string;
  title: string;
  description: string;
  area: string;
  items: StudyItem[];
  createdAt: string;
}

export interface Snippet {
  id: string;
  spaceId: string;
  title: string;
  language: string;
  code: string;
  note: string;
  createdAt: string;
}

export interface AppState {
  spaces: Space[];
  projects: Project[];
  tasks: Task[];
  plans: StudyPlan[];
  snippets: Snippet[];
  selectedSpaceId: string;
}
