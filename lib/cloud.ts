import { normalizeExternalUrl } from "./links";
import { supabase } from "./supabase";
import {
  isTaskItemType,
  isTaskRecurrence,
  normalizeSprintWeek,
  normalizeTags,
} from "./work-items";
import { normalizeDashboardPrefs } from "./dashboard";
import {
  normalizeDateISO,
  normalizeMaterialUrl,
  normalizeSessionMinutes,
  normalizeWeeklyGoal,
} from "./study";
import type {
  AppState,
  DashboardPrefs,
  Note,
  Project,
  ProjectStatus,
  Snippet,
  Space,
  StudyItem,
  StudyItemStatus,
  StudyPlan,
  StudySession,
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
  // Colunas da Sprint 5: opcionais na leitura, como as da Sprint 2.
  recurrence?: string | null;
  completed_at?: string | null;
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
  // Coluna da Sprint 3: opcional na leitura para o app continuar abrindo
  // mesmo se supabase/sprint-3.sql ainda não tiver sido rodado no banco.
  weekly_goal_minutes?: number | null;
  created_at: string;
}

interface StudyItemRow {
  id: string;
  plan_id: string;
  title: string;
  status: StudyItemStatus;
  // Colunas da Sprint 3 (opcionais na leitura, como acima).
  material_url?: string | null;
  review_date?: string | null;
  sort_order: number;
}

interface StudySessionRow {
  id: string;
  plan_id: string;
  item_id: string | null;
  session_date: string;
  minutes: number;
  note: string;
  created_at: string;
}

interface SnippetRow {
  id: string;
  space_id: string;
  title: string;
  language: string;
  code: string;
  note: string;
  // Coluna da Sprint 4: opcional na leitura para o app continuar abrindo
  // mesmo se supabase/sprint-4.sql ainda não tiver sido rodado no banco.
  tags?: string[] | null;
  created_at: string;
}

interface NoteRow {
  id: string;
  space_id: string;
  title: string;
  content: string;
  tags: string[] | null;
  link: string | null;
  pinned: boolean;
  created_at: string;
  updated_at: string;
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
    link: normalizeExternalUrl(row.link),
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
    recurrence: isTaskRecurrence(row.recurrence) ? row.recurrence : "nenhuma",
    completedAt: row.completed_at ?? null,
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
    tags: normalizeTags(row.tags),
    createdAt: row.created_at,
  };
}

function noteFromRow(row: NoteRow): Note {
  return {
    id: row.id,
    spaceId: row.space_id,
    title: row.title,
    content: row.content ?? "",
    tags: normalizeTags(row.tags),
    link: normalizeMaterialUrl(row.link),
    pinned: row.pinned === true,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
  };
}

function sessionFromRow(row: StudySessionRow): StudySession {
  return {
    id: row.id,
    planId: row.plan_id,
    itemId: row.item_id ?? "",
    date: normalizeDateISO(row.session_date),
    minutes: normalizeSessionMinutes(row.minutes),
    note: row.note ?? "",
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
    link: normalizeExternalUrl(project.link),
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
    recurrence: task.recurrence,
    completed_at: task.completedAt,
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
    weekly_goal_minutes: plan.weeklyGoalMinutes,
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
    material_url: item.materialUrl || null,
    review_date: item.reviewDate || null,
    sort_order: sortOrder,
  };
}

function sessionToRow(userId: string, session: StudySession) {
  return {
    id: session.id,
    user_id: userId,
    plan_id: session.planId,
    item_id: session.itemId || null,
    session_date: session.date,
    minutes: session.minutes,
    note: session.note,
    created_at: session.createdAt,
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
    tags: snippet.tags,
    created_at: snippet.createdAt,
  };
}

