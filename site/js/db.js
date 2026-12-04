// Camada de dados: Supabase de verdade, ou modo demonstração (dados no navegador).
const CFG = window.BPE_CONFIG || {};
export const DEMO = !CFG.SUPABASE_ANON_KEY;
const DOMINIO = '@bpe.local'; // usuário sem e-mail vira usuario@bpe.local

export const emailDe = (login) => (login.includes('@') ? login.trim().toLowerCase() : login.trim().toLowerCase() + DOMINIO);

function erro(e) {
  if (!e) return null;
  const m = e.message || String(e);
  if (/Invalid login credentials/i.test(m)) return new Error('Usuário ou senha incorretos.');
  if (/User already registered/i.test(m)) return new Error('Este usuário já está cadastrado.');
  if (/Password should be at least/i.test(m)) return new Error('A senha precisa ter pelo menos 6 caracteres.');
  if (/Email not confirmed/i.test(m)) return new Error('Cadastro ainda não confirmado. Peça à coordenação para desativar a confirmação por e-mail no Supabase.');
  if (/row-level security|permission denied|violates row-level/i.test(m)) return new Error('Você não tem permissão para fazer isso.');
  return new Error(m.replace(/^.*?ERROR:\s*/, ''));
}
const ok = ({ data, error }) => { if (error) throw erro(error); return data; };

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
    async definirMembro(perfilId, areaId, funcao) {
      const s = await c();
      if (!funcao) return ok(await s.from('membros').delete().eq('perfil_id', perfilId).eq('area_id', areaId));
      return ok(await s.from('membros').upsert({ perfil_id: perfilId, area_id: areaId, funcao }));
    },

    async cursos() { return ok(await (await c()).from('cursos').select('*').order('nome')); },
    async salvarCurso(cu) { return ok(await (await c()).from('cursos').upsert(cu).select().single()); },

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
      c().then(s => { if (!vivo) return; canal = s.channel('insc-' + turmaId).on('postgres_changes', { event: '*', schema: 'public', table: 'inscricoes', filter: 'turma_id=eq.' + turmaId }, () => cb()).subscribe(); });
      return () => { vivo = false; if (canal) sb.removeChannel(canal); };
    },

    async modelos() { return ok(await (await c()).from('modelos_anuncio').select('*').order('nome')); },
    async salvarModelo(m) { const id = await uid(); return ok(await (await c()).from('modelos_anuncio').upsert({ ...m, atualizado_por: id, atualizado_em: new Date().toISOString() }).select().single()); },
    async excluirModelo(id) { return ok(await (await c()).from('modelos_anuncio').delete().eq('id', id)); },
    async postarDiscord(turmaId, conteudo, tipo = 'ANUNCIO') { return ok(await (await c()).rpc('postar_discord', { p_turma: turmaId, p_conteudo: conteudo, p_tipo: tipo })); },

    async turmaPublica(token) { return ok(await (await c()).rpc('turma_publica', { p_token: token })); },
    async inscrever(token, d) { return ok(await (await c()).rpc('inscrever', { p_token: token, p_passaporte: d.passaporte, p_nome: d.nome, p_patente: d.patente, p_discord: d.discord_id || '', p_confirmado: d.confirmado })); },
  };
}

