import type { DashboardPrefs, DashboardWidgetId } from "./types";

/**
 * Regras do dashboard personalizável (Sprint 5).
 *
 * A Visão geral é montada por seções (widgets) que a pessoa pode
 * mostrar, ocultar e reordenar com botões subir/descer — funciona bem
 * no celular, sem arrastar. Dentro da seção de métricas, cada cartão
 * (sprint atual, atrasados, estudo na semana, revisões, notas etc.)
 * também pode ser ocultado individualmente.
 *
 * A preferência é salva na conta (tabela user_preferences) no modo
 * nuvem e no localStorage no modo local. O padrão abaixo reproduz o
 * layout das sprints anteriores, com lembretes, gráficos e GitHub
 * entrando como seções novas visíveis.
 */

export const DASHBOARD_WIDGETS: { id: DashboardWidgetId; label: string }[] = [
  { id: "metricas", label: "Cartões de métricas" },
  { id: "lembretes", label: "Lembretes" },
  { id: "graficos", label: "Gráficos de itens" },
  { id: "atalhos", label: "Atalhos das abas" },
  { id: "proximas", label: "Próximas tarefas" },
  { id: "planos", label: "Planos em andamento" },
  { id: "github", label: "Repositórios do GitHub" },
];

/** Cartões individuais dentro da seção de métricas. */
export const DASHBOARD_METRICS: { id: string; label: string }[] = [
  { id: "metrica-espacos", label: "Espaços" },
  { id: "metrica-projetos", label: "Projetos ativos" },
  { id: "metrica-abertas", label: "Tarefas abertas" },
  { id: "metrica-concluidas", label: "Concluídas" },
  { id: "metrica-sprint", label: "Sprint atual" },
  { id: "metrica-atrasados", label: "Atrasados" },
  { id: "metrica-snippets", label: "Snippets" },
  { id: "metrica-notas", label: "Notas" },
  { id: "metrica-estudo", label: "Estudo na semana" },
  { id: "metrica-revisoes", label: "Revisões pendentes" },
  { id: "metrica-progresso", label: "Progresso de estudo" },
];

export const DEFAULT_DASHBOARD_PREFS: DashboardPrefs = {
  order: DASHBOARD_WIDGETS.map((widget) => widget.id),
  hidden: [],
};

const WIDGET_IDS = new Set<string>(DASHBOARD_WIDGETS.map((w) => w.id));
const HIDEABLE_IDS = new Set<string>([
  ...DASHBOARD_WIDGETS.map((w) => w.id),
  ...DASHBOARD_METRICS.map((m) => m.id),
]);

/**
 * Normaliza a preferência vinda do banco, do localStorage ou de uma
 * versão antiga: ids desconhecidos saem, widgets novos que ainda não
 * estão na ordem salva entram no fim (visíveis) e duplicadas somem.
 */
export function normalizeDashboardPrefs(value: unknown): DashboardPrefs {
  if (typeof value !== "object" || value === null) {
    return {
      order: [...DEFAULT_DASHBOARD_PREFS.order],
      hidden: [],
    };
  }
  const raw = value as { order?: unknown; hidden?: unknown };
  const order: DashboardWidgetId[] = [];
  if (Array.isArray(raw.order)) {
    for (const item of raw.order) {
      if (
        typeof item === "string" &&
        WIDGET_IDS.has(item) &&
        !order.includes(item as DashboardWidgetId)
      ) {
        order.push(item as DashboardWidgetId);
      }
    }
  }
  for (const widget of DASHBOARD_WIDGETS) {
    if (!order.includes(widget.id)) order.push(widget.id);
  }
  const hidden: string[] = [];
  if (Array.isArray(raw.hidden)) {
    for (const item of raw.hidden) {
      if (
        typeof item === "string" &&
        HIDEABLE_IDS.has(item) &&
        !hidden.includes(item)
      ) {
        hidden.push(item);
      }
    }
  }
  return { order, hidden };
}