function noteToRow(userId: string, note: Note) {
  return {
    id: note.id,
    user_id: userId,
    space_id: note.spaceId,
    title: note.title,
    content: note.content,
    tags: note.tags,
    link: note.link || null,
    pinned: note.pinned,
    created_at: note.createdAt,
    updated_at: note.updatedAt,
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
  delete row.recurrence;
  delete row.completed_at;
  return row;
}

/**
 * Compatibilidade com banco ainda sem a Sprint 5 (colunas recurrence e
 * completed_at em tasks e a tabela user_preferences). A ordem certa é
 * rodar supabase/sprint-5.sql ANTES de publicar esta versão. Sem o
 * script, o app abre normalmente, o item salva como antes (só a
 * recorrência e a data de conclusão não persistem) e a preferência do
 * dashboard fica valendo só na tela até o script ser rodado.
 */
function isMissingSprint5(error: { message: string } | null): boolean {
  if (!error) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes("recurrence") ||
    message.includes("completed_at") ||
    message.includes("user_preferences") ||
    message.includes("schema cache")
  );
}

function warnMissingSprint5() {
  console.warn(
    "Banco sem a Sprint 5: rode supabase/sprint-5.sql no SQL Editor do Supabase para recorrência, data de conclusão e preferências do dashboard serem salvas.",
  );
}

/**
 * Compatibilidade com banco ainda sem a Sprint 3 (colunas novas e a
 * tabela study_sessions). A ordem certa é rodar supabase/sprint-3.sql
 * ANTES de publicar esta versão. Se isso não acontecer, a leitura
 * continua funcionando (colunas ausentes viram padrões e sessões vêm
 * vazias) e a escrita tenta de novo sem os campos novos, para trilha e
 * item não se perderem. Sessão não tem equivalente antigo: sem a
 * tabela, ela não salva e o erro orienta a rodar o script.
 */
function isMissingSprint3(error: { message: string } | null): boolean {
  if (!error) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes("weekly_goal_minutes") ||
    message.includes("material_url") ||
    message.includes("review_date") ||
    message.includes("study_sessions") ||
    message.includes("schema cache")
  );
}

function warnMissingSprint3() {
  console.warn(
    "Banco sem a Sprint 3: rode supabase/sprint-3.sql no SQL Editor do Supabase para meta semanal, materiais, revisões e sessões serem salvos.",
  );
}

/**
 * Compatibilidade com banco ainda sem a Sprint 4 (tabela notes e coluna
 * tags dos snippets). A ordem certa é rodar supabase/sprint-4.sql ANTES
 * de publicar esta versão. Sem o script, a leitura continua funcionando
 * (notas vêm vazias e snippets sem tags), snippet salva sem as tags e
 * nota não tem equivalente antigo: ela não salva e o erro orienta a
 * rodar o script, sem deixar nota fantasma na tela.
 */
function isMissingNotesTable(error: { message: string } | null): boolean {
  if (!error) return false;
  const message = error.message.toLowerCase();
  return (message.includes("notes") && message.includes("schema cache")) ||
    message.includes('relation "public.notes"') ||
    message.includes("could not find the table");
}

function isMissingSnippetTags(error: { message: string } | null): boolean {
  if (!error) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes("tags") &&
    (message.includes("snippets") || message.includes("column"))
  );
}

function warnMissingSprint4() {
  console.warn(
    "Banco sem a Sprint 4: rode supabase/sprint-4.sql no SQL Editor do Supabase para notas e tags de snippets serem salvos.",
  );
}

function missingNotesError(): Error {
  warnMissingSprint4();
  return new Error(
    "As notas ainda não estão ativadas no banco. Rode supabase/sprint-4.sql no SQL Editor do Supabase e tente de novo.",
  );
}

function withoutKeys<T extends Record<string, unknown>>(
  row: T,
  keys: string[],
): Record<string, unknown> {
  const copy = { ...row } as Record<string, unknown>;
  for (const key of keys) delete copy[key];
  return copy;
}

