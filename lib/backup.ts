import { normalizeDashboardPrefs } from "./dashboard";
import { normalizeExternalUrl } from "./links";
import {
  normalizeDateISO,
  normalizeMaterialUrl,
  normalizeSessionMinutes,
  normalizeWeeklyGoal,
} from "./study";
import {
  isTaskItemType,
  isTaskRecurrence,
  normalizeSprintWeek,
  normalizeTags,
} from "./work-items";
import type {
  AppState,
  Note,
  Project,
  ProjectStatus,
  Snippet,
  Space,
  StudyItemStatus,
  StudyPlan,
  StudySession,
  Task,
  TaskPriority,
  TaskStatus,
} from "./types";

/**
 * Exportação e importação de backup (Sprint 6).
 *
 * O arquivo é um JSON com um envelope identificável:
 * { app: "dy-tech-space", kind: "backup", version: 1, exportedAt, data }.
 * A importação valida e normaliza tudo antes de tocar nos dados atuais:
 * arquivo inválido é recusado com mensagem amigável e nada muda.
 * Mesclar nunca apaga nada (os registros importados entram como cópias
 * com ids novos); substituir só acontece com confirmação explícita na tela.
 */

export const BACKUP_APP = "dy-tech-space";
export const BACKUP_VERSION = 1;

export interface BackupFile {
  app: typeof BACKUP_APP;
  kind: "backup";
  version: number;
  exportedAt: string;
  data: AppState;
}

export interface BackupCounts {
  spaces: number;
  projects: number;
  tasks: number;
  plans: number;
  studyItems: number;
  sessions: number;
  snippets: number;
  notes: number;
}

export type ParseBackupResult =
  | { ok: true; state: AppState; counts: BackupCounts; exportedAt: string }
  | { ok: false; error: string };

export function buildBackup(
  state: AppState,
  exportedAt: string = new Date().toISOString(),
): BackupFile {
  return {
    app: BACKUP_APP,
    kind: "backup",
    version: BACKUP_VERSION,
    exportedAt,
    data: state,
  };
}

export function backupFileName(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `dy-tech-space-backup-${stamp}.json`;
}

