-- =====================================================================
-- PLATAFORMA BPE · COMPLEXO — PERMISSÕES DE TABELA
-- Projetos novos do Supabase não dão acesso automático às tabelas criadas
-- por SQL. Este arquivo libera as tabelas para quem está LOGADO
-- (authenticated). Quem vê e altera cada linha continua sendo decidido pelas
-- regras de segurança (RLS) do 01_etapa1.sql.
-- Visitantes sem login (anon) continuam sem acesso direto às tabelas: a
-- página de inscrição usa só as funções turma_publica e inscrever.
--
-- COMO USAR: rode depois do 01_etapa1.sql (SQL Editor → New query → Run).
-- Pode rodar de novo sem problema.
-- =====================================================================

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Tabelas criadas nas próximas etapas já nascem liberadas para quem está logado.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
