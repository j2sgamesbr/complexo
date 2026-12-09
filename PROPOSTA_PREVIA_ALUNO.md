# Proposta · Prévia do aluno ("Ver como o aluno")

Para: instância do Claude no VS Code (que mantém o repositório).
Pedido de: Marreta | @J2Sgames (Coordenação Geral), 09/12/2026.
Base analisada: `site/js/app.js` (166 KB), `site/js/inscricao.js`, `site/js/aula.js`, `site/js/db.js` e `supabase/05_perfis_permissao.sql`, como estão no repositório hoje.

## 1. Problema

O instrutor e a supervisão não conseguem ver, de ponta a ponta, o que o aluno vai viver no curso. Hoje há só pedaços:
- a prévia de **um tópico** ao lado do editor (`editarMaterial`);
- o botão **"Ver como o aluno vê"** em `telaCurso`, que abre só o **material** numa janela (`montarMaterial`).

Nada mostra:
- a inscrição;
- as telas de espera;
- os passos;
- a **prova** como o aluno recebe (embaralhada, uma página, barra de envio);
- o **resultado** (com e sem nota, conforme `mostrar_nota`);
- os **critérios práticos** na visão de quem avalia, fora de uma aula real.

## 2. O que construir

Uma tela **Prévia do aluno**, aberta a partir do curso. Ela percorre todas as etapas usando **as mesmas telas da página do aluno** e **não salva nada**.

### 2.1 Por onde se entra

| Onde | Botão | Quem vê |
|---|---|---|
| `telaCurso` (cabeçalho) | 👁 Prévia do aluno | quem tem `conteudo.ver` ou `cursos.editar` na área do curso |
| `telaEditor` (linha de cada curso) | 👁 Prévia | quem tem `cursos.editar` |
| `telaTurma` (turma AGENDADA) | Prévia do que o aluno vai ver | quem conduz a turma |

Quando entra pela turma, a prévia usa os dados reais dela no cartão (data, horário, local, instrutor e vagas).

O botão atual "Ver como o aluno vê" pode passar a abrir a prévia já na etapa **Material**.

### 2.2 Tela (rota `#/previa/<curso_id>[?turma=<id>&etapa=<etapa>]`)

- **À esquerda:** a lista de etapas, clicável, numerada como uma linha do tempo.
- **No centro:** uma moldura com `iframe` da página do aluno. Acima dela, um seletor **Computador / Celular** (largura total ou 390 px, com moldura de aparelho).
  - O tema claro/escuro já é compartilhado pelo `localStorage` (`bpe_tema`), porque é a mesma origem.
- **À direita** (ou abaixo, no celular): a **Revisão do curso**, com os avisos automáticos da seção 2.4.
- **Faixa fixa** dentro do iframe: **"PRÉVIA · nada é salvo nem enviado"**.

### 2.3 Etapas

Cada etapa é a tela real da página do aluno, com dados simulados.

1. **Anúncio no Discord:** o modelo padrão da área, com as variáveis preenchidas. Reaproveitar `preencher` e `renderDiscord`. É opcional, mas mostra o começo da jornada.
2. **Inscrição:** o formulário (`carregar`, parte do formulário). O envio é simulado e leva à tela de inscrição confirmada (`confirmado`).
3. **Aguardando presença:** `salaDeAula` com `presente: false`.
4. **Presença confirmada:** `salaDeAula` com `presente: true` e o conteúdo ainda fechado.
5. **Material liberado:** `salaDeAula` com o `material` dos tópicos **ativos**, o mesmo `montarMaterial` da aula. Mostrar quantos tópicos estão ocultos e não aparecem para o aluno.
6. **Avaliação teórica:** `fazerProva` com as questões **ativas**, embaralhadas como no servidor.
   - Botão **"Embaralhar de novo"**.
   - O envio corrige **no navegador** e não grava prova.
