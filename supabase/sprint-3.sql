-- =====================================================================
-- DY Tech Space — Sprint 3: planos de estudo avançados
-- =====================================================================
-- Como usar: no painel do Supabase, abra SQL Editor, cole este arquivo
-- inteiro e clique em Run. Rode ANTES de publicar/testar a versão 0.4.0
-- do app, para meta semanal, materiais, revisões e sessões já nascerem
-- salvando no banco.
--
-- Pode rodar mais de uma vez sem quebrar nada e sem apagar dados:
-- as colunas usam "add column if not exists", a tabela nova usa
-- "create table if not exists" e as políticas são recriadas do zero.
-- Trilhas e itens que já existem ganham os padrões (sem meta, sem
-- material, sem revisão agendada).
-- =====================================================================

-- weekly_goal_minutes: meta semanal da trilha, em minutos (0 = sem meta).
alter table public.study_plans
  add column if not exists weekly_goal_minutes integer not null default 0;

-- material_url: link http/https do material do item (null = sem material).
alter table public.study_items
  add column if not exists material_url text;

-- review_date: data da próxima revisão do item (null = não agendada).
alter table public.study_items
  add column if not exists review_date date;

-- Limites dos valores novos. Os blocos DO tornam a criação das
-- restrições segura para rodar o script de novo.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'study_plans_weekly_goal_check'
      and conrelid = 'public.study_plans'::regclass
  ) then
    alter table public.study_plans
      add constraint study_plans_weekly_goal_check
      check (weekly_goal_minutes >= 0 and weekly_goal_minutes <= 10080);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'study_items_material_url_check'
      and conrelid = 'public.study_items'::regclass
  ) then
    alter table public.study_items
      add constraint study_items_material_url_check
      check (
        material_url is null
        or material_url ~* '^https?://'
      );
  end if;
end
$$;

-- ---------------------------------------------------------------------
-- study_sessions: sessões de estudo registradas.
-- plan_id é obrigatório e some junto com a trilha (cascade). item_id é
-- opcional: excluir o item apenas desvincula a sessão (set null), para
-- os minutos continuarem contando na trilha.
-- ---------------------------------------------------------------------
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  plan_id uuid not null
    references public.study_plans (id) on delete cascade,
  item_id uuid
    references public.study_items (id) on delete set null,
  session_date date not null default current_date,
  minutes integer not null
    check (minutes > 0 and minutes <= 1440),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Índices para as consultas do app (por dono, trilha, item e data).
create index if not exists study_sessions_user_id_idx
  on public.study_sessions (user_id);
create index if not exists study_sessions_plan_id_idx
  on public.study_sessions (plan_id);
create index if not exists study_sessions_item_id_idx
  on public.study_sessions (item_id);
create index if not exists study_sessions_date_idx
  on public.study_sessions (session_date);
create index if not exists study_items_review_date_idx
  on public.study_items (review_date);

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

drop trigger if exists study_sessions_set_updated_at on public.study_sessions;
create trigger study_sessions_set_updated_at
  before update on public.study_sessions
  for each row execute function public.set_updated_at();

-- =====================================================================
-- Row Level Security (RLS) das sessões
-- =====================================================================
-- Mesmo padrão das outras tabelas: a pessoa logada só enxerga e altera
-- as próprias sessões, e só pode registrar sessão em trilha (e item)
-- dela mesma.
-- =====================================================================

alter table public.study_sessions enable row level security;

drop policy if exists "study_sessions_select_own" on public.study_sessions;
create policy "study_sessions_select_own" on public.study_sessions
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "study_sessions_insert_own" on public.study_sessions;
create policy "study_sessions_insert_own" on public.study_sessions
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.study_plans
      where study_plans.id = plan_id
        and study_plans.user_id = auth.uid()
    )
    and (
      item_id is null
      or exists (
        select 1 from public.study_items
        where study_items.id = item_id
          and study_items.user_id = auth.uid()
          and study_items.plan_id = study_sessions.plan_id
      )
    )
  );

drop policy if exists "study_sessions_update_own" on public.study_sessions;
create policy "study_sessions_update_own" on public.study_sessions
  for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.study_plans
      where study_plans.id = plan_id
        and study_plans.user_id = auth.uid()
    )
    and (
      item_id is null
      or exists (
        select 1 from public.study_items
        where study_items.id = item_id
          and study_items.user_id = auth.uid()
          and study_items.plan_id = study_sessions.plan_id
      )
    )
  );

drop policy if exists "study_sessions_delete_own" on public.study_sessions;
create policy "study_sessions_delete_own" on public.study_sessions
  for delete to authenticated
  using (auth.uid() = user_id);