export function countBackup(state: AppState): BackupCounts {
  return {
    spaces: state.spaces.length,
    projects: state.projects.length,
    tasks: state.tasks.length,
    plans: state.plans.length,
    studyItems: state.plans.reduce((total, plan) => total + plan.items.length, 0),
    sessions: state.sessions.length,
    snippets: state.snippets.length,
    notes: state.notes.length,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

/** Garante ids únicos dentro do arquivo, sem recusar o backup inteiro. */
function uniqueId(id: string, seen: Set<string>): string {
  let candidate = id;
  let suffix = 2;
  while (seen.has(candidate)) {
    candidate = `${id}-${suffix}`;
    suffix += 1;
  }
  seen.add(candidate);
  return candidate;
}

const PROJECT_STATUSES: ProjectStatus[] = [
  "ideia",
  "em_andamento",
  "pausado",
  "concluido",
];
const TASK_STATUSES: TaskStatus[] = ["todo", "doing", "done"];
const TASK_PRIORITIES: TaskPriority[] = ["baixa", "media", "alta"];
const STUDY_STATUSES: StudyItemStatus[] = ["a_fazer", "estudando", "concluido"];

/**
 * Valida e normaliza o conteúdo de um arquivo de backup. Aceita o
 * envelope atual e, por robustez, um AppState puro de versões antigas.
 * Registros filhos apontando para espaços/trilhas inexistentes são
 * descartados na normalização, como na migração do armazenamento local.
 */
export function parseBackup(text: string): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: "Este arquivo não é um JSON válido. Escolha um backup exportado pelo DY Tech Space.",
    };
  }
  if (!isRecord(parsed)) {
    return { ok: false, error: "Este arquivo não parece um backup do DY Tech Space." };
  }

  let raw: Record<string, unknown> = parsed;
  let exportedAt = "";
  if ("data" in parsed || "app" in parsed || "kind" in parsed) {
    if (parsed.app !== BACKUP_APP || parsed.kind !== "backup" || !isRecord(parsed.data)) {
      return {
        ok: false,
        error: "Este arquivo não é um backup do DY Tech Space. Exporte um novo backup pelo botão Exportar backup.",
      };
    }
    raw = parsed.data;
    exportedAt = asString(parsed.exportedAt);
  }

  for (const key of ["spaces", "projects", "tasks", "plans", "snippets"] as const) {
    if (!Array.isArray(raw[key])) {
      return {
        ok: false,
        error: "O backup está incompleto ou foi alterado: faltam listas de dados esperadas. Nada foi importado.",
      };
    }
  }

  const seenSpaceIds = new Set<string>();
  const spaces: Space[] = (raw.spaces as unknown[])
    .filter(isRecord)
    .filter((space) => asString(space.id) && asString(space.name))
    .map((space) => ({
      id: uniqueId(asString(space.id), seenSpaceIds),
      name: asString(space.name),
      description: asString(space.description),
      color: asString(space.color, "#38bdf8"),
      symbol: asString(space.symbol, "DY").slice(0, 2).toUpperCase(),
      createdAt: asString(space.createdAt, new Date(0).toISOString()),
    }));
  // O remapeamento por id original só é seguro sem duplicadas; quando há
  // duplicada, os filhos apontam para a primeira ocorrência.
  const spaceIds = new Set(spaces.map((space) => space.id));

  const seenProjectIds = new Set<string>();
  const projects: Project[] = (raw.projects as unknown[])
    .filter(isRecord)
    .filter(
      (project) =>
        asString(project.id) &&
        asString(project.title) &&
        spaceIds.has(asString(project.spaceId)),
    )
    .map((project) => ({
      id: uniqueId(asString(project.id), seenProjectIds),
      spaceId: asString(project.spaceId),
      title: asString(project.title),
      description: asString(project.description),
      area: asString(project.area, "Geral"),
      type: project.type === "laboratorio" ? "laboratorio" : "projeto",
      status: PROJECT_STATUSES.includes(project.status as ProjectStatus)
        ? (project.status as ProjectStatus)
        : "ideia",
      nextStep: asString(project.nextStep),
      stack: asString(project.stack),
      link: normalizeExternalUrl(project.link),
      createdAt: asString(project.createdAt, new Date(0).toISOString()),
    }));
  const projectById = new Map(projects.map((project) => [project.id, project]));

  const seenTaskIds = new Set<string>();
  const tasks: Task[] = (raw.tasks as unknown[])
    .filter(isRecord)
    .filter(
      (task) =>
        asString(task.id) &&
        asString(task.title) &&
        spaceIds.has(asString(task.spaceId)),
    )
    .map((task) => {
      const spaceId = asString(task.spaceId);
      const linked = projectById.get(asString(task.projectId));
      return {
        id: uniqueId(asString(task.id), seenTaskIds),
        spaceId,
        projectId: linked && linked.spaceId === spaceId ? linked.id : "",
        title: asString(task.title),
        itemType: isTaskItemType(task.itemType) ? task.itemType : "tarefa",
        tags: normalizeTags(task.tags),
        sprintWeek: normalizeSprintWeek(task.sprintWeek),
        priority: TASK_PRIORITIES.includes(task.priority as TaskPriority)
          ? (task.priority as TaskPriority)
          : "media",
        dueDate: normalizeDateISO(task.dueDate),
        status: TASK_STATUSES.includes(task.status as TaskStatus)
          ? (task.status as TaskStatus)
          : "todo",
        recurrence: isTaskRecurrence(task.recurrence)
          ? task.recurrence
          : "nenhuma",
        completedAt: asString(task.completedAt) || null,
        createdAt: asString(task.createdAt, new Date(0).toISOString()),
      };
    });

  const seenPlanIds = new Set<string>();
  const seenItemIds = new Set<string>();
  const plans: StudyPlan[] = (raw.plans as unknown[])
    .filter(isRecord)
    .filter(
      (plan) =>
        asString(plan.id) &&
        asString(plan.title) &&
        spaceIds.has(asString(plan.spaceId)),
    )
    .map((plan) => ({
      id: uniqueId(asString(plan.id), seenPlanIds),
      spaceId: asString(plan.spaceId),
      title: asString(plan.title),
      description: asString(plan.description),
      area: asString(plan.area, "Geral"),
      weeklyGoalMinutes: normalizeWeeklyGoal(plan.weeklyGoalMinutes),
      createdAt: asString(plan.createdAt, new Date(0).toISOString()),
      items: (Array.isArray(plan.items) ? plan.items : [])
        .filter(isRecord)
        .filter((item) => asString(item.id) && asString(item.title))
        .map((item) => ({
          id: uniqueId(asString(item.id), seenItemIds),
          title: asString(item.title),
          status: STUDY_STATUSES.includes(item.status as StudyItemStatus)
            ? (item.status as StudyItemStatus)
            : item.done === true
              ? "concluido"
              : "a_fazer",
          materialUrl: normalizeMaterialUrl(item.materialUrl),
          reviewDate: normalizeDateISO(item.reviewDate),
        })),
    }));
  const planById = new Map(plans.map((plan) => [plan.id, plan]));

  const seenSessionIds = new Set<string>();
  const sessions: StudySession[] = (Array.isArray(raw.sessions)
    ? raw.sessions
    : []
  )
    .filter(isRecord)
    .filter(
      (session) =>
        asString(session.id) &&
        planById.has(asString(session.planId)) &&
        normalizeDateISO(session.date) &&
        normalizeSessionMinutes(session.minutes) > 0,
    )
    .map((session) => {
      const plan = planById.get(asString(session.planId)) as StudyPlan;
      const itemId = asString(session.itemId);
      return {
        id: uniqueId(asString(session.id), seenSessionIds),
        planId: plan.id,
        itemId: plan.items.some((item) => item.id === itemId) ? itemId : "",
        date: normalizeDateISO(session.date),
        minutes: normalizeSessionMinutes(session.minutes),
        note: asString(session.note),
        createdAt: asString(session.createdAt, new Date(0).toISOString()),
      };
    });

  const seenSnippetIds = new Set<string>();
  const snippets: Snippet[] = (raw.snippets as unknown[])
    .filter(isRecord)
    .filter(
      (snippet) =>
        asString(snippet.id) &&
        asString(snippet.title) &&
        spaceIds.has(asString(snippet.spaceId)),
    )
    .map((snippet) => ({
      id: uniqueId(asString(snippet.id), seenSnippetIds),
      spaceId: asString(snippet.spaceId),
      title: asString(snippet.title),
      language: asString(snippet.language, "texto"),
      code: asString(snippet.code),
      note: asString(snippet.note),
      tags: normalizeTags(snippet.tags),
      createdAt: asString(snippet.createdAt, new Date(0).toISOString()),
    }));

  const seenNoteIds = new Set<string>();
  const notes: Note[] = (Array.isArray(raw.notes) ? raw.notes : [])
    .filter(isRecord)
    .filter(
      (note) =>
        asString(note.id) &&
        asString(note.title) &&
        spaceIds.has(asString(note.spaceId)),
    )
    .map((note) => ({
      id: uniqueId(asString(note.id), seenNoteIds),
      spaceId: asString(note.spaceId),
      title: asString(note.title),
      content: asString(note.content),
      tags: normalizeTags(note.tags),
      link: normalizeMaterialUrl(note.link),
      pinned: note.pinned === true,
      createdAt: asString(note.createdAt, new Date(0).toISOString()),
      updatedAt: asString(
        note.updatedAt,
        asString(note.createdAt, new Date(0).toISOString()),
      ),
    }));

  const selectedSpaceId = spaceIds.has(asString(raw.selectedSpaceId))
    ? asString(raw.selectedSpaceId)
    : (spaces[0]?.id ?? "");

  const state: AppState = {
    spaces,
    projects,
    tasks,
    plans,
    sessions,
    snippets,
    notes,
    selectedSpaceId,
    dashboardPrefs: normalizeDashboardPrefs(raw.dashboardPrefs, {
      startEmpty: spaces.length === 0,
    }),
  };
  return { ok: true, state, counts: countBackup(state), exportedAt };
}

