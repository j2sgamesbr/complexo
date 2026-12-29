-- =====================================================================
-- PLATAFORMA BPE · COMPLEXO — UNIDADES (quem edita cada curso)
-- O BPE tem unidades (Interceptor, ASU, GTM, SWAT…) e cada curso é de uma ou mais delas.
--   - A Coordenação Geral cadastra as unidades (Cargos e perfis) e marca a unidade de cada
--     pessoa (Pessoas). Uma pessoa pode ser de mais de uma unidade.
--   - Cada curso marca as unidades responsáveis (uma ou mais).
--   - EDITAR um curso (dados, material, questões, critérios, imagens, excluir) exige:
--       permissão "Editar cursos" na área do curso  E  ser de uma das unidades do curso.
--     Curso sem unidade marcada: só a Coordenação Geral edita (exceto quem acabou de criá-lo).
--   - CRIAR curso exige "Editar cursos" na área e ter alguma unidade.
--   - VER os cursos continua como antes (quem tem a permissão de ver conteúdo vê todos).
--   - Quem edita um curso pode acrescentar outras unidades a ele (dividir o curso), mas só
--     tira as próprias, e precisa manter pelo menos uma das suas. Tirar outra unidade de um
--     curso é da Coordenação Geral.
--
-- COMO USAR: rode depois do 11_pessoas.sql e, em seguida, o 99_permissoes.sql.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- ------------------------------------------------------------ tabelas
create table if not exists public.unidades (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null unique check (char_length(trim(nome)) between 2 and 40),
  sigla     text not null default '' check (char_length(sigla) <= 10),
  cor       text not null default '#2a5aa8' check (cor ~ '^#[0-9a-fA-F]{6}$'),
  ordem     int  not null default 0,
  criado_em timestamptz not null default now()
);

-- unidade(s) de cada pessoa: só a Coordenação Geral marca (função pessoa_definir_unidades)
create table if not exists public.perfis_unidades (
  perfil_id  uuid not null references public.perfis(id) on delete cascade,
  unidade_id uuid not null references public.unidades(id) on delete cascade,
  primary key (perfil_id, unidade_id)
);

-- unidade(s) responsável(is) por cada curso (função curso_definir_unidades).
-- "restrict": não dá para excluir uma unidade que ainda está marcada em cursos.
create table if not exists public.cursos_unidades (
  curso_id   uuid not null references public.cursos(id) on delete cascade,
  unidade_id uuid not null references public.unidades(id) on delete restrict,
  primary key (curso_id, unidade_id)
);

-- quem criou o curso (para marcar as unidades logo depois de criar)
alter table public.cursos add column if not exists criado_por uuid references public.perfis(id) on delete set null;

insert into public.unidades (nome, sigla, cor, ordem) values
  ('Interceptor', 'INT',  '#b87a0a', 1),
  ('ASU',         'ASU',  '#2a5aa8', 2),
  ('GTM',         'GTM',  '#3c7a4a', 3),
  ('SWAT',        'SWAT', '#7a2a2a', 4)
on conflict (nome) do nothing;

-- cursos que já existem: Acompanhamento é da Interceptor e a Motor Unit é da GTM.
-- Os outros ficam sem unidade (só a Coordenação edita) até a Coordenação marcar.
insert into public.cursos_unidades (curso_id, unidade_id)
select c.id, u.id from public.cursos c join public.unidades u on u.nome = 'Interceptor'
 where c.nome = 'Curso de Acompanhamento'
   and not exists (select 1 from public.cursos_unidades x where x.curso_id = c.id)
on conflict do nothing;
insert into public.cursos_unidades (curso_id, unidade_id)
select c.id, u.id from public.cursos c join public.unidades u on u.nome = 'GTM'
 where c.nome ilike 'Pilotagem e Condução Operacional%'
   and not exists (select 1 from public.cursos_unidades x where x.curso_id = c.id)
on conflict do nothing;

-- ------------------------------------------------------------ regras
create or replace function public.minhas_unidades() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array(select pu.unidade_id from perfis_unidades pu join perfis p on p.id = pu.perfil_id
                         where pu.perfil_id = auth.uid() and p.status = 'ATIVO'), '{}');
$$;