7. **Resultado:** `salaDeAula` com `ultima` preenchida.
   - Seletor de cenário: **Aprovado / Reprovado / Nova tentativa liberada**.
   - Respeita `mostrar_nota`: com `false`, mostra "Avaliação enviada", como o aluno vê.
   - Abaixo, um bloco marcado **"Só na prévia · conferência do instrutor"**, com cada questão, a resposta marcada e a correta, no mesmo formato de `verProvas`.
8. **Avaliação prática (visão do avaliador):** o formulário de cada critério **ativo** (checklist ou repetição), com nota e situação ao vivo pelo `calcPratica`, **sem botão Salvar**.

### 2.4 Revisão do curso (avisos automáticos)

Ajuda a revisar conteúdo novo, como o curso MOTO, que está pendente de revisão no `HISTORICO.md`.
- Tópicos ativos, ocultos e **vazios**.
- Linhas `IMAGEM:` ou `VÍDEO:` com endereço inválido. O `renderConteudo` já gera a caixa "endereço inválido": basta contar.
- Questões ativas: **erro** se houver 0 (a prova fica bloqueada para o aluno); **aviso** se forem menos de 10.
- Questões com alternativa vazia ou repetida, ou com a mesma pergunta duas vezes.
- Critério prático ativo sem itens ou sem resultados. Checklist em que nenhum item soma pontos.
- Nota mínima e `mostrar_nota`, em texto claro ("o aluno não verá a nota").

Cada aviso leva ao item no editor (`#/curso/<id>?aba=...`).

## 3. Como implementar

### 3.1 `site/js/inscricao.js`: separar a fonte de dados (sem mudar o visual)

Hoje o arquivo chama `db.*` e `localStorage` direto, e tem estado de módulo (`token`, `chaves`, `guarda`, `minhas`, `espiao`).

- Criar `fonte` com `turmaPublica`, `inscrever`, `aulaAluno`, `provaAluno` e `enviarProva`, e `memoria` com `guarda`, `minhas` e `chaves`.
  - **Modo real:** exatamente o comportamento de hoje.
  - **Modo prévia** (`?previa=<curso_id>[&turma=<id>]`): `fonte` em memória, montada a partir de `db.previaCurso`. A `memoria` fica num objeto em RAM: **não tocar** em `bpe_aluno`, `bpe_inscrito` nem `bpe_minhas`, porque o instrutor também pode ser aluno no mesmo navegador.
- Em prévia, **não iniciar o `espiao`** (o `setInterval` de 5 s). A troca de etapa vem do painel.
- Expor `irPara(etapa, cenario)`, que monta o objeto no **mesmo formato de `aula_aluno`** (`turma`, `aluno{presente, conteudo_liberado, prova_liberada, tentativas, feitas}`, `ultima`, `material`) e chama `cartao`, `confirmado`, `salaDeAula` ou `fazerProva`.
- **Prova na prévia:**
  - embaralhar com Fisher–Yates as questões e as alternativas de cada uma, guardando a permutação;
  - corrigir com `correta` no navegador.
  - Isso só é possível porque quem está na prévia tem `conteudo.ver` (as regras do 05 já deixam ler `questoes.correta`). **O fluxo real continua 100% no servidor** (`prova_aluno` e `enviar_prova`).
- **Comunicação painel → iframe:** `postMessage({ tipo: 'previa', etapa, cenario })`. Conferir `event.origin === location.origin` dos dois lados. O iframe avisa `{ tipo: 'previa-pronta' }` e `{ tipo: 'previa-etapa', etapa }` quando o usuário avança pela própria tela (por exemplo, envia a inscrição simulada e vai para "confirmado").

### 3.2 `site/js/db.js`: uma função nova, sem SQL novo

`previaCurso(cursoId, turmaId?)` deve devolver:
- `curso`, `area`;
- `materiais` (ativos, mais a contagem de ocultos);
- `questoes` (ativas, com `correta`);
- `criterios` (ativos);
- o modelo de anúncio padrão da área;
- `turma` com o nome do instrutor, quando houver `turmaId`.

