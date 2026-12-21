-- =====================================================================
-- PLATAFORMA BPE · COMPLEXO — CONTA ÚNICA E GESTÃO DE PESSOAS
-- Uma conta só por pessoa: passaporte e senha, na página inicial.
--   - Todo cadastro novo é POLICIAL: BPE Central, Gerador de R.O. e Eventos.
--   - A Coordenação Geral dá CARGOS na tela Pessoas:
--       * Coordenação Geral (tudo);
--       * cargos da plataforma (perfis_permissao com escopo PLATAFORMA): pessoas, Central, eventos, R.O.;
--       * equipe de instrução: um perfil por área de cursos (como já era na Equipe).
--
-- Como funciona por dentro:
--   - O cadastro do policial continua em ro_usuarios (senha com bcrypt, trava após 5 erros).
--   - Cada cadastro ganha uma conta de login do Supabase (auth.users + perfis), ligada por perfis.ro_id.
--     É essa conta que as regras de segurança (RLS) usam para a equipe.
--   - Ao entrar (plat_entrar / plat_criar), a senha da conta do Supabase é acertada para a mesma do cadastro
--     (com o sufixo fixo SUFIXO_AUTH, também no site, porque o Supabase pede no mínimo 6 caracteres).
--     O site então entra também na conta do Supabase. Cadastro sem conta: o site cria (signUp) e o gatilho
--     novo_usuario liga as duas pela chave do cadastro.
--   - As contas antigas da equipe (usuário e senha) continuam até a Coordenação uni-las ao cadastro de
--     policial da pessoa (Pessoas → Unir). Depois de unida, a pessoa entra só com passaporte e senha.
--
-- COMO USAR: rode depois do 10_central_visibilidade.sql e, em seguida, o 99_permissoes.sql.
-- Pode rodar de novo sem perder dados.
-- =====================================================================

-- ------------------------------------------------- permissões novas
-- (o 05 e o 07 também têm esta lista; mantenha os três iguais, e igual a PERMISSOES no site/js/app.js)
create or replace function public.catalogo_permissoes() returns text[]
language sql immutable as $$
  select array[
    'agenda.ver', 'turmas.programar', 'turmas.gerir_area', 'aula.conduzir', 'anuncios.postar',
    'conteudo.ver', 'cursos.editar', 'anuncios.gerir', 'relatorios.area', 'equipe.gerir', 'equipe.aprovar',
    'ro.ver', 'ro.gerir',
    'eventos.validar', 'eventos.gerir',
    'pessoas.ver',         -- ver a lista de pessoas da plataforma
    'pessoas.gerir',       -- bloquear, desbloquear e redefinir a senha de policiais
    'central.gerir'        -- escolher o que aparece na BPE Central
  ]::text[];
$$;

-- o que um cargo da plataforma pode conter (o resto é da equipe de instrução, por área)
create or replace function public.catalogo_plataforma() returns text[]
language sql immutable as $$
  select array['pessoas.ver', 'pessoas.gerir', 'central.gerir', 'eventos.validar', 'eventos.gerir', 'ro.ver', 'ro.gerir']::text[];
$$;

-- ------------------------------------------------- cargos da plataforma
alter table public.perfis_permissao add column if not exists escopo text not null default 'AREA';
alter table public.perfis_permissao drop constraint if exists perfis_permissao_escopo_check;
alter table public.perfis_permissao add constraint perfis_permissao_escopo_check
  check (escopo in ('AREA', 'PLATAFORMA') and (escopo = 'AREA' or permissoes <@ public.catalogo_plataforma()));

insert into public.perfis_permissao (codigo, nome, descricao, permissoes, ordem, escopo) values
  ('PLAT_SUPERVISAO', 'Supervisão da plataforma', 'Cuida dos acessos dos policiais, dos eventos, da BPE Central e do Gerador de R.O.',
   array['pessoas.ver','pessoas.gerir','central.gerir','eventos.validar','eventos.gerir','ro.ver','ro.gerir'], 11, 'PLATAFORMA'),
  ('PLAT_EVENTOS', 'Equipe de eventos', 'Confere os registros dos eventos.', array['eventos.validar'], 12, 'PLATAFORMA')
