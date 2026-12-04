-- =====================================================================
-- PLATAFORMA BPE · GERADOR DE R.O. com pré-cadastro
-- Rode DEPOIS do 02_etapa2_aula.sql. Pode rodar de novo sem problema.
-- Quem usa o gerador não precisa de conta: informa patente, nome e passaporte
-- uma vez, e cada acesso e cada relatório copiado ficam registrados para controle.
-- Um passaporte já cadastrado só entra em outro aparelho se a Coordenação liberar
-- ("Liberar novo aparelho" no painel): assim ninguém usa o gerador em nome de outro.
-- =====================================================================

create table if not exists public.ro_usuarios (
  id            uuid primary key default gen_random_uuid(),
  chave         uuid not null unique default gen_random_uuid(),
  passaporte    text not null unique,
  nome          text not null,
  patente       text not null,
  status        text not null default 'ATIVO' check (status in ('ATIVO','BLOQUEADO')),
  criado_em     timestamptz not null default now(),
  ultimo_acesso timestamptz,
  acessos       int not null default 0,
  copias        int not null default 0
);

create table if not exists public.ro_usos (
  id         bigint generated always as identity primary key,
  usuario_id uuid not null references public.ro_usuarios(id) on delete cascade,
  quando     timestamptz not null default now(),
  tipo       text not null check (tipo in ('ACESSO','RELATORIO','MENSAGEM')),
  detalhe    text not null default ''
);
alter table public.ro_usuarios add column if not exists reentrada_liberada boolean not null default false;

create index if not exists ro_usos_quando_idx on public.ro_usos (quando desc);

alter table public.ro_usuarios enable row level security;
alter table public.ro_usos     enable row level security;
drop policy if exists ro_usuarios_ler on public.ro_usuarios;
drop policy if exists ro_usuarios_gerir on public.ro_usuarios;
drop policy if exists ro_usos_ler on public.ro_usos;
-- coordenação e supervisores acompanham; só a coordenação bloqueia
create policy ro_usuarios_ler on public.ro_usuarios for select to authenticated using (public.eu_coord() or public.sou_supervisor());
create policy ro_usuarios_gerir on public.ro_usuarios for update to authenticated using (public.eu_coord()) with check (public.eu_coord());
create policy ro_usos_ler on public.ro_usos for select to authenticated using (public.eu_coord() or public.sou_supervisor());

-- a chave não aparece para a equipe nem pode ser trocada
revoke all on public.ro_usuarios from anon, authenticated;
grant select (id, passaporte, nome, patente, status, criado_em, ultimo_acesso, acessos, copias, reentrada_liberada) on public.ro_usuarios to authenticated;
grant update (status, reentrada_liberada) on public.ro_usuarios to authenticated;
revoke all on public.ro_usos from anon;
create or replace function public.protege_ro() returns trigger language plpgsql as $$
begin new.chave := old.chave; new.passaporte := old.passaporte; return new; end $$;
drop trigger if exists protege_ro on public.ro_usuarios;
create trigger protege_ro before update on public.ro_usuarios for each row execute function public.protege_ro();

-- pré-cadastro. Passaporte já cadastrado: só entra de novo (outro aparelho) se a
-- Coordenação liberou; a liberação vale para uma entrada.
create or replace function public.ro_entrar(p_patente text, p_nome text, p_passaporte text) returns json
language plpgsql security definer set search_path = public as $$
declare
  pass text := upper(trim(coalesce(p_passaporte, '')));
  nm   text := trim(coalesce(p_nome, ''));
  pt   text := trim(coalesce(p_patente, ''));
  u    ro_usuarios;
begin
  if pass !~ '^[0-9A-Z-]{1,12}$' then raise exception 'Passaporte inválido: use só números e letras.'; end if;
  if char_length(nm) < 2 or char_length(nm) > 60 then raise exception 'Informe seu nome no jogo.'; end if;
  if char_length(pt) < 2 or char_length(pt) > 30 then raise exception 'Selecione sua patente.'; end if;
  select * into u from ro_usuarios where passaporte = pass for update;
  if found then
    if u.status = 'BLOQUEADO' then raise exception 'Seu acesso ao Gerador de R.O. está bloqueado. Fale com a Coordenação.'; end if;
    if not u.reentrada_liberada then
      raise exception 'Este passaporte já tem cadastro no gerador. Use o aparelho em que você se cadastrou, ou peça à Coordenação para liberar um novo aparelho.';
    end if;
    update ro_usuarios set nome = nm, patente = pt, reentrada_liberada = false where id = u.id returning * into u;
  else
    insert into ro_usuarios (passaporte, nome, patente) values (pass, nm, pt)
    on conflict (passaporte) do nothing returning * into u;
    if u.id is null then raise exception 'Este passaporte acabou de ser cadastrado. Tente de novo.'; end if;
  end if;
  return json_build_object('chave', u.chave, 'nome', u.nome, 'patente', u.patente, 'passaporte', u.passaporte);
end $$;

-- cada abertura do gerador
create or replace function public.ro_acesso(p_chave uuid) returns json
language plpgsql security definer set search_path = public as $$
declare u ro_usuarios;
begin
  select * into u from ro_usuarios where chave = p_chave;
  if not found then raise exception 'Cadastro não encontrado. Faça o pré-cadastro de novo.'; end if;
  if u.status = 'BLOQUEADO' then raise exception 'Seu acesso ao Gerador de R.O. está bloqueado. Fale com a Coordenação.'; end if;
  update ro_usuarios set ultimo_acesso = now(), acessos = acessos + 1 where id = u.id;
  insert into ro_usos (usuario_id, tipo) values (u.id, 'ACESSO');
  return json_build_object('nome', u.nome, 'patente', u.patente, 'passaporte', u.passaporte);
end $$;

-- cada relatório / mensagem copiada (no máximo um registro a cada 5 segundos por pessoa)
create or replace function public.ro_uso(p_chave uuid, p_tipo text, p_detalhe text) returns boolean
language plpgsql security definer set search_path = public as $$
declare u ro_usuarios;
begin
  select * into u from ro_usuarios where chave = p_chave and status = 'ATIVO';
  if not found then return false; end if;
  if p_tipo not in ('RELATORIO','MENSAGEM') then return false; end if;
  if exists (select 1 from ro_usos where usuario_id = u.id and tipo <> 'ACESSO' and quando > now() - interval '5 seconds') then return false; end if;
  insert into ro_usos (usuario_id, tipo, detalhe) values (u.id, p_tipo, left(coalesce(p_detalhe, ''), 120));
  update ro_usuarios set copias = copias + 1, ultimo_acesso = now() where id = u.id;
  return true;
end $$;

revoke all on function public.ro_entrar(text, text, text) from public;
revoke all on function public.ro_acesso(uuid) from public;
revoke all on function public.ro_uso(uuid, text, text) from public;
grant execute on function public.ro_entrar(text, text, text) to anon, authenticated;
grant execute on function public.ro_acesso(uuid) to anon, authenticated;
grant execute on function public.ro_uso(uuid, text, text) to anon, authenticated;
