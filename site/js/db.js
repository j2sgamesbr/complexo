// Camada de dados: Supabase de verdade, ou modo demonstração (dados no navegador).
const CFG = window.BPE_CONFIG || {};
export const DEMO = !CFG.SUPABASE_ANON_KEY;
const CONTEUDO = DEMO ? (await import('./conteudo-demo.js?v=dev')).default : null;
const DOMINIO = '@bpe.local'; // usuário sem e-mail vira usuario@bpe.local

// senha da conta de login do Supabase = senha da Plataforma + este sufixo (o mesmo de senha_auth() no 11_pessoas.sql).
// O Supabase pede pelo menos 6 caracteres, e a senha da Plataforma pode ter 4.
const SUFIXO_AUTH = 'Bpe#2026';
const senhaAuth = (s) => (String(s).length > 64 ? String(s) : String(s) + SUFIXO_AUTH);
export const emailDe = (login) => (login.includes('@') ? login.trim().toLowerCase() : login.trim().toLowerCase() + DOMINIO);

function erro(e) {
  if (!e) return null;
  const m = e.message || String(e);
  if (/Invalid login credentials/i.test(m)) return new Error('Usuário ou senha incorretos.');
  if (/User already registered/i.test(m)) return new Error('Este usuário já está cadastrado.');
  if (/Password should be at least/i.test(m)) return new Error('A senha precisa ter pelo menos 6 caracteres.');
  if (/Email not confirmed/i.test(m)) return new Error('Cadastro ainda não confirmado. Peça à coordenação para desativar a confirmação por e-mail no Supabase.');
  if (/row-level security|permission denied|violates row-level/i.test(m)) return new Error('Você não tem permissão para fazer isso.');
  if (/perfis_permissao_nome_key/i.test(m)) return new Error('Já existe um perfil de permissão com esse nome.');
  if (/cursos_unidades_unidade_id_fkey/i.test(m)) return new Error('Esta unidade está marcada em cursos. Tire a unidade desses cursos antes de excluir.');
  if (/unidades_nome_key/i.test(m)) return new Error('Já existe uma unidade com esse nome.');
  if (/perfis_cargo_id_fkey/i.test(m)) return new Error('Este cargo está em uso. Troque o cargo dessas pessoas em Pessoas antes de excluir.');
  if (/membros_perfil_permissao_id_fkey/i.test(m)) return new Error('Este perfil está em uso por alguém da equipe. Troque o perfil dessas pessoas antes de excluir.');
  return new Error(m.replace(/^.*?ERROR:\s*/, ''));
}
const ok = ({ data, error }) => { if (error) throw erro(error); return data; };
const emLotes = async (ids, fn) => { const out = []; for (let i = 0; i < ids.length; i += 80) out.push(...(await fn(ids.slice(i, i + 80)))); return out; };
// reduz a imagem antes de enviar (economiza espaço e deixa o material leve)
async function reduzirImagem(blob, max = 1600, q = 0.85) {
  if (!/^image\/(png|jpe?g|webp)$/i.test(blob.type || '')) return blob; // GIF e outros vão como estão
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => falha(new Error('Não foi possível ler a imagem.')); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    if (k === 1 && blob.size < 400000) return blob;
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(b => ok(b || blob), 'image/webp', q));
  } finally { URL.revokeObjectURL(url); }
}
const RO_COLS = 'id, passaporte, nome, patente, status, criado_em, ultimo_acesso, acessos, copias, reentrada_liberada';

