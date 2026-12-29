# Plataforma BPE · Complexo

Desenvolvido por **Marreta | @J2Sgames** · Discord: **@J2Sgames** · [Kick](https://kick.com/j2sgames)

Site estático (GitHub Pages, grátis) + banco Supabase (grátis).

**O que funciona:**
- **Página inicial:** o brasão à esquerda ("Batalhão de Polícia Estadual" e, embaixo, "Bahamas - Complexo") e, à direita, as boas-vindas, o **acesso da Plataforma BPE** e o menu: BPE, BPE Central, Painel da equipe, Gerador de R.O. e Eventos. **Uma conta só para todos:** as abas **Entrar** (passaporte e senha) e **Criar cadastro**. Quem tem cargo vê o Painel da equipe depois de entrar.
- **BPE Central:** o conteúdo da categoria "💻 BPE - Central" do Discord (mapa, procedimentos, manuais, ação fechada, ação de rua, viaturas e fardamento), copiado pelo bot a cada edição. Busca nos tópicos, botão Copiar nos anúncios e, para a Coordenação Geral, a escolha do que aparece para os policiais.
- **Eventos:** o policial registra cada R.O. pelo número do tablet; a equipe confere, valida ou recusa, vê o ranking e exporta a planilha. Vale também para quem não está no Discord do BPE.
- **Pessoas e cargos:** todo cadastro novo é policial; a Coordenação Geral dá cargos na tela **Pessoas** (Coordenação Geral, cargos da plataforma e o perfil em cada área de cursos). A **Equipe** de cada área de cursos continua na tela Equipe. Tema claro, escuro ou automático.
- **Agenda:** programação de turmas com detecção de choque de horário. Anúncio para o Discord com modelos editáveis, prévia e postagem pelo webhook. Lembretes automáticos 30 e 10 minutos antes.
- **Inscrição:** link público, lista de inscritos em tempo real.
- **Aula:** presença, liberação do conteúdo e da avaliação teórica (embaralhada por aluno, corrigida no servidor), avaliação prática (checklist ou repetição), nova tentativa, resultado no Discord.
- **Conteúdo dos cursos:** material de estudo, questões e critérios práticos editáveis pela supervisão e pela coordenação. Tem barra de formatação, imagens e vídeos do YouTube, histórico com restauração, duplicar curso e importação de material do Word. O conteúdo da plataforma antiga (Acompanhamento e Modulação e Mapeamento) já vem migrado, e o curso de **Pilotagem e Condução Operacional · Motor Unit** já vem com material, prova teórica e prática.
- **Prévia do aluno:** a equipe percorre o curso como o aluno vê, do anúncio no Discord à prova e à avaliação prática, no computador ou no celular, sem gravar nada. Mostra também uma revisão automática do conteúdo.
- **Relatórios:** indicadores, alunos por mês, aprovação por curso, instrutores, questões com mais erros, avaliação prática, histórico de cada aluno e exportação em CSV, conforme a permissão de cada um.
- **Gerador de R.O.:** usa o acesso da Plataforma BPE (sem login próprio: quem não entrou vai para a página inicial e volta). Cada acesso e cada relatório copiado ficam registrados para a Coordenação. Além do R.O. (Complexo e BPE), tem as mensagens do **PM** (QRU, entrada e saída de serviço) e a **Escalação** da ação (quem acompanha cada carro dos suspeitos, numa mensagem só para o `/pm`). O botão **🏠 Início** volta à página inicial.

```
site/index.html          página inicial (#/), área do policial (#/central, #/evento) e painel da equipe (#/agenda…)
site/inscricao.html      inscrição pública e sala de aula do aluno (abre pelo link do anúncio)
site/ro.html             Gerador de R.O.
site/config.js           endereço e chave pública do Supabase
site/css/ js/ img/       estilo, código e brasão (js/vendor: leitor de Word mammoth.js, licença BSD)
supabase/                arquivos do banco, em ordem
.github/workflows/pages.yml   publica a pasta site/ no GitHub Pages a cada push
```

---

## 1. Banco de dados (Supabase)

1. Abra **supabase.com → projeto `vrjbgdulbklpfodpyvuk` → SQL Editor → New query**.
2. Rode os arquivos **nesta ordem**, um de cada vez. Para cada um: cole o arquivo inteiro e clique em **Run**. O resultado esperado é "Success. No rows returned".
   1. `supabase/01_etapa1.sql`: equipe, agenda, inscrições, Discord e lembretes.
   2. `supabase/02_etapa2_aula.sql`: aula, material, questões, provas e avaliação prática, com o conteúdo da plataforma antiga.
   3. `supabase/03_gerador_ro.sql`: cadastro com senha e controle de uso do Gerador de R.O.
   4. `supabase/04_editor_cursos.sql`: histórico de alterações, imagens do material (Storage) e duplicar curso.
   5. `supabase/05_perfis_permissao.sql`: perfis de permissão (o que cada pessoa pode fazer, por área) e exclusão de pessoas. Ele redefine as regras de segurança dos arquivos anteriores.
   6. `supabase/06_curso_motor_unit.sql`: cria o curso da Motor Unit (material, 20 questões e 4 critérios práticos). Só insere o que ainda não existe.
   7. `supabase/07_eventos.sql`: eventos (registro de R.O.s pelo policial, conferência e ranking) e as permissões `eventos.validar` e `eventos.gerir`.
   8. `supabase/08_acesso.sql`: acesso único da Plataforma BPE na página inicial (`plat_entrar` e `plat_criar`).
   9. `supabase/09_central.sql`: BPE Central, a cópia do Discord enviada pelo bot (`central_conteudo` para o site e `central_sincronizar` para o bot). No final do arquivo está o comando que grava o **hash** do token do bot.
   10. `supabase/10_central_visibilidade.sql`: a Coordenação Geral escolhe o que aparece na BPE Central (`central_ocultos`, `central_gestao`).
   11. `supabase/11_pessoas.sql`: conta única (cadastro do policial + conta de login ligadas por `perfis.ro_id`), cargos da plataforma (`perfis_permissao.escopo = 'PLATAFORMA'`, `perfis.cargo_id`) e as funções da tela Pessoas.
   12. `supabase/12_unidades.sql`: unidades do BPE (Interceptor, ASU, GTM, SWAT…). Cada pessoa recebe a unidade em Pessoas e cada curso marca as unidades responsáveis; só quem é de uma delas edita o curso.
   13. `supabase/99_permissoes.sql`: libera as tabelas para quem está logado, reaplica as colunas protegidas (chave e senha do cadastro, Central) e fecha as funções auxiliares para visitantes. Projetos novos do Supabase não fazem isso sozinhos. **Rode sempre por último**, também depois de qualquer arquivo novo.

   Todos podem ser rodados de novo sem perder dados. Ao rodar de novo, mantenha a ordem.
3. **Authentication → Sign In / Providers → Email**:
   - deixe **Enable Email provider** ligado;
   - **desligue "Confirm email"** e salve.

   Quem não informa e-mail entra com usuário (o sistema usa `usuario@bpe.local` por trás), e esse endereço não recebe e-mail de confirmação.
4. **Project Settings → API**: copie a **anon public key** (a chave pública). **Nunca** use a `service_role`.

## 2. Site (GitHub Pages)

O repositório é `https://github.com/j2sgamesbr/complexo`, na pasta `D:\ClaudeWork\Plataforma BPE` (até 21/12/2026 ficava em `D:\Jogos\GTA RP\Complexo\BPE\plataforma`).

- O workflow `.github/workflows/pages.yml` publica a pasta `site/` a cada push. No GitHub, **Settings → Pages → Source** deve estar em **GitHub Actions**. A aba **Actions** mostra o andamento.
- `site/config.js` já tem a URL e a chave pública (`sb_publishable_...`). Com a chave vazia, o site roda em **modo demonstração**, com dados de exemplo que ficam só no navegador.
- O site carrega o supabase-js `@2`, a versão 2 mais recente. Não fixe uma versão antiga, porque a chave `sb_publishable_` precisa de versão recente, principalmente no tempo real.
- Para atualizar: `git add . && git commit -m "atualização" && git push`.
- Endereços: **https://j2sgamesbr.github.io/complexo/** (página inicial). Painel da equipe: **…/complexo/#/painel** (pede o passaporte e a senha). Login antigo da equipe, só para unir a conta: **…/complexo/#/entrar?antiga=1**. Eventos: **…/complexo/#/evento**. BPE Central: **…/complexo/#/central**. O Gerador de R.O. fica em **https://j2sgamesbr.github.io/complexo/ro.html**.
- No Supabase, **Authentication → URL Configuration → Site URL** deve ser `https://j2sgamesbr.github.io/complexo/`.

## 3. Primeiro acesso

1. Num banco novo: crie a conta da Coordenação pelo Supabase (o primeiro login criado vira Coordenação Geral), entre pelo login antigo (`#/entrar?antiga=1`) e una a conta ao seu cadastro de policial pelo aviso do painel. Depois disso, todos entram só pela página inicial.
2. Em **Configurações**, cole o **webhook do canal de anúncios** de cada área e clique em **Enviar mensagem de teste**. Para criar o webhook no Discord: Configurações do canal → Integrações → Webhooks → Novo webhook → Copiar URL.
   - O ID do cargo é opcional. É o cargo marcado com `{cargo}` nos anúncios e nos lembretes.
3. Divulgue o site. Cada pessoa cria o cadastro na página inicial e entra como policial. Em **Pessoas** você dá o cargo (ou inclui numa área de cursos); em **Equipe**, quem monta a equipe de cada área escolhe o perfil das pessoas.

## Como funciona a aula

1. Na hora do curso, o instrutor abre a turma e clica em **Iniciar aula**.
2. Ele marca quem está presente. Quem chegou sem inscrição entra por **+ Incluir aluno presente**.
3. Ele clica em **Liberar conteúdo** e depois em **Liberar avaliação aos presentes**.
4. O aluno usa a **mesma página da inscrição**, no mesmo aparelho. Ela atualiza sozinha e mostra o material e, depois, a avaliação.
   - Se o aluno trocou de aparelho ou não se inscreveu pelo link, o instrutor copia o **link pessoal** dele no menu ⋯ da lista.
   - O link pessoal é a "senha" do aluno: só ele deve receber.
5. As provas chegam ao painel em tempo real. A avaliação prática é lançada clicando no critério, na linha do aluno.
6. Para quem reprovou, use **⋯ → Liberar nova tentativa**.
7. **Concluir aula** tranca as avaliações abertas. Em seguida, use **Postar resultado no Discord** se quiser publicar.

**Situação final do aluno:** é **Aprovado** quando passa na teórica (vale a última tentativa) e em todos os critérios práticos ativos. Curso sem questões não exige a teórica; curso sem critério ativo não exige a prática.

## Editor de cursos

Fica em **Cursos → Conteúdo e avaliações**. Só a Coordenação Geral e a Supervisão da área editam; instrutores e estagiários só consultam.

- **Material de estudo:**
  - a barra de formatação coloca negrito, código, tecla, subtítulo, lista, caixas de Alerta, Atenção e Dica, Rádio, linhas de Código 10 e de Tabela, e Fonte;
  - **🖼 Imagem** envia uma foto do computador. Também dá para **colar (Ctrl+V)** um print ou **arrastar** a imagem para o texto. A imagem é reduzida antes de enviar e fica guardada no Storage do Supabase, dentro do plano grátis;
  - **▶ Vídeo** coloca um vídeo do YouTube dentro do material;
  - a prévia ao lado mostra o tópico do jeito que o aluno vai ver, e o botão "Ver como o aluno vê" abre a Prévia do aluno já no material.
- **Importar do Word:** lê um arquivo .docx. Títulos 1 e 2 do Word viram tópicos, e listas, tabelas, negrito e imagens são mantidos. Você revisa cada tópico antes de salvar e escolhe entre adicionar ao material ou substituir o atual.
- **Avaliação teórica e prática:** as questões e os critérios, a nota mínima e a opção de o aluno ver a própria nota.
- **Histórico:** registra cada alteração, com quem fez e quando. "Ver" compara antes e depois, e "Voltar a como estava" ou "Restaurar" desfaz uma alteração, inclusive de algo que foi excluído.
- **Duplicar curso:** copia o material, as questões e os critérios para um curso novo, na mesma área ou em outra que você supervisione. Serve, por exemplo, para fazer a versão da Academy de um curso. As turmas e os resultados não são copiados.

## Página inicial e Eventos

**Página inicial (`#/`).** Mantém o brasão à esquerda; à direita ficam as boas-vindas e o menu:

| Item | O que abre | Login |
|---|---|---|
| BPE | Em construção | do policial |
| BPE Central | `#/central`: mapa, procedimentos, manuais, ação fechada, ação de rua, viaturas e fardamento, copiados do Discord | do policial |
| Painel da equipe | `#/painel`: Pessoas, cursos, gestão de eventos e da Central, conforme o cargo. Só aparece para quem tem cargo (ou antes de entrar) | o mesmo (conta única) |
| Gerador de R.O. | `ro.html` | do policial |
| Eventos | `#/evento`, área do policial | do policial |

**Acesso da Plataforma BPE: uma tela só, na página inicial.** Duas abas:
- **Entrar:** só passaporte e senha. O aparelho lembra o passaporte (e a sessão, até clicar em Sair).
- **Criar cadastro:** patente, passaporte, nome no jogo e a senha duas vezes. Passaporte que já tem cadastro é mandado para "Entrar"; passaporte sem cadastro em "Entrar" é mandado para "Criar cadastro", já preenchido.

O cadastro é o mesmo de antes (tabela `ro_usuarios`), então quem já usava o Gerador de R.O. entra com a mesma senha. O **Gerador de R.O.**, a BPE Central e os Eventos não têm tela de entrada própria: sem acesso, mandam para a página inicial (`#/?volta=...`) e, depois de entrar, a pessoa segue para onde ia. Promovido? **Atualizar cadastro**, na página inicial ou no topo da área do policial, troca patente e nome (pede a senha). Entrar ou registrar no evento **não conta como uso do gerador** no controle do R.O.

**BPE Central (`#/central`).** O conteúdo continua sendo editado no Discord pelo bot (Editar conteúdo, Desfazer edição, `/central novo`). A cada edição o bot copia a seção mexida para a plataforma; `/central plataforma` copia tudo na hora; e há uma cópia diária. Abas por seção; nos fóruns, lista de tópicos com busca. As imagens anexadas no Discord aparecem por um link assinado do Worker do bot (os links do Discord expiram); links de imagem no texto (ShareX/Imgur) também viram imagem. Só policiais com acesso leem; ninguém lê a tabela direto.

**O que aparece na BPE Central (Coordenação Geral).** Logado na equipe como Coordenação Geral, a página da BPE Central mostra o botão **Gerenciar o que aparece**. Nele aparece tudo o que o bot copiou, com chaves Visível/Oculto para a **seção inteira**, o **tópico** ou **cada mensagem**. O que está oculto fica esmaecido para a coordenação e não chega aos policiais (o banco filtra em `central_conteudo`). A escolha fica numa tabela separada, então continua valendo depois de cada cópia do bot; conteúdo novo chega visível. "Concluir e ver como policial" mostra a página como os policiais veem.

**Eventos para o policial (`#/evento`).** Mostra regras, premiação, os próprios números e o ranking (se o evento permitir). O formulário pede número do R.O., data e hora da ocorrência, local, detidos, link do tópico com as fotos (opcional) e observação. O banco recusa: R.O. repetido no mesmo evento, ocorrência fora do período, evento que não está ativo ou fora do prazo, link que não seja `https://`. O policial pode apagar um registro seu enquanto ainda não foi conferido.

**Eventos para a equipe: aba "Gerenciar eventos" (`#/evento/gerir`), dentro da área de Eventos e separada do painel de cursos.** Aparece para quem tem a permissão (cargo da plataforma ou perfil de área); quem não entrou é levado à página inicial e volta direto para lá.
- `eventos.gerir`: cria, edita, ativa, encerra e exclui eventos. Situações: **Rascunho** (invisível para os policiais), **Ativo** e **Encerrado** (o ranking fica visível por 30 dias).
- `eventos.validar`: confere cada registro (Validar, Recusar com motivo, Desfazer).
- Ranking só com registros validados. Critério por evento: mais detidos (desempate: mais R.O.s) ou mais R.O.s (desempate: mais detidos); empate total: quem chegou primeiro.
- Exporta a planilha (CSV) dos registros e do ranking para a conferência final.
- **Gerar postagem:** texto para o Discord com prévia, no mesmo editor do anúncio dos cursos. Três modelos: lançamento, parcial do ranking e resultado final. Variáveis como `{evento}`, `{inicio_discord}`, `{fim_relativo}`, `{premiacao}`, `{regras}`, `{ranking}` (5 primeiros, só validados) e `{link}`. O texto editado fica guardado no navegador de quem editou; é copiar e colar no Discord da polícia.
- A Coordenação Geral tem as duas permissões. Para outras pessoas, dê um cargo da plataforma em **Pessoas** (ex.: "Equipe de eventos"), ou use um perfil de área.

## Prévia do aluno

Mostra o curso do jeito que o aluno vai viver, usando as mesmas telas da página do aluno. **Nada é salvo nem enviado:** não cria inscrição, prova nem avaliação, e não posta no Discord.

**Onde abrir** (para quem pode ver o material e as avaliações do curso):
- na tela do curso: **👁 Prévia do aluno**;
- no **Editor de cursos**: **👁 Prévia**, em cada curso;
- numa turma agendada: **Prévia do que o aluno vai ver**, com a data, o horário, o local, o instrutor e as vagas dessa turma. Pelos outros caminhos, a prévia usa uma turma de exemplo.

**Etapas**, à esquerda, clicáveis:
1. **Anúncio no Discord**, com o modelo da área.
2. **Inscrição**: o envio é de mentira e mostra a tela de presença confirmada.
3. **Aguardando presença.**
4. **Presença confirmada.**
5. **Material liberado**: só os tópicos visíveis, e avisa quantos estão ocultos.
6. **Avaliação teórica**: embaralhada como na aula, com o botão **Embaralhar de novo**. Ao enviar, a prova é corrigida ali mesmo, sem gravar.
7. **Resultado**: escolha o cenário (Aprovado, Reprovado, Nova tentativa ou a prova que você enviou). Se o curso não mostra a nota, o aluno vê só "Avaliação enviada". Abaixo aparece, só para a equipe, a conferência das respostas.
8. **Avaliação prática**: o formulário de cada critério como o avaliador vê, com a nota mudando na hora e sem botão Salvar.

**Computador / Celular** troca o tamanho da tela do aluno. O tema claro ou escuro do painel também vale lá dentro.

**Revisão do curso**, à direita, com avisos automáticos:
- tópicos ocultos ou vazios;
- imagem ou vídeo com endereço errado;
- curso sem questões (a prova fica bloqueada) ou com menos de 10;
- alternativa vazia ou repetida, ou pergunta repetida;
- critério prático sem itens, ou que nunca soma pontos.

Clicar num aviso abre o item no editor. É a forma recomendada de revisar um curso novo antes da primeira turma.

## Pessoas e cargos da plataforma (conta única)

- **Uma conta só:** passaporte e senha, na página inicial. Todo cadastro novo é **policial**: BPE Central, Gerador de R.O. e Eventos.
- **Pessoas** (menu Plataforma; só a Coordenação Geral e quem ela der um cargo com "Ver as pessoas"): todos os cadastros numa lista, com filtros (com cargo, policiais, bloqueados, contas antigas). A ficha de cada pessoa tem:
  - **Acesso:** bloquear ou desbloquear (vale para a plataforma inteira) e **Redefinir senha**. Quem não é da Coordenação só faz isso com quem é só policial (sem cargo e fora das áreas de cursos);
  - **Cargo na plataforma** (só a Coordenação Geral): Policial, **Coordenação Geral** (pede confirmação) ou um cargo da plataforma;
  - **Equipe de instrução:** o perfil em cada área de cursos (o mesmo da tela Equipe);
  - **Unir** conta antiga e **Excluir** (Coordenação Geral).
- **Cargos e perfis** (só a Coordenação Geral): os **cargos da plataforma** só têm permissões da plataforma (pessoas, BPE Central, eventos, Gerador de R.O.) e valem em tudo. Vêm dois prontos: **Supervisão da plataforma** e **Equipe de eventos**. Os **perfis da equipe de instrução** valem numa área de cursos.
- **Contas antigas da equipe** (usuário e senha): continuam entrando por `#/entrar?antiga=1` até serem unidas ao cadastro de policial. O painel mostra o aviso "Una a sua conta" (a pessoa informa passaporte e senha da Plataforma), ou a Coordenação une em Pessoas. Unida, a conta mantém cargo, áreas e histórico de aulas, e a pessoa passa a entrar só com passaporte e senha.
- Quem cria o cadastro depois da mudança e ainda não entrou não pode receber cargo até entrar uma vez (é no primeiro acesso que a conta de login é criada).

## Quem pode o quê: perfis de permissão

O que cada pessoa pode fazer vem do **perfil de permissão** que ela tem em cada área (Cursos, Academy). A **Coordenação Geral** tem todas as permissões, sempre.

- **Cargos e perfis** (menu Plataforma, só a Coordenação Geral), seção "Perfis da equipe de instrução": cada perfil é um pacote de permissões. Já vêm três prontos, que podem ser editados: **Supervisor**, **Instrutor** e **Estagiário**. Você pode criar outros (ex.: "Instrutor sênior", "Monitor"), duplicar e excluir os que não estão em uso. Mudar um perfil vale na hora para todos que o usam.
- **Equipe**: em cada área, escolha o perfil da pessoa. O botão **⚙** dá ou tira permissões **só daquela pessoa, naquela área**, sem mexer no perfil. Pessoas com ajustes aparecem como "⚙ ajustado".
- Quem tem **Montar a equipe da área** (o Supervisor, por padrão) só atribui perfis e permissões que ele próprio tem, e não nomeia outros gestores de equipe nem mexe na Coordenação.
- **Excluir pessoa** (só a Coordenação Geral, na Equipe ou em Pessoas): apaga o cadastro, a conta e as funções. Quem já deu aula não pode ser excluído, para não perder o histórico: nesse caso, use **Bloquear**.

| Permissão | O que libera | Supervisor | Instrutor | Estagiário |
|---|---|:-:|:-:|:-:|
| Ver a agenda | agenda e turmas de todas as áreas | ✓ | ✓ | ✓ |
| Programar as próprias turmas | programar tendo a si mesmo como instrutor | ✓ | ✓ | — |
| Gerenciar todas as turmas da área | programar para qualquer instrutor, editar, excluir, conduzir e postar qualquer turma da área | ✓ | — | — |
| Conduzir as próprias aulas | chamada, liberar conteúdo e avaliação, lançar notas nas turmas em que é instrutor ou auxiliar | ✓ | ✓ | ✓ |
| Postar no Discord | anúncio e resultado das turmas em que é instrutor ou auxiliar | ✓ | ✓ | ✓ |
| Ver material e avaliações | material, questões (com gabarito) e critérios práticos | ✓ | ✓ | ✓ |
| Editar cursos | cursos, material, questões, critérios, imagens, duplicar (só dos cursos da unidade da pessoa: veja abaixo) | ✓ | — | — |
| Modelos e webhook do Discord | modelos de anúncio, webhook e cargo da área | ✓ | — | — |
| Relatórios de toda a área | sem ela, só os relatórios das próprias turmas | ✓ | — | — |
| Montar a equipe da área | incluir pessoas na área e escolher o perfil delas | ✓ | — | — |
| Aprovar e bloquear acessos | aprovar, recusar, bloquear e reativar pedidos de acesso | ✓ | — | — |
| Ver o controle do Gerador de R.O. | quem usa e quantos relatórios copiou | ✓ | — | — |
| Gerenciar o Gerador de R.O. | bloquear, redefinir senha e excluir cadastros | — | — | — |

**Unidades:** para editar ou criar um curso, além de "Editar cursos" na área, a pessoa precisa ser de uma das unidades responsáveis pelo curso (a Coordenação Geral marca a unidade de cada pessoa em **Pessoas** e as unidades de cada curso em "Dados do curso"; um curso pode ter mais de uma unidade). Curso sem unidade: só a Coordenação Geral edita. Quem edita um curso pode dividi-lo com outra unidade, mas só tira a própria. Ver os cursos não depende da unidade.

As áreas, as unidades, a Coordenação Geral e os perfis de permissão são sempre da Coordenação Geral. As regras valem no banco (não só na tela): ninguém consegue burlar pelo navegador.

## Segurança

- As notas são calculadas no banco, e o gabarito nunca vai para o navegador do aluno.
- A Prévia do aluno só abre com o login da equipe e só para quem pode ver o material e as avaliações do curso. Ela não tem acesso público, então o gabarito continua protegido.
- O aluno só entra na aula com a chave pessoal dele. Quem sabe apenas o passaporte de alguém não consegue a chave, nem alterar ou cancelar a inscrição dessa pessoa: isso só funciona no aparelho em que ela se inscreveu (ou pelo link pessoal que o instrutor passa).
- Acesso da Plataforma BPE (cadastro do policial, o mesmo do Gerador de R.O.): cada cadastro tem uma senha pessoal, guardada só como hash (bcrypt) no banco. Com passaporte e senha, a pessoa entra em qualquer aparelho, e o aparelho lembra o login até ela clicar em **Sair**. Depois de 5 senhas erradas, o passaporte trava por 15 minutos. Se alguém esquecer a senha, a Coordenação clica em **Redefinir senha** no painel do R.O.: no próximo acesso a pessoa cria uma nova (em "Criar cadastro" ou "Entrar"), e os outros aparelhos dela são desconectados.
- BPE Central: o policial só lê pela função `central_conteudo` (com a sessão dele); ninguém lê as tabelas direto. O bot escreve por `central_sincronizar`, com um token cujo hash fica no banco. As imagens passam pelo Worker do bot com endereço assinado.
- Imagens do material: qualquer um abre uma imagem pelo endereço dela, mas ninguém de fora consegue listar a pasta.
- Webhooks do Discord ficam só no banco, visíveis para Coordenação e supervisores da área.
- Só a chave pública (anon) vai no site. A `service_role` nunca deve ser usada aqui.

## Lembretes no Discord

O banco verifica a cada minuto (com `pg_cron`). Para cada turma agendada com webhook configurado, ele posta 30 minutos antes e 10 minutos antes, marcando:
- o cargo da área (se configurado);
- cada inscrito confirmado que informou o ID do Discord.

Para conferir se o agendamento está ativo: SQL Editor → `select * from cron.job;`, que deve listar `bpe-lembretes`.
