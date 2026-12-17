import { supabase } from "./supabase";
import {
  isTaskItemType,
  normalizeSprintWeek,
  normalizeTags,
} from "./work-items";
import type {
  AppState,
  Project,
  ProjectStatus,
  Snippet,
  Space,
  StudyItem,
  StudyItemStatus,
  StudyPlan,
  Task,
  TaskItemType,
  TaskStatus,
} from "./types";

/**
 * Camada de dados da nuvem (Supabase/Postgres).
 *
 * O app trabalha com tipos em camelCase (lib/types.ts) e o banco usa
 * snake_case (supabase/schema.sql). Este módulo faz a tradução nos dois
 * sentidos e concentra todas as consultas, para a tela não precisar saber
 * nomes de tabelas e colunas.
 *
 * Todas as linhas carregam user_id e o Row Level Security garante que cada
 * usuário só lê e altera os próprios dados, mesmo com a chave pública.
 */

/* Linhas como vêm do banco ------------------------------------------- */

interface SpaceRow {
  id: string;
  name: string;
  description: string;
  color: string;
  symbol: string;
  created_at: string;
}

interface ProjectRow {
  id: string;
  space_id: string;
  title: string;
  description: string;
  area: string;
  type: Project["type"];
  status: ProjectStatus;
  next_step: string;
  stack: string;
  link: string;
  created_at: string;
}

interface TaskRow {
  id: string;
  space_id: string;
  project_id: string | null;
  title: string;
  // Colunas da Sprint 2: opcionais na leitura para o app continuar abrindo
  // mesmo se supabase/sprint-2.sql ainda não tiver sido rodado no banco.
  item_type?: TaskItemType | null;
  tags?: string[] | null;
  sprint_week?: string | null;
  priority: Task["priority"];
  due_date: string | null;
  status: TaskStatus;
  created_at: string;
}

interface StudyPlanRow {
  id: string;
  space_id: string;
  title: string;
  description: string;
  area: string;
  created_at: string;
}

interface StudyItemRow {
  id: string;
  plan_id: string;
  title: string;
  status: StudyItemStatus;
  sort_order: number;
}

interface SnippetRow {
  id: string;
  space_id: string;
  title: string;
  language: string;
  code: string;
  note: string;
  created_at: string;
}

/* Tradução banco -> app ---------------------------------------------- */

function spaceFromRow(row: SpaceRow): Space {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    color: row.color,
    symbol: row.symbol,
    createdAt: row.created_at,
  };
}

function projectFromRow(row: ProjectRow): Project {
  return {
    id: row.id,
    spaceId: row.space_id,
    title: row.title,
    description: row.description,
    area: row.area,
    type: row.type,
    status: row.status,
    nextStep: row.next_step,
    stack: row.stack,
    link: row.link,
    createdAt: row.created_at,
  };
}

function taskFromRow(row: TaskRow): Task {
  return {
    id: row.id,
    spaceId: row.space_id,
    projectId: row.project_id ?? "",
    title: row.title,
    itemType: isTaskItemType(row.item_type) ? row.item_type : "tarefa",
    tags: normalizeTags(row.tags),
    sprintWeek: normalizeSprintWeek(row.sprint_week),
    priority: row.priority,
    dueDate: row.due_date ?? "",
    status: row.status,
    createdAt: row.created_at,
  };
}

function snippetFromRow(row: SnippetRow): Snippet {
  return {
    id: row.id,
    spaceId: row.space_id,
    title: row.title,
    language: row.language,
    code: row.code,
    note: row.note,
    createdAt: row.created_at,
  };
}

/* Tradução app -> banco ---------------------------------------------- */

function spaceToRow(userId: string, space: Space) {
  return {
    id: space.id,
    user_id: userId,
    name: space.name,
    description: space.description,
    color: space.color,
    symbol: space.symbol,
    created_at: space.createdAt,
  };
}

function projectToRow(userId: string, project: Project) {
  return {
    id: project.id,
    user_id: userId,
    space_id: project.spaceId,
    title: project.title,
    description: project.description,
    area: project.area,
    type: project.type,
    status: project.status,
    next_step: project.nextStep,
    stack: project.stack,
    link: project.link,
    created_at: project.createdAt,
  };
}

