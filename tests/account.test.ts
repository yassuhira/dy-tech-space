import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  authRedirectUrl,
  isEmailNotConfirmedError,
  isMissingDeleteFunctionError,
  isValidEmailCode,
  matchesDeleteConfirmation,
  normalizeEmailCode,
  validateNewPassword,
} from "../lib/account";

describe("validateNewPassword", () => {
  it("recusa senha curta", () => {
    assert.match(validateNewPassword("12345", "12345"), /pelo menos 6/);
  });

  it("recusa confirmação diferente", () => {
    assert.match(validateNewPassword("segredo1", "segredo2"), /não é igual/);
  });

  it("aceita senha válida e igual à confirmação", () => {
    assert.equal(validateNewPassword("segredo1", "segredo1"), "");
  });
});

describe("código de e-mail", () => {
  it("remove espaços e separadores", () => {
    assert.equal(normalizeEmailCode(" 123 456 "), "123456");
  });

  it("aceita 6 dígitos e recusa código curto", () => {
    assert.equal(isValidEmailCode("123456"), true);
    assert.equal(isValidEmailCode("12345"), false);
    assert.equal(isValidEmailCode("abcdef"), false);
  });
});

describe("matchesDeleteConfirmation", () => {
  it("aceita o e-mail da conta sem diferenciar caixa/espaços", () => {
    assert.equal(
      matchesDeleteConfirmation(" Pessoa@Exemplo.com ", "pessoa@exemplo.com"),
      true,
    );
  });

  it("recusa outro e-mail e texto vazio", () => {
    assert.equal(
      matchesDeleteConfirmation("outra@exemplo.com", "pessoa@exemplo.com"),
      false,
    );
    assert.equal(matchesDeleteConfirmation("", "pessoa@exemplo.com"), false);
  });
});

describe("detecção de erros do Supabase", () => {
  it("reconhece e-mail não confirmado", () => {
    assert.equal(isEmailNotConfirmedError("Email not confirmed"), true);
    assert.equal(isEmailNotConfirmedError("Invalid login credentials"), false);
  });

  it("reconhece função de exclusão ausente", () => {
    assert.equal(
      isMissingDeleteFunctionError(
        "Could not find the function public.delete_own_account in the schema cache",
      ),
      true,
    );
    assert.equal(isMissingDeleteFunctionError("permission denied"), false);
  });
});

describe("authRedirectUrl", () => {
  it("monta a raiz do app a partir da origem", () => {
    assert.equal(
      authRedirectUrl("https://dy-tech-space.yassulabs.workers.dev"),
      "https://dy-tech-space.yassulabs.workers.dev/",
    );
    assert.equal(authRedirectUrl("http://localhost:3000/"), "http://localhost:3000/");
  });
});
