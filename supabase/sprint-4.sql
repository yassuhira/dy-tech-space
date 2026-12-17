-- =====================================================================
-- DY Tech Space — Sprint 4: wiki, notas e snippets
-- =====================================================================
-- Como usar: no painel do Supabase, abra SQL Editor, cole este arquivo
-- inteiro e clique em Run. Rode ANTES de publicar/testar a versão 0.5.0
-- do app, para notas e tags de snippets já nascerem salvando no banco.
--
-- Pode rodar mais de uma vez sem quebrar nada e sem apagar dados:
-- a tabela nova usa "create table if not exists", a coluna nova usa
-- "add column if not exists" e as políticas são recriadas do zero.
-- Snippets que já existem ganham a lista de tags vazia.
-- =====================================================================

-- tags: tags livres do snippet (lista de textos, vazia por padrão).
alter table public.snippets
  add column if not exists tags text[] not null default '{}';

-- ---------------------------------------------------------------------
-- notes: páginas de nota/wiki por espaço, em Markdown.
-- space_id é obrigatório e a nota some junto com o espaço (cascade).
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

-- Índices para as consultas do app (por dono, espaço, fixadas e tags).
create index if not exists notes_user_id_idx
  on public.notes (user_id);
create index if not exists notes_space_id_idx
  on public.notes (space_id);
create index if not exists notes_tags_idx
  on public.notes using gin (tags);
create index if not exists snippets_tags_idx
  on public.snippets using gin (tags);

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

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

-- =====================================================================
-- Row Level Security (RLS) das notas
-- =====================================================================
-- Mesmo padrão das outras tabelas: a pessoa logada só enxerga e altera
-- as próprias notas, e só pode criar nota em espaço dela mesma.
-- =====================================================================

alter table public.notes enable row level security;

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