on conflict do nothing;

-- ------------------------------------------------- pessoas: ligação e cargo
alter table public.perfis add column if not exists ro_id uuid unique references public.ro_usuarios(id) on delete set null;
alter table public.perfis add column if not exists cargo_id uuid references public.perfis_permissao(id) on delete restrict;

-- e-mail interno da conta de quem entra com passaporte (ninguém digita: o site usa por trás)
create or replace function public.email_policial(p_passaporte text) returns text
language sql immutable as $$ select lower(trim(p_passaporte)) || '@policial.bpe.local'; $$;

-- senha da conta do Supabase = senha do cadastro + sufixo (o mesmo SUFIXO_AUTH do site/js/db.js)
create or replace function public.senha_auth(p_senha text) returns text
language sql immutable as $$ select case when char_length(p_senha) > 64 then p_senha else p_senha || 'Bpe#2026' end; $$;
revoke all on function public.senha_auth(text) from public, anon, authenticated;

-- ------------------------------------------------- funções de permissão
-- "sou da equipe": ativo e com algum cargo (Coordenação, cargo da plataforma ou perfil numa área).
-- O policial sem cargo tem conta, mas não lê nada da equipe.
create or replace function public.eu_ativo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis p where p.id = auth.uid() and p.status = 'ATIVO'
                 and (p.coordenador or p.cargo_id is not null or exists (select 1 from membros m where m.perfil_id = p.id)));
$$;

-- permissões do cargo da plataforma (valem em todas as áreas)
create or replace function public.perms_cargo(p uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select pp.permissoes from perfis pf join perfis_permissao pp on pp.id = pf.cargo_id
                    where pf.id = p and pf.status = 'ATIVO'), '{}');
$$;

-- tudo o que a pessoa pode numa área: perfil da área + cargo da plataforma
create or replace function public.perms_efetivas(p uuid, a uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array(select distinct x from unnest(public.perms_de(p, a) || public.perms_cargo(p)) x order by x), '{}');
$$;

