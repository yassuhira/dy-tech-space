"use client";

import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";

/**
 * Tela de entrada do modo nuvem: cadastro e login por e-mail e senha.
 * A sessão fica salva no navegador pelo próprio Supabase, então a pessoa
 * não precisa entrar de novo a cada abertura do app.
 */

type Mode = "login" | "signup";

function translateError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos. Confira e tente de novo.";
  }
  if (lower.includes("user already registered")) {
    return "Este e-mail já tem conta. Use a opção Entrar.";
  }
  if (lower.includes("password should be at least")) {
    return "A senha precisa ter pelo menos 6 caracteres.";
  }
  if (lower.includes("unable to validate email") || lower.includes("invalid email")) {
    return "Este e-mail não parece válido. Confira o endereço digitado.";
  }
  if (lower.includes("email not confirmed")) {
    return "Sua conta ainda não foi confirmada. Abra o e-mail de confirmação que enviamos e depois entre por aqui.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Muitas tentativas em pouco tempo. Aguarde um minuto e tente de novo.";
  }
  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "Não foi possível conectar. Verifique sua internet e tente de novo.";
  }
  return `Não foi possível concluir. Detalhe: ${message}`;
}

export default function AuthPanel() {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase || loading) return;
    setLoading(true);
    setError("");
    setNotice("");

    try {
      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          // Cadastro criado, mas o projeto exige confirmar o e-mail antes
          // do primeiro login.
          setNotice(
            "Conta criada! Enviamos um e-mail de confirmação para você. Confirme pelo link do e-mail e depois entre por aqui.",
          );
          setMode("login");
          setPassword("");
        }
        // Com sessão, o app principal recebe o login e carrega os dados.
      } else {
        const { error: signInError } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
        if (signInError) throw signInError;
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Erro inesperado ao entrar.";
      setError(translateError(message));
    } finally {
      setLoading(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setNotice("");
  }

  return (
    <div className="auth-shell">
      <section className="auth-panel" aria-label="Entrar no DY Tech Space">
        <div className="brand auth-brand">
          <div className="brand-mark" aria-hidden="true">
            DY
          </div>
          <div>
            <strong>DY Tech Space</strong>
            <span>Seu espaço, suas regras</span>
          </div>
        </div>

        <h1>{mode === "login" ? "Entrar" : "Criar conta"}</h1>
        <p className="auth-text">
          {mode === "login"
            ? "Entre para acessar seus espaços, projetos, tarefas, estudos e snippets em qualquer aparelho."
            : "Crie sua conta gratuita para guardar seus espaços na nuvem e sincronizar entre PC e celular. O app começa vazio: o primeiro espaço é você quem cria."}
        </p>

        <div className="auth-tabs" role="tablist" aria-label="Entrar ou criar conta">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={mode === "login" ? "active" : ""}
            onClick={() => switchMode("login")}
          >
            Entrar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            className={mode === "signup" ? "active" : ""}
            onClick={() => switchMode("signup")}
          >
            Criar conta
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            E-mail
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="voce@exemplo.com"
              autoComplete="email"
              required
              autoFocus
            />
          </label>
          <label>
            Senha
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={
                mode === "signup" ? "Pelo menos 6 caracteres" : "Sua senha"
              }
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              minLength={6}
              required
            />
          </label>

          {error && (
            <p className="auth-message auth-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="auth-message auth-notice" role="status">
              {notice}
            </p>
          )}

          <button
            type="submit"
            className="primary-button auth-submit"
            disabled={loading}
          >
            {loading
              ? mode === "login"
                ? "Entrando..."
                : "Criando conta..."
              : mode === "login"
                ? "Entrar"
                : "Criar conta"}
          </button>
        </form>
      </section>
    </div>
  );
}
