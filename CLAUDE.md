# Plataforma BPE · Complexo

Site do BPE (Batalhão de Polícia Estadual) para o servidor de FiveM RP Complexo: página inicial com o acesso do
policial, BPE Central, Gerador de R.O., Eventos e o painel da equipe de cursos.

- **Leia primeiro:** `HISTORICO.md` (decisões, linha do tempo e pendências) e `README.md` (instalação e uso).
- **Repositório:** https://github.com/j2sgamesbr/complexo (público, ramo `main`). Cada push em `site/` publica no
  GitHub Pages: https://j2sgamesbr.github.io/complexo/
- **Banco:** Supabase `vrjbgdulbklpfodpyvuk`. O conector do Supabase do Claude **não tem acesso** a esse projeto: o
  Jefferson roda os arquivos de `supabase/` à mão no SQL Editor, na ordem do `HISTORICO.md` (sempre o `99` no fim).
  **SQL novo roda antes de publicar o site que depende dele.**
- **Bot do Discord** que envia a BPE Central: `D:\ClaudeWork\Discord BPE\bot_atendimento` (regras próprias no
  `CLAUDE.md` de lá: nada muda no servidor Discord sem autorização do Jefferson).

Regras:
- Responder e escrever em português do Brasil; textos para o usuário sem jargão técnico.
- Repositório público: **nunca** commitar segredos (`service_role`, tokens). A chave `sb_publishable_` do
  `site/config.js` é pública por natureza.
- Toda permissão nova: em `catalogo_permissoes()` (SQL) **e** em `PERMISSOES` (`site/js/app.js`).
- Testar no modo demonstração (cópia de `site/` com `SUPABASE_ANON_KEY: ''`) antes de publicar.
- Commits terminam com a linha de coautoria do Claude.
