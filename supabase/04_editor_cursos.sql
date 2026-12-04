-- =====================================================================
-- PLATAFORMA BPE · EDITOR DE CURSOS — histórico de alterações, imagens e duplicar curso
-- Rode DEPOIS do 03_gerador_ro.sql. Pode rodar de novo sem problema.
-- =====================================================================

-- ------------------------------------------------ histórico de alterações
-- Toda mudança em curso, material, questão ou critério fica registrada com
-- quem fez, quando e como estava antes, para poder voltar.
create table if not exists public.conteudo_versoes (
  id        bigint generated always as identity primary key,
  curso_id  uuid not null,
  tipo      text not null check (tipo in ('CURSO','MATERIAL','QUESTAO','CRITERIO')),
  item_id   uuid not null,
  acao      text not null check (acao in ('CRIOU','ALTEROU','EXCLUIU')),
  antes     jsonb,
  depois    jsonb,
  autor_id  uuid,
  quando    timestamptz not null default now()
);
create index if not exists conteudo_versoes_curso_idx on public.conteudo_versoes (curso_id, quando desc);

create or replace function public.registra_versao() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tp text := case tg_table_name when 'cursos' then 'CURSO' when 'materiais' then 'MATERIAL' when 'questoes' then 'QUESTAO' else 'CRITERIO' end;
  linha jsonb := to_jsonb(coalesce(new, old));
  cid uuid := case when tg_table_name = 'cursos' then (linha->>'id')::uuid else (linha->>'curso_id')::uuid end;
  a jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  d jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and (a - 'atualizado_em') = (d - 'atualizado_em') then return new; end if;            -- nada mudou de fato
  if tg_op = 'DELETE' and tg_table_name <> 'cursos'
     and not exists (select 1 from cursos where id = cid) then return old; end if; -- curso inteiro apagado
  insert into conteudo_versoes (curso_id, tipo, item_id, acao, antes, depois, autor_id)
  values (cid, tp, (linha->>'id')::uuid,
          case tg_op when 'INSERT' then 'CRIOU' when 'UPDATE' then 'ALTEROU' else 'EXCLUIU' end, a, d, auth.uid());
  return coalesce(new, old);
end $$;

drop trigger if exists versao_cursos on public.cursos;
drop trigger if exists versao_materiais on public.materiais;
drop trigger if exists versao_questoes on public.questoes;
drop trigger if exists versao_criterios on public.criterios;
create trigger versao_cursos    after update on public.cursos                       for each row execute function public.registra_versao();
create trigger versao_materiais after insert or update or delete on public.materiais for each row execute function public.registra_versao();
create trigger versao_questoes  after insert or update or delete on public.questoes  for each row execute function public.registra_versao();
create trigger versao_criterios after insert or update or delete on public.criterios for each row execute function public.registra_versao();

alter table public.conteudo_versoes enable row level security;
drop policy if exists versoes_ler on public.conteudo_versoes;
create policy versoes_ler on public.conteudo_versoes for select to authenticated
  using (public.posso_gerir_area(public.area_do_curso(curso_id)));
revoke insert, update, delete on public.conteudo_versoes from anon, authenticated; -- só o próprio banco grava

-- ------------------------------------------------------ duplicar um curso
-- Copia o curso com material, questões e critérios práticos para a área escolhida.
create or replace function public.duplicar_curso(p_curso uuid, p_area uuid, p_nome text, p_sigla text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare o cursos; novo uuid; nm text := trim(coalesce(p_nome, ''));
begin
  select * into o from cursos where id = p_curso;
  if not found then raise exception 'Curso não encontrado.'; end if;
  if not public.eu_ativo() then raise exception 'Você não tem permissão para fazer isso.'; end if;
  if not public.tenho('cursos.editar', p_area) then raise exception 'Você só pode criar cursos nas áreas em que edita cursos.'; end if; -- ver 05_perfis_permissao.sql
  if char_length(nm) < 2 then raise exception 'Dê um nome ao novo curso.'; end if;
  if exists (select 1 from cursos where area_id = p_area and lower(nome) = lower(nm)) then raise exception 'Já existe um curso com esse nome nesta área.'; end if;

  insert into cursos (area_id, nome, sigla, descricao, duracao_min, vagas_padrao, cor, ativo, nota_minima, mostrar_nota)
  values (p_area, nm, coalesce(nullif(trim(p_sigla), ''), o.sigla), o.descricao, o.duracao_min, o.vagas_padrao, o.cor, true, o.nota_minima, o.mostrar_nota)
  returning id into novo;
  insert into materiais (curso_id, ordem, titulo, conteudo, ativo) select novo, ordem, titulo, conteudo, ativo from materiais where curso_id = p_curso;
  insert into questoes (curso_id, ordem, topico, pergunta, opcoes, correta, ativa) select novo, ordem, topico, pergunta, opcoes, correta, ativa from questoes where curso_id = p_curso;
  insert into criterios (curso_id, ordem, nome, tipo, nota_minima, ativo, instrucoes, config) select novo, ordem, nome, tipo, nota_minima, ativo, instrucoes, config from criterios where curso_id = p_curso;
  return novo;
end $$;
revoke all on function public.duplicar_curso(uuid, uuid, text, text) from public, anon;
grant execute on function public.duplicar_curso(uuid, uuid, text, text) to authenticated;

-- ------------------------------------------- imagens do material (Storage)
-- Pasta pública "materiais": qualquer um abre uma imagem pelo endereço dela (o aluno precisa
-- ver na aula), sem regra de leitura: assim ninguém lista todos os arquivos da pasta;
-- só a coordenação e a supervisão da área do curso enviam ou apagam.
-- Caminho de cada arquivo: <id do curso>/<nome>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materiais', 'materiais', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

create or replace function public.posso_editar_arquivo(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare cid uuid;
begin
  begin cid := split_part(p_nome, '/', 1)::uuid; exception when others then return false; end;
  return public.tenho('cursos.editar', public.area_do_curso(cid)); -- ver 05_perfis_permissao.sql
end $$;

drop policy if exists "materiais: ver" on storage.objects;
drop policy if exists "materiais: enviar" on storage.objects;
drop policy if exists "materiais: trocar" on storage.objects;
drop policy if exists "materiais: apagar" on storage.objects;
-- leitura pela API só para quem edita o curso (o Storage exige isso para trocar e apagar)
create policy "materiais: ver" on storage.objects for select to authenticated
  using (bucket_id = 'materiais' and public.posso_editar_arquivo(name));
create policy "materiais: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'materiais' and public.posso_editar_arquivo(name));
create policy "materiais: trocar" on storage.objects for update to authenticated
  using (bucket_id = 'materiais' and public.posso_editar_arquivo(name)) with check (bucket_id = 'materiais' and public.posso_editar_arquivo(name));
create policy "materiais: apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'materiais' and public.posso_editar_arquivo(name));
