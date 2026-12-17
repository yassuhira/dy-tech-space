-- =====================================================================
-- DY Tech Space — Sprint 2: backlog, tipos, tags e sprints semanais
-- =====================================================================
-- Como usar: no painel do Supabase, abra SQL Editor, cole este arquivo
-- inteiro e clique em Run. Rode ANTES de publicar/testar a versão 0.3.0
-- do app, para tipo, tags e sprint já nascerem salvando no banco.
--
-- Pode rodar mais de uma vez sem quebrar nada e sem apagar dados:
-- as colunas usam "add column if not exists" e os itens que já existem
-- ganham os padrões (tipo 'tarefa', sem tags, sem sprint).
-- =====================================================================

-- item_type: tipo do item de trabalho no backlog/board.
alter table public.tasks
  add column if not exists item_type text not null default 'tarefa';

-- tags: lista de textos livres (ex.: array['sql', 'urgente']).
alter table public.tasks
  add column if not exists tags text[] not null default '{}';

-- sprint_week: segunda-feira da semana da sprint (null = backlog,
-- sem sprint). O app sempre grava a segunda-feira da semana escolhida.
alter table public.tasks
  add column if not exists sprint_week date;

-- Limita item_type aos valores que o app conhece. O bloco DO torna a
-- criação da restrição segura para rodar o script de novo.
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

-- sprint_week, quando preenchida, precisa ser uma segunda-feira.
-- extract(isodow ...): 1 = segunda-feira ... 7 = domingo.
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

-- Índices para os filtros do backlog (por sprint, tipo e tags).
create index if not exists tasks_sprint_week_idx
  on public.tasks (sprint_week);
create index if not exists tasks_item_type_idx
  on public.tasks (item_type);
create index if not exists tasks_tags_idx
  on public.tasks using gin (tags);
