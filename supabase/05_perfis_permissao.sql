-- =====================================================================
-- PLATAFORMA BPE · PERFIS DE PERMISSÃO
-- O que cada pessoa pode fazer deixa de ser fixo por função (Supervisor,
-- Instrutor, Estagiário) e passa a vir de PERFIS DE PERMISSÃO editáveis pela
-- Coordenação Geral, com ajustes individuais por área (dar ou tirar
-- permissões só daquela pessoa). A Coordenação Geral continua com tudo.
--
-- Rode DEPOIS do 04_editor_cursos.sql e ANTES do 99_permissoes.sql.
-- Este arquivo redefine as regras de segurança das etapas anteriores: se rodar
-- de novo algum arquivo anterior, rode este (e o 99) de novo em seguida.
-- Pode rodar de novo sem perder dados: os perfis editados são mantidos.
-- =====================================================================

-- ------------------------------------------------- catálogo de permissões
-- A lista e os textos das permissões ficam também no painel (js/app.js, PERMISSOES).
create or replace function public.catalogo_permissoes() returns text[]
language sql immutable as $$
  select array[
    'agenda.ver',          -- ver a agenda e as turmas de todas as áreas
    'turmas.programar',    -- programar turmas para si mesmo
    'turmas.gerir_area',   -- programar e gerenciar qualquer turma da área (inclui conduzir e postar)
    'aula.conduzir',       -- conduzir as próprias turmas ou as que é auxiliar: chamada, liberar, avaliar
    'anuncios.postar',     -- postar anúncio e resultado no Discord das próprias turmas (ou como auxiliar)
    'conteudo.ver',        -- ver material de estudo, questões e critérios
    'cursos.editar',       -- criar e editar cursos, material, questões e critérios
    'anuncios.gerir',      -- modelos de anúncio e webhook do Discord da área
    'relatorios.area',     -- relatórios de todas as turmas da área (sem ela: só das próprias)
    'equipe.gerir',        -- incluir e ajustar pessoas na equipe da área
    'equipe.aprovar',      -- aprovar, bloquear e reativar acessos à plataforma
    'ro.ver',              -- ver o controle do Gerador de R.O.
    'ro.gerir',            -- bloquear, redefinir senha e excluir cadastros do Gerador de R.O.
    'eventos.validar',     -- ver os registros dos eventos e validar ou recusar (07_eventos.sql)
    'eventos.gerir',       -- criar, editar, ativar e encerrar eventos (07_eventos.sql)
    'pessoas.ver',         -- ver a lista de pessoas da plataforma (11_pessoas.sql)
    'pessoas.gerir',       -- bloquear, desbloquear e redefinir a senha de policiais (11_pessoas.sql)
    'central.gerir'        -- escolher o que aparece na BPE Central (11_pessoas.sql)
  ]::text[];
$$;

-- --------------------------------------------------- perfis de permissão
create table if not exists public.perfis_permissao (
  id            uuid primary key default gen_random_uuid(),
  codigo        text unique,                        -- SUPERVISOR / INSTRUTOR / ESTAGIARIO: perfis de fábrica (não excluem)
  nome          text not null unique check (char_length(nome) between 2 and 40),
  descricao     text not null default '' check (char_length(descricao) <= 200),
  permissoes    text[] not null default '{}' check (permissoes <@ public.catalogo_permissoes()),
  ordem         int  not null default 100,
  atualizado_em timestamptz not null default now()
);

insert into public.perfis_permissao (codigo, nome, descricao, permissoes, ordem) values
  ('SUPERVISOR', 'Supervisor', 'Gestão da área: turmas, cursos, anúncios, relatórios e equipe.',
   array['agenda.ver','turmas.programar','turmas.gerir_area','aula.conduzir','anuncios.postar','conteudo.ver','cursos.editar',
         'anuncios.gerir','relatorios.area','equipe.gerir','equipe.aprovar','ro.ver'], 1),
  ('INSTRUTOR', 'Instrutor', 'Programa e conduz as próprias turmas; vê o material e as avaliações.',
   array['agenda.ver','turmas.programar','aula.conduzir','anuncios.postar','conteudo.ver'], 2),
  ('ESTAGIARIO', 'Estagiário', 'Acompanha a agenda e ajuda nas turmas em que é auxiliar.',
   array['agenda.ver','aula.conduzir','anuncios.postar','conteudo.ver'], 3)