/**
 * Mescla o backup nos dados atuais sem apagar nada: cada registro
 * importado ganha um id novo (gerado por quem chama) e as referências
 * são remapeadas. A personalização atual da Visão geral é mantida;
 * a do backup só entra no modo substituir.
 */
export function mergeBackup(
  current: AppState,
  imported: AppState,
  newId: () => string,
): AppState {
  const spaceIds = new Map<string, string>();
  const projectIds = new Map<string, string>();
  const planIds = new Map<string, string>();
  const itemIds = new Map<string, string>();

  const spaces = imported.spaces.map((space) => {
    const id = newId();
    spaceIds.set(space.id, id);
    return { ...space, id };
  });
  const projects = imported.projects
    .filter((project) => spaceIds.has(project.spaceId))
    .map((project) => {
      const id = newId();
      projectIds.set(project.id, id);
      return { ...project, id, spaceId: spaceIds.get(project.spaceId) as string };
    });
  const plans = imported.plans
    .filter((plan) => spaceIds.has(plan.spaceId))
    .map((plan) => {
      const id = newId();
      planIds.set(plan.id, id);
      return {
        ...plan,
        id,
        spaceId: spaceIds.get(plan.spaceId) as string,
        items: plan.items.map((item) => {
          const itemId = newId();
          itemIds.set(item.id, itemId);
          return { ...item, id: itemId };
        }),
      };
    });
  const sessions = imported.sessions
    .filter((session) => planIds.has(session.planId))
    .map((session) => ({
      ...session,
      id: newId(),
      planId: planIds.get(session.planId) as string,
      itemId: itemIds.get(session.itemId) ?? "",
    }));
  const tasks = imported.tasks
    .filter((task) => spaceIds.has(task.spaceId))
    .map((task) => ({
      ...task,
      id: newId(),
      spaceId: spaceIds.get(task.spaceId) as string,
      projectId: projectIds.get(task.projectId) ?? "",
    }));
  const snippets = imported.snippets
    .filter((snippet) => spaceIds.has(snippet.spaceId))
    .map((snippet) => ({
      ...snippet,
      id: newId(),
      spaceId: spaceIds.get(snippet.spaceId) as string,
    }));
  const notes = imported.notes
    .filter((note) => spaceIds.has(note.spaceId))
    .map((note) => ({
      ...note,
      id: newId(),
      spaceId: spaceIds.get(note.spaceId) as string,
    }));

  return {
    spaces: [...current.spaces, ...spaces],
    projects: [...current.projects, ...projects],
    tasks: [...current.tasks, ...tasks],
    plans: [...current.plans, ...plans],
    sessions: [...current.sessions, ...sessions],
    snippets: [...current.snippets, ...snippets],
    notes: [...current.notes, ...notes],
    selectedSpaceId:
      current.selectedSpaceId || spaces[0]?.id || imported.selectedSpaceId,
    dashboardPrefs: current.dashboardPrefs,
  };
}
