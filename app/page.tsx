"use client";

import { CSSProperties, FormEvent, Fragment, KeyboardEvent, PointerEvent, ReactNode, memo, useEffect, useMemo, useRef, useState } from "react";
import AuthPanel from "@/components/AuthPanel";
import {
  RECOVERY_FLAG_KEY,
  isMissingDeleteFunctionError,
  matchesDeleteConfirmation,
} from "@/lib/account";
import InstallAppButton from "@/components/InstallAppButton";
import ThemePicker from "@/components/ThemePicker";
import * as cloud from "@/lib/cloud";
import { emptyState } from "@/lib/empty-state";
import { normalizeExternalUrl } from "@/lib/links";
import { isCloudConfigured, supabase } from "@/lib/supabase";
import {
  TASK_ITEM_TYPES,
  TASK_RECURRENCES,
  buildNextOccurrence,
  carryOverOpenTasks,
  isTaskRecurrence,
  currentSprintWeek,
  isTaskItemType,
  matchesProjectFilter,
  nextSprintWeek,
  normalizeSprintWeek,
  normalizeTags,
  parseTags,
  sprintLabel,
  sprintRelativeLabel,
  toISODate,
  todayISO,
} from "@/lib/work-items";
import {
  DEFAULT_WEEKLY_GOAL_MINUTES,
  addDaysISO,
  currentWeekRange,
  formatMinutes,
  lastSevenDays,
  minutesBetween,
  normalizeDateISO,
  normalizeMaterialUrl,
  normalizeSessionMinutes,
  normalizeWeeklyGoal,
  studyStreak,
} from "@/lib/study";
import {
  markdownExcerpt,
  parseMarkdown,
  type InlineToken,
} from "@/lib/markdown";
import { matchesSearch, normalizeSearchText } from "@/lib/search";
import {
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  SIDEBAR_WIDTH_STORAGE_KEY,
  parseSidebarCollapsed,
  parseSidebarWidth,
  serializeSidebarCollapsed,
  sidebarWidthFromDrag,
  sidebarWidthFromKey,
} from "@/lib/sidebar";
import {
  SPACE_NAME_MAX_LENGTH,
  displaySpaceSymbol,
  normalizeSpaceSymbol,
  validateSpaceName,
} from "@/lib/spaces";
import {
  SPACES_HOME_OPEN_ON_ENTRY,
  shouldShowSpacesHome,
  spaceCardCounts,
} from "@/lib/spaces-home";
import {
  DASHBOARD_METRICS,
  DASHBOARD_WIDGETS,
  DEFAULT_DASHBOARD_PREFS,
  EMPTY_DASHBOARD_PREFS,
  normalizeDashboardPrefs,
} from "@/lib/dashboard";
import {
  backupFileName,
  buildBackup,
  countBackup,
  mergeBackup,
  parseBackup,
  type BackupCounts,
} from "@/lib/backup";
import {
  fetchGithubRepo,
  parseGithubRepo,
  type GithubRepoInfo,
  type GithubRepoRef,
} from "@/lib/github";
import type {
  AppState,
  Note,
  Project,
  ProjectStatus,
  ProjectType,
  Snippet,
  Space,
  StudyItem,
  StudyItemStatus,
  StudyPlan,
  StudySession,
  Task,
  DashboardPrefs,
  DashboardWidgetId,
  TaskItemType,
  TaskPriority,
  TaskRecurrence,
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
const RECURRENCE_LABEL: Record<TaskRecurrence, string> = {
  nenhuma: "Não repete",
  diaria: "Repete todo dia",
  semanal: "Repete toda semana",
  mensal: "Repete todo mês",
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
  | "notes"
  | "snippets";

const VIEW_TABS: { view: View; label: string }[] = [
  { view: "dashboard", label: "Visão geral" },
  { view: "backlog", label: "Backlog" },
  { view: "projects", label: "Projetos" },
  { view: "board", label: "Board" },
  { view: "plans", label: "Estudos" },
  { view: "notes", label: "Notas" },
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
const REMINDER_NOTIFIED_KEY = "dy-tech-space-lembrete-notificado-em";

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

/** Href seguro de um link inserido: domínio sem protocolo ganha https://. */
function linkHref(link: string) {
  return normalizeExternalUrl(link);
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
          link: normalizeExternalUrl(project.link),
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
        // Sprint 5: itens antigos não repetem e não têm data de conclusão.
        recurrence: isTaskRecurrence(task.recurrence)
          ? task.recurrence
          : "nenhuma",
        completedAt: asString(task.completedAt) || null,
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
      // Sprint 3: trilhas antigas não têm meta e ganham 0 (sem meta).
      weeklyGoalMinutes: normalizeWeeklyGoal(plan.weeklyGoalMinutes),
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
          // Sprint 3: itens antigos ganham material/revisão vazios.
          materialUrl: normalizeMaterialUrl(item.materialUrl),
          reviewDate: normalizeDateISO(item.reviewDate),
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
          // Sprint 4: snippets antigos ganham a lista de tags vazia.
          tags: normalizeTags(snippet.tags),
          createdAt: asString(snippet.createdAt, new Date(0).toISOString()),
        }))
    : [];

  const notes: Note[] = (Array.isArray(raw.notes) ? raw.notes : [])
    .filter(isRecord)
    .filter(
      (note) =>
        asString(note.id) &&
        asString(note.title) &&
        spaceIds.has(asString(note.spaceId)),
    )
    .map((note) => ({
      id: asString(note.id),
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

  const planById = new Map(plans.map((plan) => [plan.id, plan]));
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
        id: asString(session.id),
        planId: plan.id,
        itemId: plan.items.some((item) => item.id === itemId) ? itemId : "",
        date: normalizeDateISO(session.date),
        minutes: normalizeSessionMinutes(session.minutes),
        note: asString(session.note),
        createdAt: asString(session.createdAt, new Date(0).toISOString()),
      };
    });

  const selectedSpaceId = spaceIds.has(asString(raw.selectedSpaceId))
    ? asString(raw.selectedSpaceId)
    : fallbackSpaceId;

  return {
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
}


/**
 * Cartão de repositório do GitHub (Sprint 5): busca os dados públicos
 * na API do GitHub, sem token. Repositório privado, inexistente ou sem
 * rede mostra só o link, com aviso discreto — nunca pede token.
 */
const GithubRepoCard = memo(function GithubRepoCard({
  repoRef,
  compact = false,
}: {
  repoRef: GithubRepoRef;
  compact?: boolean;
}) {
  const [info, setInfo] = useState<GithubRepoInfo | null | undefined>(
    undefined,
  );
  const { owner, repo } = repoRef;

  useEffect(() => {
    let active = true;
    setInfo(undefined);
    fetchGithubRepo({ owner, repo, url: repoRef.url }).then((result) => {
      if (active) setInfo(result);
    });
    return () => {
      active = false;
    };
    // repoRef.url deriva de owner/repo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, repo]);

  return (
    <div className={`github-card${compact ? " github-card-compact" : ""}`}>
      <div className="github-card-head">
        <span className="chip chip-github">GitHub</span>
        <a href={repoRef.url} target="_blank" rel="noreferrer noopener">
          {owner}/{repo} ↗
        </a>
      </div>
      {info === undefined ? (
        <p className="github-card-note">Buscando dados públicos do repositório…</p>
      ) : info === null ? (
        <p className="github-card-note">
          Sem dados públicos para mostrar (repositório privado, não
          encontrado ou sem rede). O link acima continua valendo.
        </p>
      ) : (
        <>
          {info.description && (
            <p className="github-card-description">{info.description}</p>
          )}
          <p className="github-card-meta">
            {info.language && <span>{info.language}</span>}
            <span>★ {info.stars}</span>
            <span>{info.openIssues} issue(s) aberta(s)</span>
            {info.pushedAt && (
              <span>
                último push em{" "}
                {formatDueDate(info.pushedAt.slice(0, 10))}
              </span>
            )}
          </p>
        </>
      )}
    </div>
  );
}, (prev, next) =>
  prev.repoRef.owner === next.repoRef.owner &&
  prev.repoRef.repo === next.repoRef.repo &&
  prev.compact === next.compact,
);

export default function HomePage() {
  const [state, setState] = useState<AppState>(emptyState);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>("dashboard");
  const [showSpaceForm, setShowSpaceForm] = useState(false);
  // Ao abrir/logar, a primeira tela é a grade de espaços em quadrados.
  // Escolher um espaço fecha a grade; clicar na marca abre de novo.
  const [spacesHomeOpen, setSpacesHomeOpen] = useState(
    SPACES_HOME_OPEN_ON_ENTRY,
  );

  // Troca de aba com View Transitions quando o navegador suporta:
  // a tela nova entra com um fade/deslize curto, sem travar o uso.
  // Sem suporte ou com movimento reduzido, troca direto como antes.
  function changeView(next: View) {
    if (next === view) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const doc = document as Document & {
      startViewTransition?: (callback: () => void) => void;
    };
    if (!reduced && typeof doc.startViewTransition === "function") {
      doc.startViewTransition(() => setView(next));
    } else {
      setView(next);
    }
  }

  // No celular a navegação é uma barra inferior rolável: mantém a
  // aba ativa visível no centro dela ao trocar de área.
  useEffect(() => {
    if (window.innerWidth > 900) return;
    const active = document.querySelector<HTMLButtonElement>(
      ".view-tabs button.active",
    );
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    active?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [view]);

  // Largura da barra lateral: arrastável na borda direita e lembrada
  // neste aparelho. Começa no padrão e restaura o valor salvo ao abrir.
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_DEFAULT_WIDTH);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarMotion, setSidebarMotion] = useState<
    "idle" | "collapsing" | "expanding"
  >("idle");
  const [resizingSidebar, setResizingSidebar] = useState(false);
  const sidebarWidthRestoredRef = useRef(false);
  const sidebarCollapsedRestoredRef = useRef(false);
  const sidebarMotionTimerRef = useRef<number | null>(null);
  const sidebarCollapseButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarBubbleButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarDragRef = useRef<{ startX: number; startWidth: number } | null>(
    null,
  );

  useEffect(() => {
    try {
      setSidebarWidth(
        parseSidebarWidth(
          window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY),
        ),
      );
    } catch {
      // Sem acesso ao localStorage, fica a largura padrão.
    }
    sidebarWidthRestoredRef.current = true;
    try {
      setSidebarCollapsed(
        parseSidebarCollapsed(
          window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY),
        ),
      );
    } catch {
      // Sem acesso ao localStorage, a barra começa aberta.
    }
    sidebarCollapsedRestoredRef.current = true;
  }, []);

  useEffect(() => {
    if (!sidebarWidthRestoredRef.current) return;
    try {
      window.localStorage.setItem(
        SIDEBAR_WIDTH_STORAGE_KEY,
        String(sidebarWidth),
      );
    } catch {
      // Preferência visual: se não der para salvar, o app segue normal.
    }
  }, [sidebarWidth]);

  useEffect(() => {
    if (!sidebarCollapsedRestoredRef.current) return;
    try {
      window.localStorage.setItem(
        SIDEBAR_COLLAPSED_STORAGE_KEY,
        serializeSidebarCollapsed(sidebarCollapsed),
      );
    } catch {
      // Preferência visual: se não der para salvar, o app segue normal.
    }
  }, [sidebarCollapsed]);

  useEffect(
    () => () => {
      if (sidebarMotionTimerRef.current !== null) {
        window.clearTimeout(sidebarMotionTimerRef.current);
      }
    },
    [],
  );

  function toggleSidebarCollapsed() {
    const nextCollapsed = !sidebarCollapsed;
    setSidebarCollapsed(nextCollapsed);
    setSidebarMotion(nextCollapsed ? "collapsing" : "expanding");
    if (sidebarMotionTimerRef.current !== null) {
      window.clearTimeout(sidebarMotionTimerRef.current);
    }
    sidebarMotionTimerRef.current = window.setTimeout(() => {
      setSidebarMotion("idle");
      sidebarMotionTimerRef.current = null;
    }, 680);
    window.requestAnimationFrame(() => {
      if (nextCollapsed) {
        sidebarBubbleButtonRef.current?.focus({ preventScroll: true });
      } else {
        sidebarCollapseButtonRef.current?.focus({ preventScroll: true });
      }
    });
  }

  function startSidebarResize(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    sidebarDragRef.current = {
      startX: event.clientX,
      startWidth: sidebarWidth,
    };
    setResizingSidebar(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveSidebarResize(event: PointerEvent<HTMLDivElement>) {
    const drag = sidebarDragRef.current;
    if (!drag) return;
    setSidebarWidth(
      sidebarWidthFromDrag(drag.startWidth, drag.startX, event.clientX),
    );
  }

  function endSidebarResize(event: PointerEvent<HTMLDivElement>) {
    if (!sidebarDragRef.current) return;
    sidebarDragRef.current = null;
    setResizingSidebar(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function resizeSidebarWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const next = sidebarWidthFromKey(
      sidebarWidth,
      event.key,
      event.shiftKey,
    );
    if (next === null) return;
    event.preventDefault();
    setSidebarWidth(next);
  }

  // Modo nuvem (Supabase configurado) x modo local (sem configuração).
  const cloudMode = isCloudConfigured;
  const [user, setUser] = useState<{ id: string; email: string } | null>(
    null,
  );
  // Sessão vinda do link/código de recuperação: mostra a tela de nova senha
  // em vez de abrir o app direto.
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [cloudError, setCloudError] = useState("");
  const [importCandidate, setImportCandidate] = useState<AppState | null>(
    null,
  );
  const [importing, setImporting] = useState(false);
  const [backupCandidate, setBackupCandidate] = useState<{
    state: AppState;
    counts: BackupCounts;
    exportedAt: string;
    fileName: string;
  } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupNotice, setBackupNotice] = useState("");
  const [backupError, setBackupError] = useState("");
  const backupInputRef = useRef<HTMLInputElement>(null);

  const [spaceName, setSpaceName] = useState("");
  const [spaceDescription, setSpaceDescription] = useState("");
  const [spaceColor, setSpaceColor] = useState(COLOR_PRESETS[0]);
  const [spaceSymbol, setSpaceSymbol] = useState("");
  const [spaceFormError, setSpaceFormError] = useState("");
  const [editingSpaceId, setEditingSpaceId] = useState("");
  const savingSpaceRef = useRef(false);

  const [projectTitle, setProjectTitle] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [projectArea, setProjectArea] = useState("");
  const [projectType, setProjectType] = useState<ProjectType>("projeto");
  const [projectStatus, setProjectStatus] = useState<ProjectStatus>("ideia");
  const [projectNextStep, setProjectNextStep] = useState("");
  const [projectStack, setProjectStack] = useState("");
  const [projectLink, setProjectLink] = useState("");
  const [editingProjectId, setEditingProjectId] = useState("");
  const [projectFormError, setProjectFormError] = useState("");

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
  const [taskRecurrence, setTaskRecurrence] =
    useState<TaskRecurrence>("nenhuma");
  const [editingTaskId, setEditingTaskId] = useState("");
  const [recurrenceNotice, setRecurrenceNotice] = useState("");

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
  // Filtro de projeto compartilhado entre backlog e board:
  // "all" = todos, "none" = sem projeto, senão o id do projeto.
  const [projectFilter, setProjectFilter] = useState("all");

  const [planTitle, setPlanTitle] = useState("");
  const [planDescription, setPlanDescription] = useState("");
  const [planArea, setPlanArea] = useState("");
  const [planGoal, setPlanGoal] = useState(
    String(DEFAULT_WEEKLY_GOAL_MINUTES),
  );
  const [itemDrafts, setItemDrafts] = useState<Record<string, string>>({});
  const [itemLinkDrafts, setItemLinkDrafts] = useState<
    Record<string, string>
  >({});
  const [goalDrafts, setGoalDrafts] = useState<Record<string, string>>({});
  const [sessionPlanId, setSessionPlanId] = useState("");
  const [sessionItemId, setSessionItemId] = useState("");
  const [sessionMinutes, setSessionMinutes] = useState("25");
  const [sessionDate, setSessionDate] = useState(todayISO());
  const [sessionNote, setSessionNote] = useState("");

  const [snippetTitle, setSnippetTitle] = useState("");
  const [snippetLanguage, setSnippetLanguage] = useState("");
  const [snippetCode, setSnippetCode] = useState("");
  const [snippetNote, setSnippetNote] = useState("");
  const [snippetTags, setSnippetTags] = useState("");
  const [editingSnippetId, setEditingSnippetId] = useState("");
  const [snippetSearch, setSnippetSearch] = useState("");
  const [snippetLanguageFilter, setSnippetLanguageFilter] = useState("all");
  const [snippetTagFilter, setSnippetTagFilter] = useState("all");
  const [copiedSnippetId, setCopiedSnippetId] = useState("");

  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteTags, setNoteTags] = useState("");
  const [noteLink, setNoteLink] = useState("");
  const [notePinned, setNotePinned] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState("");
  const [notePreview, setNotePreview] = useState(false);
  const [noteSearch, setNoteSearch] = useState("");
  const [noteTagFilter, setNoteTagFilter] = useState("all");
  const [openNoteId, setOpenNoteId] = useState("");

  const [globalSearch, setGlobalSearch] = useState("");
  const [highlightId, setHighlightId] = useState("");
  const [customizingDashboard, setCustomizingDashboard] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | "unsupported"
  >("unsupported");
  const reminderNotifiedRef = useRef(false);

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
        if (
          window.location.hash.includes("type=recovery") ||
          window.sessionStorage.getItem(RECOVERY_FLAG_KEY)
        ) {
          setPasswordRecovery(true);
          setLoaded(true);
        } else {
          void loadForUser(sessionUser.id);
        }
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
        if (
          event === "PASSWORD_RECOVERY" ||
          window.sessionStorage.getItem(RECOVERY_FLAG_KEY)
        ) {
          setPasswordRecovery(true);
          setLoaded(true);
        } else if (event === "SIGNED_IN") {
          setSpacesHomeOpen(SPACES_HOME_OPEN_ON_ENTRY);
          setLoaded(false);
          void loadForUser(sessionUser.id);
        }
      } else {
        setPasswordRecovery(false);
        setUser(null);
        setState(emptyState);
        setImportCandidate(null);
        setView("dashboard");
        setSpacesHomeOpen(SPACES_HOME_OPEN_ON_ENTRY);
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

  /**
   * Exclui a própria conta e todos os dados dela. Confirmação forte: digitar
   * o e-mail da conta e a senha atual (reauthentica antes de excluir). A
   * exclusão em si é a função delete_own_account no banco
   * (supabase/conta.sql), que só apaga a conta de quem está logado.
   */
  async function deleteAccount(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !user || deleteBusy) return;
    setDeleteError("");
    if (!matchesDeleteConfirmation(deleteEmail, user.email)) {
      setDeleteError(
        "Digite o e-mail exato desta conta para confirmar a exclusão.",
      );
      return;
    }
    setDeleteBusy(true);
    try {
      const { error: reauthError } =
        await supabase.auth.signInWithPassword({
          email: user.email,
          password: deletePassword,
        });
      if (reauthError) {
        setDeleteError(
          "Senha incorreta. A conta não foi excluída. Confira e tente de novo.",
        );
        return;
      }
      const { error: deleteErrorRpc } = await supabase.rpc(
        "delete_own_account",
      );
      if (deleteErrorRpc) {
        setDeleteError(
          isMissingDeleteFunctionError(deleteErrorRpc.message)
            ? "A exclusão ainda não está ativada no banco. Rode o script supabase/conta.sql no SQL Editor do Supabase e tente de novo. Nada foi excluído."
            : `Não foi possível excluir a conta. Nada foi excluído. Detalhe: ${deleteErrorRpc.message}`,
        );
        return;
      }
      window.localStorage.removeItem(`${IMPORTED_KEY_PREFIX}${user.id}`);
      setDeletePassword("");
      setDeleteEmail("");
      setShowDeleteAccount(false);
      // A conta não existe mais: encerra a sessão local e volta à entrada.
      await supabase.auth.signOut({ scope: "local" });
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? `Não foi possível excluir a conta. Nada foi excluído. Detalhe: ${err.message}`
          : "Não foi possível excluir a conta. Nada foi excluído.",
      );
    } finally {
      setDeleteBusy(false);
    }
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

  /* ---------------------------------------------------------------- */
  /* Exportação e importação de backup (Sprint 6)                      */
  /*                                                                   */
  /* Exportar baixa um JSON com todos os dados. Importar primeiro     */
  /* valida o arquivo e mostra o resumo; nada muda até a pessoa       */
  /* escolher mesclar (não apaga nada) ou substituir (apaga os dados  */
  /* atuais, só após confirmação explícita).                           */
  /* ---------------------------------------------------------------- */

  function exportBackup() {
    const blob = new Blob([JSON.stringify(buildBackup(state), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = backupFileName();
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setBackupError("");
    setBackupNotice(
      "Backup exportado. Guarde o arquivo num lugar seguro: ele contém todos os seus dados.",
    );
  }

  async function readBackupFile(file: File) {
    setBackupNotice("");
    setBackupError("");
    setBackupCandidate(null);
    if (file.size > 10 * 1024 * 1024) {
      setBackupError("Este arquivo é grande demais para um backup do DY Tech Space (limite de 10 MB). Nada foi importado.");
      return;
    }
    try {
      const parsed = parseBackup(await file.text());
      if (!parsed.ok) {
        setBackupError(parsed.error);
        return;
      }
      setBackupCandidate({
        state: parsed.state,
        counts: parsed.counts,
        exportedAt: parsed.exportedAt,
        fileName: file.name,
      });
    } catch {
      setBackupError("Não foi possível ler este arquivo. Tente de novo com o JSON exportado pelo app.");
    }
  }

  async function applyBackup(mode: "merge" | "replace") {
    if (!backupCandidate || backupBusy) return;
    const imported = backupCandidate.state;
    if (mode === "replace") {
      const current = countBackup(state);
      const confirmed = window.confirm(
        `Substituir tudo pelo backup?\n\nOs dados atuais (${current.spaces} espaço(s), ${current.tasks} item(ns), ${current.notes} nota(s)) serão apagados e trocados pelos do arquivo.\n\nSe ainda não exportou um backup dos dados atuais, cancele e exporte antes.`,
      );
      if (!confirmed) return;
    }
    setBackupBusy(true);
    setBackupError("");
    setBackupNotice("");
    try {
      if (cloudMode) {
        if (!user) throw new Error("Entre na sua conta para importar o backup.");
        const oldSpaceIds = state.spaces.map((space) => space.id);
        // Importa primeiro, com ids novos: se algo falhar no meio, os
        // dados atuais continuam intactos.
        await cloud.importLocalState(user.id, {
          ...imported,
          dashboardPrefs:
            mode === "merge" ? state.dashboardPrefs : imported.dashboardPrefs,
        });
        if (mode === "replace") {
          for (const spaceId of oldSpaceIds) {
            await cloud.deleteSpace(spaceId);
          }
        }
        setState(await cloud.fetchCloudState());
      } else if (mode === "merge") {
        setState((current) => mergeBackup(current, imported, uid));
      } else {
        setState(imported);
      }
      setBackupCandidate(null);
      setView("dashboard");
      setBackupNotice(
        mode === "merge"
          ? "Backup mesclado: os registros do arquivo entraram como cópias e nada do que já existia foi apagado."
          : "Backup restaurado: os dados atuais foram substituídos pelos do arquivo.",
      );
    } catch (err) {
      setBackupError(
        err instanceof Error
          ? `Não foi possível importar o backup. ${err.message}`
          : "Não foi possível importar o backup. Tente de novo.",
      );
      if (cloudMode) {
        try {
          setState(await cloud.fetchCloudState(state.selectedSpaceId));
        } catch {
          // Mantém a tela atual junto do aviso de erro.
        }
      }
    } finally {
      setBackupBusy(false);
    }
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
  const spacePlanIds = useMemo(
    () => new Set(spacePlans.map((plan) => plan.id)),
    [spacePlans],
  );
  const spaceSessions = useMemo(
    () => state.sessions.filter((session) => spacePlanIds.has(session.planId)),
    [spacePlanIds, state.sessions],
  );
  const spaceAllSnippets = useMemo(
    () =>
      state.snippets.filter(
        (snippet) => snippet.spaceId === selectedSpace?.id,
      ),
    [selectedSpace?.id, state.snippets],
  );
  const snippetLanguages = useMemo(
    () =>
      [...new Set(spaceAllSnippets.map((snippet) => snippet.language))].sort(
        (a, b) => a.localeCompare(b, "pt-BR"),
      ),
    [spaceAllSnippets],
  );
  const snippetTagOptions = useMemo(
    () =>
      [...new Set(spaceAllSnippets.flatMap((snippet) => snippet.tags))].sort(
        (a, b) => a.localeCompare(b, "pt-BR"),
      ),
    [spaceAllSnippets],
  );
  const spaceSnippets = useMemo(
    () =>
      spaceAllSnippets.filter((snippet) => {
        if (
          snippetLanguageFilter !== "all" &&
          snippet.language !== snippetLanguageFilter
        ) {
          return false;
        }
        if (
          snippetTagFilter !== "all" &&
          !snippet.tags.includes(snippetTagFilter)
        ) {
          return false;
        }
        return matchesSearch(
          [
            snippet.title,
            snippet.language,
            snippet.code,
            snippet.note,
            snippet.tags.join(" "),
          ].join(" "),
          snippetSearch,
        );
      }),
    [
      snippetLanguageFilter,
      snippetSearch,
      snippetTagFilter,
      spaceAllSnippets,
    ],
  );

  const spaceNotes = useMemo(
    () =>
      state.notes
        .filter((note) => note.spaceId === selectedSpace?.id)
        .sort(
          (a, b) =>
            Number(b.pinned) - Number(a.pinned) ||
            b.updatedAt.localeCompare(a.updatedAt),
        ),
    [selectedSpace?.id, state.notes],
  );
  const noteTagOptions = useMemo(
    () =>
      [...new Set(spaceNotes.flatMap((note) => note.tags))].sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
      ),
    [spaceNotes],
  );
  const visibleNotes = useMemo(
    () =>
      spaceNotes.filter((note) => {
        if (noteTagFilter !== "all" && !note.tags.includes(noteTagFilter)) {
          return false;
        }
        return matchesSearch(
          [note.title, note.content, note.tags.join(" ")].join(" "),
          noteSearch,
        );
      }),
    [noteSearch, noteTagFilter, spaceNotes],
  );
  const openNote = spaceNotes.find((note) => note.id === openNoteId);

  // Sprint 4: busca global em todos os espaços, sem acento/caixa,
  // agrupada por tipo com limite por grupo.
  const globalResults = useMemo(() => {
    const query = globalSearch.trim();
    if (normalizeSearchText(query).length < 2) return [];
    const spaceName = (spaceId: string) =>
      state.spaces.find((space) => space.id === spaceId)?.name ?? "";
    const limit = 5;
    const groups: {
      label: string;
      items: {
        key: string;
        title: string;
        detail: string;
        spaceId: string;
        view: View;
        targetId: string;
      }[];
    }[] = [
      {
        label: "Itens do backlog",
        items: state.tasks
          .filter((task) =>
            matchesSearch(
              [task.title, ITEM_TYPE_LABEL[task.itemType], task.tags.join(" ")].join(" "),
              query,
            ),
          )
          .slice(0, limit)
          .map((task) => ({
            key: `task-${task.id}`,
            title: task.title,
            detail: `${spaceName(task.spaceId)} · ${ITEM_TYPE_LABEL[task.itemType]} · ${TASK_STATUS_LABEL[task.status]}`,
            spaceId: task.spaceId,
            view: "backlog" as View,
            targetId: task.id,
          })),
      },
      {
        label: "Projetos",
        items: state.projects
          .filter((project) =>
            matchesSearch(
              [project.title, project.description, project.area, project.stack, project.nextStep].join(" "),
              query,
            ),
          )
          .slice(0, limit)
          .map((project) => ({
            key: `project-${project.id}`,
            title: project.title,
            detail: `${spaceName(project.spaceId)} · ${PROJECT_TYPE_LABEL[project.type]} · ${project.area}`,
            spaceId: project.spaceId,
            view: "projects" as View,
            targetId: project.id,
          })),
      },
      {
        label: "Trilhas de estudo",
        items: state.plans
          .filter((plan) =>
            matchesSearch([plan.title, plan.description, plan.area].join(" "), query),
          )
          .slice(0, limit)
          .map((plan) => ({
            key: `plan-${plan.id}`,
            title: plan.title,
            detail: `${spaceName(plan.spaceId)} · ${plan.area}`,
            spaceId: plan.spaceId,
            view: "plans" as View,
            targetId: plan.id,
          })),
      },
      {
        label: "Itens de estudo",
        items: state.plans
          .flatMap((plan) =>
            plan.items
              .filter((item) => matchesSearch(item.title, query))
              .map((item) => ({ plan, item })),
          )
          .slice(0, limit)
          .map(({ plan, item }) => ({
            key: `study-item-${item.id}`,
            title: item.title,
            detail: `${spaceName(plan.spaceId)} · trilha ${plan.title} · ${STUDY_STATUS_LABEL[item.status]}`,
            spaceId: plan.spaceId,
            view: "plans" as View,
            targetId: plan.id,
          })),
      },
      {
        label: "Notas",
        items: state.notes
          .filter((note) =>
            matchesSearch(
              [note.title, note.content, note.tags.join(" ")].join(" "),
              query,
            ),
          )
          .slice(0, limit)
          .map((note) => ({
            key: `note-${note.id}`,
            title: note.title,
            detail: `${spaceName(note.spaceId)}${note.pinned ? " · fixada" : ""}${note.tags.length ? ` · #${note.tags.join(" #")}` : ""}`,
            spaceId: note.spaceId,
            view: "notes" as View,
            targetId: note.id,
          })),
      },
      {
        label: "Snippets",
        items: state.snippets
          .filter((snippet) =>
            matchesSearch(
              [snippet.title, snippet.language, snippet.code, snippet.note, snippet.tags.join(" ")].join(" "),
              query,
            ),
          )
          .slice(0, limit)
          .map((snippet) => ({
            key: `snippet-${snippet.id}`,
            title: snippet.title,
            detail: `${spaceName(snippet.spaceId)} · ${snippet.language}${snippet.tags.length ? ` · #${snippet.tags.join(" #")}` : ""}`,
            spaceId: snippet.spaceId,
            view: "snippets" as View,
            targetId: snippet.id,
          })),
      },
    ];
    return groups.filter((group) => group.items.length > 0);
  }, [globalSearch, state]);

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
        if (!matchesProjectFilter(task, projectFilter)) {
          return false;
        }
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
    projectFilter,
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

  // Visão geral é do espaço selecionado: métricas, próximas tarefas e
  // planos abaixo derivam só das listas do espaço (space*), nunca do
  // estado global — espaço novo mostra tudo zerado, sem dado de outro.
  const openTasks = spaceTasks.filter((task) => task.status !== "done");
  const doneTasks = spaceTasks.filter((task) => task.status === "done");
  const activeProjects = spaceProjects.filter(
    (project) => project.status === "em_andamento",
  );
  const labCount = spaceProjects.filter(
    (project) => project.type === "laboratorio",
  ).length;
  const totalStudyItems = spacePlans.reduce(
    (total, plan) => total + plan.items.length,
    0,
  );
  const doneStudyItems = spacePlans.reduce(
    (total, plan) =>
      total + plan.items.filter((item) => item.status === "concluido").length,
    0,
  );
  const studyProgress =
    totalStudyItems === 0
      ? 0
      : Math.round((doneStudyItems / totalStudyItems) * 100);

  // Sprint 3: semana de estudo (segunda a domingo), gráfico de 7 dias,
  // sequência e revisões pendentes do espaço selecionado.
  const weekRange = currentWeekRange();
  const weekStudyMinutes = minutesBetween(
    spaceSessions,
    weekRange.start,
    weekRange.end,
  );
  const weekGoalTotal = spacePlans.reduce(
    (total, plan) => total + plan.weeklyGoalMinutes,
    0,
  );
  const studyChart = lastSevenDays(spaceSessions);
  const studyChartMax = Math.max(...studyChart.map((day) => day.minutes), 1);
  const currentStreak = studyStreak(spaceSessions);
  const planWeekMinutes = (planId: string) =>
    minutesBetween(
      spaceSessions.filter((session) => session.planId === planId),
      weekRange.start,
      weekRange.end,
    );
  const pendingReviews = spacePlans
    .flatMap((plan) =>
      plan.items
        .filter((item) => item.reviewDate && item.reviewDate <= today)
        .map((item) => ({ plan, item })),
    )
    .sort((a, b) => a.item.reviewDate.localeCompare(b.item.reviewDate));
  const upcomingReviews = spacePlans.reduce(
    (total, plan) =>
      total +
      plan.items.filter((item) => item.reviewDate && item.reviewDate > today)
        .length,
    0,
  );
  const recentSessions = [...spaceSessions]
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    )
    .slice(0, 10);
  const sessionPlan =
    spacePlans.find((plan) => plan.id === sessionPlanId) ?? spacePlans[0];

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
    [spaceTasks],
  );

  // Sprint 5: lembretes do espaço selecionado (prazos vencendo,
  // revisões pendentes e itens abertos da sprint atual).
  const reminderDueTasks = spaceTasks
    .filter(
      (task) =>
        task.status !== "done" && task.dueDate && task.dueDate <= today,
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const reminderTotal =
    reminderDueTasks.length +
    pendingReviews.length +
    currentSprintOpen.length;

  // Sprint 5: gráfico de itens concluídos por dia (últimos 7 dias,
  // pela data de conclusão) e distribuição por status do espaço.
  const completedChart = lastSevenDays([]).map((day) => ({
    ...day,
    count: spaceTasks.filter(
      (task) =>
        task.completedAt &&
        toISODate(new Date(task.completedAt)) === day.date,
    ).length,
  }));
  const completedChartMax = Math.max(
    ...completedChart.map((day) => day.count),
    1,
  );
  const statusDistribution = STATUS_ORDER.map((status) => ({
    status,
    count: spaceTasks.filter((task) => task.status === status).length,
  }));
  const statusDistributionMax = Math.max(
    ...statusDistribution.map((item) => item.count),
    1,
  );

  // Sprint 5: projetos do espaço com link de repositório do GitHub.
  const githubProjects = spaceProjects
    .map((project) => ({ project, repoRef: parseGithubRepo(project.link) }))
    .filter(
      (item): item is { project: Project; repoRef: GithubRepoRef } =>
        item.repoRef !== null,
    );

  // Permissão de notificação atual (só existe no navegador).
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  /**
   * Lembrete ao abrir o app: se a pessoa autorizou notificações e há
   * algo vencendo, dispara UM resumo por dia (guardado no navegador).
   * Não é push com o app fechado — isso exigiria servidor de push.
   */
  useEffect(() => {
    if (!loaded || reminderNotifiedRef.current) return;
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted" || reminderTotal === 0) return;
    let lastNotified = "";
    try {
      lastNotified = window.localStorage.getItem(REMINDER_NOTIFIED_KEY) ?? "";
    } catch {
      // Sem armazenamento, o ref abaixo ainda evita repetir nesta abertura.
    }
    if (lastNotified === today) return;
    reminderNotifiedRef.current = true;
    const parts: string[] = [];
    if (reminderDueTasks.length > 0) {
      parts.push(`${reminderDueTasks.length} prazo(s) vencendo`);
    }
    if (pendingReviews.length > 0) {
      parts.push(`${pendingReviews.length} revisão(ões) pendente(s)`);
    }
    if (currentSprintOpen.length > 0) {
      parts.push(`${currentSprintOpen.length} item(ns) na sprint atual`);
    }
    const body = parts.join(" · ");
    const markNotified = () => {
      try {
        window.localStorage.setItem(REMINDER_NOTIFIED_KEY, today);
      } catch {
        // Segue sem guardar; no máximo repete na próxima abertura.
      }
    };
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.ready
        .then((registration) =>
          registration.showNotification("DY Tech Space — lembretes de hoje", {
            body,
            icon: "/icons/icon-192.png",
            badge: "/icons/icon-192.png",
            tag: "dy-tech-space-lembretes",
          }),
        )
        .then(markNotified)
        .catch(() => {
          try {
            new Notification("DY Tech Space — lembretes de hoje", { body });
            markNotified();
          } catch {
            // Notificação é um extra: falhar aqui não quebra o app.
          }
        });
    } else {
      try {
        new Notification("DY Tech Space — lembretes de hoje", { body });
        markNotified();
      } catch {
        // Idem: sem notificação, o painel de lembretes continua na tela.
      }
    }
  }, [
    loaded,
    notificationPermission,
    reminderTotal,
    reminderDueTasks.length,
    pendingReviews.length,
    currentSprintOpen.length,
    today,
  ]);

  async function enableReminders() {
    if (
      typeof window === "undefined" ||
      !("Notification" in (window as unknown as Record<string, unknown>))
    ) {
      window.alert(
        "Este navegador não suporta notificações. O painel de lembretes continua disponível na Visão geral.",
      );
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    if (permission === "granted") {
      // Permite o resumo de hoje ainda nesta abertura.
      reminderNotifiedRef.current = false;
      try {
        window.localStorage.removeItem(REMINDER_NOTIFIED_KEY);
      } catch {
        // Sem armazenamento, o efeito decide pelo ref.
      }
    }
  }

  /** Salva a preferência do dashboard no estado e na conta (nuvem). */
  function updateDashboardPrefs(prefs: DashboardPrefs) {
    const normalized = normalizeDashboardPrefs(prefs);
    setState((current) => ({ ...current, dashboardPrefs: normalized }));
    syncCloud((userId) => cloud.saveDashboardPrefs(userId, normalized));
  }

  function toggleDashboardHidden(id: string) {
    const prefs = state.dashboardPrefs;
    updateDashboardPrefs({
      order: prefs.order,
      hidden: prefs.hidden.includes(id)
        ? prefs.hidden.filter((item) => item !== id)
        : [...prefs.hidden, id],
    });
  }

  function moveDashboardWidget(id: DashboardWidgetId, direction: -1 | 1) {
    const order = [...state.dashboardPrefs.order];
    const index = order.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    updateDashboardPrefs({ order, hidden: state.dashboardPrefs.hidden });
  }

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
    setTaskRecurrence("nenhuma");
    setEditingTaskId("");
  }

  /** Limpa buscas, filtros e formulários do espaço anterior. */
  function resetSpaceScopedUi() {
    resetTaskForm();
    resetProjectForm();
    setBacklogSearch("");
    setBacklogStatus("all");
    setBacklogType("all");
    setBacklogPriority("all");
    setBacklogTag("all");
    setBacklogSprint("all");
    setProjectFilter("all");
    setSnippetSearch("");
    setSnippetLanguageFilter("all");
    setSnippetTagFilter("all");
    resetSnippetForm();
    setNoteSearch("");
    setNoteTagFilter("all");
    setOpenNoteId("");
    resetNoteForm();
    setSessionPlanId("");
    setSessionItemId("");
  }

  function selectSpace(spaceId: string) {
    // Trocar de espaço no meio de uma edição cancela a edição, para
    // os dados de um espaço não vazarem para o formulário do outro.
    if (editingSpaceId && editingSpaceId !== spaceId) {
      resetSpaceForm();
      setShowSpaceForm(false);
    }
    resetSpaceScopedUi();
    setSpacesHomeOpen(false);
    setState((current) => ({ ...current, selectedSpaceId: spaceId }));
  }

  /** Marca clicável: volta para a grade de espaços em quadrados. */
  function openSpacesHome() {
    setSpacesHomeOpen(true);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  /** Botão "Criar mais" da grade: abre o formulário de novo espaço nela. */
  function startCreateSpaceFromHome() {
    resetSpaceForm();
    setShowSpaceForm(true);
  }

  function resetSpaceForm() {
    setEditingSpaceId("");
    setSpaceName("");
    setSpaceDescription("");
    setSpaceSymbol("");
    setSpaceColor(COLOR_PRESETS[0]);
    setSpaceFormError("");
  }

  function startEditSpace(space: Space) {
    setEditingSpaceId(space.id);
    setSpaceName(space.name);
    setSpaceDescription(space.description);
    setSpaceSymbol(displaySpaceSymbol(space));
    setSpaceColor(space.color);
    setSpaceFormError("");
    setShowSpaceForm(true);
    document
      .getElementById("formulario-espaco")
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  /** Cria um espaço novo ou salva a edição aberta no formulário. */
  function saveSpace(event: FormEvent) {
    event.preventDefault();
    // Clique duplo ou Enter repetido não cria nem salva duas vezes.
    if (savingSpaceRef.current) return;
    const name = spaceName.trim();
    const error = validateSpaceName(name, state.spaces, editingSpaceId);
    if (error) {
      setSpaceFormError(error);
      return;
    }
    savingSpaceRef.current = true;
    const fields = {
      name,
      description: spaceDescription.trim() || "Espaço personalizado.",
      color: spaceColor,
      symbol: normalizeSpaceSymbol(spaceSymbol, name),
    };

    if (editingSpaceId) {
      const updated = state.spaces.find((space) => space.id === editingSpaceId);
      if (!updated) {
        savingSpaceRef.current = false;
        resetSpaceForm();
        setShowSpaceForm(false);
        return;
      }
      const space = { ...updated, ...fields };
      setState((current) => ({
        ...current,
        spaces: current.spaces.map((item) =>
          item.id === space.id ? space : item,
        ),
      }));
      syncCloud(() => cloud.updateSpace(space));
      resetSpaceForm();
      setShowSpaceForm(false);
      savingSpaceRef.current = false;
      return;
    }

    const space = {
      id: uid(),
      ...fields,
      createdAt: new Date().toISOString(),
    };
    resetSpaceScopedUi();
    setState((current) => ({
      ...current,
      spaces: [...current.spaces, space],
      selectedSpaceId: space.id,
    }));
    syncCloud((userId) => cloud.insertSpace(userId, space));
    resetSpaceForm();
    setShowSpaceForm(false);
    setSpacesHomeOpen(false);
    setView("dashboard");
    savingSpaceRef.current = false;
  }

  function deleteSpace(spaceId: string) {
    const space = state.spaces.find((item) => item.id === spaceId);
    if (!space) return;
    const isLastSpace = state.spaces.length === 1;
    const where = cloudMode ? "da sua conta na nuvem" : "deste navegador";
    const confirmed = window.confirm(
      isLastSpace
        ? `Excluir o espaço "${space.name}"? Ele é o único espaço: projetos, tarefas, planos, snippets e notas dele serão apagados ${where} e o DY Tech Space voltará à tela inicial vazia.`
        : `Excluir o espaço "${space.name}"? Projetos, tarefas, planos, snippets e notas dele também serão apagados ${where}.`,
    );
    if (!confirmed) return;

    setTaskProjectId("");
    setSnippetSearch("");
    if (editingSpaceId === spaceId) {
      resetSpaceForm();
      setShowSpaceForm(false);
    }
    if (isLastSpace) setView("dashboard");
    setState((current) => {
      const spaces = current.spaces.filter((item) => item.id !== spaceId);
      return {
        spaces,
        projects: current.projects.filter((project) => project.spaceId !== spaceId),
        tasks: current.tasks.filter((task) => task.spaceId !== spaceId),
        plans: current.plans.filter((plan) => plan.spaceId !== spaceId),
        sessions: current.sessions.filter((session) =>
          current.plans.some(
            (plan) => plan.id === session.planId && plan.spaceId !== spaceId,
          ),
        ),
        snippets: current.snippets.filter((snippet) => snippet.spaceId !== spaceId),
        notes: current.notes.filter((note) => note.spaceId !== spaceId),
        dashboardPrefs: current.dashboardPrefs,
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
      "Apagar os dados locais e recomeçar? Isso apaga todos os espaços, projetos, tarefas, planos de estudo, snippets e notas salvos neste navegador, sem volta, e o DY Tech Space volta à tela inicial vazia.",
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
    resetSpaceForm();
    setTaskProjectId("");
    setSnippetSearch("");
    setItemDrafts({});
  }

  function resetProjectForm() {
    setEditingProjectId("");
    setProjectFormError("");
    setProjectTitle("");
    setProjectDescription("");
    setProjectArea("");
    setProjectType("projeto");
    setProjectStatus("ideia");
    setProjectNextStep("");
    setProjectStack("");
    setProjectLink("");
  }

  function startEditProject(project: Project) {
    setEditingProjectId(project.id);
    setProjectFormError("");
    setProjectTitle(project.title);
    setProjectDescription(project.description);
    setProjectArea(project.area);
    setProjectType(project.type);
    setProjectStatus(project.status);
    setProjectNextStep(project.nextStep);
    setProjectStack(project.stack);
    setProjectLink(project.link);
    document
      .getElementById("formulario-projeto")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /** Cria projeto/laboratório ou salva a edição aberta no formulário. */
  function saveProject(event: FormEvent) {
    event.preventDefault();
    const title = projectTitle.trim();
    if (!title || !selectedSpace) return;
    const link = normalizeExternalUrl(projectLink);
    if (projectLink.trim() && !link) {
      setProjectFormError(
        "O link precisa ser um endereço válido (ex.: github.com/usuario/repo). Corrija ou deixe o campo vazio.",
      );
      return;
    }
    const fields = {
      title,
      description: projectDescription.trim(),
      area: projectArea.trim() || "Geral",
      type: projectType,
      status: projectStatus,
      nextStep: projectNextStep.trim(),
      stack: projectStack.trim(),
      link,
    };
    const existing = state.projects.find(
      (project) => project.id === editingProjectId,
    );
    if (existing) {
      const updated: Project = { ...existing, ...fields };
      setState((current) => ({
        ...current,
        projects: current.projects.map((project) =>
          project.id === updated.id ? updated : project,
        ),
      }));
      syncCloud(() => cloud.updateProject(updated));
    } else {
      const project: Project = {
        id: uid(),
        spaceId: selectedSpace.id,
        ...fields,
        createdAt: new Date().toISOString(),
      };
      setState((current) => ({
        ...current,
        projects: [project, ...current.projects],
      }));
      syncCloud((userId) => cloud.insertProject(userId, project));
    }
    resetProjectForm();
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
    if (projectFilter === project.id) setProjectFilter("all");
    if (editingProjectId === project.id) resetProjectForm();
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
      recurrence: taskRecurrence,
    };

    if (editingTaskId) {
      const existing = state.tasks.find((task) => task.id === editingTaskId);
      if (!existing) {
        resetTaskForm();
        return;
      }
      const updated: Task = {
        ...existing,
        ...fields,
        completedAt:
          fields.status === "done"
            ? existing.status === "done"
              ? existing.completedAt
              : new Date().toISOString()
            : null,
      };
      // Concluir item recorrente pela edição também gera a próxima
      // ocorrência — só na transição de não concluído para concluído.
      const nextOccurrence =
        existing.status !== "done" && updated.status === "done"
          ? buildNextOccurrence(updated, uid(), new Date().toISOString())
          : null;
      setState((current) => ({
        ...current,
        tasks: [
          ...(nextOccurrence ? [nextOccurrence] : []),
          ...current.tasks.map((task) =>
            task.id === updated.id ? updated : task,
          ),
        ],
      }));
      syncCloud(() => cloud.updateTask(updated));
      if (nextOccurrence) {
        syncCloud((userId) => cloud.insertTask(userId, nextOccurrence));
        setRecurrenceNotice(
          `Item concluído. Próxima ocorrência de "${updated.title}" criada para ${formatDueDate(nextOccurrence.dueDate)}.`,
        );
      }
    } else {
      const task: Task = {
        id: uid(),
        spaceId: selectedSpace.id,
        createdAt: new Date().toISOString(),
        completedAt:
          fields.status === "done" ? new Date().toISOString() : null,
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
    setTaskRecurrence(task.recurrence);
    setView("backlog");
  }

  /**
   * Troca o status de um item (backlog e board). Concluir grava a data
   * de conclusão e, se o item for recorrente, cria a próxima ocorrência
   * — apenas na transição de não concluído para concluído, para
   * alternar o status de um item já concluído não duplicar nada.
   */
  function changeTaskStatus(task: Task, status: TaskStatus) {
    const existing = state.tasks.find((item) => item.id === task.id) ?? task;
    if (existing.status === status) return;
    const updated: Task = {
      ...existing,
      status,
      completedAt:
        status === "done" ? new Date().toISOString() : null,
    };
    const nextOccurrence =
      existing.status !== "done" && status === "done"
        ? buildNextOccurrence(updated, uid(), new Date().toISOString())
        : null;
    setState((current) => ({
      ...current,
      tasks: [
        ...(nextOccurrence ? [nextOccurrence] : []),
        ...current.tasks.map((item) =>
          item.id === updated.id ? updated : item,
        ),
      ],
    }));
    syncCloud(() =>
      cloud.updateTaskStatus(updated.id, status, updated.completedAt),
    );
    if (nextOccurrence) {
      syncCloud((userId) => cloud.insertTask(userId, nextOccurrence));
      setRecurrenceNotice(
        `Item concluído. Próxima ocorrência de "${updated.title}" criada para ${formatDueDate(nextOccurrence.dueDate)}.`,
      );
    }
  }

  function moveTask(task: Task, direction: -1 | 1) {
    const currentIndex = STATUS_ORDER.indexOf(task.status);
    const nextStatus = STATUS_ORDER[currentIndex + direction];
    if (!nextStatus) return;
    changeTaskStatus(task, nextStatus);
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
      weeklyGoalMinutes: normalizeWeeklyGoal(planGoal),
      items: [],
      createdAt: new Date().toISOString(),
    };
    setState((current) => ({ ...current, plans: [plan, ...current.plans] }));
    syncCloud((userId) => cloud.insertPlan(userId, plan));
    setPlanTitle("");
    setPlanDescription("");
    setPlanArea("");
    setPlanGoal(String(DEFAULT_WEEKLY_GOAL_MINUTES));
  }

  function savePlanGoal(plan: StudyPlan) {
    const weeklyGoalMinutes = normalizeWeeklyGoal(
      goalDrafts[plan.id] ?? String(plan.weeklyGoalMinutes),
    );
    setState((current) => ({
      ...current,
      plans: current.plans.map((item) =>
        item.id === plan.id ? { ...item, weeklyGoalMinutes } : item,
      ),
    }));
    syncCloud(() => cloud.updatePlanGoal(plan.id, weeklyGoalMinutes));
  }

  function addPlanItem(event: FormEvent, planId: string) {
    event.preventDefault();
    const title = (itemDrafts[planId] ?? "").trim();
    if (!title) return;
    const rawLink = (itemLinkDrafts[planId] ?? "").trim();
    const materialUrl = normalizeMaterialUrl(rawLink);
    if (rawLink && !materialUrl) {
      window.alert(
        "Link do material inválido. Cole um endereço http:// ou https:// válido, ou deixe o campo vazio.",
      );
      return;
    }

    const item: StudyItem = {
      id: uid(),
      title,
      status: "a_fazer",
      materialUrl,
      reviewDate: "",
    };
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
    setItemLinkDrafts((current) => ({ ...current, [planId]: "" }));
    syncCloud((userId) => cloud.insertStudyItem(userId, planId, item, sortOrder));
  }

  function updatePlanItem(planId: string, updated: StudyItem) {
    setState((current) => ({
      ...current,
      plans: current.plans.map((plan) =>
        plan.id === planId
          ? {
              ...plan,
              items: plan.items.map((item) =>
                item.id === updated.id ? updated : item,
              ),
            }
          : plan,
      ),
    }));
    syncCloud(() => cloud.updateStudyItem(updated));
  }

  function changePlanItemStatus(
    planId: string,
    item: StudyItem,
    status: StudyItemStatus,
  ) {
    updatePlanItem(planId, { ...item, status });
  }

  /** Agenda a próxima revisão para daqui a N dias (ou limpa com null). */
  function scheduleReview(planId: string, item: StudyItem, days: number | null) {
    updatePlanItem(planId, {
      ...item,
      reviewDate: days === null ? "" : addDaysISO(today, days),
    });
  }

  /**
   * Revisão feita: ou reagenda para daqui a 7 dias (repetição espaçada
   * simples) ou encerra as revisões deste item. A escolha é do botão.
   */
  function editItemMaterial(planId: string, item: StudyItem) {
    const raw = window.prompt(
      "Link do material (http:// ou https://). Deixe vazio para remover.",
      item.materialUrl,
    );
    if (raw === null) return;
    const materialUrl = normalizeMaterialUrl(raw);
    if (raw.trim() && !materialUrl) {
      window.alert("Link inválido. Cole um endereço http:// ou https:// válido.");
      return;
    }
    updatePlanItem(planId, { ...item, materialUrl });
  }

  function completeReview(planId: string, item: StudyItem, againIn7Days: boolean) {
    updatePlanItem(planId, {
      ...item,
      reviewDate: againIn7Days ? addDaysISO(today, 7) : "",
    });
  }

  function createSession(event: FormEvent) {
    event.preventDefault();
    if (!sessionPlan) return;
    const minutes = normalizeSessionMinutes(sessionMinutes);
    const date = normalizeDateISO(sessionDate) || today;
    if (minutes <= 0) {
      window.alert("Informe quantos minutos você estudou (maior que zero).");
      return;
    }
    const itemId = sessionPlan.items.some((item) => item.id === sessionItemId)
      ? sessionItemId
      : "";
    const session: StudySession = {
      id: uid(),
      planId: sessionPlan.id,
      itemId,
      date,
      minutes,
      note: sessionNote.trim(),
      createdAt: new Date().toISOString(),
    };
    setState((current) => ({
      ...current,
      sessions: [session, ...current.sessions],
    }));
    syncCloud((userId) => cloud.insertStudySession(userId, session));
    setSessionNote("");
  }

  function deleteSession(session: StudySession) {
    setState((current) => ({
      ...current,
      sessions: current.sessions.filter((item) => item.id !== session.id),
    }));
    syncCloud(() => cloud.deleteStudySession(session.id));
  }

  function deletePlanItem(planId: string, itemId: string) {
    setState((current) => ({
      ...current,
      plans: current.plans.map((plan) =>
        plan.id === planId
          ? { ...plan, items: plan.items.filter((item) => item.id !== itemId) }
          : plan,
      ),
      // As sessões do item continuam contando para a trilha, sem item.
      sessions: current.sessions.map((session) =>
        session.itemId === itemId ? { ...session, itemId: "" } : session,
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
      sessions: current.sessions.filter((session) => session.planId !== plan.id),
    }));
    syncCloud(() => cloud.deletePlan(plan.id));
  }

  function resetSnippetForm() {
    setSnippetTitle("");
    setSnippetLanguage("");
    setSnippetCode("");
    setSnippetNote("");
    setSnippetTags("");
    setEditingSnippetId("");
  }

  function startEditSnippet(snippet: Snippet) {
    setEditingSnippetId(snippet.id);
    setSnippetTitle(snippet.title);
    setSnippetLanguage(snippet.language);
    setSnippetCode(snippet.code);
    setSnippetNote(snippet.note);
    setSnippetTags(snippet.tags.join(", "));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function saveSnippet(event: FormEvent) {
    event.preventDefault();
    const title = snippetTitle.trim();
    const code = snippetCode.trim();
    if (!title || !code || !selectedSpace) return;

    const fields = {
      title,
      language: snippetLanguage.trim() || "texto",
      code,
      note: snippetNote.trim(),
      tags: parseTags(snippetTags),
    };
    if (editingSnippetId) {
      const existing = state.snippets.find(
        (snippet) => snippet.id === editingSnippetId,
      );
      if (!existing) return;
      const updated: Snippet = { ...existing, ...fields };
      setState((current) => ({
        ...current,
        snippets: current.snippets.map((snippet) =>
          snippet.id === updated.id ? updated : snippet,
        ),
      }));
      syncCloud(() => cloud.updateSnippet(updated));
    } else {
      const snippet: Snippet = {
        id: uid(),
        spaceId: selectedSpace.id,
        ...fields,
        createdAt: new Date().toISOString(),
      };
      setState((current) => ({
        ...current,
        snippets: [snippet, ...current.snippets],
      }));
      syncCloud((userId) => cloud.insertSnippet(userId, snippet));
    }
    resetSnippetForm();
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
    if (editingSnippetId === snippet.id) resetSnippetForm();
    setState((current) => ({
      ...current,
      snippets: current.snippets.filter((item) => item.id !== snippet.id),
    }));
    syncCloud(() => cloud.deleteSnippet(snippet.id));
  }

  function resetNoteForm() {
    setNoteTitle("");
    setNoteContent("");
    setNoteTags("");
    setNoteLink("");
    setNotePinned(false);
    setEditingNoteId("");
    setNotePreview(false);
  }

  function startEditNote(note: Note) {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNoteTags(note.tags.join(", "));
    setNoteLink(note.link);
    setNotePinned(note.pinned);
    setNotePreview(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function saveNote(event: FormEvent) {
    event.preventDefault();
    const title = noteTitle.trim();
    if (!title || !selectedSpace) return;
    const link = normalizeMaterialUrl(noteLink);
    if (noteLink.trim() && !link) {
      window.alert(
        "O link da nota precisa ser um endereço http ou https válido. Corrija ou deixe o campo vazio.",
      );
      return;
    }
    const now = new Date().toISOString();
    const fields = {
      title,
      content: noteContent,
      tags: parseTags(noteTags),
      link,
      pinned: notePinned,
      updatedAt: now,
    };
    if (editingNoteId) {
      const existing = state.notes.find((note) => note.id === editingNoteId);
      if (!existing) return;
      const updated: Note = { ...existing, ...fields };
      setState((current) => ({
        ...current,
        notes: current.notes.map((note) =>
          note.id === updated.id ? updated : note,
        ),
      }));
      syncCloud(() => cloud.updateNote(updated));
      setOpenNoteId(updated.id);
    } else {
      const note: Note = {
        id: uid(),
        spaceId: selectedSpace.id,
        ...fields,
        createdAt: now,
      };
      setState((current) => ({
        ...current,
        notes: [note, ...current.notes],
      }));
      syncCloud((userId) => cloud.insertNote(userId, note));
      setOpenNoteId(note.id);
    }
    resetNoteForm();
  }

  function togglePinNote(note: Note) {
    const updated: Note = {
      ...note,
      pinned: !note.pinned,
      updatedAt: new Date().toISOString(),
    };
    setState((current) => ({
      ...current,
      notes: current.notes.map((item) =>
        item.id === updated.id ? updated : item,
      ),
    }));
    syncCloud(() => cloud.updateNote(updated));
  }

  function deleteNote(note: Note) {
    const confirmed = window.confirm(`Excluir a nota "${note.title}"?`);
    if (!confirmed) return;
    if (editingNoteId === note.id) resetNoteForm();
    if (openNoteId === note.id) setOpenNoteId("");
    setState((current) => ({
      ...current,
      notes: current.notes.filter((item) => item.id !== note.id),
    }));
    syncCloud(() => cloud.deleteNote(note.id));
  }

  /** Navega a partir de um resultado da busca global. */
  function openGlobalResult(result: {
    spaceId: string;
    view: View;
    targetId: string;
  }) {
    selectSpace(result.spaceId);
    setView(result.view);
    setGlobalSearch("");
    if (result.view === "notes") {
      setOpenNoteId(result.targetId);
    }
    setHighlightId(result.targetId);
    window.setTimeout(() => {
      document
        .getElementById(`item-${result.targetId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    window.setTimeout(() => setHighlightId(""), 2600);
  }

  /** Monta os nós React do Markdown já parseado (sem HTML cru). */
  function renderInline(tokens: InlineToken[]): ReactNode {
    return tokens.map((token, index) => {
      switch (token.type) {
        case "strong":
          return <strong key={index}>{renderInline(token.children)}</strong>;
        case "em":
          return <em key={index}>{renderInline(token.children)}</em>;
        case "code":
          return <code key={index}>{token.text}</code>;
        case "link":
          return (
            <a
              key={index}
              href={token.href}
              target="_blank"
              rel="noreferrer noopener"
            >
              {token.text}
            </a>
          );
        default:
          return <Fragment key={index}>{token.text}</Fragment>;
      }
    });
  }

  function renderMarkdown(content: string) {
    const blocks = parseMarkdown(content);
    if (blocks.length === 0) {
      return <p className="empty-state">Nota sem conteúdo ainda.</p>;
    }
    return (
      <div className="markdown-body">
        {blocks.map((block, index) => {
          switch (block.type) {
            case "heading": {
              const level = Math.min(block.level + 2, 6);
              const Tag = `h${level}` as "h3" | "h4" | "h5" | "h6";
              return <Tag key={index}>{renderInline(block.children)}</Tag>;
            }
            case "code":
              return (
                <pre key={index} className="snippet-code markdown-code">
                  <code>{block.code}</code>
                </pre>
              );
            case "list": {
              const items = block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item)}</li>
              ));
              return block.ordered ? (
                <ol key={index}>{items}</ol>
              ) : (
                <ul key={index}>{items}</ul>
              );
            }
            case "quote":
              return (
                <blockquote key={index}>
                  {renderInline(block.children)}
                </blockquote>
              );
            case "hr":
              return <hr key={index} />;
            default:
              return <p key={index}>{renderInline(block.children)}</p>;
          }
        })}
      </div>
    );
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
        {task.recurrence !== "nenhuma" && (
          <span className="chip chip-recurrence">
            ↻ {RECURRENCE_LABEL[task.recurrence]}
          </span>
        )}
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
        <label>
          Recorrência
          <select
            value={taskRecurrence}
            onChange={(event) =>
              setTaskRecurrence(event.target.value as TaskRecurrence)
            }
          >
            {TASK_RECURRENCES.map((recurrence) => (
              <option key={recurrence} value={recurrence}>
                {RECURRENCE_LABEL[recurrence]}
              </option>
            ))}
          </select>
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


  /**
   * Visão geral personalizável (Sprint 5): seções (widgets) na ordem e
   * visibilidade escolhidas pela pessoa, com modo Personalizar para
   * mostrar/ocultar e reordenar com botões subir/descer. Os cartões de
   * métrica também podem ser ocultados um a um.
   */
  function renderDashboard() {
    const prefs = state.dashboardPrefs;
    const metricCards: { id: string; node: ReactNode }[] = [
      {
        id: "metrica-espacos",
        node: (
          <article className="metric-card">
            <span>Neste espaço</span>
            <strong>{spaceProjects.length + spaceTasks.length}</strong>
            <small>
              {spaceProjects.length} projeto(s)/laboratório(s) ·{" "}
              {spaceTasks.length} item(ns) do backlog
            </small>
          </article>
        ),
      },
      {
        id: "metrica-projetos",
        node: (
          <article className="metric-card">
            <span>Projetos ativos</span>
            <strong>{activeProjects.length}</strong>
            <small>
              {spaceProjects.length} neste espaço · {labCount} laboratório(s)
            </small>
          </article>
        ),
      },
      {
        id: "metrica-abertas",
        node: (
          <article className="metric-card">
            <span>Tarefas abertas</span>
            <strong>{openTasks.length}</strong>
            <small>Neste espaço</small>
          </article>
        ),
      },
      {
        id: "metrica-concluidas",
        node: (
          <article className="metric-card">
            <span>Concluídas</span>
            <strong>{doneTasks.length}</strong>
            <small>Entregas já finalizadas</small>
          </article>
        ),
      },
      {
        id: "metrica-sprint",
        node: (
          <article className="metric-card">
            <span>Sprint atual</span>
            <strong>{currentSprintOpen.length}</strong>
            <small>
              {sprintLabel(thisSprintWeek)} neste espaço ·{" "}
              {currentSprintDone.length} concluído(s)
            </small>
          </article>
        ),
      },
      {
        id: "metrica-atrasados",
        node: (
          <article className="metric-card">
            <span>Atrasados</span>
            <strong>{overdueTasks.length}</strong>
            <small>Itens abertos com prazo vencido neste espaço</small>
          </article>
        ),
      },
      {
        id: "metrica-snippets",
        node: (
          <article className="metric-card">
            <span>Snippets</span>
            <strong>{spaceAllSnippets.length}</strong>
            <small>Comandos e trechos salvos neste espaço</small>
          </article>
        ),
      },
      {
        id: "metrica-notas",
        node: (
          <article className="metric-card">
            <span>Notas</span>
            <strong>{spaceNotes.length}</strong>
            <small>
              Neste espaço · {spaceNotes.filter((note) => note.pinned).length}{" "}
              fixada(s)
              {spaceNotes[0] ? ` · última: ${spaceNotes[0].title}` : ""}
            </small>
          </article>
        ),
      },
      {
        id: "metrica-estudo",
        node: (
          <article className="metric-card">
            <span>Estudo na semana</span>
            <strong>{formatMinutes(weekStudyMinutes)}</strong>
            <small>
              {weekGoalTotal > 0
                ? `Meta do espaço: ${formatMinutes(weekGoalTotal)} por semana`
                : "Sem meta semanal neste espaço"}{" "}
              · sequência de {currentStreak} dia(s)
            </small>
            {weekGoalTotal > 0 && (
              <div className="progress-track" aria-hidden="true">
                <span
                  style={{
                    width: `${Math.min(100, Math.round((weekStudyMinutes / weekGoalTotal) * 100))}%`,
                  }}
                />
              </div>
            )}
          </article>
        ),
      },
      {
        id: "metrica-revisoes",
        node: (
          <article className="metric-card">
            <span>Revisões pendentes</span>
            <strong>{pendingReviews.length}</strong>
            <small>
              Vencidas ou de hoje neste espaço · {upcomingReviews}{" "}
              agendada(s) para depois
            </small>
          </article>
        ),
      },
      {
        id: "metrica-progresso",
        node: (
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
        ),
      },
    ];

    const widgets: Record<DashboardWidgetId, ReactNode> = {
      metricas: (
        <div className="metric-grid">
          {metricCards
            .filter((card) => !prefs.hidden.includes(card.id))
            .map((card) => (
              <Fragment key={card.id}>{card.node}</Fragment>
            ))}
        </div>
      ),
      lembretes: (
        <article className="content-card">
          <div className="card-heading">
            <div>
              <h2>Lembretes</h2>
              <p>
                Prazos vencendo, revisões pendentes e itens da sprint atual
                neste espaço.
              </p>
            </div>
            {notificationPermission === "granted" ? (
              <span className="chip chip-sprint-current">
                Notificações ativadas
              </span>
            ) : notificationPermission === "denied" ? (
              <span className="chip">Notificações bloqueadas no navegador</span>
            ) : notificationPermission === "unsupported" ? (
              <span className="chip">Notificações não suportadas aqui</span>
            ) : (
              <button
                type="button"
                className="secondary-button"
                onClick={enableReminders}
              >
                Ativar lembretes
              </button>
            )}
          </div>
          <p className="reminder-note">
            Com as notificações ativadas, ao abrir o app você recebe no
            máximo um resumo por dia do que está vencendo. É um lembrete ao
            abrir o app, não um aviso com o app fechado.
          </p>
          {reminderTotal === 0 ? (
            <p className="empty-state">
              Nada vencendo agora neste espaço. Bom trabalho.
            </p>
          ) : (
            <ul className="reminder-list">
              {reminderDueTasks.slice(0, 5).map((task) => (
                <li key={`due-${task.id}`}>
                  <button
                    type="button"
                    onClick={() => setView("backlog")}
                  >
                    <strong>{task.title}</strong>
                    <small>
                      {task.dueDate < today ? "Prazo vencido em " : "Prazo hoje, "}
                      {formatDueDate(task.dueDate)}
                      {task.recurrence !== "nenhuma"
                        ? ` · ${RECURRENCE_LABEL[task.recurrence].toLowerCase()}`
                        : ""}
                    </small>
                  </button>
                </li>
              ))}
              {pendingReviews.slice(0, 5).map(({ plan, item }) => (
                <li key={`review-${item.id}`}>
                  <button type="button" onClick={() => setView("plans")}>
                    <strong>Revisar: {item.title}</strong>
                    <small>
                      Trilha {plan.title} ·{" "}
                      {item.reviewDate < today
                        ? `revisão vencida em ${formatDueDate(item.reviewDate)}`
                        : "revisão de hoje"}
                    </small>
                  </button>
                </li>
              ))}
              {currentSprintOpen.length > 0 && (
                <li>
                  <button type="button" onClick={() => setView("backlog")}>
                    <strong>
                      {currentSprintOpen.length} item(ns) aberto(s) na sprint
                      atual
                    </strong>
                    <small>{sprintLabel(thisSprintWeek)} neste espaço</small>
                  </button>
                </li>
              )}
            </ul>
          )}
        </article>
      ),
      graficos: (
        <article className="content-card">
          <div className="card-heading">
            <div>
              <h2>Gráficos de itens</h2>
              <p>Concluídos por dia e distribuição por status neste espaço.</p>
            </div>
          </div>
          <div className="dashboard-charts">
            <div>
              <h3>Concluídos nos últimos 7 dias</h3>
              <div
                className="study-chart"
                role="img"
                aria-label={`Gráfico de itens concluídos por dia: ${completedChart
                  .map((day) => `${day.label} ${day.count}`)
                  .join(", ")}`}
              >
                {completedChart.map((day) => (
                  <div
                    className={`study-chart-day${day.isToday ? " today" : ""}`}
                    key={day.date}
                  >
                    <span className="study-chart-value">{day.count}</span>
                    <span className="study-chart-bar-track" aria-hidden="true">
                      <span
                        style={{
                          height: `${Math.max(4, Math.round((day.count / completedChartMax) * 100))}%`,
                        }}
                      />
                    </span>
                    <span className="study-chart-label">{day.label}</span>
                  </div>
                ))}
              </div>
              <p className="reminder-note">
                Conta pela data de conclusão registrada a partir da Sprint 5;
                itens concluídos antes dela não entram no gráfico.
              </p>
            </div>
            <div>
              <h3>Itens por status</h3>
              <ul className="status-distribution">
                {statusDistribution.map(({ status, count }) => (
                  <li key={status}>
                    <span>{TASK_STATUS_LABEL[status]}</span>
                    <span className="progress-track" aria-hidden="true">
                      <span
                        style={{
                          width: `${Math.round((count / statusDistributionMax) * 100)}%`,
                        }}
                      />
                    </span>
                    <strong>{count}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </article>
      ),
      atalhos: (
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
            Estudos{" "}
            <span>
              {spacePlans.length} trilha(s) · {formatMinutes(weekStudyMinutes)}{" "}
              nesta semana
            </span>
          </button>
          <button type="button" onClick={() => setView("notes")}>
            Notas{" "}
            <span>
              {spaceNotes.length} neste espaço ·{" "}
              {spaceNotes.filter((note) => note.pinned).length} fixada(s)
            </span>
          </button>
          <button type="button" onClick={() => setView("snippets")}>
            Snippets{" "}
            <span>
              {spaceAllSnippets.length}{" "}
              neste espaço
            </span>
          </button>
        </nav>
      ),
      proximas: (
        <article className="content-card">
          <div className="card-heading">
            <div>
              <h2>Próximas tarefas</h2>
              <p>Neste espaço, ordenadas por prazo e prioridade.</p>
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
                        style={{ "--space-color": space?.color } as CSSProperties}
                        aria-hidden="true"
                      >
                        {space ? displaySpaceSymbol(space) : ""}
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
                          {task.recurrence !== "nenhuma"
                            ? ` · ${RECURRENCE_LABEL[task.recurrence].toLowerCase()}`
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
      ),
      planos: (
        <article className="content-card">
          <div className="card-heading">
            <div>
              <h2>Planos em andamento</h2>
              <p>Progresso das trilhas de estudo deste espaço.</p>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setView("plans")}
            >
              Ver estudos
            </button>
          </div>
          {spacePlans.length === 0 ? (
            <p className="empty-state">
              Ainda não há planos. Crie uma trilha no espaço selecionado.
            </p>
          ) : (
            <ul className="plan-summary-list">
              {spacePlans.slice(0, 5).map((plan) => (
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
      ),
      github: (
        <article className="content-card">
          <div className="card-heading">
            <div>
              <h2>Repositórios do GitHub</h2>
              <p>
                Projetos deste espaço com link do GitHub. Dados públicos, sem
                token.
              </p>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setView("projects")}
            >
              Ver projetos
            </button>
          </div>
          {githubProjects.length === 0 ? (
            <p className="empty-state">
              Nenhum projeto deste espaço tem link do GitHub ainda. Cole o
              endereço do repositório no campo Link de um projeto para ele
              aparecer aqui.
            </p>
          ) : (
            <div className="github-widget-list">
              {githubProjects.map(({ project, repoRef }) => (
                <div key={project.id}>
                  <p className="github-widget-project">{project.title}</p>
                  <GithubRepoCard repoRef={repoRef} compact />
                </div>
              ))}
            </div>
          )}
        </article>
      ),
    };

    return (
      <>
        <div className="dashboard-toolbar">
          <button
            type="button"
            className="secondary-button"
            aria-expanded={customizingDashboard}
            onClick={() => setCustomizingDashboard((value) => !value)}
          >
            {customizingDashboard ? "Concluir personalização" : "Personalizar"}
          </button>
        </div>

        {customizingDashboard && (
          <article className="content-card dashboard-customizer">
            <div className="card-heading">
              <div>
                <h2>Personalizar a Visão geral</h2>
                <p>
                  Mostre, oculte e reordene as seções com as setas. A escolha
                  fica salva {cloudMode ? "na sua conta" : "neste navegador"}.
                </p>
              </div>
              {(() => {
                const allOff = EMPTY_DASHBOARD_PREFS.hidden.every((id) =>
                  prefs.hidden.includes(id),
                );
                return (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() =>
                      updateDashboardPrefs(
                        allOff
                          ? {
                              order: [...DEFAULT_DASHBOARD_PREFS.order],
                              hidden: [],
                            }
                          : {
                              order: [...EMPTY_DASHBOARD_PREFS.order],
                              hidden: [...EMPTY_DASHBOARD_PREFS.hidden],
                            },
                      )
                    }
                  >
                    {allOff ? "Preencher tudo" : "Zerar personalização"}
                  </button>
                );
              })()}
            </div>
            <ul className="customizer-list">
              {prefs.order.map((id, index) => {
                const widget = DASHBOARD_WIDGETS.find(
                  (item) => item.id === id,
                );
                if (!widget) return null;
                const visible = !prefs.hidden.includes(id);
                return (
                  <li key={id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={() => toggleDashboardHidden(id)}
                      />
                      {widget.label}
                    </label>
                    <span className="customizer-move">
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={index === 0}
                        onClick={() => moveDashboardWidget(id, -1)}
                        aria-label={`Subir a seção ${widget.label}`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={index === prefs.order.length - 1}
                        onClick={() => moveDashboardWidget(id, 1)}
                        aria-label={`Descer a seção ${widget.label}`}
                      >
                        ↓
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
            <h3>Cartões de métrica</h3>
            <ul className="customizer-metrics">
              {DASHBOARD_METRICS.map((metric) => (
                <li key={metric.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!prefs.hidden.includes(metric.id)}
                      onChange={() => toggleDashboardHidden(metric.id)}
                    />
                    {metric.label}
                  </label>
                </li>
              ))}
            </ul>
          </article>
        )}

        {!customizingDashboard &&
          prefs.order.every((id) => prefs.hidden.includes(id)) && (
            <p className="empty-state large">
              Sua Visão geral está zerada. Toque em Personalizar e ligue só
              as seções que você quiser ver aqui.
            </p>
          )}

        <div className="dashboard-widgets">
          {prefs.order
            .filter((id) => !prefs.hidden.includes(id))
            .map((id) => (
              <Fragment key={id}>{widgets[id]}</Fragment>
            ))}
        </div>
      </>
    );
  }

  /** Seletor do filtro de projeto, igual no backlog e no board. */
  function renderProjectFilter(id: string) {
    return (
      <label>
        Projeto
        <select
          id={id}
          value={projectFilter}
          onChange={(event) => setProjectFilter(event.target.value)}
        >
          <option value="all">Todos os projetos</option>
          <option value="none">Sem projeto</option>
          {spaceProjects.map((project) => (
            <option key={project.id} value={project.id}>
              {PROJECT_TYPE_LABEL[project.type]}: {project.title}
            </option>
          ))}
        </select>
      </label>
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
      <form
        id="formulario-espaco"
        className={`panel-form ${className}`}
        onSubmit={saveSpace}
      >
        <h2>{heading}</h2>
        <label>
          Nome
          <input
            value={spaceName}
            onChange={(event) => {
              setSpaceName(event.target.value);
              setSpaceFormError("");
            }}
            placeholder="Como você quer chamar este espaço?"
            maxLength={SPACE_NAME_MAX_LENGTH}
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
        {spaceFormError && (
          <p className="form-error" role="alert">
            {spaceFormError}
          </p>
        )}
        <button type="submit" className="primary-button">
          {submitLabel}
        </button>
        {(editingSpaceId || state.spaces.length > 0) && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              resetSpaceForm();
              setShowSpaceForm(false);
            }}
          >
            {editingSpaceId ? "Cancelar edição" : "Cancelar"}
          </button>
        )}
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

  // Recuperação de senha: sessão temporária do link/código mostra a tela
  // de definir a nova senha antes de abrir o app.
  if (cloudMode && passwordRecovery) {
    return (
      <AuthPanel
        initialMode="reset"
        onPasswordResetDone={() => {
          // Recarrega limpo (sem o hash do link de recuperação), já logado
          // com a nova senha, e o app carrega os dados normalmente.
          window.location.replace(window.location.pathname);
        }}
      />
    );
  }

  // Modo nuvem sem login: só a tela de entrada, nenhum dado aparece.
  if (cloudMode && !user) {
    return <AuthPanel />;
  }

  return (
    <div
      className={`app-shell ${resizingSidebar ? "resizing-sidebar" : ""} ${
        sidebarCollapsed ? "sidebar-collapsed" : ""
      } sidebar-motion-${sidebarMotion}`}
      style={{ "--sidebar-width": `${sidebarWidth}px` } as CSSProperties}
    >
      <a className="skip-link" href="#conteudo-principal">
        Pular para o conteúdo
      </a>
      <button
        ref={sidebarBubbleButtonRef}
        type="button"
        className="sidebar-bubble-button"
        onClick={toggleSidebarCollapsed}
        aria-label="Abrir barra lateral"
        aria-controls="barra-lateral"
        aria-expanded={!sidebarCollapsed}
        title="Abrir barra lateral"
      >
        <span className="sidebar-menu-lines" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </button>
      <aside className="sidebar" id="barra-lateral">
        <div className="brand">
          <button
            type="button"
            className="brand-home-button"
            onClick={openSpacesHome}
            aria-label="Ver todos os espaços"
            title="Ver todos os espaços"
          >
            <span className="brand-mark" aria-hidden="true">
              DY
            </span>
            <span className="brand-text">
              <strong>DY Tech Space</strong>
              <span>Seu espaço, suas regras</span>
            </span>
          </button>
          <button
            ref={sidebarCollapseButtonRef}
            type="button"
            className="sidebar-collapse-button"
            onClick={toggleSidebarCollapsed}
            aria-label="Recolher barra lateral"
            aria-controls="barra-lateral"
            aria-expanded={!sidebarCollapsed}
            title="Recolher barra lateral"
          >
            <span className="sidebar-menu-lines" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>

        <InstallAppButton />
        <ThemePicker />

        <div className="sidebar-heading">
          <span>Espaços</span>
          {state.spaces.length > 0 && (
            <button
              type="button"
              className="icon-button"
              onClick={() => {
                resetSpaceForm();
                setShowSpaceForm((value) => !value);
              }}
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
                    style={{ "--space-color": space.color } as CSSProperties}
                    aria-hidden="true"
                  >
                    {displaySpaceSymbol(space)}
                  </span>
                  <span className="space-text">
                    <strong>{space.name}</strong>
                    <small>{count} tarefa(s) aberta(s)</small>
                  </span>
                </button>
                <button
                  type="button"
                  className="edit-space"
                  onClick={() => startEditSpace(space)}
                  aria-label={`Editar espaço ${space.name}`}
                  title="Editar espaço"
                >
                  ✎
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
          !shouldShowSpacesHome(state.spaces.length, spacesHomeOpen) &&
          renderSpaceForm({
            heading: editingSpaceId ? "Editar espaço" : "Novo espaço",
            submitLabel: editingSpaceId
              ? "Salvar alterações"
              : "Criar espaço",
            className: "space-form",
          })}

        <section className="backup-box" aria-label="Backup dos dados">
          <h2>Backup</h2>
          <p>
            Exporte todos os dados em JSON ou restaure um backup. Mesclar
            não apaga nada; substituir só acontece com a sua confirmação.
          </p>
          <div className="backup-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={exportBackup}
              disabled={backupBusy}
            >
              Exportar backup
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => backupInputRef.current?.click()}
              disabled={backupBusy}
            >
              Importar backup
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label="Escolher arquivo de backup em JSON"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void readBackupFile(file);
              }}
            />
          </div>
          {backupNotice && (
            <p className="backup-message backup-ok" role="status">
              {backupNotice}
            </p>
          )}
          {backupError && (
            <p className="backup-message backup-error" role="alert">
              {backupError}
            </p>
          )}
          {backupCandidate && (
            <div className="backup-candidate">
              <p>
                <strong>{backupCandidate.fileName}</strong>
                {backupCandidate.exportedAt
                  ? `, exportado em ${formatDueDate(backupCandidate.exportedAt.slice(0, 10))}`
                  : ""}
                : {backupCandidate.counts.spaces} espaço(s),{" "}
                {backupCandidate.counts.projects} projeto(s),{" "}
                {backupCandidate.counts.tasks} item(ns),{" "}
                {backupCandidate.counts.plans} trilha(s) com{" "}
                {backupCandidate.counts.studyItems} item(ns) de estudo,{" "}
                {backupCandidate.counts.sessions} sessão(ões),{" "}
                {backupCandidate.counts.snippets} snippet(s) e{" "}
                {backupCandidate.counts.notes} nota(s).
              </p>
              <p>
                <strong>Mesclar</strong> adiciona cópias do arquivo e mantém
                tudo o que já existe, inclusive a personalização atual.{" "}
                <strong>Substituir tudo</strong> apaga os dados atuais e
                restaura os do arquivo, com a personalização dele.
              </p>
              <div className="backup-actions">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => void applyBackup("merge")}
                  disabled={backupBusy}
                >
                  {backupBusy ? "Importando..." : "Mesclar (recomendado)"}
                </button>
                <button
                  type="button"
                  className="secondary-button backup-danger"
                  onClick={() => void applyBackup("replace")}
                  disabled={backupBusy}
                >
                  Substituir tudo
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setBackupCandidate(null)}
                  disabled={backupBusy}
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </section>

        {cloudMode ? (
          <div className="user-box">
            <span className="user-email" title={user?.email}>
              {user?.email}
            </span>
            <small>Dados sincronizados na nuvem</small>
            <button type="button" className="reset-button" onClick={signOut}>
              Sair da conta
            </button>
            {!showDeleteAccount ? (
              <button
                type="button"
                className="reset-button delete-account-button"
                onClick={() => {
                  setShowDeleteAccount(true);
                  setDeleteError("");
                }}
              >
                Excluir minha conta
              </button>
            ) : (
              <form
                className="delete-account-form"
                onSubmit={(event) => void deleteAccount(event)}
              >
                <p>
                  Excluir a conta apaga <strong>todos</strong> os espaços,
                  projetos, tarefas, estudos, notas e snippets dela, sem
                  volta. Exporte um backup antes, se quiser guardar algo.
                </p>
                <label>
                  Digite o e-mail da conta
                  <input
                    type="email"
                    value={deleteEmail}
                    onChange={(event) => setDeleteEmail(event.target.value)}
                    placeholder={user?.email}
                    autoComplete="email"
                    required
                  />
                </label>
                <label>
                  Sua senha atual
                  <input
                    type="password"
                    value={deletePassword}
                    onChange={(event) =>
                      setDeletePassword(event.target.value)
                    }
                    placeholder="Senha da conta"
                    autoComplete="current-password"
                    required
                  />
                </label>
                {deleteError && (
                  <p className="form-error" role="alert">
                    {deleteError}
                  </p>
                )}
                <button
                  type="submit"
                  className="secondary-button backup-danger"
                  disabled={deleteBusy}
                >
                  {deleteBusy
                    ? "Excluindo conta..."
                    : "Excluir conta e todos os dados"}
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={deleteBusy}
                  onClick={() => {
                    setShowDeleteAccount(false);
                    setDeleteEmail("");
                    setDeletePassword("");
                    setDeleteError("");
                  }}
                >
                  Cancelar
                </button>
              </form>
            )}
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

      <div
        className="sidebar-resize-handle"
        role="separator"
        aria-orientation="vertical"
        aria-label="Redimensionar barra lateral"
        aria-valuemin={SIDEBAR_MIN_WIDTH}
        aria-valuemax={SIDEBAR_MAX_WIDTH}
        aria-valuenow={sidebarWidth}
        title="Arraste para redimensionar a barra lateral. Duplo clique volta ao tamanho padrão."
        tabIndex={0}
        onPointerDown={startSidebarResize}
        onPointerMove={moveSidebarResize}
        onPointerUp={endSidebarResize}
        onPointerCancel={endSidebarResize}
        onDoubleClick={() => setSidebarWidth(SIDEBAR_DEFAULT_WIDTH)}
        onKeyDown={resizeSidebarWithKeyboard}
      />

      <main className="main-content" id="conteudo-principal" tabIndex={-1}>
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

        {recurrenceNotice && (
          <div className="cloud-banner cloud-banner-info" role="status">
            <p>{recurrenceNotice}</p>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setRecurrenceNotice("")}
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
              {importCandidate.plans.length} plano(s) de estudo,{" "}
              {importCandidate.sessions.length} sessão(ões) de estudo e{" "}
              {importCandidate.snippets.length} snippet(s) e{" "}
              {importCandidate.notes.length} nota(s) salvos localmente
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
              trilhas de estudo, notas e snippets dentro dele.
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
        ) : shouldShowSpacesHome(state.spaces.length, spacesHomeOpen) ? (
          <section className="spaces-home" aria-label="Seus espaços">
            <header className="spaces-home-header">
              <div>
                <p className="eyebrow">Seus espaços</p>
                <h1>Escolha um espaço</h1>
                <p>
                  Toque num quadrado para entrar. Para voltar aqui, clique em
                  DY Tech Space no topo da barra.
                </p>
              </div>
              <button
                type="button"
                className="primary-button spaces-home-create"
                onClick={startCreateSpaceFromHome}
                aria-expanded={showSpaceForm && !editingSpaceId}
              >
                + Criar mais
              </button>
            </header>

            {showSpaceForm &&
              renderSpaceForm({
                heading: editingSpaceId ? "Editar espaço" : "Novo espaço",
                submitLabel: editingSpaceId
                  ? "Salvar alterações"
                  : "Criar espaço",
                className: "spaces-home-form",
              })}

            <div className="spaces-grid">
              {state.spaces.map((space) => {
                const counts = spaceCardCounts(
                  space.id,
                  state.tasks,
                  state.projects,
                  state.plans,
                );
                const current = space.id === selectedSpace.id;
                return (
                  <button
                    type="button"
                    key={space.id}
                    className={`space-card${current ? " current" : ""}`}
                    onClick={() => selectSpace(space.id)}
                    aria-label={`Entrar no espaço ${space.name}`}
                  >
                    <span className="space-card-top">
                      <span
                        className="space-symbol space-card-symbol"
                        style={
                          { "--space-color": space.color } as CSSProperties
                        }
                        aria-hidden="true"
                      >
                        {displaySpaceSymbol(space)}
                      </span>
                      {current && (
                        <span className="space-card-current">Atual</span>
                      )}
                    </span>
                    <strong>{space.name}</strong>
                    <span className="space-card-description">
                      {space.description}
                    </span>
                    <span className="space-card-counts">
                      <span>{counts.openTasks} tarefa(s) aberta(s)</span>
                      <span>{counts.projects} projeto(s)</span>
                      <span>{counts.plans} trilha(s)</span>
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                className="space-card space-card-create"
                onClick={startCreateSpaceFromHome}
                aria-label="Criar mais um espaço"
              >
                <span className="space-card-plus" aria-hidden="true">
                  +
                </span>
                <strong>Criar mais</strong>
                <span className="space-card-description">
                  Um espaço novo, do seu jeito.
                </span>
              </button>
            </div>
          </section>
        ) : (
          <>
        <header className="page-header">
          <div>
            <p className="eyebrow">Espaço selecionado</p>
            <h1>{selectedSpace.name}</h1>
            <p>{selectedSpace.description}</p>
          </div>
          <div className="header-actions">
          <div className="global-search">
            <label>
              <span className="sr-only">Busca global</span>
              <input
                type="search"
                value={globalSearch}
                onChange={(event) => setGlobalSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setGlobalSearch("");
                }}
                placeholder="Buscar em tudo: itens, notas, snippets..."
                aria-label="Buscar em todos os espaços"
                aria-expanded={normalizeSearchText(globalSearch).length >= 2}
                aria-controls="resultados-busca-global"
              />
            </label>
            {normalizeSearchText(globalSearch).length >= 2 && (
              <div className="global-results" id="resultados-busca-global" role="region" aria-label="Resultados da busca global">
                {globalResults.length === 0 ? (
                  <p className="global-empty">
                    Nada encontrado para “{globalSearch.trim()}” em nenhum
                    espaço.
                  </p>
                ) : (
                  globalResults.map((group) => (
                    <div className="global-group" key={group.label}>
                      <span className="global-group-label">{group.label}</span>
                      {group.items.map((result) => (
                        <button
                          type="button"
                          key={result.key}
                          onClick={() => openGlobalResult(result)}
                        >
                          <strong>{result.title}</strong>
                          <small>{result.detail}</small>
                        </button>
                      ))}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
          <div
            className="view-tabs"
            role="tablist"
            aria-label="Áreas do app"
            onKeyDown={(event) => {
              const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
              if (!keys.includes(event.key)) return;
              event.preventDefault();
              const current = VIEW_TABS.findIndex((tab) => tab.view === view);
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? VIEW_TABS.length - 1
                    : (current +
                        (event.key === "ArrowRight" ? 1 : -1) +
                        VIEW_TABS.length) %
                      VIEW_TABS.length;
              changeView(VIEW_TABS[next].view);
              const buttons =
                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  '[role="tab"]',
                );
              buttons[next]?.focus();
            }}
          >
            {VIEW_TABS.map((tab) => (
              <button
                key={tab.view}
                type="button"
                role="tab"
                aria-selected={view === tab.view}
                tabIndex={view === tab.view ? 0 : -1}
                className={view === tab.view ? "active" : ""}
                onClick={() => changeView(tab.view)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          </div>
        </header>

        {view === "dashboard" && (
          <section aria-label="Visão geral">{renderDashboard()}</section>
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
              {renderProjectFilter("filtro-projeto-backlog")}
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
                      id={`item-${task.id}`}
                      className={`backlog-item${
                        task.status === "done" ? " done" : ""
                      }${overdue ? " overdue" : ""}${
                        highlightId === task.id ? " highlighted" : ""
                      }`}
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
            <form className="panel-form project-form" id="formulario-projeto" onSubmit={saveProject}>
              <div className="form-heading">
                <h2>
                  {editingProjectId
                    ? `Editar projeto em ${selectedSpace.name}`
                    : `Novo projeto em ${selectedSpace.name}`}
                </h2>
                <p>
                  {editingProjectId
                    ? "Ajuste os campos e salve; as tarefas vinculadas continuam ligadas a este projeto."
                    : "Projeto ou laboratório, com área, status e próximo passo — vale para qualquer assunto, não só programação."}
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
              {projectFormError && (
                <p className="form-error field-wide" role="alert">
                  {projectFormError}
                </p>
              )}
              <div className="task-form-actions field-wide">
                <button type="submit" className="primary-button">
                  {editingProjectId ? "Salvar alterações" : "Criar projeto"}
                </button>
                {editingProjectId && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={resetProjectForm}
                  >
                    Cancelar edição
                  </button>
                )}
              </div>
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
                    <article className={`project-card${highlightId === project.id ? " highlighted" : ""}`} id={`item-${project.id}`} key={project.id}>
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

                      {linkHref(project.link) &&
                        (parseGithubRepo(project.link) ? (
                          <GithubRepoCard
                            repoRef={
                              parseGithubRepo(project.link) as GithubRepoRef
                            }
                          />
                        ) : (
                          <p className="project-link">
                            <a
                              href={linkHref(project.link)}
                              target="_blank"
                              rel="noreferrer noopener"
                            >
                              Abrir link do projeto ↗
                            </a>
                          </p>
                        ))}

                      <div className="project-footer">
                        <span>
                          {counts.open} tarefa(s) aberta(s) de {counts.total}{" "}
                          vinculada(s)
                        </span>
                        <span className="project-footer-actions">
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => startEditProject(project)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => setView("board")}
                          >
                            Ver no board
                          </button>
                        </span>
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

            <div className="board-toolbar">
              {renderProjectFilter("filtro-projeto-board")}
              {projectFilter !== "all" && (
                <p role="status">
                  {
                    spaceTasks.filter((task) =>
                      matchesProjectFilter(task, projectFilter),
                    ).length
                  }{" "}
                  item(ns) neste filtro.{" "}
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => setProjectFilter("all")}
                  >
                    Limpar filtro
                  </button>
                </p>
              )}
            </div>

            <div className="board">
              {COLUMNS.map((column) => {
                const tasks = spaceTasks.filter(
                  (task) =>
                    task.status === column.status &&
                    matchesProjectFilter(task, projectFilter),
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
                        <p className="empty-state">
                          {projectFilter === "all"
                            ? "Nenhuma tarefa aqui."
                            : "Nenhum item deste projeto nesta coluna."}
                        </p>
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
                Meta semanal (minutos, 0 = sem meta)
                <input
                  type="number"
                  min={0}
                  max={10080}
                  step={5}
                  value={planGoal}
                  onChange={(event) => setPlanGoal(event.target.value)}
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

            <div className="study-overview">
              <article className="content-card study-chart-card">
                <div className="card-heading">
                  <div>
                    <h2>Progresso de estudo</h2>
                    <p>
                      Minutos por dia nos últimos 7 dias neste espaço. Semana
                      atual (segunda a domingo):{" "}
                      <strong>{formatMinutes(weekStudyMinutes)}</strong>
                      {weekGoalTotal > 0
                        ? ` de ${formatMinutes(weekGoalTotal)} de meta`
                        : " · sem meta semanal definida"}
                      {" · "}sequência de {currentStreak} dia(s) estudando.
                    </p>
                  </div>
                </div>
                <div
                  className="study-chart"
                  role="img"
                  aria-label={`Gráfico de minutos estudados por dia: ${studyChart
                    .map((day) => `${day.label} ${day.minutes} minutos`)
                    .join(", ")}`}
                >
                  {studyChart.map((day) => (
                    <div
                      className={`study-chart-day${day.isToday ? " today" : ""}`}
                      key={day.date}
                    >
                      <span className="study-chart-value">
                        {day.minutes > 0 ? day.minutes : ""}
                      </span>
                      <div className="study-chart-bar-track">
                        <span
                          style={{
                            height: `${Math.max(
                              day.minutes > 0 ? 8 : 0,
                              Math.round((day.minutes / studyChartMax) * 100),
                            )}%`,
                          }}
                        />
                      </div>
                      <span className="study-chart-label">
                        {day.isToday ? "hoje" : day.label}
                      </span>
                    </div>
                  ))}
                </div>
                {spaceSessions.length === 0 && (
                  <p className="empty-state">
                    Nenhuma sessão registrada ainda. Registre a primeira no
                    formulário ao lado e o gráfico começa a andar.
                  </p>
                )}
              </article>

              <form className="panel-form session-form" onSubmit={createSession}>
                <div className="form-heading">
                  <h2>Registrar sessão</h2>
                  <p>Anote quanto você estudou, sem burocracia.</p>
                </div>
                <label>
                  Trilha
                  <select
                    value={sessionPlan?.id ?? ""}
                    onChange={(event) => {
                      setSessionPlanId(event.target.value);
                      setSessionItemId("");
                    }}
                    disabled={spacePlans.length === 0}
                    required
                  >
                    {spacePlans.length === 0 && (
                      <option value="">Crie uma trilha primeiro</option>
                    )}
                    {spacePlans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Item (opcional)
                  <select
                    value={sessionItemId}
                    onChange={(event) => setSessionItemId(event.target.value)}
                    disabled={!sessionPlan || sessionPlan.items.length === 0}
                  >
                    <option value="">Trilha toda / revisão geral</option>
                    {sessionPlan?.items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Minutos
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={sessionMinutes}
                    onChange={(event) => setSessionMinutes(event.target.value)}
                    required
                  />
                </label>
                <div className="session-shortcuts" aria-label="Atalhos de minutos">
                  {[15, 25, 50].map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      className={
                        sessionMinutes === String(minutes)
                          ? "secondary-button active-shortcut"
                          : "secondary-button"
                      }
                      onClick={() => setSessionMinutes(String(minutes))}
                    >
                      {minutes} min
                    </button>
                  ))}
                </div>
                <label>
                  Data
                  <input
                    type="date"
                    value={sessionDate}
                    max={today}
                    onChange={(event) => setSessionDate(event.target.value)}
                    required
                  />
                </label>
                <label>
                  Anotação (opcional)
                  <input
                    value={sessionNote}
                    onChange={(event) => setSessionNote(event.target.value)}
                    placeholder="O que você estudou ou percebeu"
                  />
                </label>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={spacePlans.length === 0}
                >
                  Salvar sessão
                </button>
              </form>
            </div>

            <div className="study-columns">
              <article className="content-card">
                <div className="card-heading">
                  <div>
                    <h2>Revisões</h2>
                    <p>
                      Vencidas e de hoje primeiro. Ao concluir um item, agende
                      a revisão nos botões dele; aqui você marca como feita.
                    </p>
                  </div>
                  <span className="chip chip-review">
                    {pendingReviews.length} pendente(s)
                  </span>
                </div>
                {pendingReviews.length === 0 ? (
                  <p className="empty-state">
                    Nenhuma revisão vencida ou para hoje.
                    {upcomingReviews > 0
                      ? ` Há ${upcomingReviews} agendada(s) para os próximos dias.`
                      : " Conclua um item e agende a primeira revisão."}
                  </p>
                ) : (
                  <ul className="review-list">
                    {pendingReviews.map(({ plan, item }) => (
                      <li key={item.id}>
                        <div>
                          <strong>{item.title}</strong>
                          <small>
                            {plan.title} ·{" "}
                            {item.reviewDate < today
                              ? `venceu em ${formatDueDate(item.reviewDate)}`
                              : "revisar hoje"}
                          </small>
                        </div>
                        <div className="review-actions">
                          {item.materialUrl && (
                            <a
                              className="secondary-button review-link"
                              href={item.materialUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Abrir material
                            </a>
                          )}
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => completeReview(plan.id, item, true)}
                          >
                            Feita, revisar em 7 dias
                          </button>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => completeReview(plan.id, item, false)}
                          >
                            Feita, encerrar
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </article>

              <article className="content-card">
                <div className="card-heading">
                  <div>
                    <h2>Sessões recentes</h2>
                    <p>Últimos registros deste espaço.</p>
                  </div>
                </div>
                {recentSessions.length === 0 ? (
                  <p className="empty-state">
                    Nenhuma sessão ainda neste espaço.
                  </p>
                ) : (
                  <ul className="session-list">
                    {recentSessions.map((session) => {
                      const plan = spacePlans.find(
                        (item) => item.id === session.planId,
                      );
                      const item = plan?.items.find(
                        (entry) => entry.id === session.itemId,
                      );
                      return (
                        <li key={session.id}>
                          <div>
                            <strong>
                              {formatMinutes(session.minutes)} ·{" "}
                              {formatDueDate(session.date)}
                            </strong>
                            <small>
                              {plan?.title ?? "Trilha removida"}
                              {item ? ` · ${item.title}` : ""}
                              {session.note ? ` · ${session.note}` : ""}
                            </small>
                          </div>
                          <button
                            type="button"
                            className="delete-button"
                            onClick={() => deleteSession(session)}
                            aria-label={`Excluir sessão de ${formatMinutes(session.minutes)} em ${formatDueDate(session.date)}`}
                            title="Excluir sessão"
                          >
                            ×
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>
            </div>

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
                  const weekMinutes = planWeekMinutes(plan.id);
                  const goalProgress =
                    plan.weeklyGoalMinutes > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (weekMinutes / plan.weeklyGoalMinutes) * 100,
                          ),
                        )
                      : 0;
                  return (
                    <article className={`plan-card${highlightId === plan.id ? " highlighted" : ""}`} id={`item-${plan.id}`} key={plan.id}>
                      <div className="card-heading">
                        <div>
                          <div className="chip-row">
                            <span className="chip chip-area">{plan.area}</span>
                            <span className="chip chip-goal">
                              {plan.weeklyGoalMinutes > 0
                                ? `Meta: ${formatMinutes(plan.weeklyGoalMinutes)}/semana`
                                : "Sem meta semanal"}
                            </span>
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

                      <div className="plan-goal">
                        <div className="plan-progress-label">
                          <span>
                            Esta semana: {formatMinutes(weekMinutes)}
                            {plan.weeklyGoalMinutes > 0
                              ? ` de ${formatMinutes(plan.weeklyGoalMinutes)}`
                              : " (sem meta)"}
                          </span>
                          {plan.weeklyGoalMinutes > 0 && (
                            <strong>{goalProgress}%</strong>
                          )}
                        </div>
                        {plan.weeklyGoalMinutes > 0 && (
                          <div
                            className="progress-track goal-track"
                            role="progressbar"
                            aria-label={`Meta semanal de ${plan.title}`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={goalProgress}
                          >
                            <span style={{ width: `${goalProgress}%` }} />
                          </div>
                        )}
                        <div className="plan-goal-edit">
                          <label>
                            Meta semanal (min, 0 = sem meta)
                            <input
                              type="number"
                              min={0}
                              max={10080}
                              step={5}
                              value={
                                goalDrafts[plan.id] ??
                                String(plan.weeklyGoalMinutes)
                              }
                              onChange={(event) =>
                                setGoalDrafts((current) => ({
                                  ...current,
                                  [plan.id]: event.target.value,
                                }))
                              }
                            />
                          </label>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => savePlanGoal(plan)}
                          >
                            Salvar meta
                          </button>
                        </div>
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
                              <div className="study-item-main">
                                <span className="study-item-title">
                                  {item.title}
                                </span>
                                <div className="study-item-meta">
                                  {item.materialUrl ? (
                                    <a
                                      href={item.materialUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      Abrir material ↗
                                    </a>
                                  ) : null}
                                  <button
                                    type="button"
                                    className="text-button"
                                    onClick={() =>
                                      editItemMaterial(plan.id, item)
                                    }
                                  >
                                    {item.materialUrl
                                      ? "Trocar material"
                                      : "Adicionar material"}
                                  </button>
                                  {item.reviewDate && (
                                    <span
                                      className={`chip chip-review${
                                        item.reviewDate <= today
                                          ? " due"
                                          : ""
                                      }`}
                                    >
                                      Revisão: {formatDueDate(item.reviewDate)}
                                      {item.reviewDate < today
                                        ? " (vencida)"
                                        : item.reviewDate === today
                                          ? " (hoje)"
                                          : ""}
                                    </span>
                                  )}
                                </div>
                                {item.status === "concluido" && (
                                  <div className="review-schedule">
                                    <span>Revisar em:</span>
                                    {[1, 7, 30].map((days) => (
                                      <button
                                        key={days}
                                        type="button"
                                        className="secondary-button"
                                        onClick={() =>
                                          scheduleReview(plan.id, item, days)
                                        }
                                      >
                                        +{days} dia{days > 1 ? "s" : ""}
                                      </button>
                                    ))}
                                    <label className="review-date-field">
                                      <span className="sr-only">
                                        Data livre de revisão de {item.title}
                                      </span>
                                      <input
                                        type="date"
                                        value={item.reviewDate}
                                        min={today}
                                        onChange={(event) => {
                                          const reviewDate = normalizeDateISO(
                                            event.target.value,
                                          );
                                          if (reviewDate) {
                                            updatePlanItem(plan.id, {
                                              ...item,
                                              reviewDate,
                                            });
                                          }
                                        }}
                                      />
                                    </label>
                                    {item.reviewDate && (
                                      <button
                                        type="button"
                                        className="text-button"
                                        onClick={() =>
                                          scheduleReview(plan.id, item, null)
                                        }
                                      >
                                        Limpar revisão
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                              <label
                                className="sr-only"
                                htmlFor={`status-${item.id}`}
                              >
                                Status de {item.title}
                              </label>
                              <select
                                id={`status-${item.id}`}
                                className={`study-status status-${item.status}`}
                                value={item.status}
                                onChange={(event) =>
                                  changePlanItemStatus(
                                    plan.id,
                                    item,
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
                        <label
                          className="sr-only"
                          htmlFor={`item-link-${plan.id}`}
                        >
                          Link do material de {plan.title} (opcional)
                        </label>
                        <input
                          id={`item-link-${plan.id}`}
                          type="url"
                          inputMode="url"
                          value={itemLinkDrafts[plan.id] ?? ""}
                          onChange={(event) =>
                            setItemLinkDrafts((current) => ({
                              ...current,
                              [plan.id]: event.target.value,
                            }))
                          }
                          placeholder="Link do material (opcional)"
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

        {view === "notes" && (
          <section aria-label={`Notas de ${selectedSpace.name}`}>
            <form className="panel-form note-form" onSubmit={saveNote}>
              <div className="form-heading">
                <h2>
                  {editingNoteId
                    ? "Editar nota"
                    : `Nova nota em ${selectedSpace.name}`}
                </h2>
                <p>
                  Wiki do espaço em Markdown: # título, **negrito**,
                  *itálico*, `código`, listas com -, citação com &gt; e
                  links [texto](https://...).
                </p>
              </div>
              <label>
                Título
                <input
                  value={noteTitle}
                  onChange={(event) => setNoteTitle(event.target.value)}
                  placeholder="Ex.: Como funciona a rede de casa"
                  required
                />
              </label>
              <label>
                Tags (separadas por vírgula)
                <input
                  value={noteTags}
                  onChange={(event) => setNoteTags(event.target.value)}
                  placeholder="Ex.: redes, referencia"
                />
              </label>
              <label>
                Link útil (opcional)
                <input
                  value={noteLink}
                  onChange={(event) => setNoteLink(event.target.value)}
                  placeholder="https://..."
                  inputMode="url"
                />
              </label>
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={notePinned}
                  onChange={(event) => setNotePinned(event.target.checked)}
                />
                Fixar no topo da lista
              </label>
              <div className="note-editor field-wide">
                <div className="note-editor-tabs" role="tablist" aria-label="Modo do editor">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!notePreview}
                    className={!notePreview ? "active" : ""}
                    onClick={() => setNotePreview(false)}
                  >
                    Escrever
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={notePreview}
                    className={notePreview ? "active" : ""}
                    onClick={() => setNotePreview(true)}
                  >
                    Visualizar
                  </button>
                </div>
                {notePreview ? (
                  <div className="note-preview">
                    {renderMarkdown(noteContent)}
                  </div>
                ) : (
                  <label>
                    <span className="sr-only">Conteúdo da nota em Markdown</span>
                    <textarea
                      className="note-content-input"
                      value={noteContent}
                      onChange={(event) => setNoteContent(event.target.value)}
                      placeholder={"# Título\n\nEscreva em Markdown..."}
                      rows={9}
                    />
                  </label>
                )}
              </div>
              <div className="form-actions">
                <button type="submit" className="primary-button">
                  {editingNoteId ? "Salvar alterações" : "Salvar nota"}
                </button>
                {editingNoteId && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={resetNoteForm}
                  >
                    Cancelar edição
                  </button>
                )}
              </div>
            </form>

            <div className="snippet-toolbar note-toolbar">
              <label>
                <span className="sr-only">Buscar notas</span>
                <input
                  type="search"
                  value={noteSearch}
                  onChange={(event) => setNoteSearch(event.target.value)}
                  placeholder="Buscar por título, conteúdo ou tag"
                />
              </label>
              <label>
                <span className="sr-only">Filtrar notas por tag</span>
                <select
                  value={noteTagFilter}
                  onChange={(event) => setNoteTagFilter(event.target.value)}
                  aria-label="Filtrar notas por tag"
                >
                  <option value="all">Todas as tags</option>
                  {noteTagOptions.map((tag) => (
                    <option key={tag} value={tag}>
                      #{tag}
                    </option>
                  ))}
                </select>
              </label>
              <span>{visibleNotes.length} nota(s) neste espaço</span>
            </div>

            {openNote && (
              <article
                className="content-card note-reader"
                id={`item-${openNote.id}`}
              >
                <div className="card-heading">
                  <div>
                    <div className="chip-row">
                      {openNote.pinned && (
                        <span className="chip chip-pinned">Fixada</span>
                      )}
                      {openNote.tags.map((tag) => (
                        <span className="chip chip-tag" key={tag}>
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <h2>{openNote.title}</h2>
                    <p>
                      Atualizada em{" "}
                      {new Date(openNote.updatedAt).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="delete-button"
                    onClick={() => setOpenNoteId("")}
                    aria-label="Fechar nota"
                    title="Fechar nota"
                  >
                    ×
                  </button>
                </div>
                {renderMarkdown(openNote.content)}
                <div className="note-actions">
                  {openNote.link && (
                    <a
                      className="secondary-button note-link-button"
                      href={openNote.link}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      Abrir link útil
                    </a>
                  )}
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => togglePinNote(openNote)}
                  >
                    {openNote.pinned ? "Desafixar" : "Fixar"}
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => startEditNote(openNote)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="secondary-button danger-button"
                    onClick={() => deleteNote(openNote)}
                  >
                    Excluir
                  </button>
                </div>
              </article>
            )}

            {visibleNotes.length === 0 ? (
              <p className="empty-state large">
                {noteSearch.trim() || noteTagFilter !== "all"
                  ? "Nenhuma nota encontrada para essa busca neste espaço."
                  : "Nenhuma nota neste espaço ainda. Crie a primeira usando o formulário acima."}
              </p>
            ) : (
              <div className="notes-grid">
                {visibleNotes.map((note) => (
                  <article
                    className={`note-card${highlightId === note.id ? " highlighted" : ""}`}
                    key={note.id}
                  >
                    <div className="chip-row">
                      {note.pinned && (
                        <span className="chip chip-pinned">Fixada</span>
                      )}
                      {note.tags.map((tag) => (
                        <span className="chip chip-tag" key={tag}>
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <h2>{note.title}</h2>
                    <p className="note-excerpt">
                      {markdownExcerpt(note.content) || "Sem conteúdo ainda."}
                    </p>
                    <div className="note-actions">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => {
                          setOpenNoteId(note.id);
                          window.setTimeout(() => {
                            document
                              .getElementById(`item-${note.id}`)
                              ?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }, 60);
                        }}
                      >
                        Abrir
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => togglePinNote(note)}
                      >
                        {note.pinned ? "Desafixar" : "Fixar"}
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => startEditNote(note)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="delete-button"
                        onClick={() => deleteNote(note)}
                        aria-label={`Excluir nota ${note.title}`}
                        title="Excluir nota"
                      >
                        ×
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {view === "snippets" && (
          <section aria-label={`Snippets de ${selectedSpace.name}`}>
            <form className="panel-form snippet-form" onSubmit={saveSnippet}>
              <div className="form-heading">
                <h2>
                  {editingSnippetId
                    ? "Editar snippet"
                    : `Novo snippet em ${selectedSpace.name}`}
                </h2>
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
              <label>
                Tags (separadas por vírgula)
                <input
                  value={snippetTags}
                  onChange={(event) => setSnippetTags(event.target.value)}
                  placeholder="Ex.: git, deploy"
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
              <div className="form-actions">
                <button type="submit" className="primary-button">
                  {editingSnippetId ? "Salvar alterações" : "Salvar snippet"}
                </button>
                {editingSnippetId && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={resetSnippetForm}
                  >
                    Cancelar edição
                  </button>
                )}
              </div>
            </form>

            <div className="snippet-toolbar">
              <label>
                <span className="sr-only">Buscar snippets</span>
                <input
                  type="search"
                  value={snippetSearch}
                  onChange={(event) => setSnippetSearch(event.target.value)}
                  placeholder="Buscar por título, linguagem, código ou tag"
                />
              </label>
              <label>
                <span className="sr-only">Filtrar por linguagem</span>
                <select
                  value={snippetLanguageFilter}
                  onChange={(event) =>
                    setSnippetLanguageFilter(event.target.value)
                  }
                  aria-label="Filtrar snippets por linguagem"
                >
                  <option value="all">Todas as linguagens</option>
                  {snippetLanguages.map((language) => (
                    <option key={language} value={language}>
                      {language}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="sr-only">Filtrar por tag</span>
                <select
                  value={snippetTagFilter}
                  onChange={(event) => setSnippetTagFilter(event.target.value)}
                  aria-label="Filtrar snippets por tag"
                >
                  <option value="all">Todas as tags</option>
                  {snippetTagOptions.map((tag) => (
                    <option key={tag} value={tag}>
                      #{tag}
                    </option>
                  ))}
                </select>
              </label>
              <span>
                {spaceSnippets.length} de {spaceAllSnippets.length} snippet(s)
                neste espaço
              </span>
            </div>

            {spaceSnippets.length === 0 ? (
              <p className="empty-state large">
                {snippetSearch.trim() ||
                snippetLanguageFilter !== "all" ||
                snippetTagFilter !== "all"
                  ? "Nenhum snippet encontrado para essa busca/filtro neste espaço."
                  : "Nenhum snippet neste espaço ainda. Salve o primeiro usando o formulário acima."}
              </p>
            ) : (
              <div className="snippets-grid">
                {spaceSnippets.map((snippet) => (
                  <article className={`snippet-card${highlightId === snippet.id ? " highlighted" : ""}`} id={`item-${snippet.id}`} key={snippet.id}>
                    <div className="card-heading">
                      <div>
                        <div className="chip-row">
                          <span className="chip chip-language">
                            {snippet.language}
                          </span>
                          {snippet.tags.map((tag) => (
                            <span className="chip chip-tag" key={tag}>
                              #{tag}
                            </span>
                          ))}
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
                    <div className="note-actions">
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
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => startEditSnippet(snippet)}
                      >
                        Editar
                      </button>
                    </div>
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