on conflict (codigo) do nothing;

-- -------------------------------------------- membros: perfil + ajustes
alter table public.membros add column if not exists perfil_permissao_id uuid references public.perfis_permissao(id) on delete restrict;
alter table public.membros add column if not exists extras    text[] not null default '{}';
alter table public.membros add column if not exists removidas text[] not null default '{}';
alter table public.membros drop constraint if exists membros_extras_check;
alter table public.membros drop constraint if exists membros_removidas_check;
alter table public.membros add constraint membros_extras_check    check (extras    <@ public.catalogo_permissoes());
alter table public.membros add constraint membros_removidas_check check (removidas <@ public.catalogo_permissoes());
-- "funcao" vira só um rótulo antigo: quem manda é o perfil de permissão
alter table public.membros drop constraint if exists membros_funcao_check;
alter table public.membros alter column funcao drop not null;

update public.membros m set perfil_permissao_id = pp.id
  from public.perfis_permissao pp where m.perfil_permissao_id is null and pp.codigo = m.funcao;
update public.membros set perfil_permissao_id = (select id from public.perfis_permissao where codigo = 'INSTRUTOR')
  where perfil_permissao_id is null;

-- mantém "funcao" e o perfil em sintonia (versões antigas do painel ainda mandam só a função)
create or replace function public.membros_sincroniza() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.perfil_permissao_id is null and new.funcao is not null then
    select id into new.perfil_permissao_id from perfis_permissao where codigo = new.funcao;
  end if;
  if new.perfil_permissao_id is null then raise exception 'Escolha um perfil de permissão.'; end if;
  select codigo into new.funcao from perfis_permissao where id = new.perfil_permissao_id; -- null em perfil criado pela Coordenação
  new.extras := coalesce(new.extras, '{}'); new.removidas := coalesce(new.removidas, '{}');
  return new;
end $$;
drop trigger if exists membros_sincroniza on public.membros;
create trigger membros_sincroniza before insert or update on public.membros
  for each row execute function public.membros_sincroniza();
alter table public.membros alter column perfil_permissao_id set not null;

-- --------------------------------------------- funções de permissão
-- permissões de um perfil + ajustes individuais
create or replace function public.perms_resultantes(tpl uuid, ext text[], rem text[]) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array(select distinct x from unnest(pp.permissoes || coalesce(ext, '{}')) x
                         where not (x = any(coalesce(rem, '{}'))) order by x), '{}')
    from perfis_permissao pp where pp.id = tpl;
$$;

-- permissões efetivas de uma pessoa numa área ({} se não é da área ou não está ativa)
create or replace function public.perms_de(p uuid, a uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select public.perms_resultantes(m.perfil_permissao_id, m.extras, m.removidas)
                     from membros m join perfis pf on pf.id = m.perfil_id
                    where m.perfil_id = p and m.area_id = a and pf.status = 'ATIVO'), '{}');
$$;