/* ============================================================ SUPABASE */
function supabaseDB() {
  let sb = null;
  const pronto = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
    s.onload = () => { sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY); res(); };
    s.onerror = () => rej(new Error('Não foi possível carregar o Supabase. Verifique a internet.'));
    document.head.append(s);
  });
  const c = async () => { await pronto; return sb; };
  const uid = async () => (await (await c()).auth.getSession()).data.session?.user?.id || null;
  // depois que o passaporte e a senha conferem: entra também na conta de login (a que a equipe usa).
  // Cadastro sem conta ainda: cria (o banco liga as duas pela chave do cadastro).
  const contaEquipe = async (r, senha) => {
    if (!r || !r.email) return;
    const s = await c(), pw = senhaAuth(senha);
    const atual = (await s.auth.getSession()).data.session;
    if (atual && String(atual.user.email || '').toLowerCase() !== String(r.email).toLowerCase()) await s.auth.signOut();
    else if (atual) return;
    if (r.conta_nova) {
      const x = await s.auth.signUp({ email: r.email, password: pw, options: { data: { ro_chave: r.chave } } });
      if (!x.error && x.data.session) return;
      if (x.error && !/already registered/i.test(x.error.message || '')) throw erro(x.error);
    }
    ok(await s.auth.signInWithPassword({ email: r.email, password: pw }));
  };
  const comConta = async (r, senha) => {
    if (r && r.erro) throw Object.assign(new Error(r.erro), r);
    try { await contaEquipe(r, senha); } catch (e) { console.warn('Plataforma BPE: não foi possível entrar na conta da equipe.', e); r.aviso_conta = String(e.message || e); }
    return r;
  };

  return {
    demo: false,
    async sessao() { return uid(); },
    async entrar(login, senha) { ok(await (await c()).auth.signInWithPassword({ email: emailDe(login), password: senha })); },
    async sair() { await (await c()).auth.signOut(); },
    async usuarioDisponivel(u) { return ok(await (await c()).rpc('usuario_disponivel', { p_usuario: u })); },
    async solicitarAcesso(d) {
      const r = ok(await (await c()).auth.signUp({ email: d.email ? d.email.trim().toLowerCase() : emailDe(d.usuario), password: d.senha,
        options: { data: { usuario: d.usuario.trim().toLowerCase(), nome: d.nome, patente: d.patente, passaporte: d.passaporte, discord_id: d.discord_id } } }));
      return { comSessao: !!r.session };
    },
    async trocarSenha(nova) { ok(await (await c()).auth.updateUser({ password: nova })); },

    async meuPerfil() { const id = await uid(); if (!id) return null; return ok(await (await c()).from('perfis').select('*').eq('id', id).maybeSingle()); },
    async marcarAcesso() { const id = await uid(); if (id) await (await c()).from('perfis').update({ ultimo_acesso: new Date().toISOString() }).eq('id', id); },
    async perfis() { return ok(await (await c()).from('perfis').select('*').order('nome')); },
    async atualizarPerfil(id, patch) { return ok(await (await c()).from('perfis').update(patch).eq('id', id).select().single()); },

    async areas() { return ok(await (await c()).from('areas').select('*').order('ordem')); },
    async salvarArea(a) { return ok(await (await c()).from('areas').upsert(a).select().single()); },
    async discordArea(areaId) { return ok(await (await c()).from('areas_discord').select('*').eq('area_id', areaId).maybeSingle()); },
    async salvarDiscordArea(areaId, d) { return ok(await (await c()).from('areas_discord').upsert({ area_id: areaId, webhook_url: d.webhook_url || null, cargo_id: d.cargo_id || null, atualizado_em: new Date().toISOString() }).select().single()); },
    async testarWebhook(areaId) { return ok(await (await c()).rpc('testar_webhook', { p_area: areaId })); },

    async membros() { return ok(await (await c()).from('membros').select('*')); },
    // perfil (tpl) = id do perfil de permissão; extras/removidas = ajustes só desta pessoa nesta área
    async definirMembro(perfilId, areaId, tpl, extras = [], removidas = []) {
      const s = await c();
      if (!tpl) return ok(await s.from('membros').delete().eq('perfil_id', perfilId).eq('area_id', areaId));
      return ok(await s.from('membros').upsert({ perfil_id: perfilId, area_id: areaId, perfil_permissao_id: tpl, extras, removidas }));
    },
    async excluirMembro(id) { return ok(await (await c()).rpc('excluir_membro', { p: id })); },
    async permPerfis() { return ok(await (await c()).from('perfis_permissao').select('*').order('ordem').order('nome')); },
    async salvarPermPerfil(t) {
      const s = await c(), d = { nome: t.nome, descricao: t.descricao || '', permissoes: t.permissoes || [] };
      if (t.id) return ok(await s.from('perfis_permissao').update(d).eq('id', t.id).select().single());
      return ok(await s.from('perfis_permissao').insert({ ...d, escopo: t.escopo === 'PLATAFORMA' ? 'PLATAFORMA' : 'AREA' }).select().single());
    },
    async excluirPermPerfil(id) { return ok(await (await c()).from('perfis_permissao').delete().eq('id', id)); },

    async cursos() { return ok(await (await c()).from('cursos').select('*').order('nome')); },
    async salvarCurso(cu) {
      const s = await c(), { id, criado_por, criado_em, ...d } = cu;
      return ok(id ? await s.from('cursos').update(d).eq('id', id).select().single() : await s.from('cursos').insert(d).select().single());
    },
    // unidades (12_unidades.sql): quem edita cada curso
    async unidades() { return ok(await (await c()).from('unidades').select('*').order('ordem').order('nome')); },
    async salvarUnidade(u) {
      const s = await c(), d = { nome: u.nome, sigla: u.sigla || '', cor: u.cor || '#2a5aa8' };
      return ok(u.id ? await s.from('unidades').update(d).eq('id', u.id).select().single() : await s.from('unidades').insert({ ...d, ordem: u.ordem || 0 }).select().single());
    },
    async excluirUnidade(id) { return ok(await (await c()).from('unidades').delete().eq('id', id)); },
    async perfisUnidades() { return ok(await (await c()).from('perfis_unidades').select('*')); },
    async cursoUnidades() { return ok(await (await c()).from('cursos_unidades').select('*')); },
    async definirUnidadesCurso(cid, ids) { return ok(await (await c()).rpc('curso_definir_unidades', { p_curso: cid, p_unidades: ids })); },
    async definirUnidadesPessoa(pid, ids) { return ok(await (await c()).rpc('pessoa_definir_unidades', { p_perfil: pid, p_unidades: ids })); },

    async turmas(de, ate) { return ok(await (await c()).from('turmas').select('*').gte('inicio', de).lt('inicio', ate).order('inicio')); },
    async turma(id) { return ok(await (await c()).from('turmas').select('*').eq('id', id).maybeSingle()); },
    async salvarTurma(t) {
      const s = await c(); const id = await uid();
      if (t.id) { const { id: tid, ...patch } = t; return ok(await s.from('turmas').update(patch).eq('id', tid).select().single()); }
      return ok(await s.from('turmas').insert({ ...t, criado_por: id }).select().single());
    },
    async excluirTurma(id) { return ok(await (await c()).from('turmas').delete().eq('id', id)); },

    async inscricoes(turmaId) { return ok(await (await c()).from('inscricoes').select('*').eq('turma_id', turmaId).order('criado_em')); },
    async contagem(turmaIds) {
      if (!turmaIds.length) return {};
      const l = ok(await (await c()).from('inscricoes').select('turma_id').eq('confirmado', true).in('turma_id', turmaIds));
      return l.reduce((m, r) => ((m[r.turma_id] = (m[r.turma_id] || 0) + 1), m), {});
    },
    async ajustarInscricao(id, patch) { return ok(await (await c()).from('inscricoes').update(patch).eq('id', id)); },
    async excluirInscricao(id) { return ok(await (await c()).from('inscricoes').delete().eq('id', id)); },
    assinar(turmaId, cb) {
      let canal = null, vivo = true;
      c().then(s => { if (!vivo) return; canal = s.channel('insc-' + turmaId);
        ['inscricoes', 'provas', 'avaliacoes'].forEach(tb => canal.on('postgres_changes', { event: '*', schema: 'public', table: tb, filter: 'turma_id=eq.' + turmaId }, () => cb()));
        canal.subscribe(); });
      return () => { vivo = false; if (canal) sb.removeChannel(canal); };
    },

    async modelos() { return ok(await (await c()).from('modelos_anuncio').select('*').order('nome')); },
    async salvarModelo(m) { const id = await uid(); return ok(await (await c()).from('modelos_anuncio').upsert({ ...m, atualizado_por: id, atualizado_em: new Date().toISOString() }).select().single()); },
    async excluirModelo(id) { return ok(await (await c()).from('modelos_anuncio').delete().eq('id', id)); },
    async postarDiscord(turmaId, conteudo, tipo = 'ANUNCIO') { return ok(await (await c()).rpc('postar_discord', { p_turma: turmaId, p_conteudo: conteudo, p_tipo: tipo })); },

    async turmaPublica(token) { return ok(await (await c()).rpc('turma_publica', { p_token: token })); },
    async inscrever(token, d) { return ok(await (await c()).rpc('inscrever', { p_token: token, p_passaporte: d.passaporte, p_nome: d.nome, p_patente: d.patente, p_discord: d.discord_id || '', p_confirmado: d.confirmado, p_chave: d.chave || null })); },

    // ---- etapa 2: conteúdo dos cursos e aula
    async materiais(cid) { let q = (await c()).from('materiais').select(cid ? '*' : 'id, curso_id, ordem, titulo, ativo').order('ordem'); if (cid) q = q.eq('curso_id', cid); return ok(await q); },
    async salvarMaterial(m) { return ok(await (await c()).from('materiais').upsert({ ...m, atualizado_em: new Date().toISOString() }).select().single()); },
    async excluirMaterial(id) { return ok(await (await c()).from('materiais').delete().eq('id', id)); },
    async questoes(cid) { let q = (await c()).from('questoes').select('*').order('ordem'); if (cid) q = q.eq('curso_id', cid); return ok(await q); },
    async salvarQuestao(x) { return ok(await (await c()).from('questoes').upsert({ ...x, atualizado_em: new Date().toISOString() }).select().single()); },
    async excluirQuestao(id) { return ok(await (await c()).from('questoes').delete().eq('id', id)); },
    async criterios(cid) { let q = (await c()).from('criterios').select('*').order('ordem'); if (cid) q = q.eq('curso_id', cid); return ok(await q); },
    async salvarCriterio(x) { return ok(await (await c()).from('criterios').upsert({ ...x, atualizado_em: new Date().toISOString() }).select().single()); },
    async excluirCriterio(id) { return ok(await (await c()).from('criterios').delete().eq('id', id)); },
    async incluirAluno(tid, d) { return ok(await (await c()).from('inscricoes').insert({ turma_id: tid, passaporte: String(d.passaporte).trim().toUpperCase(), nome: d.nome.trim(), patente: d.patente, origem: 'MANUAL', presente: true, confirmado: true }).select().single()); },
    async ajustarVarias(ids, patch) { if (!ids.length) return; return ok(await (await c()).from('inscricoes').update(patch).in('id', ids)); },
    async inscricoesDe(tids) { const s = await c(); return emLotes(tids, async (l) => ok(await s.from('inscricoes').select('*').in('turma_id', l))); },
    async provas(tids) { const s = await c(); return emLotes(tids, async (l) => ok(await s.from('provas').select('*').in('turma_id', l).order('enviado_em'))); },
    async avaliacoes(tids) { const s = await c(); return emLotes(tids, async (l) => ok(await s.from('avaliacoes').select('*').in('turma_id', l).order('criado_em'))); },
    async salvarAvaliacao(a) { const id = await uid(); return ok(await (await c()).from('avaliacoes').upsert({ ...a, avaliador_id: id, criado_em: new Date().toISOString() }, { onConflict: 'inscricao_id,criterio_id,tentativa' }).select().single()); },
    async excluirAvaliacao(id) { return ok(await (await c()).from('avaliacoes').delete().eq('id', id)); },
    async excluirProva(id) { return ok(await (await c()).from('provas').delete().eq('id', id)); },
    async aulaAluno(token, chave) { return ok(await (await c()).rpc('aula_aluno', { p_token: token, p_chave: chave })); },
    async provaAluno(token, chave) { return ok(await (await c()).rpc('prova_aluno', { p_token: token, p_chave: chave })); },
    async enviarProva(token, chave, respostas) { return ok(await (await c()).rpc('enviar_prova', { p_token: token, p_chave: chave, p_respostas: respostas })); },

    // ---- editor de cursos
    async enviarImagem(cid, blob) {
      const s = await c(); const b = await reduzirImagem(blob);
      if (b.size > 5 * 1024 * 1024) throw new Error('Imagem muito grande (máximo 5 MB).');
      const ext = (b.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
      const caminho = `${cid}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      ok(await s.storage.from('materiais').upload(caminho, b, { contentType: b.type, cacheControl: '31536000', upsert: false }));
      return s.storage.from('materiais').getPublicUrl(caminho).data.publicUrl;
    },
    async versoes(cid) { return ok(await (await c()).from('conteudo_versoes').select('*').eq('curso_id', cid).order('quando', { ascending: false }).limit(300)); },
    async duplicarCurso(id, area, nome, sigla) { return ok(await (await c()).rpc('duplicar_curso', { p_curso: id, p_area: area, p_nome: nome, p_sigla: sigla || null })); },

    // ---- etapa 4: gerador de R.O.
    async roEntrar(d) { const r = ok(await (await c()).rpc('ro_entrar', { p_patente: d.patente, p_nome: d.nome, p_passaporte: d.passaporte, p_senha: d.senha })); if (r && r.erro) throw new Error(r.erro); return r; },
    // acesso da Plataforma BPE (08_acesso.sql): entrar só com passaporte e senha; criar só passaporte novo
    // a conta da equipe vem junto (11_pessoas.sql): uma conta só, passaporte e senha
    async platEntrar(d) { return comConta(ok(await (await c()).rpc('plat_entrar', { p_passaporte: d.passaporte, p_senha: d.senha })), d.senha); },
    async platCriar(d) { return comConta(ok(await (await c()).rpc('plat_criar', { p_patente: d.patente, p_nome: d.nome, p_passaporte: d.passaporte, p_senha: d.senha })), d.senha); },
    // conta antiga da equipe (logada com usuário e senha) se une ao cadastro de policial
    async unirMinhaConta(d) { const r = ok(await (await c()).rpc('minha_conta_unir', { p_passaporte: d.passaporte, p_senha: d.senha })); if (r && r.erro) throw Object.assign(new Error(r.erro), r); return r; },
    // ---- Pessoas (11_pessoas.sql)
    async pessoas() { return ok(await (await c()).rpc('pessoas_lista')) || []; },
    async pessoaSituacao(perfilId, roId, status) { return ok(await (await c()).rpc('pessoa_situacao', { p_perfil: perfilId || null, p_ro: roId || null, p_status: status })); },
    async pessoaRedefinirSenha(roId) { return ok(await (await c()).rpc('pessoa_redefinir_senha', { p_ro: roId })); },
    async pessoaExcluir(perfilId, roId) { return ok(await (await c()).rpc('pessoa_excluir', { p_perfil: perfilId || null, p_ro: roId || null })); },
    async pessoaUnir(perfilId, roId) { return ok(await (await c()).rpc('pessoa_unir', { p_perfil: perfilId, p_ro: roId })); },
    async definirCargo(perfilId, coordenador, cargoId) { return ok(await (await c()).from('perfis').update({ coordenador: !!coordenador, cargo_id: coordenador ? null : (cargoId || null) }).eq('id', perfilId).select().single()); },
    async roAcesso(chave) { return ok(await (await c()).rpc('ro_acesso', { p_chave: chave })); },
    async roUso(chave, tipo, detalhe) { return ok(await (await c()).rpc('ro_uso', { p_chave: chave, p_tipo: tipo, p_detalhe: detalhe || '' })); },
    async roUsuarios() { return ok(await (await c()).from('ro_usuarios').select(RO_COLS).order('ultimo_acesso', { ascending: false, nullsFirst: false })); },
    async roUsos(de) { return ok(await (await c()).from('ro_usos').select('*').gte('quando', de).order('quando', { ascending: false }).limit(5000)); },
    async roStatus(id, status) { return ok(await (await c()).from('ro_usuarios').update({ status }).eq('id', id).select(RO_COLS).single()); },
    async roExcluir(id) { return ok(await (await c()).from('ro_usuarios').delete().eq('id', id)); },
    async roLiberar(id) { return ok(await (await c()).from('ro_usuarios').update({ reentrada_liberada: true }).eq('id', id).select(RO_COLS).single()); },

    // ---- eventos (07_eventos.sql): quem participa usa a chave do cadastro do Gerador de R.O.; a equipe usa a sessão
    async evPublicos() { return ok(await (await c()).rpc('ev_publicos')); },
    async evPainel(chave) { return ok(await (await c()).rpc('ev_painel', { p_chave: chave })); },
    async evRegistrar(chave, d) { return ok(await (await c()).rpc('ev_registrar', { p_chave: chave, p_evento: d.evento_id, p_numero: d.numero_ro, p_quando: d.quando, p_local: d.local, p_detidos: d.detidos, p_link: d.link_fotos || '', p_obs: d.observacao || '' })); },
    async evExcluirMeu(chave, id) { return ok(await (await c()).rpc('ev_excluir', { p_chave: chave, p_registro: id })); },
    // ---- BPE Central (08_central.sql): cópia do Discord, lida com a chave do cadastro do Gerador de R.O.
    async centralConteudo(chave) { return ok(await (await c()).rpc('central_conteudo', { p_chave: chave })); },
    // o que aparece para os policiais (10_central_visibilidade.sql): só a Coordenação Geral, logada na equipe
    async centralGestao() { return ok(await (await c()).rpc('central_gestao')); },
    async centralOcultar(tipo, ref, ocultar) {
      const s = await c();
      return ok(ocultar ? await s.from('central_ocultos').upsert({ ref, tipo }) : await s.from('central_ocultos').delete().eq('ref', ref));
    },
    async eventos() { return ok(await (await c()).from('eventos').select('*').order('inicio', { ascending: false })); },
    async salvarEvento(e) {
      const { id, criado_por, criado_em, atualizado_em, ...d } = e; const s = await c();
      return ok(id ? await s.from('eventos').update(d).eq('id', id).select().single() : await s.from('eventos').insert(d).select().single());
    },
    async excluirEvento(id) { return ok(await (await c()).from('eventos').delete().eq('id', id)); },
    async evRegistros(eventoId) { return ok(await (await c()).from('evento_registros').select('*').eq('evento_id', eventoId).order('quando', { ascending: false }).limit(5000)); },
    async conferirRegistro(id, status, motivo) { return ok(await (await c()).from('evento_registros').update({ status, motivo: motivo || '' }).eq('id', id).select().single()); },
  };
}

/* ======================================================= DEMONSTRAÇÃO */
// Mesmas regras do banco, simplificadas, com dados guardados no navegador (localStorage).
// BPE Central no modo demonstração: textos de exemplo (o conteúdo real vem do Discord pelo bot)
function centralDemo() {
  const ag = new Date().toISOString(), img = (nome) => ({ url: 'img/brasao-512.webp', nome, tipo: 'image/webp', largura: 512, altura: 512 });
  let n = 0;
  const it = (secao, texto, o = {}) => ({ id: 'demo-' + (++n), secao, topico_id: null, topico_titulo: '', topico_ordem: 0, topico_fixado: false, ordem: 0, texto, imagens: [], arquivos: [], fixado: false, atualizado_em: ag, ...o });
  const top = (secao, k, titulo, texto, o = {}) => it(secao, texto, { topico_id: `t-${secao}-${k}`, topico_titulo: titulo, topico_ordem: k, ...o });
  const itens = [
    it('mapa', '# 🗺️ Mapa de Bahamas\nSetores de patrulha e pontos de apoio. **Exemplo do modo demonstração.**', { fixado: true, imagens: [img('Mapa Bahamas.png')] }),
    top('procedimentos', 0, '📌 Leia antes de tudo', '## Como usar a Central\n- Procedimentos valem para todas as unidades\n- Dúvidas: fale com seu superior', { topico_fixado: true }),
    top('procedimentos', 1, 'Apreensão de itens', '## Apreensão\n1. Revistar o suspeito\n2. Registrar os itens no R.O.\n3. Entregar na delegacia\n> Sempre com testemunha de outro policial.'),
    top('procedimentos', 2, 'Perímetro', '## Montagem de perímetro\n- Primeira viatura fecha o acesso principal\n- **Nunca** deixar o perímetro sem comunicar no rádio'),
    it('manuais', '# 📚 Manuais\n- Manual do recruta\n- Manual de abordagem\n-# Exemplo do modo demonstração.'),
    top('acao-fechada', 0, 'Banco central', '## Ação fechada: banco\n**Efetivo:** 6 policiais\n**Negociador:** oficial mais antigo\n- Perímetro de 2 viaturas\n- Atirador na cobertura'),
    top('acao-fechada', 1, 'Joalheria', '## Ação fechada: joalheria\n**Efetivo:** 4 policiais\nFoto do posicionamento (exemplo com link do Imgur):\nhttps://i.imgur.com/exemplo.png'),
    top('acao-de-rua', 0, 'Desmanche', '## Ação de rua: desmanche\n- Chegar em 2 viaturas\n- Cercar as saídas antes da abordagem'),
    it('viaturas', '# 🚓 Viaturas\n- **BPE:** Viatura padrão\n- **ASU:** Helicóptero\n- **Motor Unit:** Moto', { imagens: [img('viaturas.webp')] }),
    it('fardamento', '# 👮 Fardamento\nUse a farda da sua unidade em todo o serviço.'),
  ];
  const secoes = {}; itens.forEach(i => { secoes[i.secao] = { copiado_em: ag, mensagens: (secoes[i.secao]?.mensagens || 0) + 1 }; });
  return { itens, secoes };
}

function demoDB() {
  const CHAVE = 'bpe_demo_v3'; // v3: conta única (perfis ligados ao cadastro do policial, cargos da plataforma)
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Math.random().toString(36).slice(2) + Date.now().toString(36));
  const agora = () => new Date().toISOString();
  const h = (dias, hora, min = 0) => { const d = new Date(); d.setDate(d.getDate() + dias); d.setHours(hora, min, 0, 0); return d.toISOString(); };
  const mais = (iso, min) => new Date(new Date(iso).getTime() + min * 60000).toISOString();

  function semente() {
    const A = { cursos: uuid(), academy: uuid() };
    const P = { coord: uuid(), sup: uuid(), inst: uuid(), inst2: uuid(), est: uuid(), pend: uuid() };
    const C = { acomp: uuid(), mod: uuid(), moto: uuid(), acad: uuid() };
    const perfis = [
      { id: P.coord, usuario: 'marreta', nome: 'Marreta', patente: 'Cabo', passaporte: '11323', discord_id: '', coordenador: true, status: 'ATIVO' },
      { id: P.sup, usuario: 'bloom', nome: 'Juliana Bloom', patente: '2º Sargento', passaporte: '2201', discord_id: '', coordenador: false, status: 'ATIVO' },
      { id: P.inst, usuario: 'greco', nome: 'Daniel Greco', patente: 'Cabo', passaporte: '10619', discord_id: '', coordenador: false, status: 'ATIVO' },
      { id: P.inst2, usuario: 'santiago', nome: 'Mateus Santiago', patente: 'Capitão', passaporte: '13343', discord_id: '', coordenador: false, status: 'ATIVO' },
      { id: P.est, usuario: 'scott', nome: 'John Scott', patente: 'Soldado', passaporte: '11252', discord_id: '', coordenador: false, status: 'ATIVO' },
      { id: P.pend, usuario: 'dalton', nome: 'Hank Dalton', patente: 'Recruta', passaporte: '3274', discord_id: '', coordenador: false, status: 'PENDENTE' },
    ].map(p => ({ ...p, ro_id: null, cargo_id: null, criado_em: agora(), ultimo_acesso: null }));
    const t = (curso, dia, hora, inst, local, vagas, aux = null, extra = {}) => {
      const inicio = h(dia, hora); return { id: uuid(), curso_id: curso, inicio, fim: mais(inicio, 60), instrutor_id: inst, auxiliar_id: aux, local, vagas, status: 'AGENDADA', token: uuid(), observacoes: '', anuncio: '', anunciado_em: null, lembrete30_em: null, lembrete10_em: null, criado_por: inst, criado_em: agora(), ...extra };
    };
    const turmas = [
      t(C.mod, 1, 20, P.inst, 'Sala de briefing do BPE', 12, P.est),
      t(C.acomp, 2, 19, P.inst2, 'Garagem do BPE', 10),
      t(C.mod, 5, 21, P.inst, 'Sala de briefing do BPE', 12),
      t(C.acad, 3, 18, P.sup, 'Auditório da Academy', 20),
      t(C.acomp, -4, 19, P.inst2, 'Garagem do BPE', 10, null, { status: 'CONCLUIDA' }),
      t(C.mod, 9, 20, P.inst, 'Sala de briefing do BPE', 12),
    ];
    const nomes = [['Lucas Prado', 'Recruta', '1187'], ['Bia Moreira', 'Soldado', '2034'], ['Rafa Dutra', 'Cabo', '3310'], ['Caio Nunes', 'Soldado', '4402'], ['Duda Lima', '3º Sargento', '5120']];
    const inscricoes = nomes.map(([nome, patente, passaporte], i) => ({ id: uuid(), turma_id: turmas[0].id, nome: 'Exemplo · ' + nome, patente, passaporte, discord_id: i % 2 ? '' : '1100000000000000' + (10 + i), confirmado: i !== 3, criado_em: agora(), atualizado_em: agora() }))
      .concat(nomes.slice(0, 3).map(([nome, patente, passaporte]) => ({ id: uuid(), turma_id: turmas[1].id, nome: 'Exemplo · ' + nome, patente, passaporte, discord_id: '', confirmado: true, criado_em: agora(), atualizado_em: agora() })));
    const ins = (turma, nome, patente, passaporte, extra = {}) => ({ id: uuid(), turma_id: turma, nome, patente, passaporte, discord_id: '', confirmado: true, chave: uuid(), presente: false, conteudo_liberado: false, prova_liberada: false, tentativas: 1, origem: 'LINK', criado_em: agora(), atualizado_em: agora(), ...extra });
    inscricoes.forEach(i => Object.assign(i, { chave: uuid(), presente: false, conteudo_liberado: false, prova_liberada: false, tentativas: 1, origem: 'LINK' }));

    // conteúdo dos cursos (o mesmo da plataforma antiga)
    const materiais = [], questoes = [], criterios = [];
    [['ACOMP', C.acomp], ['MODMAP', C.mod], ['MOTO', C.moto]].forEach(([sig, cid]) => {
      CONTEUDO[sig].materiais.forEach(m => materiais.push({ id: uuid(), curso_id: cid, ativo: true, ...m }));
      CONTEUDO[sig].questoes.forEach(q => questoes.push({ id: uuid(), curso_id: cid, ativa: true, ...q }));
      CONTEUDO[sig].criterios.forEach(c => criterios.push({ id: uuid(), curso_id: cid, ...c }));
    });
    materiais.push({ id: uuid(), curso_id: C.acad, ordem: 1, ativo: true, titulo: 'Boas-vindas à Academy', conteudo: 'Exemplo de material da Academy.\nDICA: Edite este conteúdo em Cursos → Conteúdo.' });
    [['Qual código significa "afirmativo"?', ['10-4', '10-20', '10-66', '10-80']], ['O que significa 10-20?', ['Localização', 'A caminho', 'Afirmativo', 'Oficial ferido']], ['A quem o recruta deve se apresentar ao entrar em serviço?', ['Ao oficial de maior patente presente', 'A qualquer civil', 'A ninguém', 'Ao último que chegou']], ['Como deve ser a comunicação no rádio?', ['Simples e objetiva', 'Longa e detalhada', 'Só com gírias', 'Somente por texto']]]
      .forEach(([pergunta, opcoes], i) => questoes.push({ id: uuid(), curso_id: C.acad, ordem: i + 1, topico: 'Integração', pergunta, opcoes, correta: 0, ativa: true }));

    // aula acontecendo agora
    const ini = new Date(Date.now() - 20 * 60000); ini.setMinutes(Math.floor(ini.getMinutes() / 5) * 5, 0, 0);
    const aula = t(C.acomp, 0, 0, P.inst, 'Garagem do BPE', 10, P.est, { status: 'EM_ANDAMENTO' });
    aula.inicio = ini.toISOString(); aula.fim = mais(aula.inicio, 60); turmas.push(aula);
    const naAula = [['Pedro Alves', 'Soldado', '6101'], ['Lia Castro', 'Recruta', '6102'], ['Téo Barros', 'Cabo', '6103'], ['Nina Rocha', 'Soldado', '6104'], ['Gui Faria', 'Recruta', '6105'], ['Ana Prates', 'Soldado', '6106']]
      .map(([n, pt, ps], k) => ins(aula.id, n, pt, ps, { presente: k < 4, conteudo_liberado: k < 4, prova_liberada: k > 0 && k < 3, confirmado: k !== 5 }));
    inscricoes.push(...naAula);

    // histórico para os relatórios (turmas já concluídas)
    let semente_ = 7; const rnd = () => { semente_ = (semente_ * 1103515245 + 12345) % 2147483648; return semente_ / 2147483648; };
    const NOMES = ['Caio Prado', 'Bruno Lemos', 'Iara Souza', 'Rui Matos', 'Lara Dias', 'Otto Reis', 'Vivi Neves', 'Davi Luz', 'Gabi Torres', 'Enzo Lima', 'Mila Costa', 'Igor Paz', 'Sara Brito', 'Leo Ramos', 'Bia Fontes', 'Hugo Sales', 'Tati Mendes', 'Joca Pires', 'Rita Gomes', 'Nico Alves', 'Duda Melo', 'Fábio Rios', 'Jade Moura', 'Lucas Veiga'];
    const PATS = ['Recruta', 'Recruta', 'Soldado', 'Soldado', 'Cabo', '3º Sargento'];
    const provas = [], avaliacoes = [];
    const hist = [[C.acomp, 85, P.inst2], [C.mod, 78, P.inst], [C.acad, 70, P.sup], [C.acomp, 63, P.inst2], [C.mod, 55, P.inst], [C.mod, 41, P.inst2], [C.acad, 36, P.sup], [C.acomp, 29, P.inst], [C.mod, 22, P.inst], [C.acomp, 15, P.inst2], [C.mod, 9, P.inst], [C.acad, 6, P.sup]];
    hist.forEach(([cid, dias, inst], hi) => {
      const tt = t(cid, -dias, 20, inst, cid === C.acad ? 'Auditório da Academy' : 'Sala de briefing do BPE', 12, hi % 3 === 0 ? P.est : null, { status: 'CONCLUIDA', anunciado_em: h(-dias - 2, 15) });
      turmas.push(tt);
      const qs = questoes.filter(q => q.curso_id === cid), crs = criterios.filter(c => c.curso_id === cid && c.ativo);
      const n = 6 + Math.floor(rnd() * 6);
      for (let k = 0; k < n; k++) {
        const nm = NOMES[(hi * 5 + k) % NOMES.length], passaporte = String(7000 + ((hi * 5 + k) % NOMES.length) * 7);
        const presente = rnd() < 0.82;
        const i = ins(tt.id, nm, PATS[(hi + k) % PATS.length], passaporte, { presente, confirmado: true, conteudo_liberado: presente, criado_em: h(-dias - 1, 12) });
        inscricoes.push(i);
        if (!presente) continue;
        const habil = 0.55 + rnd() * 0.45; let tent = 1;
        while (tent <= 2) {
          const det = qs.map((q, qi) => { const okq = rnd() < habil + (tent - 1) * 0.15; return { n: qi + 1, questao_id: q.id, topico: q.topico, pergunta: q.pergunta, marcada: okq ? q.opcoes[q.correta] : q.opcoes[(q.correta + 1) % 4], correta: q.opcoes[q.correta], ok: okq }; });
          const acertos = det.filter(d => d.ok).length, nota = Math.round((acertos / det.length) * 100) / 10;
          const cur = { nota_minima: cid === C.acad ? 6 : 7 };
          provas.push({ id: uuid(), inscricao_id: i.id, turma_id: tt.id, curso_id: cid, tentativa: tent, enviado_em: mais(tt.inicio, 40 + tent * 10), acertos, total: det.length, nota, situacao: nota >= cur.nota_minima ? 'APROVADO' : 'REPROVADO', detalhe: det });
          if (nota >= cur.nota_minima || rnd() < 0.5) break; i.tentativas = ++tent;
        }
        crs.forEach(cr => { const nota = Math.round((6 + rnd() * 4) * 10) / 10; avaliacoes.push({ id: uuid(), inscricao_id: i.id, turma_id: tt.id, criterio_id: cr.id, tentativa: 1, avaliador_id: inst, criado_em: mais(tt.inicio, 30), nota, situacao: nota >= cr.nota_minima ? 'APROVADO' : 'REPROVADO', eliminado: false, registro: {} }); });
      }
    });
    // uma prova já entregue na aula de agora
    { const i = naAula[0], qs = questoes.filter(q => q.curso_id === C.acomp); const det = qs.map((q, qi) => ({ n: qi + 1, questao_id: q.id, topico: q.topico, pergunta: q.pergunta, marcada: q.opcoes[qi % 5 ? q.correta : 1], correta: q.opcoes[q.correta], ok: qi % 5 !== 0 || q.correta === 1 })); const acertos = det.filter(d => d.ok).length; const nota = Math.round(acertos / det.length * 100) / 10;
      provas.push({ id: uuid(), inscricao_id: i.id, turma_id: aula.id, curso_id: C.acomp, tentativa: 1, enviado_em: agora(), acertos, total: det.length, nota, situacao: nota >= 7 ? 'APROVADO' : 'REPROVADO', detalhe: det }); }

    // gerador de R.O.
    const ro_usuarios = [], ro_usos = [];
    [['Cabo', 'Marreta', '11323'], ['Soldado', 'Lucas Prado', '1187'], ['Cabo', 'Rafa Dutra', '3310'], ['2º Sargento', 'Juliana Bloom', '2201'], ['Recruta', 'Gui Faria', '6105'], ['Cabo', 'Daniel Greco', '10619']].forEach(([patente, nome, passaporte], k) => {
      const u = { id: uuid(), chave: uuid(), passaporte, nome, patente, status: k === 4 ? 'BLOQUEADO' : 'ATIVO', criado_em: h(-40 + k * 6, 14), ultimo_acesso: null, acessos: 0, copias: 0, reentrada_liberada: false }; ro_usuarios.push(u);
      const pf = perfis.find(p => p.passaporte === passaporte && ['marreta', 'bloom'].includes(p.usuario)); if (pf) pf.ro_id = u.id; // contas já unidas
      const usos = Math.floor(4 + rnd() * 30);
      for (let j = 0; j < usos; j++) { const quando = h(-Math.floor(rnd() * 30), 10 + Math.floor(rnd() * 12), Math.floor(rnd() * 60)); const tipo = j % 3 === 0 ? 'ACESSO' : rnd() < 0.8 ? 'RELATORIO' : 'MENSAGEM'; ro_usos.push({ id: ro_usos.length + 1, usuario_id: u.id, quando, tipo, detalhe: tipo === 'RELATORIO' ? ['10-31', '10-34', 'Roubo de Veículo', 'Disparos', 'Corrida Ilegal'][j % 5] : '' }); if (tipo === 'ACESSO') u.acessos++; else u.copias++; if (!u.ultimo_acesso || quando > u.ultimo_acesso) u.ultimo_acesso = quando; }
    });

    return {
      materiais, questoes, criterios, provas, avaliacoes, ro_usuarios, ro_usos,
      perfis,
      areas: [{ id: A.cursos, nome: 'Cursos', descricao: 'Especializações do BPE.', cor: '#b87a0a', ordem: 1 }, { id: A.academy, nome: 'Academy', descricao: 'Formação conduzida pela equipe da Academy.', cor: '#2a5aa8', ordem: 2 }],
      areas_discord: [{ area_id: A.cursos, webhook_url: 'https://discord.com/api/webhooks/exemplo/demo', cargo_id: '' }],
      membros: [{ perfil_id: P.sup, area_id: A.cursos, funcao: 'SUPERVISOR' }, { perfil_id: P.inst, area_id: A.cursos, funcao: 'INSTRUTOR' }, { perfil_id: P.inst2, area_id: A.cursos, funcao: 'INSTRUTOR' }, { perfil_id: P.est, area_id: A.cursos, funcao: 'ESTAGIARIO' }, { perfil_id: P.sup, area_id: A.academy, funcao: 'SUPERVISOR' }],
      cursos: [
        { id: C.acomp, area_id: A.cursos, nome: 'Curso de Acompanhamento', sigla: 'ACOMP', descricao: 'Procedimentos de acompanhamento (10-80) do BPE.', duracao_min: 60, vagas_padrao: 10, cor: '#b87a0a', ativo: true, nota_minima: 7, mostrar_nota: false },
        { id: C.mod, area_id: A.cursos, nome: 'Modulação e Mapeamento', sigla: 'MODMAP', descricao: 'Como modular no rádio: acompanhamento, troca de veículo, crise, códigos 10, códigos de patrulha e referências de localização.', duracao_min: 60, vagas_padrao: 12, cor: '#2a5aa8', ativo: true, nota_minima: 7, mostrar_nota: false },
        { id: C.moto, area_id: A.cursos, nome: 'Pilotagem e Condução Operacional · Motor Unit', sigla: 'MOTO', descricao: 'Manual da Motor Unit: conduta, princípios de segurança, pilotagem operacional, patrulha, condução defensiva, abordagem e comunicação via rádio em Bahamas.', duracao_min: 60, vagas_padrao: 10, cor: '#3c7a4a', ativo: true, nota_minima: 7, mostrar_nota: false },
        { id: C.acad, area_id: A.academy, nome: 'Integração de Recrutas', sigla: 'INT', descricao: 'Exemplo de curso da Academy.', duracao_min: 90, vagas_padrao: 20, cor: '#1f7a4d', ativo: true, nota_minima: 6, mostrar_nota: true },
      ],
      modelos_anuncio: [{ id: uuid(), area_id: null, curso_id: null, nome: 'Anúncio padrão de curso', padrao: true, atualizado_em: agora(), conteudo: '# 📢 {curso}\n**{area} · Batalhão de Polícia Estadual**\n\n🗓️ **Data:** {data_discord}\n⏰ **Começa:** {relativo}\n👮 **Instrutor:** {instrutor}\n📍 **Local:** {local}\n🎟️ **Vagas:** {vagas}\n\n{descricao}\n\n✅ **Confirme sua presença:** {link}\n-# Informe seu ID do Discord na inscrição para ser marcado nos lembretes de 30 e 10 minutos antes.' }],
      turmas, inscricoes, postagens: [], eu: null,
    };
  }
  let D;
  let memoria = null; // se o navegador bloquear o localStorage, os dados ficam só na memória desta aba
  const gravar = () => { memoria = JSON.stringify(D); try { localStorage.setItem(CHAVE, memoria); } catch (_) {} };
  const carregar = () => { let txt = null; try { txt = localStorage.getItem(CHAVE); } catch (_) {} try { D = JSON.parse(txt || memoria); } catch (_) { D = null; } if (!D || !D.perfis) { D = semente(); gravar(); } if (!D.unidades) { semUnidades(); gravar(); } };
  // unidades (12_unidades.sql): Interceptor, ASU, GTM e SWAT; Juliana Bloom é da Interceptor
  function semUnidades() {
    const u = [['Interceptor', 'INT', '#b87a0a'], ['ASU', 'ASU', '#2a5aa8'], ['GTM', 'GTM', '#3c7a4a'], ['SWAT', 'SWAT', '#7a2a2a']].map(([nome, sigla, cor], k) => ({ id: uuid(), nome, sigla, cor, ordem: k + 1 }));
    const U = Object.fromEntries(u.map(x => [x.nome, x.id])), cur = (ini) => (D.cursos.find(c => c.nome.startsWith(ini)) || {}).id;
    D.unidades = u;
    D.perfis_unidades = D.perfis.filter(p => p.usuario === 'bloom').map(p => ({ perfil_id: p.id, unidade_id: U.Interceptor }));
    D.cursos_unidades = [[cur('Curso de Acompanhamento'), U.Interceptor], [cur('Modulação'), U.Interceptor], [cur('Modulação'), U.GTM], [cur('Pilotagem'), U.GTM]]
      .filter(([c]) => c).map(([curso_id, unidade_id]) => ({ curso_id, unidade_id }));
  }
  carregar();
  window.__bpeImagemDemo = (u) => (D.imagens || {})[String(u).slice(9)] || '';
  const espera = (v) => new Promise(r => setTimeout(() => r(JSON.parse(JSON.stringify(v === undefined ? null : v))), 120));
  const falha = (m) => new Promise((_, rej) => setTimeout(() => rej(new Error(m)), 120));
  const ativo = () => D.perfis.find(p => p.id === D.eu && p.status === 'ATIVO');
  // "da equipe": ativo e com algum cargo (o policial sem cargo tem conta, mas não lê nada da equipe)
  const eu = () => { const p = ativo(); return p && (p.coordenador || p.cargo_id || D.membros.some(m => m.perfil_id === p.id)) ? p : null; };
  const tem = (perm) => { const p = eu(); if (!p) return false; if (p.coordenador) return true;
    const ids = [p.cargo_id, ...D.membros.filter(m => m.perfil_id === p.id).map(m => m.perfil_permissao_id || m.funcao)];
    return ids.some(id => ((tplsDemo().find(t => t.id === id) || {}).permissoes || []).includes(perm)); };
  const soPol = (p) => !p || !(p.coordenador || p.cargo_id || D.membros.some(m => m.perfil_id === p.id));
  const unirDemo = (pid, rid) => {
    const p = D.perfis.find(x => x.id === pid), u = D.ro_usuarios.find(x => x.id === rid);
    if (!p) throw new Error('Conta da equipe não encontrada.'); if (!u) throw new Error('Cadastro de policial não encontrado.');
    if (p.ro_id === u.id) return; if (p.ro_id) throw new Error('Esta conta já está unida a outro cadastro de policial.');
    const dup = D.perfis.find(x => x.ro_id === u.id);
    if (dup) {
      if (dup.coordenador || dup.cargo_id || D.membros.some(m => m.perfil_id === dup.id) || D.turmas.some(t => t.instrutor_id === dup.id || t.auxiliar_id === dup.id)) throw new Error(`O cadastro de ${u.patente} ${u.nome} já está ligado a outra conta com cargo ou aulas. Tire os cargos dela antes de unir.`);
      D.perfis = D.perfis.filter(x => x.id !== dup.id); if (D.eu === dup.id) D.eu = p.id;
    }
    Object.assign(p, { ro_id: u.id, nome: u.nome, patente: u.patente, passaporte: u.passaporte, status: u.status === 'ATIVO' && p.status !== 'BLOQUEADO' ? 'ATIVO' : 'BLOQUEADO' });
  };
  // pessoa com cadastro de policial: liga (ou cria) a conta e entra nela, como o login de verdade
  const ligarConta = (r) => {
    const u = D.ro_usuarios.find(x => x.chave === r.chave); if (!u) return r;
    let p = D.perfis.find(x => x.ro_id === u.id);
    if (!p) { p = { id: uuid(), usuario: 'pol-' + u.passaporte.toLowerCase(), nome: u.nome, patente: u.patente, passaporte: u.passaporte, discord_id: '', coordenador: false, cargo_id: null, ro_id: u.id, status: u.status === 'ATIVO' ? 'ATIVO' : 'BLOQUEADO', criado_em: agora(), ultimo_acesso: null }; D.perfis.push(p); }
    Object.assign(p, { nome: u.nome, patente: u.patente, passaporte: u.passaporte, ultimo_acesso: agora() }); D.eu = p.id; gravar(); return r;
  };
  const funcao = (area) => { const m = D.membros.find(m => m.perfil_id === D.eu && m.area_id === area); return eu() && m ? m.funcao : null; };
  const coord = () => !!(eu() && eu().coordenador);
  const gere = (area) => coord() || funcao(area) === 'SUPERVISOR';
  const programa = (area) => coord() || ['SUPERVISOR', 'INSTRUTOR'].includes(funcao(area));
  const areaCurso = (id) => (D.cursos.find(c => c.id === id) || {}).area_id;
  const exige = (cond) => { if (!cond) throw new Error('Você não tem permissão para fazer isso.'); };
  const TPL_PADRAO = [
    { id: 'SUPERVISOR', codigo: 'SUPERVISOR', nome: 'Supervisor', descricao: 'Gestão da área: turmas, cursos, anúncios, relatórios e equipe.', ordem: 1,
      permissoes: ['agenda.ver', 'turmas.programar', 'turmas.gerir_area', 'aula.conduzir', 'anuncios.postar', 'conteudo.ver', 'cursos.editar', 'anuncios.gerir', 'relatorios.area', 'equipe.gerir', 'equipe.aprovar', 'ro.ver'] },
    { id: 'INSTRUTOR', codigo: 'INSTRUTOR', nome: 'Instrutor', descricao: 'Programa e conduz as próprias turmas; vê o material e as avaliações.', ordem: 2, permissoes: ['agenda.ver', 'turmas.programar', 'aula.conduzir', 'anuncios.postar', 'conteudo.ver'] },
    { id: 'ESTAGIARIO', codigo: 'ESTAGIARIO', nome: 'Estagiário', descricao: 'Acompanha a agenda e ajuda nas turmas em que é auxiliar.', ordem: 3, permissoes: ['agenda.ver', 'aula.conduzir', 'anuncios.postar', 'conteudo.ver'] },
    { id: 'PLAT_SUPERVISAO', codigo: 'PLAT_SUPERVISAO', escopo: 'PLATAFORMA', nome: 'Supervisão da plataforma', descricao: 'Cuida dos acessos dos policiais, dos eventos, da BPE Central e do Gerador de R.O.', ordem: 11, permissoes: ['pessoas.ver', 'pessoas.gerir', 'central.gerir', 'eventos.validar', 'eventos.gerir', 'ro.ver', 'ro.gerir'] },
    { id: 'PLAT_EVENTOS', codigo: 'PLAT_EVENTOS', escopo: 'PLATAFORMA', nome: 'Equipe de eventos', descricao: 'Confere os registros dos eventos.', ordem: 12, permissoes: ['eventos.validar'] },
  ].map(t => ({ escopo: 'AREA', ...t }));
  const PLAT = ['pessoas.ver', 'pessoas.gerir', 'central.gerir', 'eventos.validar', 'eventos.gerir', 'ro.ver', 'ro.gerir'];
  const tplsDemo = () => (D.perm_perfis = D.perm_perfis || JSON.parse(JSON.stringify(TPL_PADRAO)));
  const conduz = (t) => !!t && (gere(areaCurso(t.curso_id)) || (!!eu() && (t.instrutor_id === D.eu || (t.auxiliar_id && t.auxiliar_id === D.eu))));
  const turmaDe = (id) => D.turmas.find(x => x.id === id);
  const hs = (str) => { let x = 2166136261; for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
  const ordemProva = (chave, cid, tent) => D.questoes.filter(q => q.curso_id === cid && q.ativa)
    .map(q => ({ q, k: hs(chave + ':' + tent + ':' + q.id), perm: [0, 1, 2, 3].sort((a, b) => hs(chave + ':' + tent + ':' + q.id + ':' + a) - hs(chave + ':' + tent + ':' + q.id + ':' + b)) }))
    .sort((a, b) => a.k - b.k);
  const alunoDaAula = (token, chave) => { const t = D.turmas.find(x => x.token === token); const i = t && D.inscricoes.find(x => x.turma_id === t.id && x.chave === chave); if (!i) throw new Error('Acesso de aluno inválido. Use o link pessoal que o instrutor passou.'); return [t, i]; };
  const protege = (i) => { if (!i.presente) { i.conteudo_liberado = false; i.prova_liberada = false; } };
  const minhasU = () => (eu() ? D.perfis_unidades.filter(x => x.perfil_id === D.eu).map(x => x.unidade_id) : []);
  const unidadesCurso = (cid) => D.cursos_unidades.filter(x => x.curso_id === cid).map(x => x.unidade_id);
  // editar um curso: Coordenação, ou quem edita cursos na área e é de uma das unidades do curso
  const gereCurso = (cid) => { if (coord()) return true; const c = D.cursos.find(x => x.id === cid); if (!c || !gere(c.area_id)) return false;
    const un = unidadesCurso(cid); return un.some(u => minhasU().includes(u)) || (!un.length && c.criado_por === D.eu); };
  const copia = (x) => (x ? JSON.parse(JSON.stringify(x)) : null);
  const versao = (tipo, cid, antes, depois) => {
    const a = copia(antes), d = copia(depois);
    if (a && d && JSON.stringify({ ...a, atualizado_em: 0 }) === JSON.stringify({ ...d, atualizado_em: 0 })) return;
    D.versoes = D.versoes || [];
    D.versoes.push({ id: D.versoes.length + 1, curso_id: cid, tipo, item_id: (d || a).id, acao: !a ? 'CRIOU' : !d ? 'EXCLUIU' : 'ALTEROU', antes: a, depois: d, autor_id: D.eu, quando: agora() });
  };
  // grava criando, alterando ou recriando (restaurar algo excluído) e registra no histórico
  const gravarItem = (lista, tipo, item) => {
    const atual = item.id && D[lista].find(x => x.id === item.id);
    const antes = copia(atual);
    let novo;
    if (atual) novo = Object.assign(atual, item, { atualizado_em: agora() });
    else { novo = { id: uuid(), ...item, atualizado_em: agora() }; D[lista].push(novo); }
    versao(tipo, novo.curso_id, antes, novo); return novo;
  };
  const pub = (t) => {
    const c = D.cursos.find(x => x.id === t.curso_id), a = D.areas.find(x => x.id === c.area_id), p = D.perfis.find(x => x.id === t.instrutor_id);
    return { curso: c.nome, area: a.nome, descricao: c.descricao, inicio: t.inicio, fim: t.fim, local: t.local, vagas: t.vagas, status: t.status, instrutor: (p.patente + ' ' + p.nome).trim(), confirmados: D.inscricoes.filter(i => i.turma_id === t.id && i.confirmado).length };
  };
  // eventos (demonstração): um evento ativo em Bahamas, com registros de exemplo
  const evPrazo = (e) => new Date(e.fim).getTime() + (e.prazo_horas || 0) * 3600000;
  const evEquipe = () => tem('eventos.validar') || tem('eventos.gerir');
  const evUsuario = (chave) => { const u = D.ro_usuarios.find(x => x.chave === chave); if (!u) throw new Error('Sua sessão expirou. Entre de novo com seu passaporte e senha.'); if (u.status === 'BLOQUEADO') throw new Error('Seu acesso está bloqueado. Fale com a Coordenação do BPE.'); return u; };
  const evRanking = (e) => {
    const g = {}; D.evento_registros.filter(r => r.evento_id === e.id && r.status === 'VALIDADO').sort((a, b) => a.criado_em.localeCompare(b.criado_em))
      .forEach(r => { const x = g[r.passaporte] = g[r.passaporte] || { passaporte: r.passaporte, detidos: 0, ros: 0, ult: '' }; Object.assign(x, { patente: r.patente, nome: r.nome, ult: r.criado_em }); x.detidos += r.detidos; x.ros++; });
    const [a, b] = e.criterio === 'ROS' ? ['ros', 'detidos'] : ['detidos', 'ros'];
    return Object.values(g).sort((x, y) => y[a] - x[a] || y[b] - x[b] || x.ult.localeCompare(y.ult)).map(({ ult, ...x }, k) => ({ pos: k + 1, ...x }));
  };
  const evSemente = () => {
    if (D.eventos) return;
    const ini = new Date(); ini.setDate(ini.getDate() - 3); ini.setHours(18, 0, 0, 0); const fim = new Date(ini); fim.setDate(fim.getDate() + 10); fim.setHours(23, 59, 0, 0);
    const e = { id: uuid(), nome: 'Operação Bahamas · Patrulha premiada', regiao: 'Bahamas', inicio: ini.toISOString(), fim: fim.toISOString(), prazo_horas: 24, criterio: 'DETIDOS', ranking_publico: true, status: 'ATIVO',
      descricao: 'Patrulhe em Bahamas e registre aqui cada R.O. com detidos.\n- Vale só ocorrência em Bahamas, dentro do período do evento.\n- O crédito é de quem abriu o R.O. no tablet.\n- Anexe as fotos no tópico do R.O. no Discord da polícia e cole o link aqui.\n- Cada registro é conferido pela Coordenação antes de contar no ranking.',
      premiacao: '1º lugar: R$ 100.000 · 2º lugar: R$ 50.000 · 3º lugar: R$ 25.000 (dinheiro do jogo)', criado_por: null, criado_em: agora(), atualizado_em: agora() };
    D.eventos = [e]; D.evento_registros = [];
    const locais = ['Praia de Bahamas', 'Posto de Bahamas', 'Píer', 'Avenida principal', 'Mercado de Bahamas'];
    D.ro_usuarios.filter(u => u.status === 'ATIVO').forEach((u, k) => {
      for (let j = 0; j < 4 - (k % 3); j++) {
        const q = new Date(ini.getTime() + (k * 7 + j * 13 + 2) * 3600000); if (q > new Date()) continue;
        const st = j === 0 && k === 1 ? 'RECUSADO' : j === 3 || (k === 3 && j === 1) ? 'PENDENTE' : 'VALIDADO';
        D.evento_registros.push({ id: uuid(), evento_id: e.id, usuario_id: u.id, passaporte: u.passaporte, nome: u.nome, patente: u.patente, numero_ro: String(48210 + k * 17 + j),
          quando: q.toISOString(), local: locais[(k + j) % locais.length], detidos: 1 + ((k + j) % 3), link_fotos: 'https://discord.com/channels/exemplo/' + (48210 + k * 17 + j), observacao: '',
          status: st, motivo: st === 'RECUSADO' ? 'Ocorrência fora de Bahamas.' : '', conferido_por: st === 'PENDENTE' ? null : D.eu, conferido_em: st === 'PENDENTE' ? null : agora(), criado_em: q.toISOString() });
      }
    });
  };
  const op = (fn) => { carregar(); try { const r = fn(); gravar(); return espera(r); } catch (e) { return falha(e.message); } };

  return {
    demo: true,
    entrarComo(id) { carregar(); D.eu = id; gravar(); },
    async sessao() { carregar(); return D.eu; },
    entrar() { return falha('No modo demonstração, escolha um dos perfis de exemplo.'); },
    async sair() { carregar(); D.eu = null; gravar(); },
    usuarioDisponivel: (u) => op(() => !D.perfis.some(p => p.usuario === u.trim().toLowerCase())),
    solicitarAcesso: (d) => op(() => {
      if (D.perfis.some(p => p.usuario === d.usuario.trim().toLowerCase())) throw new Error('Este usuário já está cadastrado.');
      const p = { id: uuid(), usuario: d.usuario.trim().toLowerCase(), nome: d.nome, patente: d.patente, passaporte: d.passaporte, discord_id: d.discord_id || '', coordenador: false, status: 'PENDENTE', criado_em: agora(), ultimo_acesso: null };
      D.perfis.push(p); D.eu = p.id; return { comSessao: true };
    }),
    trocarSenha: () => op(() => true),
    meuPerfil: () => op(() => D.perfis.find(p => p.id === D.eu) || null),
    marcarAcesso: () => op(() => { const p = D.perfis.find(p => p.id === D.eu); if (p) p.ultimo_acesso = agora(); }),
    perfis: () => op(() => (eu() ? D.perfis : D.perfis.filter(p => p.id === D.eu))),
    atualizarPerfil: (id, patch) => op(() => {
      const p = D.perfis.find(x => x.id === id); exige(p && (id === D.eu || coord() || tem('equipe.aprovar') || tem('pessoas.gerir')));
      const novo = { ...patch }; delete novo.ro_id;
      if (!coord()) { delete novo.coordenador; delete novo.cargo_id; if (!(tem('equipe.aprovar') || tem('pessoas.gerir')) || p.coordenador || id === D.eu) delete novo.status; }
      if (p.ro_id) { delete novo.nome; delete novo.patente; delete novo.passaporte; } // vêm do cadastro da Plataforma
      Object.assign(p, novo); return p;
    }),

    areas: () => op(() => (eu() ? D.areas.slice().sort((a, b) => a.ordem - b.ordem) : [])),
    salvarArea: (a) => op(() => { exige(coord()); if (a.id) { Object.assign(D.areas.find(x => x.id === a.id), a); return a; } const n = { id: uuid(), descricao: '', cor: '#2a5aa8', ordem: D.areas.length + 1, ...a }; D.areas.push(n); return n; }),
    discordArea: (id) => op(() => (gere(id) ? D.areas_discord.find(x => x.area_id === id) || null : null)),
    salvarDiscordArea: (id, d) => op(() => {
      exige(gere(id));
      if (d.webhook_url && !/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(d.webhook_url)) throw new Error('O webhook precisa começar com https://discord.com/api/webhooks/');
      if (d.cargo_id && !/^[0-9]{17,20}$/.test(d.cargo_id)) throw new Error('O ID do cargo tem 17 a 20 números.');
      D.areas_discord = D.areas_discord.filter(x => x.area_id !== id).concat({ area_id: id, webhook_url: d.webhook_url || null, cargo_id: d.cargo_id || null }); return true;
    }),
    testarWebhook: (id) => op(() => { exige(gere(id)); const w = D.areas_discord.find(x => x.area_id === id); if (!w || !w.webhook_url) throw new Error('Salve o webhook antes de testar.'); D.postagens.push({ area: id, conteudo: 'teste', em: agora() }); return { ok: true }; }),
    // demonstração: perfis de permissão simplificados (as regras completas valem no banco de verdade)
    membros: () => op(() => (eu() ? D.membros.map(m => ({ extras: [], removidas: [], ...m, perfil_permissao_id: m.perfil_permissao_id || m.funcao })) : [])),
    permPerfis: () => op(() => (eu() ? tplsDemo() : [])),
    salvarPermPerfil: (t) => op(() => {
      exige(coord()); const l = tplsDemo(); if (l.some(x => x.nome.toLowerCase() === String(t.nome).trim().toLowerCase() && x.id !== t.id)) throw new Error('Já existe um perfil de permissão com esse nome.');
      if (t.id) { const x = l.find(y => y.id === t.id); Object.assign(x, { nome: t.nome, descricao: t.descricao || '', permissoes: t.permissoes || [] }); return x; }
      const esc = t.escopo === 'PLATAFORMA' ? 'PLATAFORMA' : 'AREA'; if (esc === 'PLATAFORMA' && (t.permissoes || []).some(k => !PLAT.includes(k))) throw new Error('Um cargo da plataforma só tem permissões da plataforma.');
      const n = { id: uuid(), codigo: null, escopo: esc, nome: t.nome, descricao: t.descricao || '', permissoes: t.permissoes || [], ordem: 100 }; l.push(n); return n;
    }),
    excluirPermPerfil: (id) => op(() => {
      exige(coord()); const x = tplsDemo().find(y => y.id === id); exige(x && !x.codigo);
      if (D.membros.some(m => (m.perfil_permissao_id || m.funcao) === id)) throw new Error('Este perfil está em uso por alguém da equipe. Troque o perfil dessas pessoas antes de excluir.');
      if (D.perfis.some(p => p.cargo_id === id)) throw new Error('Este cargo está em uso. Troque o cargo dessas pessoas em Pessoas antes de excluir.');
      D.perm_perfis = tplsDemo().filter(y => y.id !== id); return true;
    }),
    definirMembro: (pid, area, tpl, extras = [], removidas = []) => op(() => {
      const atual = D.membros.find(m => m.perfil_id === pid && m.area_id === area);
      if (tpl && (tplsDemo().find(x => x.id === tpl) || {}).escopo === 'PLATAFORMA') throw new Error('Este é um cargo da plataforma. Na área, escolha um perfil da equipe de instrução.');
      const ehSup = (id) => (tplsDemo().find(x => x.id === id) || {}).permissoes?.includes('equipe.gerir');
      exige(coord() || (funcao(area) === 'SUPERVISOR' && pid !== D.eu && !ehSup(tpl) && !(extras || []).includes('equipe.gerir') && (!atual || !ehSup(atual.perfil_permissao_id || atual.funcao))));
      D.membros = D.membros.filter(m => !(m.perfil_id === pid && m.area_id === area));
      if (tpl) { const cod = (tplsDemo().find(x => x.id === tpl) || {}).codigo; D.membros.push({ perfil_id: pid, area_id: area, funcao: cod || 'INSTRUTOR', perfil_permissao_id: tpl, extras: extras || [], removidas: removidas || [] }); }
      return true;
    }),
    excluirMembro: (id) => op(() => {
      exige(coord()); if (id === D.eu) throw new Error('Você não pode excluir a si mesmo.');
      const n = D.turmas.filter(t => t.instrutor_id === id).length; const p = D.perfis.find(x => x.id === id);
      if (n) throw new Error(`${p.patente} ${p.nome} já deu aula (é instrutor de ${n} turma(s)). Para não perder o histórico, use Bloquear.`);
      D.perfis = D.perfis.filter(x => x.id !== id); D.membros = D.membros.filter(m => m.perfil_id !== id); return { ok: true };
    }),
    cursos: () => op(() => (eu() ? D.cursos : [])),
    salvarCurso: (c) => op(() => { exige(gere(c.area_id) && (c.id ? gereCurso(c.id) : coord() || minhasU().length > 0)); if (c.id) { const at = D.cursos.find(x => x.id === c.id); const antes = copia(at); Object.assign(at, c); versao('CURSO', at.id, antes, at); return c; } const n = { id: uuid(), ativo: true, ...c, criado_por: D.eu }; D.cursos.push(n); return n; }),
    unidades: () => op(() => (eu() ? D.unidades.slice().sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome)) : [])),
    salvarUnidade: (u) => op(() => {
      exige(coord()); const nm = String(u.nome || '').trim(); if (nm.length < 2) throw new Error('Dê um nome à unidade.');
      if (D.unidades.some(x => x.nome.toLowerCase() === nm.toLowerCase() && x.id !== u.id)) throw new Error('Já existe uma unidade com esse nome.');
      const d = { nome: nm, sigla: (u.sigla || '').trim(), cor: u.cor || '#2a5aa8' };
      if (u.id) return Object.assign(D.unidades.find(x => x.id === u.id), d);
      const n = { id: uuid(), ordem: D.unidades.length + 1, ...d }; D.unidades.push(n); return n;
    }),
    excluirUnidade: (id) => op(() => {
      exige(coord()); if (D.cursos_unidades.some(x => x.unidade_id === id)) throw new Error('Esta unidade está marcada em cursos. Tire a unidade desses cursos antes de excluir.');
      D.unidades = D.unidades.filter(x => x.id !== id); D.perfis_unidades = D.perfis_unidades.filter(x => x.unidade_id !== id); return true;
    }),
    perfisUnidades: () => op(() => (eu() ? D.perfis_unidades : [])),
    cursoUnidades: () => op(() => (eu() ? D.cursos_unidades : [])),
    definirUnidadesCurso: (cid, ids) => op(() => {
      if (!gereCurso(cid)) throw new Error('Você não edita este curso: ele é de outra unidade.');
      const novas = [...new Set(ids)].filter(u => D.unidades.some(x => x.id === u)), atuais = unidadesCurso(cid), minhas = minhasU();
      if (!coord()) {
        if (atuais.some(a => !novas.includes(a) && !minhas.includes(a))) throw new Error('Você só pode tirar as suas unidades do curso. Para tirar outra unidade, fale com a Coordenação Geral.');
        if (!novas.some(u => minhas.includes(u))) throw new Error('Mantenha pelo menos uma das suas unidades no curso (senão você deixa de editá-lo). Para passar o curso a outra unidade, fale com a Coordenação Geral.');
      }
      D.cursos_unidades = D.cursos_unidades.filter(x => x.curso_id !== cid).concat(novas.map(u => ({ curso_id: cid, unidade_id: u }))); return { ok: true };
    }),
    definirUnidadesPessoa: (pid, ids) => op(() => {
      if (!coord()) throw new Error('Só a Coordenação Geral define a unidade das pessoas.');
      const novas = [...new Set(ids)].filter(u => D.unidades.some(x => x.id === u));
      D.perfis_unidades = D.perfis_unidades.filter(x => x.perfil_id !== pid).concat(novas.map(u => ({ perfil_id: pid, unidade_id: u }))); return { ok: true };
    }),
    turmas: (de, ate) => op(() => (eu() ? D.turmas.filter(t => t.inicio >= de && t.inicio < ate).sort((a, b) => a.inicio.localeCompare(b.inicio)) : [])),
    turma: (id) => op(() => (eu() ? D.turmas.find(t => t.id === id) || null : null)),
    salvarTurma: (t) => op(() => {
      const area = areaCurso(t.curso_id || (D.turmas.find(x => x.id === t.id) || {}).curso_id);
      if (t.id) {
        const atual = D.turmas.find(x => x.id === t.id);
        exige(gere(area) || atual.instrutor_id === D.eu || atual.criado_por === D.eu);
        exige(gere(area) || (programa(area) && (t.instrutor_id || atual.instrutor_id) === D.eu));
        Object.assign(atual, t); return atual;
      }
      exige(gere(area) || (programa(area) && t.instrutor_id === D.eu));
      const n = { id: uuid(), token: uuid(), status: 'AGENDADA', observacoes: '', anuncio: '', anunciado_em: null, lembrete30_em: null, lembrete10_em: null, auxiliar_id: null, criado_por: D.eu, criado_em: agora(), ...t };
      D.turmas.push(n); return n;
    }),
    excluirTurma: (id) => op(() => { const t = D.turmas.find(x => x.id === id); exige(gere(areaCurso(t.curso_id))); D.turmas = D.turmas.filter(x => x.id !== id); D.inscricoes = D.inscricoes.filter(i => i.turma_id !== id); return true; }),
    inscricoes: (tid) => op(() => (eu() ? D.inscricoes.filter(i => i.turma_id === tid).sort((a, b) => a.criado_em.localeCompare(b.criado_em)) : [])),
    contagem: (ids) => op(() => D.inscricoes.filter(i => i.confirmado && ids.includes(i.turma_id)).reduce((m, i) => ((m[i.turma_id] = (m[i.turma_id] || 0) + 1), m), {})),
    ajustarInscricao: (id, patch) => op(() => { const i = D.inscricoes.find(x => x.id === id); exige(conduz(turmaDe(i.turma_id))); const { chave, turma_id, ...resto } = patch; Object.assign(i, resto, { atualizado_em: agora() }); protege(i); return true; }),
    ajustarVarias: (ids, patch) => op(() => { const { chave, turma_id, ...resto } = patch; D.inscricoes.filter(i => ids.includes(i.id)).forEach(i => { exige(conduz(turmaDe(i.turma_id))); Object.assign(i, resto, { atualizado_em: agora() }); protege(i); }); return true; }),
    incluirAluno: (tid, d) => op(() => {
      exige(conduz(turmaDe(tid))); const pass = String(d.passaporte || '').trim().toUpperCase();
      if (!/^[0-9A-Z-]{1,12}$/.test(pass)) throw new Error('Passaporte inválido.'); if ((d.nome || '').trim().length < 2) throw new Error('Informe o nome.');
      if (D.inscricoes.some(i => i.turma_id === tid && i.passaporte === pass)) throw new Error('Este passaporte já está na lista.');
      const n = { id: uuid(), turma_id: tid, passaporte: pass, nome: d.nome.trim(), patente: d.patente, discord_id: '', confirmado: true, chave: uuid(), presente: true, conteudo_liberado: false, prova_liberada: false, tentativas: 1, origem: 'MANUAL', criado_em: agora(), atualizado_em: agora() };
      D.inscricoes.push(n); return n;
    }),
    inscricoesDe: (tids) => op(() => (eu() ? D.inscricoes.filter(i => tids.includes(i.turma_id)) : [])),
    materiais: (cid) => op(() => (eu() ? D.materiais.filter(m => !cid || m.curso_id === cid).sort((a, b) => a.ordem - b.ordem) : [])),
    salvarMaterial: (m) => op(() => { exige(gereCurso(m.curso_id)); if (!(m.titulo || '').trim()) throw new Error('Dê um título ao tópico.'); return gravarItem('materiais', 'MATERIAL', { ativo: true, ...m }); }),
    excluirMaterial: (id) => op(() => { const m = D.materiais.find(x => x.id === id); exige(gereCurso(m.curso_id)); D.materiais = D.materiais.filter(x => x.id !== id); versao('MATERIAL', m.curso_id, m, null); return true; }),
    questoes: (cid) => op(() => (eu() ? D.questoes.filter(q => !cid || q.curso_id === cid).sort((a, b) => a.ordem - b.ordem) : [])),
    salvarQuestao: (q) => op(() => { exige(gereCurso(q.curso_id)); if ((q.pergunta || '').trim().length < 3) throw new Error('Escreva a pergunta.'); if (!q.opcoes || q.opcoes.length !== 4 || q.opcoes.some(o => !String(o).trim())) throw new Error('Preencha as 4 alternativas.'); return gravarItem('questoes', 'QUESTAO', { ativa: true, ...q }); }),
    excluirQuestao: (id) => op(() => { const q = D.questoes.find(x => x.id === id); exige(gereCurso(q.curso_id)); D.questoes = D.questoes.filter(x => x.id !== id); versao('QUESTAO', q.curso_id, q, null); return true; }),
    criterios: (cid) => op(() => (eu() ? D.criterios.filter(c => !cid || c.curso_id === cid).sort((a, b) => a.ordem - b.ordem) : [])),
    salvarCriterio: (c) => op(() => { exige(gereCurso(c.curso_id)); if (!(c.nome || '').trim()) throw new Error('Dê um nome ao critério.'); return gravarItem('criterios', 'CRITERIO', { ativo: true, ...c }); }),
    excluirCriterio: (id) => op(() => { const c = D.criterios.find(x => x.id === id); exige(gereCurso(c.curso_id)); D.criterios = D.criterios.filter(x => x.id !== id); D.avaliacoes = D.avaliacoes.filter(a => a.criterio_id !== id); versao('CRITERIO', c.curso_id, c, null); return true; }),
    enviarImagem: (cid, blob) => { carregar(); if (!gereCurso(cid)) return falha('Você não tem permissão para fazer isso.');
      return reduzirImagem(blob, 1000, 0.8).then(b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('Não foi possível ler a imagem.')); r.readAsDataURL(b); }))
        .then(dataUrl => { carregar(); D.imagens = D.imagens || {}; const id = uuid().slice(0, 13); D.imagens[id] = dataUrl; gravar(); return 'demo-img:' + id; }); },
    versoes: (cid) => op(() => { exige(gereCurso(cid)); return (D.versoes || []).filter(v => v.curso_id === cid).sort((a, b) => b.id - a.id).slice(0, 300); }),
    duplicarCurso: (id, area, nome, sigla) => op(() => {
      const o = D.cursos.find(x => x.id === id); const nm = String(nome || '').trim();
      if (!gere(area)) throw new Error('Você só pode criar cursos nas áreas que supervisiona.');
      if (!coord() && !minhasU().length) throw new Error('Para criar cursos, a Coordenação Geral precisa marcar a sua unidade em Pessoas.');
      if (nm.length < 2) throw new Error('Dê um nome ao novo curso.');
      if (D.cursos.some(x => x.area_id === area && x.nome.toLowerCase() === nm.toLowerCase())) throw new Error('Já existe um curso com esse nome nesta área.');
      const n = { ...copia(o), id: uuid(), area_id: area, nome: nm, sigla: (sigla || '').trim() || o.sigla, ativo: true, criado_por: D.eu }; D.cursos.push(n);
      let un = unidadesCurso(id).filter(u => coord() || minhasU().includes(u)); if (!un.length && !coord()) un = minhasU();
      un.forEach(u => D.cursos_unidades.push({ curso_id: n.id, unidade_id: u }));
      ['materiais', 'questoes', 'criterios'].forEach(l => D[l].filter(x => x.curso_id === id).forEach(x => D[l].push({ ...copia(x), id: uuid(), curso_id: n.id })));
      return n.id;
    }),
    provas: (tids) => op(() => D.provas.filter(p => tids.includes(p.turma_id) && conduz(turmaDe(p.turma_id)))),
    avaliacoes: (tids) => op(() => D.avaliacoes.filter(a => tids.includes(a.turma_id) && conduz(turmaDe(a.turma_id)))),
    salvarAvaliacao: (a) => op(() => {
      exige(conduz(turmaDe(a.turma_id)));
      const atual = D.avaliacoes.find(x => x.inscricao_id === a.inscricao_id && x.criterio_id === a.criterio_id && x.tentativa === a.tentativa);
      if (atual) { Object.assign(atual, a, { avaliador_id: D.eu, criado_em: agora() }); return atual; }
      const n = { id: uuid(), ...a, avaliador_id: D.eu, criado_em: agora() }; D.avaliacoes.push(n); return n;
    }),
    excluirAvaliacao: (id) => op(() => { const a = D.avaliacoes.find(x => x.id === id); exige(conduz(turmaDe(a.turma_id))); D.avaliacoes = D.avaliacoes.filter(x => x.id !== id); return true; }),
    excluirProva: (id) => op(() => { const p = D.provas.find(x => x.id === id); exige(gere(areaCurso(p.curso_id))); D.provas = D.provas.filter(x => x.id !== id); return true; }),
    aulaAluno: (token, chave) => op(() => {
      const [t, i] = alunoDaAula(token, chave); const c = D.cursos.find(x => x.id === t.curso_id);
      const pv = D.provas.filter(p => p.inscricao_id === i.id).sort((a, b) => a.tentativa - b.tentativa); const ult = pv[pv.length - 1];
      return { turma: pub(t), aluno: { nome: i.nome, patente: i.patente, passaporte: i.passaporte, confirmado: i.confirmado, presente: i.presente, conteudo_liberado: i.conteudo_liberado && i.presente, prova_liberada: i.prova_liberada && i.presente && pv.length < i.tentativas && t.status !== 'CANCELADA', tentativas: i.tentativas, feitas: pv.length },
        ultima: ult ? { tentativa: ult.tentativa, enviado_em: ult.enviado_em, situacao: c.mostrar_nota ? ult.situacao : null, nota: c.mostrar_nota ? ult.nota : null, acertos: c.mostrar_nota ? ult.acertos : null, total: ult.total } : null,
        material: i.conteudo_liberado && i.presente ? D.materiais.filter(m => m.curso_id === c.id && m.ativo).sort((a, b) => a.ordem - b.ordem).map(m => ({ titulo: m.titulo, conteudo: m.conteudo })) : null };
    }),
    provaAluno: (token, chave) => op(() => {
      const [t, i] = alunoDaAula(token, chave); const feitas = D.provas.filter(p => p.inscricao_id === i.id).length;
      if (!(i.presente && i.prova_liberada) || t.status === 'CANCELADA') throw new Error('A avaliação ainda não foi liberada pelo instrutor.');
      if (feitas >= i.tentativas) throw new Error('Você já enviou esta avaliação.');
      const o = ordemProva(i.chave, t.curso_id, feitas + 1); if (!o.length) throw new Error('Este curso ainda não tem questões cadastradas. Avise o instrutor.');
      return o.map((x, k) => ({ n: k + 1, topico: x.q.topico, pergunta: x.q.pergunta, opcoes: x.perm.map(j => x.q.opcoes[j]) }));
    }),
    enviarProva(token, chave, respostas) {
      return op(() => {
        const [t, i] = alunoDaAula(token, chave); const c = D.cursos.find(x => x.id === t.curso_id); const feitas = D.provas.filter(p => p.inscricao_id === i.id).length;
        if (!(i.presente && i.prova_liberada) || t.status === 'CANCELADA') throw new Error('A avaliação não está liberada.');
        if (feitas >= i.tentativas) throw new Error('Você já enviou esta avaliação.');
        const tent = feitas + 1; let acertos = 0;
        const det = ordemProva(i.chave, t.curso_id, tent).map((x, k) => { const r = respostas[k]; const marc = (typeof r === 'number' && r >= 0 && r <= 3) ? x.perm[r] : null; const okq = marc === x.q.correta; if (okq) acertos++; return { n: k + 1, questao_id: x.q.id, topico: x.q.topico, pergunta: x.q.pergunta, marcada: marc === null ? '(em branco)' : x.q.opcoes[marc], correta: x.q.opcoes[x.q.correta], ok: okq }; });
        const nota = Math.round((acertos / det.length) * 100) / 10;
        D.provas.push({ id: uuid(), inscricao_id: i.id, turma_id: t.id, curso_id: c.id, tentativa: tent, enviado_em: agora(), acertos, total: det.length, nota, situacao: nota >= c.nota_minima ? 'APROVADO' : 'REPROVADO', detalhe: det });
        i.prova_liberada = false; i.atualizado_em = agora(); return true;
      }).then(() => this.aulaAluno(token, chave));
    },
    roEntrar: (d) => op(() => {
      const pass = String(d.passaporte || '').trim().toUpperCase();
      if (!/^[0-9A-Z-]{1,12}$/.test(pass)) throw new Error('Passaporte inválido: use só números e letras.'); if ((d.nome || '').trim().length < 2) throw new Error('Informe seu nome no jogo.'); if ((d.patente || '').length < 2) throw new Error('Selecione sua patente.');
      let u = D.ro_usuarios.find(x => x.passaporte === pass);
      const sen = String(d.senha || ''); if (sen.length < 4 || sen.length > 72) throw new Error('A senha precisa ter de 4 a 72 caracteres.');
      if (u && u.status === 'BLOQUEADO') throw new Error('Seu acesso ao Gerador de R.O. está bloqueado. Fale com a Coordenação.');
      if (u && !u.reentrada_liberada && u.senha && u.senha !== sen) throw new Error('Senha incorreta.'); // demonstração: sem travamento por tentativas
      if (u) Object.assign(u, { nome: d.nome.trim(), patente: d.patente, senha: (u.reentrada_liberada || !u.senha) ? sen : u.senha, chave: u.reentrada_liberada ? uuid() : u.chave, reentrada_liberada: false });
      else { u = { id: uuid(), chave: uuid(), passaporte: pass, nome: d.nome.trim(), patente: d.patente, senha: sen, status: 'ATIVO', criado_em: agora(), ultimo_acesso: null, acessos: 0, copias: 0, reentrada_liberada: false }; D.ro_usuarios.push(u); }
      return { chave: u.chave, nome: u.nome, patente: u.patente, passaporte: u.passaporte };
    }),
    platEntrar: (d) => {
      let u = null; carregar(); u = D.ro_usuarios.find(x => x.passaporte === String(d.passaporte || '').trim().toUpperCase());
      if (!u) return falha('Este passaporte ainda não tem cadastro na Plataforma BPE. Use "Criar cadastro".');
      return db.roEntrar({ ...d, patente: u.patente, nome: u.nome }).then(r => { carregar(); return ligarConta(r); });
    },
    platCriar: (d) => {
      carregar(); const u = D.ro_usuarios.find(x => x.passaporte === String(d.passaporte || '').trim().toUpperCase());
      if (u && u.senha && !u.reentrada_liberada) return falha('Este passaporte já tem cadastro. Use "Entrar" com a sua senha. Esqueceu? Peça à Coordenação para redefinir.');
      return db.roEntrar(d).then(r => { carregar(); return ligarConta(r); });
    },
    unirMinhaConta: (d) => {
      carregar(); const me = D.perfis.find(p => p.id === D.eu);
      if (!me || me.ro_id) return falha('Entre com o login antigo da equipe para unir a sua conta.');
      const u = D.ro_usuarios.find(x => x.passaporte === String(d.passaporte || '').trim().toUpperCase());
      if (!u) return falha('Este passaporte ainda não tem cadastro na Plataforma BPE. Crie o cadastro na página inicial e volte aqui.');
      return db.roEntrar({ ...d, patente: u.patente, nome: u.nome }).then(r => { carregar(); unirDemo(me.id, u.id); gravar(); return r; });
    },
    roAcesso: (chave) => op(() => {
      const u = D.ro_usuarios.find(x => x.chave === chave); if (!u) throw new Error('Sua sessão expirou. Entre de novo com seu passaporte e senha.');
      if (u.status === 'BLOQUEADO') throw new Error('Seu acesso ao Gerador de R.O. está bloqueado. Fale com a Coordenação.');
      u.ultimo_acesso = agora(); u.acessos++; D.ro_usos.push({ id: D.ro_usos.length + 1, usuario_id: u.id, quando: agora(), tipo: 'ACESSO', detalhe: '' });
      return { nome: u.nome, patente: u.patente, passaporte: u.passaporte };
    }),
    roUso: (chave, tipo, detalhe) => op(() => {
      const u = D.ro_usuarios.find(x => x.chave === chave && x.status === 'ATIVO'); if (!u || !['RELATORIO', 'MENSAGEM'].includes(tipo)) return false;
      const ult = D.ro_usos.filter(x => x.usuario_id === u.id && x.tipo !== 'ACESSO').pop(); if (ult && Date.now() - new Date(ult.quando).getTime() < 5000) return false;
      D.ro_usos.push({ id: D.ro_usos.length + 1, usuario_id: u.id, quando: agora(), tipo, detalhe: String(detalhe || '').slice(0, 120) }); u.copias++; u.ultimo_acesso = agora(); return true;
    }),
    pessoas: () => op(() => {
      exige(coord() || tem('pessoas.ver') || tem('pessoas.gerir'));
      const linhas = D.ro_usuarios.map(r => ({ r, p: D.perfis.find(p => p.ro_id === r.id) })).concat(D.perfis.filter(p => !p.ro_id || !D.ro_usuarios.some(r => r.id === p.ro_id)).map(p => ({ r: null, p })));
      return linhas.map(({ r, p }) => ({ perfil_id: p ? p.id : null, ro_id: r ? r.id : null, passaporte: r ? r.passaporte : p.passaporte, nome: r ? r.nome : p.nome, patente: r ? r.patente : p.patente,
        usuario: p ? p.usuario : null, discord_id: p ? p.discord_id : null, coordenador: !!(p && p.coordenador), cargo_id: p ? p.cargo_id || null : null, perfil_status: p ? p.status : null, ro_status: r ? r.status : null,
        reentrada_liberada: !!(r && r.reentrada_liberada), criado_em: (r || p).criado_em, ultimo_acesso: [r && r.ultimo_acesso, p && p.ultimo_acesso].filter(Boolean).sort().pop() || null,
        acessos: r ? r.acessos : 0, copias: r ? r.copias : 0, turmas: p ? D.turmas.filter(t => t.instrutor_id === p.id).length : 0 })).sort((a, b) => a.nome.localeCompare(b.nome));
    }),
    pessoaSituacao: (pid, rid, status) => op(() => {
      const p = pid ? D.perfis.find(x => x.id === pid) : D.perfis.find(x => x.ro_id === rid); const r = D.ro_usuarios.find(x => x.id === (rid || (p && p.ro_id)));
      exige(tem('pessoas.gerir') || (!r && tem('equipe.aprovar')));
      if (p && p.id === D.eu) throw new Error('Você não pode alterar o seu próprio acesso.');
      if (!coord() && !soPol(p)) throw new Error('Só a Coordenação Geral altera o acesso de quem tem cargo ou é da equipe de cursos.');
      if (r) r.status = status; if (p) p.status = status; return { ok: true };
    }),
    pessoaRedefinirSenha: (rid) => op(() => {
      exige(tem('pessoas.gerir') || tem('ro.gerir')); const p = D.perfis.find(x => x.ro_id === rid);
      if (!coord() && !soPol(p)) throw new Error('Só a Coordenação Geral redefine a senha de quem tem cargo ou é da equipe de cursos.');
      if (p && p.id === D.eu) throw new Error('Para trocar a sua própria senha, peça a outro coordenador.');
      D.ro_usuarios.find(x => x.id === rid).reentrada_liberada = true; return { ok: true };
    }),
    pessoaExcluir: (pid, rid) => op(() => {
      exige(coord()); const p = pid ? D.perfis.find(x => x.id === pid) : D.perfis.find(x => x.ro_id === rid);
      if (p && p.id === D.eu) throw new Error('Você não pode excluir a si mesmo.');
      const n = p ? D.turmas.filter(t => t.instrutor_id === p.id).length : 0;
      if (n) throw new Error(`${p.patente} ${p.nome} já deu aula (é instrutor de ${n} turma(s)). Para não perder o histórico, use Bloquear.`);
      const r = rid || (p && p.ro_id);
      if (p) { D.perfis = D.perfis.filter(x => x.id !== p.id); D.membros = D.membros.filter(m => m.perfil_id !== p.id); D.perfis_unidades = (D.perfis_unidades || []).filter(x => x.perfil_id !== p.id); }
      if (r) { D.ro_usuarios = D.ro_usuarios.filter(x => x.id !== r); D.ro_usos = D.ro_usos.filter(x => x.usuario_id !== r); }
      return { ok: true };
    }),
    pessoaUnir: (pid, rid) => op(() => { exige(coord()); unirDemo(pid, rid); return { ok: true }; }),
    definirCargo: (pid, coordenador, cargoId) => op(() => {
      exige(coord()); const p = D.perfis.find(x => x.id === pid); exige(p);
      if (cargoId && !coordenador && (tplsDemo().find(t => t.id === cargoId) || {}).escopo !== 'PLATAFORMA') throw new Error('Escolha um cargo da plataforma.');
      p.coordenador = !!coordenador; p.cargo_id = coordenador ? null : (cargoId || null); return p;
    }),
    roUsuarios: () => op(() => { exige(tem('ro.ver') || tem('ro.gerir') || tem('pessoas.ver') || tem('pessoas.gerir')); return D.ro_usuarios.map(({ chave, senha, ...u }) => u).sort((a, b) => String(b.ultimo_acesso || '').localeCompare(String(a.ultimo_acesso || ''))); }),
    roUsos: (de) => op(() => { exige(tem('ro.ver') || tem('ro.gerir') || tem('pessoas.ver') || tem('pessoas.gerir')); return D.ro_usos.filter(x => x.quando >= de).sort((a, b) => b.quando.localeCompare(a.quando)); }),
    roStatus: (id, status) => op(() => { exige(coord()); const u = D.ro_usuarios.find(x => x.id === id); u.status = status; const { chave, senha, ...r } = u; return r; }),
    roExcluir: (id) => op(() => { exige(coord()); D.ro_usuarios = D.ro_usuarios.filter(x => x.id !== id); D.ro_usos = D.ro_usos.filter(x => x.usuario_id !== id); return true; }),
    roLiberar: (id) => op(() => { exige(coord()); const u = D.ro_usuarios.find(x => x.id === id); u.reentrada_liberada = true; const { chave, senha, ...r } = u; return r; }),

    // ---- eventos: mesmas regras do 07_eventos.sql, simplificadas
    evPublicos: () => op(() => { evSemente(); return D.eventos.filter(e => e.status === 'ATIVO' && evPrazo(e) > Date.now()).map(({ id, nome, regiao, inicio, fim }) => ({ id, nome, regiao, inicio, fim })); }),
    evPainel: (chave) => op(() => {
      evSemente(); const u = evUsuario(chave);
      return { eu: { nome: u.nome, patente: u.patente, passaporte: u.passaporte },
        eventos: D.eventos.filter(e => e.status === 'ATIVO' || (e.status === 'ENCERRADO' && new Date(e.fim).getTime() > Date.now() - 30 * 864e5))
          .sort((a, b) => (b.status === 'ATIVO') - (a.status === 'ATIVO') || b.fim.localeCompare(a.fim))
          .map(e => ({ ...e, aberto: e.status === 'ATIVO' && Date.now() >= new Date(e.inicio).getTime() && Date.now() <= evPrazo(e),
            meus: D.evento_registros.filter(r => r.evento_id === e.id && r.passaporte === u.passaporte).sort((a, b) => b.quando.localeCompare(a.quando)),
            ranking: e.ranking_publico ? evRanking(e).map(({ passaporte, ...x }) => ({ ...x, eu: passaporte === u.passaporte })) : null })) };
    }),
    evRegistrar: (chave, d) => op(() => {
      evSemente(); const u = evUsuario(chave); const e = D.eventos.find(x => x.id === d.evento_id);
      const num = String(d.numero_ro || '').replace(/[\s#º°]/g, '').toUpperCase(), q = new Date(d.quando).getTime(), lk = String(d.link_fotos || '').trim();
      if (!e || e.status !== 'ATIVO') throw new Error('Este evento não está recebendo registros.');
      if (Date.now() < new Date(e.inicio).getTime()) throw new Error('O evento ainda não começou.');
      if (Date.now() > evPrazo(e)) throw new Error('O prazo para registrar neste evento acabou.');
      if (!/^[0-9A-Z-]{1,20}$/.test(num)) throw new Error('Número do R.O. inválido: use o número que o tablet gerou.');
      if (!q || q < new Date(e.inicio).getTime() || q > new Date(e.fim).getTime()) throw new Error('A ocorrência precisa ter acontecido durante o evento.');
      if (q > Date.now() + 600000) throw new Error('A data da ocorrência está no futuro.');
      if (String(d.local || '').trim().length < 2) throw new Error('Informe o local da ocorrência.');
      if (!(d.detidos >= 1 && d.detidos <= 30)) throw new Error('Informe quantos detidos (de 1 a 30).');
      if (lk && !/^https:\/\//.test(lk)) throw new Error('O link das fotos precisa começar com https://');
      if (D.evento_registros.some(r => r.evento_id === e.id && r.numero_ro === num)) throw new Error(`O R.O. ${num} já foi registrado neste evento. Se foi engano de outra pessoa, fale com a Coordenação.`);
      const r = { id: uuid(), evento_id: e.id, usuario_id: u.id, passaporte: u.passaporte, nome: u.nome, patente: u.patente, numero_ro: num, quando: new Date(q).toISOString(), local: String(d.local).trim().slice(0, 80),
        detidos: Number(d.detidos), link_fotos: lk.slice(0, 500), observacao: String(d.observacao || '').trim().slice(0, 500), status: 'PENDENTE', motivo: '', conferido_por: null, conferido_em: null, criado_em: agora() };
      D.evento_registros.push(r); return { id: r.id, numero_ro: num };
    }),
    centralConteudo: (chave) => op(() => {
      evUsuario(chave); const d = centralDemo(), oc = new Set((D.central_ocultos || []).map(o => o.ref));
      d.itens = d.itens.filter(i => !oc.has(i.secao) && !oc.has(i.id) && !oc.has(i.topico_id || '')); Object.keys(d.secoes).forEach(k => { if (oc.has(k)) delete d.secoes[k]; });
      return d;
    }),
    centralGestao: () => op(() => { if (!tem('central.gerir')) throw new Error('Seu cargo não inclui escolher o que aparece na BPE Central.'); return { ...centralDemo(), ocultos: D.central_ocultos || [] }; }),
    centralOcultar: (tipo, ref, ocultar) => op(() => {
      exige(tem('central.gerir')); D.central_ocultos = (D.central_ocultos || []).filter(o => o.ref !== ref);
      if (ocultar) D.central_ocultos.push({ ref, tipo }); return true;
    }),
    evExcluirMeu: (chave, id) => op(() => { const u = evUsuario(chave); const k = D.evento_registros.findIndex(r => r.id === id && r.passaporte === u.passaporte && r.status === 'PENDENTE'); if (k < 0) throw new Error('Só dá para apagar registros seus que ainda estão pendentes.'); D.evento_registros.splice(k, 1); return true; }),
    eventos: () => op(() => { evSemente(); exige(evEquipe()); return D.eventos.slice().sort((a, b) => b.inicio.localeCompare(a.inicio)); }),
    salvarEvento: (e) => op(() => {
      evSemente(); exige(tem('eventos.gerir'));
      if (!e.nome || e.nome.trim().length < 3) throw new Error('Dê um nome ao evento (pelo menos 3 letras).');
      if (!(new Date(e.fim) > new Date(e.inicio))) throw new Error('O fim precisa ser depois do início.');
      const atual = e.id && D.eventos.find(x => x.id === e.id);
      if (atual) return Object.assign(atual, e, { atualizado_em: agora() });
      const novo = { ...e, id: uuid(), criado_por: D.eu, criado_em: agora(), atualizado_em: agora() }; D.eventos.push(novo); return novo;
    }),
    excluirEvento: (id) => op(() => { exige(tem('eventos.gerir')); D.eventos = D.eventos.filter(e => e.id !== id); D.evento_registros = D.evento_registros.filter(r => r.evento_id !== id); return null; }),
    evRegistros: (id) => op(() => { evSemente(); exige(evEquipe()); return D.evento_registros.filter(r => r.evento_id === id).sort((a, b) => b.quando.localeCompare(a.quando)); }),
    conferirRegistro: (id, status, motivo) => op(() => {
      exige(evEquipe()); const r = D.evento_registros.find(x => x.id === id);
      Object.assign(r, { status, motivo: status === 'RECUSADO' ? String(motivo || '').slice(0, 300) : '', conferido_por: status === 'PENDENTE' ? null : D.eu, conferido_em: status === 'PENDENTE' ? null : agora() }); return r;
    }),
    excluirInscricao: (id) => op(() => { const i = D.inscricoes.find(x => x.id === id); const t = D.turmas.find(x => x.id === i.turma_id); exige(gere(areaCurso(t.curso_id)) || t.instrutor_id === D.eu); D.inscricoes = D.inscricoes.filter(x => x.id !== id); return true; }),
    assinar(tid, cb) {
      const foto = () => JSON.stringify([D.inscricoes.filter(i => i.turma_id === tid), D.provas.filter(p => p.turma_id === tid).length, D.avaliacoes.filter(a => a.turma_id === tid)]);
      let ultimo = foto();
      const checa = () => { carregar(); const s = foto(); if (s !== ultimo) { ultimo = s; cb(); } };
      const iv = setInterval(checa, 2000); window.addEventListener('storage', checa);
      return () => { clearInterval(iv); window.removeEventListener('storage', checa); };
    },
    modelos: () => op(() => (eu() ? D.modelos_anuncio : [])),
    salvarModelo: (m) => op(() => {
      exige(coord() || (m.area_id && gere(m.area_id)) || (m.curso_id && gere(areaCurso(m.curso_id))));
      if ((m.conteudo || '').length > 2000) throw new Error('O Discord aceita até 2000 caracteres.');
      if (m.id) { Object.assign(D.modelos_anuncio.find(x => x.id === m.id), m, { atualizado_em: agora() }); return m; }
      const n = { id: uuid(), padrao: false, atualizado_em: agora(), ...m }; D.modelos_anuncio.push(n); return n;
    }),
    excluirModelo: (id) => op(() => { const m = D.modelos_anuncio.find(x => x.id === id); exige(coord() || (m.area_id && gere(m.area_id)) || (m.curso_id && gere(areaCurso(m.curso_id)))); D.modelos_anuncio = D.modelos_anuncio.filter(x => x.id !== id); return true; }),
    postarDiscord: (tid, conteudo, tipo = 'ANUNCIO') => op(() => {
      const t = D.turmas.find(x => x.id === tid); const area = areaCurso(t.curso_id);
      exige(programa(area) || t.instrutor_id === D.eu || (t.auxiliar_id && t.auxiliar_id === D.eu));
      if (!conteudo.trim()) throw new Error('A mensagem está vazia.');
      if (conteudo.length > 2000) throw new Error(`O Discord aceita até 2000 caracteres (a mensagem tem ${conteudo.length}).`);
      const w = D.areas_discord.find(x => x.area_id === area); if (!w || !w.webhook_url) throw new Error('O webhook do Discord desta área ainda não foi configurado (Configurações → Áreas).');
      if (tipo === 'ANUNCIO') { t.anuncio = conteudo; t.anunciado_em = agora(); }
      D.postagens.push({ turma: tid, tipo, conteudo, em: agora() }); return { ok: true };
    }),
    turmaPublica: (token) => op(() => { const t = D.turmas.find(x => x.token === token); return t ? pub(t) : null; }),
    inscrever(token, d) {
      carregar();
      const t = D.turmas.find(x => x.token === token);
      const pass = String(d.passaporte || '').trim().toUpperCase(), dc = String(d.discord_id || '').replace(/\D/g, '');
      try {
        if (!t) throw new Error('Link de inscrição inválido.');
        if (t.status === 'CANCELADA') throw new Error('Esta turma foi cancelada.');
        if (t.status !== 'AGENDADA' || t.inicio < agora()) throw new Error('As inscrições desta turma estão encerradas.');
        if (!/^[0-9A-Z-]{1,12}$/.test(pass)) throw new Error('Passaporte inválido: use só números e letras.');
        if ((d.nome || '').trim().length < 2) throw new Error('Informe seu nome no jogo.');
        if ((d.patente || '').trim().length < 2) throw new Error('Selecione sua patente.');
        if (dc && !/^[0-9]{17,20}$/.test(dc)) throw new Error('ID do Discord inválido: são 17 a 20 números.');
        const ja = D.inscricoes.find(i => i.turma_id === t.id && i.passaporte === pass);
        if (ja && ja.chave !== d.chave) throw new Error('Este passaporte já está inscrito nesta turma. Para alterar ou desistir, use o aparelho em que você se inscreveu ou fale com o instrutor.');
        if (d.confirmado && !(ja && ja.confirmado) && D.inscricoes.filter(i => i.turma_id === t.id && i.confirmado).length >= t.vagas) throw new Error('As vagas desta turma estão esgotadas.');
        let nova = null;
        if (ja) Object.assign(ja, { nome: d.nome.trim(), patente: d.patente, discord_id: dc || ja.discord_id, confirmado: !!d.confirmado, atualizado_em: agora() });
        else { nova = uuid(); D.inscricoes.push({ id: uuid(), turma_id: t.id, passaporte: pass, nome: d.nome.trim(), patente: d.patente, discord_id: dc, confirmado: !!d.confirmado, chave: nova, presente: false, conteudo_liberado: false, prova_liberada: false, tentativas: 1, origem: 'LINK', criado_em: agora(), atualizado_em: agora() }); }
        gravar();
        return espera({ ...pub(t), chave: nova });
      } catch (e) { return falha(e.message); }
    },
    // só na demonstração
    perfisDemo: () => { carregar(); return D.perfis; },
    postagensDemo: () => { carregar(); return D.postagens.slice(-5).reverse(); },
    restaurarDemo: () => { D = semente(); gravar(); },
    tokenExemplo: () => { carregar(); const t = D.turmas.find(x => x.status === 'AGENDADA' && x.inicio > agora()); return t && t.token; },
    alunoExemplo: () => { carregar(); const t = D.turmas.find(x => x.status === 'EM_ANDAMENTO'); const i = t && D.inscricoes.find(x => x.turma_id === t.id && x.prova_liberada); return i ? { token: t.token, chave: i.chave } : null; },
    roChaveExemplo: () => { carregar(); return (D.ro_usuarios.find(u => u.status === 'ATIVO') || {}).chave; },
  };
}

export const db = DEMO ? demoDB() : supabaseDB();

/* Prévia do aluno: só leitura, com a sessão da equipe. Vale para o banco e para a demonstração,
 * porque usa as mesmas funções de leitura do painel. As regras do banco (05_perfis_permissao.sql)
 * só entregam material, questões (com gabarito) e critérios a quem tem conteudo.ver ou cursos.editar:
 * por isso não existe uma função pública (anon) para a prévia. */
db.previaCurso = async (cursoId, turmaId) => {
  const eu = await db.meuPerfil().catch(() => null);
  if (!eu || eu.status !== 'ATIVO') return { erro: 'sessao' };
  const [cursos, areas, membros, tpls] = await Promise.all([db.cursos(), db.areas(), db.membros(), db.permPerfis()]);
  const curso = cursos.find(c => c.id === cursoId);
  if (!curso) return { erro: 'curso' };
  const perms = new Set();
  membros.filter(m => m.perfil_id === eu.id && m.area_id === curso.area_id).forEach(m => {
    const t = tpls.find(x => x.id === m.perfil_permissao_id);
    [...(t ? t.permissoes : []), ...(m.extras || [])].forEach(p => perms.add(p)); (m.removidas || []).forEach(p => perms.delete(p));
  });
  if (!eu.coordenador && !perms.has('conteudo.ver') && !perms.has('cursos.editar')) return { erro: 'permissao' };
  const porOrdem = (a, b) => (a.ordem || 0) - (b.ordem || 0);
  const [mats, qs, crs, modelos] = await Promise.all([db.materiais(cursoId), db.questoes(cursoId), db.criterios(cursoId), db.modelos().catch(() => [])]);
  let turma = null;
  if (turmaId) {
    const t = await db.turma(turmaId).catch(() => null);
    if (t && t.curso_id === cursoId) {
      const [perfis, cont] = await Promise.all([db.perfis().catch(() => []), db.contagem([t.id]).catch(() => ({}))]);
      const p = perfis.find(x => x.id === t.instrutor_id);
      turma = { ...t, instrutor: p ? `${p.patente} ${p.nome}`.trim() : '—', confirmados: cont[t.id] || 0 };
    }
  }
  // mesmo critério do painel (modelosPara): do curso > da área > geral; o padrão vem antes
  const peso = (m) => (m.curso_id ? 4 : m.area_id ? 2 : 0) + (m.padrao ? 1 : 0);
  const modelo = modelos.filter(m => m.curso_id === cursoId || (!m.curso_id && m.area_id === curso.area_id) || (!m.curso_id && !m.area_id)).sort((x, y) => peso(y) - peso(x))[0] || null;
  return {
    eu, curso, area: areas.find(a => a.id === curso.area_id) || { nome: '' }, modelo, turma,
    materiais: mats.filter(m => m.ativo).sort(porOrdem), questoes: qs.filter(q => q.ativa).sort(porOrdem), criterios: crs.filter(c => c.ativo).sort(porOrdem),
    todos: { materiais: mats.slice().sort(porOrdem), questoes: qs.slice().sort(porOrdem), criterios: crs.slice().sort(porOrdem) },
  };
};
