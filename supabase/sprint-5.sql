-- =====================================================================
-- DY Tech Space — Sprint 5: dashboard personalizável e automações
-- =====================================================================
-- Como usar: no painel do Supabase, abra SQL Editor, cole este arquivo
-- inteiro e clique em Run. Rode ANTES de publicar/testar a versão 0.6.0
-- do app, para recorrência, data de conclusão e preferências do
-- dashboard já nascerem salvando no banco.
--
-- Pode rodar mais de uma vez sem quebrar nada e sem apagar dados:
-- as colunas novas usam "add column if not exists", a tabela nova usa
-- "create table if not exists" e as políticas são recriadas do zero.
-- Itens que já existem ganham recorrência "nenhuma" e sem data de
-- conclusão, como estavam.
-- =====================================================================

-- recurrence: nenhuma, diaria, semanal ou mensal. Ao concluir um item
-- recorrente, o app cria automaticamente a próxima ocorrência.
alter table public.tasks
  add column if not exists recurrence text not null default 'nenhuma';

-- completed_at: quando o item foi concluído (null = aberto, ou
-- concluído antes desta sprint). Alimenta o gráfico de concluídos
-- por dia dos últimos 7 dias.
alter table public.tasks
  add column if not exists completed_at timestamptz;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_recurrence_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_recurrence_check
      check (recurrence in ('nenhuma', 'diaria', 'semanal', 'mensal'));
  end if;
end
$$;

create index if not exists tasks_completed_at_idx
  on public.tasks (completed_at);

-- ---------------------------------------------------------------------
-- user_preferences: preferências da conta, uma linha por pessoa.
-- dashboard guarda a ordem e a visibilidade dos widgets da Visão
-- geral em JSON ({"order": [...], "hidden": [...]}).
-- ---------------------------------------------------------------------
create table if not exists public.user_preferences (
  user_id uuid primary key
    references auth.users (id) on delete cascade,
  dashboard jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Trigger de updated_at, igual às outras tabelas. A função
-- public.set_updated_at() já existe desde o schema.sql; o
-- "create or replace" abaixo só garante que ela exista mesmo se este
-- arquivo for rodado sozinho num banco parcial.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_preferences_set_updated_at
  on public.user_preferences;
create trigger user_preferences_set_updated_at
  before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- =====================================================================
-- Row Level Security (RLS) das preferências
-- =====================================================================
-- Mesmo padrão das outras tabelas: a pessoa logada só enxerga e altera
-- a própria linha de preferências.
-- =====================================================================

alter table public.user_preferences enable row level security;

drop policy if exists "user_preferences_select_own"
  on public.user_preferences;
create policy "user_preferences_select_own" on public.user_preferences
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "user_preferences_insert_own"
  on public.user_preferences;
create policy "user_preferences_insert_own" on public.user_preferences
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_preferences_update_own"
  on public.user_preferences;
create policy "user_preferences_update_own" on public.user_preferences
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_preferences_delete_own"
  on public.user_preferences;
create policy "user_preferences_delete_own" on public.user_preferences
  for delete to authenticated
  using (auth.uid() = user_id);
