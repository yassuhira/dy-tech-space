-- =====================================================================
-- DY Tech Space — estrutura do banco de dados (Supabase / Postgres)
-- =====================================================================
-- Como usar: no painel do Supabase, abra SQL Editor, cole este arquivo
-- inteiro e clique em Run. Pode rodar mais de uma vez sem quebrar nada:
-- as tabelas usam "create table if not exists" e as políticas são
-- recriadas do zero a cada execução.
--
-- Ideia geral: cada tabela guarda um tipo de informação do app
-- (espaços, projetos, tarefas, planos de estudo, itens, snippets e notas).
-- Toda linha tem user_id, que diz de quem é aquele dado. O Row Level
-- Security (RLS), ativado no fim do arquivo, garante no próprio banco
-- que cada pessoa só enxerga e altera as próprias linhas — mesmo que
-- alguém tente consultar a API direto com a chave pública do app.
-- =====================================================================

-- gen_random_uuid() gera os ids únicos (uuid) de cada linha.
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Função utilitária: mantém updated_at sempre com o horário da última
-- alteração, sem o app precisar se preocupar com isso.
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- spaces: os espaços que a pessoa cria (não existe nenhum predefinido).
-- ---------------------------------------------------------------------
create table if not exists public.spaces (
  id uuid primary key default gen_random_uuid(),
  -- Dono do registro. auth.uid() é o usuário logado; o padrão preenche
  -- sozinho. Se a conta for apagada, os dados dela somem junto (cascade).
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  color text not null default '#38bdf8',
  symbol text not null default 'DY',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- projects: projetos e laboratórios dentro de um espaço.
-- Se o espaço for excluído, os projetos dele também são (cascade).
-- ---------------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  space_id uuid not null
    references public.spaces (id) on delete cascade,
  title text not null,
  description text not null default '',
  area text not null default 'Geral',
  -- check limita os valores aceitos aos que o app conhece.
  type text not null default 'projeto'
    check (type in ('projeto', 'laboratorio')),
  status text not null default 'ideia'
    check (status in ('ideia', 'em_andamento', 'pausado', 'concluido')),
  next_step text not null default '',
  stack text not null default '',
  link text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- tasks: itens de trabalho do backlog e do board de um espaço.
-- project_id é opcional: excluir o projeto apenas desvincula o item
-- (on delete set null), sem apagar o item.
-- Sprint 2: item_type (tipo do item), tags (lista livre) e sprint_week
-- (segunda-feira da semana da sprint; null = backlog sem sprint).
-- Sprint 5: recurrence (nenhuma/diaria/semanal/mensal) e completed_at
-- (quando foi concluído; null = aberto).
-- ---------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  space_id uuid not null
    references public.spaces (id) on delete cascade,
  project_id uuid
    references public.projects (id) on delete set null,
  title text not null,
  item_type text not null default 'tarefa'
    check (item_type in ('tarefa', 'bug', 'ideia', 'meta', 'estudo', 'pessoal')),
  tags text[] not null default '{}',
  sprint_week date
    check (
      sprint_week is null
      or extract(isodow from sprint_week) = 1
    ),
  priority text not null default 'media'
    check (priority in ('baixa', 'media', 'alta')),
  due_date date,
  status text not null default 'todo'
    check (status in ('todo', 'doing', 'done')),
  recurrence text not null default 'nenhuma'
    check (recurrence in ('nenhuma', 'diaria', 'semanal', 'mensal')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Bancos criados na Sprint 1 (tabela tasks já existente sem as colunas
-- da Sprint 2): o mesmo ajuste de supabase/sprint-2.sql, para este
-- arquivo continuar servindo tanto para instalação nova quanto para
-- atualização. Itens existentes ganham os padrões, nada é apagado.
alter table public.tasks
  add column if not exists item_type text not null default 'tarefa';
alter table public.tasks
  add column if not exists tags text[] not null default '{}';
alter table public.tasks
  add column if not exists sprint_week date;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_item_type_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_item_type_check
      check (item_type in ('tarefa', 'bug', 'ideia', 'meta', 'estudo', 'pessoal'));
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_sprint_week_monday_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_sprint_week_monday_check
      check (
        sprint_week is null
        or extract(isodow from sprint_week) = 1
      );
  end if;
end
$$;

-- Bancos criados antes da Sprint 5: o mesmo ajuste de
-- supabase/sprint-5.sql para as colunas novas de tasks.
alter table public.tasks
  add column if not exists recurrence text not null default 'nenhuma';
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

-- ---------------------------------------------------------------------
-- study_plans: trilhas de estudo de um espaço.
-- Sprint 3: weekly_goal_minutes é a meta semanal em minutos (0 = sem meta).
-- ---------------------------------------------------------------------
create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  space_id uuid not null
    references public.spaces (id) on delete cascade,
  title text not null,
  description text not null default '',
  area text not null default 'Geral',
  weekly_goal_minutes integer not null default 0
    constraint study_plans_weekly_goal_check
    check (weekly_goal_minutes >= 0 and weekly_goal_minutes <= 10080),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- study_items: módulos/itens de uma trilha, com ordem de exibição.
-- Excluir a trilha apaga os itens dela (cascade).
-- Sprint 3: material_url (link http/https do material) e review_date
-- (data da próxima revisão; null = não agendada).
-- ---------------------------------------------------------------------
create table if not exists public.study_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  plan_id uuid not null
    references public.study_plans (id) on delete cascade,
  title text not null,
  status text not null default 'a_fazer'
    check (status in ('a_fazer', 'estudando', 'concluido')),
  material_url text
    constraint study_items_material_url_check
    check (material_url is null or material_url ~* '^https?://'),
  review_date date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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

-- ---------------------------------------------------------------------
-- snippets: comandos e trechos de código salvos por espaço.
-- ---------------------------------------------------------------------
create table if not exists public.snippets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  space_id uuid not null
    references public.spaces (id) on delete cascade,
  title text not null,
  language text not null default 'texto',
  code text not null default '',
  note text not null default '',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- notes: páginas de nota/wiki por espaço, em Markdown (Sprint 4).
-- link é o link útil opcional da nota (só http/https). pinned marca
-- as notas fixadas, que aparecem primeiro na lista.
-- ---------------------------------------------------------------------
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  space_id uuid not null
    references public.spaces (id) on delete cascade,
  title text not null,
  content text not null default '',
  tags text[] not null default '{}',
  link text
    check (link is null or link ~* '^https?://'),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Bancos criados antes da Sprint 3 (tabelas já existentes sem as
-- colunas novas): o mesmo ajuste de supabase/sprint-3.sql, para este
-- arquivo continuar servindo tanto para instalação nova quanto para
-- atualização. Registros existentes ganham os padrões, nada é apagado.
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

-- Bancos criados antes da Sprint 4: o mesmo ajuste de
-- supabase/sprint-4.sql (a tabela notes acima já usa "if not exists").
-- tags: tags livres do snippet (lista de textos, vazia por padrão).
alter table public.snippets
  add column if not exists tags text[] not null default '{}';

-- ---------------------------------------------------------------------
-- user_preferences: preferências da conta, uma linha por pessoa
-- (Sprint 5). dashboard guarda a ordem e a visibilidade dos widgets
-- da Visão geral em JSON.
-- ---------------------------------------------------------------------
create table if not exists public.user_preferences (
  user_id uuid primary key
    references auth.users (id) on delete cascade,
  dashboard jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Índices: aceleram as consultas mais comuns (por dono e por espaço).
-- ---------------------------------------------------------------------
create index if not exists spaces_user_id_idx
  on public.spaces (user_id);
create index if not exists projects_user_id_idx
  on public.projects (user_id);
create index if not exists projects_space_id_idx
  on public.projects (space_id);
create index if not exists tasks_user_id_idx
  on public.tasks (user_id);
create index if not exists tasks_space_id_idx
  on public.tasks (space_id);
create index if not exists tasks_project_id_idx
  on public.tasks (project_id);
create index if not exists tasks_sprint_week_idx
  on public.tasks (sprint_week);
create index if not exists tasks_item_type_idx
  on public.tasks (item_type);
create index if not exists tasks_tags_idx
  on public.tasks using gin (tags);
create index if not exists study_plans_user_id_idx
  on public.study_plans (user_id);
create index if not exists study_plans_space_id_idx
  on public.study_plans (space_id);
create index if not exists study_items_user_id_idx
  on public.study_items (user_id);
create index if not exists study_items_plan_id_idx
  on public.study_items (plan_id);
create index if not exists study_items_review_date_idx
  on public.study_items (review_date);
create index if not exists study_sessions_user_id_idx
  on public.study_sessions (user_id);
create index if not exists study_sessions_plan_id_idx
  on public.study_sessions (plan_id);
create index if not exists study_sessions_item_id_idx
  on public.study_sessions (item_id);
create index if not exists study_sessions_date_idx
  on public.study_sessions (session_date);
create index if not exists snippets_user_id_idx
  on public.snippets (user_id);
create index if not exists snippets_space_id_idx
  on public.snippets (space_id);
create index if not exists snippets_tags_idx
  on public.snippets using gin (tags);
create index if not exists notes_user_id_idx
  on public.notes (user_id);
create index if not exists notes_space_id_idx
  on public.notes (space_id);
create index if not exists notes_tags_idx
  on public.notes using gin (tags);
create index if not exists tasks_completed_at_idx
  on public.tasks (completed_at);

-- ---------------------------------------------------------------------
-- Triggers de updated_at em todas as tabelas.
-- ---------------------------------------------------------------------
drop trigger if exists spaces_set_updated_at on public.spaces;
create trigger spaces_set_updated_at
  before update on public.spaces
  for each row execute function public.set_updated_at();

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

drop trigger if exists study_plans_set_updated_at on public.study_plans;
create trigger study_plans_set_updated_at
  before update on public.study_plans
  for each row execute function public.set_updated_at();

drop trigger if exists study_items_set_updated_at on public.study_items;
create trigger study_items_set_updated_at
  before update on public.study_items
  for each row execute function public.set_updated_at();

drop trigger if exists study_sessions_set_updated_at on public.study_sessions;
create trigger study_sessions_set_updated_at
  before update on public.study_sessions
  for each row execute function public.set_updated_at();

drop trigger if exists snippets_set_updated_at on public.snippets;
create trigger snippets_set_updated_at
  before update on public.snippets
  for each row execute function public.set_updated_at();

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

drop trigger if exists user_preferences_set_updated_at
  on public.user_preferences;
create trigger user_preferences_set_updated_at
  before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- =====================================================================
-- Row Level Security (RLS)
-- =====================================================================
-- Com o RLS ligado, nenhuma linha é acessível até existir uma política
-- permitindo. As políticas abaixo dizem, para cada tabela: a pessoa
-- logada (auth.uid()) só pode ver, criar, alterar e excluir linhas em
-- que user_id é ela mesma. Nas tabelas filhas, a criação/alteração
-- também exige que o espaço (ou plano) pai seja dela, para ninguém
-- pendurar dados no espaço de outra pessoa.
-- "drop policy if exists" antes de cada "create policy" permite rodar
-- este arquivo de novo sem erro.
-- =====================================================================

alter table public.spaces enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.study_plans enable row level security;
alter table public.study_items enable row level security;
alter table public.study_sessions enable row level security;
alter table public.snippets enable row level security;
alter table public.notes enable row level security;
alter table public.user_preferences enable row level security;

-- spaces ---------------------------------------------------------------
drop policy if exists "spaces_select_own" on public.spaces;
create policy "spaces_select_own" on public.spaces
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "spaces_insert_own" on public.spaces;
create policy "spaces_insert_own" on public.spaces
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "spaces_update_own" on public.spaces;
create policy "spaces_update_own" on public.spaces
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "spaces_delete_own" on public.spaces;
create policy "spaces_delete_own" on public.spaces
  for delete to authenticated
  using (auth.uid() = user_id);

-- projects -------------------------------------------------------------
drop policy if exists "projects_select_own" on public.projects;
create policy "projects_select_own" on public.projects
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "projects_insert_own" on public.projects;
create policy "projects_insert_own" on public.projects
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.spaces
      where spaces.id = space_id and spaces.user_id = auth.uid()
    )
  );

drop policy if exists "projects_update_own" on public.projects;
create policy "projects_update_own" on public.projects
  for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.spaces
      where spaces.id = space_id and spaces.user_id = auth.uid()
    )
  );

