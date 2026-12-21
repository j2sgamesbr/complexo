-- =====================================================================
-- PLATAFORMA BPE · COMPLEXO — ACESSO DO POLICIAL (entrar / criar cadastro)
-- O cadastro do policial (tabela ro_usuarios, nascida no Gerador de R.O.) agora é
-- o acesso da Plataforma BPE inteira: BPE Central, Eventos e Gerador de R.O.
-- A página inicial separa as duas ações, para não haver confusão:
--   - plat_entrar(passaporte, senha): só quem já tem cadastro;
--   - plat_criar(patente, nome, passaporte, senha): só passaporte novo.
-- As duas usam o ro_entrar (03_gerador_ro.sql) por dentro, então valem as mesmas regras
-- (senha com bcrypt, trava de 15 minutos após 5 erros, senha redefinida pela Coordenação).
--
-- COMO USAR: rode depois do 07_eventos.sql. Pode rodar de novo sem problema.
-- =====================================================================

create or replace function public.plat_entrar(p_passaporte text, p_senha text) returns json
language plpgsql security definer set search_path = public as $$
declare u ro_usuarios; pass text := upper(trim(coalesce(p_passaporte, '')));
begin
  if pass !~ '^[0-9A-Z-]{1,12}$' then raise exception 'Passaporte inválido: use só números e letras.'; end if;
  select * into u from ro_usuarios where passaporte = pass;
  if not found then
    return json_build_object('erro', 'Este passaporte ainda não tem cadastro na Plataforma BPE. Use "Criar cadastro".', 'sem_cadastro', true);
  end if;
  return ro_entrar(u.patente, u.nome, pass, p_senha);
end $$;

create or replace function public.plat_criar(p_patente text, p_nome text, p_passaporte text, p_senha text) returns json
language plpgsql security definer set search_path = public as $$
declare pass text := upper(trim(coalesce(p_passaporte, '')));
begin
  if pass !~ '^[0-9A-Z-]{1,12}$' then raise exception 'Passaporte inválido: use só números e letras.'; end if;
  if exists (select 1 from ro_usuarios where passaporte = pass and senha_hash is not null and not reentrada_liberada) then
    return json_build_object('erro', 'Este passaporte já tem cadastro. Use "Entrar" com a sua senha. Esqueceu? Peça à Coordenação para redefinir.', 'ja_existe', true);
  end if;
  return ro_entrar(p_patente, p_nome, pass, p_senha);
end $$;

revoke all on function public.plat_entrar(text, text) from public;
revoke all on function public.plat_criar(text, text, text, text) from public;
grant execute on function public.plat_entrar(text, text) to anon, authenticated;
grant execute on function public.plat_criar(text, text, text, text) to anon, authenticated;
