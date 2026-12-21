import type { Task, TaskItemType, TaskRecurrence } from "./types";

/**
 * Regras dos itens de trabalho do backlog/board (Sprint 2).
 *
 * Uma "sprint" aqui é simplesmente uma semana do calendário: o item guarda
 * a data ISO (AAAA-MM-DD) da segunda-feira da semana escolhida, ou null
 * quando está no backlog sem sprint. Guardar a segunda-feira torna a
 * comparação "é desta semana?" uma igualdade de texto simples e estável
 * entre aparelhos, sem depender de fuso na leitura.
 */

export const TASK_ITEM_TYPES: TaskItemType[] = [
  "tarefa",
  "bug",
  "ideia",
  "meta",
  "estudo",
  "pessoal",
];

/**
 * Filtro de projeto do backlog e do board: "all" mostra tudo, "none"
 * só itens sem projeto e qualquer outro valor é o id do projeto.
 */
export type ProjectFilter = "all" | "none" | (string & {});

export function matchesProjectFilter(
  task: Pick<Task, "projectId">,
  filter: ProjectFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "none") return !task.projectId;
  return task.projectId === filter;
}

export function isTaskItemType(value: unknown): value is TaskItemType {
  return (
    typeof value === "string" &&
    (TASK_ITEM_TYPES as string[]).includes(value)
  );
}

/** Data local no formato AAAA-MM-DD (o mesmo dos campos de prazo). */
export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

/** Segunda-feira da semana que contém a data informada. */
export function mondayOf(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // getDay(): 0 = domingo ... 6 = sábado. A semana começa na segunda.
  const offset = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - offset);
  return monday;
}

export function currentSprintWeek(): string {
  return toISODate(mondayOf(new Date()));
}

export function nextSprintWeek(): string {
  const monday = mondayOf(new Date());
  monday.setDate(monday.getDate() + 7);
  return toISODate(monday);
}

/**
 * Passagem automática de sprint: item não concluído cuja semana já passou
 * entra sozinho na sprint da semana atual ao abrir o app. Itens concluídos
 * ficam na semana em que foram entregues, como histórico, e itens sem
 * sprint ou de semanas futuras não são tocados. Devolve a lista ajustada e
 * os itens que mudaram, para quem chama persistir a mudança.
 */
export function carryOverOpenTasks(tasks: Task[]): {
  tasks: Task[];
  moved: Task[];
} {
  const thisWeek = currentSprintWeek();
  const moved: Task[] = [];
  const adjusted = tasks.map((task) => {
    if (
      task.status !== "done" &&
      task.sprintWeek !== null &&
      task.sprintWeek < thisWeek
    ) {
      const updated = { ...task, sprintWeek: thisWeek };
      moved.push(updated);
      return updated;
    }
    return task;
  });
  return { tasks: adjusted, moved };
}

/**
 * Aceita qualquer data AAAA-MM-DD válida e devolve a segunda-feira daquela
 * semana. Valor ausente ou inválido vira null (item sem sprint).
 */
export function normalizeSprintWeek(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return toISODate(mondayOf(date));
}

/** Rótulo amigável: "Semana de 15/12" (com ano se for outro ano). */
export function sprintLabel(sprintWeek: string | null): string {
  if (!sprintWeek) return "Sem sprint";
  const [year, month, day] = sprintWeek.split("-");
  const base = `Semana de ${day}/${month}`;
  return Number(year) === new Date().getFullYear()
    ? base
    : `${base}/${year}`;
}

/** Nome relativo da sprint, quando é a atual ou a próxima. */
export function sprintRelativeLabel(sprintWeek: string | null): string {
  if (!sprintWeek) return "Backlog (sem sprint)";
  if (sprintWeek === currentSprintWeek()) {
    return `Sprint atual · ${sprintLabel(sprintWeek)}`;
  }
  if (sprintWeek === nextSprintWeek()) {
    return `Próxima sprint · ${sprintLabel(sprintWeek)}`;
  }
  return sprintLabel(sprintWeek);
}