function taskToRow(userId: string, task: Task) {
  return {
    id: task.id,
    user_id: userId,
    space_id: task.spaceId,
    project_id: task.projectId || null,
    title: task.title,
    item_type: task.itemType,
    tags: task.tags,
    sprint_week: task.sprintWeek,
    priority: task.priority,
    due_date: task.dueDate || null,
    status: task.status,
    created_at: task.createdAt,
  };
}

function planToRow(userId: string, plan: StudyPlan) {
  return {
    id: plan.id,
    user_id: userId,
    space_id: plan.spaceId,
    title: plan.title,
    description: plan.description,
    area: plan.area,
    created_at: plan.createdAt,
  };
}

function itemToRow(
  userId: string,
  planId: string,
  item: StudyItem,
  sortOrder: number,
) {
  return {
    id: item.id,
    user_id: userId,
    plan_id: planId,
    title: item.title,
    status: item.status,
    sort_order: sortOrder,
  };
}

function snippetToRow(userId: string, snippet: Snippet) {
  return {
    id: snippet.id,
    user_id: userId,
    space_id: snippet.spaceId,
    title: snippet.title,
    language: snippet.language,
    code: snippet.code,
    note: snippet.note,
    created_at: snippet.createdAt,
  };
}

/* Acesso -------------------------------------------------------------- */

function client() {
  if (!supabase) {
    throw new Error("A nuvem não está configurada neste ambiente.");
  }
  return supabase;
}

function check(error: { message: string } | null, action: string) {
  if (error) {
    throw new Error(`Não foi possível ${action}. Detalhe: ${error.message}`);
  }
}

/**
 * Compatibilidade com banco ainda sem as colunas da Sprint 2.
 *
 * A ordem certa é rodar supabase/sprint-2.sql ANTES de publicar esta
 * versão. Se isso não acontecer, a leitura continua funcionando (select *
 * simplesmente não traz as colunas novas) e a escrita abaixo tenta de
 * novo sem os campos novos, para o item não se perder: ele salva como
 * antes, só tipo/tags/sprint não persistem até o script ser rodado.
 */
function isMissingSprint2Column(error: { message: string } | null): boolean {
  if (!error) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes("item_type") ||
    message.includes("sprint_week") ||
    (message.includes("tags") && message.includes("column")) ||
    message.includes("schema cache")
  );
}

function taskRowWithoutSprint2(userId: string, task: Task) {
  const row = taskToRow(userId, task) as Record<string, unknown>;
  delete row.item_type;
  delete row.tags;
  delete row.sprint_week;
  return row;
}

/** Carrega todos os dados do usuário logado e monta o estado do app. */
export async function fetchCloudState(
  preferredSpaceId = "",
): Promise<AppState> {
  const db = client();
  const [spaces, projects, tasks, plans, items, snippets] = await Promise.all([
    db.from("spaces").select("*").order("created_at", { ascending: true }),
    db.from("projects").select("*").order("created_at", { ascending: false }),
    db.from("tasks").select("*").order("created_at", { ascending: false }),
    db
      .from("study_plans")
      .select("*")
      .order("created_at", { ascending: false }),
    db
      .from("study_items")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    db.from("snippets").select("*").order("created_at", { ascending: false }),
  ]);

  check(spaces.error, "carregar os espaços");
  check(projects.error, "carregar os projetos");
  check(tasks.error, "carregar as tarefas");
  check(plans.error, "carregar os planos de estudo");
  check(items.error, "carregar os itens de estudo");
  check(snippets.error, "carregar os snippets");

  const itemsByPlan = new Map<string, StudyItem[]>();
  for (const row of (items.data ?? []) as StudyItemRow[]) {
    const list = itemsByPlan.get(row.plan_id) ?? [];
    list.push({ id: row.id, title: row.title, status: row.status });
    itemsByPlan.set(row.plan_id, list);
  }

  const appSpaces = ((spaces.data ?? []) as SpaceRow[]).map(spaceFromRow);
  const selectedSpaceId = appSpaces.some(
    (space) => space.id === preferredSpaceId,
  )
    ? preferredSpaceId
    : (appSpaces[0]?.id ?? "");

  return {
    spaces: appSpaces,
    projects: ((projects.data ?? []) as ProjectRow[]).map(projectFromRow),
    tasks: ((tasks.data ?? []) as TaskRow[]).map(taskFromRow),
    plans: ((plans.data ?? []) as StudyPlanRow[]).map((row) => ({
      id: row.id,
      spaceId: row.space_id,
      title: row.title,
      description: row.description,
      area: row.area,
      items: itemsByPlan.get(row.id) ?? [],
      createdAt: row.created_at,
    })),
    snippets: ((snippets.data ?? []) as SnippetRow[]).map(snippetFromRow),
    selectedSpaceId,
  };
}

