import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Cliente do Supabase (login + banco Postgres na nuvem).
 *
 * As duas variáveis abaixo são públicas por natureza: a URL do projeto e a
 * chave publicável (publishable key, antiga "anon") podem aparecer no navegador. Quem protege os
 * dados é o Row Level Security do banco (veja supabase/schema.sql): cada
 * usuário só enxerga as próprias linhas.
 *
 * Nunca coloque a chave secreta (secret key, antiga "service_role") aqui nem em variável NEXT_PUBLIC_*:
 * ela ignora o RLS e daria acesso total ao banco a qualquer visitante.
 *
 * Se as variáveis não estiverem configuradas (por exemplo, ao clonar o
 * repositório e rodar localmente sem .env.local), o app funciona em modo
 * local, salvando no navegador, como nas sprints anteriores.
 */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isCloudConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(supabaseUrl as string, supabasePublishableKey as string)
  : null;
