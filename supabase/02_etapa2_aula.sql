-- =====================================================================
-- PLATAFORMA BPE · ETAPA 2 — AULA: presença, conteúdo, avaliação teórica e prática
-- Rode DEPOIS do 01_etapa1.sql (SQL Editor do Supabase → New query → Run).
-- Pode rodar de novo sem problema: só acrescenta o que falta.
-- =====================================================================

-- ------------------------------------------------------------- cursos
alter table public.cursos add column if not exists nota_minima numeric(3,1) not null default 7 check (nota_minima between 0 and 10);
alter table public.cursos add column if not exists mostrar_nota boolean not null default false;

-- ------------------------------------------------- conteúdo dos cursos
create table if not exists public.materiais (
  id        uuid primary key default gen_random_uuid(),
  curso_id  uuid not null references public.cursos(id) on delete cascade,
  ordem     int  not null default 1,
  titulo    text not null check (char_length(titulo) between 1 and 120),
  conteudo  text not null default '' check (char_length(conteudo) <= 20000),
  ativo     boolean not null default true,
  atualizado_em timestamptz not null default now()
);
create index if not exists materiais_curso_idx on public.materiais (curso_id, ordem);

create table if not exists public.questoes (
  id        uuid primary key default gen_random_uuid(),
  curso_id  uuid not null references public.cursos(id) on delete cascade,
  ordem     int  not null default 1,
  topico    text not null default '',
  pergunta  text not null check (char_length(pergunta) between 3 and 600),
  opcoes    text[] not null check (array_length(opcoes, 1) = 4),
  correta   smallint not null check (correta between 0 and 3),
  ativa     boolean not null default true,
  atualizado_em timestamptz not null default now()
);
create index if not exists questoes_curso_idx on public.questoes (curso_id, ordem);

-- critérios da avaliação prática (checklist com pontos, ou repetição com chances)
create table if not exists public.criterios (
  id          uuid primary key default gen_random_uuid(),
  curso_id    uuid not null references public.cursos(id) on delete cascade,
  ordem       int  not null default 1,
  nome        text not null check (char_length(nome) between 1 and 80),
  tipo        text not null check (tipo in ('checklist','repeticao')),
  nota_minima numeric(3,1) not null default 7 check (nota_minima between 0 and 10),
  ativo       boolean not null default true,
  instrucoes  text not null default '',
  config      jsonb not null default '{}',
  atualizado_em timestamptz not null default now()
);

-- ------------------------------------------------------ aula da turma
alter table public.inscricoes add column if not exists chave uuid not null default gen_random_uuid();
alter table public.inscricoes add column if not exists presente boolean not null default false;
alter table public.inscricoes add column if not exists conteudo_liberado boolean not null default false;
alter table public.inscricoes add column if not exists prova_liberada boolean not null default false;
alter table public.inscricoes add column if not exists tentativas int not null default 1 check (tentativas between 1 and 10);
alter table public.inscricoes add column if not exists origem text not null default 'LINK';
create unique index if not exists inscricoes_chave_idx on public.inscricoes (chave);

create table if not exists public.provas (
  id           uuid primary key default gen_random_uuid(),
  inscricao_id uuid not null references public.inscricoes(id) on delete cascade,
  turma_id     uuid not null references public.turmas(id) on delete cascade,
  curso_id     uuid not null references public.cursos(id) on delete cascade,
  tentativa    int  not null,
  enviado_em   timestamptz not null default now(),
  acertos      int  not null,
  total        int  not null,
  nota         numeric(3,1) not null,
  situacao     text not null check (situacao in ('APROVADO','REPROVADO')),
  detalhe      jsonb not null default '[]',
  unique (inscricao_id, tentativa)
);
create index if not exists provas_turma_idx on public.provas (turma_id);

create table if not exists public.avaliacoes (
  id           uuid primary key default gen_random_uuid(),
  inscricao_id uuid not null references public.inscricoes(id) on delete cascade,
  turma_id     uuid not null references public.turmas(id) on delete cascade,
  criterio_id  uuid not null references public.criterios(id) on delete cascade,
  tentativa    int  not null default 1,
  avaliador_id uuid references public.perfis(id) on delete set null,
  criado_em    timestamptz not null default now(),
  nota         numeric(3,1) not null check (nota between 0 and 10),
  situacao     text not null check (situacao in ('APROVADO','REPROVADO')),
  eliminado    boolean not null default false,
  registro     jsonb not null default '{}',
  unique (inscricao_id, criterio_id, tentativa)
);
create index if not exists avaliacoes_turma_idx on public.avaliacoes (turma_id);