-- eu tenho a permissão nesta área? (a Coordenação Geral tem todas)
create or replace function public.tenho(perm text, a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord() or (a is not null and perm = any(public.perms_de(auth.uid(), a)));
$$;

-- eu tenho a permissão em alguma área?
create or replace function public.tenho_algum(perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord()
      or exists (select 1 from membros m where m.perfil_id = auth.uid() and perm = any(public.perms_de(auth.uid(), m.area_id)));
$$;

-- posso dar este perfil (+ ajustes) a alguém nesta área? Coordenação: sempre.
-- Quem tem "equipe.gerir": só permissões que ele próprio tem, e nunca "equipe.gerir"
-- (nomear gestores de equipe é da Coordenação).
create or replace function public.posso_atribuir(a uuid, tpl uuid, ext text[], rem text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord()
      or (public.tenho('equipe.gerir', a)
          and public.perms_resultantes(tpl, ext, rem) <@ public.perms_de(auth.uid(), a)
          and not ('equipe.gerir' = any(public.perms_resultantes(tpl, ext, rem))));
$$;

-- posso mexer no que esta pessoa já tem nesta área?
create or replace function public.posso_mexer_membro(p uuid, a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord()
      or (p <> auth.uid() and public.tenho('equipe.gerir', a)
          and not ('equipe.gerir' = any(public.perms_de(p, a)))
          and public.perms_de(p, a) <@ public.perms_de(auth.uid(), a)
          and not exists (select 1 from perfis where id = p and coordenador));
$$;

-- funções antigas, agora em termos de permissão (algumas ainda são usadas pelo banco)
create or replace function public.sou_supervisor() returns boolean
language sql stable security definer set search_path = public as $$ select public.tenho_algum('equipe.aprovar'); $$;
create or replace function public.posso_gerir_area(a uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.tenho('turmas.gerir_area', a); $$;
create or replace function public.posso_programar(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.tenho('turmas.programar', a) or public.tenho('turmas.gerir_area', a);
$$;

-- quem conduz a turma: gestão de turmas da área, ou instrutor/auxiliar dela com "aula.conduzir"
create or replace function public.conduzo_turma(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.tenho('turmas.gerir_area', public.area_da_turma(t))
      or exists (select 1 from turmas x where x.id = t
                 and (x.instrutor_id = auth.uid() or (x.auxiliar_id is not null and x.auxiliar_id = auth.uid()))
                 and public.tenho('aula.conduzir', public.area_da_turma(t)));
$$;

create or replace function public.posso_editar_arquivo(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare cid uuid;
begin
  begin cid := split_part(p_nome, '/', 1)::uuid; exception when others then return false; end;
  return public.tenho('cursos.editar', public.area_do_curso(cid));
end $$;

-- aprovar e bloquear acessos: Coordenação ou quem tem "equipe.aprovar" (nunca um coordenador)
create or replace function public.protege_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.eu_coord() then
    new.coordenador := old.coordenador;
    if not public.tenho_algum('equipe.aprovar') or old.coordenador or old.id = auth.uid() then new.status := old.status; end if;
    if old.id <> auth.uid() and old.coordenador then -- dados de um coordenador só ele mesmo ou a Coordenação mudam
      new.nome := old.nome; new.patente := old.patente; new.passaporte := old.passaporte; new.discord_id := old.discord_id;
    end if;
  end if;
  new.id := old.id;
  new.usuario := old.usuario;
  if new.discord_id is not null and new.discord_id !~ '^[0-9]{17,20}$' then new.discord_id := old.discord_id; end if;
  return new;
end $$;

-- ------------------------------------------------- excluir alguém da equipe
-- Só a Coordenação. Quem já deu aula (é instrutor de alguma turma) não é excluído,
-- para não perder o histórico: nesse caso, bloqueie.
create or replace function public.excluir_membro(p uuid) returns json
language plpgsql security definer set search_path = public as $$
declare alvo perfis;
begin
  if not public.eu_coord() then raise exception 'Só a Coordenação Geral exclui pessoas da plataforma.'; end if;
  if p = auth.uid() then raise exception 'Você não pode excluir a si mesmo.'; end if;
  select * into alvo from perfis where id = p;
  if not found then raise exception 'Pessoa não encontrada.'; end if;
  if exists (select 1 from turmas where instrutor_id = p) then
    raise exception '% já deu aula (é instrutor de % turma(s)). Para não perder o histórico, use Bloquear.',
      trim(alvo.patente || ' ' || alvo.nome), (select count(*) from turmas where instrutor_id = p);
  end if;
  insert into registro (quem, acao, detalhe)
  values (auth.uid(), 'EXCLUIU_MEMBRO', jsonb_build_object('usuario', alvo.usuario, 'nome', alvo.nome, 'passaporte', alvo.passaporte));
  delete from auth.users where id = p; -- apaga o login; perfil e funções saem em cascata
  return json_build_object('ok', true);
end $$;
revoke all on function public.excluir_membro(uuid) from public, anon;
grant execute on function public.excluir_membro(uuid) to authenticated;

-- ------------------------------------------------------------ regras (RLS)
alter table public.perfis_permissao enable row level security;
drop policy if exists permperfis_ler on public.perfis_permissao;
drop policy if exists permperfis_criar on public.perfis_permissao;
drop policy if exists permperfis_alterar on public.perfis_permissao;
drop policy if exists permperfis_excluir on public.perfis_permissao;
create policy permperfis_ler on public.perfis_permissao for select to authenticated using (public.eu_ativo());
create policy permperfis_criar on public.perfis_permissao for insert to authenticated with check (public.eu_coord() and codigo is null);
create policy permperfis_alterar on public.perfis_permissao for update to authenticated using (public.eu_coord()) with check (public.eu_coord());
create policy permperfis_excluir on public.perfis_permissao for delete to authenticated using (public.eu_coord() and codigo is null);

create or replace function public.protege_perfil_permissao() returns trigger
language plpgsql as $$
begin new.codigo := old.codigo; new.atualizado_em := now(); return new; end $$;
drop trigger if exists protege_perfil_permissao on public.perfis_permissao;
create trigger protege_perfil_permissao before update on public.perfis_permissao
  for each row execute function public.protege_perfil_permissao();

-- perfis (pessoas)
drop policy if exists perfis_editar on public.perfis;
create policy perfis_editar on public.perfis for update to authenticated
  using (id = auth.uid() or public.eu_coord() or public.tenho_algum('equipe.aprovar'));

-- membros
drop policy if exists membros_incluir on public.membros;
drop policy if exists membros_alterar on public.membros;
drop policy if exists membros_retirar on public.membros;
create policy membros_incluir on public.membros for insert to authenticated
  with check (public.posso_mexer_membro(perfil_id, area_id) and public.posso_atribuir(area_id, perfil_permissao_id, extras, removidas));
create policy membros_alterar on public.membros for update to authenticated
  using (public.posso_mexer_membro(perfil_id, area_id))
  with check (public.posso_mexer_membro(perfil_id, area_id) and public.posso_atribuir(area_id, perfil_permissao_id, extras, removidas));
create policy membros_retirar on public.membros for delete to authenticated
  using (public.posso_mexer_membro(perfil_id, area_id));

-- Discord da área e modelos de anúncio
drop policy if exists discord_ler on public.areas_discord;
drop policy if exists discord_gerir on public.areas_discord;
create policy discord_ler on public.areas_discord for select to authenticated using (public.tenho('anuncios.gerir', area_id));
create policy discord_gerir on public.areas_discord for all to authenticated
  using (public.tenho('anuncios.gerir', area_id)) with check (public.tenho('anuncios.gerir', area_id));
drop policy if exists modelos_gerir on public.modelos_anuncio;
create policy modelos_gerir on public.modelos_anuncio for all to authenticated
  using (public.eu_coord()
         or (area_id is not null and public.tenho('anuncios.gerir', area_id))
         or (curso_id is not null and public.tenho('anuncios.gerir', public.area_do_curso(curso_id))))
  with check (public.eu_coord()
         or (area_id is not null and public.tenho('anuncios.gerir', area_id))
         or (curso_id is not null and public.tenho('anuncios.gerir', public.area_do_curso(curso_id))));

-- cursos e conteúdo
drop policy if exists cursos_gerir on public.cursos;
create policy cursos_gerir on public.cursos for all to authenticated
  using (public.tenho('cursos.editar', area_id)) with check (public.tenho('cursos.editar', area_id));
drop policy if exists materiais_ler on public.materiais;
drop policy if exists materiais_gerir on public.materiais;
drop policy if exists questoes_ler on public.questoes;
drop policy if exists questoes_gerir on public.questoes;
drop policy if exists criterios_ler on public.criterios;
drop policy if exists criterios_gerir on public.criterios;
create policy materiais_ler on public.materiais for select to authenticated
  using (public.tenho('conteudo.ver', public.area_do_curso(curso_id)) or public.tenho('cursos.editar', public.area_do_curso(curso_id)));
create policy materiais_gerir on public.materiais for all to authenticated
  using (public.tenho('cursos.editar', public.area_do_curso(curso_id))) with check (public.tenho('cursos.editar', public.area_do_curso(curso_id)));
create policy questoes_ler on public.questoes for select to authenticated
  using (public.tenho('conteudo.ver', public.area_do_curso(curso_id)) or public.tenho('cursos.editar', public.area_do_curso(curso_id)));
create policy questoes_gerir on public.questoes for all to authenticated
  using (public.tenho('cursos.editar', public.area_do_curso(curso_id))) with check (public.tenho('cursos.editar', public.area_do_curso(curso_id)));
create policy criterios_ler on public.criterios for select to authenticated
  using (public.tenho('conteudo.ver', public.area_do_curso(curso_id)) or public.tenho('cursos.editar', public.area_do_curso(curso_id))
         or exists (select 1 from turmas t where t.curso_id = criterios.curso_id and public.conduzo_turma(t.id)));
create policy criterios_gerir on public.criterios for all to authenticated
  using (public.tenho('cursos.editar', public.area_do_curso(curso_id))) with check (public.tenho('cursos.editar', public.area_do_curso(curso_id)));
drop policy if exists versoes_ler on public.conteudo_versoes;
create policy versoes_ler on public.conteudo_versoes for select to authenticated
  using (public.tenho('cursos.editar', public.area_do_curso(curso_id)));

-- turmas: quem vê a agenda vê todas; quem programa só para si; gestão da área para qualquer um
drop policy if exists turmas_ler on public.turmas;
drop policy if exists turmas_criar on public.turmas;
drop policy if exists turmas_alterar on public.turmas;
drop policy if exists turmas_excluir on public.turmas;
create policy turmas_ler on public.turmas for select to authenticated
  using (public.tenho_algum('agenda.ver') or instrutor_id = auth.uid() or auxiliar_id = auth.uid()
         or public.tenho('turmas.gerir_area', public.area_do_curso(curso_id)) or public.tenho('relatorios.area', public.area_do_curso(curso_id)));
create policy turmas_criar on public.turmas for insert to authenticated
  with check (public.tenho('turmas.gerir_area', public.area_do_curso(curso_id))
              or (public.tenho('turmas.programar', public.area_do_curso(curso_id)) and instrutor_id = auth.uid()));
create policy turmas_alterar on public.turmas for update to authenticated
  using (public.tenho('turmas.gerir_area', public.area_do_curso(curso_id)) or instrutor_id = auth.uid() or criado_por = auth.uid())
  with check (public.tenho('turmas.gerir_area', public.area_do_curso(curso_id))
              or (instrutor_id = auth.uid() and (public.tenho('turmas.programar', public.area_do_curso(curso_id))
                                                 or public.tenho('aula.conduzir', public.area_do_curso(curso_id)))));
create policy turmas_excluir on public.turmas for delete to authenticated
  using (public.tenho('turmas.gerir_area', public.area_do_curso(curso_id)));

-- inscrições
drop policy if exists inscricoes_ler on public.inscricoes;
drop policy if exists inscricoes_ajustar on public.inscricoes;
drop policy if exists inscricoes_excluir on public.inscricoes;
create policy inscricoes_ler on public.inscricoes for select to authenticated
  using (public.tenho_algum('agenda.ver') or public.conduzo_turma(turma_id) or public.tenho('relatorios.area', public.area_da_turma(turma_id)));
create policy inscricoes_ajustar on public.inscricoes for update to authenticated
  using (public.conduzo_turma(turma_id));
create policy inscricoes_excluir on public.inscricoes for delete to authenticated
  using (public.tenho('turmas.gerir_area', public.area_da_turma(turma_id))
         or exists (select 1 from turmas t where t.id = turma_id and t.instrutor_id = auth.uid()
                    and public.tenho('aula.conduzir', public.area_da_turma(turma_id))));

-- resultados (base dos relatórios)
drop policy if exists provas_ler on public.provas;
drop policy if exists provas_excluir on public.provas;
drop policy if exists avaliacoes_ler on public.avaliacoes;
create policy provas_ler on public.provas for select to authenticated
  using (public.conduzo_turma(turma_id) or public.tenho('relatorios.area', public.area_da_turma(turma_id)));
create policy provas_excluir on public.provas for delete to authenticated
  using (public.tenho('turmas.gerir_area', public.area_da_turma(turma_id)));
create policy avaliacoes_ler on public.avaliacoes for select to authenticated
  using (public.conduzo_turma(turma_id) or public.tenho('relatorios.area', public.area_da_turma(turma_id)));

-- Gerador de R.O.
drop policy if exists ro_usuarios_ler on public.ro_usuarios;
drop policy if exists ro_usuarios_gerir on public.ro_usuarios;
drop policy if exists ro_usuarios_excluir on public.ro_usuarios;
drop policy if exists ro_usos_ler on public.ro_usos;
create policy ro_usuarios_ler on public.ro_usuarios for select to authenticated
  using (public.tenho_algum('ro.ver') or public.tenho_algum('ro.gerir'));
create policy ro_usuarios_gerir on public.ro_usuarios for update to authenticated
  using (public.tenho_algum('ro.gerir')) with check (public.tenho_algum('ro.gerir'));
create policy ro_usuarios_excluir on public.ro_usuarios for delete to authenticated
  using (public.tenho_algum('ro.gerir'));
create policy ro_usos_ler on public.ro_usos for select to authenticated
  using (public.tenho_algum('ro.ver') or public.tenho_algum('ro.gerir'));
