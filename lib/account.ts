/**
 * Regras puras dos fluxos de conta (recuperação de senha, confirmação de
 * e-mail e exclusão de conta), separadas da tela para poderem ser testadas.
 * Nenhuma senha ou código é guardado aqui: só validações de formato.
 */

export const MIN_PASSWORD_LENGTH = 6;

/** Marca local (sessionStorage) de que a sessão atual veio de recuperação. */
export const RECOVERY_FLAG_KEY = "dy-tech-space-password-recovery";

/** Valida a nova senha da recuperação. Retorna a mensagem de erro ou "". */
export function validateNewPassword(
  password: string,
  confirmation: string,
): string {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `A nova senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (password !== confirmation) {
    return "A confirmação não é igual à nova senha. Confira e tente de novo.";
  }
  return "";
}

/** Código de e-mail: só dígitos, sem espaços (o Supabase usa 6 por padrão). */
export function normalizeEmailCode(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function isValidEmailCode(raw: string): boolean {
  const code = normalizeEmailCode(raw);
  return code.length >= 6 && code.length <= 10;
}

/**
 * Confirmação forte da exclusão: a pessoa digita o próprio e-mail.
 * Compara sem diferenciar maiúsculas nem espaços nas pontas.
 */
export function matchesDeleteConfirmation(
  typed: string,
  accountEmail: string,
): boolean {
  const a = typed.trim().toLowerCase();
  const b = accountEmail.trim().toLowerCase();
  return a.length > 0 && a === b;
}

/** O erro do Supabase indica conta ainda não confirmada por e-mail? */
export function isEmailNotConfirmedError(message: string): boolean {
  return message.toLowerCase().includes("email not confirmed");
}

/** O erro indica que a função de exclusão ainda não existe no banco? */
export function isMissingDeleteFunctionError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("delete_own_account") &&
    (lower.includes("does not exist") ||
      lower.includes("could not find") ||
      lower.includes("schema cache") ||
      lower.includes("not found"))
  );
}

/**
 * Endereço para onde os links de e-mail (confirmação e recuperação) voltam:
 * a raiz do próprio app, seja no endereço publicado ou no localhost.
 */
export function authRedirectUrl(origin: string): string {
  return `${origin.replace(/\/+$/, "")}/`;
}
