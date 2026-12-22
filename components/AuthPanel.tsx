"use client";

import { FormEvent, useState } from "react";
import {
  RECOVERY_FLAG_KEY,
  authRedirectUrl,
  isEmailNotConfirmedError,
  isValidEmailCode,
  normalizeEmailCode,
  validateNewPassword,
} from "@/lib/account";
import { supabase } from "@/lib/supabase";

/**
 * Tela de entrada do modo nuvem: cadastro com confirmação de e-mail, login,
 * recuperação de senha ("Esqueci minha senha") e definição da nova senha.
 *
 * Confirmação e recuperação funcionam pelos dois caminhos que o Supabase
 * oferece: o link do e-mail (padrão) e o código numérico, quando o modelo
 * de e-mail do projeto inclui {{ .Token }}. A sessão fica salva no
 * navegador pelo próprio Supabase.
 */

export type AuthMode = "login" | "signup" | "forgot" | "confirm" | "reset";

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
  if (isEmailNotConfirmedError(message)) {
    return "Sua conta ainda não foi confirmada. Confirme pelo link ou código do e-mail que enviamos, ou peça um novo abaixo.";
  }
  if (
    lower.includes("token has expired") ||
    lower.includes("otp_expired") ||
    lower.includes("invalid token") ||
    lower.includes("token is invalid")
  ) {
    return "Esse código ou link expirou ou já foi usado. Peça um novo e use o mais recente.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests") || lower.includes("over_email_send_rate_limit")) {
    return "Muitas tentativas em pouco tempo. Aguarde um minuto e tente de novo.";
  }
  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "Não foi possível conectar. Verifique sua internet e tente de novo.";
  }
  return `Não foi possível concluir. Detalhe: ${message}`;
}

function redirectUrl(): string {
  return authRedirectUrl(window.location.origin);
}

