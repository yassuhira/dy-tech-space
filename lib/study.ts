import { mondayOf, toISODate, todayISO } from "./work-items";
import type { StudySession } from "./types";

/**
 * Regras dos planos de estudo avançados (Sprint 3): meta semanal,
 * materiais por link, sessões, revisões e gráficos de progresso.
 *
 * Datas são textos AAAA-MM-DD locais, como no restante do app, para a
 * comparação "é hoje / já venceu / está nesta semana" ser simples e
 * igual em qualquer aparelho. A semana vai de segunda a domingo,
 * reaproveitando a mesma convenção das sprints do backlog.
 */

/** Meta padrão sugerida na criação da trilha (minutos por semana). */
export const DEFAULT_WEEKLY_GOAL_MINUTES = 150;

/** Limites sensatos para não aceitar valores absurdos por engano. */
const MAX_GOAL_MINUTES = 7 * 24 * 60;
const MAX_SESSION_MINUTES = 24 * 60;

/** Normaliza a meta semanal vinda do formulário, banco ou local antigo. */
export function normalizeWeeklyGoal(value: unknown): number {
  const minutes =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : NaN;
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  return Math.min(Math.round(minutes), MAX_GOAL_MINUTES);
}

/** Normaliza os minutos de uma sessão; 0 significa valor inválido. */
export function normalizeSessionMinutes(value: unknown): number {
  const minutes =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : NaN;
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  return Math.min(Math.round(minutes), MAX_SESSION_MINUTES);
}

/**
 * Aceita link de material apenas http/https. Quem digita só o domínio
 * (ex.: exemplo.com/aula) ganha o https:// na frente; qualquer outro
 * esquema (javascript:, data:, file:) é recusado e vira "".
 */
export function normalizeMaterialUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed)
      ? `https://${trimmed}`
      : "";
  if (!candidate) return "";
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.href;
  } catch {
    return "";
  }
}

/** Valida uma data AAAA-MM-DD real; inválida ou ausente vira "". */
export function normalizeDateISO(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return "";
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return "";
  }
  return value;
}

/** Soma dias a uma data AAAA-MM-DD (para agendar revisões). */
export function addDaysISO(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** "45 min", "1h", "1h30" — leitura rápida de minutos acumulados. */
export function formatMinutes(total: number): string {
  const minutes = Math.max(0, Math.round(total));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h${String(rest).padStart(2, "0")}`;
}

/** Segunda e domingo da semana atual (segunda a domingo). */
export function currentWeekRange(): { start: string; end: string } {
  const start = toISODate(mondayOf(new Date()));
  return { start, end: addDaysISO(start, 6) };
}

export function minutesBetween(
  sessions: StudySession[],
  start: string,
  end: string,
): number {
  return sessions
    .filter((session) => session.date >= start && session.date <= end)
    .reduce((total, session) => total + session.minutes, 0);
}

export interface DayMinutes {
  date: string;
  /** Rótulo curto do dia da semana (seg, ter, ...). */
  label: string;
  minutes: number;
  isToday: boolean;
}

const WEEKDAY_LABEL = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Minutos por dia nos últimos 7 dias, terminando hoje (gráfico CSS). */
export function lastSevenDays(sessions: StudySession[]): DayMinutes[] {
  const today = todayISO();
  const days: DayMinutes[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = addDaysISO(today, -offset);
    const [year, month, day] = date.split("-").map(Number);
    days.push({
      date,
      label: WEEKDAY_LABEL[new Date(year, month - 1, day).getDay()],
      minutes: minutesBetween(sessions, date, date),
      isToday: date === today,
    });
  }
  return days;
}

/**
 * Sequência de dias seguidos com estudo, contando até hoje. Se hoje
 * ainda não teve sessão, a sequência de ontem continua valendo (o dia
 * não acabou); um dia inteiro sem estudo zera a contagem.
 */
export function studyStreak(sessions: StudySession[]): number {
  const studiedDays = new Set(
    sessions.filter((session) => session.minutes > 0).map((s) => s.date),
  );
  let cursor = todayISO();
  if (!studiedDays.has(cursor)) cursor = addDaysISO(cursor, -1);
  let streak = 0;
  while (studiedDays.has(cursor)) {
    streak += 1;
    cursor = addDaysISO(cursor, -1);
  }
  return streak;
}