-- quem conduz a turma: gestão da área, instrutor ou auxiliar dela
create or replace function public.conduzo_turma(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.posso_gerir_area(public.area_da_turma(t))
      or exists (select 1 from turmas x where x.id = t and public.eu_ativo()
                 and (x.instrutor_id = auth.uid() or (x.auxiliar_id is not null and x.auxiliar_id = auth.uid())));
$$;

-- ------------------------------------------------------------ permissões
alter table public.materiais  enable row level security;
alter table public.questoes   enable row level security;
alter table public.criterios  enable row level security;
alter table public.provas     enable row level security;
alter table public.avaliacoes enable row level security;

drop policy if exists materiais_ler on public.materiais;
drop policy if exists materiais_gerir on public.materiais;
drop policy if exists questoes_ler on public.questoes;
drop policy if exists questoes_gerir on public.questoes;
drop policy if exists criterios_ler on public.criterios;
drop policy if exists criterios_gerir on public.criterios;
drop policy if exists provas_ler on public.provas;
drop policy if exists provas_excluir on public.provas;
drop policy if exists avaliacoes_ler on public.avaliacoes;
drop policy if exists avaliacoes_gravar on public.avaliacoes;
drop policy if exists avaliacoes_alterar on public.avaliacoes;
drop policy if exists avaliacoes_excluir on public.avaliacoes;
drop policy if exists inscricoes_incluir on public.inscricoes;

create policy materiais_ler on public.materiais for select to authenticated using (public.eu_ativo());
create policy materiais_gerir on public.materiais for all to authenticated
  using (public.posso_gerir_area(public.area_do_curso(curso_id))) with check (public.posso_gerir_area(public.area_do_curso(curso_id)));
create policy questoes_ler on public.questoes for select to authenticated using (public.eu_ativo());
create policy questoes_gerir on public.questoes for all to authenticated
  using (public.posso_gerir_area(public.area_do_curso(curso_id))) with check (public.posso_gerir_area(public.area_do_curso(curso_id)));
create policy criterios_ler on public.criterios for select to authenticated using (public.eu_ativo());
create policy criterios_gerir on public.criterios for all to authenticated
  using (public.posso_gerir_area(public.area_do_curso(curso_id))) with check (public.posso_gerir_area(public.area_do_curso(curso_id)));

-- resultados: só quem conduz a turma ou gere a área (base dos relatórios)
create policy provas_ler on public.provas for select to authenticated using (public.conduzo_turma(turma_id));
create policy provas_excluir on public.provas for delete to authenticated using (public.posso_gerir_area(public.area_da_turma(turma_id)));
create policy avaliacoes_ler on public.avaliacoes for select to authenticated using (public.conduzo_turma(turma_id));
create policy avaliacoes_gravar on public.avaliacoes for insert to authenticated
  with check (public.conduzo_turma(turma_id) and avaliador_id = auth.uid()
              and exists (select 1 from inscricoes i where i.id = inscricao_id and i.turma_id = avaliacoes.turma_id));
create policy avaliacoes_alterar on public.avaliacoes for update to authenticated
  using (public.conduzo_turma(turma_id)) with check (public.conduzo_turma(turma_id) and avaliador_id = auth.uid());
create policy avaliacoes_excluir on public.avaliacoes for delete to authenticated using (public.conduzo_turma(turma_id));

-- quem apareceu sem se inscrever: a equipe da turma inclui na hora
create policy inscricoes_incluir on public.inscricoes for insert to authenticated
  with check (public.conduzo_turma(turma_id) and origem = 'MANUAL');

-- a chave do aluno é o "login" dele na aula: a equipe vê; ninguém troca
create or replace function public.protege_inscricao() returns trigger
language plpgsql as $$
begin
  new.chave := old.chave; new.turma_id := old.turma_id;
  if not new.presente then new.conteudo_liberado := false; new.prova_liberada := false; end if;
  return new;
end $$;
drop trigger if exists protege_inscricao on public.inscricoes;
create trigger protege_inscricao before update on public.inscricoes
  for each row execute function public.protege_inscricao();

-- ------------------------------------------ inscrição devolve a chave do aluno
-- Versão final da inscrição pública (o 01 não cria mais esta função).
-- A chave só é devolvida na primeira inscrição. Para alterar ou desistir de uma
-- inscrição que já existe, é preciso a chave dela (fica no aparelho do aluno):
-- quem sabe só o passaporte de alguém não consegue a chave nem mexer na inscrição.
drop function if exists public.inscrever(uuid, text, text, text, text, boolean);
create or replace function public.inscrever(
  p_token uuid, p_passaporte text, p_nome text, p_patente text, p_discord text, p_confirmado boolean, p_chave uuid default null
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
  nova uuid;
begin
  select * into t from turmas where token = p_token for update; -- uma inscrição por vez na turma: a contagem de vagas não estoura
  if not found then raise exception 'Link de inscrição inválido.'; end if;
  if t.status = 'CANCELADA' then raise exception 'Esta turma foi cancelada.'; end if;
  if t.status <> 'AGENDADA' or t.inicio < now() then raise exception 'As inscrições desta turma estão encerradas.'; end if;
  if pass !~ '^[0-9A-Z-]{1,12}$' then raise exception 'Passaporte inválido: use só números e letras.'; end if;
  if char_length(nm) < 2 or char_length(nm) > 60 then raise exception 'Informe seu nome no jogo.'; end if;
  if char_length(pt) < 2 or char_length(pt) > 30 then raise exception 'Selecione sua patente.'; end if;
  if dc is not null and dc !~ '^[0-9]{17,20}$' then raise exception 'ID do Discord inválido: são 17 a 20 números.'; end if;

  select * into ja from inscricoes where turma_id = t.id and passaporte = pass;
  if ja.id is not null and ja.chave is distinct from p_chave then
    raise exception 'Este passaporte já está inscrito nesta turma. Para alterar ou desistir, use o aparelho em que você se inscreveu ou fale com o instrutor.';
  end if;
  if coalesce(p_confirmado, true) and not coalesce(ja.confirmado, false) then
    select count(*) into ocupadas from inscricoes where turma_id = t.id and confirmado;
    if ocupadas >= t.vagas then raise exception 'As vagas desta turma estão esgotadas.'; end if;
  end if;

  if ja.id is null then
    insert into inscricoes (turma_id, passaporte, nome, patente, discord_id, confirmado)
    values (t.id, pass, nm, pt, dc, coalesce(p_confirmado, true)) returning chave into nova;
  else
    update inscricoes set nome = nm, patente = pt, discord_id = coalesce(dc, discord_id),
           confirmado = coalesce(p_confirmado, true), atualizado_em = now() where id = ja.id;
  end if;

  return (public.turma_publica(p_token)::jsonb || jsonb_build_object('chave', nova))::json;
end $$;
revoke all on function public.inscrever(uuid, text, text, text, text, boolean, uuid) from public;
grant execute on function public.inscrever(uuid, text, text, text, text, boolean, uuid) to anon, authenticated;

-- ------------------------------------------------- área do aluno (pública)
create or replace function public.aluno_da_aula(p_token uuid, p_chave uuid) returns inscricoes
language sql stable security definer set search_path = public as $$
  select i.* from inscricoes i join turmas t on t.id = i.turma_id where t.token = p_token and i.chave = p_chave;
$$;
revoke all on function public.aluno_da_aula(uuid, uuid) from public, anon, authenticated;

-- ordem das questões e das alternativas: embaralhada por aluno e por tentativa, sempre igual para o mesmo par
create or replace function public.ordem_prova(p_chave uuid, p_curso uuid, p_tentativa int)
returns table (pos int, questao_id uuid, perm int[])
language sql stable security definer set search_path = public as $$
  select (row_number() over (order by md5(p_chave::text || ':' || p_tentativa || ':' || q.id)))::int,
         q.id,
         array(select k from generate_series(0, 3) k order by md5(p_chave::text || ':' || p_tentativa || ':' || q.id || ':' || k))
    from questoes q where q.curso_id = p_curso and q.ativa;
$$;
revoke all on function public.ordem_prova(uuid, uuid, int) from public, anon, authenticated;

create or replace function public.aula_aluno(p_token uuid, p_chave uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  i inscricoes := public.aluno_da_aula(p_token, p_chave);
  t turmas; c cursos;
  feitas int; ult provas;
begin
  if i.id is null then raise exception 'Acesso de aluno inválido. Use o link pessoal que o instrutor passou.'; end if;
  select * into t from turmas where id = i.turma_id;
  select * into c from cursos where id = t.curso_id;
  select count(*) into feitas from provas where inscricao_id = i.id;
  select * into ult from provas where inscricao_id = i.id order by tentativa desc limit 1;
  return json_build_object(
    'turma', public.turma_publica(p_token),
    'aluno', json_build_object('nome', i.nome, 'patente', i.patente, 'passaporte', i.passaporte, 'confirmado', i.confirmado,
                               'presente', i.presente, 'conteudo_liberado', i.conteudo_liberado and i.presente,
                               'prova_liberada', i.prova_liberada and i.presente and feitas < i.tentativas and t.status <> 'CANCELADA',
                               'tentativas', i.tentativas, 'feitas', feitas),
    'ultima', case when ult.id is null then null
                   else json_build_object('tentativa', ult.tentativa, 'enviado_em', ult.enviado_em,
                        'situacao', case when c.mostrar_nota then ult.situacao end,
                        'nota', case when c.mostrar_nota then ult.nota end,
                        'acertos', case when c.mostrar_nota then ult.acertos end, 'total', ult.total) end,
    'material', case when i.conteudo_liberado and i.presente then
                  (select coalesce(json_agg(json_build_object('titulo', m.titulo, 'conteudo', m.conteudo) order by m.ordem), '[]')
                     from materiais m where m.curso_id = c.id and m.ativo) end);
end $$;

create or replace function public.prova_aluno(p_token uuid, p_chave uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  i inscricoes := public.aluno_da_aula(p_token, p_chave);
  t turmas; feitas int;
begin
  if i.id is null then raise exception 'Acesso de aluno inválido.'; end if;
  select * into t from turmas where id = i.turma_id;
  select count(*) into feitas from provas where inscricao_id = i.id;
  if not (i.presente and i.prova_liberada) or t.status = 'CANCELADA' then raise exception 'A avaliação ainda não foi liberada pelo instrutor.'; end if;
  if feitas >= i.tentativas then raise exception 'Você já enviou esta avaliação.'; end if;
  if not exists (select 1 from questoes where curso_id = t.curso_id and ativa) then raise exception 'Este curso ainda não tem questões cadastradas. Avise o instrutor.'; end if;
  return (select json_agg(json_build_object('n', o.pos, 'topico', q.topico, 'pergunta', q.pergunta,
                                            'opcoes', array[q.opcoes[o.perm[1] + 1], q.opcoes[o.perm[2] + 1], q.opcoes[o.perm[3] + 1], q.opcoes[o.perm[4] + 1]])
                          order by o.pos)
            from public.ordem_prova(i.chave, t.curso_id, feitas + 1) o join questoes q on q.id = o.questao_id);
end $$;

-- p_respostas: lista com a posição marcada (0 a 3) de cada questão, na ordem em que apareceram; null = em branco
create or replace function public.enviar_prova(p_token uuid, p_chave uuid, p_respostas jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  i inscricoes; t turmas; c cursos;
  feitas int; tent int; acertos int := 0; total int := 0; nota numeric; det jsonb := '[]';
  r record; marc int; resp jsonb;
begin
  select * into i from inscricoes x where x.id = (public.aluno_da_aula(p_token, p_chave)).id for update;
  if i.id is null then raise exception 'Acesso de aluno inválido.'; end if;
  select * into t from turmas where id = i.turma_id;
  select * into c from cursos where id = t.curso_id;
  select count(*) into feitas from provas where inscricao_id = i.id;
  if not (i.presente and i.prova_liberada) or t.status = 'CANCELADA' then raise exception 'A avaliação não está liberada.'; end if;
  if feitas >= i.tentativas then raise exception 'Você já enviou esta avaliação.'; end if;
  if p_respostas is null or jsonb_typeof(p_respostas) <> 'array' then raise exception 'Respostas inválidas.'; end if;
  tent := feitas + 1;

  for r in select o.pos, o.perm, q.* from public.ordem_prova(i.chave, t.curso_id, tent) o join questoes q on q.id = o.questao_id order by o.pos loop
    total := total + 1;
    resp := p_respostas -> (r.pos - 1);
    marc := case when resp is not null and jsonb_typeof(resp) = 'number' and resp::text ~ '^[0-3]$'
                 then r.perm[(resp::text)::int + 1] end; -- só 0, 1, 2 ou 3; qualquer outra coisa conta como em branco
    if marc = r.correta then acertos := acertos + 1; end if;
    det := det || jsonb_build_object('n', r.pos, 'questao_id', r.id, 'topico', r.topico, 'pergunta', r.pergunta,
                                     'marcada', case when marc is null then '(em branco)' else r.opcoes[marc + 1] end,
                                     'correta', r.opcoes[r.correta + 1], 'ok', coalesce(marc = r.correta, false));
  end loop;
  if total = 0 then raise exception 'Este curso ainda não tem questões cadastradas.'; end if;
  nota := round(acertos::numeric / total * 10, 1);

  insert into provas (inscricao_id, turma_id, curso_id, tentativa, acertos, total, nota, situacao, detalhe)
  values (i.id, t.id, c.id, tent, acertos, total, nota, case when nota >= c.nota_minima then 'APROVADO' else 'REPROVADO' end, det);
  update inscricoes set prova_liberada = false, atualizado_em = now() where id = i.id; -- trava até o instrutor liberar nova tentativa
  return public.aula_aluno(p_token, p_chave);
end $$;

revoke all on function public.aula_aluno(uuid, uuid) from public;
revoke all on function public.prova_aluno(uuid, uuid) from public;
revoke all on function public.enviar_prova(uuid, uuid, jsonb) from public;
grant execute on function public.aula_aluno(uuid, uuid) to anon, authenticated;
grant execute on function public.prova_aluno(uuid, uuid) to anon, authenticated;
grant execute on function public.enviar_prova(uuid, uuid, jsonb) to anon, authenticated;

-- painel do instrutor acompanha as provas chegando
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'provas') then
    alter publication supabase_realtime add table public.provas;
  end if;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'avaliacoes') then
    alter publication supabase_realtime add table public.avaliacoes;
  end if;
end $$;

-- ------------------------------------- conteúdo trazido da plataforma antiga
-- (só entra em curso que ainda não tem material / questões / critérios)

insert into public.materiais (curso_id, ordem, titulo, conteudo)
select (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'ACOMP' limit 1), v.o, v.t, v.c from (values
  (1, $c$Introdução$c$, $c$O curso orienta como conduzir acompanhamentos e quais procedimentos o policial militar deve adotar no dia a dia nas ruas de Bahamas.
ALERTA: Ao fim do curso, a execução correta de todo o conteúdo passa a ser cobrada. Com o curso registrado na planilha, falhar no procedimento está sujeito a punição.$c$),
  (2, $c$`10-80` Padrão$c$, $c$Limite de **3 unidades**, em uma destas composições:
- 3 unidades convencionais; ou
- 1 Coquette (equivale à GAR) + 2 unidades convencionais.
DICA: Motocicletas | 3 motocicletas contam como 1 unidade. Uma motocicleta sozinha entra como **unidade extra**.
## Prioridade da primária
- Fugitivo em veículo de 4 rodas: VTR de 4 rodas, de preferência o Coquette.
- Fugitivo em motocicleta: prioridade para motocicleta.
## Helicóptero
Pode apoiar o acompanhamento. Se a ocorrência chegar a `código 5`, o helicóptero passa a dar só apoio visual, nunca com atiradores.
ALERTA: Viaturas por curso | F1200W e XTREM: apenas quem tem o curso da GTM. Montz Coquette 4 VTR e Sentinel Policial: apenas quem tem o curso da GAR. Patrulhar nelas sem o curso gera punição.$c$),
  (3, $c$`10-80` de Caixa Registradora ou ATM$c$, $c$Diferente do Complexo, em Bahamas essas ocorrências podem chegar a código 5 e admitem qualquer armamento.
Em `10-31` o **uso progressivo da força é obrigatório**: em `10-10`, a polícia equipara o nível letal ao dos fugitivos.
TABELA: Fugitivos com socos / arma branca = Somente socos ou armas brancas
TABELA: Fugitivos com pistola = Pistola (e socos/arma branca se necessário)
TABELA: Fugitivos com submetralhadora = Submetralhadora, com pistola/socos se necessário. Trizz nas ruas: só Sargento+
TABELA: Fugitivos com fuzil = Somente submetralhadora (Trizz: só Sargento+)
ATENÇÃO: 10-13 | Se todos os oficiais do 10-80 forem abatidos, é permitido usar o botão de 10-13.$c$),
  (4, $c$Procedimento de `10-66`$c$, $c$Sempre informe o 10-66 e o motivo. As outras VTRs precisam saber que você saiu: a primária pode estar contando com você numa situação de risco.
## Quando dar 10-66
- Acabou a gasolina.
- Desmaiou durante o acompanhamento (acidente, fome/sede etc.).
- Furou dois ou mais pneus: recomendado, não obrigatório.
DICA: Retorno permitido só em três casos | Problema técnico (crash) do P1/P2; retomada de visual ou resgate; ou após prestar primeiros socorros a vítima de atropelamento. Fora disso, voltar de um 10-66 é proibido e pode custar o curso e uma advertência verbal.$c$),
  (5, $c$Procedimentos de acompanhamento$c$, $c$## GPS
Obrigatório acompanhar o GPS para antecipar saídas de beco e quedas de rampa, e evitar modulação desnecessária no rádio.
## Ultrapassagem
Sempre pela esquerda. Nunca em becos, salvo liberação da primária. Nunca ultrapasse outra VTR sem pedir autorização.
## Distância de segurança
Evita derrubar GTMs (que geraria 10-66) e o bate-bate entre VTRs e com o veículo acompanhado.
## Controle da VTR
No ar, durante rampas: [[SHIFT]] abaixa a frente e eleva a traseira; [[CTRL]] levanta a frente e abaixa a traseira.$c$),
  (6, $c$Spike$c$, $c$Liberada para todo oficial do BPE **em Bahamas**, mas só nestes casos:
- Resgates;
- O indivíduo rampou e furou o pneu;
- O indivíduo cruzou a fronteira Complexo → Bahamas;
- Exceções autorizadas por SGT+.$c$),
  (7, $c$Acompanhamento a pé ou aquático$c$, $c$## A pé
Aplicar a "cabeçada" para derrubar, agarrar, algemar e revistar. Sem PFEM presente, verbalize antes da revista que está apenas retirando a lockpick da mão.
DICA: Com arma branca na mão (cacetete), a estamina não diminui.
## Fuga aquática
- Fuga a pé na água, ocorrência de menor periculosidade: neutralização não letal com socos.
- Indivíduo se joga de propósito com o veículo na água: neutralização letal autorizada.$c$),
  (8, $c$Retomada de visual$c$, $c$Ao perder o visual, todos os oficiais do 10-80 devem ter a placa do veículo: se ele for encontrado, o acompanhamento pode recomeçar.
- Na retomada de visual, abastecer e reparar a VTR é liberado.
- Não existe tempo mínimo: perdido o visual, o indivíduo fica procurado até ser preso.$c$),
  (9, $c$Roadblock$c$, $c$Bloqueio parcial ou total de becos e vias para forçar o veículo a seguir o caminho desejado pela primária.
ATENÇÃO: Só é permitido quando | O veículo entrou em beco sem saída e fica forçando o mesmo beco várias vezes.
DICA: Segure o freio de mão ([[ESPAÇO]]) para a VTR ficar mais estável no bloqueio.$c$),
  (10, $c$PIT Maneuver$c$, $c$Alinhar o para-choque dianteiro da VTR com a lateral traseira do suspeito e dar um leve empurrão para que ele gire e pare.
- Autorizado só quando o fugitivo se evadiu do Complexo para Bahamas, e apenas na ilha de Bahamas.
- Somente com o veículo fugitivo abaixo de **100 km/h**.
ALERTA: Proibido | PIT em motocicletas e em becos.$c$),
  (11, $c$Box$c$, $c$Cercamento coordenado do veículo suspeito por viaturas, impedindo a fuga com menos risco para os policiais e para civis.
DICA: Quem e onde | Qualquer VTR do BPE, somente em Bahamas.$c$),
  (12, $c$Resgates$c$, $c$- Liberado reparar e abastecer, primeiro a primária e depois as demais, sem limite de tempo.
- Oficiais que estavam de 10-66 podem retornar.
- Cada resgate libera **+3 unidades**.
- Spike liberada a partir do primeiro resgate, até o veículo ter os 4 pneus furados.
DICA: O que é e o que não é resgate | Fugitivo aciona alguém de fora para assumir o lugar do P1: é resgate. Apenas troca de P1 entre os ocupantes do mesmo veículo: não é resgate.$c$),
  (13, $c$Quedas de moto$c$, $c$- Indivíduo caiu da moto e conseguiu voltar ao veículo: spike liberada.
- Tentativa de chute na moto policial (pelo P2 ou sozinho): a primária **deve verbalizar** para parar, sob pena de ser abatido. Se insistir e conseguir chutar, o indivíduo deve ser abatido.
- A moto chutada não volta ao 10-80: é 10-66 imediato.
FONTE: Apostila original: Juliana Giacomelli Bloom (criação e adaptação do manual).$c$)
) as v(o, t, c)
where (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'ACOMP' limit 1) is not null and not exists (select 1 from public.materiais where curso_id = (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'ACOMP' limit 1));

insert into public.questoes (curso_id, ordem, topico, pergunta, opcoes, correta, ativa)
select (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'ACOMP' limit 1), v.o, v.t, v.p, v.op, v.c, v.a from (values
  (1, $c$10-80 Padrão$c$, $c$Qual é o limite de unidades em um 10-80 padrão?$c$, array[$c$3 unidades$c$, $c$2 unidades$c$, $c$4 unidades$c$, $c$5 unidades$c$]::text[], 0::smallint, true),
  (2, $c$10-80 Padrão$c$, $c$Como as motocicletas são contadas em um 10-80?$c$, array[$c$3 motocicletas contam como 1 unidade; 1 motocicleta conta como unidade extra$c$, $c$Cada motocicleta conta como 1 unidade$c$, $c$2 motocicletas contam como 1 unidade$c$, $c$Motocicletas não entram na contagem$c$]::text[], 0::smallint, true),
  (3, $c$10-80 Padrão$c$, $c$Se a ocorrência chegar a código 5, como o helicóptero pode atuar?$c$, array[$c$Somente com apoio visual, nunca com atiradores$c$, $c$Com atiradores, se autorizado pela primária$c$, $c$Deve abandonar a ocorrência imediatamente$c$, $c$Com atiradores apenas contra veículos de 4 rodas$c$]::text[], 0::smallint, true),
  (4, $c$10-80 Padrão$c$, $c$Qual curso é exigido para patrulhar no Montz Coquette 4 VTR e no Sentinel Policial?$c$, array[$c$Curso da GAR$c$, $c$Curso da GTM$c$, $c$Curso de Acompanhamento$c$, $c$Nenhum, basta ser Sargento+$c$]::text[], 0::smallint, true),
  (5, $c$Caixa Registradora / ATM (10-31)$c$, $c$Os fugitivos estão disparando com fuzil. Como a polícia deve responder?$c$, array[$c$Somente com submetralhadoras (Trizz nas ruas só para Sargento+)$c$, $c$Com fuzil, equiparando o armamento$c$, $c$Somente com pistolas$c$, $c$Somente com socos e armas brancas$c$]::text[], 0::smallint, true),
  (6, $c$Caixa Registradora / ATM (10-31)$c$, $c$Se todos os oficiais do 10-80 forem abatidos, o que é permitido?$c$, array[$c$Usar o botão de 10-13$c$, $c$Encerrar a ocorrência como 10-66$c$, $c$Chamar unidades ilimitadas$c$, $c$Nada, a ocorrência é perdida$c$]::text[], 0::smallint, true),
  (7, $c$Procedimento de 10-66$c$, $c$Em qual situação o 10-66 deve ser informado?$c$, array[$c$Quando acaba a gasolina da VTR$c$, $c$Quando fura apenas um pneu$c$, $c$Quando perde o visual por alguns segundos$c$, $c$Quando outra VTR o ultrapassa$c$]::text[], 0::smallint, true),
  (8, $c$Procedimento de 10-66$c$, $c$Quando é permitido retornar de um 10-66?$c$, array[$c$Crash do P1/P2, retomada de visual ou resgate, ou após primeiros socorros em vítima de atropelamento$c$, $c$Sempre que a VTR for reparada$c$, $c$Com autorização de qualquer oficial presente$c$, $c$Nunca, em nenhuma hipótese$c$]::text[], 0::smallint, true),
  (9, $c$Procedimentos de Acompanhamento$c$, $c$Qual é a regra de ultrapassagem durante o acompanhamento?$c$, array[$c$Pela esquerda, nunca em becos (salvo liberação da primária) e sempre com autorização$c$, $c$Pela direita, em qualquer local$c$, $c$Livre, desde que a sirene esteja ligada$c$, $c$Somente em becos, onde é mais seguro$c$]::text[], 0::smallint, true),
  (10, $c$Procedimentos de Acompanhamento$c$, $c$Durante uma rampa, qual tecla abaixa a frente da viatura e eleva a traseira?$c$, array[$c$SHIFT$c$, $c$CTRL$c$, $c$ESPAÇO$c$, $c$ALT$c$]::text[], 0::smallint, true),
  (11, $c$Spike$c$, $c$Em qual destes casos o uso da spike é permitido em Bahamas?$c$, array[$c$Em resgates, quando o indivíduo rampa e fura o pneu, ao cruzar a fronteira Complexo > Bahamas ou com autorização de SGT+$c$, $c$Desde o início de qualquer 10-80$c$, $c$Somente contra motocicletas$c$, $c$Somente com autorização do Comando-Geral$c$]::text[], 0::smallint, true),
  (12, $c$Acompanhamento a Pé / Aquático$c$, $c$Na falta de PFEM, o que o oficial deve fazer antes da revista?$c$, array[$c$Verbalizar que está apenas retirando a lockpick da mão$c$, $c$Aguardar a chegada de uma PFEM antes de qualquer ação$c$, $c$Liberar o indivíduo$c$, $c$Realizar a revista completa normalmente$c$]::text[], 0::smallint, true),
  (13, $c$Acompanhamento a Pé / Aquático$c$, $c$O indivíduo se joga propositalmente com o veículo na água. O que fica autorizado?$c$, array[$c$Neutralização de forma letal$c$, $c$Somente golpes físicos (socos)$c$, $c$Encerrar o acompanhamento$c$, $c$Uso da spike$c$]::text[], 0::smallint, true),
  (14, $c$Retomada de Visual$c$, $c$Após a perda de visual, por quanto tempo o indivíduo fica procurado?$c$, array[$c$Não há período mínimo: fica procurado até ser preso$c$, $c$30 minutos$c$, $c$1 hora$c$, $c$Até o fim do turno$c$]::text[], 0::smallint, true),
  (15, $c$Roadblock$c$, $c$Quando o roadblock pode ser realizado?$c$, array[$c$Quando o veículo entrou em beco sem saída e fica forçando o mesmo beco várias vezes$c$, $c$Em qualquer momento do acompanhamento$c$, $c$Somente em rodovias$c$, $c$Apenas contra motocicletas$c$]::text[], 0::smallint, true),
  (16, $c$PIT Maneuver$c$, $c$Quais condições permitem o PIT?$c$, array[$c$Fugitivo evadiu do Complexo para Bahamas, apenas na ilha, abaixo de 100 km/h, nunca em motos ou becos$c$, $c$Qualquer fuga acima de 100 km/h$c$, $c$Somente em becos$c$, $c$Contra motocicletas em baixa velocidade$c$]::text[], 0::smallint, true),
  (17, $c$Resgates$c$, $c$O que é liberado a cada resgate?$c$, array[$c$+3 unidades, além do uso de spike a partir do primeiro resgate$c$, $c$+1 unidade$c$, $c$Uso de fuzil por todos os oficiais$c$, $c$Retorno apenas da primária$c$]::text[], 0::smallint, true),
  (18, $c$Quedas de Moto$c$, $c$Uma motocicleta policial foi chutada pelo indivíduo. O que acontece com ela?$c$, array[$c$Não pode retornar ao 10-80 e é considerada 10-66 imediatamente$c$, $c$Pode retornar após reparo$c$, $c$Passa a ser a primária$c$, $c$Pode retornar com autorização de SGT+$c$]::text[], 0::smallint, true)
) as v(o, t, p, op, c, a)
where (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'ACOMP' limit 1) is not null and not exists (select 1 from public.questoes where curso_id = (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'ACOMP' limit 1));

insert into public.criterios (curso_id, ordem, nome, tipo, nota_minima, ativo, instrucoes, config)
select (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'ACOMP' limit 1), v.o, v.n, v.t, v.nm, v.a, v.i, v.cf::jsonb from (values
  (1, $c$Rampas$c$, 'repeticao', 7, true, $c$Exemplo inicial. Cada rampa tem até 3 chances; vale o melhor resultado, com desconto por chance extra usada.$c$, $c${"itens":10,"chances":3,"desconto":10,"rotuloItem":"Rampa","resultados":[{"rotulo":"Caiu certo, sem dano","pct":100},{"rotulo":"Capotou, mas não furou pneu","pct":50},{"rotulo":"Caiu certo, mas furou pneu","pct":25},{"rotulo":"Furou pneu e capotou","pct":0},{"rotulo":"Não completou a rampa","pct":0}]}$c$),
  (2, $c$Acompanhamento simulado$c$, 'checklist', 7, true, $c$Exemplo inicial baseado na apostila. Itens eliminatórios reprovam o módulo se não forem cumpridos.$c$, $c${"criterios":[{"rotulo":"Acompanhou o GPS e antecipou saídas sem modular à toa","pontos":1,"elim":false},{"rotulo":"Manteve distância de segurança (sem bater em VTR ou no acompanhado)","pontos":2,"elim":false},{"rotulo":"Ultrapassou só pela esquerda e com autorização","pontos":2,"elim":false},{"rotulo":"Informou 10-66 com motivo quando necessário","pontos":1,"elim":false},{"rotulo":"Controlou a VTR nas rampas (SHIFT/CTRL)","pontos":2,"elim":false},{"rotulo":"Usou spike, PIT e roadblock somente nas situações permitidas","pontos":2,"elim":true}]}$c$),
  (3, $c$Percurso$c$, 'checklist', 7, true, $c$Exemplo inicial: ajuste com os pontos do percurso que o batalhão usa.$c$, $c${"criterios":[{"rotulo":"Completou o percurso definido pelo avaliador","pontos":3,"elim":true},{"rotulo":"Concluiu dentro do tempo limite","pontos":2,"elim":false},{"rotulo":"Sem colisões com obstáculos ou civis","pontos":3,"elim":false},{"rotulo":"Sem furar pneus durante o trajeto","pontos":2,"elim":false}]}$c$)
) as v(o, n, t, nm, a, i, cf)
where (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'ACOMP' limit 1) is not null and not exists (select 1 from public.criterios where curso_id = (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'ACOMP' limit 1));

insert into public.materiais (curso_id, ordem, titulo, conteudo)
select (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MODMAP' limit 1), v.o, v.t, v.c from (values
  (1, $c$Modulação em acompanhamento$c$, $c$Em acompanhamento de ação fechada, a modulação deve ser **simples e efetiva**: diga qual é o veículo, onde ele está e para onde vai.
RÁDIO: Improve roxo, Central Park sentido Times.
DICA: As três informações | Veículo (modelo e cor) + local (ponto de referência) + sentido.$c$),
  (2, $c$Troca de veículo após `10-66`$c$, $c$Se você deu 10-66 de um veículo e precisa trocar para outro, module de forma rápida e sucinta:
RÁDIO: 66 do Improve roxo, alguém pra trocar comigo?
## Como a troca acontece
- Depois do pedido, espere a resposta e a modulação do veículo que vai fazer a troca.
- A troca só é efetivada quando o outro veículo chega ao 10-80 modulado.
- Com ele no 10-80, peça a modulação do outro veículo e faça a troca.
ALERTA: Nunca saia do 10-80 em que você está até a chegada do veículo que vai trocar com você.$c$),
  (3, $c$Códigos 10 mais importantes$c$, $c$CÓDIGO: 10-20 = Localização
CÓDIGO: 10-80 = Acompanhamento
CÓDIGO: 10-76 = A caminho
CÓDIGO: 10-66 = QTA da ocorrência ou mensagem
CÓDIGO: 10-31 = Roubo
CÓDIGO: 10-34 = Tráfico de drogas
CÓDIGO: 10-50 = Acidente de trânsito
CÓDIGO: 10-10 = Confronto em andamento
CÓDIGO: 10-4 = Afirmativo
CÓDIGO: 10-13 = Oficial ferido$c$),
  (4, $c$Modulação em crise$c$, $c$Em situação de crise (sequestro, código 5 etc.), seja **sucinto e calmo** na modulação.
RÁDIO: Central, visual de 10-35 (sequestro) no 10-20 do Central Park.$c$),
  (5, $c$Códigos de patrulha$c$, $c$CÓDIGO: Cód. 0 = Em patrulha (retorno à patrulha)
CÓDIGO: Cód. 1 = Baixa intensidade: sem presença criminosa nem ameaça violenta
CÓDIGO: Cód. 2 = Média intensidade: com presença criminosa, sem ameaça violenta
CÓDIGO: Cód. 3 = Grande intensidade: alto risco, com presença criminosa e ameaça violenta
CÓDIGO: Cód. 4 = Sob controle (área limpa)
CÓDIGO: Cód. 5 = Fogo aberto (código vermelho)
CÓDIGO: Cód. 6 = Averiguar área: 360º no local onde ocorreu a ocorrência$c$),
  (6, $c$Iniciando uma ocorrência$c$, $c$Ao entrar em uma ocorrência, informe à Central o que está iniciando, a natureza e o local:
RÁDIO: Central, iniciando 10-80 de um 10-34, no 10-20 da garagem grátis de Manhattan.
## Sentido e localização
- Use sempre a **rosa dos ventos** (norte, sul, leste, oeste) para informar o sentido do veículo.
- Use sempre **pontos de referência** para informar a localização.
RÁDIO: Improve segue Times Square sentido sul de Manhattan, próximo à igreja.$c$)
) as v(o, t, c)
where (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MODMAP' limit 1) is not null and not exists (select 1 from public.materiais where curso_id = (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MODMAP' limit 1));

insert into public.questoes (curso_id, ordem, topico, pergunta, opcoes, correta, ativa)
select (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MODMAP' limit 1), v.o, v.t, v.p, v.op, v.c, v.a from (values
  (1, $c$Modulação em acompanhamento$c$, $c$Como deve ser a modulação durante um acompanhamento de ação fechada?$c$, array[$c$Simples e efetiva$c$, $c$Longa e detalhada, narrando tudo o que acontece$c$, $c$Feita só pela primária; as demais VTRs nunca modulam$c$, $c$Somente quando a Central perguntar$c$]::text[], 0::smallint, true),
  (2, $c$Modulação em acompanhamento$c$, $c$Qual destas é uma modulação completa durante o acompanhamento?$c$, array[$c$"Improve roxo, Central Park sentido Times."$c$, $c$"Improve roxo."$c$, $c$"Central Park, sentido Times."$c$, $c$"Central, ele está fugindo, alguém acompanha?"$c$]::text[], 0::smallint, true),
  (3, $c$Troca de veículo$c$, $c$Você deu 10-66 de um veículo e precisa trocar para outro. Qual modulação está correta?$c$, array[$c$"66 do Improve roxo, alguém pra trocar comigo?"$c$, $c$"Central, saí do 10-80, alguém assume."$c$, $c$"10-4, estou indo embora."$c$, $c$"10-13, preciso de troca."$c$]::text[], 0::smallint, true),
  (4, $c$Troca de veículo$c$, $c$Depois de pedir a troca de veículo, quando você pode deixar o 10-80 em que está?$c$, array[$c$Só quando o veículo que vai trocar chegar ao 10-80 modulado$c$, $c$Logo depois de fazer o pedido no rádio$c$, $c$Assim que alguém responder "10-4"$c$, $c$Quando o fugitivo diminuir a velocidade$c$]::text[], 0::smallint, true),
  (5, $c$Códigos 10$c$, $c$O que significa 10-20?$c$, array[$c$Localização$c$, $c$A caminho$c$, $c$Acompanhamento$c$, $c$Afirmativo$c$]::text[], 0::smallint, true),
  (6, $c$Códigos 10$c$, $c$Qual código informa que você está a caminho?$c$, array[$c$10-76$c$, $c$10-20$c$, $c$10-66$c$, $c$10-4$c$]::text[], 0::smallint, true),
  (7, $c$Códigos 10$c$, $c$O que significa 10-34?$c$, array[$c$Tráfico de drogas$c$, $c$Roubo$c$, $c$Acidente de trânsito$c$, $c$Confronto em andamento$c$]::text[], 0::smallint, true),
  (8, $c$Códigos 10$c$, $c$Qual código indica confronto em andamento?$c$, array[$c$10-10$c$, $c$10-13$c$, $c$10-50$c$, $c$10-80$c$]::text[], 0::smallint, true),
  (9, $c$Códigos 10$c$, $c$O que significa 10-13?$c$, array[$c$Oficial ferido$c$, $c$Confronto em andamento$c$, $c$QTA da ocorrência ou mensagem$c$, $c$Acidente de trânsito$c$]::text[], 0::smallint, true),
  (10, $c$Códigos 10$c$, $c$O que significa 10-66?$c$, array[$c$QTA da ocorrência ou mensagem$c$, $c$Afirmativo$c$, $c$Oficial ferido$c$, $c$Localização$c$]::text[], 0::smallint, true),
  (11, $c$Códigos 10$c$, $c$Qual código significa "afirmativo"?$c$, array[$c$10-4$c$, $c$10-10$c$, $c$10-76$c$, $c$10-20$c$]::text[], 0::smallint, true),
  (12, $c$Modulação em crise$c$, $c$Como deve ser a modulação em situação de crise, como sequestro ou código 5?$c$, array[$c$Sucinta e calma$c$, $c$Rápida e em voz alta, repetindo várias vezes$c$, $c$Somente depois que a situação terminar$c$, $c$Detalhada, narrando cada movimento$c$]::text[], 0::smallint, true),
  (13, $c$Modulação em crise$c$, $c$Qual modulação de crise segue o padrão ensinado?$c$, array[$c$"Central, visual de 10-35 (sequestro) no 10-20 do Central Park."$c$, $c$"Socorro, tem sequestro aqui!"$c$, $c$"Central, problema grande, venham todos."$c$, $c$"10-35, 10-35, 10-35!"$c$]::text[], 0::smallint, true),
  (14, $c$Códigos de patrulha$c$, $c$O que significa Cód. 3?$c$, array[$c$Grande intensidade: alto risco, com presença criminosa e ameaça violenta$c$, $c$Média intensidade: presença criminosa sem ameaça violenta$c$, $c$Fogo aberto (código vermelho)$c$, $c$Sob controle (área limpa)$c$]::text[], 0::smallint, true),
  (15, $c$Códigos de patrulha$c$, $c$Uma ocorrência com presença criminosa, mas sem ameaça violenta, é qual código?$c$, array[$c$Cód. 2$c$, $c$Cód. 1$c$, $c$Cód. 3$c$, $c$Cód. 5$c$]::text[], 0::smallint, true),
  (16, $c$Códigos de patrulha$c$, $c$O que significa Cód. 6?$c$, array[$c$Averiguar área: 360º no local da ocorrência$c$, $c$Em patrulha$c$, $c$Sob controle (área limpa)$c$, $c$Fogo aberto$c$]::text[], 0::smallint, true),
  (17, $c$Códigos de patrulha$c$, $c$O que significa Cód. 5?$c$, array[$c$Fogo aberto (código vermelho)$c$, $c$Baixa intensidade$c$, $c$Averiguar área$c$, $c$Retorno à patrulha$c$]::text[], 0::smallint, true),
  (18, $c$Iniciando uma ocorrência$c$, $c$Qual é a modulação correta ao iniciar uma ocorrência?$c$, array[$c$"Central, iniciando 10-80 de um 10-34, no 10-20 da garagem grátis de Manhattan."$c$, $c$"Central, 10-34!"$c$, $c$"Iniciando acompanhamento, me sigam."$c$, $c$"Central, 10-76 da garagem grátis."$c$]::text[], 0::smallint, true),
  (19, $c$Sentido e localização$c$, $c$O que deve ser usado para informar o sentido em que o veículo está indo?$c$, array[$c$A rosa dos ventos (norte, sul, leste, oeste)$c$, $c$Esquerda e direita a partir da sua viatura$c$, $c$O número de quarteirões percorridos$c$, $c$As horas do relógio (ex.: "às 3 horas")$c$]::text[], 0::smallint, true),
  (20, $c$Sentido e localização$c$, $c$Como informar a localização do veículo acompanhado?$c$, array[$c$Usando pontos de referência$c$, $c$Pela cor do semáforo mais próximo$c$, $c$Pelo nome do motorista$c$, $c$Pela velocidade em km/h$c$]::text[], 0::smallint, true)
) as v(o, t, p, op, c, a)
where (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MODMAP' limit 1) is not null and not exists (select 1 from public.questoes where curso_id = (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MODMAP' limit 1));

insert into public.criterios (curso_id, ordem, nome, tipo, nota_minima, ativo, instrucoes, config)
select (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MODMAP' limit 1), v.o, v.n, v.t, v.nm, v.a, v.i, v.cf::jsonb from (values
  (1, $c$Modulação no rádio (simulação)$c$, 'checklist', 7, false, $c$Exemplo inicial, desativado. Ative se o curso de Modulação também tiver avaliação prática.$c$, $c${"criterios":[{"rotulo":"Modulou veículo, local e sentido de forma simples e efetiva","pontos":2,"elim":false},{"rotulo":"Usou pontos de referência e a rosa dos ventos","pontos":2,"elim":false},{"rotulo":"Usou os códigos 10 e de patrulha corretamente","pontos":2,"elim":false},{"rotulo":"Na troca de veículo, não saiu do 10-80 antes da chegada do outro","pontos":2,"elim":true},{"rotulo":"Manteve a modulação sucinta e calma em situação de crise","pontos":2,"elim":false}]}$c$)
) as v(o, n, t, nm, a, i, cf)
where (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MODMAP' limit 1) is not null and not exists (select 1 from public.criterios where curso_id = (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MODMAP' limit 1));
