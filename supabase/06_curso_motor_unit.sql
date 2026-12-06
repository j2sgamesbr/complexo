-- =====================================================================
-- Curso: Pilotagem e Condução Operacional · Motor Unit (sigla MOTO)
-- Material de estudo, avaliação teórica e avaliação prática, a partir do
-- "Manual de Pilotagem e Condução Operacional · Motor Unit".
-- Pode ser rodado mais de uma vez: só insere o que ainda não existe.
-- Rode depois dos arquivos 01 a 05 (não precisa rodar o 99 de novo).
-- =====================================================================

insert into public.cursos (area_id, nome, sigla, descricao, duracao_min, vagas_padrao, cor, nota_minima, mostrar_nota)
select a.id, $c$Pilotagem e Condução Operacional · Motor Unit$c$, 'MOTO', $c$Manual da Motor Unit: conduta, princípios de segurança, pilotagem operacional, patrulha, condução defensiva, abordagem e comunicação via rádio em Bahamas.$c$, 60, 10, '#3c7a4a', 7, false
  from public.areas a
 where a.nome = 'Cursos'
   and not exists (select 1 from public.cursos c where c.area_id = a.id and c.sigla = 'MOTO')
on conflict (area_id, nome) do nothing;

insert into public.materiais (curso_id, ordem, titulo, conteudo)
select (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MOTO' limit 1), v.o, v.t, v.c from (values
  (1, $c$Apresentação e finalidade$c$, $c$ATENÇÃO: Documento de orientação operacional | Este curso tem como objetivo preparar os novos integrantes para exercer suas funções dentro da cidade de Bahamas.
Capacitar os integrantes da **Motor Unit** para atuar de maneira organizada e eficiente nas atividades policiais, desenvolvendo conhecimentos sobre:
- Pilotagem;
- Patrulhamento;
- Comunicação;
- Procedimentos operacionais.$c$),
  (2, $c$Conduta e disciplina$c$, $c$- Respeitar superiores hierárquicos.
- Cumprir as determinações do comando.
- Respeitar os demais integrantes da corporação.
- Evitar atitudes que prejudiquem a imagem do grupamento.$c$),
  (3, $c$Princípios de segurança$c$, $c$TABELA: Preservação da vida = Priorizar a integridade das pessoas e das equipes envolvidas.
TABELA: Antecipação = Identificar perigos, prever comportamentos e manter margem de tempo e espaço para reagir.
TABELA: Controle = Manter velocidade, trajetória, distância e atenção compatíveis com o ambiente.
TABELA: Comunicação = Transmitir informações objetivas, confirmar mensagens críticas e informar alterações de risco.
TABELA: Disciplina = Seguir procedimentos, utilizar equipamentos corretamente e evitar condutas impulsivas.$c$),
  (4, $c$Pilotagem operacional$c$, $c$O piloto deverá demonstrar **domínio sobre a motocicleta** utilizada durante o serviço.
ALERTA: Responsabilidade | A pilotagem deverá ser realizada com responsabilidade, evitando manobras desnecessárias e situações que coloquem a equipe em risco.$c$),
  (5, $c$Patrulha e deslocamento$c$, $c$Durante as patrulhas, os pilotos deverão manter **organização e comunicação**.
- Respeitar a quantidade de integrantes da patrulha.
- Fazer cercos e antecipações para o desempenho da equipe.$c$),
  (6, $c$Técnicas de pilotagem e condução defensiva$c$, $c$Condução defensiva é a prática de dirigir ou pilotar de modo a **reconhecer perigos, evitar conflitos e preservar opções de resposta**. O condutor deve operar de forma previsível, sem confiar exclusivamente na atenção ou na habilidade dos demais usuários da via.
## Pilotagem de motocicleta
- **Curvas:** reduza antes da curva, mantenha trajetória estável e acelere suavemente apenas quando houver segurança.
- **Superfície:** atravesse trilhos e rampas com cautela e com o menor ângulo de risco possível.
- **Frenagem:** aplique os comandos de forma progressiva, mantendo a motocicleta equilibrada e evitando perda de desempenho no acompanhamento.$c$),
  (7, $c$Abordagem e deslocamento$c$, $c$## Abordagem
Reduza a velocidade, escolha uma posição com visibilidade, preserve distância lateral e mantenha atenção às áreas de risco antes de parar ou se aproximar.
## Deslocamento
Siga a rota autorizada, mantenha a formação ou a distância definida, evite ultrapassagens desnecessárias e reavalie o risco a cada mudança de ambiente.$c$),
  (8, $c$Comunicação via rádio$c$, $c$- A comunicação deverá ser **objetiva, clara e respeitosa**.
- Todos os integrantes deverão evitar conversas desnecessárias durante o patrulhamento.
- Informações importantes deverão ser transmitidas de maneira organizada, evitando conflitos de comunicação.$c$),
  (9, $c$Considerações finais$c$, $c$O curso tem como objetivo orientar e capacitar os pilotos da **Motor Unit**, desenvolvendo o senso de responsabilidade, disciplina e comprometimento dentro da unidade.
Serão trabalhados aspectos fundamentais para a evolução operacional dos integrantes:
- Melhoria do desempenho individual e coletivo;
- Comunicação eficiente;
- Instruções sobre utilização de rampas;
- Técnicas de adiantamento e controle da motocicleta.
A proposta é padronizar os procedimentos, aprimorar as habilidades dos pilotos e garantir uma atuação mais organizada, segura e eficiente nas operações da unidade.
FONTE: MOTOR UNIT BAHAMAS · Firmeza na Conduta, Precisão na Pilotagem.$c$)
) as v(o, t, c)
where (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MOTO' limit 1) is not null and not exists (select 1 from public.materiais where curso_id = (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MOTO' limit 1));

