# Plataforma BPE · Complexo — Etapa 1

Site estático (GitHub Pages, grátis) + banco Supabase (grátis).

**O que já funciona:**
- Login da equipe com funções: Coordenação Geral, Supervisor, Instrutor e Estagiário, por área (Cursos, Academy).
- Agenda de cursos com detecção de choque de horário.
- Programação de turmas e anúncio para o Discord: modelos editáveis, prévia e postagem pelo webhook.
- Link público de inscrição, com lista de inscritos em tempo real.
- Lembretes automáticos no Discord 30 e 10 minutos antes de cada turma.

```
site/index.html     painel da equipe
site/inscricao.html página pública de inscrição (abre pelo link do anúncio)
site/config.js      endereço e chave pública do Supabase
site/css/  site/js/ estilo e código do site
.github/workflows/pages.yml  publica a pasta site/ no GitHub Pages a cada push
supabase/01_etapa1.sql   banco: tabelas, permissões, Discord e lembretes
```

---

## 1. Banco de dados (Supabase) — uma vez

1. Abra o projeto em **supabase.com → seu projeto `vrjbgdulbklpfodpyvuk`**.
2. Vá em **SQL Editor → New query**, cole todo o arquivo `supabase/01_etapa1.sql` e clique em **Run**.
   - O resultado deve ser "Success. No rows returned".
   - Pode rodar de novo sem perder dados.
   - Depois rode também `supabase/02_permissoes.sql`, que libera as tabelas para quem está logado. Projetos novos do Supabase não liberam isso sozinhos.
3. **Authentication → Sign In / Providers → Email**:
   - deixe **Enable Email provider** ligado;
   - **desligue "Confirm email"** e salve.

   Quem não informa e-mail entra com usuário (o sistema usa `usuario@bpe.local` por trás), e esse endereço não recebe e-mail de confirmação.
4. **Project Settings → API**: copie a **anon public key** (a chave pública). **Nunca** use a `service_role`.

## 2. Site (GitHub Pages)

1. Abra `config.js` e cole a chave em `SUPABASE_ANON_KEY: 'cole-aqui'`. A URL já está preenchida.
2. Envie os arquivos para o repositório:
   ```bash
   cd pasta-da-plataforma
   git init
   git add .
   git commit -m "Plataforma BPE - etapa 1"
   git branch -M main
   git remote add origin https://github.com/j2sgamesbr/complexo.git
   git push -u origin main
   ```
3. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**. O workflow `.github/workflows/pages.yml` publica a pasta `site/` a cada push (aba **Actions** mostra o andamento).
4. Em 1 ou 2 minutos o site fica em **https://j2sgamesbr.github.io/complexo/**.
5. No Supabase, **Authentication → URL Configuration → Site URL**: coloque `https://j2sgamesbr.github.io/complexo/`.

> Para atualizar o site depois: troque os arquivos, faça `git add . && git commit -m "..." && git push`. O GitHub publica sozinho.

## 3. Primeiro acesso

1. Abra o site e clique em **Solicitar acesso à plataforma**. **O primeiro cadastro vira Coordenação Geral automaticamente** — faça o seu antes de divulgar o link.
2. Em **Configurações**, cole o **webhook do canal de anúncios** de cada área e clique em **Enviar mensagem de teste**. Para criar o webhook no Discord: Configurações do canal → Integrações → Webhooks → Novo webhook → Copiar URL.
   - O ID do cargo é opcional. É o cargo marcado com `{cargo}` nos anúncios e nos lembretes.
3. Divulgue o site para a equipe. Cada pessoa solicita acesso, e você aprova em **Equipe**, escolhendo a função em cada área.

## Quem pode o quê

| | Coordenação Geral | Supervisor da área | Instrutor da área | Estagiário |
|---|:-:|:-:|:-:|:-:|
| Ver a agenda de todas as áreas | ✓ | ✓ | ✓ | ✓ |
| Programar turma | ✓ qualquer instrutor | ✓ qualquer instrutor da área | ✓ só para si | — |
| Postar anúncio no Discord | ✓ | ✓ | ✓ | só se for auxiliar da turma |
| Cursos, modelos de anúncio e webhook da área | ✓ | ✓ | — | — |
| Incluir instrutores e estagiários na área | ✓ | ✓ | — | — |
| Nomear supervisores e coordenadores | ✓ | — | — | — |
| Aprovar ou bloquear acessos | ✓ | ✓ (exceto coordenadores) | — | — |

## Lembretes no Discord

O banco verifica a cada minuto (com `pg_cron`). Para cada turma agendada com webhook configurado, ele posta 30 minutos antes e 10 minutos antes, marcando:
- o cargo da área (se configurado);
- cada inscrito confirmado que informou o ID do Discord.

Para conferir se o agendamento está ativo: SQL Editor → `select * from cron.job;`, que deve listar `bpe-lembretes`.

## Próximas etapas

2. **Aula**: lista de presença na hora do curso, liberação do conteúdo e da avaliação (migrando os cursos e questões atuais).
3. **BI**: relatórios por curso, instrutor e área, conforme a permissão de cada função.
4. **Gerador de R.O.**: dentro da plataforma, com pré-cadastro simples (patente, nome e passaporte).
