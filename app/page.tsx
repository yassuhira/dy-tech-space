"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import AuthPanel from "@/components/AuthPanel";
import * as cloud from "@/lib/cloud";
import { emptyState } from "@/lib/empty-state";
import { isCloudConfigured, supabase } from "@/lib/supabase";
import {
  TASK_ITEM_TYPES,
  carryOverOpenTasks,
  currentSprintWeek,
  isTaskItemType,
  nextSprintWeek,
  normalizeSprintWeek,
  normalizeTags,
  parseTags,
  sprintLabel,
  sprintRelativeLabel,
  todayISO,
} from "@/lib/work-items";
import type {
  AppState,
  Project,
  ProjectStatus,
  ProjectType,
  Snippet,
  StudyItemStatus,
  StudyPlan,
  Task,
  TaskItemType,
  TaskPriority,
  TaskStatus,
} from "@/lib/types";

const STORAGE_KEY = "dy-tech-space-v1";
const COLOR_PRESETS = ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#fb7185", "#f97316"];
const COLUMNS: { status: TaskStatus; title: string; hint: string }[] = [
  { status: "todo", title: "A fazer", hint: "Próximos passos" },
  { status: "doing", title: "Fazendo", hint: "Em andamento agora" },
  { status: "done", title: "Concluído", hint: "Entregas finalizadas" },
];
const STATUS_ORDER: TaskStatus[] = ["todo", "doing", "done"];
const ITEM_TYPE_LABEL: Record<TaskItemType, string> = {
  tarefa: "Tarefa",
  bug: "Bug",
  ideia: "Ideia",
  meta: "Meta",
  estudo: "Estudo",
  pessoal: "Pessoal",
};
const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "A fazer",
  doing: "Fazendo",
  done: "Concluído",
};
const PRIORITY_LABEL: Record<TaskPriority, string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
};
const PROJECT_TYPE_LABEL: Record<ProjectType, string> = {
  projeto: "Projeto",
  laboratorio: "Laboratório",
};
const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  ideia: "Ideia",
  em_andamento: "Em andamento",
  pausado: "Pausado",
  concluido: "Concluído",
};
const STUDY_STATUS_LABEL: Record<StudyItemStatus, string> = {
  a_fazer: "A fazer",
  estudando: "Estudando",
  concluido: "Concluído",
};

type View =
  | "dashboard"
  | "backlog"
  | "projects"
  | "board"
  | "plans"
  | "snippets";

const VIEW_TABS: { view: View; label: string }[] = [
  { view: "dashboard", label: "Visão geral" },
  { view: "backlog", label: "Backlog" },
  { view: "projects", label: "Projetos" },
  { view: "board", label: "Board" },
  { view: "plans", label: "Estudos" },
  { view: "snippets", label: "Snippets" },
];

function uid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  // Reserva para navegadores antigos: monta um uuid v4 manualmente, pois
  // o banco na nuvem só aceita ids nesse formato.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

const IMPORTED_KEY_PREFIX = "dy-tech-space-imported-";

function formatDueDate(value: string) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

function planProgress(plan: StudyPlan) {
  if (plan.items.length === 0) return 0;
  const done = plan.items.filter((item) => item.status === "concluido").length;
  return Math.round((done / plan.items.length) * 100);
}

function linkHref(link: string) {
  const trimmed = link.trim();
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/* ------------------------------------------------------------------ */
/* Migração do estado salvo                                            */
/*                                                                     */
/* A Sprint 0 salvava { spaces, tasks, plans, selectedSpaceId } na     */
/* mesma chave, com itens de estudo { done: boolean } e tarefas sem    */
/* projeto. A leitura abaixo aceita esse formato antigo e o novo,      */
/* preenchendo os campos novos com padrões seguros e preservando tudo  */
/* o que já existe salvo — inclusive espaços antigos de exemplo, que   */
/* podem ter sido editados. Nada novo é criado na migração: campos     */
/* ausentes viram listas vazias, e um estado sem espaços (instalação   */
/* nova ou último espaço excluído) continua vazio.                     */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function normalizeState(raw: unknown): AppState | null {
  if (!isRecord(raw) || !Array.isArray(raw.spaces)) return null;

  const spaces = raw.spaces
    .filter(isRecord)
    .filter((space) => asString(space.id) && asString(space.name))
    .map((space) => ({
      id: asString(space.id),
      name: asString(space.name),
      description: asString(space.description, "Espaço personalizado."),
      color: asString(space.color, COLOR_PRESETS[0]),
      symbol: asString(space.symbol, "DY").slice(0, 2).toUpperCase(),
      createdAt: asString(space.createdAt, new Date(0).toISOString()),
    }));
  const spaceIds = new Set(spaces.map((space) => space.id));
  const fallbackSpaceId = spaces[0]?.id ?? "";

  const projectStatuses = Object.keys(PROJECT_STATUS_LABEL);
  const projects: Project[] = Array.isArray(raw.projects)
    ? raw.projects
        .filter(isRecord)
        .filter(
          (project) =>
            asString(project.id) &&
            asString(project.title) &&
            spaceIds.has(asString(project.spaceId)),
        )
        .map((project) => ({
          id: asString(project.id),
          spaceId: asString(project.spaceId),
          title: asString(project.title),
          description: asString(project.description),
          area: asString(project.area, "Geral"),
          type: project.type === "laboratorio" ? "laboratorio" : "projeto",
          status: projectStatuses.includes(asString(project.status))
            ? (project.status as ProjectStatus)
            : "ideia",
          nextStep: asString(project.nextStep),
          stack: asString(project.stack),
          link: asString(project.link),
          createdAt: asString(project.createdAt, new Date(0).toISOString()),
        }))
    : [];
  const projectById = new Map(projects.map((project) => [project.id, project]));

  const tasks: Task[] = (Array.isArray(raw.tasks) ? raw.tasks : [])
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
        id: asString(task.id),
        spaceId,
        projectId: linked && linked.spaceId === spaceId ? linked.id : "",
        title: asString(task.title),
        // Sprint 2: itens antigos não têm estes campos e ganham padrões.
        itemType: isTaskItemType(task.itemType) ? task.itemType : "tarefa",
        tags: normalizeTags(task.tags),
        sprintWeek: normalizeSprintWeek(task.sprintWeek),
        priority: (["baixa", "media", "alta"].includes(asString(task.priority))
          ? task.priority
          : "media") as TaskPriority,
        dueDate: asString(task.dueDate),
        status: (STATUS_ORDER.includes(task.status as TaskStatus)
          ? task.status
          : "todo") as TaskStatus,
        createdAt: asString(task.createdAt, new Date(0).toISOString()),
      };
    });

  const studyStatuses = Object.keys(STUDY_STATUS_LABEL);
  const plans: StudyPlan[] = (Array.isArray(raw.plans) ? raw.plans : [])
    .filter(isRecord)
    .filter(
      (plan) =>
        asString(plan.id) &&
        asString(plan.title) &&
        spaceIds.has(asString(plan.spaceId)),
    )
    .map((plan) => ({
      id: asString(plan.id),
      spaceId: asString(plan.spaceId),
      title: asString(plan.title),
      description: asString(plan.description),
      area: asString(plan.area, "Geral"),
      createdAt: asString(plan.createdAt, new Date(0).toISOString()),
      items: (Array.isArray(plan.items) ? plan.items : [])
        .filter(isRecord)
        .filter((item) => asString(item.id) && asString(item.title))
        .map((item) => ({
          id: asString(item.id),
          title: asString(item.title),
          status: (studyStatuses.includes(asString(item.status))
            ? item.status
            : item.done === true
              ? "concluido"
              : "a_fazer") as StudyItemStatus,
        })),
    }));

  const snippets: Snippet[] = Array.isArray(raw.snippets)
    ? raw.snippets
        .filter(isRecord)
        .filter(
          (snippet) =>
            asString(snippet.id) &&
            asString(snippet.title) &&
            spaceIds.has(asString(snippet.spaceId)),
        )
        .map((snippet) => ({
          id: asString(snippet.id),
          spaceId: asString(snippet.spaceId),
          title: asString(snippet.title),
          language: asString(snippet.language, "texto"),
          code: asString(snippet.code),
          note: asString(snippet.note),
          createdAt: asString(snippet.createdAt, new Date(0).toISOString()),
        }))
    : [];

  const selectedSpaceId = spaceIds.has(asString(raw.selectedSpaceId))
    ? asString(raw.selectedSpaceId)
    : fallbackSpaceId;

  return { spaces, projects, tasks, plans, snippets, selectedSpaceId };
}

