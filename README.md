# Plataforma BPE · Complexo

Desenvolvido por **Marreta | @J2Sgames** · Discord: **@J2Sgames** · [Kick](https://kick.com/j2sgames)

Site estático (GitHub Pages, grátis) + banco Supabase (grátis).

**O que funciona:**
- **Equipe:** login com funções (Coordenação Geral, Supervisor, Instrutor e Estagiário), por área (Cursos, Academy). Tema claro, escuro ou automático.
- **Agenda:** programação de turmas com detecção de choque de horário. Anúncio para o Discord com modelos editáveis, prévia e postagem pelo webhook. Lembretes automáticos 30 e 10 minutos antes.
- **Inscrição:** link público, lista de inscritos em tempo real.
- **Aula:** presença, liberação do conteúdo e da avaliação teórica (embaralhada por aluno, corrigida no servidor), avaliação prática (checklist ou repetição), nova tentativa, resultado no Discord.
- **Conteúdo dos cursos:** material de estudo, questões e critérios práticos editáveis pela supervisão e pela coordenação. Tem barra de formatação, imagens e vídeos do YouTube, histórico com restauração, duplicar curso e importação de material do Word. O conteúdo da plataforma antiga (Acompanhamento e Modulação e Mapeamento) já vem migrado.
- **Relatórios:** indicadores, alunos por mês, aprovação por curso, instrutores, questões com mais erros, avaliação prática, histórico de cada aluno e exportação em CSV, conforme a permissão de cada um.
- **Gerador de R.O.:** entrada com passaporte e senha pessoal, criada no primeiro acesso (com patente e nome). Cada acesso e cada relatório copiado ficam registrados para a Coordenação.

```
site/index.html          painel da equipe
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
   5. `supabase/99_permissoes.sql`: libera as tabelas para quem está logado. Projetos novos do Supabase não fazem isso sozinhos. **Rode sempre por último**, também depois de qualquer arquivo novo.

   Todos podem ser rodados de novo sem perder dados. Ao rodar de novo, mantenha a ordem.
3. **Authentication → Sign In / Providers → Email**:
   - deixe **Enable Email provider** ligado;
   - **desligue "Confirm email"** e salve.

   Quem não informa e-mail entra com usuário (o sistema usa `usuario@bpe.local` por trás), e esse endereço não recebe e-mail de confirmação.
4. **Project Settings → API**: copie a **anon public key** (a chave pública). **Nunca** use a `service_role`.

## 2. Site (GitHub Pages)

O repositório é `https://github.com/j2sgamesbr/complexo`, na pasta `D:\Jogos\GTA RP\Complexo\BPE\plataforma`.

- O workflow `.github/workflows/pages.yml` publica a pasta `site/` a cada push. No GitHub, **Settings → Pages → Source** deve estar em **GitHub Actions**. A aba **Actions** mostra o andamento.
- `site/config.js` já tem a URL e a chave pública (`sb_publishable_...`). Com a chave vazia, o site roda em **modo demonstração**, com dados de exemplo que ficam só no navegador.
- O site carrega o supabase-js `@2`, a versão 2 mais recente. Não fixe uma versão antiga, porque a chave `sb_publishable_` precisa de versão recente, principalmente no tempo real.
- Para atualizar: `git add . && git commit -m "atualização" && git push`.
- Endereços: **https://j2sgamesbr.github.io/complexo/**. O Gerador de R.O. fica em **https://j2sgamesbr.github.io/complexo/ro.html**.
- No Supabase, **Authentication → URL Configuration → Site URL** deve ser `https://j2sgamesbr.github.io/complexo/`.

## 3. Primeiro acesso

1. Abra o site e clique em **Solicitar acesso à plataforma**. **O primeiro cadastro vira Coordenação Geral automaticamente**: faça o seu antes de divulgar o link.
2. Em **Configurações**, cole o **webhook do canal de anúncios** de cada área e clique em **Enviar mensagem de teste**. Para criar o webhook no Discord: Configurações do canal → Integrações → Webhooks → Novo webhook → Copiar URL.
   - O ID do cargo é opcional. É o cargo marcado com `{cargo}` nos anúncios e nos lembretes.
3. Divulgue o site para a equipe. Cada pessoa solicita acesso, e você aprova em **Equipe**, escolhendo a função em cada área.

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
  - a prévia ao lado mostra o tópico do jeito que o aluno vai ver, e o botão "Ver como o aluno vê" mostra o material inteiro.
- **Importar do Word:** lê um arquivo .docx. Títulos 1 e 2 do Word viram tópicos, e listas, tabelas, negrito e imagens são mantidos. Você revisa cada tópico antes de salvar e escolhe entre adicionar ao material ou substituir o atual.
- **Avaliação teórica e prática:** as questões e os critérios, a nota mínima e a opção de o aluno ver a própria nota.
- **Histórico:** registra cada alteração, com quem fez e quando. "Ver" compara antes e depois, e "Voltar a como estava" ou "Restaurar" desfaz uma alteração, inclusive de algo que foi excluído.
- **Duplicar curso:** copia o material, as questões e os critérios para um curso novo, na mesma área ou em outra que você supervisione. Serve, por exemplo, para fazer a versão da Academy de um curso. As turmas e os resultados não são copiados.

## Quem pode o quê

| | Coordenação Geral | Supervisor da área | Instrutor da área | Estagiário |
|---|:-:|:-:|:-:|:-:|
| Ver a agenda de todas as áreas | ✓ | ✓ | ✓ | ✓ |
| Programar turma | ✓ qualquer instrutor | ✓ qualquer instrutor da área | ✓ só para si | — |
| Postar anúncio no Discord | ✓ | ✓ | ✓ | só se for auxiliar da turma |
| Conduzir a aula (presença, liberar, avaliar) | ✓ | ✓ turmas da área | ✓ as suas turmas | só como auxiliar da turma |
| Editar material, questões e critérios | ✓ | ✓ | ver | ver |
| Histórico do curso e duplicar curso | ✓ | ✓ (área dele) | — | — |
| Relatórios | tudo | a área + as suas turmas | as suas turmas | as turmas em que foi auxiliar |
| Cursos, modelos de anúncio e webhook da área | ✓ | ✓ | — | — |
| Controle do Gerador de R.O. | ✓ ver, bloquear, redefinir senha e excluir | ✓ ver | — | — |
| Incluir instrutores e estagiários na área | ✓ | ✓ | — | — |
| Nomear supervisores e coordenadores | ✓ | — | — | — |
| Aprovar ou bloquear acessos | ✓ | ✓ (exceto coordenadores) | — | — |

## Segurança

- As notas são calculadas no banco, e o gabarito nunca vai para o navegador do aluno.
- O aluno só entra na aula com a chave pessoal dele. Quem sabe apenas o passaporte de alguém não consegue a chave, nem alterar ou cancelar a inscrição dessa pessoa: isso só funciona no aparelho em que ela se inscreveu (ou pelo link pessoal que o instrutor passa).
- Gerador de R.O.: cada cadastro tem uma senha pessoal, guardada só como hash (bcrypt) no banco. Com passaporte e senha, a pessoa entra em qualquer aparelho, e o aparelho lembra o login até ela clicar em **sair**. Depois de 5 senhas erradas, o passaporte trava por 15 minutos. Se alguém esquecer a senha, a Coordenação clica em **Redefinir senha**: no próximo acesso a pessoa cria uma nova, e os outros aparelhos dela são desconectados.
- Imagens do material: qualquer um abre uma imagem pelo endereço dela, mas ninguém de fora consegue listar a pasta.
- Webhooks do Discord ficam só no banco, visíveis para Coordenação e supervisores da área.
- Só a chave pública (anon) vai no site. A `service_role` nunca deve ser usada aqui.

## Lembretes no Discord

O banco verifica a cada minuto (com `pg_cron`). Para cada turma agendada com webhook configurado, ele posta 30 minutos antes e 10 minutos antes, marcando:
- o cargo da área (se configurado);
- cada inscrito confirmado que informou o ID do Discord.

Para conferir se o agendamento está ativo: SQL Editor → `select * from cron.job;`, que deve listar `bpe-lembretes`.