insert into public.questoes (curso_id, ordem, topico, pergunta, opcoes, correta, ativa)
select (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MOTO' limit 1), v.o, v.t, v.p, v.op, v.c, v.a from (values
  (1, $c$Apresentação e finalidade$c$, $c$Qual é o objetivo do curso da Motor Unit?$c$, array[$c$Preparar os novos integrantes para exercer suas funções na cidade de Bahamas$c$, $c$Habilitar os integrantes a pilotar o helicóptero do BPE$c$, $c$Substituir o Curso de Acompanhamento para quem patrulha de moto$c$, $c$Treinar pilotos para eventos e corridas na cidade$c$]::text[], 0::smallint, true),
  (2, $c$Apresentação e finalidade$c$, $c$Quais conhecimentos o curso desenvolve nos integrantes da Motor Unit?$c$, array[$c$Pilotagem, patrulhamento, comunicação e procedimentos operacionais$c$, $c$Tiro, negociação de reféns e gerenciamento de crise$c$, $c$Mecânica, customização e manutenção de motocicletas$c$, $c$Investigação, perícia e registro de boletins$c$]::text[], 0::smallint, true),
  (3, $c$Conduta e disciplina$c$, $c$Qual destas atitudes faz parte da conduta esperada de um integrante?$c$, array[$c$Respeitar superiores, cumprir as determinações do comando e respeitar os demais integrantes$c$, $c$Seguir as próprias decisões sempre que discordar do comando$c$, $c$Respeitar apenas os superiores da própria unidade$c$, $c$Cumprir as determinações do comando somente durante as operações$c$]::text[], 0::smallint, true),
  (4, $c$Conduta e disciplina$c$, $c$O que o integrante deve evitar, segundo o manual?$c$, array[$c$Atitudes que prejudiquem a imagem do grupamento$c$, $c$Confirmar mensagens críticas no rádio$c$, $c$Seguir a rota autorizada$c$, $c$Manter distância lateral na abordagem$c$]::text[], 0::smallint, true),
  (5, $c$Princípios de segurança$c$, $c$Como se aplica o princípio da Preservação da vida?$c$, array[$c$Priorizando a integridade das pessoas e das equipes envolvidas$c$, $c$Priorizando a captura do suspeito a qualquer custo$c$, $c$Evitando qualquer abordagem a suspeitos$c$, $c$Mantendo a velocidade máxima para encerrar logo a ocorrência$c$]::text[], 0::smallint, true),
  (6, $c$Princípios de segurança$c$, $c$"Identificar perigos, prever comportamentos e manter margem de tempo e espaço para reagir" descreve qual princípio?$c$, array[$c$Antecipação$c$, $c$Controle$c$, $c$Disciplina$c$, $c$Comunicação$c$]::text[], 0::smallint, true),
  (7, $c$Princípios de segurança$c$, $c$O que o princípio do Controle exige do piloto?$c$, array[$c$Velocidade, trajetória, distância e atenção compatíveis com o ambiente$c$, $c$Velocidade sempre acima da do veículo acompanhado$c$, $c$Controle do rádio pela primária durante toda a patrulha$c$, $c$Controle total da ocorrência, sem depender da equipe$c$]::text[], 0::smallint, true),
  (8, $c$Princípios de segurança$c$, $c$Pelo princípio da Comunicação, o que deve ser feito?$c$, array[$c$Transmitir informações objetivas, confirmar mensagens críticas e informar alterações de risco$c$, $c$Narrar no rádio cada movimento da patrulha$c$, $c$Comunicar apenas ao fim da ocorrência$c$, $c$Deixar a comunicação somente com o comando$c$]::text[], 0::smallint, true),
  (9, $c$Princípios de segurança$c$, $c$"Seguir procedimentos, utilizar equipamentos corretamente e evitar condutas impulsivas" descreve qual princípio?$c$, array[$c$Disciplina$c$, $c$Antecipação$c$, $c$Preservação da vida$c$, $c$Controle$c$]::text[], 0::smallint, true),
  (10, $c$Pilotagem operacional$c$, $c$Como a pilotagem deve ser realizada durante o serviço?$c$, array[$c$Com responsabilidade, evitando manobras desnecessárias e situações que coloquem a equipe em risco$c$, $c$Com manobras de destaque, para mostrar domínio da motocicleta$c$, $c$Sempre na velocidade máxima, para chegar primeiro$c$, $c$Livremente, desde que a sirene esteja ligada$c$]::text[], 0::smallint, true),
  (11, $c$Patrulha e deslocamento$c$, $c$O que os pilotos devem fazer durante as patrulhas?$c$, array[$c$Manter organização e comunicação, respeitar a quantidade de integrantes e fazer cercos e antecipações$c$, $c$Patrulhar cada um por conta própria, sem formação$c$, $c$Aumentar o número de motos sempre que possível$c$, $c$Evitar cercos, deixando essa função para as viaturas$c$]::text[], 0::smallint, true),
  (12, $c$Condução defensiva$c$, $c$O que é condução defensiva?$c$, array[$c$Pilotar de modo a reconhecer perigos, evitar conflitos e preservar opções de resposta$c$, $c$Pilotar confiando na atenção dos demais usuários da via$c$, $c$Pilotar apenas em vias sem trânsito$c$, $c$Reagir aos perigos só depois que eles acontecem$c$]::text[], 0::smallint, true),
  (13, $c$Condução defensiva$c$, $c$Qual é a técnica correta para fazer uma curva?$c$, array[$c$Reduzir antes da curva, manter trajetória estável e acelerar suavemente só quando houver segurança$c$, $c$Frear forte no meio da curva$c$, $c$Acelerar ao entrar na curva para ganhar estabilidade$c$, $c$Inclinar ao máximo e manter a velocidade$c$]::text[], 0::smallint, true),
  (14, $c$Condução defensiva$c$, $c$Como atravessar trilhos e rampas?$c$, array[$c$Com cautela e com o menor ângulo de risco possível$c$, $c$Na maior velocidade possível, para não perder o equilíbrio$c$, $c$Sempre na diagonal mais aberta possível$c$, $c$Freando forte durante a travessia$c$]::text[], 0::smallint, true),
  (15, $c$Condução defensiva$c$, $c$Como deve ser a frenagem da motocicleta?$c$, array[$c$Progressiva, mantendo a motocicleta equilibrada$c$, $c$Brusca, travando as rodas para parar mais rápido$c$, $c$Usando só o freio dianteiro$c$, $c$Somente com o freio de mão$c$]::text[], 0::smallint, true),
  (16, $c$Abordagem e deslocamento$c$, $c$Qual é o procedimento ao se aproximar para uma abordagem?$c$, array[$c$Reduzir a velocidade, escolher posição com visibilidade, preservar distância lateral e atentar às áreas de risco$c$, $c$Parar colado ao lado do suspeito para impedir a fuga$c$, $c$Chegar em alta velocidade para surpreender o suspeito$c$, $c$Parar em qualquer posição e descer imediatamente da moto$c$]::text[], 0::smallint, true),
  (17, $c$Abordagem e deslocamento$c$, $c$Durante o deslocamento, o piloto deve:$c$, array[$c$Seguir a rota autorizada, manter a formação e reavaliar o risco a cada mudança de ambiente$c$, $c$Escolher a rota mais rápida, mesmo sem autorização$c$, $c$Ultrapassar os colegas sempre que possível$c$, $c$Manter o mesmo nível de risco do início ao fim do trajeto$c$]::text[], 0::smallint, true),
  (18, $c$Comunicação via rádio$c$, $c$Como deve ser a comunicação via rádio?$c$, array[$c$Objetiva, clara e respeitosa$c$, $c$Longa e detalhada$c$, $c$Informal e descontraída$c$, $c$Feita apenas pelo comandante da patrulha$c$]::text[], 0::smallint, true),
  (19, $c$Comunicação via rádio$c$, $c$Durante o patrulhamento, o que deve ser evitado no rádio?$c$, array[$c$Conversas desnecessárias$c$, $c$Informar alterações de risco$c$, $c$Confirmar mensagens críticas$c$, $c$Transmitir informações importantes$c$]::text[], 0::smallint, true),
  (20, $c$Considerações finais$c$, $c$Quais aspectos o curso trabalha para a evolução operacional dos integrantes?$c$, array[$c$Desempenho individual e coletivo, comunicação, uso de rampas, adiantamento e controle da motocicleta$c$, $c$Apenas a velocidade máxima de cada piloto$c$, $c$Somente a manutenção das motocicletas$c$, $c$Apenas o uso de armamento sobre a moto$c$]::text[], 0::smallint, true)
) as v(o, t, p, op, c, a)
where (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MOTO' limit 1) is not null and not exists (select 1 from public.questoes where curso_id = (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MOTO' limit 1));

