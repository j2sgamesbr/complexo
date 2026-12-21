-- =====================================================================
-- PLATAFORMA BPE · COMPLEXO — BPE CENTRAL (cópia do Discord)
-- O conteúdo da categoria "💻 BPE - Central" do Discord (mapa, procedimentos,
-- manuais, ação fechada, ação de rua, viaturas e fardamento) continua sendo
-- editado lá, pelo bot. O bot copia o que está publicado para cá:
--   - sozinho, depois de cada edição pelo bot (Editar conteúdo, Desfazer, /central novo);
--   - pelo comando /central plataforma (a Central inteira);
--   - uma vez por dia.
-- Os policiais leem na plataforma com o cadastro do Gerador de R.O. (passaporte + senha).
--
-- Segurança:
--   - ninguém lê a tabela direto; o site usa central_conteudo(chave do policial);
--   - o bot escreve por central_sincronizar(token). O banco guarda só o HASH do token
--     (central_config), nunca o token. Defina o hash com o comando do final deste arquivo.
--   - as imagens ficam no Discord; o site recebe endereços assinados do Worker do bot.
--
-- COMO USAR: rode depois do 08_acesso.sql e, em seguida, o 99_permissoes.sql.
-- Pode rodar de novo sem problema (não apaga o conteúdo já copiado).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.central_itens (
  id             text primary key,                       -- id da mensagem no Discord
  secao          text not null check (secao in ('mapa','procedimentos','manuais','acao-fechada','acao-de-rua','viaturas','fardamento')),
  topico_id      text,                                   -- tópico do fórum (null nos canais de texto)
  topico_titulo  text not null default '',
  topico_ordem   int  not null default 0,
  topico_fixado  boolean not null default false,
  ordem          int  not null default 0,
  texto          text not null default '',               -- markdown do Discord
  imagens        jsonb not null default '[]'::jsonb,     -- [{url, nome, tipo, largura, altura}]
  arquivos       jsonb not null default '[]'::jsonb,     -- [{url, nome, tipo}]
  fixado         boolean not null default false,
  atualizado_em  timestamptz,                            -- última edição no Discord
  copiado_em     timestamptz not null default now()
);
create index if not exists central_itens_secao on public.central_itens (secao, topico_ordem, ordem);

-- quando cada seção foi copiada pela última vez
create table if not exists public.central_secoes (
  secao       text primary key,
  copiado_em  timestamptz not null default now(),
  mensagens   int not null default 0
);

-- hash (sha256, hex) do token que o bot usa para enviar o conteúdo
create table if not exists public.central_config (
  id          int primary key default 1 check (id = 1),
  token_hash  text not null
);

alter table public.central_itens  enable row level security;
alter table public.central_secoes enable row level security;
alter table public.central_config enable row level security;
-- sem políticas: ninguém acessa direto pela API, só pelas funções abaixo
revoke all on public.central_itens, public.central_secoes, public.central_config from anon, authenticated;

-- o site: conteúdo inteiro para o policial com sessão válida do Gerador de R.O.
create or replace function public.central_conteudo(p_chave uuid) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform ev_usuario(p_chave); -- valida a sessão (não registra uso do gerador)
  return json_build_object(
    'itens', coalesce((select json_agg(json_build_object(
        'id', i.id, 'secao', i.secao, 'topico_id', i.topico_id, 'topico_titulo', i.topico_titulo,
        'topico_ordem', i.topico_ordem, 'topico_fixado', i.topico_fixado, 'ordem', i.ordem, 'texto', i.texto,
        'imagens', i.imagens, 'arquivos', i.arquivos, 'fixado', i.fixado, 'atualizado_em', i.atualizado_em)
        order by i.secao, i.topico_ordem, i.ordem) from central_itens i), '[]'::json),
    'secoes', coalesce((select json_object_agg(s.secao, json_build_object('copiado_em', s.copiado_em, 'mensagens', s.mensagens)) from central_secoes s), '{}'::json));
end $$;

-- o bot: substitui as seções enviadas pelo conteúdo atual do Discord (o que saiu de lá sai daqui)
create or replace function public.central_sincronizar(p_token text, p_secoes text[], p_itens jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  h text; s text; n int;
begin
  select token_hash into h from central_config where id = 1;
  if h is null or p_token is null or length(p_token) < 32
     or encode(extensions.digest(p_token, 'sha256'), 'hex') <> h then
    raise exception 'Token inválido.';
  end if;
  if p_secoes is null or cardinality(p_secoes) = 0 then raise exception 'Nenhuma seção.'; end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) > 2000 then raise exception 'Conteúdo inválido.'; end if;
  if exists (select 1 from jsonb_array_elements(p_itens) x where not (x->>'secao' = any(p_secoes))) then
    raise exception 'Item fora das seções enviadas.';
  end if;

  delete from central_itens where secao = any(p_secoes);
  insert into central_itens (id, secao, topico_id, topico_titulo, topico_ordem, topico_fixado, ordem, texto, imagens, arquivos, fixado, atualizado_em)
  select x->>'id', x->>'secao', nullif(x->>'topico_id', ''), left(coalesce(x->>'topico_titulo', ''), 200),
         coalesce((x->>'topico_ordem')::int, 0), coalesce((x->>'topico_fixado')::boolean, false), coalesce((x->>'ordem')::int, 0),
         left(coalesce(x->>'texto', ''), 8000),
         case when jsonb_typeof(x->'imagens') = 'array' then x->'imagens' else '[]'::jsonb end,
         case when jsonb_typeof(x->'arquivos') = 'array' then x->'arquivos' else '[]'::jsonb end,
         coalesce((x->>'fixado')::boolean, false), (x->>'atualizado_em')::timestamptz
    from jsonb_array_elements(p_itens) x
  on conflict (id) do update set secao = excluded.secao, topico_id = excluded.topico_id, topico_titulo = excluded.topico_titulo,
    topico_ordem = excluded.topico_ordem, topico_fixado = excluded.topico_fixado, ordem = excluded.ordem, texto = excluded.texto,
    imagens = excluded.imagens, arquivos = excluded.arquivos, fixado = excluded.fixado, atualizado_em = excluded.atualizado_em, copiado_em = now();

  foreach s in array p_secoes loop
    select count(*) into n from central_itens where secao = s;
    insert into central_secoes (secao, copiado_em, mensagens) values (s, now(), n)
      on conflict (secao) do update set copiado_em = now(), mensagens = excluded.mensagens;
  end loop;
  return json_build_object('ok', true, 'mensagens', jsonb_array_length(p_itens));
end $$;

revoke all on function public.central_conteudo(uuid) from public;
revoke all on function public.central_sincronizar(text, text[], jsonb) from public;
grant execute on function public.central_conteudo(uuid) to anon, authenticated;
grant execute on function public.central_sincronizar(text, text[], jsonb) to anon, authenticated;

-- =====================================================================
-- TOKEN DO BOT (uma vez): o mesmo valor vai no segredo CENTRAL_PLATAFORMA_TOKEN do Worker.
-- Aqui entra só o HASH (sha256 em hexadecimal), nunca o token:
--
--   insert into public.central_config (id, token_hash) values (1, '<HASH>')
--     on conflict (id) do update set token_hash = excluded.token_hash;
-- =====================================================================