drop policy if exists "projects_delete_own" on public.projects;
create policy "projects_delete_own" on public.projects
  for delete to authenticated
  using (auth.uid() = user_id);

-- tasks ----------------------------------------------------------------
drop policy if exists "tasks_select_own" on public.tasks;
create policy "tasks_select_own" on public.tasks
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "tasks_insert_own" on public.tasks;
create policy "tasks_insert_own" on public.tasks
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.spaces
      where spaces.id = space_id and spaces.user_id = auth.uid()
    )
    and (
      project_id is null
      or exists (
        select 1 from public.projects
        where projects.id = project_id
          and projects.user_id = auth.uid()
          and projects.space_id = tasks.space_id
      )
    )
  );

drop policy if exists "tasks_update_own" on public.tasks;
create policy "tasks_update_own" on public.tasks
  for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.spaces
      where spaces.id = space_id and spaces.user_id = auth.uid()
    )
    and (
      project_id is null
      or exists (
        select 1 from public.projects
        where projects.id = project_id
          and projects.user_id = auth.uid()
          and projects.space_id = tasks.space_id
      )
    )
  );

drop policy if exists "tasks_delete_own" on public.tasks;
create policy "tasks_delete_own" on public.tasks
  for delete to authenticated
  using (auth.uid() = user_id);