insert into public.criterios (curso_id, ordem, nome, tipo, nota_minima, ativo, instrucoes, config)
select (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MOTO' limit 1), v.o, v.n, v.t, v.nm, v.a, v.i, v.cf::jsonb from (values
  (1, $c$Rampas$c$, 'repeticao', 7, true, $c$Exemplo inicial baseado no manual. Cada rampa tem até 3 chances; vale o melhor resultado, com desconto por chance extra usada. Ajuste a quantidade de rampas no editor.$c$, $c${"itens":5,"chances":3,"desconto":10,"rotuloItem":"Rampa","resultados":[{"rotulo":"Caiu certo, sem dano","pct":100},{"rotulo":"Caiu, mas perdeu o controle","pct":50},{"rotulo":"Caiu da moto","pct":0},{"rotulo":"Não completou a rampa","pct":0}]}$c$),
  (2, $c$Pilotagem e condução defensiva$c$, 'checklist', 7, true, $c$Exemplo inicial baseado no manual. Itens eliminatórios reprovam o módulo se não forem cumpridos.$c$, $c${"criterios":[{"rotulo":"Reduziu antes das curvas, manteve trajetória estável e acelerou suavemente","pontos":2,"elim":false},{"rotulo":"Frenagem progressiva, mantendo a moto equilibrada","pontos":2,"elim":false},{"rotulo":"Atravessou trilhos e rampas com cautela e menor ângulo de risco","pontos":2,"elim":false},{"rotulo":"Não fez manobras desnecessárias","pontos":2,"elim":false},{"rotulo":"Sem quedas e sem colisões com VTR, colegas ou civis","pontos":2,"elim":true}]}$c$),
  (3, $c$Patrulha, deslocamento e abordagem$c$, 'checklist', 7, true, $c$Exemplo inicial baseado no manual: simule uma patrulha em formação seguida de uma abordagem.$c$, $c${"criterios":[{"rotulo":"Manteve a formação e a distância definida","pontos":2,"elim":false},{"rotulo":"Seguiu a rota autorizada, sem ultrapassagens desnecessárias","pontos":2,"elim":false},{"rotulo":"Fez cercos e antecipações quando necessário","pontos":2,"elim":false},{"rotulo":"Na abordagem: reduziu a velocidade, posição com visibilidade e distância lateral","pontos":2,"elim":false},{"rotulo":"Reavaliou o risco a cada mudança de ambiente","pontos":2,"elim":false}]}$c$),
  (4, $c$Comunicação via rádio$c$, 'checklist', 7, true, $c$Exemplo inicial baseado no manual: avalie a comunicação durante a patrulha simulada.$c$, $c${"criterios":[{"rotulo":"Comunicação objetiva, clara e respeitosa","pontos":3,"elim":false},{"rotulo":"Evitou conversas desnecessárias","pontos":2,"elim":false},{"rotulo":"Transmitiu as informações de forma organizada e confirmou mensagens críticas","pontos":3,"elim":false},{"rotulo":"Informou alterações de risco","pontos":2,"elim":false}]}$c$)
) as v(o, n, t, nm, a, i, cf)
where (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MOTO' limit 1) is not null and not exists (select 1 from public.criterios where curso_id = (select c.id from public.cursos c join public.areas a on a.id = c.area_id where a.nome = 'Cursos' and c.sigla = 'MOTO' limit 1));

-- conferência: deve mostrar 1 linha com 9 materiais, 20 questões e 4 critérios
select c.nome,
       (select count(*) from public.materiais m where m.curso_id = c.id) as materiais,
       (select count(*) from public.questoes x where x.curso_id = c.id) as questoes,
       (select count(*) from public.criterios k where k.curso_id = c.id) as criterios
  from public.cursos c where c.sigla = 'MOTO';
