-- =====================================================================
-- DY Tech Space — exclusão da própria conta
-- =====================================================================
-- Como usar: no painel do Supabase, abra SQL Editor, cole este arquivo
-- inteiro e clique em Run. Pode rodar mais de uma vez sem quebrar nada.
--
-- O que ele cria: a função public.delete_own_account(), chamada pelo app
-- no botão "Excluir minha conta". Ela apaga SOMENTE a conta de quem está
-- logado (auth.uid()): não recebe nenhum parâmetro, então ninguém consegue
-- excluir a conta de outra pessoa por ela. Como todas as tabelas do app
-- referenciam auth.users com "on delete cascade", os dados da conta
-- (espaços, projetos, tarefas, estudos, notas, snippets e preferências)
-- são apagados junto, na mesma operação.
--
-- Sem este script rodado, o botão do app mostra um aviso claro e nada é
-- excluído.
-- =====================================================================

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

-- Só quem está logado pode chamar; visitante anônimo e público, não.
revoke all on function public.delete_own_account() from public;
revoke all on function public.delete_own_account() from anon;
grant execute on function public.delete_own_account() to authenticated;
