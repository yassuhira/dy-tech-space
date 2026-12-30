export const THEME_STORAGE_KEY = "dy-tech-space-theme";
export const THEMES = ["praia", "mata", "ipe", "padrao"] as const;
export const THEME_MODES = ["light", "dark"] as const;
export type ThemeName = (typeof THEMES)[number];
export type ThemeMode = (typeof THEME_MODES)[number];
export interface ThemePreference { theme: ThemeName; mode: ThemeMode }
export const DEFAULT_THEME: ThemePreference = { theme: "praia", mode: "light" };

export function parseThemePreference(value: string | null): ThemePreference {
  if (!value) return DEFAULT_THEME;
  try {
    const parsed = JSON.parse(value) as Partial<ThemePreference>;
    return {
      theme: THEMES.includes(parsed.theme as ThemeName) ? (parsed.theme as ThemeName) : DEFAULT_THEME.theme,
      mode: THEME_MODES.includes(parsed.mode as ThemeMode) ? (parsed.mode as ThemeMode) : DEFAULT_THEME.mode,
    };
  } catch { return DEFAULT_THEME; }
}
export function serializeThemePreference(p: ThemePreference): string { return JSON.stringify(p); }