/* ======================================================= DEMONSTRAÇÃO */
// Mesmas regras do banco, simplificadas, com dados guardados no navegador (localStorage).
function demoDB() {
  const CHAVE = 'bpe_demo_v1';
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Math.random().toString(36).slice(2) + Date.now().toString(36));
  const agora = () => new Date().toISOString();
  const h = (dias, hora, min = 0) => { const d = new Date(); d.setDate(d.getDate() + dias); d.setHours(hora, min, 0, 0); return d.toISOString(); };
  const mais = (iso, min) => new Date(new Date(iso).getTime() + min * 60000).toISOString();

  function semente() {
    const A = { cursos: uuid(), academy: uuid() };
    const P = { coord: uuid(), sup: uuid(), inst: uuid(), inst2: uuid(), est: uuid(), pend: uuid() };
    const C = { acomp: uuid(), mod: uuid(), acad: uuid() };
    const perfis = [
      { id: P.coord, usuario: 'marreta', nome: 'Marreta', patente: 'Cabo', passaporte: '11323', discord_id: '', coordenador: true, status: 'ATIVO' },
      { id: P.sup, usuario: 'bloom', nome: 'Juliana Bloom', patente: '2º Sargento', passaporte: '2201', discord_id: '', coordenador: false, status: 'ATIVO' },
      { id: P.inst, usuario: 'greco', nome: 'Daniel Greco', patente: 'Cabo', passaporte: '10619', discord_id: '', coordenador: false, status: 'ATIVO' },
      { id: P.inst2, usuario: 'santiago', nome: 'Mateus Santiago', patente: 'Capitão', passaporte: '13343', discord_id: '', coordenador: false, status: 'ATIVO' },
      { id: P.est, usuario: 'scott', nome: 'John Scott', patente: 'Soldado', passaporte: '11252', discord_id: '', coordenador: false, status: 'ATIVO' },
      { id: P.pend, usuario: 'dalton', nome: 'Hank Dalton', patente: 'Recruta', passaporte: '3274', discord_id: '', coordenador: false, status: 'PENDENTE' },
    ].map(p => ({ ...p, criado_em: agora(), ultimo_acesso: null }));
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
    return {
      perfis,
      areas: [{ id: A.cursos, nome: 'Cursos', descricao: 'Especializações do BPE.', cor: '#b87a0a', ordem: 1 }, { id: A.academy, nome: 'Academy', descricao: 'Formação conduzida pela equipe da Academy.', cor: '#2a5aa8', ordem: 2 }],
      areas_discord: [{ area_id: A.cursos, webhook_url: 'https://discord.com/api/webhooks/exemplo/demo', cargo_id: '' }],
      membros: [{ perfil_id: P.sup, area_id: A.cursos, funcao: 'SUPERVISOR' }, { perfil_id: P.inst, area_id: A.cursos, funcao: 'INSTRUTOR' }, { perfil_id: P.inst2, area_id: A.cursos, funcao: 'INSTRUTOR' }, { perfil_id: P.est, area_id: A.cursos, funcao: 'ESTAGIARIO' }, { perfil_id: P.sup, area_id: A.academy, funcao: 'SUPERVISOR' }],
      cursos: [
        { id: C.acomp, area_id: A.cursos, nome: 'Curso de Acompanhamento', sigla: 'ACOMP', descricao: 'Procedimentos de acompanhamento (10-80) do BPE.', duracao_min: 60, vagas_padrao: 10, cor: '#b87a0a', ativo: true },
        { id: C.mod, area_id: A.cursos, nome: 'Modulação e Mapeamento', sigla: 'MODMAP', descricao: 'Como modular no rádio: acompanhamento, troca de veículo, crise, códigos 10, códigos de patrulha e referências de localização.', duracao_min: 60, vagas_padrao: 12, cor: '#2a5aa8', ativo: true },
        { id: C.acad, area_id: A.academy, nome: 'Integração de Recrutas', sigla: 'INT', descricao: 'Exemplo de curso da Academy.', duracao_min: 90, vagas_padrao: 20, cor: '#1f7a4d', ativo: true },
      ],
      modelos_anuncio: [{ id: uuid(), area_id: null, curso_id: null, nome: 'Anúncio padrão de curso', padrao: true, atualizado_em: agora(), conteudo: '# 📢 {curso}\n**{area} · Batalhão de Polícia Estadual**\n\n🗓️ **Data:** {data_discord}\n⏰ **Começa:** {relativo}\n👮 **Instrutor:** {instrutor}\n📍 **Local:** {local}\n🎟️ **Vagas:** {vagas}\n\n{descricao}\n\n✅ **Confirme sua presença:** {link}\n-# Informe seu ID do Discord na inscrição para ser marcado nos lembretes de 30 e 10 minutos antes.' }],
      turmas, inscricoes, postagens: [], eu: null,
    };
  }
  let D;
  let memoria = null; // se o navegador bloquear o localStorage, os dados ficam só na memória desta aba
  const gravar = () => { memoria = JSON.stringify(D); try { localStorage.setItem(CHAVE, memoria); } catch (_) {} };
  const carregar = () => { let txt = null; try { txt = localStorage.getItem(CHAVE); } catch (_) {} try { D = JSON.parse(txt || memoria); } catch (_) { D = null; } if (!D || !D.perfis) { D = semente(); gravar(); } };
  carregar();
  const espera = (v) => new Promise(r => setTimeout(() => r(JSON.parse(JSON.stringify(v === undefined ? null : v))), 120));
  const falha = (m) => new Promise((_, rej) => setTimeout(() => rej(new Error(m)), 120));
  const eu = () => D.perfis.find(p => p.id === D.eu && p.status === 'ATIVO');
  const funcao = (area) => { const m = D.membros.find(m => m.perfil_id === D.eu && m.area_id === area); return eu() && m ? m.funcao : null; };
  const coord = () => !!(eu() && eu().coordenador);
  const gere = (area) => coord() || funcao(area) === 'SUPERVISOR';
  const programa = (area) => coord() || ['SUPERVISOR', 'INSTRUTOR'].includes(funcao(area));
  const areaCurso = (id) => (D.cursos.find(c => c.id === id) || {}).area_id;
  const exige = (cond) => { if (!cond) throw new Error('Você não tem permissão para fazer isso.'); };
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
      const p = D.perfis.find(x => x.id === id); exige(p && (id === D.eu || coord() || D.membros.some(m => m.perfil_id === D.eu && m.funcao === 'SUPERVISOR')));
      const novo = { ...patch }; if (!coord()) { delete novo.coordenador; if (!D.membros.some(m => m.perfil_id === D.eu && m.funcao === 'SUPERVISOR')) delete novo.status; }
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
    membros: () => op(() => (eu() ? D.membros : [])),
    definirMembro: (pid, area, f) => op(() => {
      const atual = D.membros.find(m => m.perfil_id === pid && m.area_id === area);
      exige(coord() || (funcao(area) === 'SUPERVISOR' && f !== 'SUPERVISOR' && (!atual || atual.funcao !== 'SUPERVISOR')));
      D.membros = D.membros.filter(m => !(m.perfil_id === pid && m.area_id === area)); if (f) D.membros.push({ perfil_id: pid, area_id: area, funcao: f }); return true;
    }),
    cursos: () => op(() => (eu() ? D.cursos : [])),
    salvarCurso: (c) => op(() => { exige(gere(c.area_id)); if (c.id) { Object.assign(D.cursos.find(x => x.id === c.id), c); return c; } const n = { id: uuid(), ativo: true, ...c }; D.cursos.push(n); return n; }),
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
    ajustarInscricao: (id, patch) => op(() => { const i = D.inscricoes.find(x => x.id === id); Object.assign(i, patch); return true; }),
    excluirInscricao: (id) => op(() => { const i = D.inscricoes.find(x => x.id === id); const t = D.turmas.find(x => x.id === i.turma_id); exige(gere(areaCurso(t.curso_id)) || t.instrutor_id === D.eu); D.inscricoes = D.inscricoes.filter(x => x.id !== id); return true; }),
    assinar(tid, cb) {
      let ultimo = JSON.stringify(D.inscricoes.filter(i => i.turma_id === tid));
      const checa = () => { carregar(); const s = JSON.stringify(D.inscricoes.filter(i => i.turma_id === tid)); if (s !== ultimo) { ultimo = s; cb(); } };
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
    turmaPublica: (token) => op(() => {
      const t = D.turmas.find(x => x.token === token); if (!t) return null;
      const c = D.cursos.find(x => x.id === t.curso_id), a = D.areas.find(x => x.id === c.area_id), p = D.perfis.find(x => x.id === t.instrutor_id);
      return { curso: c.nome, area: a.nome, descricao: c.descricao, inicio: t.inicio, fim: t.fim, local: t.local, vagas: t.vagas, status: t.status, instrutor: (p.patente + ' ' + p.nome).trim(), confirmados: D.inscricoes.filter(i => i.turma_id === t.id && i.confirmado).length };
    }),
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
        if (d.confirmado && !(ja && ja.confirmado) && D.inscricoes.filter(i => i.turma_id === t.id && i.confirmado).length >= t.vagas) throw new Error('As vagas desta turma estão esgotadas.');
        if (ja) Object.assign(ja, { nome: d.nome.trim(), patente: d.patente, discord_id: dc || ja.discord_id, confirmado: !!d.confirmado, atualizado_em: agora() });
        else D.inscricoes.push({ id: uuid(), turma_id: t.id, passaporte: pass, nome: d.nome.trim(), patente: d.patente, discord_id: dc, confirmado: !!d.confirmado, criado_em: agora(), atualizado_em: agora() });
        gravar();
      } catch (e) { return falha(e.message); }
      return this.turmaPublica(token);
    },
    // só na demonstração
    perfisDemo: () => { carregar(); return D.perfis; },
    postagensDemo: () => { carregar(); return D.postagens.slice(-5).reverse(); },
    restaurarDemo: () => { D = semente(); gravar(); },
    tokenExemplo: () => { carregar(); const t = D.turmas.find(x => x.status === 'AGENDADA' && x.inicio > agora()); return t && t.token; },
  };
}

export const db = DEMO ? demoDB() : supabaseDB();