export default function HomePage() {
  const [state, setState] = useState<AppState>(emptyState);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>("dashboard");
  const [showSpaceForm, setShowSpaceForm] = useState(false);

  // Modo nuvem (Supabase configurado) x modo local (sem configuração).
  const cloudMode = isCloudConfigured;
  const [user, setUser] = useState<{ id: string; email: string } | null>(
    null,
  );
  const [cloudError, setCloudError] = useState("");
  const [importCandidate, setImportCandidate] = useState<AppState | null>(
    null,
  );
  const [importing, setImporting] = useState(false);

  const [spaceName, setSpaceName] = useState("");
  const [spaceDescription, setSpaceDescription] = useState("");
  const [spaceColor, setSpaceColor] = useState(COLOR_PRESETS[0]);
  const [spaceSymbol, setSpaceSymbol] = useState("");

  const [projectTitle, setProjectTitle] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [projectArea, setProjectArea] = useState("");
  const [projectType, setProjectType] = useState<ProjectType>("projeto");
  const [projectStatus, setProjectStatus] = useState<ProjectStatus>("ideia");
  const [projectNextStep, setProjectNextStep] = useState("");
  const [projectStack, setProjectStack] = useState("");
  const [projectLink, setProjectLink] = useState("");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskItemType, setTaskItemType] = useState<TaskItemType>("tarefa");
  const [taskTags, setTaskTags] = useState("");
  // "" = sem sprint; senão, a segunda-feira da semana escolhida.
  const [taskSprintWeek, setTaskSprintWeek] = useState("");
  // Data livre opcional: qualquer dia da semana desejada (vale a segunda).
  const [taskSprintDate, setTaskSprintDate] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("media");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [taskProjectId, setTaskProjectId] = useState("");
  const [taskStatus, setTaskStatus] = useState<TaskStatus>("todo");
  const [editingTaskId, setEditingTaskId] = useState("");

  const [backlogSearch, setBacklogSearch] = useState("");
  const [backlogStatus, setBacklogStatus] = useState<"all" | TaskStatus>("all");
  const [backlogType, setBacklogType] = useState<"all" | TaskItemType>("all");
  const [backlogPriority, setBacklogPriority] = useState<
    "all" | TaskPriority
  >("all");
  const [backlogTag, setBacklogTag] = useState("all");
  const [backlogSprint, setBacklogSprint] = useState<
    "all" | "current" | "next" | "none"
  >("all");

  const [planTitle, setPlanTitle] = useState("");
  const [planDescription, setPlanDescription] = useState("");
  const [planArea, setPlanArea] = useState("");
  const [itemDrafts, setItemDrafts] = useState<Record<string, string>>({});

  const [snippetTitle, setSnippetTitle] = useState("");
  const [snippetLanguage, setSnippetLanguage] = useState("");
  const [snippetCode, setSnippetCode] = useState("");
  const [snippetNote, setSnippetNote] = useState("");
  const [snippetSearch, setSnippetSearch] = useState("");
  const [copiedSnippetId, setCopiedSnippetId] = useState("");

  // Carrega o estado apenas no cliente, evitando divergência de hidratação.
  // Sem Supabase configurado, lê do navegador (modo local). Com Supabase,
  // acompanha a sessão: sem login mostra a tela de entrada; com login,
  // carrega os dados da conta e oferece importar os dados locais antigos
  // se a conta ainda estiver vazia.
  useEffect(() => {
    if (!cloudMode || !supabase) {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const migrated = normalizeState(JSON.parse(saved));
          if (migrated) {
            // Itens abertos de semanas passadas entram na sprint atual;
            // o efeito de salvamento local grava o ajuste em seguida.
            setState({
              ...migrated,
              tasks: carryOverOpenTasks(migrated.tasks).tasks,
            });
          }
        }
      } catch {
        // Se o armazenamento estiver indisponível ou corrompido, começa vazio.
      } finally {
        setLoaded(true);
      }
      return;
    }

    let active = true;

    async function loadForUser(userId: string) {
      try {
        const cloudState = await cloud.fetchCloudState();
        if (!active) return;
        // Itens abertos de semanas passadas entram sozinhos na sprint
        // atual e a mudança é gravada de volta na nuvem.
        const carryOver = carryOverOpenTasks(cloudState.tasks);
        setState({ ...cloudState, tasks: carryOver.tasks });
        if (carryOver.moved.length > 0) {
          void Promise.allSettled(
            carryOver.moved.map((task) => cloud.updateTask(task)),
          );
        }
        setCloudError("");
        const alreadyImported = window.localStorage.getItem(
          `${IMPORTED_KEY_PREFIX}${userId}`,
        );
        if (!alreadyImported && cloudState.spaces.length === 0) {
          const saved = window.localStorage.getItem(STORAGE_KEY);
          const local = saved ? normalizeState(JSON.parse(saved)) : null;
          if (local && local.spaces.length > 0) {
            setImportCandidate(local);
          }
        }
      } catch (err) {
        if (active) {
          setCloudError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar seus dados da nuvem.",
          );
        }
      } finally {
        if (active) setLoaded(true);
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      const sessionUser = data.session?.user;
      if (sessionUser) {
        setUser({ id: sessionUser.id, email: sessionUser.email ?? "" });
        void loadForUser(sessionUser.id);
      } else if (active) {
        setLoaded(true);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const sessionUser = session?.user;
      if (sessionUser) {
        setUser({ id: sessionUser.id, email: sessionUser.email ?? "" });
        if (event === "SIGNED_IN") {
          setLoaded(false);
          void loadForUser(sessionUser.id);
        }
      } else {
        setUser(null);
        setState(emptyState);
        setImportCandidate(null);
        setView("dashboard");
        setLoaded(true);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
    // cloudMode é fixo durante a vida da página (vem das variáveis de ambiente).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // No modo local, cada mudança é salva no navegador. No modo nuvem, quem
  // salva é a sincronização de cada ação (syncCloud), direto no banco.
  useEffect(() => {
    if (!loaded || cloudMode) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // O app segue utilizável mesmo sem permissão de armazenamento local.
    }
  }, [loaded, state, cloudMode]);

  /**
   * Envia uma alteração para a nuvem depois de ela já aparecer na tela
   * (otimista). Se a gravação falhar, mostra o erro e recarrega os dados
   * do banco para a tela voltar a refletir o que está salvo de verdade.
   */
  function syncCloud(action: (userId: string) => Promise<void>) {
    if (!cloudMode || !user) return;
    const userId = user.id;
    action(userId).catch(async (err) => {
      setCloudError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar na nuvem. Verifique sua conexão.",
      );
      try {
        setState(await cloud.fetchCloudState(state.selectedSpaceId));
      } catch {
        // Sem conexão para recarregar: mantém a tela e o aviso de erro.
      }
    });
  }

  async function signOut() {
    await supabase?.auth.signOut();
  }

  async function importLocalData() {
    if (!user || !importCandidate || importing) return;
    setImporting(true);
    setCloudError("");
    try {
      await cloud.importLocalState(user.id, importCandidate);
      window.localStorage.setItem(`${IMPORTED_KEY_PREFIX}${user.id}`, "1");
      setImportCandidate(null);
      setState(await cloud.fetchCloudState());
    } catch (err) {
      setCloudError(
        err instanceof Error
          ? err.message
          : "Não foi possível importar os dados deste navegador.",
      );
      try {
        setState(await cloud.fetchCloudState(state.selectedSpaceId));
      } catch {
        // Mantém a tela atual; o botão de importar continua disponível.
      }
    } finally {
      setImporting(false);
    }
  }

  function dismissImport() {
    if (user) {
      window.localStorage.setItem(`${IMPORTED_KEY_PREFIX}${user.id}`, "1");
    }
    setImportCandidate(null);
  }

  const selectedSpace =
    state.spaces.find((space) => space.id === state.selectedSpaceId) ??
    state.spaces[0];

  const spaceProjects = useMemo(
    () => state.projects.filter((project) => project.spaceId === selectedSpace?.id),
    [selectedSpace?.id, state.projects],
  );
  const spaceTasks = useMemo(
    () => state.tasks.filter((task) => task.spaceId === selectedSpace?.id),
    [selectedSpace?.id, state.tasks],
  );
  const spacePlans = useMemo(
    () => state.plans.filter((plan) => plan.spaceId === selectedSpace?.id),
    [selectedSpace?.id, state.plans],
  );
  const spaceSnippets = useMemo(() => {
    const term = snippetSearch.trim().toLowerCase();
    return state.snippets.filter((snippet) => {
      if (snippet.spaceId !== selectedSpace?.id) return false;
      if (!term) return true;
      return [snippet.title, snippet.language, snippet.code, snippet.note]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [selectedSpace?.id, snippetSearch, state.snippets]);

  // Sprint 2: semana atual/próxima e derivados do backlog do espaço.
  const thisSprintWeek = currentSprintWeek();
  const upcomingSprintWeek = nextSprintWeek();
  const today = todayISO();
  const isOverdue = (task: Task) =>
    task.status !== "done" && Boolean(task.dueDate) && task.dueDate < today;

  const spaceTags = useMemo(
    () =>
      [...new Set(spaceTasks.flatMap((task) => task.tags))].sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
      ),
    [spaceTasks],
  );

  const backlogTasks = useMemo(() => {
    const term = backlogSearch.trim().toLowerCase();
    const priorityWeight = { alta: 0, media: 1, baixa: 2 };
    return spaceTasks
      .filter((task) => {
        if (backlogStatus !== "all" && task.status !== backlogStatus) {
          return false;
        }
        if (backlogType !== "all" && task.itemType !== backlogType) {
          return false;
        }
        if (backlogPriority !== "all" && task.priority !== backlogPriority) {
          return false;
        }
        if (backlogTag !== "all" && !task.tags.includes(backlogTag)) {
          return false;
        }
        if (backlogSprint === "current" && task.sprintWeek !== thisSprintWeek) {
          return false;
        }
        if (backlogSprint === "next" && task.sprintWeek !== upcomingSprintWeek) {
          return false;
        }
        if (backlogSprint === "none" && task.sprintWeek !== null) {
          return false;
        }
        if (!term) return true;
        const project = spaceProjects.find(
          (item) => item.id === task.projectId,
        );
        return [
          task.title,
          ITEM_TYPE_LABEL[task.itemType],
          task.tags.join(" "),
          project?.title ?? "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(term);
      })
      .sort((a, b) => {
        // Concluídos por último; depois atrasados, prazo, prioridade e
        // mais recentes primeiro como desempate.
        const doneWeight = (task: Task) => (task.status === "done" ? 1 : 0);
        if (doneWeight(a) !== doneWeight(b)) return doneWeight(a) - doneWeight(b);
        const overdueWeight = (task: Task) => (isOverdue(task) ? 0 : 1);
        if (overdueWeight(a) !== overdueWeight(b)) {
          return overdueWeight(a) - overdueWeight(b);
        }
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          return a.dueDate.localeCompare(b.dueDate);
        }
        if (Boolean(a.dueDate) !== Boolean(b.dueDate)) {
          return a.dueDate ? -1 : 1;
        }
        if (priorityWeight[a.priority] !== priorityWeight[b.priority]) {
          return priorityWeight[a.priority] - priorityWeight[b.priority];
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
    // isOverdue/thisSprintWeek derivam da data de hoje a cada renderização.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    backlogPriority,
    backlogSearch,
    backlogSprint,
    backlogStatus,
    backlogTag,
    backlogType,
    spaceProjects,
    spaceTasks,
  ]);

  const currentSprintOpen = spaceTasks.filter(
    (task) => task.sprintWeek === thisSprintWeek && task.status !== "done",
  );
  const currentSprintDone = spaceTasks.filter(
    (task) => task.sprintWeek === thisSprintWeek && task.status === "done",
  );
  const overdueTasks = spaceTasks.filter(isOverdue);
  const noSprintOpen = spaceTasks.filter(
    (task) => task.sprintWeek === null && task.status !== "done",
  );

  const openTasks = state.tasks.filter((task) => task.status !== "done");
  const doneTasks = state.tasks.filter((task) => task.status === "done");
  const activeProjects = state.projects.filter(
    (project) => project.status === "em_andamento",
  );
  const labCount = state.projects.filter(
    (project) => project.type === "laboratorio",
  ).length;
  const totalStudyItems = state.plans.reduce(
    (total, plan) => total + plan.items.length,
    0,
  );
  const doneStudyItems = state.plans.reduce(
    (total, plan) =>
      total + plan.items.filter((item) => item.status === "concluido").length,
    0,
  );
  const studyProgress =
    totalStudyItems === 0
      ? 0
      : Math.round((doneStudyItems / totalStudyItems) * 100);

  const upcomingTasks = useMemo(
    () =>
      [...openTasks]
        .sort((a, b) => {
          if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
          if (a.dueDate) return -1;
          if (b.dueDate) return 1;
          const priorityWeight = { alta: 0, media: 1, baixa: 2 };
          return priorityWeight[a.priority] - priorityWeight[b.priority];
        })
        .slice(0, 5),
    // openTasks é derivado do estado a cada renderização.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.tasks],
  );

  function projectTaskCounts(projectId: string) {
    const linked = state.tasks.filter((task) => task.projectId === projectId);
    return {
      total: linked.length,
      open: linked.filter((task) => task.status !== "done").length,
    };
  }

  function resetTaskForm() {
    setTaskTitle("");
    setTaskItemType("tarefa");
    setTaskTags("");
    setTaskSprintWeek("");
    setTaskSprintDate("");
    setTaskPriority("media");
    setTaskDueDate("");
    setTaskProjectId("");
    setTaskStatus("todo");
    setEditingTaskId("");
  }

  function selectSpace(spaceId: string) {
    resetTaskForm();
    setBacklogSearch("");
    setBacklogTag("all");
    setSnippetSearch("");
    setState((current) => ({ ...current, selectedSpaceId: spaceId }));
  }

  function createSpace(event: FormEvent) {
    event.preventDefault();
    const name = spaceName.trim();
    if (!name) return;

    const fallbackSymbol = name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
    const space = {
      id: uid(),
      name,
      description: spaceDescription.trim() || "Espaço personalizado.",
      color: spaceColor,
      symbol: (spaceSymbol.trim() || fallbackSymbol).slice(0, 2).toUpperCase(),
      createdAt: new Date().toISOString(),
    };

    setState((current) => ({
      ...current,
      spaces: [...current.spaces, space],
      selectedSpaceId: space.id,
    }));
    syncCloud((userId) => cloud.insertSpace(userId, space));
    setSpaceName("");
    setSpaceDescription("");
    setSpaceSymbol("");
    setSpaceColor(COLOR_PRESETS[0]);
    setShowSpaceForm(false);
    setView("dashboard");
  }

  function deleteSpace(spaceId: string) {
    const space = state.spaces.find((item) => item.id === spaceId);
    if (!space) return;
    const isLastSpace = state.spaces.length === 1;
    const where = cloudMode ? "da sua conta na nuvem" : "deste navegador";
    const confirmed = window.confirm(
      isLastSpace
        ? `Excluir o espaço "${space.name}"? Ele é o único espaço: projetos, tarefas, planos e snippets dele serão apagados ${where} e o DY Tech Space voltará à tela inicial vazia.`
        : `Excluir o espaço "${space.name}"? Projetos, tarefas, planos e snippets dele também serão apagados ${where}.`,
    );
    if (!confirmed) return;

    setTaskProjectId("");
    setSnippetSearch("");
    setShowSpaceForm(false);
    if (isLastSpace) setView("dashboard");
    setState((current) => {
      const spaces = current.spaces.filter((item) => item.id !== spaceId);
      return {
        spaces,
        projects: current.projects.filter((project) => project.spaceId !== spaceId),
        tasks: current.tasks.filter((task) => task.spaceId !== spaceId),
        plans: current.plans.filter((plan) => plan.spaceId !== spaceId),
        snippets: current.snippets.filter((snippet) => snippet.spaceId !== spaceId),
        selectedSpaceId:
          current.selectedSpaceId === spaceId
            ? (spaces[0]?.id ?? "")
            : current.selectedSpaceId,
      };
    });
    syncCloud(() => cloud.deleteSpace(spaceId));
  }

  function resetLocalData() {
    const confirmed = window.confirm(
      "Apagar os dados locais e recomeçar? Isso apaga todos os espaços, projetos, tarefas, planos de estudo e snippets salvos neste navegador, sem volta, e o DY Tech Space volta à tela inicial vazia.",
    );
    if (!confirmed) return;

    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Mesmo sem acesso ao armazenamento, o estado em memória é zerado abaixo
      // e o efeito de salvamento grava o estado vazio em seguida.
    }
    setState(emptyState);
    setView("dashboard");
    setShowSpaceForm(false);
    setSpaceName("");
    setSpaceDescription("");
    setSpaceSymbol("");
    setSpaceColor(COLOR_PRESETS[0]);
    setTaskProjectId("");
    setSnippetSearch("");
    setItemDrafts({});
  }

  function createProject(event: FormEvent) {
    event.preventDefault();
    const title = projectTitle.trim();
    if (!title || !selectedSpace) return;

    const project: Project = {
      id: uid(),
      spaceId: selectedSpace.id,
      title,
      description: projectDescription.trim(),
      area: projectArea.trim() || "Geral",
      type: projectType,
      status: projectStatus,
      nextStep: projectNextStep.trim(),
      stack: projectStack.trim(),
      link: projectLink.trim(),
      createdAt: new Date().toISOString(),
    };
    setState((current) => ({
      ...current,
      projects: [project, ...current.projects],
    }));
    syncCloud((userId) => cloud.insertProject(userId, project));
    setProjectTitle("");
    setProjectDescription("");
    setProjectArea("");
    setProjectType("projeto");
    setProjectStatus("ideia");
    setProjectNextStep("");
    setProjectStack("");
    setProjectLink("");
  }

  function changeProjectStatus(projectId: string, status: ProjectStatus) {
    setState((current) => ({
      ...current,
      projects: current.projects.map((project) =>
        project.id === projectId ? { ...project, status } : project,
      ),
    }));
    syncCloud(() => cloud.updateProjectStatus(projectId, status));
  }

  function deleteProject(project: Project) {
    const confirmed = window.confirm(
      `Excluir "${project.title}"? As tarefas vinculadas continuam no board, apenas sem projeto.`,
    );
    if (!confirmed) return;
    setState((current) => ({
      ...current,
      projects: current.projects.filter((item) => item.id !== project.id),
      tasks: current.tasks.map((task) =>
        task.projectId === project.id ? { ...task, projectId: "" } : task,
      ),
    }));
    if (taskProjectId === project.id) setTaskProjectId("");
    syncCloud(() => cloud.deleteProject(project.id));
  }

  /**
   * Cria um item novo ou salva a edição do item aberto no formulário.
   * O mesmo formulário serve ao backlog e ao board; o item é o mesmo nos
   * dois lugares, só muda a forma de enxergar (lista x colunas).
   */
  function saveTask(event: FormEvent) {
    event.preventDefault();
    const title = taskTitle.trim();
    if (!title || !selectedSpace) return;

    const linkedProject = spaceProjects.some(
      (project) => project.id === taskProjectId,
    )
      ? taskProjectId
      : "";
    const sprintWeek = taskSprintDate
      ? normalizeSprintWeek(taskSprintDate)
      : normalizeSprintWeek(taskSprintWeek);
    const fields = {
      projectId: linkedProject,
      title,
      itemType: taskItemType,
      tags: parseTags(taskTags),
      sprintWeek,
      priority: taskPriority,
      dueDate: taskDueDate,
      status: taskStatus,
    };

    if (editingTaskId) {
      const existing = state.tasks.find((task) => task.id === editingTaskId);
      if (!existing) {
        resetTaskForm();
        return;
      }
      const updated: Task = { ...existing, ...fields };
      setState((current) => ({
        ...current,
        tasks: current.tasks.map((task) =>
          task.id === updated.id ? updated : task,
        ),
      }));
      syncCloud(() => cloud.updateTask(updated));
    } else {
      const task: Task = {
        id: uid(),
        spaceId: selectedSpace.id,
        createdAt: new Date().toISOString(),
        ...fields,
      };
      setState((current) => ({ ...current, tasks: [task, ...current.tasks] }));
      syncCloud((userId) => cloud.insertTask(userId, task));
    }
    resetTaskForm();
  }

  function startEditTask(task: Task) {
    setEditingTaskId(task.id);
    setTaskTitle(task.title);
    setTaskItemType(task.itemType);
    setTaskTags(task.tags.join(", "));
    setTaskSprintWeek(task.sprintWeek ?? "");
    setTaskSprintDate("");
    setTaskPriority(task.priority);
    setTaskDueDate(task.dueDate);
    setTaskProjectId(task.projectId);
    setTaskStatus(task.status);
    setView("backlog");
  }

  function changeTaskStatus(task: Task, status: TaskStatus) {
    setState((current) => ({
      ...current,
      tasks: current.tasks.map((item) =>
        item.id === task.id ? { ...item, status } : item,
      ),
    }));
    syncCloud(() => cloud.updateTaskStatus(task.id, status));
  }

  function moveTask(task: Task, direction: -1 | 1) {
    const currentIndex = STATUS_ORDER.indexOf(task.status);
    const nextStatus = STATUS_ORDER[currentIndex + direction];
    if (!nextStatus) return;
    setState((current) => ({
      ...current,
      tasks: current.tasks.map((item) =>
        item.id === task.id ? { ...item, status: nextStatus } : item,
      ),
    }));
    syncCloud(() => cloud.updateTaskStatus(task.id, nextStatus));
  }

  function deleteTask(taskId: string) {
    if (editingTaskId === taskId) resetTaskForm();
    setState((current) => ({
      ...current,
      tasks: current.tasks.filter((task) => task.id !== taskId),
    }));
    syncCloud(() => cloud.deleteTask(taskId));
  }

  function createPlan(event: FormEvent) {
    event.preventDefault();
    const title = planTitle.trim();
    if (!title || !selectedSpace) return;

    const plan: StudyPlan = {
      id: uid(),
      spaceId: selectedSpace.id,
      title,
      description: planDescription.trim(),
      area: planArea.trim() || "Geral",
      items: [],
      createdAt: new Date().toISOString(),
    };
    setState((current) => ({ ...current, plans: [plan, ...current.plans] }));
    syncCloud((userId) => cloud.insertPlan(userId, plan));
    setPlanTitle("");
    setPlanDescription("");
    setPlanArea("");
  }

  function addPlanItem(event: FormEvent, planId: string) {
    event.preventDefault();
    const title = (itemDrafts[planId] ?? "").trim();
    if (!title) return;

    const item = { id: uid(), title, status: "a_fazer" as StudyItemStatus };
    const sortOrder =
      state.plans.find((plan) => plan.id === planId)?.items.length ?? 0;
    setState((current) => ({
      ...current,
      plans: current.plans.map((plan) =>
        plan.id === planId
          ? { ...plan, items: [...plan.items, item] }
          : plan,
      ),
    }));
    setItemDrafts((current) => ({ ...current, [planId]: "" }));
    syncCloud((userId) => cloud.insertStudyItem(userId, planId, item, sortOrder));
  }

  function changePlanItemStatus(
    planId: string,
    itemId: string,
    status: StudyItemStatus,
  ) {
    setState((current) => ({
      ...current,
      plans: current.plans.map((plan) =>
        plan.id === planId
          ? {
              ...plan,
              items: plan.items.map((item) =>
                item.id === itemId ? { ...item, status } : item,
              ),
            }
          : plan,
      ),
    }));
    syncCloud(() => cloud.updateStudyItemStatus(itemId, status));
  }

  function deletePlanItem(planId: string, itemId: string) {
    setState((current) => ({
      ...current,
      plans: current.plans.map((plan) =>
        plan.id === planId
          ? { ...plan, items: plan.items.filter((item) => item.id !== itemId) }
          : plan,
      ),
    }));
    syncCloud(() => cloud.deleteStudyItem(itemId));
  }

  function deletePlan(plan: StudyPlan) {
    const confirmed = window.confirm(`Excluir o plano "${plan.title}"?`);
    if (!confirmed) return;
    setState((current) => ({
      ...current,
      plans: current.plans.filter((item) => item.id !== plan.id),
    }));
    syncCloud(() => cloud.deletePlan(plan.id));
  }

  function createSnippet(event: FormEvent) {
    event.preventDefault();
    const title = snippetTitle.trim();
    const code = snippetCode.trim();
    if (!title || !code || !selectedSpace) return;

    const snippet: Snippet = {
      id: uid(),
      spaceId: selectedSpace.id,
      title,
      language: snippetLanguage.trim() || "texto",
      code,
      note: snippetNote.trim(),
      createdAt: new Date().toISOString(),
    };
    setState((current) => ({
      ...current,
      snippets: [snippet, ...current.snippets],
    }));
    syncCloud((userId) => cloud.insertSnippet(userId, snippet));
    setSnippetTitle("");
    setSnippetLanguage("");
    setSnippetCode("");
    setSnippetNote("");
  }

  async function copySnippet(snippet: Snippet) {
    try {
      await navigator.clipboard.writeText(snippet.code);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = snippet.code;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopiedSnippetId(snippet.id);
    window.setTimeout(
      () => setCopiedSnippetId((current) => (current === snippet.id ? "" : current)),
      2000,
    );
  }

  function deleteSnippet(snippet: Snippet) {
    const confirmed = window.confirm(`Excluir o snippet "${snippet.title}"?`);
    if (!confirmed) return;
    setState((current) => ({
      ...current,
      snippets: current.snippets.filter((item) => item.id !== snippet.id),
    }));
    syncCloud(() => cloud.deleteSnippet(snippet.id));
  }

  /** Chips de tipo, sprint e tags de um item (backlog e board). */
  function renderTaskChips(task: Task) {
    return (
      <div className="chip-row task-chips">
        <span className={`chip chip-item-type type-${task.itemType}`}>
          {ITEM_TYPE_LABEL[task.itemType]}
        </span>
        {task.sprintWeek && (
          <span
            className={`chip chip-sprint${
              task.sprintWeek === thisSprintWeek ? " chip-sprint-current" : ""
            }`}
          >
            {sprintRelativeLabel(task.sprintWeek)}
          </span>
        )}
        {task.tags.map((tag) => (
          <span className="chip chip-tag" key={tag}>
            #{tag}
          </span>
        ))}
      </div>
    );
  }

  /**
   * Formulário de item compartilhado entre backlog e board.
   * Criando, o status padrão é "A fazer"; editando (pelo backlog), todos
   * os campos vêm preenchidos e dá para trocar inclusive o status.
   */
  function renderTaskForm() {
    const editing = Boolean(editingTaskId);
    const sprintOptions = [
      { value: "", label: "Sem sprint (backlog)" },
      {
        value: thisSprintWeek,
        label: `Sprint atual · ${sprintLabel(thisSprintWeek)}`,
      },
      {
        value: upcomingSprintWeek,
        label: `Próxima sprint · ${sprintLabel(upcomingSprintWeek)}`,
      },
    ];
    if (
      taskSprintWeek &&
      !sprintOptions.some((option) => option.value === taskSprintWeek)
    ) {
      sprintOptions.push({
        value: taskSprintWeek,
        label: sprintLabel(taskSprintWeek),
      });
    }
    return (
      <form className="panel-form task-form" onSubmit={saveTask}>
        <div className="form-heading">
          <h2>
            {editing
              ? "Editar item"
              : `Novo item em ${selectedSpace?.name ?? ""}`}
          </h2>
          <p>
            {editing
              ? "Ajuste tipo, tags, sprint, prioridade, prazo e status."
              : "Entra no backlog e no board, na coluna “A fazer”."}
          </p>
        </div>
        <label className="task-title-field">
          Título
          <input
            value={taskTitle}
            onChange={(event) => setTaskTitle(event.target.value)}
            placeholder="O que precisa ser feito?"
            required
          />
        </label>
        <label>
          Tipo
          <select
            value={taskItemType}
            onChange={(event) =>
              setTaskItemType(event.target.value as TaskItemType)
            }
          >
            {TASK_ITEM_TYPES.map((type) => (
              <option key={type} value={type}>
                {ITEM_TYPE_LABEL[type]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Projeto (opcional)
          <select
            value={taskProjectId}
            onChange={(event) => setTaskProjectId(event.target.value)}
          >
            <option value="">Sem projeto</option>
            {spaceProjects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Sprint
          <select
            value={taskSprintWeek}
            onChange={(event) => {
              setTaskSprintWeek(event.target.value);
              setTaskSprintDate("");
            }}
          >
            {sprintOptions.map((option) => (
              <option key={option.value || "none"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Outra semana (opcional)
          <input
            type="date"
            value={taskSprintDate}
            onChange={(event) => setTaskSprintDate(event.target.value)}
            aria-label="Qualquer dia da semana da sprint desejada"
          />
        </label>
        <label>
          Prioridade
          <select
            value={taskPriority}
            onChange={(event) =>
              setTaskPriority(event.target.value as TaskPriority)
            }
          >
            <option value="baixa">Baixa</option>
            <option value="media">Média</option>
            <option value="alta">Alta</option>
          </select>
        </label>
        <label>
          Prazo (opcional)
          <input
            type="date"
            value={taskDueDate}
            onChange={(event) => setTaskDueDate(event.target.value)}
          />
        </label>
        <label>
          Tags (separadas por vírgula)
          <input
            value={taskTags}
            onChange={(event) => setTaskTags(event.target.value)}
            placeholder="Ex.: sql, urgente, casa"
          />
        </label>
        {editing && (
          <label>
            Status
            <select
              value={taskStatus}
              onChange={(event) =>
                setTaskStatus(event.target.value as TaskStatus)
              }
            >
              {STATUS_ORDER.map((status) => (
                <option key={status} value={status}>
                  {TASK_STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="task-form-actions">
          <button type="submit" className="primary-button">
            {editing ? "Salvar alterações" : "Adicionar item"}
          </button>
          {editing && (
            <button
              type="button"
              className="secondary-button"
              onClick={resetTaskForm}
            >
              Cancelar edição
            </button>
          )}
        </div>
      </form>
    );
  }

  function renderSpaceForm({
    heading,
    submitLabel,
    className,
  }: {
    heading: string;
    submitLabel: string;
    className: string;
  }) {
    return (
      <form className={`panel-form ${className}`} onSubmit={createSpace}>
        <h2>{heading}</h2>
        <label>
          Nome
          <input
            value={spaceName}
            onChange={(event) => setSpaceName(event.target.value)}
            placeholder="Como você quer chamar este espaço?"
            required
            autoFocus
          />
        </label>
        <label>
          Descrição
          <textarea
            value={spaceDescription}
            onChange={(event) => setSpaceDescription(event.target.value)}
            placeholder="Para que este espaço serve?"
            rows={2}
          />
        </label>
        <div className="form-grid">
          <label>
            Símbolo
            <input
              value={spaceSymbol}
              onChange={(event) =>
                setSpaceSymbol(event.target.value.slice(0, 2))
              }
              placeholder="AB"
              maxLength={2}
            />
          </label>
          <label>
            Cor
            <input
              type="color"
              value={spaceColor}
              onChange={(event) => setSpaceColor(event.target.value)}
              aria-label="Cor do espaço"
            />
          </label>
        </div>
        <div className="color-presets" aria-label="Cores sugeridas">
          {COLOR_PRESETS.map((color) => (
            <button
              key={color}
              type="button"
              className={spaceColor === color ? "selected" : ""}
              style={{ backgroundColor: color }}
              onClick={() => setSpaceColor(color)}
              aria-label={`Usar a cor ${color}`}
            />
          ))}
        </div>
        <button type="submit" className="primary-button">
          {submitLabel}
        </button>
      </form>
    );
  }

  if (!loaded) {
    return (
      <div className="loading-shell" role="status" aria-label="Carregando">
        <div className="brand-mark" aria-hidden="true">
          DY
        </div>
        <p>DY Tech Space</p>
      </div>
    );
  }

  // Modo nuvem sem login: só a tela de entrada, nenhum dado aparece.
  if (cloudMode && !user) {
    return <AuthPanel />;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            DY
          </div>
          <div>
            <strong>DY Tech Space</strong>
            <span>Seu espaço, suas regras</span>
          </div>
        </div>

        <div className="sidebar-heading">
          <span>Espaços</span>
          {state.spaces.length > 0 && (
            <button
              type="button"
              className="icon-button"
              onClick={() => setShowSpaceForm((value) => !value)}
              aria-label="Criar novo espaço"
              aria-expanded={showSpaceForm}
            >
              +
            </button>
          )}
        </div>

        <nav className="space-list" aria-label="Espaços">
          {state.spaces.length === 0 && (
            <p className="sidebar-empty">
              Nenhum espaço criado ainda. O primeiro é você quem cria, do seu
              jeito.
            </p>
          )}
          {state.spaces.map((space) => {
            const count = state.tasks.filter(
              (task) => task.spaceId === space.id && task.status !== "done",
            ).length;
            const active = space.id === selectedSpace.id;
            return (
              <div
                className={`space-row ${active ? "active" : ""}`}
                key={space.id}
              >
                <button
                  type="button"
                  className="space-button"
                  onClick={() => selectSpace(space.id)}
                  aria-current={active ? "page" : undefined}
                >
                  <span
                    className="space-symbol"
                    style={{ backgroundColor: space.color }}
                    aria-hidden="true"
                  >
                    {space.symbol}
                  </span>
                  <span className="space-text">
                    <strong>{space.name}</strong>
                    <small>{count} tarefa(s) aberta(s)</small>
                  </span>
                </button>
                <button
                  type="button"
                  className="delete-space"
                  onClick={() => deleteSpace(space.id)}
                  aria-label={`Excluir espaço ${space.name}`}
                  title="Excluir espaço"
                >
                  ×
                </button>
              </div>
            );
          })}
        </nav>

        {showSpaceForm &&
          renderSpaceForm({
            heading: "Novo espaço",
            submitLabel: "Criar espaço",
            className: "space-form",
          })}

        {cloudMode ? (
          <div className="user-box">
            <span className="user-email" title={user?.email}>
              {user?.email}
            </span>
            <small>Dados sincronizados na nuvem</small>
            <button type="button" className="reset-button" onClick={signOut}>
              Sair da conta
            </button>
          </div>
        ) : (
          <>
            <p className="local-note">
              Nuvem não configurada: seus dados ficam salvos localmente
              neste navegador.
            </p>
            {state.spaces.length > 0 && (
              <button
                type="button"
                className="reset-button"
                onClick={resetLocalData}
              >
                Apagar dados locais e recomeçar
              </button>
            )}
          </>
        )}
      </aside>

      <main className="main-content">
        {cloudError && (
          <div className="cloud-banner cloud-banner-error" role="alert">
            <p>{cloudError}</p>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setCloudError("")}
            >
              Fechar
            </button>
          </div>
        )}

        {importCandidate && (
          <div className="cloud-banner" role="status">
            <p>
              <strong>Dados encontrados neste navegador.</strong> Você tem{" "}
              {importCandidate.spaces.length} espaço(s),{" "}
              {importCandidate.projects.length} projeto(s),{" "}
              {importCandidate.tasks.length} tarefa(s),{" "}
              {importCandidate.plans.length} plano(s) de estudo e{" "}
              {importCandidate.snippets.length} snippet(s) salvos localmente
              de antes do login, e sua conta na nuvem ainda está vazia. Quer
              importar tudo para a conta? Os dados locais não são apagados.
            </p>
            <div className="cloud-banner-actions">
              <button
                type="button"
                className="primary-button"
                onClick={importLocalData}
                disabled={importing}
              >
                {importing
                  ? "Importando..."
                  : "Importar dados deste navegador"}
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={dismissImport}
                disabled={importing}
              >
                Não importar
              </button>
            </div>
          </div>
        )}

        {!selectedSpace ? (
          <section className="welcome-panel" aria-label="Boas-vindas">
            <p className="eyebrow">Bem-vindo ao DY Tech Space</p>
            <h1>Comece do seu jeito</h1>
            <p className="welcome-text">
              Aqui não existe ambiente predefinido: o DY Tech Space começa
              totalmente vazio, sem nenhum espaço pronto. Você cria o
              primeiro espaço com o nome, a descrição, a cor e o símbolo que
              quiser — para estudos, projetos, trabalho, vida pessoal ou
              qualquer outra coisa — e depois organiza projetos, tarefas,
              trilhas de estudo e snippets dentro dele.
            </p>
            {renderSpaceForm({
              heading: "Seu primeiro espaço",
              submitLabel: "Criar meu primeiro espaço",
              className: "welcome-form",
            })}
            <p className="welcome-note">
              Depois de criar, você pode adicionar outros espaços quando
              quiser, cada um com as próprias abas de trabalho.
            </p>
          </section>
        ) : (
          <>
        <header className="page-header">
          <div>
            <p className="eyebrow">Espaço selecionado</p>
            <h1>
              <span
                className="header-symbol"
                style={{ backgroundColor: selectedSpace.color }}
                aria-hidden="true"
              >
                {selectedSpace.symbol}
              </span>
              {selectedSpace.name}
            </h1>
            <p>{selectedSpace.description}</p>
          </div>
          <div className="view-tabs" role="tablist" aria-label="Áreas do app">
            {VIEW_TABS.map((tab) => (
              <button
                key={tab.view}
                type="button"
                role="tab"
                aria-selected={view === tab.view}
                className={view === tab.view ? "active" : ""}
                onClick={() => setView(tab.view)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </header>

        {view === "dashboard" && (
          <section aria-label="Visão geral">
            <div className="metric-grid">
              <article className="metric-card">
                <span>Espaços</span>
                <strong>{state.spaces.length}</strong>
                <small>Áreas organizadas por você</small>
              </article>
              <article className="metric-card">
                <span>Projetos ativos</span>
                <strong>{activeProjects.length}</strong>
                <small>
                  {state.projects.length} no total · {labCount} laboratório(s)
                </small>
              </article>
              <article className="metric-card">
                <span>Tarefas abertas</span>
                <strong>{openTasks.length}</strong>
                <small>Em todos os espaços</small>
              </article>
              <article className="metric-card">
                <span>Concluídas</span>
                <strong>{doneTasks.length}</strong>
                <small>Entregas já finalizadas</small>
              </article>
              <article className="metric-card">
                <span>Sprint atual</span>
                <strong>{currentSprintOpen.length}</strong>
                <small>
                  {sprintLabel(thisSprintWeek)} neste espaço ·{" "}
                  {currentSprintDone.length} concluído(s)
                </small>
              </article>
              <article className="metric-card">
                <span>Atrasados</span>
                <strong>{overdueTasks.length}</strong>
                <small>Itens abertos com prazo vencido neste espaço</small>
              </article>
              <article className="metric-card">
                <span>Snippets</span>
                <strong>{state.snippets.length}</strong>
                <small>Comandos e trechos salvos</small>
              </article>
              <article className="metric-card">
                <span>Progresso de estudo</span>
                <strong>{studyProgress}%</strong>
                <small>
                  {doneStudyItems} de {totalStudyItems} item(ns) concluído(s)
                </small>
                <div className="progress-track" aria-hidden="true">
                  <span style={{ width: `${studyProgress}%` }} />
                </div>
              </article>
            </div>

            <nav className="shortcut-row" aria-label="Atalhos">
              <button type="button" onClick={() => setView("backlog")}>
                Backlog{" "}
                <span>
                  {spaceTasks.filter((task) => task.status !== "done").length}{" "}
                  item(ns) aberto(s) · {noSprintOpen.length} sem sprint
                </span>
              </button>
              <button type="button" onClick={() => setView("projects")}>
                Projetos <span>{spaceProjects.length} neste espaço</span>
              </button>
              <button type="button" onClick={() => setView("board")}>
                Board <span>{spaceTasks.length} tarefa(s) neste espaço</span>
              </button>
              <button type="button" onClick={() => setView("plans")}>
                Estudos <span>{spacePlans.length} trilha(s) neste espaço</span>
              </button>
              <button type="button" onClick={() => setView("snippets")}>
                Snippets{" "}
                <span>
                  {
                    state.snippets.filter(
                      (snippet) => snippet.spaceId === selectedSpace.id,
                    ).length
                  }{" "}
                  neste espaço
                </span>
              </button>
            </nav>

            <div className="dashboard-grid">
              <article className="content-card">
                <div className="card-heading">
                  <div>
                    <h2>Próximas tarefas</h2>
                    <p>Ordenadas por prazo e prioridade.</p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setView("board")}
                  >
                    Abrir board
                  </button>
                </div>
                {upcomingTasks.length === 0 ? (
                  <p className="empty-state">
                    Nenhuma tarefa aberta. Crie a primeira no board do espaço
                    selecionado.
                  </p>
                ) : (
                  <ul className="upcoming-list">
                    {upcomingTasks.map((task) => {
                      const space = state.spaces.find(
                        (item) => item.id === task.spaceId,
                      );
                      const project = state.projects.find(
                        (item) => item.id === task.projectId,
                      );
                      return (
                        <li key={task.id}>
                          <button
                            type="button"
                            onClick={() => {
                              selectSpace(task.spaceId);
                              setView("board");
                            }}
                          >
                            <span
                              className="mini-symbol"
                              style={{ backgroundColor: space?.color }}
                              aria-hidden="true"
                            >
                              {space?.symbol}
                            </span>
                            <span>
                              <strong>{task.title}</strong>
                              <small>
                                {space?.name}
                                {project ? ` · ${project.title}` : ""} ·{" "}
                                {ITEM_TYPE_LABEL[task.itemType]}
                                {task.sprintWeek
                                  ? ` · ${sprintRelativeLabel(task.sprintWeek)}`
                                  : ""}{" "}
                                · Prioridade{" "}
                                {PRIORITY_LABEL[task.priority].toLowerCase()}
                                {task.dueDate
                                  ? ` · até ${formatDueDate(task.dueDate)}`
                                  : ""}
                              </small>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>

              <article className="content-card">
                <div className="card-heading">
                  <div>
                    <h2>Planos em andamento</h2>
                    <p>Progresso das suas trilhas de estudo.</p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setView("plans")}
                  >
                    Ver estudos
                  </button>
                </div>
                {state.plans.length === 0 ? (
                  <p className="empty-state">
                    Ainda não há planos. Crie uma trilha no espaço selecionado.
                  </p>
                ) : (
                  <ul className="plan-summary-list">
                    {state.plans.slice(0, 5).map((plan) => (
                      <li key={plan.id}>
                        <div>
                          <strong>
                            {plan.title}{" "}
                            <span className="chip chip-area">{plan.area}</span>
                          </strong>
                          <span>{planProgress(plan)}%</span>
                        </div>
                        <div className="progress-track" aria-hidden="true">
                          <span style={{ width: `${planProgress(plan)}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            </div>
          </section>
        )}

        {view === "backlog" && (
          <section aria-label={`Backlog de ${selectedSpace.name}`}>
            {renderTaskForm()}

            <div className="backlog-summary" aria-label="Resumo do backlog">
              <span>
                <strong>{spaceTasks.length}</strong> item(ns) no espaço
              </span>
              <span>
                <strong>{currentSprintOpen.length}</strong> aberto(s) na
                sprint atual ({sprintLabel(thisSprintWeek)})
              </span>
              <span>
                <strong>{noSprintOpen.length}</strong> aberto(s) sem sprint
              </span>
              <span>
                <strong>{overdueTasks.length}</strong> atrasado(s)
              </span>
            </div>

            <div className="backlog-toolbar">
              <label className="backlog-search">
                <span className="sr-only">Buscar no backlog</span>
                <input
                  type="search"
                  value={backlogSearch}
                  onChange={(event) => setBacklogSearch(event.target.value)}
                  placeholder="Buscar por título, tipo, tag ou projeto"
                />
              </label>
              <label>
                Status
                <select
                  value={backlogStatus}
                  onChange={(event) =>
                    setBacklogStatus(event.target.value as "all" | TaskStatus)
                  }
                >
                  <option value="all">Todos</option>
                  {STATUS_ORDER.map((status) => (
                    <option key={status} value={status}>
                      {TASK_STATUS_LABEL[status]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tipo
                <select
                  value={backlogType}
                  onChange={(event) =>
                    setBacklogType(event.target.value as "all" | TaskItemType)
                  }
                >
                  <option value="all">Todos</option>
                  {TASK_ITEM_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {ITEM_TYPE_LABEL[type]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Prioridade
                <select
                  value={backlogPriority}
                  onChange={(event) =>
                    setBacklogPriority(
                      event.target.value as "all" | TaskPriority,
                    )
                  }
                >
                  <option value="all">Todas</option>
                  <option value="alta">Alta</option>
                  <option value="media">Média</option>
                  <option value="baixa">Baixa</option>
                </select>
              </label>
              <label>
                Tag
                <select
                  value={backlogTag}
                  onChange={(event) => setBacklogTag(event.target.value)}
                >
                  <option value="all">Todas</option>
                  {spaceTags.map((tag) => (
                    <option key={tag} value={tag}>
                      #{tag}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Sprint
                <select
                  value={backlogSprint}
                  onChange={(event) =>
                    setBacklogSprint(
                      event.target.value as
                        | "all"
                        | "current"
                        | "next"
                        | "none",
                    )
                  }
                >
                  <option value="all">Todas</option>
                  <option value="current">
                    Sprint atual · {sprintLabel(thisSprintWeek)}
                  </option>
                  <option value="next">
                    Próxima · {sprintLabel(upcomingSprintWeek)}
                  </option>
                  <option value="none">Sem sprint (backlog)</option>
                </select>
              </label>
            </div>

            <p className="backlog-count" role="status">
              {backlogTasks.length} item(ns) encontrado(s), ordenados por
              prazo e prioridade, concluídos por último.
            </p>

            {backlogTasks.length === 0 ? (
              <p className="empty-state large">
                {spaceTasks.length === 0
                  ? "Nenhum item neste espaço ainda. Crie o primeiro usando o formulário acima; ele aparece aqui e no board."
                  : "Nenhum item combina com a busca e os filtros atuais neste espaço."}
              </p>
            ) : (
              <ul className="backlog-list">
                {backlogTasks.map((task) => {
                  const project = spaceProjects.find(
                    (item) => item.id === task.projectId,
                  );
                  const overdue = isOverdue(task);
                  return (
                    <li
                      key={task.id}
                      className={`backlog-item${
                        task.status === "done" ? " done" : ""
                      }${overdue ? " overdue" : ""}`}
                    >
                      <div className="backlog-item-main">
                        {renderTaskChips(task)}
                        <h3>{task.title}</h3>
                        <p className="backlog-meta">
                          <span
                            className={`priority priority-${task.priority}`}
                          >
                            {PRIORITY_LABEL[task.priority]}
                          </span>
                          {project && (
                            <span>
                              {PROJECT_TYPE_LABEL[project.type]}:{" "}
                              {project.title}
                            </span>
                          )}
                          <span>
                            {task.sprintWeek
                              ? sprintRelativeLabel(task.sprintWeek)
                              : "Backlog (sem sprint)"}
                          </span>
                          {task.dueDate && (
                            <span className={overdue ? "due-overdue" : ""}>
                              {overdue ? "Atrasado · prazo " : "Prazo "}
                              {formatDueDate(task.dueDate)}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="backlog-item-actions">
                        <label>
                          <span className="sr-only">
                            Status de {task.title}
                          </span>
                          <select
                            value={task.status}
                            onChange={(event) =>
                              changeTaskStatus(
                                task,
                                event.target.value as TaskStatus,
                              )
                            }
                          >
                            {STATUS_ORDER.map((status) => (
                              <option key={status} value={status}>
                                {TASK_STATUS_LABEL[status]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => startEditTask(task)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="delete-button"
                          onClick={() => deleteTask(task.id)}
                          aria-label={`Excluir item ${task.title}`}
                          title="Excluir item"
                        >
                          ×
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {view === "projects" && (
          <section aria-label={`Projetos de ${selectedSpace.name}`}>
            <form className="panel-form project-form" onSubmit={createProject}>
              <div className="form-heading">
                <h2>Novo projeto em {selectedSpace.name}</h2>
                <p>
                  Projeto ou laboratório, com área, status e próximo passo —
                  vale para qualquer assunto, não só programação.
                </p>
              </div>
              <label>
                Título
                <input
                  value={projectTitle}
                  onChange={(event) => setProjectTitle(event.target.value)}
                  placeholder="Ex.: Organizar o portfólio"
                  required
                />
              </label>
              <label>
                Área ou categoria
                <input
                  value={projectArea}
                  onChange={(event) => setProjectArea(event.target.value)}
                  placeholder="Ex.: Dados, Saúde, Finanças"
                />
              </label>
              <label>
                Tipo
                <select
                  value={projectType}
                  onChange={(event) =>
                    setProjectType(event.target.value as ProjectType)
                  }
                >
                  <option value="projeto">Projeto</option>
                  <option value="laboratorio">Laboratório</option>
                </select>
              </label>
              <label>
                Status
                <select
                  value={projectStatus}
                  onChange={(event) =>
                    setProjectStatus(event.target.value as ProjectStatus)
                  }
                >
                  {(
                    Object.entries(PROJECT_STATUS_LABEL) as [
                      ProjectStatus,
                      string,
                    ][]
                  ).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field-wide">
                Descrição
                <textarea
                  value={projectDescription}
                  onChange={(event) => setProjectDescription(event.target.value)}
                  placeholder="O que é este projeto e para que serve?"
                  rows={2}
                />
              </label>
              <label className="field-wide">
                Próximo passo
                <input
                  value={projectNextStep}
                  onChange={(event) => setProjectNextStep(event.target.value)}
                  placeholder="A próxima ação concreta"
                />
              </label>
              <label>
                Stack ou tags
                <input
                  value={projectStack}
                  onChange={(event) => setProjectStack(event.target.value)}
                  placeholder="Ex.: SQL, Python, APIs"
                />
              </label>
              <label>
                Link (opcional)
                <input
                  value={projectLink}
                  onChange={(event) => setProjectLink(event.target.value)}
                  placeholder="Repositório ou página do projeto"
                  inputMode="url"
                />
              </label>
              <button type="submit" className="primary-button">
                Criar projeto
              </button>
            </form>

            {spaceProjects.length === 0 ? (
              <p className="empty-state large">
                Nenhum projeto neste espaço ainda. Crie o primeiro usando o
                formulário acima.
              </p>
            ) : (
              <div className="projects-grid">
                {spaceProjects.map((project) => {
                  const counts = projectTaskCounts(project.id);
                  return (
                    <article className="project-card" key={project.id}>
                      <div className="card-heading">
                        <div className="chip-row">
                          <span className="chip chip-area">{project.area}</span>
                          <span className="chip chip-type">
                            {PROJECT_TYPE_LABEL[project.type]}
                          </span>
                          <span
                            className={`chip chip-status status-${project.status}`}
                          >
                            {PROJECT_STATUS_LABEL[project.status]}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="delete-button"
                          onClick={() => deleteProject(project)}
                          aria-label={`Excluir projeto ${project.title}`}
                          title="Excluir projeto"
                        >
                          ×
                        </button>
                      </div>

                      <h2>{project.title}</h2>
                      {project.description && <p>{project.description}</p>}

                      {project.nextStep && (
                        <div className="next-step">
                          <span>Próximo passo</span>
                          <strong>{project.nextStep}</strong>
                        </div>
                      )}

                      {project.stack && (
                        <p className="project-stack">
                          <span>Stack/tags:</span> {project.stack}
                        </p>
                      )}

                      {project.link && (
                        <p className="project-link">
                          <a
                            href={linkHref(project.link)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Abrir link do projeto ↗
                          </a>
                        </p>
                      )}

                      <div className="project-footer">
                        <span>
                          {counts.open} tarefa(s) aberta(s) de {counts.total}{" "}
                          vinculada(s)
                        </span>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => setView("board")}
                        >
                          Ver no board
                        </button>
                      </div>

                      <label className="project-status-field">
                        Status do projeto
                        <select
                          value={project.status}
                          onChange={(event) =>
                            changeProjectStatus(
                              project.id,
                              event.target.value as ProjectStatus,
                            )
                          }
                          aria-label={`Status de ${project.title}`}
                        >
                          {(
                            Object.entries(PROJECT_STATUS_LABEL) as [
                              ProjectStatus,
                              string,
                            ][]
                          ).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {view === "board" && (
          <section aria-label={`Board de ${selectedSpace.name}`}>
            {renderTaskForm()}

            <div className="board">
              {COLUMNS.map((column) => {
                const tasks = spaceTasks.filter(
                  (task) => task.status === column.status,
                );
                return (
                  <section className="board-column" key={column.status}>
                    <header>
                      <div>
                        <h2>{column.title}</h2>
                        <p>{column.hint}</p>
                      </div>
                      <span className="count-badge">{tasks.length}</span>
                    </header>
                    <div className="task-list">
                      {tasks.length === 0 ? (
                        <p className="empty-state">Nenhuma tarefa aqui.</p>
                      ) : (
                        tasks.map((task) => {
                          const index = STATUS_ORDER.indexOf(task.status);
                          const project = spaceProjects.find(
                            (item) => item.id === task.projectId,
                          );
                          return (
                            <article className="task-card" key={task.id}>
                              <div className="task-card-top">
                                <span
                                  className={`priority priority-${task.priority}`}
                                >
                                  {PRIORITY_LABEL[task.priority]}
                                </span>
                                <button
                                  type="button"
                                  className="delete-button"
                                  onClick={() => deleteTask(task.id)}
                                  aria-label={`Excluir tarefa ${task.title}`}
                                  title="Excluir tarefa"
                                >
                                  ×
                                </button>
                              </div>
                              <h3>{task.title}</h3>
                              {renderTaskChips(task)}
                              {project && (
                                <button
                                  type="button"
                                  className="task-project"
                                  onClick={() => setView("projects")}
                                  title="Ver projetos deste espaço"
                                >
                                  {PROJECT_TYPE_LABEL[project.type]}:{" "}
                                  {project.title}
                                </button>
                              )}
                              {task.dueDate && (
                                <p
                                  className={`due-date${
                                    isOverdue(task) ? " due-overdue" : ""
                                  }`}
                                >
                                  {isOverdue(task) ? "Atrasado · prazo: " : "Prazo: "}
                                  {formatDueDate(task.dueDate)}
                                </p>
                              )}
                              <div className="task-actions">
                                <button
                                  type="button"
                                  onClick={() => moveTask(task, -1)}
                                  disabled={index === 0}
                                  aria-label={`Voltar tarefa ${task.title}`}
                                >
                                  ← Voltar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveTask(task, 1)}
                                  disabled={index === STATUS_ORDER.length - 1}
                                  aria-label={`Avançar tarefa ${task.title}`}
                                >
                                  Avançar →
                                </button>
                                <button
                                  type="button"
                                  className="task-edit-button"
                                  onClick={() => startEditTask(task)}
                                  aria-label={`Editar item ${task.title} no backlog`}
                                >
                                  Editar no backlog
                                </button>
                              </div>
                            </article>
                          );
                        })
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          </section>
        )}

        {view === "plans" && (
          <section aria-label={`Trilhas de estudo de ${selectedSpace.name}`}>
            <form className="panel-form plan-form" onSubmit={createPlan}>
              <div>
                <h2>Nova trilha em {selectedSpace.name}</h2>
                <p>Depois adicione os módulos ou itens da trilha.</p>
              </div>
              <label>
                Título da trilha
                <input
                  value={planTitle}
                  onChange={(event) => setPlanTitle(event.target.value)}
                  placeholder="Ex.: Fundamentos de redes"
                  required
                />
              </label>
              <label>
                Área ou categoria
                <input
                  value={planArea}
                  onChange={(event) => setPlanArea(event.target.value)}
                  placeholder="Ex.: Redes, Idiomas, Finanças"
                />
              </label>
              <label>
                Descrição (opcional)
                <input
                  value={planDescription}
                  onChange={(event) => setPlanDescription(event.target.value)}
                  placeholder="Objetivo desta trilha"
                />
              </label>
              <button type="submit" className="primary-button">
                Criar trilha
              </button>
            </form>

            {spacePlans.length === 0 ? (
              <p className="empty-state large">
                Nenhuma trilha neste espaço ainda. Crie a primeira usando o
                formulário acima.
              </p>
            ) : (
              <div className="plans-grid">
                {spacePlans.map((plan) => {
                  const progress = planProgress(plan);
                  const done = plan.items.filter(
                    (item) => item.status === "concluido",
                  ).length;
                  const studying = plan.items.filter(
                    (item) => item.status === "estudando",
                  ).length;
                  return (
                    <article className="plan-card" key={plan.id}>
                      <div className="card-heading">
                        <div>
                          <div className="chip-row">
                            <span className="chip chip-area">{plan.area}</span>
                          </div>
                          <h2>{plan.title}</h2>
                          {plan.description && <p>{plan.description}</p>}
                        </div>
                        <button
                          type="button"
                          className="delete-button"
                          onClick={() => deletePlan(plan)}
                          aria-label={`Excluir trilha ${plan.title}`}
                          title="Excluir trilha"
                        >
                          ×
                        </button>
                      </div>

                      <div className="plan-progress-label">
                        <span>
                          {done} de {plan.items.length} concluído(s)
                          {studying > 0 ? ` · ${studying} estudando` : ""}
                        </span>
                        <strong>{progress}%</strong>
                      </div>
                      <div
                        className="progress-track"
                        role="progressbar"
                        aria-label={`Progresso de ${plan.title}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progress}
                      >
                        <span style={{ width: `${progress}%` }} />
                      </div>

                      {plan.items.length === 0 ? (
                        <p className="empty-state">
                          Adicione o primeiro módulo abaixo.
                        </p>
                      ) : (
                        <ul className="study-items">
                          {plan.items.map((item) => (
                            <li
                              key={item.id}
                              className={
                                item.status === "concluido"
                                  ? "done"
                                  : item.status === "estudando"
                                    ? "studying"
                                    : ""
                              }
                            >
                              <span className="study-item-title">
                                {item.title}
                              </span>
                              <label className="sr-only" htmlFor={`status-${item.id}`}>
                                Status de {item.title}
                              </label>
                              <select
                                id={`status-${item.id}`}
                                className={`study-status status-${item.status}`}
                                value={item.status}
                                onChange={(event) =>
                                  changePlanItemStatus(
                                    plan.id,
                                    item.id,
                                    event.target.value as StudyItemStatus,
                                  )
                                }
                              >
                                {(
                                  Object.entries(STUDY_STATUS_LABEL) as [
                                    StudyItemStatus,
                                    string,
                                  ][]
                                ).map(([value, label]) => (
                                  <option key={value} value={value}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className="delete-button"
                                onClick={() => deletePlanItem(plan.id, item.id)}
                                aria-label={`Excluir item ${item.title}`}
                                title="Excluir item"
                              >
                                ×
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}

                      <form
                        className="add-item-form"
                        onSubmit={(event) => addPlanItem(event, plan.id)}
                      >
                        <label className="sr-only" htmlFor={`item-${plan.id}`}>
                          Novo módulo ou item de {plan.title}
                        </label>
                        <input
                          id={`item-${plan.id}`}
                          value={itemDrafts[plan.id] ?? ""}
                          onChange={(event) =>
                            setItemDrafts((current) => ({
                              ...current,
                              [plan.id]: event.target.value,
                            }))
                          }
                          placeholder="Novo módulo ou item"
                        />
                        <button type="submit" className="secondary-button">
                          Adicionar
                        </button>
                      </form>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {view === "snippets" && (
          <section aria-label={`Snippets de ${selectedSpace.name}`}>
            <form className="panel-form snippet-form" onSubmit={createSnippet}>
              <div className="form-heading">
                <h2>Novo snippet em {selectedSpace.name}</h2>
                <p>Comandos e trechos úteis para copiar quando precisar.</p>
              </div>
              <label>
                Título
                <input
                  value={snippetTitle}
                  onChange={(event) => setSnippetTitle(event.target.value)}
                  placeholder="Ex.: Atualizar a pasta do projeto"
                  required
                />
              </label>
              <label>
                Linguagem
                <input
                  value={snippetLanguage}
                  onChange={(event) => setSnippetLanguage(event.target.value)}
                  placeholder="Ex.: git, sql, powershell"
                />
              </label>
              <label className="field-wide">
                Código ou comando
                <textarea
                  className="code-input"
                  value={snippetCode}
                  onChange={(event) => setSnippetCode(event.target.value)}
                  placeholder="Cole o comando ou trecho aqui"
                  rows={4}
                  required
                />
              </label>
              <label className="field-wide">
                Anotação (opcional)
                <input
                  value={snippetNote}
                  onChange={(event) => setSnippetNote(event.target.value)}
                  placeholder="Quando usar, cuidados, contexto"
                />
              </label>
              <button type="submit" className="primary-button">
                Salvar snippet
              </button>
            </form>

            <div className="snippet-toolbar">
              <label>
                <span className="sr-only">Buscar snippets</span>
                <input
                  type="search"
                  value={snippetSearch}
                  onChange={(event) => setSnippetSearch(event.target.value)}
                  placeholder="Buscar por título, linguagem ou código"
                />
              </label>
              <span>
                {spaceSnippets.length} snippet(s) neste espaço
              </span>
            </div>

            {spaceSnippets.length === 0 ? (
              <p className="empty-state large">
                {snippetSearch.trim()
                  ? "Nenhum snippet encontrado para essa busca neste espaço."
                  : "Nenhum snippet neste espaço ainda. Salve o primeiro usando o formulário acima."}
              </p>
            ) : (
              <div className="snippets-grid">
                {spaceSnippets.map((snippet) => (
                  <article className="snippet-card" key={snippet.id}>
                    <div className="card-heading">
                      <div>
                        <div className="chip-row">
                          <span className="chip chip-language">
                            {snippet.language}
                          </span>
                        </div>
                        <h2>{snippet.title}</h2>
                      </div>
                      <button
                        type="button"
                        className="delete-button"
                        onClick={() => deleteSnippet(snippet)}
                        aria-label={`Excluir snippet ${snippet.title}`}
                        title="Excluir snippet"
                      >
                        ×
                      </button>
                    </div>
                    <pre className="snippet-code">
                      <code>{snippet.code}</code>
                    </pre>
                    {snippet.note && (
                      <p className="snippet-note">{snippet.note}</p>
                    )}
                    <button
                      type="button"
                      className="secondary-button copy-button"
                      onClick={() => copySnippet(snippet)}
                      aria-live="polite"
                    >
                      {copiedSnippetId === snippet.id
                        ? "Copiado ✓"
                        : "Copiar código"}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
          </>
        )}
      </main>
    </div>
  );
}