create or replace function public.tenho(perm text, a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord() or perm = any(public.perms_cargo(auth.uid()))
      or (a is not null and perm = any(public.perms_de(auth.uid(), a)));
$$;

create or replace function public.tenho_algum(perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord() or perm = any(public.perms_cargo(auth.uid()))
      or exists (select 1 from membros m where m.perfil_id = auth.uid() and perm = any(public.perms_de(auth.uid(), m.area_id)));
$$;

create or replace function public.posso_atribuir(a uuid, tpl uuid, ext text[], rem text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord()
      or (public.tenho('equipe.gerir', a)
          and public.perms_resultantes(tpl, ext, rem) <@ public.perms_efetivas(auth.uid(), a)
          and not ('equipe.gerir' = any(public.perms_resultantes(tpl, ext, rem))));
$$;

create or replace function public.posso_mexer_membro(p uuid, a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord()
      or (p <> auth.uid() and public.tenho('equipe.gerir', a)
          and not ('equipe.gerir' = any(public.perms_de(p, a)))
          and public.perms_de(p, a) <@ public.perms_efetivas(auth.uid(), a)
          and not exists (select 1 from perfis where id = p and coordenador));
$$;

-- o perfil de uma área precisa ser de área (cargos da plataforma vão em perfis.cargo_id)
create or replace function public.membros_sincroniza() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.perfil_permissao_id is null and new.funcao is not null then
    select id into new.perfil_permissao_id from perfis_permissao where codigo = new.funcao;
  end if;
  if new.perfil_permissao_id is null then raise exception 'Escolha um perfil de permissão.'; end if;
  if exists (select 1 from perfis_permissao where id = new.perfil_permissao_id and escopo <> 'AREA') then
    raise exception 'Este é um cargo da plataforma. Na área, escolha um perfil da equipe de instrução.';
  end if;
  select codigo into new.funcao from perfis_permissao where id = new.perfil_permissao_id;
  new.extras := coalesce(new.extras, '{}'); new.removidas := coalesce(new.removidas, '{}');
  return new;
end $$;

-- Só a Coordenação muda Coordenação, cargo e ligação. Quem tem "pessoas.gerir" ou "equipe.aprovar" muda a situação
-- (nunca a de um coordenador nem a própria). As funções do próprio banco (login, Pessoas) passam direto.
-- Sem "security definer": o gatilho precisa saber quem está alterando (current_user = anon/authenticated pela API).
create or replace function public.protege_perfil() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') then
    if not public.eu_coord() then
      new.coordenador := old.coordenador; new.cargo_id := old.cargo_id;
      if not (public.tenho_algum('equipe.aprovar') or public.tenho_algum('pessoas.gerir')) or old.coordenador or old.id = auth.uid() then
        new.status := old.status;
      end if;
      if old.id <> auth.uid() and old.coordenador then -- dados de um coordenador só ele mesmo ou a Coordenação mudam
        new.nome := old.nome; new.patente := old.patente; new.passaporte := old.passaporte; new.discord_id := old.discord_id;
      end if;
    end if;
    if old.ro_id is not null then -- nome, patente e passaporte vêm do cadastro da Plataforma (Atualizar cadastro)
      new.nome := old.nome; new.patente := old.patente; new.passaporte := old.passaporte;
    end if;
    new.ro_id := old.ro_id; -- a ligação só muda pelas funções do banco (login e Pessoas → Unir)
    new.id := old.id;
    new.usuario := old.usuario;
    if new.discord_id is not null and new.discord_id !~ '^[0-9]{17,20}$' then new.discord_id := old.discord_id; end if;
  end if;
  if new.cargo_id is not null and new.cargo_id is distinct from old.cargo_id
     and not exists (select 1 from perfis_permissao where id = new.cargo_id and escopo = 'PLATAFORMA') then
    raise exception 'Escolha um cargo da plataforma.';
  end if;
  return new;
end $$;

drop policy if exists perfis_editar on public.perfis;
create policy perfis_editar on public.perfis for update to authenticated
  using (id = auth.uid() or public.eu_coord() or public.tenho_algum('equipe.aprovar') or public.tenho_algum('pessoas.gerir'));

-- ------------------------------------------------- nova conta de login → perfil
-- Conta criada pelo site para um cadastro de policial: vem com a chave do cadastro (ro_chave) e o e-mail interno.
-- Vira um perfil ATIVO, sem cargo, ligado ao cadastro. Qualquer outro cadastro continua como antes (PENDENTE).
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  primeiro boolean := not exists (select 1 from perfis where coordenador);
  r ro_usuarios;
  usu text;
begin
  if coalesce(m->>'ro_chave', '') ~ '^[0-9a-fA-F-]{36}$' then
    select * into r from ro_usuarios x where x.chave = (m->>'ro_chave')::uuid
       and not exists (select 1 from perfis p where p.ro_id = x.id);
  end if;
  if r.id is not null and lower(new.email) = public.email_policial(r.passaporte) then
    usu := 'pol-' || lower(r.passaporte);
    if exists (select 1 from perfis where usuario = usu) then usu := usu || '-' || left(new.id::text, 4); end if;
    insert into perfis (id, usuario, nome, patente, passaporte, coordenador, status, ro_id)
    values (new.id, usu, r.nome, r.patente, r.passaporte, false, case when r.status = 'ATIVO' then 'ATIVO' else 'BLOQUEADO' end, r.id);
    return new;
  end if;
  insert into perfis (id, usuario, nome, patente, passaporte, discord_id, coordenador, status)
  values (
    new.id,
    lower(coalesce(nullif(m->>'usuario',''), split_part(new.email, '@', 1))),
    coalesce(nullif(m->>'nome',''), split_part(new.email, '@', 1)),
    coalesce(m->>'patente', ''),
    coalesce(m->>'passaporte', ''),
    case when m->>'discord_id' ~ '^[0-9]{17,20}$' then m->>'discord_id' end,
    primeiro,                                   -- o primeiro cadastro vira Coordenação Geral
    case when primeiro then 'ATIVO' else 'PENDENTE' end
  );
  return new;
end $$;

-- cadastro de policial apagado direto na tabela (tela antiga do R.O.): a conta ligada perde todo cargo e fica bloqueada
create or replace function public.ro_apagado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update perfis set coordenador = false, cargo_id = null, status = 'BLOQUEADO' where ro_id = old.id;
  delete from membros where perfil_id in (select id from perfis where ro_id = old.id);
  return old;
end $$;
drop trigger if exists ro_apagado on public.ro_usuarios;
create trigger ro_apagado before delete on public.ro_usuarios for each row execute function public.ro_apagado();

-- ------------------------------------------------- entrar: cadastro + conta da equipe
-- Depois que a senha do cadastro confere: acerta a senha da conta ligada e devolve o e-mail dela para o site entrar.
-- Sem conta ligada: devolve o e-mail interno com conta_nova = true (o site cria a conta).
create or replace function public.plat_conta(p_ro uuid, p_senha text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u ro_usuarios; pid uuid; em text;
begin
  select * into u from ro_usuarios where id = p_ro;
  if not found then return '{}'::jsonb; end if;
  select id into pid from perfis where ro_id = u.id;
  if pid is null then
    em := public.email_policial(u.passaporte);
    -- já existe uma conta com o e-mail interno, sem ligação (criada por fora ou de um cadastro apagado):
    -- nunca religa, porque quem a criou pode estar com a sessão aberta. Sem cargo nem aula, é apagada
    -- (com as sessões) e o site cria outra; com cargo ou aula, fica para a Coordenação (Pessoas → Unir).
    select au.id into pid from auth.users au where lower(au.email) = em;
    if pid is not null then
      if exists (select 1 from perfis where id = pid and (coordenador or cargo_id is not null))
         or exists (select 1 from membros where perfil_id = pid)
         or exists (select 1 from turmas where instrutor_id = pid or auxiliar_id = pid) then
        return jsonb_build_object('email', null, 'conta_nova', false);
      end if;
      delete from auth.users where id = pid;
    end if;
    return jsonb_build_object('email', em, 'conta_nova', true);
  end if;
  update auth.users set encrypted_password = extensions.crypt(public.senha_auth(p_senha), extensions.gen_salt('bf', 10)), updated_at = now()
   where id = pid;
  update perfis set nome = u.nome, patente = u.patente, passaporte = u.passaporte, ultimo_acesso = now() where id = pid;
  select email into em from auth.users where id = pid;
  return jsonb_build_object('email', em, 'conta_nova', false);
end $$;
revoke all on function public.plat_conta(uuid, text) from public, anon, authenticated;

create or replace function public.plat_entrar(p_passaporte text, p_senha text) returns json
language plpgsql security definer set search_path = public as $$
declare u ro_usuarios; pass text := upper(trim(coalesce(p_passaporte, ''))); r jsonb;
begin
  if pass !~ '^[0-9A-Z-]{1,12}$' then raise exception 'Passaporte inválido: use só números e letras.'; end if;
  select * into u from ro_usuarios where passaporte = pass;
  if not found then
    return json_build_object('erro', 'Este passaporte ainda não tem cadastro na Plataforma BPE. Use "Criar cadastro".', 'sem_cadastro', true);
  end if;
  r := ro_entrar(u.patente, u.nome, pass, p_senha)::jsonb;
  if r ? 'chave' then r := r || public.plat_conta(u.id, p_senha); end if;
  return r::json;
end $$;

create or replace function public.plat_criar(p_patente text, p_nome text, p_passaporte text, p_senha text) returns json
language plpgsql security definer set search_path = public as $$
declare pass text := upper(trim(coalesce(p_passaporte, ''))); r jsonb; rid uuid;
begin
  if pass !~ '^[0-9A-Z-]{1,12}$' then raise exception 'Passaporte inválido: use só números e letras.'; end if;
  if exists (select 1 from ro_usuarios where passaporte = pass and senha_hash is not null and not reentrada_liberada) then
    return json_build_object('erro', 'Este passaporte já tem cadastro. Use "Entrar" com a sua senha. Esqueceu? Peça à Coordenação para redefinir.', 'ja_existe', true);
  end if;
  r := ro_entrar(p_patente, p_nome, pass, p_senha)::jsonb;
  if r ? 'chave' then
    select id into rid from ro_usuarios where passaporte = pass;
    r := r || public.plat_conta(rid, p_senha);
  end if;
  return r::json;
end $$;

revoke all on function public.plat_entrar(text, text) from public;
revoke all on function public.plat_criar(text, text, text, text) from public;
grant execute on function public.plat_entrar(text, text) to anon, authenticated;
grant execute on function public.plat_criar(text, text, text, text) to anon, authenticated;

-- ------------------------------------------------- tela Pessoas
-- Pessoas é da Coordenação Geral e de quem tem cargo da plataforma com "pessoas" (a equipe de cada área de cursos fica na tela Equipe)
create or replace function public.vejo_pessoas() returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord() or public.tenho_algum('pessoas.ver') or public.tenho_algum('pessoas.gerir');
$$;

-- todo mundo numa lista só: cadastros de policial (com ou sem conta) e contas antigas da equipe
create or replace function public.pessoas_lista() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.vejo_pessoas() then raise exception 'Você não tem permissão para ver as pessoas da plataforma.'; end if;
  return coalesce((select json_agg(x order by x.nome) from (
    select pf.id as perfil_id, r.id as ro_id,
           coalesce(r.passaporte, pf.passaporte, '') as passaporte,
           coalesce(r.nome, pf.nome) as nome, coalesce(r.patente, pf.patente, '') as patente,
           pf.usuario, pf.discord_id, coalesce(pf.coordenador, false) as coordenador, pf.cargo_id,
           pf.status as perfil_status, r.status as ro_status, coalesce(r.reentrada_liberada, false) as reentrada_liberada,
           least(r.criado_em, pf.criado_em) as criado_em,
           greatest(r.ultimo_acesso, pf.ultimo_acesso) as ultimo_acesso,
           coalesce(r.acessos, 0) as acessos, coalesce(r.copias, 0) as copias,
           (select count(*) from turmas t where t.instrutor_id = pf.id) as turmas
      from ro_usuarios r full join perfis pf on pf.ro_id = r.id) x), '[]'::json);
end $$;

-- bloquear / desbloquear (vale para a plataforma inteira) — também aprova conta antiga PENDENTE
-- sem ser da Coordenação, só se mexe em quem é só policial (sem cargo, sem área de cursos):
-- senão, redefinir a senha de alguém com cargo e se cadastrar antes dele daria o cargo a outra pessoa
create or replace function public.so_policial(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p is null or not exists (select 1 from perfis x where x.id = p and (x.coordenador or x.cargo_id is not null
                                  or exists (select 1 from membros m where m.perfil_id = x.id)));
$$;

create or replace function public.pessoa_situacao(p_perfil uuid, p_ro uuid, p_status text) returns json
language plpgsql security definer set search_path = public as $$
declare pf perfis; rid uuid := p_ro;
begin
  if p_status not in ('ATIVO', 'BLOQUEADO') then raise exception 'Situação inválida.'; end if;
  if p_perfil is not null then select * into pf from perfis where id = p_perfil;
  elsif p_ro is not null then select * into pf from perfis where ro_id = p_ro; end if;
  -- cadastro de policial: acesso à plataforma inteira (pessoas.gerir). Conta antiga da equipe: também "equipe.aprovar".
  if not (public.eu_coord() or public.tenho_algum('pessoas.gerir')
          or (coalesce(p_ro, pf.ro_id) is null and public.tenho_algum('equipe.aprovar'))) then
    raise exception 'Seu cargo não inclui bloquear ou desbloquear acessos.';
  end if;
  if pf.id = auth.uid() then raise exception 'Você não pode alterar o seu próprio acesso.'; end if;
  if not public.eu_coord() and not public.so_policial(pf.id) then raise exception 'Só a Coordenação Geral altera o acesso de quem tem cargo ou é da equipe de cursos.'; end if;
  rid := coalesce(rid, pf.ro_id);
  if rid is null and pf.id is null then raise exception 'Pessoa não encontrada.'; end if;
  if rid is not null then update ro_usuarios set status = p_status where id = rid; end if;
  if pf.id is not null then update perfis set status = p_status where id = pf.id; end if;
  insert into registro (quem, acao, detalhe) values (auth.uid(), 'PESSOA_' || p_status, jsonb_build_object('perfil', pf.id, 'ro', rid));
  return json_build_object('ok', true);
end $$;

-- "Redefinir senha": no próximo acesso a pessoa usa "Criar cadastro" com o mesmo passaporte e uma senha nova
create or replace function public.pessoa_redefinir_senha(p_ro uuid) returns json
language plpgsql security definer set search_path = public as $$
declare pf perfis;
begin
  if not (public.eu_coord() or public.tenho_algum('pessoas.gerir') or public.tenho_algum('ro.gerir')) then
    raise exception 'Seu cargo não inclui redefinir senhas.';
  end if;
  select * into pf from perfis where ro_id = p_ro;
  if not public.eu_coord() and not public.so_policial(pf.id) then raise exception 'Só a Coordenação Geral redefine a senha de quem tem cargo ou é da equipe de cursos.'; end if;
  if pf.id = auth.uid() then raise exception 'Para trocar a sua própria senha, peça a outro coordenador.'; end if;
  update ro_usuarios set reentrada_liberada = true where id = p_ro;
  if not found then raise exception 'Cadastro não encontrado.'; end if;
  insert into registro (quem, acao, detalhe) values (auth.uid(), 'PESSOA_SENHA', jsonb_build_object('ro', p_ro));
  return json_build_object('ok', true);
end $$;

-- excluir a pessoa da plataforma: cadastro, conta e cargos. Quem já deu aula não sai (use Bloquear).
create or replace function public.pessoa_excluir(p_perfil uuid, p_ro uuid) returns json
language plpgsql security definer set search_path = public as $$
declare pf perfis; rid uuid := p_ro; n int;
begin
  if not public.eu_coord() then raise exception 'Só a Coordenação Geral exclui pessoas da plataforma.'; end if;
  if p_perfil is not null then select * into pf from perfis where id = p_perfil;
  elsif p_ro is not null then select * into pf from perfis where ro_id = p_ro; end if;
  if pf.id = auth.uid() then raise exception 'Você não pode excluir a si mesmo.'; end if;
  rid := coalesce(rid, pf.ro_id);
  if pf.id is not null then
    select count(*) into n from turmas where instrutor_id = pf.id;
    if n > 0 then
      raise exception '% já deu aula (é instrutor de % turma(s)). Para não perder o histórico, use Bloquear.', trim(pf.patente || ' ' || pf.nome), n;
    end if;
  end if;
  insert into registro (quem, acao, detalhe)
  values (auth.uid(), 'EXCLUIU_PESSOA', jsonb_build_object('perfil', pf.id, 'usuario', pf.usuario, 'ro', rid,
          'passaporte', coalesce((select passaporte from ro_usuarios where id = rid), pf.passaporte)));
  if pf.id is not null then delete from auth.users where id = pf.id; end if; -- perfil e áreas saem em cascata
  if rid is not null then delete from ro_usuarios where id = rid; end if;      -- histórico do gerador sai em cascata
  return json_build_object('ok', true);
end $$;

-- unir a conta antiga da equipe (usuário e senha) ao cadastro de policial da mesma pessoa.
-- Se o cadastro já tinha uma conta só de policial (sem cargo nem aula), ela é apagada; a antiga fica com tudo.
create or replace function public.unir_contas(p_perfil uuid, p_ro uuid) returns void
language plpgsql security definer set search_path = public as $$
declare pf perfis; r ro_usuarios; dup perfis;
begin
  select * into pf from perfis where id = p_perfil;
  if not found then raise exception 'Conta da equipe não encontrada.'; end if;
  select * into r from ro_usuarios where id = p_ro;
  if not found then raise exception 'Cadastro de policial não encontrado.'; end if;
  if pf.ro_id = r.id then return; end if;
  if pf.ro_id is not null then raise exception 'Esta conta já está unida a outro cadastro de policial.'; end if;
  select * into dup from perfis where ro_id = r.id;
  if dup.id is not null then
    if dup.coordenador or dup.cargo_id is not null or exists (select 1 from membros where perfil_id = dup.id)
       or exists (select 1 from turmas where instrutor_id = dup.id or auxiliar_id = dup.id) then
      raise exception 'O cadastro de % já está ligado a outra conta com cargo ou aulas. Tire os cargos dela antes de unir.', trim(r.patente || ' ' || r.nome);
    end if;
    delete from auth.users where id = dup.id;
  end if;
  update perfis set ro_id = r.id, nome = r.nome, patente = r.patente, passaporte = r.passaporte,
         status = case when r.status = 'ATIVO' and pf.status <> 'BLOQUEADO' then 'ATIVO' else 'BLOQUEADO' end
   where id = pf.id;
  insert into registro (quem, acao, detalhe) values (auth.uid(), 'UNIU_CONTAS', jsonb_build_object('perfil', pf.id, 'usuario', pf.usuario, 'ro', r.id, 'passaporte', r.passaporte));
end $$;
revoke all on function public.unir_contas(uuid, uuid) from public, anon, authenticated;

-- a Coordenação une, em Pessoas
create or replace function public.pessoa_unir(p_perfil uuid, p_ro uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.eu_coord() then raise exception 'Só a Coordenação Geral une contas.'; end if;
  perform public.unir_contas(p_perfil, p_ro);
  return json_build_object('ok', true);
end $$;

-- a própria pessoa une: entrou com o login antigo da equipe e confirma o passaporte e a senha da Plataforma.
-- Devolve o mesmo que plat_entrar (o site guarda o acesso do policial).
create or replace function public.minha_conta_unir(p_passaporte text, p_senha text) returns json
language plpgsql security definer set search_path = public as $$
declare u ro_usuarios; pass text := upper(trim(coalesce(p_passaporte, ''))); r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from perfis where id = auth.uid() and ro_id is null and status <> 'BLOQUEADO') then
    raise exception 'Entre com o login antigo da equipe para unir a sua conta.';
  end if;
  if pass !~ '^[0-9A-Z-]{1,12}$' then raise exception 'Passaporte inválido: use só números e letras.'; end if;
  select * into u from ro_usuarios where passaporte = pass;
  if not found then
    return json_build_object('erro', 'Este passaporte ainda não tem cadastro na Plataforma BPE. Crie o cadastro na página inicial e volte aqui.', 'sem_cadastro', true);
  end if;
  r := ro_entrar(u.patente, u.nome, pass, p_senha)::jsonb;   -- confere a senha (com a trava de tentativas)
  if not (r ? 'chave') then return r::json; end if;
  perform public.unir_contas(auth.uid(), u.id);
  r := r || public.plat_conta(u.id, p_senha);
  return r::json;
end $$;

-- promoção ou nome novo no cadastro (Atualizar cadastro): a conta da equipe acompanha
create or replace function public.ro_sincroniza_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.nome is distinct from old.nome or new.patente is distinct from old.patente then
    update perfis set nome = new.nome, patente = new.patente where ro_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists ro_sincroniza_perfil on public.ro_usuarios;
create trigger ro_sincroniza_perfil after update on public.ro_usuarios for each row execute function public.ro_sincroniza_perfil();

revoke all on function public.pessoas_lista() from public, anon;
revoke all on function public.pessoa_situacao(uuid, uuid, text) from public, anon;
revoke all on function public.pessoa_redefinir_senha(uuid) from public, anon;
revoke all on function public.pessoa_excluir(uuid, uuid) from public, anon;
revoke all on function public.pessoa_unir(uuid, uuid) from public, anon;
revoke all on function public.minha_conta_unir(text, text) from public, anon;
grant execute on function public.pessoas_lista() to authenticated;
grant execute on function public.pessoa_situacao(uuid, uuid, text) to authenticated;
grant execute on function public.pessoa_redefinir_senha(uuid) to authenticated;
grant execute on function public.pessoa_excluir(uuid, uuid) to authenticated;
grant execute on function public.pessoa_unir(uuid, uuid) to authenticated;
grant execute on function public.minha_conta_unir(text, text) to authenticated;

-- ------------------------------------------------- regras que mudam
-- cargos (escopo PLATAFORMA) também são perfis de permissão: só a Coordenação cria e edita
drop policy if exists permperfis_criar on public.perfis_permissao;
create policy permperfis_criar on public.perfis_permissao for insert to authenticated with check (public.eu_coord() and codigo is null);

-- controle do Gerador de R.O.: também quem vê ou gerencia pessoas
drop policy if exists ro_usuarios_ler on public.ro_usuarios;
drop policy if exists ro_usos_ler on public.ro_usos;
create policy ro_usuarios_ler on public.ro_usuarios for select to authenticated
  using (public.tenho_algum('ro.ver') or public.tenho_algum('ro.gerir') or public.tenho_algum('pessoas.ver') or public.tenho_algum('pessoas.gerir'));
create policy ro_usos_ler on public.ro_usos for select to authenticated
  using (public.tenho_algum('ro.ver') or public.tenho_algum('ro.gerir'));

-- BPE Central: além da Coordenação, quem tem "central.gerir"
drop policy if exists central_ocultos_ler on public.central_ocultos;
drop policy if exists central_ocultos_incluir on public.central_ocultos;
drop policy if exists central_ocultos_excluir on public.central_ocultos;
create policy central_ocultos_ler on public.central_ocultos for select to authenticated using (public.tenho_algum('central.gerir'));
create policy central_ocultos_incluir on public.central_ocultos for insert to authenticated with check (public.tenho_algum('central.gerir'));
create policy central_ocultos_excluir on public.central_ocultos for delete to authenticated using (public.tenho_algum('central.gerir'));

create or replace function public.central_gestao() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tenho_algum('central.gerir') then raise exception 'Seu cargo não inclui escolher o que aparece na BPE Central.'; end if;
  return json_build_object(
    'itens', coalesce((select json_agg(json_build_object(
        'id', i.id, 'secao', i.secao, 'topico_id', i.topico_id, 'topico_titulo', i.topico_titulo,
        'topico_ordem', i.topico_ordem, 'topico_fixado', i.topico_fixado, 'ordem', i.ordem, 'texto', i.texto,
        'imagens', i.imagens, 'arquivos', i.arquivos, 'fixado', i.fixado, 'atualizado_em', i.atualizado_em)
        order by i.secao, i.topico_ordem, i.ordem) from central_itens i), '[]'::json),
    'secoes', coalesce((select json_object_agg(s.secao, json_build_object('copiado_em', s.copiado_em, 'mensagens', s.mensagens)) from central_secoes s), '{}'::json),
    'ocultos', coalesce((select json_agg(json_build_object('ref', o.ref, 'tipo', o.tipo)) from central_ocultos o), '[]'::json));
end $$;
revoke all on function public.central_gestao() from public, anon;
grant execute on function public.central_gestao() to authenticated;

-- ------------------------------------------------- conferência (rode à parte, se quiser)
-- select codigo, nome, escopo, permissoes from perfis_permissao order by escopo, ordem;
-- select usuario, nome, passaporte, coordenador, cargo_id, ro_id is not null as unida from perfis order by nome;
