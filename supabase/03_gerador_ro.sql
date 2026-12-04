-- =====================================================================
-- PLATAFORMA BPE · GERADOR DE R.O. com cadastro e senha pessoal
-- Rode DEPOIS do 02_etapa2_aula.sql. Pode rodar de novo sem problema.
-- Quem usa o gerador não precisa de conta: informa patente, nome e passaporte
-- uma vez, e cada acesso e cada relatório copiado ficam registrados para controle.
-- Cada cadastro tem uma senha pessoal, criada no primeiro acesso: com passaporte e senha
-- a pessoa entra em qualquer aparelho, e ninguém usa o gerador em nome de outro.
-- 5 senhas erradas travam o passaporte por 15 minutos. Esqueceu a senha: a Coordenação
-- clica em "Redefinir senha" e, no próximo acesso, a pessoa cria uma nova.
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
create extension if not exists pgcrypto with schema extensions;
alter table public.ro_usuarios add column if not exists reentrada_liberada boolean not null default false; -- "Redefinir senha"
alter table public.ro_usuarios add column if not exists senha_hash text;                                  -- bcrypt; nunca sai do banco
alter table public.ro_usuarios add column if not exists falhas int not null default 0;
alter table public.ro_usuarios add column if not exists travado_ate timestamptz;

create index if not exists ro_usos_quando_idx on public.ro_usos (quando desc);

alter table public.ro_usuarios enable row level security;
alter table public.ro_usos     enable row level security;
drop policy if exists ro_usuarios_ler on public.ro_usuarios;
drop policy if exists ro_usuarios_gerir on public.ro_usuarios;
drop policy if exists ro_usuarios_excluir on public.ro_usuarios;
drop policy if exists ro_usos_ler on public.ro_usos;
-- coordenação e supervisores acompanham; só a coordenação bloqueia, redefine senha e exclui
create policy ro_usuarios_ler on public.ro_usuarios for select to authenticated using (public.eu_coord() or public.sou_supervisor());
create policy ro_usuarios_gerir on public.ro_usuarios for update to authenticated using (public.eu_coord()) with check (public.eu_coord());
-- excluir apaga também o histórico de uso da pessoa (ro_usos, em cascata)
create policy ro_usuarios_excluir on public.ro_usuarios for delete to authenticated using (public.eu_coord());
create policy ro_usos_ler on public.ro_usos for select to authenticated using (public.eu_coord() or public.sou_supervisor());

-- a chave e a senha não aparecem para a equipe nem podem ser trocadas por ela
revoke all on public.ro_usuarios from anon, authenticated;
grant select (id, passaporte, nome, patente, status, criado_em, ultimo_acesso, acessos, copias, reentrada_liberada) on public.ro_usuarios to authenticated;
grant update (status, reentrada_liberada) on public.ro_usuarios to authenticated;
grant delete on public.ro_usuarios to authenticated;
revoke all on public.ro_usos from anon;
create or replace function public.protege_ro() returns trigger language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then -- pela API; as funções do próprio banco podem trocar
    new.chave := old.chave; new.passaporte := old.passaporte; new.senha_hash := old.senha_hash;
    new.falhas := old.falhas; new.travado_ate := old.travado_ate;
  end if;
  return new;
end $$;
drop trigger if exists protege_ro on public.ro_usuarios;
create trigger protege_ro before update on public.ro_usuarios for each row execute function public.protege_ro();

-- entrada no gerador: cria o cadastro (primeira vez) ou confere a senha.
-- Senha errada devolve {"erro": ...} em vez de exceção, para a contagem de tentativas ficar gravada.
drop function if exists public.ro_entrar(text, text, text);
create or replace function public.ro_entrar(p_patente text, p_nome text, p_passaporte text, p_senha text default null) returns json
language plpgsql security definer set search_path = public as $$
declare
  pass text := upper(trim(coalesce(p_passaporte, '')));
  nm   text := trim(coalesce(p_nome, ''));
  pt   text := trim(coalesce(p_patente, ''));
  sen  text := coalesce(p_senha, '');
  u    ro_usuarios;
