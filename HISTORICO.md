# Histórico do projeto · Plataforma BPE · Complexo

Registro do que foi construído, das decisões tomadas e do que falta, para dar continuidade sem perder contexto.
Leia junto com o `README.md`, que é o manual de instalação e de uso.

Responsável: **Marreta | @J2Sgames** (Coordenação Geral).
Última atualização: **21/12/2026** (conta única e Pessoas).

---

## 1. Visão geral

Plataforma web do BPE (Batalhão de Polícia Estadual) para o servidor de FiveM RP **Complexo**:
- equipe com funções e permissões por área (Cursos, Academy);
- agenda e programação de turmas, anúncios e lembretes no Discord;
- inscrição pública dos alunos;
- sala de aula: presença, material, avaliação teórica e prática;
- relatórios;
- editor de cursos;
- página inicial com o acesso único do policial (Plataforma BPE);
- Gerador de R.O. com controle de uso;
- eventos com registro de R.O.s, conferência e ranking;
- BPE Central: cópia do conteúdo da Central do Discord, feita pelo bot do Discord.

| Item | Onde |
|---|---|
| Site (painel da equipe) | https://j2sgamesbr.github.io/complexo/ · link curto **https://tinyurl.com/bpecomplexo** |
| Gerador de R.O. | https://j2sgamesbr.github.io/complexo/ro.html · link curto **https://tinyurl.com/bpecomplexo-ro** |
| Repositório (público) | https://github.com/j2sgamesbr/complexo (ramo `main`) |
| Pasta local | `D:\ClaudeWork\Plataforma BPE` (raiz do repositório; até 21/12/2026 em `D:\Jogos\GTA RP\Complexo\BPE\plataforma`) |
| BPE Central | https://j2sgamesbr.github.io/complexo/#/central |
| Bot do Discord (envia a Central) | `D:\ClaudeWork\Discord BPE\bot_atendimento` (Cloudflare Worker `bpe-atendimento`); veja a seção 3.2.1 do `HISTORICO.md` de lá |
| Banco | Supabase, projeto `vrjbgdulbklpfodpyvuk` (https://vrjbgdulbklpfodpyvuk.supabase.co) |

Os links curtos foram criados no TinyURL **sem conta**. Eles não podem ser editados e não mostram estatísticas, mas valem para sempre.

## 2. Arquitetura

- **Site estático** em `site/` (HTML, CSS e JavaScript puro em módulos, sem etapa de build), publicado no **GitHub Pages** pelo workflow `.github/workflows/pages.yml` a cada push no `main`.
  - No GitHub, **Settings → Pages → Source** deve estar em **GitHub Actions**.
  - O workflow troca `?v=dev` pelo código do commit nos `.html` e `.js`. Isso obriga o navegador a baixar a versão nova a cada publicação. O próprio `index.html` pode ficar até 10 minutos em cache: o Ctrl+F5 resolve.
- **Banco Supabase**: tabelas com regras de segurança (RLS), funções em SQL e PL/pgSQL, `pg_cron` para os lembretes e `pg_net` para chamar os webhooks do Discord. O Storage tem a pasta pública `materiais`, para as imagens do material.
- **Chave do site**: `site/config.js` tem a URL e a chave **publishable** (`sb_publishable_...`), que é pública por natureza. Com a chave vazia, o site roda em **modo demonstração**, com dados de exemplo só no navegador.
  - **Nunca** colocar a `service_role` no site.
- **supabase-js `@2`** (a versão 2 mais recente), carregado do jsDelivr em `site/js/db.js`. **Não fixar 2.45.4**: a chave publishable precisa de versão recente, principalmente no tempo real.
- Arquivos principais:
  - `site/js/app.js`: o painel inteiro;
  - `site/js/db.js`: acesso aos dados, tanto o real quanto o de demonstração;
  - `site/js/aula.js`: montagem do material e notas;
  - `site/js/inscricao.js`: página do aluno;
  - `site/js/discord.js`: prévia no estilo do Discord (`renderDiscord`), usada nos anúncios e na BPE Central;
  - `site/js/ro-acesso.js`: portão do Gerador de R.O. (sem acesso, manda para a página inicial);
  - `site/ro.html`: o gerador.

### SQL: ordem de execução

Rodar à mão no **Supabase → SQL Editor**, um arquivo de cada vez, nesta ordem:

1. `01_etapa1.sql`: equipe, agenda, inscrições, Discord, lembretes.
2. `02_etapa2_aula.sql`: aula, material, provas, avaliação prática, conteúdo migrado. **A versão final da função `inscrever` fica aqui** (o 01 não a cria mais).
3. `03_gerador_ro.sql`: cadastro com senha e controle do Gerador de R.O.
4. `04_editor_cursos.sql`: histórico de alterações, imagens (Storage), duplicar curso.
5. `05_perfis_permissao.sql`: perfis de permissão e exclusão de pessoas. **Ele reescreve as regras de segurança do 01 ao 04.**
6. `06_curso_motor_unit.sql`: só dados. Cria o curso **Pilotagem e Condução Operacional · Motor Unit** (sigla `MOTO`) com material, avaliação teórica e prática. Só insere o que ainda não existe, e não precisa rodar o 99 depois dele.
7. `07_eventos.sql`: eventos (tabelas `eventos` e `evento_registros`, funções `ev_*` para o policial, que usam a chave do cadastro do Gerador de R.O.) e as permissões `eventos.validar` e `eventos.gerir`. Redefine `catalogo_permissoes()`; o `05` foi atualizado com as mesmas chaves.
8. `08_acesso.sql`: `plat_entrar` e `plat_criar`, o acesso único da página inicial (usam o `ro_entrar` por dentro).
9. `09_central.sql`: BPE Central (tabelas `central_itens`, `central_secoes`, `central_config`; funções `central_conteudo` e `central_sincronizar`). O hash do token do bot é gravado à parte (comando no fim do arquivo; o valor fica em `D:\ClaudeWork\Discord BPE\bot_atendimento\segredo_plataforma.env.txt`, fora do repositório).
10. `10_central_visibilidade.sql`: o que aparece na BPE Central (tabela `central_ocultos`, `central_gestao()` para a Coordenação Geral; `central_conteudo` passa a filtrar).
11. `11_pessoas.sql`: conta única e gestão de pessoas (ligação `perfis.ro_id`, cargos da plataforma em `perfis.cargo_id`, `plat_entrar`/`plat_criar` novos, `pessoas_lista`, `pessoa_*`, `minha_conta_unir`). Redefine `catalogo_permissoes()` (o 05 e o 07 têm a mesma lista), `eu_ativo`, `tenho`, `tenho_algum`, `protege_perfil`, `novo_usuario` e `central_gestao`.
12. `12_unidades.sql`: unidades do BPE (`unidades`, `perfis_unidades`, `cursos_unidades`, `cursos.criado_por`), `posso_editar_curso`, `curso_definir_unidades`, `pessoa_definir_unidades`. Redefine as regras de escrita de `cursos`, `materiais`, `questoes`, `criterios`, `posso_editar_arquivo` e `duplicar_curso`.
13. `99_permissoes.sql`: libera as tabelas para quem está logado e, em seguida, reaplica as colunas protegidas e fecha as funções auxiliares para visitantes. **Sempre por último.**

Regra: **se rodar de novo qualquer arquivo anterior, rode em seguida os arquivos posteriores até o 99.** Todos podem ser rodados de novo sem perder dados.

Não há Supabase CLI no PC nem a senha do banco aqui: o SQL é sempre colado no SQL Editor.

### Configuração do Supabase (feita)

- **Authentication → Email**: provedor ligado e **Confirm email desligado**. Quem entra só com usuário usa `usuario@bpe.local` por trás.
- **Authentication → URL Configuration → Site URL**: `https://j2sgamesbr.github.io/complexo/`.
- **Allow new users to sign up**: ligado. O primeiro cadastro virou Coordenação Geral (Marreta, passaporte 11323).

## 3. Linha do tempo (04 a 21/12/2026)

1. **Etapa 1 publicada.** O repositório foi montado na pasta `plataforma`, com o site em `site/` e o deploy pelo workflow. O README original mandava publicar a raiz, onde não há `index.html`.
   - Chave publishable no `config.js` e supabase-js `@2`.
   - Push liberado ao adicionar a conta **Jsilveira1** (credencial do Windows) como colaboradora do repositório `j2sgamesbr/complexo`.
2. **Permissões de tabela.** O projeto do Supabase não dá acesso automático às tabelas criadas por SQL. Criado o `99_permissoes.sql` (grants para `authenticated` e privilégios padrão para tabelas futuras).
3. **Etapas 2 a 4 integradas** (aula, relatórios, Gerador de R.O., editor de cursos e importação de arquivos Word com mammoth.js), vindas da outra instância do Claude. Correções aplicadas na integração:
   - **Inscrição:** alterar ou desistir de uma inscrição exige a chave dela, que fica no aparelho do aluno. Antes, quem sabia o passaporte de alguém podia cancelar a vaga dele. Novo parâmetro `p_chave`.
   - **Rodar o 01 de novo** não desfaz mais o 02.
   - **`enviar_prova`:** respostas vazias ou não inteiras contam como em branco.
   - **Storage:** visitantes não listam a pasta de imagens.
4. **Gerador de R.O. com senha pessoal**:
   - criada no primeiro acesso, guardada como hash bcrypt (`pgcrypto`);
   - 5 erros travam o passaporte por 15 minutos;
   - "Esqueci minha senha" com instruções;
   - a Coordenação pode **Redefinir senha** (usa a coluna `reentrada_liberada`) e **Excluir** cadastro;
   - a função `ro_entrar` devolve `{erro}` em vez de exceção, para a contagem de tentativas ficar gravada.
5. **Perfis de permissão** (`05_perfis_permissao.sql`):
   - catálogo de 13 permissões e perfis editáveis. Supervisor, Instrutor e Estagiário vêm de fábrica;
   - ajustes individuais por área (`extras`/`removidas`);
   - funções `tenho(perm, area)` e `tenho_algum(perm)`;
   - todas as regras de segurança reescritas;
   - **Excluir pessoa**, só para a Coordenação e só para quem nunca deu aula.
   - No painel: tela **Perfis de permissão**, e a **Equipe** com perfil por área e o botão ⚙.
6. **Cache do navegador** resolvido com a versão nos arquivos. A engrenagem ⚙ fica sempre visível, com explicação quando está desativada.
7. **Links curtos** criados no TinyURL.
8. **Gerador de R.O. redesenhado** (`site/ro.html`), com a mesma identidade do painel (azul-marinho e dourado):
   - **blocos com índice** de etapas: cada bloco mostra ✓ quando preenchido e um resumo, e pode ser recolhido (fica salvo em `gerador_ro_ui_v1`);
   - **busca de ocorrência** com Enter, lista de **usadas recentemente**, e a lista some depois da escolha (botão "Trocar");
   - aviso **"Falta: ..."** acima do texto, com atalho para o bloco;
   - Código Penal: a lista completa só aparece ao buscar ou em "Ver lista completa";
   - formato do tablet (separador e compacto) foi para "Formato para o tablet", embaixo do texto;
   - **responsivo**: 3 colunas em tela larga, 2 colunas com faixa de etapas em tela média e, no celular, abas Preencher/Relatório com o botão Copiar fixo embaixo;
   - **Configurações em abas com formulários** (Meus dados, Unidades com emotes, Ocorrências, Código Penal, Regiões), com "Editar como texto" para quem prefere colar listas.
   - O texto gerado, o `gerador_ro_cfg_v1` e os pontos que o `ro-acesso.js` usa (`#btnCopy`, `[data-copy]`, `#pmF`, `#occBox`, `#btnNovo` dentro do `header`) não mudaram. Conferido com 9 cenários antes/depois: texto idêntico.
9. **Curso da Motor Unit** (06/12/2026), feito a partir do PDF "Manual de Pilotagem e Condução Operacional · Motor Unit", no mesmo padrão do Acompanhamento:
   - 9 seções de material, incluindo a tabela de princípios de segurança;
   - 20 questões de 4 alternativas, embaralhadas como nas outras provas;
   - prática com 4 critérios iniciais: Rampas (5 rampas × 3 chances), Pilotagem e condução defensiva (queda ou colisão elimina), Patrulha/deslocamento/abordagem, e Comunicação via rádio. Podem ser ajustados no editor.
   - O conteúdo também entrou no modo demonstração (`conteudo-demo.js` e `db.js`).
   - **SQL rodado no Supabase em 06/12/2026**, com a conferência certa: 9 materiais, 20 questões e 4 critérios.
   - Falta: a equipe da Motor Unit revisar o conteúdo e ajustar os critérios práticos no editor.
   - **Para curso novo a partir de apostila:** gerar um SQL só de dados, no mesmo formato do `06`, com guarda `not exists` pela sigla.

10. **Prévia do aluno** (09/12/2026), conforme o `PROPOSTA_PREVIA_ALUNO.md`. Tela `#/previa/<curso>[?turma=&etapa=]`, que percorre a jornada do aluno com as **telas reais** da página do aluno, sem salvar nada:
   - **Entradas:** "👁 Prévia do aluno" no curso, "👁 Prévia" no Editor de cursos e "Prévia do que o aluno vai ver" na turma agendada (essa usa os dados reais da turma). O antigo "Ver como o aluno vê" abre a prévia já no Material.
   - **8 etapas:** anúncio no Discord, inscrição (envio simulado), aguardando presença, presença confirmada, material liberado, avaliação teórica (embaralhada, com "Embaralhar de novo"), resultado (cenários Aprovado / Reprovado / Nova tentativa / a prova enviada na prévia, mais a conferência das respostas "só na prévia") e avaliação prática na visão do avaliador, sem Salvar.
   - **Moldura:** a página do aluno abre num iframe em `inscricao.html?previa=<curso>`, com faixa "PRÉVIA · nada é salvo nem enviado", seletor Computador / Celular (390 px) e o tema do painel valendo lá dentro.
   - **Revisão do curso** com avisos automáticos: tópicos ocultos ou vazios, imagem/vídeo com endereço inválido, 0 ou menos de 10 questões, alternativa vazia ou repetida, pergunta repetida, critério sem itens ou que nunca soma pontos. Cada aviso abre o item no editor.
   - **Código:**
     - `inscricao.js` separou a fonte de dados (`fonte`) e a memória do aluno (`memoria`). No modo real, o comportamento é o de antes.
     - `db.previaCurso` é uma função só, montada com as leituras que já existiam, e vale para o banco e para a demonstração.
     - O formulário da prática virou `formPratica`, usado pela aula e pela prévia.
   - **Sem SQL novo** e sem mudança nas regras de segurança.
   - Testado no modo demonstração:
     - nenhuma inscrição, prova ou avaliação gravada durante a prévia;
     - `bpe_aluno`, `bpe_inscrito` e `bpe_minhas` intactos;
     - a correção bate com o gabarito;
     - sem rolagem lateral a 390 px;
     - quem não tem permissão não vê o botão e recebe o aviso;
     - a página real do aluno e o lançamento da prática na aula funcionam como antes.

11. **Página inicial e Eventos** (20/12/2026). Ideia: evento de patrulha em Bahamas com premiação (dinheiro do jogo) para quem mais prende, validado pelo número do R.O., aberto também ao contingente do CPX, que não está no Discord do BPE.
   - **Página inicial `#/`:** brasão à esquerda; boas-vindas e menu à direita (BPE, BPE Central, Cursos, Gerador de R.O., Eventos). Sem login, clicar em qualquer item, menos Cursos, abre o login do policial (o cadastro do gerador). BPE e BPE Central ainda estão "em construção". Cursos leva ao login da equipe em `#/entrar`, como antes. Na barra da equipe entrou "Página inicial".
   - **Eventos:** área própria em `#/evento`, com as abas **Participar** (policial) e **Gerenciar eventos** (`#/evento/gerir`, equipe com `eventos.validar`/`eventos.gerir`), separada do painel de cursos a pedido do Jefferson. O link antigo `#/eventos` redireciona. Banco no `07_eventos.sql` (rodado em 20/12/2026).
   - **Gerar postagem** do evento: o editor de anúncio dos cursos (`editorAnuncio`) passou a aceitar outras variáveis; modelos de lançamento, parcial e resultado com prévia do Discord e Copiar. Sem SQL: o texto editado fica no `localStorage` (`bpe_ev_post_<evento>_<tipo>`).
   - **Atualizar cadastro** do policial (patente e nome, confirmando com a senha), pelo próprio `ro_entrar`: sem SQL novo. O "Você" do gerador acompanha se ainda estava no formato automático.
   - Testado no modo demonstração: 33 verificações (página inicial, login, registro, duplicado, link inválido, apagar, validar, recusar com motivo, busca, criar evento, rascunho invisível, celular a 390 px), sem erro de JavaScript. Prévia do aluno, página do aluno e Gerador de R.O. continuam iguais.

12. **BPE Central e acesso único** (20 e 21/12/2026).
   - **Problema relatado:** não dava para criar um usuário de teste. No banco o cadastro novo funcionava (testado em 21/12 com o passaporte `TESTE-CLAUDE`, que pode ser apagado no painel do R.O.); a causa provável era a tela que misturava entrar e criar, com o preenchimento automático do navegador trocando o passaporte e a senha pelos salvos.
   - **Acesso único na página inicial** (`08_acesso.sql`): abas "Entrar" (passaporte e senha, passaporte lembrado) e "Criar cadastro" (com a senha repetida, `autocomplete=new-password`). O gerador (`ro-acesso.js`) não tem mais formulário: manda para `index.html#/?volta=ro.html`. Textos falam em "Plataforma BPE", não em "cadastro do gerador".
   - **BPE Central** (`09_central.sql` + `src/plataforma.js` no bot): cópia da categoria "💻 BPE - Central" do Discord, atualizada pelo bot a cada edição, pelo `/central plataforma` e uma vez por dia. O bot só envia com o token (o banco guarda o hash). Imagens por link assinado (HMAC) do Worker, que busca a imagem atual no Discord; links do Imgur no texto também aparecem.
   - Testado no modo demonstração: acesso (17 verificações), BPE Central (14), página inicial e eventos, postagem, página do aluno e Gerador de R.O. (9 cenários, sem diferença). No bot: `test/plataforma.mjs` e o simulador (266 chamadas).

13. **Ajustes da BPE Central e do brasão** (21/12/2026).
   - Blocos de código de uma linha do Discord (os anúncios `/pmsms`) apareciam vazios: o `renderDiscord` passou a entendê-los. Botão Copiar em cada bloco; links do Discord para outra mensagem da Central levam à mensagem no site.
   - **Gerenciar o que aparece** (`10_central_visibilidade.sql`): a Coordenação Geral oculta seção, tópico ou mensagem para os policiais, na própria página. Abas sem conteúdo visível somem para o policial.
   - Brasão da página inicial: "Batalhão de Polícia Estadual" numa linha e "Bahamas - Complexo" na de baixo (`SUBTITULO` e `LOCAL` no `config.js`).

14. **Pasta do projeto** (21/12/2026): o repositório passou para `D:\ClaudeWork\Plataforma BPE`, junto dos outros projetos, com um `CLAUDE.md`. Apagadas as cópias antigas (`plataforma-bpe\` e os dois zips de 04/12), que não tinham nada além do que já está no repositório.

15. **Conta única e Pessoas** (21/12/2026). Pedido do Jefferson: a gestão era só dos cursos; faltava decidir, para a plataforma inteira, quem é só usuário, quem é da área de cursos e quem é Coordenação.
   - **Uma conta só (passaporte e senha):** cada cadastro de policial (`ro_usuarios`) ganha uma conta de login do Supabase, ligada por `perfis.ro_id`. Ao entrar, `plat_entrar` confere a senha, acerta a senha da conta ligada (senha + sufixo fixo `Bpe#2026`, porque o Supabase exige 6 caracteres; o mesmo em `senha_auth()` e no `db.js`) e o site entra nela. Sem conta ainda, o site cria (`signUp` com a chave do cadastro) e o gatilho `novo_usuario` liga.
   - **Cadastro novo = policial** (decisão do Jefferson): sem cargo, a conta não lê nada da equipe (`eu_ativo` passou a exigir algum cargo).
   - **Pessoas** (só Coordenação Geral e cargos com `pessoas.*`): lista única e ficha com acesso, cargo na plataforma e perfil por área. **Equipe** continua como a tela da equipe de cursos por área (a pedido do Jefferson), agora mostrando só quem já é da equipe, com "mostrar também quem ainda não é".
   - **Cargos da plataforma:** `perfis_permissao.escopo = 'PLATAFORMA'`, só com permissões da plataforma; prontos: Supervisão da plataforma e Equipe de eventos. Permissões novas: `pessoas.ver`, `pessoas.gerir`, `central.gerir` (a gestão da Central deixou de ser só da Coordenação).
   - **Contas antigas** (usuário e senha) entram por `#/entrar?antiga=1` e se unem pelo aviso do painel (`minha_conta_unir`, pede passaporte e senha da Plataforma) ou pela Coordenação em Pessoas (`pessoa_unir`). "Solicitar acesso" saiu.
   - Tela do Gerador de R.O. no painel ficou só com o acompanhamento; bloquear, redefinir senha e excluir ficam em Pessoas.
   - Testado no modo demonstração: 44 verificações (cadastro novo, cargo, área, confirmação da Coordenação, menu por cargo, bloqueio, Central, união pela própria pessoa e pela Coordenação, cargos e perfis, excluir, Equipe do supervisor, regressão das telas), sem erro de JavaScript; Gerador de R.O. abre com o acesso guardado; sem rolagem lateral a 390 px.

16. **Revisão de segurança** (21/12/2026), depois da conta única. Testado no banco publicado, sem login: nenhuma tabela é lida; as funções públicas (inscrição, aula, prova, eventos, Central, login) recusam pedidos inválidos; a prova não entrega o gabarito; nenhum segredo no histórico do repositório. Corrigido:
   - **Vazamento antigo:** o `99` liberava de novo todas as colunas de `ro_usuarios` para quem está logado (a chave de sessão e o hash da senha ficavam legíveis para quem tem `ro.ver`, como o Supervisor). O `99` agora reaplica as restrições de coluna (e as da Central e do histórico do editor) **depois** do grant geral.
   - **Conta interna criada por fora:** `plat_conta` não religa mais uma conta com o e-mail interno sem ligação (quem a criou podia ficar com a sessão aberta); sem cargo nem aula, ela é apagada e o site cria outra.
   - **Redefinir senha / bloquear:** quem não é da Coordenação só mexe em quem é só policial (`so_policial`), para ninguém tomar o cargo de outro redefinindo a senha e se cadastrando antes.
   - Funções auxiliares das regras deixaram de ser chamáveis por visitantes (lista no `99`).
   - Planilhas exportadas: texto que começa com `=`, `+`, `-` ou `@` não vira fórmula no Excel.
   - Testes no modo demonstração: os 44 cenários da conta única, a página do aluno, a área do aluno, a prévia e a turma; sem erro de JavaScript.

17. **Unidades nos cursos** (29/12/2026). Pedido do Jefferson: cada curso é de uma ou mais unidades (Acompanhamento da Interceptor, Motor Unit da GTM, curso da SWAT só pela SWAT); a equipe pode ver todos, mas só a unidade responsável edita. Feito:
   - Lista de **Unidades do BPE** em Cargos e perfis (Interceptor, ASU, GTM e SWAT já criadas).
   - **Pessoas → ficha → Unidade no BPE**: a Coordenação Geral marca a unidade de cada pessoa (pode ser mais de uma).
   - **Dados do curso → Unidades responsáveis**: uma ou mais. Editar exige "Editar cursos" na área **e** ser de uma das unidades. Curso sem unidade: só a Coordenação. Criar curso exige ter unidade.
   - Quem edita um curso pode dividi-lo com outra unidade, mas só tira a própria e precisa manter pelo menos uma sua.
   - O SQL já marcou o Acompanhamento na Interceptor e a Motor Unit na GTM; os outros cursos ficaram sem unidade.
   - Testado no modo demonstração (23 cenários de unidade, mais os 44 da conta única e as telas do aluno), sem erro de JavaScript.
   - SQL rodado e site publicado em 29/12/2026; o Jefferson já marcou as unidades das pessoas e dos cursos.
18. **Gerador de R.O.: Escalação e botão Início** (29/12/2026).
   - Botão **🏠 Início** no topo do gerador (volta à página inicial).
   - Nova aba **🚔 Escalação**, ao lado do PM: de 1 a 4 carros dos suspeitos (veículo, cor e placa) e, em cada um, os policiais que acompanham, com a unidade escolhida numa lista (BPE e 1º BPM Complexo, das Configurações). Gera uma mensagem única para o chat da polícia (`/pm`), por exemplo: `ESCALAÇÃO | CARRO 1 - R34 PRETO PLACA XXX000: Antonio Marreta (ASU), Daniel Greco (Interceptor) | RÁDIO: 908`. Com mais de um carro, também dá para copiar um carro por vez. O gerador lembra a unidade de cada policial já escalado neste aparelho.
   - As unidades do BPE no gerador passaram a ser Interceptor, ASU, GTM e SWAT (quem já usava ganhou Interceptor e GTM). O copiar da escalação conta como "mensagem" no controle de uso.
   - Sem SQL novo. Testado no modo demonstração (18 verificações, R.O. e PM sem mudança, celular a 390 px), sem erro de JavaScript.

## 4. Decisões que valem daqui para frente

- **Eventos:**
  - separados do Gerador de R.O.: o evento não pergunta nada dentro do gerador, para quem usa o gerador no CPX não bagunçar o controle;
  - o policial se identifica pelo cadastro do gerador, mas registrar no evento não conta como uso do gerador;
  - o crédito é de quem registra o R.O. (o mesmo número só entra uma vez por evento);
  - só conta o que a equipe validou;
  - o ranking mostrado aos policiais não tem passaporte de ninguém.
- **BPE Central:** procedimentos e manuais são para policiais, com o acesso da Plataforma BPE. Estratégias táticas não entram na plataforma; ficam nos canais de cada unidade no Discord. **O Discord é a fonte:** a plataforma só lê o que o bot copia; editar continua sendo no Discord. Imagens novas: preferir ShareX/Imgur (link no texto), que não expira.
- **BPE Central, o que aparece:** quem decide é a Coordenação Geral, na página da Central. O bot sempre copia tudo; ocultar não apaga nada e vale nas próximas cópias.
- **Acesso:** uma tela só, na página inicial, com "Entrar" e "Criar cadastro" separados. Nenhuma área tem login próprio; todas mandam para a página inicial com `?volta=`.
- **Conta única:** todo mundo entra com passaporte e senha. Cadastro novo é policial; cargos só a Coordenação Geral dá, em **Pessoas**. A equipe de cada área de cursos continua na tela **Equipe**. A senha da conta de login nunca é trocada à parte: ela é acertada a cada entrada.
- **Unidades:** quem edita um curso é decidido pela unidade (`posso_editar_curso`), além da permissão "Editar cursos" na área. Ver continua livre para a equipe. Programar turmas e anúncios **não** dependem da unidade (só a edição do curso). Regra nova que mexa em curso: use `posso_editar_curso`, não `tenho('cursos.editar', …)`.
- **Redefinir senha** de alguém com cargo: avise a pessoa para criar a senha nova logo, porque até lá quem usar "Criar cadastro" com aquele passaporte define a senha.

- **Permissões:**
  - personalização **por área**;
  - **só a Coordenação Geral** edita perfis;
  - quem tem "Montar a equipe da área" só atribui permissões que ele próprio tem e não nomeia gestores de equipe;
  - excluir pessoa **só se ela nunca deu aula**; caso contrário, Bloquear.
- **Colunas protegidas** (`ro_usuarios.chave` e `senha_hash`, tabelas da Central): o `99` faz um grant geral e depois reaplica as restrições. Tabela nova com coluna secreta: acrescente a restrição no fim do `99`.
- **Função auxiliar nova** usada nas regras: acrescente o nome na lista do fim do `99` (visitantes não chamam).
- **A segurança fica no banco (RLS e funções)**, não só na tela. Toda permissão nova precisa:
  - entrar em `catalogo_permissoes()` no SQL;
  - entrar em `PERMISSOES` no `app.js`;
  - ser usada nas regras.
- **Gerador de R.O.:** entrada pela página inicial (passaporte e senha). O aparelho lembra o login até a pessoa clicar em "sair".
- **Textos para o usuário** em português claro, sem jargão técnico.
- **Prévia do aluno:**
  - Só funciona com a sessão da equipe (`conteudo.ver` ou `cursos.editar` na área do curso).
  - **Não criar função pública (anon) para ela**, porque exporia o gabarito.
  - Em prévia, a página do aluno não usa o `localStorage` do aluno, não liga a atualização automática e corrige a prova no navegador. O fluxo real continua 100% no servidor.
  - Mudou a página do aluno? Confira também a prévia: são as mesmas telas.

## 5. Como trabalhar no projeto

- **Publicar:** `git add . && git commit -m "..." && git push` dentro de `D:\ClaudeWork\Plataforma BPE`. O deploy leva cerca de 1 minuto; acompanhe na aba **Actions**.
- **Quando houver SQL novo:** rode o SQL no Supabase **antes** de publicar o site que depende dele.
- **Testar sem mexer no banco:** sirva uma cópia de `site/` com `SUPABASE_ANON_KEY: ''` (modo demonstração) e abra no navegador. O modo demonstração tem regras de permissão simplificadas: as regras completas só valem no banco real.

### Entregas da outra instância do Claude

Registro histórico: no começo, as entregas chegavam como `plataforma-bpe.zip`, com os arquivos do site soltos na raiz, a chave vazia e o supabase-js 2.45.4. Os zips e a pasta extraída antiga foram apagados em 21/12/2026 (tudo já estava no repositório). Se uma entrega assim voltar a chegar, para encaixar:

1. Copie os arquivos do site para `site/` e os SQL para `supabase/`.
2. Mantenha a chave publishable, o `@2` e os `?v=dev`.
3. Não reverta as correções listadas na seção 3.
4. O ideal é a outra instância partir dos arquivos do repositório e mandar só o que mudou.

## 6. Pendências e ideias

- [ ] Testar os perfis com uma pessoa real (instrutor ou estagiário logado) e confirmar que ela vê só o que deve.
- [x] Melhorar o ambiente do Gerador de R.O. (feito em 04/12/2026, item 8 da linha do tempo).
- [ ] Revisar com a Motor Unit o conteúdo e os critérios práticos do curso MOTO (quantidade de rampas, pontos, o que elimina). A **Prévia do aluno** ajuda: dá para fazer a prova e marcar a prática sem gravar nada.
- [ ] Testar a Prévia do aluno no site publicado com um instrutor real (no banco de verdade as regras de leitura são as do `05`).
- [ ] Eventos: confirmar com a staff da cidade se a premiação em dinheiro do jogo é permitida.
- [ ] Eventos: dar `eventos.validar` (ou `eventos.gerir`) a quem vai conferir os registros, em Perfis de permissão.
- [x] BPE Central no ar (21/12/2026): SQL, hash, segredo, bot publicado, `/central plataforma` registrado e 1ª cópia feita (35 mensagens, 18 imagens).
- [ ] BPE Central: manuais e viaturas ainda não têm mensagem do bot no Discord (abas vazias no site).
- [ ] Apagar o cadastro de teste `TESTE-CLAUDE` e `TESTE-CL2` (agora em Pessoas → Excluir).
- [x] Conta única no ar (21/12/2026): SQL rodado (`11` e `99`), conta da Coordenação unida e entrada pela página inicial abrindo o painel, conferido pelo Jefferson.
- [ ] Unidades: rodar o `12_unidades.sql` e depois o `99`; marcar a unidade de cada pessoa da equipe de cursos em Pessoas; marcar as unidades da Modulação e Mapeamento e dos demais cursos sem unidade.
- [ ] Avisar a equipe para unir as contas antigas (aviso no painel) ou unir em Pessoas.
- [ ] Coordenador excluído em 21/12/2026: quando ele criar o cadastro e entrar uma vez, dar a Coordenação Geral em Pessoas.
- [ ] Trocar aos poucos as imagens anexadas da Central por links do Imgur (ShareX).
- [ ] Fase 2: conteúdo da aba BPE.
- [ ] Opcional: mostrar o link curto do gerador no campo "Link para divulgar" da tela do Gerador de R.O. no painel.
- [ ] Opcional: criar conta no TinyURL ou no Bitly para ter links editáveis e contagem de cliques.

**Se uma mudança não aparecer no site:** veja na aba **Actions** se a publicação deu certo. Em 04/12/2026 o passo `deploy-pages` falhou ("No artifacts named github-pages") e o site ficou na versão anterior. Foi resolvido atualizando o workflow para `actions/checkout@v5` e `actions/upload-pages-artifact@v4`. Se falhar de novo, clique em **Re-run jobs** na aba Actions.

**Limitações conhecidas:**
- Inscrições feitas na etapa 1, antes da chave, não podem ser alteradas pelo aluno: só pelo instrutor.
- O SQL é validado por leitura, não por execução automática.
- O `index.html` pode ficar até 10 minutos em cache depois de uma publicação.