Implementação:
- **Real:** `select` normais. As políticas de `05_perfis_permissao.sql` já liberam a leitura para `conteudo.ver` e `cursos.editar` (`materiais_ler`, `questoes_ler`, `criterios_ler`).
- **Demonstração:** os mesmos dados a partir de `D`.

**Não criar RPC pública (anon) para a prévia:** ela exporia o gabarito. A prévia só funciona com sessão da equipe.

### 3.3 Página em modo prévia: exigir a equipe

`inscricao.html` é pública. Em `?previa=`, conferir `db.sessao()` e o perfil.
- Sem sessão ou sem permissão, mostrar: "A prévia é para a equipe: entre no painel e abra pelo curso."
- Mesmo forçando a URL, as regras de segurança não entregam nada a um visitante.

### 3.4 `site/js/app.js`

- Nova rota `previa` → `telaPrevia(app, cursoId, q)`, com a lista de etapas, o seletor de dispositivo, o iframe e a revisão do curso.
- O endereço do iframe é montado como os outros links (`new URL('inscricao.html?previa=...', location.href.split('#')[0])`).
- Os `?v=dev` continuam funcionando: o `inscricao.html` já carrega o JS com a versão trocada pelo workflow.
- Botões de entrada nos três lugares da tabela 2.1. Em `marcarNav`, a rota `previa` destaca "Cursos" (ou "Editor de cursos" para quem edita), como a rota `curso` já faz.
- **Prática:** hoje o formulário está dentro de `painelAula → avaliar(i, cr)` (cerca da linha 747). Extrair a parte do formulário para uma função de nível superior, `formPratica(cr, registro, { onChange })`, que devolve `{ elemento, resultado() }`.
  - O `painelAula` passa a usá-la **sem mudar o comportamento**.
  - A prévia usa a mesma função sem salvar.

### 3.5 `site/css/estilo.css`

- `.previa`: grade com etapas | moldura | revisão. No celular, vira uma coluna, com as etapas em faixa horizontal.
- `.previa-moldura` (borda, sombra) e `.previa-moldura.celular` (390 × 780, cantos arredondados).
- Faixa "PRÉVIA" dentro do `inscricao.html`, só em modo prévia (classe no `body`).

## 4. Critérios de aceite

1. Instrutor e estagiário com `conteudo.ver` abrem a prévia dos cursos da área. Quem não tem a permissão não vê o botão, e o modo prévia mostra o aviso.
2. **Nada é gravado.** Durante toda a prévia:
   - `inscricoes`, `provas` e `avaliacoes` não mudam;
   - `bpe_aluno`, `bpe_inscrito` e `bpe_minhas` não são criados nem alterados no `localStorage`.
3. **Material:** o da prévia é igual ao que o aluno recebe na aula (mesmo `montarMaterial`, só tópicos ativos).
4. **Prova:**
   - usa só questões ativas, com alternativas embaralhadas;
   - "Embaralhar de novo" muda a ordem;
   - a correção bate com o gabarito;
   - com `mostrar_nota = false`, o aluno simulado vê "Avaliação enviada", e a conferência aparece marcada como "só na prévia".
5. **Prática:** o formulário da prévia dá a mesma nota que o da aula para as mesmas marcações (mesma função `formPratica`).
6. **Aparência:** no celular (390 px), sem rolagem lateral, nos temas claro e escuro.
7. **Página real do aluno inalterada:** inscrição, espera, material, prova e resultado continuam iguais (testar uma turma de demonstração de ponta a ponta).
8. Funciona também no **modo demonstração**.

## 5. Ordem sugerida de entrega

1. Refatorar `inscricao.js` (fonte e memória), sem mudança visual. Testar que o aluno real não mudou.
2. `db.previaCurso` (real e demonstração).
3. Modo prévia no `inscricao.html`: faixa, `irPara`, prova e correção locais.
4. `telaPrevia`, botões de entrada e CSS.
5. Extrair `formPratica` e criar a etapa da prática.
6. Revisão do curso (avisos automáticos).

Não há SQL novo nem mudança nas regras de segurança. Atualize o `HISTORICO.md` (linha do tempo, decisões e pendências) quando entregar.