/* Escrita: uma função por ação da tela -------------------------------- */

export async function insertSpace(userId: string, space: Space) {
  const { error } = await client()
    .from("spaces")
    .insert(spaceToRow(userId, space));
  check(error, "salvar o espaço na nuvem");
}

export async function deleteSpace(spaceId: string) {
  // Projetos, tarefas, planos e snippets do espaço somem junto pelo
  // "on delete cascade" das chaves estrangeiras no schema.
  const { error } = await client().from("spaces").delete().eq("id", spaceId);
  check(error, "excluir o espaço na nuvem");
}

export async function insertProject(userId: string, project: Project) {
  const { error } = await client()
    .from("projects")
    .insert(projectToRow(userId, project));
  check(error, "salvar o projeto na nuvem");
}

export async function updateProjectStatus(
  projectId: string,
  status: ProjectStatus,
) {
  const { error } = await client()
    .from("projects")
    .update({ status })
    .eq("id", projectId);
  check(error, "atualizar o status do projeto");
}

export async function deleteProject(projectId: string) {
  // As tarefas vinculadas ficam sem projeto pelo "on delete set null".
  const { error } = await client()
    .from("projects")
    .delete()
    .eq("id", projectId);
  check(error, "excluir o projeto na nuvem");
}

export async function insertTask(userId: string, task: Task) {
  const db = client();
  const { error } = await db.from("tasks").insert(taskToRow(userId, task));
  if (isMissingSprint2Column(error)) {
    console.warn(
      "Banco sem as colunas da Sprint 2: rode supabase/sprint-2.sql no SQL Editor do Supabase para tipo, tags e sprint serem salvos.",
    );
    const retry = await db
      .from("tasks")
      .insert(taskRowWithoutSprint2(userId, task));
    check(retry.error, "salvar a tarefa na nuvem");
    return;
  }
  check(error, "salvar a tarefa na nuvem");
}

/** Atualiza todos os campos editáveis de um item (edição pelo backlog). */
export async function updateTask(task: Task) {
  const db = client();
  const fields = {
    project_id: task.projectId || null,
    title: task.title,
    item_type: task.itemType,
    tags: task.tags,
    sprint_week: task.sprintWeek,
    priority: task.priority,
    due_date: task.dueDate || null,
    status: task.status,
  };
  const { error } = await db.from("tasks").update(fields).eq("id", task.id);
  if (isMissingSprint2Column(error)) {
    console.warn(
      "Banco sem as colunas da Sprint 2: rode supabase/sprint-2.sql no SQL Editor do Supabase para tipo, tags e sprint serem salvos.",
    );
    const legacy = { ...fields } as Record<string, unknown>;
    delete legacy.item_type;
    delete legacy.tags;
    delete legacy.sprint_week;
    const retry = await db.from("tasks").update(legacy).eq("id", task.id);
    check(retry.error, "atualizar o item na nuvem");
    return;
  }
  check(error, "atualizar o item na nuvem");
}

export async function updateTaskStatus(taskId: string, status: TaskStatus) {
  const { error } = await client()
    .from("tasks")
    .update({ status })
    .eq("id", taskId);
  check(error, "mover a tarefa no board");
}

export async function deleteTask(taskId: string) {
  const { error } = await client().from("tasks").delete().eq("id", taskId);
  check(error, "excluir a tarefa na nuvem");
}

export async function insertPlan(userId: string, plan: StudyPlan) {
  const { error } = await client()
    .from("study_plans")
    .insert(planToRow(userId, plan));
  check(error, "salvar o plano de estudo na nuvem");
}

export async function deletePlan(planId: string) {
  const { error } = await client()
    .from("study_plans")
    .delete()
    .eq("id", planId);
  check(error, "excluir o plano de estudo na nuvem");
}

export async function insertStudyItem(
  userId: string,
  planId: string,
  item: StudyItem,
  sortOrder: number,
) {
  const { error } = await client()
    .from("study_items")
    .insert(itemToRow(userId, planId, item, sortOrder));
  check(error, "salvar o item de estudo na nuvem");
}