/** Carrega todos os dados do usuário logado e monta o estado do app. */
export async function fetchCloudState(
  preferredSpaceId = "",
): Promise<AppState> {
  const db = client();
  const [
    spaces,
    projects,
    tasks,
    plans,
    items,
    sessions,
    snippets,
    notes,
    preferences,
  ] = await Promise.all([
      db.from("spaces").select("*").order("created_at", { ascending: true }),
      db
        .from("projects")
        .select("*")
        .order("created_at", { ascending: false }),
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
      db
        .from("study_sessions")
        .select("*")
        .order("session_date", { ascending: false })
        .order("created_at", { ascending: false }),
      db
        .from("snippets")
        .select("*")
        .order("created_at", { ascending: false }),
      db
        .from("notes")
        .select("*")
        .order("pinned", { ascending: false })
        .order("updated_at", { ascending: false }),
      db.from("user_preferences").select("dashboard").maybeSingle(),
    ]);

  check(spaces.error, "carregar os espaços");
  check(projects.error, "carregar os projetos");
  check(tasks.error, "carregar as tarefas");
  check(plans.error, "carregar os planos de estudo");
  check(items.error, "carregar os itens de estudo");
  // Sem a tabela da Sprint 3, sessões simplesmente vêm vazias.
  if (sessions.error && !isMissingSprint3(sessions.error)) {
    check(sessions.error, "carregar as sessões de estudo");
  }
  check(snippets.error, "carregar os snippets");
  // Sem a tabela da Sprint 4, notas simplesmente vêm vazias.
  if (notes.error && !isMissingNotesTable(notes.error)) {
    check(notes.error, "carregar as notas");
  }
  // Sem a tabela da Sprint 5, o dashboard usa o layout padrão.
  if (preferences.error && !isMissingSprint5(preferences.error)) {
    check(preferences.error, "carregar as preferências do dashboard");
  }

  const itemsByPlan = new Map<string, StudyItem[]>();
  for (const row of (items.data ?? []) as StudyItemRow[]) {
    const list = itemsByPlan.get(row.plan_id) ?? [];
    list.push({
      id: row.id,
      title: row.title,
      status: row.status,
      materialUrl: normalizeMaterialUrl(row.material_url),
      reviewDate: normalizeDateISO(row.review_date),
    });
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
      weeklyGoalMinutes: normalizeWeeklyGoal(row.weekly_goal_minutes),
      items: itemsByPlan.get(row.id) ?? [],
      createdAt: row.created_at,
    })),
    sessions: sessions.error
      ? []
      : ((sessions.data ?? []) as StudySessionRow[])
          .map(sessionFromRow)
          .filter((session) => session.date && session.minutes > 0),
    snippets: ((snippets.data ?? []) as SnippetRow[]).map(snippetFromRow),
    notes: notes.error
      ? []
      : ((notes.data ?? []) as NoteRow[]).map(noteFromRow),
    selectedSpaceId,
    // Conta nova, ainda sem nenhum espaço e sem preferência salva,
    // começa com a Visão geral zerada. Quem já tinha espaços antes da
    // personalização mantém o layout completo.
    dashboardPrefs: normalizeDashboardPrefs(
      preferences.error ? null : preferences.data?.dashboard,
      { startEmpty: appSpaces.length === 0 },
    ),
  };
}

/* Escrita: uma função por ação da tela -------------------------------- */

export async function insertSpace(userId: string, space: Space) {
  const { error } = await client()
    .from("spaces")
    .insert(spaceToRow(userId, space));
  check(error, "salvar o espaço na nuvem");
}