-- posso editar este curso? Coordenação: sempre. Os outros: "Editar cursos" na área do curso
-- e ser de uma das unidades dele (ou tê-lo criado agora há pouco, ainda sem unidade).
create or replace function public.posso_editar_curso(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord()
      or exists (select 1 from cursos x
                  where x.id = c and public.tenho('cursos.editar', x.area_id)
                    and (exists (select 1 from cursos_unidades cu where cu.curso_id = x.id and cu.unidade_id = any(public.minhas_unidades()))
                         or (x.criado_por = auth.uid() and not exists (select 1 from cursos_unidades cu where cu.curso_id = x.id))));
$$;

-- quem criou é sempre quem está logado; ninguém troca depois
create or replace function public.protege_curso() returns trigger
language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then new.criado_por := auth.uid(); else new.criado_por := old.criado_por; end if;
  end if;
  return new;
end $$;
drop trigger if exists protege_curso on public.cursos;
create trigger protege_curso before insert or update on public.cursos for each row execute function public.protege_curso();

-- ------------------------------------------------------------ RLS
alter table public.unidades        enable row level security;
alter table public.perfis_unidades enable row level security;
alter table public.cursos_unidades enable row level security;

drop policy if exists unidades_ler on public.unidades;
drop policy if exists unidades_gerir on public.unidades;
create policy unidades_ler on public.unidades for select to authenticated using (public.eu_ativo());
create policy unidades_gerir on public.unidades for all to authenticated using (public.eu_coord()) with check (public.eu_coord());

-- as marcações só mudam pelas funções abaixo; ler, quem é da equipe
drop policy if exists perfis_unidades_ler on public.perfis_unidades;
drop policy if exists cursos_unidades_ler on public.cursos_unidades;
create policy perfis_unidades_ler on public.perfis_unidades for select to authenticated using (public.eu_ativo());
create policy cursos_unidades_ler on public.cursos_unidades for select to authenticated using (public.eu_ativo());

-- cursos: criar (com alguma unidade), alterar e excluir (só quem edita o curso)
drop policy if exists cursos_gerir on public.cursos;
drop policy if exists cursos_criar on public.cursos;
drop policy if exists cursos_alterar on public.cursos;
drop policy if exists cursos_excluir on public.cursos;
create policy cursos_criar on public.cursos for insert to authenticated
  with check (public.tenho('cursos.editar', area_id) and (public.eu_coord() or cardinality(public.minhas_unidades()) > 0));
create policy cursos_alterar on public.cursos for update to authenticated
  using (public.posso_editar_curso(id)) with check (public.tenho('cursos.editar', area_id));
create policy cursos_excluir on public.cursos for delete to authenticated using (public.posso_editar_curso(id));

-- conteúdo do curso: ver continua igual; mudar exige poder editar o curso
drop policy if exists materiais_gerir on public.materiais;
drop policy if exists questoes_gerir on public.questoes;
drop policy if exists criterios_gerir on public.criterios;
create policy materiais_gerir on public.materiais for all to authenticated
  using (public.posso_editar_curso(curso_id)) with check (public.posso_editar_curso(curso_id));
create policy questoes_gerir on public.questoes for all to authenticated
  using (public.posso_editar_curso(curso_id)) with check (public.posso_editar_curso(curso_id));
create policy criterios_gerir on public.criterios for all to authenticated
  using (public.posso_editar_curso(curso_id)) with check (public.posso_editar_curso(curso_id));

-- imagens do material (Storage): mesma regra
create or replace function public.posso_editar_arquivo(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare cid uuid;
begin
  begin cid := split_part(p_nome, '/', 1)::uuid; exception when others then return false; end;
  return public.posso_editar_curso(cid);
end $$;

-- ------------------------------------------------------------ funções da tela
-- unidades de um curso. Coordenação: livre. Quem edita o curso: acrescenta qualquer unidade,
-- tira só as suas e mantém pelo menos uma das suas.
create or replace function public.curso_definir_unidades(p_curso uuid, p_unidades uuid[]) returns json
language plpgsql security definer set search_path = public as $$
declare atuais uuid[]; minhas uuid[]; novas uuid[];
begin
  if not exists (select 1 from cursos where id = p_curso) then raise exception 'Curso não encontrado.'; end if;
  if not public.posso_editar_curso(p_curso) then raise exception 'Você não edita este curso: ele é de outra unidade.'; end if;
  novas  := array(select distinct u.id from unidades u where u.id = any(coalesce(p_unidades, '{}')));
  atuais := array(select unidade_id from cursos_unidades where curso_id = p_curso);
  if not public.eu_coord() then
    minhas := public.minhas_unidades();
    if exists (select 1 from unnest(atuais) a where not a = any(novas) and not a = any(minhas)) then
      raise exception 'Você só pode tirar as suas unidades do curso. Para tirar outra unidade, fale com a Coordenação Geral.';
    end if;
    if not (novas && minhas) then
      raise exception 'Mantenha pelo menos uma das suas unidades no curso (senão você deixa de editá-lo). Para passar o curso a outra unidade, fale com a Coordenação Geral.';
    end if;
  end if;
  delete from cursos_unidades where curso_id = p_curso and not unidade_id = any(novas);
  insert into cursos_unidades (curso_id, unidade_id) select p_curso, u from unnest(novas) u on conflict do nothing;
  insert into registro (quem, acao, detalhe) values (auth.uid(), 'CURSO_UNIDADES', jsonb_build_object('curso', p_curso, 'unidades', novas));
  return json_build_object('ok', true);
end $$;

-- unidades de uma pessoa: só a Coordenação Geral
create or replace function public.pessoa_definir_unidades(p_perfil uuid, p_unidades uuid[]) returns json
language plpgsql security definer set search_path = public as $$
declare novas uuid[];
begin
  if not public.eu_coord() then raise exception 'Só a Coordenação Geral define a unidade das pessoas.'; end if;
  if not exists (select 1 from perfis where id = p_perfil) then raise exception 'Pessoa não encontrada.'; end if;
  novas := array(select distinct u.id from unidades u where u.id = any(coalesce(p_unidades, '{}')));
  delete from perfis_unidades where perfil_id = p_perfil and not unidade_id = any(novas);
  insert into perfis_unidades (perfil_id, unidade_id) select p_perfil, u from unnest(novas) u on conflict do nothing;
  insert into registro (quem, acao, detalhe) values (auth.uid(), 'PESSOA_UNIDADES', jsonb_build_object('perfil', p_perfil, 'unidades', novas));
  return json_build_object('ok', true);
end $$;

-- duplicar: o curso novo fica com as unidades do original que são suas (Coordenação: todas as do original);
-- se nenhuma delas for sua, fica com as suas
create or replace function public.duplicar_curso(p_curso uuid, p_area uuid, p_nome text, p_sigla text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare o cursos; novo uuid; nm text := trim(coalesce(p_nome, '')); un uuid[];
begin
  select * into o from cursos where id = p_curso;
  if not found then raise exception 'Curso não encontrado.'; end if;
  if not public.eu_ativo() then raise exception 'Você não tem permissão para fazer isso.'; end if;
  if not public.tenho('cursos.editar', p_area) then raise exception 'Você só pode criar cursos nas áreas em que edita cursos.'; end if;
  if not public.eu_coord() and cardinality(public.minhas_unidades()) = 0 then raise exception 'Para criar cursos, a Coordenação Geral precisa marcar a sua unidade em Pessoas.'; end if;
  if char_length(nm) < 2 then raise exception 'Dê um nome ao novo curso.'; end if;
  if exists (select 1 from cursos where area_id = p_area and lower(nome) = lower(nm)) then raise exception 'Já existe um curso com esse nome nesta área.'; end if;

  insert into cursos (area_id, nome, sigla, descricao, duracao_min, vagas_padrao, cor, ativo, nota_minima, mostrar_nota, criado_por)
  values (p_area, nm, coalesce(nullif(trim(p_sigla), ''), o.sigla), o.descricao, o.duracao_min, o.vagas_padrao, o.cor, true, o.nota_minima, o.mostrar_nota, auth.uid())
  returning id into novo;
  un := array(select unidade_id from cursos_unidades where curso_id = p_curso and (public.eu_coord() or unidade_id = any(public.minhas_unidades())));
  if cardinality(un) = 0 and not public.eu_coord() then un := public.minhas_unidades(); end if;
  insert into cursos_unidades (curso_id, unidade_id) select novo, u from unnest(un) u on conflict do nothing;
  insert into materiais (curso_id, ordem, titulo, conteudo, ativo) select novo, ordem, titulo, conteudo, ativo from materiais where curso_id = p_curso;
  insert into questoes (curso_id, ordem, topico, pergunta, opcoes, correta, ativa) select novo, ordem, topico, pergunta, opcoes, correta, ativa from questoes where curso_id = p_curso;
  insert into criterios (curso_id, ordem, nome, tipo, nota_minima, ativo, instrucoes, config) select novo, ordem, nome, tipo, nota_minima, ativo, instrucoes, config from criterios where curso_id = p_curso;
  return novo;
end $$;

revoke all on function public.curso_definir_unidades(uuid, uuid[]) from public, anon;
revoke all on function public.pessoa_definir_unidades(uuid, uuid[]) from public, anon;
revoke all on function public.duplicar_curso(uuid, uuid, text, text) from public, anon;
grant execute on function public.curso_definir_unidades(uuid, uuid[]) to authenticated;
grant execute on function public.pessoa_definir_unidades(uuid, uuid[]) to authenticated;
grant execute on function public.duplicar_curso(uuid, uuid, text, text) to authenticated;
