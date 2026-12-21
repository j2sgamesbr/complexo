-- =====================================================================
-- PLATAFORMA BPE · EVENTOS (ex.: patrulha em Bahamas com premiação)
-- Rode DEPOIS do 05_perfis_permissao.sql (e rode o 99_permissoes.sql em seguida).
-- Pode rodar de novo sem problema.
--
-- Quem participa NÃO precisa de conta na plataforma nem do Discord do BPE:
-- entra com o mesmo cadastro do Gerador de R.O. (passaporte + senha) e registra
-- cada R.O. pelo número gerado no tablet. Cada registro começa PENDENTE e só conta
-- no ranking depois que alguém da equipe com permissão confere e VALIDA.
--
-- Separado do Gerador de R.O.: registrar no evento não conta como uso do gerador,
-- e usar o gerador não registra nada no evento.
-- =====================================================================

-- ------------------------------------------------- permissões novas
-- (o 05 e o 11 têm a mesma lista; mantenha os três iguais)
create or replace function public.catalogo_permissoes() returns text[]
language sql immutable as $$
  select array[
    'agenda.ver', 'turmas.programar', 'turmas.gerir_area', 'aula.conduzir', 'anuncios.postar',
    'conteudo.ver', 'cursos.editar', 'anuncios.gerir', 'relatorios.area', 'equipe.gerir', 'equipe.aprovar',
    'ro.ver', 'ro.gerir',
    'eventos.validar',     -- ver os registros dos eventos e validar ou recusar
    'eventos.gerir',       -- criar, editar, ativar e encerrar eventos (inclui validar)
    'pessoas.ver', 'pessoas.gerir', 'central.gerir' -- 11_pessoas.sql
  ]::text[];
$$;

-- ------------------------------------------------------------ tabelas
create table if not exists public.eventos (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null check (char_length(nome) between 3 and 80),
  descricao       text not null default '' check (char_length(descricao) <= 4000),  -- regras
  premiacao       text not null default '' check (char_length(premiacao) <= 1000),
  regiao          text not null default 'Bahamas' check (char_length(regiao) between 2 and 40),
  inicio          timestamptz not null,
  fim             timestamptz not null,
  prazo_horas     int  not null default 24 check (prazo_horas between 0 and 168),   -- registro aceito até X horas depois do fim
  criterio        text not null default 'DETIDOS' check (criterio in ('DETIDOS','ROS')),
  ranking_publico boolean not null default true,
  status          text not null default 'RASCUNHO' check (status in ('RASCUNHO','ATIVO','ENCERRADO')),
  criado_por      uuid references public.perfis(id) on delete set null,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  check (fim > inicio)
);

create table if not exists public.evento_registros (
  id            uuid primary key default gen_random_uuid(),
  evento_id     uuid not null references public.eventos(id) on delete cascade,
  usuario_id    uuid references public.ro_usuarios(id) on delete set null,
  -- retrato de quem registrou (o cadastro do gerador pode mudar ou ser excluído depois)
  passaporte    text not null,
  nome          text not null,
  patente       text not null,
  numero_ro     text not null check (numero_ro ~ '^[0-9A-Z-]{1,20}$'),
  quando        timestamptz not null,                                   -- data e hora da ocorrência
  local         text not null check (char_length(local) between 2 and 80),
  detidos       int  not null check (detidos between 1 and 30),
  link_fotos    text not null default '' check (link_fotos = '' or link_fotos ~ '^https://'),
  observacao    text not null default '' check (char_length(observacao) <= 500),
  status        text not null default 'PENDENTE' check (status in ('PENDENTE','VALIDADO','RECUSADO')),
  motivo        text not null default '' check (char_length(motivo) <= 300),
  conferido_por uuid references public.perfis(id) on delete set null,
  conferido_em  timestamptz,
  criado_em     timestamptz not null default now(),
  unique (evento_id, numero_ro)                                         -- o mesmo R.O. não conta duas vezes
);
create index if not exists evento_registros_evento_idx on public.evento_registros (evento_id, status);
create index if not exists evento_registros_usuario_idx on public.evento_registros (usuario_id);

-- --------------------------------------------------------------- RLS
alter table public.eventos          enable row level security;
alter table public.evento_registros enable row level security;
drop policy if exists eventos_ler on public.eventos;
drop policy if exists eventos_criar on public.eventos;
drop policy if exists eventos_alterar on public.eventos;
drop policy if exists eventos_excluir on public.eventos;
drop policy if exists ev_reg_ler on public.evento_registros;
drop policy if exists ev_reg_conferir on public.evento_registros;
drop policy if exists ev_reg_excluir on public.evento_registros;
create policy eventos_ler on public.eventos for select to authenticated
  using (public.tenho_algum('eventos.validar') or public.tenho_algum('eventos.gerir'));
