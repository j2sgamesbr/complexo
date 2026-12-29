-- =====================================================================
-- PLATAFORMA BPE · COMPLEXO — PERMISSÕES DE TABELA
-- Projetos novos do Supabase não dão acesso automático às tabelas criadas
-- por SQL. Este arquivo libera as tabelas para quem está LOGADO
-- (authenticated). Quem vê e altera cada linha continua sendo decidido pelas
-- regras de segurança (RLS) do 01_etapa1.sql.
-- Visitantes sem login (anon) continuam sem acesso direto às tabelas: a
-- página de inscrição usa só as funções turma_publica e inscrever.
--
-- COMO USAR: rode SEMPRE por último, depois de qualquer outro arquivo (SQL Editor → New query → Run).
-- Pode rodar de novo sem problema.
-- =====================================================================

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Tabelas criadas nas próximas etapas já nascem liberadas para quem está logado.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;

-- ---------------------------------------------------------------------
-- O "grant ... on all tables" acima também devolveria as colunas protegidas.
-- Por isso, depois dele, as restrições são aplicadas de novo:

-- cadastro do policial: a chave de sessão e o código da senha nunca saem do banco
revoke select, insert, update on public.ro_usuarios from authenticated;
grant select (id, passaporte, nome, patente, status, criado_em, ultimo_acesso, acessos, copias, reentrada_liberada) on public.ro_usuarios to authenticated;
grant update (status, reentrada_liberada) on public.ro_usuarios to authenticated;
-- conteúdo da BPE Central e o hash do token do bot: só pelas funções
revoke all on public.central_itens, public.central_secoes, public.central_config from authenticated;
-- histórico do editor: só o próprio banco grava
revoke insert, update, delete on public.conteudo_versoes from authenticated;
-- unidades de pessoas e de cursos (12_unidades.sql): só pelas funções pessoa_definir_unidades e curso_definir_unidades
do $$ begin
  if to_regclass('public.perfis_unidades') is not null then revoke insert, update, delete on public.perfis_unidades from authenticated; end if;
  if to_regclass('public.cursos_unidades') is not null then revoke insert, update, delete on public.cursos_unidades from authenticated; end if;
end $$;

-- funções auxiliares das regras: visitantes (anon) não chamam nenhuma
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname = any (array[
              'eu_ativo','eu_coord','minha_funcao','sou_supervisor','posso_gerir_area','posso_programar','area_do_curso','area_da_turma',
              'conduzo_turma','posso_editar_arquivo','perms_resultantes','perms_de','tenho','tenho_algum','posso_atribuir','posso_mexer_membro',
              'perms_cargo','perms_efetivas','vejo_pessoas','so_policial','email_policial','catalogo_plataforma','usuario_disponivel',
              'minhas_unidades','posso_editar_curso'])
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
end $$;
