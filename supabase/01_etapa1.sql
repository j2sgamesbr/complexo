-- =====================================================================
-- PLATAFORMA BPE · COMPLEXO — ETAPA 1
-- Perfis e permissões, áreas (Cursos, Academy), catálogo de cursos,
-- agenda de turmas, inscrições públicas, anúncios e lembretes no Discord.
--
-- COMO USAR: Supabase → SQL Editor → New query → cole este arquivo → Run.
-- Pode rodar de novo sem perder dados (só cria o que falta e atualiza funções).
-- =====================================================================

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- ---------------------------------------------------------------- tabelas

create table if not exists public.perfis (
  id            uuid primary key references auth.users(id) on delete cascade,
  usuario       text not null unique,
  nome          text not null,
  patente       text not null default '',
  passaporte    text not null default '',
  discord_id    text,
  coordenador   boolean not null default false,          -- COORDENAÇÃO GERAL
  status        text not null default 'PENDENTE' check (status in ('PENDENTE','ATIVO','BLOQUEADO')),
  criado_em     timestamptz not null default now(),
  ultimo_acesso timestamptz
);

create table if not exists public.areas (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null unique,
  descricao text not null default '',
  cor       text not null default '#b87a0a',
  ordem     int  not null default 0,
  criado_em timestamptz not null default now()
);

-- Webhook e cargo do Discord ficam separados: só coordenação e supervisores da área leem.
create table if not exists public.areas_discord (
  area_id      uuid primary key references public.areas(id) on delete cascade,
  webhook_url  text check (webhook_url is null or webhook_url ~ '^https://(discord|discordapp)\.com/api/webhooks/'),
  cargo_id     text check (cargo_id is null or cargo_id ~ '^[0-9]{17,20}$'),
  atualizado_em timestamptz not null default now()
);

-- SUPERVISÃO, instrutores e estagiários de cada área
create table if not exists public.membros (
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  area_id   uuid not null references public.areas(id) on delete cascade,
  funcao    text not null check (funcao in ('SUPERVISOR','INSTRUTOR','ESTAGIARIO')),
  primary key (perfil_id, area_id)
);

create table if not exists public.cursos (
  id           uuid primary key default gen_random_uuid(),
  area_id      uuid not null references public.areas(id) on delete restrict,
  nome         text not null,
  sigla        text not null default '',
  descricao    text not null default '',
  duracao_min  int  not null default 60 check (duracao_min between 10 and 600),
  vagas_padrao int  not null default 10 check (vagas_padrao between 1 and 200),
  cor          text not null default '#2a5aa8',
  ativo        boolean not null default true,
  criado_em    timestamptz not null default now(),
  unique (area_id, nome)
);

create table if not exists public.modelos_anuncio (
  id            uuid primary key default gen_random_uuid(),
  area_id       uuid references public.areas(id) on delete cascade,   -- vazio = vale para todas as áreas
  curso_id      uuid references public.cursos(id) on delete cascade,  -- preenchido = específico do curso
  nome          text not null,
  conteudo      text not null check (char_length(conteudo) <= 2000),
  padrao        boolean not null default false,
  atualizado_por uuid references public.perfis(id) on delete set null,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.turmas (
  id            uuid primary key default gen_random_uuid(),
  curso_id      uuid not null references public.cursos(id) on delete restrict,
  inicio        timestamptz not null,
  fim           timestamptz not null,
  instrutor_id  uuid not null references public.perfis(id) on delete restrict,
  auxiliar_id   uuid references public.perfis(id) on delete set null,
  local         text not null default '',
  vagas         int  not null default 10 check (vagas between 1 and 200),
  status        text not null default 'AGENDADA' check (status in ('AGENDADA','EM_ANDAMENTO','CONCLUIDA','CANCELADA')),
  token         uuid not null unique default gen_random_uuid(),   -- vai no link de inscrição
  observacoes   text not null default '',
  anuncio       text not null default '',
  anunciado_em  timestamptz,
  lembrete30_em timestamptz,
  lembrete10_em timestamptz,
  criado_por    uuid references public.perfis(id) on delete set null,
  criado_em     timestamptz not null default now(),
  check (fim > inicio)
);
create index if not exists turmas_inicio_idx on public.turmas (inicio);

create table if not exists public.inscricoes (
  id         uuid primary key default gen_random_uuid(),
  turma_id   uuid not null references public.turmas(id) on delete cascade,
  passaporte text not null,
  nome       text not null,
  patente    text not null,
  discord_id text,
  confirmado boolean not null default true,
  criado_em  timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (turma_id, passaporte)
);

create table if not exists public.registro (
  id      bigint generated always as identity primary key,
  quando  timestamptz not null default now(),
  quem    uuid,
  acao    text not null,
  detalhe jsonb not null default '{}'
);

-- ---------------------------------------------------- funções de permissão

create or replace function public.eu_ativo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and status = 'ATIVO');
$$;