-- study_plans ----------------------------------------------------------
drop policy if exists "study_plans_select_own" on public.study_plans;
create policy "study_plans_select_own" on public.study_plans
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "study_plans_insert_own" on public.study_plans;
create policy "study_plans_insert_own" on public.study_plans
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.spaces
      where spaces.id = space_id and spaces.user_id = auth.uid()
    )
  );

drop policy if exists "study_plans_update_own" on public.study_plans;
create policy "study_plans_update_own" on public.study_plans
  for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.spaces
      where spaces.id = space_id and spaces.user_id = auth.uid()
    )
  );

drop policy if exists "study_plans_delete_own" on public.study_plans;
create policy "study_plans_delete_own" on public.study_plans
  for delete to authenticated
  using (auth.uid() = user_id);

-- study_items ----------------------------------------------------------
drop policy if exists "study_items_select_own" on public.study_items;
create policy "study_items_select_own" on public.study_items
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "study_items_insert_own" on public.study_items;
create policy "study_items_insert_own" on public.study_items
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.study_plans
      where study_plans.id = plan_id
        and study_plans.user_id = auth.uid()
    )
  );

drop policy if exists "study_items_update_own" on public.study_items;
create policy "study_items_update_own" on public.study_items
  for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.study_plans
      where study_plans.id = plan_id
        and study_plans.user_id = auth.uid()
    )
  );

