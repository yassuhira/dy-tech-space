"use client";
import { useEffect, useState } from "react";
import { DEFAULT_THEME, parseThemePreference, serializeThemePreference, THEME_STORAGE_KEY, type ThemeMode, type ThemeName, type ThemePreference } from "@/lib/theme";

const OPTIONS: { value: ThemeName; label: string }[] = [
  { value: "praia", label: "Praia" }, { value: "mata", label: "Mata" }, { value: "ipe", label: "Ipê" },
];
const LABELS: Record<ThemeName, string> = {
  praia: "Praia", mata: "Mata", ipe: "Ipê", padrao: "Padrão DY",
};

function apply(p: ThemePreference) {
  document.documentElement.dataset.theme = p.theme;
  document.documentElement.dataset.mode = p.mode;
  document.documentElement.style.colorScheme = p.mode;
}

function Landscape({ theme }: { theme: ThemeName }) {
  return (
    <svg className="theme-landscape" viewBox="0 0 320 92" role="img" aria-label={`Paisagem do tema ${LABELS[theme]}`} preserveAspectRatio="none">
      <rect width="320" height="92" className="landscape-sky" />
      <circle cx="258" cy="24" r="15" className="landscape-sun" />
      {theme === "praia" && <>
        <path d="M0 52 Q55 38 110 50 T220 48 T320 54 V92 H0Z" className="landscape-water" />
        <path d="M0 72 Q80 58 160 70 T320 68 V92 H0Z" className="landscape-ground" />
        <path d="M42 68 q5-28 18-38 M60 30 q-18-12-30-4 M60 30 q4-18 20-20 M60 30 q18-8 27 5" className="landscape-detail" />
      </>}
      {theme === "mata" && <>
        <path d="M0 62 Q70 30 145 55 T320 48 V92 H0Z" className="landscape-water" />
        <path d="M0 78 Q90 55 180 72 T320 70 V92 H0Z" className="landscape-ground" />
        <path d="M45 76 V42 M45 52 L28 66 M45 46 L62 62 M105 80 V34 M105 48 L84 64 M105 42 L126 60 M230 78 V44 M230 56 L212 68 M230 50 L248 64" className="landscape-detail" />
      </>}
      {theme === "ipe" && <>
        <path d="M0 66 Q90 42 180 60 T320 56 V92 H0Z" className="landscape-water" />
        <path d="M0 80 Q110 64 320 76 V92 H0Z" className="landscape-ground" />
        <path d="M78 82 V48 M78 58 L54 42 M78 52 L104 36 M238 82 V54 M238 62 L218 50 M238 58 L260 46" className="landscape-detail" />
        <circle cx="52" cy="40" r="17" className="landscape-bloom" /><circle cx="82" cy="30" r="20" className="landscape-bloom" />
        <circle cx="108" cy="42" r="15" className="landscape-bloom" /><circle cx="238" cy="42" r="18" className="landscape-bloom" />
      </>}
      {theme === "padrao" && <>
        <path d="M0 64 Q72 34 146 56 T320 46 V92 H0Z" className="landscape-water" />
        <path d="M0 80 Q104 58 204 72 T320 70 V92 H0Z" className="landscape-ground" />
        <circle cx="70" cy="34" r="5" className="landscape-bloom" />
        <circle cx="112" cy="22" r="3" className="landscape-bloom" />
        <circle cx="178" cy="38" r="4" className="landscape-bloom" />
      </>}
    </svg>
  );
}

export default function ThemePicker() {
  const [pref, setPref] = useState<ThemePreference>(DEFAULT_THEME);
  useEffect(() => {
    const saved = parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
    setPref(saved); apply(saved);
  }, []);
  function choose(next: ThemePreference) {
    setPref(next); apply(next);
    window.localStorage.setItem(THEME_STORAGE_KEY, serializeThemePreference(next));
  }
  return (
    <section className="theme-picker" aria-label="Aparência">
      <Landscape theme={pref.theme} />
      <div className="theme-picker-body">
        <div className="theme-picker-heading"><strong>Aparência</strong><span>Paisagens e padrão</span></div>
        <div className="theme-options" role="group" aria-label="Tema">
          {OPTIONS.map((o) => (
            <button key={o.value} type="button" className={pref.theme === o.value ? "active" : ""} aria-pressed={pref.theme === o.value}
              onClick={() => choose({ ...pref, theme: o.value })}>{o.label}</button>
          ))}
        </div>
        <div className="theme-options theme-defaults" role="group" aria-label="Tema padrão claro ou escuro">
          {(["light", "dark"] as ThemeMode[]).map((mode) => {
            const active = pref.theme === "padrao" && pref.mode === mode;
            return (
              <button key={mode} type="button" className={active ? "active" : ""} aria-pressed={active}
                onClick={() => choose({ theme: "padrao", mode })}>
                {mode === "light" ? "Padrão claro" : "Padrão escuro"}
              </button>
            );
          })}
        </div>
        <div className="theme-options theme-mode" role="group" aria-label="Modo claro ou escuro">
          {(["light", "dark"] as ThemeMode[]).map((mode) => (
            <button key={mode} type="button" className={pref.mode === mode ? "active" : ""} aria-pressed={pref.mode === mode}
              onClick={() => choose({ ...pref, mode })}>{mode === "light" ? "Claro" : "Escuro"}</button>
          ))}
        </div>
      </div>
    </section>
  );
}