export default function AuthPanel({
  initialMode = "login",
  onPasswordResetDone,
}: {
  initialMode?: AuthMode;
  /** Chamado depois de definir a nova senha, para o app abrir já logado. */
  onPasswordResetDone?: () => void;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setNotice("");
    setCode("");
    setCodeSent(false);
    setPassword("");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase || loading) return;
    setLoading(true);
    setError("");
    setNotice("");
    const cleanEmail = email.trim();

    try {
      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: redirectUrl() },
        });
        if (signUpError) throw signUpError;
        setPassword("");
        if (!data.session) {
          // Confirm email ligado no Supabase: a conta só entra depois de
          // confirmar pelo link ou pelo código do e-mail.
          setMode("confirm");
          setCodeSent(true);
          setNotice(
            "Conta criada! Enviamos um e-mail de confirmação. Clique no link do e-mail ou digite o código dele aqui para ativar a conta.",
          );
        }
        // Com sessão (confirmação desligada), o app principal assume.
      } else if (mode === "login") {
        const { error: signInError } =
          await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });
        if (signInError) {
          if (isEmailNotConfirmedError(signInError.message)) {
            setMode("confirm");
            setPassword("");
            setNotice(
              "Sua conta ainda não foi confirmada. Confirme pelo link ou código do e-mail, ou peça um novo e-mail de confirmação abaixo.",
            );
            return;
          }
          throw signInError;
        }
      } else if (mode === "forgot" && !codeSent) {
        const { error: resetError } =
          await supabase.auth.resetPasswordForEmail(cleanEmail, {
            redirectTo: redirectUrl(),
          });
        if (resetError) throw resetError;
        setCodeSent(true);
        setNotice(
          "Se existir uma conta com esse e-mail, enviamos as instruções de recuperação. Clique no link do e-mail ou digite o código dele aqui.",
        );
      } else if (mode === "forgot" && codeSent) {
        if (!isValidEmailCode(code)) {
          setError("Digite o código numérico que chegou no seu e-mail.");
          return;
        }
        // Marca antes de validar: a sessão de recuperação não deve abrir o
        // app direto, e sim a tela de definir a nova senha.
        window.sessionStorage.setItem(RECOVERY_FLAG_KEY, "1");
        const { error: verifyError } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: normalizeEmailCode(code),
          type: "recovery",
        });
        if (verifyError) {
          window.sessionStorage.removeItem(RECOVERY_FLAG_KEY);
          throw verifyError;
        }
        setCode("");
        setMode("reset");
        setNotice("Código confirmado. Agora defina a sua nova senha.");
      } else if (mode === "confirm") {
        if (!isValidEmailCode(code)) {
          setError(
            "Digite o código numérico do e-mail de confirmação, ou clique no link do e-mail.",
          );
          return;
        }
        const { error: verifyError } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: normalizeEmailCode(code),
          type: "email",
        });
        if (verifyError) throw verifyError;
        // Conta confirmada e sessão criada: o app principal assume.
      } else if (mode === "reset") {
        const validation = validateNewPassword(newPassword, confirmPassword);
        if (validation) {
          setError(validation);
          return;
        }
        const { error: updateError } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (updateError) throw updateError;
        window.sessionStorage.removeItem(RECOVERY_FLAG_KEY);
        setNewPassword("");
        setConfirmPassword("");
        setResetDone(true);
        setNotice("Senha alterada com sucesso.");
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Erro inesperado ao entrar.";
      setError(translateError(message));
    } finally {
      setLoading(false);
    }
  }

  async function resendConfirmation() {
    if (!supabase || loading) return;
    if (!email.trim()) {
      setError("Digite o e-mail da conta para reenviar a confirmação.");
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: redirectUrl() },
      });
      if (resendError) throw resendError;
      setCodeSent(true);
      setNotice(
        "Enviamos um novo e-mail de confirmação. Use o link ou o código mais recente; os anteriores param de valer.",
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Erro ao reenviar o e-mail.";
      setError(translateError(message));
    } finally {
      setLoading(false);
    }
  }

  async function resendRecovery() {
    if (!supabase || loading) return;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const { error: resetError } =
        await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: redirectUrl(),
        });
      if (resetError) throw resetError;
      setCode("");
      setNotice(
        "Enviamos um novo e-mail de recuperação. Use o link ou o código mais recente; os anteriores param de valer.",
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Erro ao reenviar o e-mail.";
      setError(translateError(message));
    } finally {
      setLoading(false);
    }
  }

  const titles: Record<AuthMode, string> = {
    login: "Entrar",
    signup: "Criar conta",
    forgot: "Recuperar senha",
    confirm: "Confirmar e-mail",
    reset: "Definir nova senha",
  };
  const texts: Record<AuthMode, string> = {
    login:
      "Entre para acessar seus espaços, projetos, tarefas, estudos e snippets em qualquer aparelho.",
    signup:
      "Crie sua conta gratuita para guardar seus espaços na nuvem e sincronizar entre PC e celular. Você vai confirmar o e-mail antes do primeiro acesso. O app começa vazio: o primeiro espaço é você quem cria.",
    forgot:
      "Digite o e-mail da sua conta. Enviamos um link de recuperação e, se o e-mail trouxer um código, você pode digitá-lo aqui.",
    confirm:
      "Sua conta precisa da confirmação do e-mail antes de entrar. Clique no link do e-mail ou digite o código dele aqui.",
    reset: "Escolha a nova senha da sua conta.",
  };
  const submitLabels: Record<AuthMode, string> = {
    login: "Entrar",
    signup: "Criar conta",
    forgot: codeSent ? "Confirmar código" : "Enviar e-mail de recuperação",
    confirm: "Confirmar com código",
    reset: "Salvar nova senha",
  };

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

        <h1>{titles[mode]}</h1>
        <p className="auth-text">{texts[mode]}</p>

        {(mode === "login" || mode === "signup") && (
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
        )}

        {resetDone ? (
          <div className="auth-form">
            {notice && (
              <p className="auth-message auth-notice" role="status">
                {notice}
              </p>
            )}
            <button
              type="button"
              className="primary-button auth-submit"
              onClick={() => {
                if (onPasswordResetDone) {
                  onPasswordResetDone();
                } else {
                  void supabase?.auth.signOut();
                  switchMode("login");
                  setNotice("Senha alterada. Entre com a nova senha.");
                }
              }}
            >
              {onPasswordResetDone ? "Entrar no app" : "Voltar para entrar"}
            </button>
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            {mode !== "reset" && (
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
            )}

            {(mode === "login" || mode === "signup") && (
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
            )}

            {mode === "reset" && (
              <>
                <label>
                  Nova senha
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="Pelo menos 6 caracteres"
                    autoComplete="new-password"
                    minLength={6}
                    required
                    autoFocus
                  />
                </label>
                <label>
                  Confirmar nova senha
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(event) =>
                      setConfirmPassword(event.target.value)
                    }
                    placeholder="Repita a nova senha"
                    autoComplete="new-password"
                    minLength={6}
                    required
                  />
                </label>
              </>
            )}

            {((mode === "forgot" && codeSent) || mode === "confirm") && (
              <label>
                Código do e-mail
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="Ex.: 123456"
                />
              </label>
            )}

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
              {loading ? "Aguarde..." : submitLabels[mode]}
            </button>

            <div className="auth-links">
              {mode === "login" && (
                <>
                  <button
                    type="button"
                    className="auth-link"
                    onClick={() => switchMode("forgot")}
                  >
                    Esqueci minha senha
                  </button>
                  <button
                    type="button"
                    className="auth-link"
                    onClick={() => switchMode("confirm")}
                  >
                    Confirmar e-mail da conta
                  </button>
                </>
              )}
              {mode === "confirm" && (
                <button
                  type="button"
                  className="auth-link"
                  onClick={() => void resendConfirmation()}
                  disabled={loading}
                >
                  Reenviar e-mail de confirmação
                </button>
              )}
              {mode === "forgot" && codeSent && (
                <button
                  type="button"
                  className="auth-link"
                  onClick={() => void resendRecovery()}
                  disabled={loading}
                >
                  Reenviar e-mail de recuperação
                </button>
              )}
              {(mode === "forgot" || mode === "confirm") && (
                <button
                  type="button"
                  className="auth-link"
                  onClick={() => switchMode("login")}
                >
                  Voltar para entrar
                </button>
              )}
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