create policy eventos_criar on public.eventos for insert to authenticated with check (public.tenho_algum('eventos.gerir'));
create policy eventos_alterar on public.eventos for update to authenticated
  using (public.tenho_algum('eventos.gerir')) with check (public.tenho_algum('eventos.gerir'));
create policy eventos_excluir on public.eventos for delete to authenticated using (public.tenho_algum('eventos.gerir'));
create policy ev_reg_ler on public.evento_registros for select to authenticated
  using (public.tenho_algum('eventos.validar') or public.tenho_algum('eventos.gerir'));
create policy ev_reg_conferir on public.evento_registros for update to authenticated
  using (public.tenho_algum('eventos.validar') or public.tenho_algum('eventos.gerir'))
  with check (public.tenho_algum('eventos.validar') or public.tenho_algum('eventos.gerir'));
create policy ev_reg_excluir on public.evento_registros for delete to authenticated using (public.tenho_algum('eventos.gerir'));

-- quem confere só muda a situação e o motivo; o resto do registro é do policial
revoke all on public.eventos, public.evento_registros from anon;
create or replace function public.protege_registro() returns trigger language plpgsql as $$
declare st text := new.status; mo text := left(coalesce(new.motivo, ''), 300);
begin
  if current_user in ('anon', 'authenticated') then
    new := old;
    new.status := st;
    new.motivo := case when st = 'RECUSADO' then mo else '' end;
    new.conferido_por := case when st = 'PENDENTE' then null else auth.uid() end;
    new.conferido_em  := case when st = 'PENDENTE' then null else now() end;
  end if;
  return new;
end $$;
drop trigger if exists protege_registro on public.evento_registros;
create trigger protege_registro before update on public.evento_registros for each row execute function public.protege_registro();

create or replace function public.protege_evento() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.criado_por := auth.uid(); new.criado_em := now();
  else new.criado_por := old.criado_por; new.criado_em := old.criado_em; end if;
  new.atualizado_em := now();
  return new;
end $$;
drop trigger if exists protege_evento on public.eventos;
create trigger protege_evento before insert or update on public.eventos for each row execute function public.protege_evento();

-- ------------------------------------------- funções para quem participa
-- valida a chave do cadastro do Gerador de R.O. SEM registrar uso do gerador
create or replace function public.ev_usuario(p_chave uuid) returns ro_usuarios
language plpgsql stable security definer set search_path = public as $$
declare u ro_usuarios;
begin
  select * into u from ro_usuarios where chave = p_chave;
  if not found then raise exception 'Sua sessão expirou. Entre de novo com seu passaporte e senha.'; end if;
  if u.status = 'BLOQUEADO' then raise exception 'Seu acesso está bloqueado. Fale com a Coordenação do BPE.'; end if;
  return u;
end $$;

-- ranking de um evento (só registros validados)
drop function if exists public.ev_ranking(uuid);
create or replace function public.ev_ranking(p_evento uuid, p_passaporte text default null) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x order by x.pos), '[]'::json) from (
    select row_number() over (order by case when e.criterio = 'ROS' then count(*) else sum(r.detidos) end desc,
                                       case when e.criterio = 'ROS' then sum(r.detidos) else count(*) end desc,
                                       max(r.criado_em) asc) as pos,
           (array_agg(r.patente order by r.criado_em desc))[1] as patente, (array_agg(r.nome order by r.criado_em desc))[1] as nome,
           sum(r.detidos)::int as detidos, count(*)::int as ros, (r.passaporte = p_passaporte) as eu
      from evento_registros r join eventos e on e.id = r.evento_id
     where r.evento_id = p_evento and r.status = 'VALIDADO'
     group by r.passaporte, e.criterio
  ) x;
$$;

-- eventos em andamento, sem login (para a página inicial avisar que há evento)
create or replace function public.ev_publicos() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', id, 'nome', nome, 'regiao', regiao, 'inicio', inicio, 'fim', fim) order by fim), '[]'::json)
    from eventos where status = 'ATIVO' and fim + make_interval(hours => prazo_horas) > now();
$$;