begin
  if pass !~ '^[0-9A-Z-]{1,12}$' then raise exception 'Passaporte inválido: use só números e letras.'; end if;
  if char_length(nm) < 2 or char_length(nm) > 60 then raise exception 'Informe seu nome no jogo.'; end if;
  if char_length(pt) < 2 or char_length(pt) > 30 then raise exception 'Selecione sua patente.'; end if;
  if char_length(sen) < 4 or char_length(sen) > 72 then raise exception 'A senha precisa ter de 4 a 72 caracteres.'; end if;

  select * into u from ro_usuarios where passaporte = pass for update;
  if not found then                                             -- primeiro acesso: cria com a senha escolhida
    insert into ro_usuarios (passaporte, nome, patente, senha_hash)
    values (pass, nm, pt, extensions.crypt(sen, extensions.gen_salt('bf', 8)))
    on conflict (passaporte) do nothing returning * into u;
    if u.id is null then raise exception 'Este passaporte acabou de ser cadastrado. Tente de novo.'; end if;
  elsif u.status = 'BLOQUEADO' then
    raise exception 'Seu acesso ao Gerador de R.O. está bloqueado. Fale com a Coordenação.';
  elsif u.reentrada_liberada or u.senha_hash is null then       -- senha redefinida pela Coordenação (ou cadastro antigo, sem senha)
    update ro_usuarios set nome = nm, patente = pt, senha_hash = extensions.crypt(sen, extensions.gen_salt('bf', 8)),
           chave = case when u.reentrada_liberada then gen_random_uuid() else chave end, -- redefinição desconecta os outros aparelhos
           reentrada_liberada = false, falhas = 0, travado_ate = null
     where id = u.id returning * into u;
  elsif u.travado_ate > now() then
    return json_build_object('erro', format('Muitas senhas erradas. Tente de novo em %s minuto(s) ou peça à Coordenação para redefinir sua senha.',
                                            ceil(extract(epoch from u.travado_ate - now()) / 60)::int));
  elsif extensions.crypt(sen, u.senha_hash) <> u.senha_hash then
    update ro_usuarios set falhas = case when falhas + 1 >= 5 then 0 else falhas + 1 end,
           travado_ate = case when falhas + 1 >= 5 then now() + interval '15 minutes' else travado_ate end
     where id = u.id returning * into u;
    return json_build_object('erro', case when u.travado_ate > now()
      then 'Senha incorreta. Foram 5 tentativas erradas: este passaporte ficou travado por 15 minutos.'
      else format('Senha incorreta. Restam %s tentativa(s) antes de travar por 15 minutos.', 5 - u.falhas) end);
  else                                                          -- senha certa: atualiza patente e nome (promoções)
    update ro_usuarios set nome = nm, patente = pt, falhas = 0, travado_ate = null where id = u.id returning * into u;
  end if;
  return json_build_object('chave', u.chave, 'nome', u.nome, 'patente', u.patente, 'passaporte', u.passaporte);
end $$;

-- cada abertura do gerador
create or replace function public.ro_acesso(p_chave uuid) returns json
language plpgsql security definer set search_path = public as $$
declare u ro_usuarios;
begin
  select * into u from ro_usuarios where chave = p_chave;
  if not found then raise exception 'Sua sessão expirou. Entre de novo com seu passaporte e senha.'; end if;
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

revoke all on function public.ro_entrar(text, text, text, text) from public;
revoke all on function public.ro_acesso(uuid) from public;
revoke all on function public.ro_uso(uuid, text, text) from public;
grant execute on function public.ro_entrar(text, text, text, text) to anon, authenticated;
grant execute on function public.ro_acesso(uuid) to anon, authenticated;
grant execute on function public.ro_uso(uuid, text, text) to anon, authenticated;