create or replace function public.eu_coord() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and status = 'ATIVO' and coordenador);
$$;

create or replace function public.minha_funcao(a uuid) returns text
language sql stable security definer set search_path = public as $$
  select m.funcao from membros m join perfis p on p.id = m.perfil_id
   where m.perfil_id = auth.uid() and m.area_id = a and p.status = 'ATIVO';
$$;

create or replace function public.sou_supervisor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membros m join perfis p on p.id = m.perfil_id
                  where m.perfil_id = auth.uid() and m.funcao = 'SUPERVISOR' and p.status = 'ATIVO');
$$;

create or replace function public.posso_gerir_area(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord() or coalesce(public.minha_funcao(a) = 'SUPERVISOR', false);
$$;

create or replace function public.posso_programar(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eu_coord() or coalesce(public.minha_funcao(a) in ('SUPERVISOR','INSTRUTOR'), false);
$$;

create or replace function public.area_do_curso(c uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select area_id from cursos where id = c;
$$;

create or replace function public.area_da_turma(t uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select c.area_id from turmas tu join cursos c on c.id = tu.curso_id where tu.id = t;
$$;

-- ------------------------------------------------ novo usuário → perfil

create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  primeiro boolean := not exists (select 1 from perfis where coordenador);
begin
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

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.novo_usuario();

-- Só a coordenação muda "coordenador"; coordenação e supervisores mudam o status.
create or replace function public.protege_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.eu_coord() then
    new.coordenador := old.coordenador;
    if not public.sou_supervisor() or old.coordenador then new.status := old.status; end if;
  end if;
  new.id := old.id;
  new.usuario := old.usuario;
  if new.discord_id is not null and new.discord_id !~ '^[0-9]{17,20}$' then new.discord_id := old.discord_id; end if;
  return new;
end $$;
drop trigger if exists protege_perfil on public.perfis;
create trigger protege_perfil before update on public.perfis
  for each row execute function public.protege_perfil();

create or replace function public.usuario_disponivel(p_usuario text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from perfis where usuario = lower(trim(p_usuario)));
$$;

-- ------------------------------------------------------------------- RLS

alter table public.perfis          enable row level security;
alter table public.areas           enable row level security;
alter table public.areas_discord   enable row level security;
alter table public.membros         enable row level security;
alter table public.cursos          enable row level security;
alter table public.modelos_anuncio enable row level security;
alter table public.turmas          enable row level security;
alter table public.inscricoes      enable row level security;
alter table public.registro        enable row level security;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public'
           and tablename in ('perfis','areas','areas_discord','membros','cursos','modelos_anuncio','turmas','inscricoes','registro')
  loop execute format('drop policy %I on public.%I', r.policyname, r.tablename); end loop;
end $$;

-- perfis
create policy perfis_ler on public.perfis for select to authenticated
  using (id = auth.uid() or public.eu_ativo());
create policy perfis_editar on public.perfis for update to authenticated
  using (id = auth.uid() or public.eu_coord() or public.sou_supervisor());

-- áreas
create policy areas_ler on public.areas for select to authenticated using (public.eu_ativo());
create policy areas_gerir on public.areas for all to authenticated using (public.eu_coord()) with check (public.eu_coord());

create policy discord_ler on public.areas_discord for select to authenticated using (public.posso_gerir_area(area_id));
create policy discord_gerir on public.areas_discord for all to authenticated
  using (public.posso_gerir_area(area_id)) with check (public.posso_gerir_area(area_id));

-- membros: supervisores incluem/retiram instrutores e estagiários da própria área
create policy membros_ler on public.membros for select to authenticated using (public.eu_ativo());
create policy membros_incluir on public.membros for insert to authenticated
  with check (public.eu_coord() or (public.minha_funcao(area_id) = 'SUPERVISOR' and funcao <> 'SUPERVISOR'));
create policy membros_alterar on public.membros for update to authenticated
  using (public.eu_coord() or (public.minha_funcao(area_id) = 'SUPERVISOR' and funcao <> 'SUPERVISOR'))
  with check (public.eu_coord() or (public.minha_funcao(area_id) = 'SUPERVISOR' and funcao <> 'SUPERVISOR'));
create policy membros_retirar on public.membros for delete to authenticated
  using (public.eu_coord() or (public.minha_funcao(area_id) = 'SUPERVISOR' and funcao <> 'SUPERVISOR'));

-- cursos
create policy cursos_ler on public.cursos for select to authenticated using (public.eu_ativo());
create policy cursos_gerir on public.cursos for all to authenticated
  using (public.posso_gerir_area(area_id)) with check (public.posso_gerir_area(area_id));

-- modelos de anúncio
create policy modelos_ler on public.modelos_anuncio for select to authenticated using (public.eu_ativo());
create policy modelos_gerir on public.modelos_anuncio for all to authenticated
  using (public.eu_coord()
         or (area_id is not null and public.posso_gerir_area(area_id))
         or (curso_id is not null and public.posso_gerir_area(public.area_do_curso(curso_id))))
  with check (public.eu_coord()
         or (area_id is not null and public.posso_gerir_area(area_id))
         or (curso_id is not null and public.posso_gerir_area(public.area_do_curso(curso_id))));

-- turmas: todos da equipe veem a agenda; instrutor programa só para si; supervisor para qualquer um
create policy turmas_ler on public.turmas for select to authenticated using (public.eu_ativo());
create policy turmas_criar on public.turmas for insert to authenticated
  with check (public.posso_gerir_area(public.area_do_curso(curso_id))
              or (public.posso_programar(public.area_do_curso(curso_id)) and instrutor_id = auth.uid()));
create policy turmas_alterar on public.turmas for update to authenticated
  using (public.posso_gerir_area(public.area_do_curso(curso_id)) or instrutor_id = auth.uid() or criado_por = auth.uid())
  with check (public.posso_gerir_area(public.area_do_curso(curso_id))
              or (public.posso_programar(public.area_do_curso(curso_id)) and instrutor_id = auth.uid()));
create policy turmas_excluir on public.turmas for delete to authenticated
  using (public.posso_gerir_area(public.area_do_curso(curso_id)));

-- inscrições: entram só pela função pública inscrever(); a equipe vê e ajusta
create policy inscricoes_ler on public.inscricoes for select to authenticated using (public.eu_ativo());
create policy inscricoes_ajustar on public.inscricoes for update to authenticated
  using (public.posso_gerir_area(public.area_da_turma(turma_id))
         or exists (select 1 from turmas t where t.id = turma_id and auth.uid() in (t.instrutor_id, t.auxiliar_id)));
create policy inscricoes_excluir on public.inscricoes for delete to authenticated
  using (public.posso_gerir_area(public.area_da_turma(turma_id))
         or exists (select 1 from turmas t where t.id = turma_id and t.instrutor_id = auth.uid()));

create policy registro_ler on public.registro for select to authenticated using (public.eu_coord());

-- ------------------------------------------- página pública de inscrição

create or replace function public.turma_publica(p_token uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'curso', c.nome, 'area', a.nome, 'descricao', c.descricao,
    'inicio', t.inicio, 'fim', t.fim, 'local', t.local, 'vagas', t.vagas, 'status', t.status,
    'instrutor', trim(p.patente || ' ' || p.nome),
    'confirmados', (select count(*) from inscricoes i where i.turma_id = t.id and i.confirmado))
  from turmas t join cursos c on c.id = t.curso_id join areas a on a.id = c.area_id
  join perfis p on p.id = t.instrutor_id
  where t.token = p_token;
$$;

create or replace function public.inscrever(
  p_token uuid, p_passaporte text, p_nome text, p_patente text, p_discord text, p_confirmado boolean
) returns json
language plpgsql security definer set search_path = public as $$
declare
  t turmas;
  pass text := upper(trim(coalesce(p_passaporte, '')));
  nm   text := trim(coalesce(p_nome, ''));
  pt   text := trim(coalesce(p_patente, ''));
  dc   text := nullif(regexp_replace(coalesce(p_discord, ''), '[^0-9]', '', 'g'), '');
  ja   inscricoes;
  ocupadas int;
begin
  select * into t from turmas where token = p_token;
  if not found then raise exception 'Link de inscrição inválido.'; end if;
  if t.status = 'CANCELADA' then raise exception 'Esta turma foi cancelada.'; end if;
  if t.status <> 'AGENDADA' or t.inicio < now() then raise exception 'As inscrições desta turma estão encerradas.'; end if;
  if pass !~ '^[0-9A-Z-]{1,12}$' then raise exception 'Passaporte inválido: use só números e letras.'; end if;
  if char_length(nm) < 2 or char_length(nm) > 60 then raise exception 'Informe seu nome no jogo.'; end if;
  if char_length(pt) < 2 or char_length(pt) > 30 then raise exception 'Selecione sua patente.'; end if;
  if dc is not null and dc !~ '^[0-9]{17,20}$' then raise exception 'ID do Discord inválido: são 17 a 20 números.'; end if;

  select * into ja from inscricoes where turma_id = t.id and passaporte = pass;
  if coalesce(p_confirmado, true) and not coalesce(ja.confirmado, false) then
    select count(*) into ocupadas from inscricoes where turma_id = t.id and confirmado;
    if ocupadas >= t.vagas then raise exception 'As vagas desta turma estão esgotadas.'; end if;
  end if;

  insert into inscricoes (turma_id, passaporte, nome, patente, discord_id, confirmado)
  values (t.id, pass, nm, pt, dc, coalesce(p_confirmado, true))
  on conflict (turma_id, passaporte) do update
    set nome = excluded.nome, patente = excluded.patente,
        discord_id = coalesce(excluded.discord_id, inscricoes.discord_id),
        confirmado = excluded.confirmado, atualizado_em = now();

  return public.turma_publica(p_token);
end $$;

revoke all on function public.turma_publica(uuid) from public;
revoke all on function public.inscrever(uuid, text, text, text, text, boolean) from public;
grant execute on function public.turma_publica(uuid) to anon, authenticated;
grant execute on function public.inscrever(uuid, text, text, text, text, boolean) to anon, authenticated;
grant execute on function public.usuario_disponivel(text) to anon, authenticated;

-- ----------------------------------------------------------------- Discord

-- Posta no canal da área da turma. O webhook nunca sai do banco.
create or replace function public.postar_discord(p_turma uuid, p_conteudo text, p_tipo text default 'ANUNCIO')
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  a uuid := public.area_da_turma(p_turma);
  hook text;
  t turmas;
begin
  select * into t from turmas where id = p_turma;
  if not found then raise exception 'Turma não encontrada.'; end if;
  if not (public.posso_programar(a) or auth.uid() = t.instrutor_id or auth.uid() is not distinct from t.auxiliar_id and t.auxiliar_id is not null) then
    raise exception 'Você não tem permissão para postar nesta área.';
  end if;
  if char_length(coalesce(p_conteudo, '')) = 0 then raise exception 'A mensagem está vazia.'; end if;
  if char_length(p_conteudo) > 2000 then raise exception 'O Discord aceita até 2000 caracteres (a mensagem tem %).', char_length(p_conteudo); end if;
  select webhook_url into hook from areas_discord where area_id = a;
  if hook is null then raise exception 'O webhook do Discord desta área ainda não foi configurado (Configurações → Áreas).'; end if;

  perform net.http_post(
    url := hook,
    body := jsonb_build_object('content', p_conteudo,
                               'allowed_mentions', jsonb_build_object('parse', jsonb_build_array('roles','users','everyone'))),
    headers := '{"Content-Type":"application/json"}'::jsonb);

  if p_tipo = 'ANUNCIO' then update turmas set anuncio = p_conteudo, anunciado_em = now() where id = p_turma; end if;
  insert into registro (quem, acao, detalhe) values (auth.uid(), 'DISCORD_' || p_tipo, jsonb_build_object('turma', p_turma));
  return json_build_object('ok', true);
end $$;
revoke all on function public.postar_discord(uuid, text, text) from public, anon;
grant execute on function public.postar_discord(uuid, text, text) to authenticated;

-- Botão "Enviar teste" da tela de configurações
create or replace function public.testar_webhook(p_area uuid) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare hook text;
begin
  if not public.posso_gerir_area(p_area) then raise exception 'Você não tem permissão nesta área.'; end if;
  select webhook_url into hook from areas_discord where area_id = p_area;
  if hook is null then raise exception 'Salve o webhook antes de testar.'; end if;
  perform net.http_post(url := hook,
    body := jsonb_build_object('content', '✅ Webhook da Plataforma BPE configurado. Os anúncios e lembretes desta área chegam neste canal.'),
    headers := '{"Content-Type":"application/json"}'::jsonb);
  return json_build_object('ok', true);
end $$;
revoke all on function public.testar_webhook(uuid) from public, anon;
grant execute on function public.testar_webhook(uuid) to authenticated;

-- Lembretes 30 e 10 minutos antes, marcando no canal cada inscrito que informou o ID do Discord.
create or replace function public.enviar_lembretes() returns int
language plpgsql security definer set search_path = public, extensions as $$
declare
  t record; ids text[]; men text; msg text; quando text; enviados int := 0;
  qual text;
begin
  for t in
    select tu.id, tu.inicio, tu.local, tu.lembrete30_em, tu.lembrete10_em, c.nome curso, d.webhook_url, d.cargo_id
      from turmas tu join cursos c on c.id = tu.curso_id
      join areas_discord d on d.area_id = c.area_id
     where tu.status = 'AGENDADA' and d.webhook_url is not null
       and tu.inicio > now() and tu.inicio <= now() + interval '31 minutes'
       and (tu.lembrete30_em is null or (tu.lembrete10_em is null and tu.inicio <= now() + interval '11 minutes'))
  loop
    qual := case when t.inicio <= now() + interval '11 minutes' then '10' else '30' end;
    if qual = '30' and t.lembrete30_em is not null then continue; end if;

    ids := array(select distinct i.discord_id from inscricoes i
                  where i.turma_id = t.id and i.confirmado and i.discord_id ~ '^[0-9]{17,20}$' limit 80);
    men := array_to_string(array(select '<@' || x || '>' from unnest(ids) x), ' ');
    quando := extract(epoch from t.inicio)::bigint::text;
    msg := format(E'⏰ **Lembrete — %s** começa <t:%s:R> (<t:%s:t>)\n📍 **Local:** %s%s%s',
                  t.curso, quando, quando, coalesce(nullif(t.local, ''), 'a definir'),
                  case when t.cargo_id is not null then E'\n<@&' || t.cargo_id || '>' else '' end,
                  case when men <> '' then E'\n' || men else '' end);

    perform net.http_post(
      url := t.webhook_url,
      body := jsonb_build_object('content', left(msg, 2000),
                'allowed_mentions', jsonb_build_object('users', to_jsonb(ids),
                    'roles', case when t.cargo_id is not null then jsonb_build_array(t.cargo_id) else '[]'::jsonb end)),
      headers := '{"Content-Type":"application/json"}'::jsonb);

    if qual = '10' then
      update turmas set lembrete10_em = now(), lembrete30_em = coalesce(lembrete30_em, now()) where id = t.id;
    else
      update turmas set lembrete30_em = now() where id = t.id;
    end if;
    enviados := enviados + 1;
  end loop;
  return enviados;
end $$;
revoke all on function public.enviar_lembretes() from public, anon, authenticated;

-- roda a cada minuto
do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'bpe-lembretes';
  perform cron.schedule('bpe-lembretes', '* * * * *', 'select public.enviar_lembretes()');
end $$;

-- lista de inscritos em tempo real no painel
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'inscricoes') then
    alter publication supabase_realtime add table public.inscricoes;
  end if;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'turmas') then
    alter publication supabase_realtime add table public.turmas;
  end if;
end $$;

-- ------------------------------------------------------------ dados iniciais

insert into public.areas (nome, descricao, cor, ordem) values
  ('Cursos',  'Especializações do BPE: Acompanhamento, Modulação e Mapeamento e outros.', '#b87a0a', 1),
  ('Academy', 'Formação conduzida pela equipe da Academy.', '#2a5aa8', 2)
on conflict (nome) do nothing;

insert into public.cursos (area_id, nome, sigla, descricao, duracao_min, vagas_padrao, cor)
select a.id, v.nome, v.sigla, v.descricao, v.duracao, v.vagas, v.cor
  from public.areas a,
       (values ('Curso de Acompanhamento', 'ACOMP', 'Procedimentos de acompanhamento (10-80) do BPE.', 60, 10, '#b87a0a'),
               ('Modulação e Mapeamento', 'MODMAP', 'Como modular no rádio: acompanhamento, troca de veículo, crise, códigos 10, códigos de patrulha e referências de localização.', 60, 10, '#2a5aa8'))
       as v(nome, sigla, descricao, duracao, vagas, cor)
 where a.nome = 'Cursos'
on conflict (area_id, nome) do nothing;

insert into public.modelos_anuncio (area_id, curso_id, nome, conteudo, padrao)
select null, null, 'Anúncio padrão de curso', E'# 📢 {curso}\n**{area} · Batalhão de Polícia Estadual**\n\n🗓️ **Data:** {data_discord}\n⏰ **Começa:** {relativo}\n👮 **Instrutor:** {instrutor}\n📍 **Local:** {local}\n🎟️ **Vagas:** {vagas}\n\n{descricao}\n\n✅ **Confirme sua presença:** {link}\n-# Informe seu ID do Discord na inscrição para ser marcado nos lembretes de 30 e 10 minutos antes.', true
where not exists (select 1 from public.modelos_anuncio);