export async function updateStudyItemStatus(
  itemId: string,
  status: StudyItemStatus,
) {
  const { error } = await client()
    .from("study_items")
    .update({ status })
    .eq("id", itemId);
  check(error, "atualizar o item de estudo");
}

export async function deleteStudyItem(itemId: string) {
  const { error } = await client()
    .from("study_items")
    .delete()
    .eq("id", itemId);
  check(error, "excluir o item de estudo na nuvem");
}

export async function insertSnippet(userId: string, snippet: Snippet) {
  const { error } = await client()
    .from("snippets")
    .insert(snippetToRow(userId, snippet));
  check(error, "salvar o snippet na nuvem");
}

export async function deleteSnippet(snippetId: string) {
  const { error } = await client()
    .from("snippets")
    .delete()
    .eq("id", snippetId);
  check(error, "excluir o snippet na nuvem");
}

/**
 * Importa os dados salvos localmente neste navegador para a conta.
 * Os IDs locais podem não ser uuid, então cada registro ganha um id novo e
 * as referências entre eles são remapeadas. A ordem de inserção respeita as
 * chaves estrangeiras: espaços, depois projetos/planos, depois o resto.
 */
export async function importLocalState(userId: string, local: AppState) {
  const db = client();
  const spaceIds = new Map<string, string>();
  const projectIds = new Map<string, string>();
  const planIds = new Map<string, string>();

  const spaces = local.spaces.map((space) => {
    const id = crypto.randomUUID();
    spaceIds.set(space.id, id);
    return spaceToRow(userId, { ...space, id });
  });
  if (spaces.length > 0) {
    const { error } = await db.from("spaces").insert(spaces);
    check(error, "importar os espaços");
  }

  const projects = local.projects
    .filter((project) => spaceIds.has(project.spaceId))
    .map((project) => {
      const id = crypto.randomUUID();
      projectIds.set(project.id, id);
      return projectToRow(userId, {
        ...project,
        id,
        spaceId: spaceIds.get(project.spaceId) as string,
      });
    });
  if (projects.length > 0) {
    const { error } = await db.from("projects").insert(projects);
    check(error, "importar os projetos");
  }

  const plans = local.plans
    .filter((plan) => spaceIds.has(plan.spaceId))
    .map((plan) => {
      const id = crypto.randomUUID();
      planIds.set(plan.id, id);
      return planToRow(userId, {
        ...plan,
        id,
        spaceId: spaceIds.get(plan.spaceId) as string,
      });
    });
  if (plans.length > 0) {
    const { error } = await db.from("study_plans").insert(plans);
    check(error, "importar os planos de estudo");
  }

  const items = local.plans.flatMap((plan) => {
    const newPlanId = planIds.get(plan.id);
    if (!newPlanId) return [];
    return plan.items.map((item, index) =>
      itemToRow(userId, newPlanId, { ...item, id: crypto.randomUUID() }, index),
    );
  });
  if (items.length > 0) {
    const { error } = await db.from("study_items").insert(items);
    check(error, "importar os itens de estudo");
  }

  const tasks = local.tasks
    .filter((task) => spaceIds.has(task.spaceId))
    .map((task) =>
      taskToRow(userId, {
        ...task,
        id: crypto.randomUUID(),
        spaceId: spaceIds.get(task.spaceId) as string,
        projectId: projectIds.get(task.projectId) ?? "",
      }),
    );
  if (tasks.length > 0) {
    const { error } = await db.from("tasks").insert(tasks);
    if (isMissingSprint2Column(error)) {
      const legacyTasks = tasks.map((row) => {
        const copy = { ...row } as Record<string, unknown>;
        delete copy.item_type;
        delete copy.tags;
        delete copy.sprint_week;
        return copy;
      });
      const retry = await db.from("tasks").insert(legacyTasks);
      check(retry.error, "importar as tarefas");
    } else {
      check(error, "importar as tarefas");
    }
  }

  const snippets = local.snippets
    .filter((snippet) => spaceIds.has(snippet.spaceId))
    .map((snippet) =>
      snippetToRow(userId, {
        ...snippet,
        id: crypto.randomUUID(),
        spaceId: spaceIds.get(snippet.spaceId) as string,
      }),
    );
  if (snippets.length > 0) {
    const { error } = await db.from("snippets").insert(snippets);
    check(error, "importar os snippets");
  }
}