drop policy if exists "study_items_delete_own" on public.study_items;
create policy "study_items_delete_own" on public.study_items
  for delete to authenticated
  using (auth.uid() = user_id);

-- study_sessions -------------------------------------------------------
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

-- snippets -------------------------------------------------------------
drop policy if exists "snippets_select_own" on public.snippets;
create policy "snippets_select_own" on public.snippets
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "snippets_insert_own" on public.snippets;
create policy "snippets_insert_own" on public.snippets
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.spaces
      where spaces.id = space_id and spaces.user_id = auth.uid()
    )
  );

drop policy if exists "snippets_update_own" on public.snippets;
create policy "snippets_update_own" on public.snippets
  for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.spaces
      where spaces.id = space_id and spaces.user_id = auth.uid()
    )
  );

drop policy if exists "snippets_delete_own" on public.snippets;
create policy "snippets_delete_own" on public.snippets
  for delete to authenticated
  using (auth.uid() = user_id);

-- notes ----------------------------------------------------------------
drop policy if exists "notes_select_own" on public.notes;
create policy "notes_select_own" on public.notes
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "notes_insert_own" on public.notes;
create policy "notes_insert_own" on public.notes
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.spaces
      where spaces.id = space_id and spaces.user_id = auth.uid()
    )
  );

drop policy if exists "notes_update_own" on public.notes;
create policy "notes_update_own" on public.notes
  for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.spaces
      where spaces.id = space_id and spaces.user_id = auth.uid()
    )
  );

drop policy if exists "notes_delete_own" on public.notes;
create policy "notes_delete_own" on public.notes
  for delete to authenticated
  using (auth.uid() = user_id);

-- user_preferences -----------------------------------------------------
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

-- ---------------------------------------------------------------------
-- Exclusão da própria conta (botão "Excluir minha conta" do app).
-- Mesmo conteúdo de supabase/conta.sql, para instalações novas já nascerem
-- com a função. Ela apaga somente a conta de quem está logado
-- (auth.uid()), sem receber parâmetro; os dados somem junto pelo
-- "on delete cascade" das tabelas acima.
-- ---------------------------------------------------------------------
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'É preciso estar logado para excluir a própria conta.';
  end if;

  delete from auth.users where id = current_user_id;
end;
$$;

revoke all on function public.delete_own_account() from public;
revoke all on function public.delete_own_account() from anon;
grant execute on function public.delete_own_account() to authenticated;