/** Edição completa do espaço (nome, descrição, cor e símbolo). */
export async function updateSpace(space: Space) {
  const { error } = await client()
    .from("spaces")
    .update({
      name: space.name,
      description: space.description,
      color: space.color,
      symbol: space.symbol,
    })
    .eq("id", space.id);
  check(error, "salvar a edição do espaço na nuvem");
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

/** Edição completa do projeto/laboratório (todos os campos do formulário). */
export async function updateProject(project: Project) {
  const { error } = await client()
    .from("projects")
    .update({
      title: project.title,
      description: project.description,
      area: project.area,
      type: project.type,
      status: project.status,
      next_step: project.nextStep,
      stack: project.stack,
      link: normalizeExternalUrl(project.link),
    })
    .eq("id", project.id);
  check(error, "salvar a edição do projeto na nuvem");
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
  if (isMissingSprint2Column(error) || isMissingSprint5(error)) {
    warnMissingSprint5();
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
    recurrence: task.recurrence,
    completed_at: task.completedAt,
    priority: task.priority,
    due_date: task.dueDate || null,
    status: task.status,
  };
  const { error } = await db.from("tasks").update(fields).eq("id", task.id);
  if (isMissingSprint2Column(error) || isMissingSprint5(error)) {
    warnMissingSprint5();
    const legacy = { ...fields } as Record<string, unknown>;
    delete legacy.item_type;
    delete legacy.tags;
    delete legacy.sprint_week;
    delete legacy.recurrence;
    delete legacy.completed_at;
    const retry = await db.from("tasks").update(legacy).eq("id", task.id);
    check(retry.error, "atualizar o item na nuvem");
    return;
  }
  check(error, "atualizar o item na nuvem");
}

export async function updateTaskStatus(
  taskId: string,
  status: TaskStatus,
  completedAt: string | null = null,
) {
  const db = client();
  const { error } = await db
    .from("tasks")
    .update({ status, completed_at: completedAt })
    .eq("id", taskId);
  if (isMissingSprint5(error)) {
    warnMissingSprint5();
    const retry = await db
      .from("tasks")
      .update({ status })
      .eq("id", taskId);
    check(retry.error, "mover a tarefa no board");
    return;
  }
  check(error, "mover a tarefa no board");
}

/**
 * Salva as preferências do dashboard da conta (uma linha por usuário).
 * Sem a tabela da Sprint 5, apenas avisa no console: a escolha vale na
 * tela, mas não sincroniza até supabase/sprint-5.sql ser rodado.
 */
export async function saveDashboardPrefs(
  userId: string,
  prefs: DashboardPrefs,
) {
  const { error } = await client()
    .from("user_preferences")
    .upsert(
      { user_id: userId, dashboard: prefs },
      { onConflict: "user_id" },
    );
  if (isMissingSprint5(error)) {
    warnMissingSprint5();
    return;
  }
  check(error, "salvar as preferências do dashboard");
}

export async function deleteTask(taskId: string) {
  const { error } = await client().from("tasks").delete().eq("id", taskId);
  check(error, "excluir a tarefa na nuvem");
}

export async function insertPlan(userId: string, plan: StudyPlan) {
  const db = client();
  const { error } = await db
    .from("study_plans")
    .insert(planToRow(userId, plan));
  if (isMissingSprint3(error)) {
    warnMissingSprint3();
    const retry = await db
      .from("study_plans")
      .insert(withoutKeys(planToRow(userId, plan), ["weekly_goal_minutes"]));
    check(retry.error, "salvar o plano de estudo na nuvem");
    return;
  }
  check(error, "salvar o plano de estudo na nuvem");
}

/** Atualiza a meta semanal (minutos) de uma trilha; 0 = sem meta. */
export async function updatePlanGoal(planId: string, weeklyGoalMinutes: number) {
  const { error } = await client()
    .from("study_plans")
    .update({ weekly_goal_minutes: weeklyGoalMinutes })
    .eq("id", planId);
  if (isMissingSprint3(error)) {
    // Sem a coluna, não há onde salvar: avisa e mantém o app utilizável.
    warnMissingSprint3();
    return;
  }
  check(error, "atualizar a meta semanal da trilha");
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
  const db = client();
  const { error } = await db
    .from("study_items")
    .insert(itemToRow(userId, planId, item, sortOrder));
  if (isMissingSprint3(error)) {
    warnMissingSprint3();
    const retry = await db
      .from("study_items")
      .insert(
        withoutKeys(itemToRow(userId, planId, item, sortOrder), [
          "material_url",
          "review_date",
        ]),
      );
    check(retry.error, "salvar o item de estudo na nuvem");
    return;
  }
  check(error, "salvar o item de estudo na nuvem");
}

/**
 * Atualiza status, material e revisão de um item. Sem as colunas da
 * Sprint 3, salva só o status (o comportamento antigo).
 */
export async function updateStudyItem(item: StudyItem) {
  const db = client();
  const fields = {
    status: item.status,
    material_url: item.materialUrl || null,
    review_date: item.reviewDate || null,
  };
  const { error } = await db
    .from("study_items")
    .update(fields)
    .eq("id", item.id);
  if (isMissingSprint3(error)) {
    warnMissingSprint3();
    const retry = await db
      .from("study_items")
      .update({ status: item.status })
      .eq("id", item.id);
    check(retry.error, "atualizar o item de estudo");
    return;
  }
  check(error, "atualizar o item de estudo");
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

export async function insertStudySession(userId: string, session: StudySession) {
  const { error } = await client()
    .from("study_sessions")
    .insert(sessionToRow(userId, session));
  if (isMissingSprint3(error)) {
    warnMissingSprint3();
    throw new Error(
      "As sessões de estudo ainda não estão ativadas no banco. Rode supabase/sprint-3.sql no SQL Editor do Supabase e tente de novo.",
    );
  }
  check(error, "salvar a sessão de estudo na nuvem");
}

export async function deleteStudySession(sessionId: string) {
  const { error } = await client()
    .from("study_sessions")
    .delete()
    .eq("id", sessionId);
  if (isMissingSprint3(error)) {
    warnMissingSprint3();
    return;
  }
  check(error, "excluir a sessão de estudo na nuvem");
}

export async function deleteStudyItem(itemId: string) {
  const { error } = await client()
    .from("study_items")
    .delete()
    .eq("id", itemId);
  check(error, "excluir o item de estudo na nuvem");
}

export async function insertSnippet(userId: string, snippet: Snippet) {
  const db = client();
  const { error } = await db
    .from("snippets")
    .insert(snippetToRow(userId, snippet));
  if (isMissingSnippetTags(error)) {
    warnMissingSprint4();
    const retry = await db
      .from("snippets")
      .insert(withoutKeys(snippetToRow(userId, snippet), ["tags"]));
    check(retry.error, "salvar o snippet na nuvem");
    return;
  }
  check(error, "salvar o snippet na nuvem");
}

/** Atualiza todos os campos editáveis de um snippet (Sprint 4). */
export async function updateSnippet(snippet: Snippet) {
  const db = client();
  const fields = {
    title: snippet.title,
    language: snippet.language,
    code: snippet.code,
    note: snippet.note,
    tags: snippet.tags,
  };
  const { error } = await db
    .from("snippets")
    .update(fields)
    .eq("id", snippet.id);
  if (isMissingSnippetTags(error)) {
    warnMissingSprint4();
    const retry = await db
      .from("snippets")
      .update(withoutKeys(fields, ["tags"]))
      .eq("id", snippet.id);
    check(retry.error, "atualizar o snippet na nuvem");
    return;
  }
  check(error, "atualizar o snippet na nuvem");
}

export async function insertNote(userId: string, note: Note) {
  const { error } = await client()
    .from("notes")
    .insert(noteToRow(userId, note));
  if (isMissingNotesTable(error)) throw missingNotesError();
  check(error, "salvar a nota na nuvem");
}

/** Atualiza todos os campos editáveis de uma nota, inclusive fixada. */
export async function updateNote(note: Note) {
  const { error } = await client()
    .from("notes")
    .update({
      title: note.title,
      content: note.content,
      tags: note.tags,
      link: note.link || null,
      pinned: note.pinned,
      updated_at: note.updatedAt,
    })
    .eq("id", note.id);
  if (isMissingNotesTable(error)) throw missingNotesError();
  check(error, "atualizar a nota na nuvem");
}

export async function deleteNote(noteId: string) {
  const { error } = await client().from("notes").delete().eq("id", noteId);
  if (isMissingNotesTable(error)) {
    warnMissingSprint4();
    return;
  }
  check(error, "excluir a nota na nuvem");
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
  const itemIds = new Map<string, string>();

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
    if (isMissingSprint3(error)) {
      warnMissingSprint3();
      const legacy = plans.map((row) =>
        withoutKeys(row, ["weekly_goal_minutes"]),
      );
      const retry = await db.from("study_plans").insert(legacy);
      check(retry.error, "importar os planos de estudo");
    } else {
      check(error, "importar os planos de estudo");
    }
  }

  const items = local.plans.flatMap((plan) => {
    const newPlanId = planIds.get(plan.id);
    if (!newPlanId) return [];
    return plan.items.map((item, index) => {
      const id = crypto.randomUUID();
      itemIds.set(item.id, id);
      return itemToRow(userId, newPlanId, { ...item, id }, index);
    });
  });
  if (items.length > 0) {
    const { error } = await db.from("study_items").insert(items);
    if (isMissingSprint3(error)) {
      warnMissingSprint3();
      const legacy = items.map((row) =>
        withoutKeys(row, ["material_url", "review_date"]),
      );
      const retry = await db.from("study_items").insert(legacy);
      check(retry.error, "importar os itens de estudo");
    } else {
      check(error, "importar os itens de estudo");
    }
  }

  const sessions = local.sessions
    .filter((session) => planIds.has(session.planId))
    .map((session) =>
      sessionToRow(userId, {
        ...session,
        id: crypto.randomUUID(),
        planId: planIds.get(session.planId) as string,
        itemId: itemIds.get(session.itemId) ?? "",
      }),
    );
  if (sessions.length > 0) {
    const { error } = await db.from("study_sessions").insert(sessions);
    if (isMissingSprint3(error)) {
      // Sem a tabela, o resto da importação já entrou; as sessões ficam
      // só na cópia local até o script da Sprint 3 ser rodado.
      warnMissingSprint3();
    } else {
      check(error, "importar as sessões de estudo");
    }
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
    if (isMissingSprint2Column(error) || isMissingSprint5(error)) {
      warnMissingSprint5();
      const legacyTasks = tasks.map((row) => {
        const copy = { ...row } as Record<string, unknown>;
        delete copy.item_type;
        delete copy.tags;
        delete copy.sprint_week;
        delete copy.recurrence;
        delete copy.completed_at;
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
    if (isMissingSnippetTags(error)) {
      warnMissingSprint4();
      const legacy = snippets.map((row) => withoutKeys(row, ["tags"]));
      const retry = await db.from("snippets").insert(legacy);
      check(retry.error, "importar os snippets");
    } else {
      check(error, "importar os snippets");
    }
  }

  const notes = local.notes
    .filter((note) => spaceIds.has(note.spaceId))
    .map((note) =>
      noteToRow(userId, {
        ...note,
        id: crypto.randomUUID(),
        spaceId: spaceIds.get(note.spaceId) as string,
      }),
    );
  if (notes.length > 0) {
    const { error } = await db.from("notes").insert(notes);
    if (isMissingNotesTable(error)) {
      // Sem a tabela, o resto da importação já entrou; as notas ficam
      // só na cópia local até o script da Sprint 4 ser rodado.
      warnMissingSprint4();
    } else {
      check(error, "importar as notas");
    }
  }

  // Preferência do dashboard escolhida no modo local acompanha a conta.
  await saveDashboardPrefs(userId, normalizeDashboardPrefs(local.dashboardPrefs));
}