-- painel de quem participa: eventos ativos e encerrados há até 30 dias, meus registros e ranking
create or replace function public.ev_painel(p_chave uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare u ro_usuarios := public.ev_usuario(p_chave);
begin
  return json_build_object(
    'eu', json_build_object('nome', u.nome, 'patente', u.patente, 'passaporte', u.passaporte),
    'eventos', coalesce((select json_agg(json_build_object(
        'id', e.id, 'nome', e.nome, 'descricao', e.descricao, 'premiacao', e.premiacao, 'regiao', e.regiao,
        'inicio', e.inicio, 'fim', e.fim, 'prazo_horas', e.prazo_horas, 'criterio', e.criterio, 'status', e.status,
        'ranking_publico', e.ranking_publico,
        'aberto', e.status = 'ATIVO' and now() >= e.inicio and now() <= e.fim + make_interval(hours => e.prazo_horas),
        'meus', coalesce((select json_agg(json_build_object('id', r.id, 'numero_ro', r.numero_ro, 'quando', r.quando, 'local', r.local,
                  'detidos', r.detidos, 'link_fotos', r.link_fotos, 'observacao', r.observacao, 'status', r.status, 'motivo', r.motivo,
                  'criado_em', r.criado_em) order by r.quando desc)
                from evento_registros r where r.evento_id = e.id and r.passaporte = u.passaporte), '[]'::json),
        'ranking', case when e.ranking_publico then public.ev_ranking(e.id, u.passaporte) else null end
      ) order by (e.status = 'ATIVO') desc, e.fim desc)
      from eventos e
     where e.status = 'ATIVO' or (e.status = 'ENCERRADO' and e.fim > now() - interval '30 days')), '[]'::json));
end $$;

create or replace function public.ev_registrar(p_chave uuid, p_evento uuid, p_numero text, p_quando timestamptz,
                                               p_local text, p_detidos int, p_link text, p_obs text) returns json
language plpgsql security definer set search_path = public as $$
declare
  u   ro_usuarios := public.ev_usuario(p_chave);
  e   eventos;
  num text := upper(regexp_replace(coalesce(p_numero, ''), '[\s#º°]', '', 'g'));
  lk  text := trim(coalesce(p_link, ''));
  r   evento_registros;
begin
  select * into e from eventos where id = p_evento;
  if not found or e.status <> 'ATIVO' then raise exception 'Este evento não está recebendo registros.'; end if;
  if now() < e.inicio then raise exception 'O evento ainda não começou.'; end if;
  if now() > e.fim + make_interval(hours => e.prazo_horas) then raise exception 'O prazo para registrar neste evento acabou.'; end if;
  if num !~ '^[0-9A-Z-]{1,20}$' then raise exception 'Número do R.O. inválido: use o número que o tablet gerou.'; end if;
  if p_quando is null or p_quando < e.inicio or p_quando > e.fim then
    raise exception 'A ocorrência precisa ter acontecido durante o evento (% a %).',
      to_char(e.inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'), to_char(e.fim at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'); end if;
  if p_quando > now() + interval '10 minutes' then raise exception 'A data da ocorrência está no futuro.'; end if;
  if char_length(trim(coalesce(p_local, ''))) < 2 then raise exception 'Informe o local da ocorrência.'; end if;
  if p_detidos is null or p_detidos < 1 or p_detidos > 30 then raise exception 'Informe quantos detidos (de 1 a 30).'; end if;
  if lk <> '' and lk !~ '^https://' then raise exception 'O link das fotos precisa começar com https://'; end if;
  if exists (select 1 from evento_registros where passaporte = u.passaporte and criado_em > now() - interval '10 seconds') then
    raise exception 'Aguarde alguns segundos antes de registrar outro R.O.'; end if;
  if exists (select 1 from evento_registros where evento_id = e.id and numero_ro = num) then
    raise exception 'O R.O. % já foi registrado neste evento. Se foi engano de outra pessoa, fale com a Coordenação.', num; end if;
  insert into evento_registros (evento_id, usuario_id, passaporte, nome, patente, numero_ro, quando, local, detidos, link_fotos, observacao)
  values (e.id, u.id, u.passaporte, u.nome, u.patente, num, p_quando, left(trim(p_local), 80), p_detidos, left(lk, 500), left(trim(coalesce(p_obs, '')), 500))
  returning * into r;
  return json_build_object('id', r.id, 'numero_ro', r.numero_ro);
end $$;

-- o próprio policial pode apagar um registro enquanto ainda não foi conferido (ex.: digitou o número errado)
create or replace function public.ev_excluir(p_chave uuid, p_registro uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare u ro_usuarios := public.ev_usuario(p_chave);
begin
  delete from evento_registros where id = p_registro and passaporte = u.passaporte and status = 'PENDENTE';
  if not found then raise exception 'Só dá para apagar registros seus que ainda estão pendentes.'; end if;
  return true;
end $$;

revoke all on function public.ev_usuario(uuid) from public, anon, authenticated;
revoke all on function public.ev_ranking(uuid, text) from public, anon, authenticated;
revoke all on function public.ev_publicos() from public;
revoke all on function public.ev_painel(uuid) from public;
revoke all on function public.ev_registrar(uuid, uuid, text, timestamptz, text, int, text, text) from public;
revoke all on function public.ev_excluir(uuid, uuid) from public;
grant execute on function public.ev_publicos() to anon, authenticated;
grant execute on function public.ev_painel(uuid) to anon, authenticated;
grant execute on function public.ev_registrar(uuid, uuid, text, timestamptz, text, int, text, text) to anon, authenticated;
grant execute on function public.ev_excluir(uuid, uuid) to anon, authenticated;