/**
 * Tags digitadas como texto separado por vírgula viram lista limpa:
 * sem espaços nas pontas, sem vazias, sem duplicadas (ignorando caixa),
 * com limite de tamanho para não poluir o card.
 */
export function parseTags(value: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of value.split(",")) {
    const tag = part.trim().slice(0, 40);
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length >= 12) break;
  }
  return tags;
}

/** Normaliza tags vindas do banco ou do armazenamento local antigo. */
export function normalizeTags(value: unknown): string[] {
  if (typeof value === "string") return parseTags(value);
  if (!Array.isArray(value)) return [];
  return parseTags(
    value.filter((tag) => typeof tag === "string").join(","),
  );
}

/* ------------------------------------------------------------------ */
/* Recorrência de itens (Sprint 5)                                     */
/*                                                                     */
/* Item recorrente, ao ser concluído, gera automaticamente a próxima */
/* ocorrência: mesmo título, tipo, tags, projeto, prioridade e        */
/* recorrência, status "A fazer" e prazo avançado pelo período. A     */
/* geração acontece só na transição de não concluído para concluído, */
/* então alternar o status de um item já concluído não duplica nada. */
/* ------------------------------------------------------------------ */

export const TASK_RECURRENCES: TaskRecurrence[] = [
  "nenhuma",
  "diaria",
  "semanal",
  "mensal",
];

export function isTaskRecurrence(value: unknown): value is TaskRecurrence {
  return (
    typeof value === "string" &&
    (TASK_RECURRENCES as string[]).includes(value)
  );
}

function parseISODate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/** Avança uma data AAAA-MM-DD por um período da recorrência. */
export function advanceRecurrenceDate(
  recurrence: TaskRecurrence,
  fromISO: string,
): string {
  const date = parseISODate(fromISO) ?? new Date();
  if (recurrence === "diaria") {
    date.setDate(date.getDate() + 1);
  } else if (recurrence === "semanal") {
    date.setDate(date.getDate() + 7);
  } else if (recurrence === "mensal") {
    // Mesmo dia do mês seguinte, com trava no último dia quando o mês
    // é mais curto (31/01 -> 28/02, sem pular para março).
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + 1);
    const lastDay = new Date(
      date.getFullYear(),
      date.getMonth() + 1,
      0,
    ).getDate();
    date.setDate(Math.min(day, lastDay));
  }
  return toISODate(date);
}

/**
 * Prazo da próxima ocorrência: avança pelo período a partir do prazo
 * atual (ou de hoje, se o item não tinha prazo). Se o item estava
 * muito atrasado, avança de novo até cair em hoje ou no futuro, para
 * a ocorrência nova não nascer já vencida.
 */
export function nextOccurrenceDueDate(
  task: Pick<Task, "recurrence" | "dueDate">,
  today: string = todayISO(),
): string {
  if (task.recurrence === "nenhuma") return task.dueDate;
  let next = advanceRecurrenceDate(task.recurrence, task.dueDate || today);
  // Trava de segurança: no máximo ~5 anos de avanços diários.
  for (let guard = 0; next < today && guard < 2000; guard += 1) {
    next = advanceRecurrenceDate(task.recurrence, next);
  }
  return next;
}

/**
 * Monta a próxima ocorrência de um item recorrente recém-concluído,
 * ou null quando o item não é recorrente. A sprint acompanha a semana
 * do novo prazo quando o item tinha sprint; sem sprint, continua no
 * backlog. Quem chama fornece o id novo e o instante de criação.
 */
export function buildNextOccurrence(
  task: Task,
  newId: string,
  createdAt: string,
  today: string = todayISO(),
): Task | null {
  if (task.recurrence === "nenhuma") return null;
  const dueDate = nextOccurrenceDueDate(task, today);
  return {
    ...task,
    id: newId,
    status: "todo",
    dueDate,
    sprintWeek: task.sprintWeek ? normalizeSprintWeek(dueDate) : null,
    completedAt: null,
    createdAt,
  };
}
