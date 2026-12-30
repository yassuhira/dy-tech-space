import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_THEME, parseThemePreference, serializeThemePreference } from "../lib/theme";

test("tema padrão é Praia claro", () => {
  assert.deepEqual(parseThemePreference(null), DEFAULT_THEME);
  assert.deepEqual(DEFAULT_THEME, { theme: "praia", mode: "light" });
});
test("preferência válida é restaurada", () => {
  assert.deepEqual(parseThemePreference(serializeThemePreference({ theme: "ipe", mode: "dark" })), { theme: "ipe", mode: "dark" });
});
test("opções padrão claro e escuro são restauradas", () => {
  assert.deepEqual(parseThemePreference('{"theme":"padrao","mode":"light"}'), { theme: "padrao", mode: "light" });
  assert.deepEqual(parseThemePreference('{"theme":"padrao","mode":"dark"}'), { theme: "padrao", mode: "dark" });
});
test("valor inválido cai no padrão sem quebrar", () => {
  assert.deepEqual(parseThemePreference("lixo"), DEFAULT_THEME);
  assert.deepEqual(parseThemePreference('{"theme":"x","mode":"y"}'), DEFAULT_THEME);
});
