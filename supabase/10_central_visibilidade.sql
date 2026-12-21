-- =====================================================================
-- PLATAFORMA BPE · COMPLEXO — BPE CENTRAL: O QUE APARECE PARA OS POLICIAIS
-- O bot copia tudo da Central do Discord. A Coordenação Geral escolhe, na
-- própria página da BPE Central, o que fica oculto para os policiais:
-- uma seção inteira, um tópico ou uma mensagem.
--   - A escolha fica em central_ocultos (separada do conteúdo), então continua
--     valendo depois de cada cópia do bot.
--   - Conteúdo novo chega visível.
--
-- COMO USAR: rode depois do 09_central.sql e, em seguida, o 99_permissoes.sql.
-- Pode rodar de novo sem problema.
-- =====================================================================

create table if not exists public.central_ocultos (
  ref           text primary key,                       -- nome da seção, id do tópico ou id da mensagem
  tipo          text not null check (tipo in ('secao','topico','mensagem')),
  ocultado_por  uuid default auth.uid() references public.perfis(id) on delete set null,
  ocultado_em   timestamptz not null default now()
);

alter table public.central_ocultos enable row level security;
drop policy if exists central_ocultos_ler on public.central_ocultos;
drop policy if exists central_ocultos_incluir on public.central_ocultos;
drop policy if exists central_ocultos_excluir on public.central_ocultos;
create policy central_ocultos_ler on public.central_ocultos for select to authenticated using (public.eu_coord());
create policy central_ocultos_incluir on public.central_ocultos for insert to authenticated with check (public.eu_coord());
create policy central_ocultos_excluir on public.central_ocultos for delete to authenticated using (public.eu_coord());
revoke all on public.central_ocultos from anon;
grant select, insert, delete on public.central_ocultos to authenticated;

-- o site, para o policial: só o que não está oculto
create or replace function public.central_conteudo(p_chave uuid) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform ev_usuario(p_chave); -- valida a sessão (não registra uso do gerador)
  return json_build_object(
    'itens', coalesce((select json_agg(json_build_object(
        'id', i.id, 'secao', i.secao, 'topico_id', i.topico_id, 'topico_titulo', i.topico_titulo,
        'topico_ordem', i.topico_ordem, 'topico_fixado', i.topico_fixado, 'ordem', i.ordem, 'texto', i.texto,
        'imagens', i.imagens, 'arquivos', i.arquivos, 'fixado', i.fixado, 'atualizado_em', i.atualizado_em)
        order by i.secao, i.topico_ordem, i.ordem)
      from central_itens i
     where not exists (select 1 from central_ocultos o where o.ref in (i.secao, i.id, coalesce(i.topico_id, '')))), '[]'::json),
    'secoes', coalesce((select json_object_agg(s.secao, json_build_object('copiado_em', s.copiado_em, 'mensagens', s.mensagens))
      from central_secoes s where not exists (select 1 from central_ocultos o where o.tipo = 'secao' and o.ref = s.secao)), '{}'::json));
end $$;

-- a Coordenação Geral (logada na equipe): tudo, mais a lista do que está oculto
create or replace function public.central_gestao() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.eu_coord() then raise exception 'Só a Coordenação Geral escolhe o que aparece na BPE Central.'; end if;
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
