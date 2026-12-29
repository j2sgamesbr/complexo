import { db, DEMO } from './db.js?v=dev';
import { VARIAVEIS, preencher, renderDiscord, FERRAMENTAS, EMOJIS, aplicar, fmtData, fmtHora } from './discord.js?v=dev';
import { renderConteudo, AJUDA_MATERIAL, calcPratica, situacaoAluno, SIT_PILL, SIT_TXT, fmtNota, semMarcas } from './aula.js?v=dev';

/* ================================================================ base */
const CFG = window.BPE_CONFIG || {};
const PATENTES = ['Recruta', 'Soldado', 'Cabo', '3º Sargento', '2º Sargento', '1º Sargento', 'Subtenente', 'Aspirante', '2º Tenente', '1º Tenente', 'Capitão', 'Major', 'Tenente-Coronel', 'Coronel'];
const FUNCOES = { SUPERVISOR: 'Supervisor', INSTRUTOR: 'Instrutor', ESTAGIARIO: 'Estagiário' };
// Catálogo de permissões: as mesmas chaves de public.catalogo_permissoes() no banco (05, 07 e 11_pessoas.sql)
const PERMISSOES = [
  ['Agenda e turmas', [
    ['agenda.ver', 'Ver a agenda', 'Vê a agenda e as turmas de todas as áreas.'],
    ['turmas.programar', 'Programar as próprias turmas', 'Programa turmas tendo a si mesmo como instrutor.'],
    ['turmas.gerir_area', 'Gerenciar todas as turmas da área', 'Programa para qualquer instrutor; edita, exclui, conduz e posta anúncio de qualquer turma da área.'],
  ]],
  ['Aula', [
    ['aula.conduzir', 'Conduzir as próprias aulas', 'Nas turmas em que é instrutor ou auxiliar: chamada, liberar conteúdo e avaliação, lançar notas.'],
    ['anuncios.postar', 'Postar no Discord', 'Posta anúncio e resultado das turmas em que é instrutor ou auxiliar.'],
  ]],
  ['Cursos', [
    ['conteudo.ver', 'Ver material e avaliações', 'Vê o material de estudo, as questões (com gabarito) e os critérios práticos.'],
    ['cursos.editar', 'Editar cursos', 'Cria e edita cursos, material, questões e critérios; envia imagens e duplica cursos.'],
    ['anuncios.gerir', 'Modelos e webhook do Discord', 'Edita os modelos de anúncio e o webhook e o cargo do Discord da área.'],
  ]],
  ['Gestão', [
    ['relatorios.area', 'Relatórios de toda a área', 'Sem esta permissão, vê só os relatórios das próprias turmas.'],
    ['equipe.gerir', 'Montar a equipe da área', 'Inclui pessoas na área e escolhe o perfil delas, só com permissões que ele próprio tem.'],
    ['equipe.aprovar', 'Aprovar contas antigas da equipe', 'Aprova, recusa, bloqueia e reativa contas antigas da equipe (usuário e senha).'],
  ]],
  ['Pessoas e BPE Central', [
    ['pessoas.ver', 'Ver as pessoas da plataforma', 'Vê a lista de todos os cadastros, com cargo e último acesso.'],
    ['pessoas.gerir', 'Bloquear e redefinir senhas', 'Bloqueia, desbloqueia e redefine a senha de policiais (nunca de um coordenador).'],
    ['central.gerir', 'Escolher o que aparece na BPE Central', 'Oculta ou mostra seções, tópicos e mensagens da Central para os policiais.'],
  ]],
  ['Gerador de R.O.', [
    ['ro.ver', 'Ver o controle do Gerador de R.O.', 'Vê quem usa o gerador e quantos relatórios cada um copiou.'],
    ['ro.gerir', 'Redefinir senhas pelo gerador', 'Redefine a senha de policiais (em Pessoas).'],
  ]],
  ['Eventos', [
    ['eventos.validar', 'Validar registros dos eventos', 'Vê os R.O.s registrados nos eventos, valida ou recusa, e exporta a planilha.'],
    ['eventos.gerir', 'Gerenciar eventos', 'Cria, edita, ativa, encerra e exclui eventos; também valida os registros.'],
  ]],
];
// o que um cargo da plataforma pode ter (catalogo_plataforma() no 11_pessoas.sql); o resto é da equipe de instrução, por área
const PERM_PLAT = ['pessoas.ver', 'pessoas.gerir', 'central.gerir', 'eventos.validar', 'eventos.gerir', 'ro.ver', 'ro.gerir'];
const PERM_SO_PLAT = ['pessoas.ver', 'pessoas.gerir', 'central.gerir']; // não entram nos perfis de área
const PERM_ROT = Object.fromEntries(PERMISSOES.flatMap(([, l]) => l.map(([k, r]) => [k, r])));
const STATUS_T = { AGENDADA: ['p-info', 'Agendada'], EM_ANDAMENTO: ['p-ok', 'Em andamento'], CONCLUIDA: ['p-off', 'Concluída'], CANCELADA: ['p-bad', 'Cancelada'] };
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) e.style.setProperty(sk, sv); else e.style[sk] = sv; }
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat(Infinity).forEach(k => k != null && k !== false && e.append(k));
  return e;
};
const msg = (e) => String(e && e.message || e);
function toast(t) { const x = $('#toast'); x.textContent = t; x.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (x.hidden = true), 3000); }
const p2 = (n) => String(n).padStart(2, '0');
const isoDia = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const dataCurta = (d) => `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DOW = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
async function copiar(t) {
  try { await navigator.clipboard.writeText(t); toast('Copiado'); }
  catch (_) { const ta = el('textarea', { style: { position: 'fixed', opacity: '0' } }); ta.value = t; document.body.append(ta); ta.select(); try { document.execCommand('copy'); toast('Copiado'); } catch (__) { toast('Selecione e copie com Ctrl+C'); } ta.remove(); }
}
function confirmar(onde, texto, okTxt, fn, extra) {
  if (onde.querySelector(':scope > .confirm')) return;
  const cf = el('div', { class: 'confirm' }, el('strong', { text: texto }), extra || null,
    el('div', { class: 'row' }, el('button', { class: 'btn acc', type: 'button', text: okTxt, onclick: async (ev) => { ev.target.disabled = true; try { await fn(); cf.remove(); } catch (e) { toast(msg(e)); ev.target.disabled = false; } } }),
      el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: () => cf.remove() })));
  onde.append(cf); cf.scrollIntoView({ block: 'nearest' });
}
function abrirSheet(...kids) { const s = $('#sheet-in'); s.textContent = ''; s.classList.remove('largo', 'estreito'); s.append(...kids); $('#sheet').hidden = false; $('#sheet').scrollTop = 0; }
function fecharSheet() { $('#sheet').hidden = true; }
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') fecharSheet(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) fecharSheet(); });
const opt = (v, t, sel) => el('option', { value: v, selected: sel ? 'selected' : null, text: t });
const campo = (rot, input, ajuda) => el('label', { class: 'f' }, rot, input, ajuda ? el('small', { text: ajuda }) : null);
const AJUDA_DISCORD = 'Opcional. Discord → Configurações → Avançado → ative o Modo desenvolvedor. Depois clique no seu nome e em "Copiar ID do usuário".';

/* ======================================================== estado e papéis */
const S = { eu: null, perfis: [], areas: [], cursos: [], membros: [], modelos: [], permPerfis: [], unidades: [], perfisUnidades: [], cursoUnidades: [] };
const coord = () => !!(S.eu && S.eu.coordenador);
// permissões: perfil de permissão da pessoa na área + ajustes individuais (extras / removidas)
const tplDe = (id) => S.permPerfis.find(t => t.id === id);
const membroDe = (pid, a) => S.membros.find(m => m.perfil_id === pid && m.area_id === a);
const permsMembro = (m) => { if (!m) return []; const t = tplDe(m.perfil_permissao_id); const set = new Set([...(t ? t.permissoes : []), ...(m.extras || [])]); (m.removidas || []).forEach(x => set.delete(x)); return [...set]; };
const permsDe = (pid, a) => { const p = perfil(pid); return p && p.status === 'ATIVO' ? permsMembro(membroDe(pid, a)) : []; };
// cargo da plataforma (perfis.cargo_id): vale em tudo, como no banco (perms_cargo)
const permsCargo = (p = S.eu) => { const t = p && p.status === 'ATIVO' && p.cargo_id ? tplDe(p.cargo_id) : null; return t ? t.permissoes : []; };
const temPerm = (perm, a) => coord() || permsCargo().includes(perm) || (!!a && permsMembro(membroDe(S.eu.id, a)).includes(perm));
const temPermAlgum = (perm) => !!S.eu && (coord() || permsCargo().includes(perm) || S.membros.some(m => m.perfil_id === S.eu.id && permsMembro(m).includes(perm)));
// da equipe = ativo e com algum cargo; sem cargo é policial (BPE Central, Gerador de R.O. e Eventos)
const ehEquipe = () => !!(S.eu && S.eu.status === 'ATIVO' && (S.eu.coordenador || S.eu.cargo_id || S.membros.some(m => m.perfil_id === S.eu.id)));
const temCursos = () => coord() || S.membros.some(m => m.perfil_id === S.eu.id);
const vePessoas = () => coord() || permsCargo().some(k => k === 'pessoas.ver' || k === 'pessoas.gerir'); // só Coordenação e cargos da plataforma com 'pessoas'
const veEquipe = () => temPermAlgum('equipe.gerir') || temPermAlgum('equipe.aprovar');
const nomeCargo = (p) => (p.coordenador ? 'Coordenação Geral' : p.cargo_id ? ((tplDe(p.cargo_id) || {}).nome || 'Cargo') : 'Policial');
const areasCom = (perm) => S.areas.filter(a => temPerm(perm, a.id));
const programa = (a) => temPerm('turmas.programar', a) || temPerm('turmas.gerir_area', a);
const personalizado = (m) => !!m && ((m.extras || []).length > 0 || (m.removidas || []).length > 0);
const perfil = (id) => S.perfis.find(p => p.id === id);
const nomeP = (id) => { const p = perfil(id); return p ? `${p.patente} ${p.nome}`.trim() : '—'; };
const curso = (id) => S.cursos.find(c => c.id === id) || { nome: 'Curso removido', area_id: null, cor: '#888' };
const area = (id) => S.areas.find(a => a.id === id) || { nome: '—' };
const areaDaTurma = (t) => curso(t.curso_id).area_id;
const nomeTpl = (m) => `${(tplDe(m.perfil_permissao_id) || {}).nome || 'Sem perfil'}${personalizado(m) ? ' (personalizado)' : ''}`;
const papelTexto = () => coord() ? 'Coordenação Geral' : [S.eu.cargo_id ? nomeCargo(S.eu) : null, ...S.membros.filter(m => m.perfil_id === S.eu.id).map(m => `${nomeTpl(m)} · ${area(m.area_id).nome}`)].filter(Boolean).join(' | ') || 'Policial';
const linkInscricao = (t) => new URL('inscricao.html?t=' + t.token, location.href.split('#')[0]).href;
const linkAluno = (t, i) => new URL('inscricao.html?t=' + t.token + '&a=' + i.chave, location.href.split('#')[0]).href;
// unidades (12_unidades.sql): edita o curso quem tem "Editar cursos" na área E é de uma das unidades do curso
const unidade = (id) => S.unidades.find(u => u.id === id);
const unidadesDe = (pid) => S.perfisUnidades.filter(x => x.perfil_id === pid).map(x => x.unidade_id).filter(unidade);
const minhasUnidades = () => (S.eu && S.eu.status === 'ATIVO' ? unidadesDe(S.eu.id) : []);
const unidadesDoCurso = (cid) => S.cursoUnidades.filter(x => x.curso_id === cid).map(x => x.unidade_id).filter(unidade);
const editaCurso = (c) => { if (!c || !S.eu) return false; if (coord()) return true; if (!temPerm('cursos.editar', c.area_id)) return false;
  const un = unidadesDoCurso(c.id); return un.some(u => minhasUnidades().includes(u)) || (!un.length && !!c.criado_por && c.criado_por === S.eu.id); };
const criaCurso = (a) => temPerm('cursos.editar', a) && (coord() || minhasUnidades().length > 0);
const nomesUnidades = (ids) => ids.map(unidade).filter(Boolean).map(u => u.nome).join(', ');
const pillsUnidades = (ids, vazio = 'Sem unidade') => el('span', { class: 'row', style: { gap: '4px', flexWrap: 'wrap' } },
  ids.length ? ids.map(unidade).filter(Boolean).map(u => el('span', { class: 'pill p-off', title: 'Unidade ' + u.nome, text: u.nome })) : el('span', { class: 'small muted', text: vazio }));
// por que não edito este curso? (texto para a tela)
const porqueNaoEdito = (c) => !temPerm('cursos.editar', c.area_id) ? 'seu perfil não edita cursos nesta área'
  : !unidadesDoCurso(c.id).length ? 'o curso ainda não tem unidade responsável: a Coordenação Geral precisa marcar'
  : !minhasUnidades().length ? 'a Coordenação Geral ainda não marcou a sua unidade em Pessoas'
  : `o curso é de ${nomesUnidades(unidadesDoCurso(c.id))}`;
const conduzo = (t) => temPerm('turmas.gerir_area', areaDaTurma(t)) || ((t.instrutor_id === S.eu.id || (!!t.auxiliar_id && t.auxiliar_id === S.eu.id)) && temPerm('aula.conduzir', areaDaTurma(t)));

async function carregarTudo() {
  const vazio = () => [];
  const [perfis, areas, cursos, membros, modelos, permPerfis, unidades, perfisUnidades, cursoUnidades] = await Promise.all([db.perfis(), db.areas(), db.cursos(), db.membros(), db.modelos(), db.permPerfis(),
    db.unidades().catch(vazio), db.perfisUnidades().catch(vazio), db.cursoUnidades().catch(vazio)]);
  Object.assign(S, { perfis, areas, cursos, membros, modelos, permPerfis, unidades, perfisUnidades, cursoUnidades });
  S.eu = perfis.find(p => p.id === S.eu.id) || S.eu;
}

/* ============================================================== layout */
let limpar = null; // desfaz assinaturas da tela anterior
const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO = {
  get pessoas() { return this.equipe; },
  agenda: SVG('<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M7.5 13.5h3M13.5 13.5h3M7.5 17h3"/>'),
  cursos: SVG('<path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z"/><path d="M7 9.8V15c0 1.4 2.2 3 5 3s5-1.6 5-3V9.8M21 7.5V13"/>'),
  anuncios: SVG('<path d="M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1Z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.8 6a8.5 8.5 0 0 1 0 12"/>'),
  equipe: SVG('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.6c2.6.2 4.4 1.9 5 4.9"/>'),
  config: SVG('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'),
  editor: SVG('<path d="M4 19.5V5a2 2 0 0 1 2-2h12v15H6a2 2 0 0 0-2 2Z"/><path d="M4 19.5A2 2 0 0 0 6 21h12v-3M9 8h6M9 11.5h4"/><path d="m14.5 14.5 4.8-4.8a1.4 1.4 0 0 1 2 2l-4.8 4.8-2.6.6Z"/>'),
  relatorios: SVG('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  permissoes: SVG('<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="m9 12 2.2 2.2L15.5 10"/>'),
  ro: SVG('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
  sol: SVG('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  lua: SVG('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>'),
  auto: SVG('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  inicio: SVG('<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5M10 20v-5.5h4V20"/>'),
  eventos: SVG('<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20.5h7M9.5 17h5v3.5h-5Z"/>'),
  bpe: SVG('<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="m12 8 1.2 2.5 2.8.4-2 2 .5 2.8L12 14.4l-2.5 1.3.5-2.8-2-2 2.8-.4Z"/>'),
  central: SVG('<path d="M12 6.5C10.5 5 8 4.5 4 4.5v14c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-14c-4 0-6.5.5-8 2Z"/><path d="M12 6.5v14"/>'),
  sair: SVG('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/>'),
};

/* ---- tema claro / escuro / do sistema ---- */
const TEMAS = [['light', 'sol', 'Tema claro'], ['dark', 'lua', 'Tema escuro'], ['auto', 'auto', 'Seguir o sistema']];
const temaAtual = () => document.documentElement.dataset.theme || 'auto';
function aplicarTema(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  try { localStorage.setItem('bpe_tema', t); } catch (_) {}
  desenharTema();
}
function desenharTema() {
  document.querySelectorAll('.tema button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === temaAtual())));
  const escuro = temaAtual() === 'dark' || (temaAtual() === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const bt = $('#b-tema-topo'); if (bt) { bt.innerHTML = escuro ? ICO.sol : ICO.lua; bt.setAttribute('aria-label', escuro ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'); }
}
$('#b-tema-topo').addEventListener('click', () => { const escuro = temaAtual() === 'dark' || (temaAtual() === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); aplicarTema(escuro ? 'light' : 'dark'); });
const seletorTema = () => el('div', { class: 'tema', role: 'group', 'aria-label': 'Aparência' }, TEMAS.map(([t, i, d]) => el('button', { type: 'button', 'data-t': t, title: d, 'aria-label': d, 'aria-pressed': String(t === temaAtual()), html: ICO[i], onclick: () => aplicarTema(t) })));

/* ---- menu lateral (gaveta no celular) ---- */
const abrirMenu = (sim) => $('#shell').classList.toggle('aberto', sim);
$('#b-menu').addEventListener('click', () => abrirMenu(true));
$('#veu').addEventListener('click', () => abrirMenu(false));
const DEV = { nome: 'Marreta | @J2Sgames', kick: 'https://kick.com/j2sgames', discord: 'J2Sgames' };
const assinatura = () => el('div', { class: 'assinatura' }, 'Desenvolvido por ', el('b', { text: DEV.nome }), el('br'),
  'Discord: ', el('b', { text: '@' + DEV.discord, title: 'Usuário no Discord' }), ' · ', el('a', { href: DEV.kick, target: '_blank', rel: 'noopener', text: 'Kick' }));
const iniciais = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();

function montarBarra(publica) {
  const logado = !publica && ehEquipe();
  $('#side').hidden = $('#topo').hidden = !logado;
  $('#shell').classList.toggle('sem-menu', !logado);
  if (!logado) return;
  const pend = temPermAlgum('equipe.aprovar') || temPermAlgum('pessoas.gerir') ? S.perfis.filter(p => p.status === 'PENDENTE').length : 0;
  const veRO = temPermAlgum('ro.ver') || temPermAlgum('ro.gerir');
  const menu = $('#menu'); menu.textContent = '';
  const item = (r, t, n) => el('a', { href: '#/' + r, 'data-r': r, onclick: () => abrirMenu(false) }, el('span', { html: ICO[r], style: { display: 'contents' } }), t, n ? el('span', { class: 'dot', text: String(n), title: `${n} aguardando aprovação` }) : null);
  const link = (href, ico, t, extra = {}) => el('a', { href, onclick: () => abrirMenu(false), ...extra }, el('span', { html: ICO[ico], style: { display: 'contents' } }), t);
  menu.append(item('inicio', 'Página inicial'));
  // plataforma: pessoas e cargos, BPE Central, eventos, Gerador de R.O.
  const plat = [vePessoas() && item('pessoas', 'Pessoas', coord() ? pend : 0),
    coord() && item('permissoes', 'Cargos e perfis'),
    temPermAlgum('central.gerir') && link('#/central', 'central', 'BPE Central'),
    podeEventos() && link('#/evento/gerir', 'eventos', 'Eventos'),
    veRO ? item('ro', 'Gerador de R.O.') : link('ro.html', 'ro', 'Gerador de R.O.', { target: DEMO ? null : '_blank' })].filter(Boolean);
  menu.append(el('span', { class: 'grupo', text: 'Plataforma' }), ...plat);
  if (temCursos()) {
    menu.append(el('span', { class: 'grupo', text: 'Cursos' }), item('agenda', 'Agenda de cursos'), item('cursos', 'Cursos'), item('anuncios', 'Anúncios do Discord'), item('relatorios', 'Relatórios'),
      ...[areasCom('cursos.editar').length && item('editor', 'Editor de cursos'), veEquipe() && item('equipe', 'Equipe', coord() ? 0 : pend), areasCom('anuncios.gerir').length && item('config', 'Configurações')].filter(Boolean));
  }
  const pe = $('#side-pe'); pe.textContent = '';
  pe.append(el('a', { class: 'eu', href: '#/perfil', onclick: () => abrirMenu(false) }, el('span', { class: 'av', text: iniciais(S.eu.nome) }), el('span', { style: { minWidth: '0' } }, el('b', { text: `${S.eu.patente} ${S.eu.nome}`.trim() }), el('span', { text: papelTexto() }))),
    seletorTema(),
    el('button', { class: 'sair', type: 'button', html: ICO.sair + '<span>Sair</span>', onclick: async () => { await sairTudo(); location.hash = '#/'; } }),
    assinatura());
  desenharTema();
}
function marcarNav(rota) { document.querySelectorAll('#menu a').forEach(a => a.setAttribute('aria-current', a.dataset.r === rota ? 'page' : 'false')); }
function contar(b, alvo) { // números dos indicadores sobem até o valor
  const n = Number(alvo); if (!Number.isFinite(n) || matchMedia('(prefers-reduced-motion: reduce)').matches) { b.textContent = String(alvo); return; }
  const t0 = performance.now(), dur = 600;
  const passo = (t) => { const k = Math.min(1, (t - t0) / dur); b.textContent = String(Math.round(n * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(passo); };
  requestAnimationFrame(passo);
}
const kpi = (t, v) => { const b = el('b', { text: typeof v === 'number' ? '0' : String(v) }); if (typeof v === 'number') contar(b, v); return el('div', { class: 'kpi' }, el('span', { class: 'eyebrow', text: t }), b); };

async function montarDemo() {
  if (!DEMO) return;
  const bar = $('#demo'); bar.hidden = false; bar.textContent = '';
  const s = el('select', { 'aria-label': 'Ver como', style: { width: 'auto' } }, opt('', 'Escolha um perfil…'));
  db.perfisDemo().forEach(p => s.append(opt(p.id, `${p.nome} — ${p.coordenador ? 'Coordenação Geral' : p.status === 'PENDENTE' ? 'Pendente' : p.usuario}`, S.eu && p.id === S.eu.id)));
  s.addEventListener('change', () => { if (s.value) { db.entrarComo(s.value); S.eu = null; history.replaceState(null, '', '#/agenda'); iniciar(); } });
  const tok = db.tokenExemplo();
  bar.append(el('div', { class: 'demo-in' }, el('b', { text: 'DEMONSTRAÇÃO' }), el('span', { text: 'Dados de exemplo, só neste navegador. Ver como:' }), s,
    tok ? el('a', { href: 'inscricao.html?t=' + tok, text: 'Inscrição de exemplo' }) : null,
    (() => { const a = db.alunoExemplo(); return a ? el('a', { href: `inscricao.html?t=${a.token}&a=${a.chave}`, text: 'Área do aluno (aula de agora)' }) : null; })(),
    el('a', { href: 'ro.html', text: 'Gerador de R.O.' }),
    el('button', { class: 'btn ghost sm', type: 'button', text: 'Restaurar dados de exemplo', onclick: () => { db.restaurarDemo(); location.hash = ''; iniciar(); } })));
}

/* ============================================================ entrada */
async function iniciar() {
  rotaSeq++;
  if (limpar) { limpar(); limpar = null; }
  fecharSheet();
  $('#nome-plat').textContent = CFG.NOME || 'Plataforma BPE';
  $('#sub-plat').textContent = CFG.SUBTITULO || '';
  const id = await db.sessao().catch(() => null);
  S.eu = id ? await db.meuPerfil().catch(() => null) : null;
  S.carregado = false;
  // com conta (policial ou equipe): carrega cargos e permissões, que as áreas do policial também usam (Central, Eventos)
  if (S.eu && S.eu.status === 'ATIVO') { await carregarTudo().catch(() => {}); S.carregado = true; }
  hashAntigo();
  await montarDemo();
  let r = rotaDe();
  const qv = new URLSearchParams(location.hash.split('?')[1] || '');
  if (r === 'entrar') {
    const v = qv.get('volta'), destino = v && /^[a-z0-9/-]+$/i.test(v) ? v : 'painel';
    if (ehEquipe()) { history.replaceState(null, '', '#/' + destino); r = rotaDe(); } // já logado: segue para onde ia
    else if (qv.get('antiga') !== '1') { history.replaceState(null, '', '#/?volta=' + encodeURIComponent(destino)); r = ''; } // o acesso é um só, na página inicial
    else { montarBarra(); return telaLogin(); }
  }
  if (PUBLICAS.has(r)) { montarBarra(true); return telaPublica(r); } // página inicial e área do policial: sem a barra da equipe
  if (!S.eu) { montarBarra(); return precisaEntrar(); }
  if (S.eu.status !== 'ATIVO') { montarBarra(); return telaPendente(); }
  if (!ehEquipe()) { montarBarra(); return telaSemCargo(); }
  db.marcarAcesso().catch(() => {});
  montarBarra();
  rotear();
}
// área da equipe sem a conta aberta neste aparelho: entra de novo na página inicial (passaporte e senha) e volta para cá
function precisaEntrar() {
  const destino = location.hash.slice(2).split('?')[0] || 'painel';
  sairPolicial(); // o acesso do policial sem a conta da equipe pediria a senha de novo de qualquer jeito
  location.replace('#/?volta=' + encodeURIComponent(destino));
}
async function sairTudo() { sairPolicial(); await db.sair().catch(() => {}); S.eu = null; S.carregado = false; S.membros = []; }
// primeira tela da equipe, conforme o cargo
function inicioEquipe() {
  if (temCursos()) return 'agenda';
  if (vePessoas()) return 'pessoas';
  if (veEquipe()) return 'equipe';
  if (podeEventos()) return 'evento/gerir';
  if (temPermAlgum('central.gerir')) return 'central';
  if (temPermAlgum('ro.ver') || temPermAlgum('ro.gerir')) return 'ro';
  return 'perfil';
}
const hashAntigo = () => { const m = location.hash.match(/^#\/eventos(\/[^?]*)?/); if (m) history.replaceState(null, '', '#/evento/gerir' + (m[1] || '')); };
window.addEventListener('hashchange', () => {
  hashAntigo();
  const r = rotaDe();
  if (!PUBLICAS.has(r) && r !== 'entrar' && S.carregado && ehEquipe()) { if ($('#side').hidden) montarBarra(); rotear(); }
  else iniciar();
});

function rotear() {
  fecharSheet();
  if (/^#\/painel(\?|$)/.test(location.hash)) { history.replaceState(null, '', '#/' + inicioEquipe()); if (PUBLICAS.has(rotaDe())) { montarBarra(true); return telaPublica(rotaDe()); } }
  const [caminho, qs] = (location.hash.slice(2) || 'agenda').split('?');
  const q = new URLSearchParams(qs || '');
  const [rota, id] = caminho.split('/');
  const navCurso = S.areas.some(a => temPerm('cursos.editar', a.id)) ? 'editor' : 'cursos';
  marcarNav({ curso: navCurso, previa: navCurso, turma: 'agenda', programar: 'agenda' }[rota] || rota);
  const app = $('#app');
  const telas = { agenda: telaAgenda, programar: telaProgramar, turma: telaTurma, cursos: telaCursos, curso: telaCurso, previa: telaPrevia, editor: telaEditor, relatorios: telaRelatorios, ro: telaRO, anuncios: telaAnuncios, equipe: telaEquipe, pessoas: telaPessoas, permissoes: telaPermissoes, config: telaConfig, perfil: telaPerfil };
  // monta a tela fora da página e só troca se ainda for a navegação mais recente
  const seq = ++rotaSeq, box = el('div');
  Promise.resolve().then(() => (telas[rota] || telaAgenda)(box, id, q))
    .catch(e => { box.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Erro' }), el('span', { text: msg(e) }))); })
    .then(depois => {
      if (seq !== rotaSeq) { if (box._limpar) box._limpar(); return; }
      if (limpar) limpar();
      limpar = box._limpar || null;
      app.classList.remove('cheio', 'entra'); void app.offsetWidth; app.classList.add('entra');
      if (S.eu && !S.eu.ro_id) box.prepend(avisoUnir());
      app.replaceChildren(...box.childNodes); window.scrollTo(0, 0);
      if (typeof depois === 'function') depois();
    });
}
let rotaSeq = 0;

// conta antiga da equipe (usuário e senha) ainda sem o cadastro da Plataforma: une aqui, com passaporte e senha
function avisoUnir() {
  const pass = el('input', { type: 'text', inputmode: 'numeric', maxlength: '12', autocomplete: 'username', value: S.eu.passaporte || '', style: { maxWidth: '160px' }, 'aria-label': 'Passaporte' });
  const sen = el('input', { type: 'password', maxlength: '72', autocomplete: 'current-password', style: { maxWidth: '200px' }, 'aria-label': 'Senha da Plataforma' });
  const err = el('div', { class: 'err' }), bt = el('button', { class: 'btn acc sm', type: 'submit', text: 'Unir minha conta' });
  const f = el('form', { class: 'note n-warn', novalidate: true, style: { marginBottom: '16px', display: 'grid', gap: '8px' } },
    el('b', { text: 'Una a sua conta antiga ao cadastro da Plataforma BPE' }),
    el('span', { text: 'Informe o passaporte e a senha que você usa na página inicial (BPE Central, Gerador de R.O.). Depois disso você entra só com eles, e o usuário e a senha antigos deixam de valer. Ainda não tem cadastro? Crie na página inicial e volte aqui.' }),
    el('div', { class: 'row', style: { gap: '8px', alignItems: 'flex-end' } }, campo('Passaporte', pass), campo('Senha da Plataforma', sen), bt), err);
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault(); err.textContent = '';
    if (!pass.value.trim() || !sen.value) return (err.textContent = 'Informe o passaporte e a senha da Plataforma.');
    bt.disabled = true;
    try { const r = await db.unirMinhaConta({ passaporte: pass.value.trim(), senha: sen.value }); gravarPolicial(r); toast('Conta unida. Daqui em diante, entre com o passaporte e a senha.'); iniciar(); }
    catch (e) { err.textContent = msg(e); bt.disabled = false; }
  });
  return f;
}

// Login ANTIGO da equipe (usuário e senha). O acesso agora é um só, na página inicial (passaporte e senha);
// este fica só para quem ainda não uniu a conta antiga ao cadastro de policial (#/entrar?antiga=1).
function telaLogin() {
  const app = $('#app'); app.textContent = ''; app.classList.remove('entra');
  const err = el('div', { class: 'err' });
  const fLogin = el('form', { class: 'stack', novalidate: true },
    campo('Usuário ou e-mail', el('input', { id: 'l-user', type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', placeholder: 'Ex.: marreta' })),
    campo('Senha antiga da equipe', el('input', { id: 'l-senha', type: 'password', autocomplete: 'current-password' })), err,
    el('button', { class: 'btn', type: 'submit', text: 'Entrar' }));
  fLogin.addEventListener('submit', async (ev) => {
    ev.preventDefault(); err.textContent = '';
    try { await db.entrar($('#l-user').value, $('#l-senha').value); history.replaceState(null, '', '#/painel'); iniciar(); } catch (e) { err.textContent = msg(e); }
  });
  app.classList.add('cheio');
  app.append(el('div', { class: 'porta' },
    el('div', { class: 'porta-arte' }, el('div', { class: 'estrelas' }), el('div', {},
      el('img', { src: 'img/brasao-512.webp', alt: 'Brasão do Batalhão de Polícia Estadual', width: '300', height: '300' }),
      el('h1', { text: CFG.NOME || 'Plataforma BPE' }),
      el('p', { text: 'Uma conta só para tudo: passaporte e senha, na página inicial.' })), assinatura()),
    el('div', { class: 'porta-form' }, el('div', { class: 'stack' },
      el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('a', { class: 'lnk', href: '#/', text: '‹ Página inicial' }), seletorTema()),
      el('div', { class: 'stack', style: { gap: '8px' } }, el('span', { class: 'eyebrow', text: 'Conta antiga da equipe' }), el('h1', { text: 'Entrar com usuário e senha' }),
        el('p', { class: 'muted', text: 'Só para quem ainda não uniu a conta antiga da equipe ao cadastro da Plataforma. Depois de entrar, o painel pede o seu passaporte e a senha da Plataforma uma vez; a partir daí, você entra só pela página inicial.' })),
      DEMO ? el('div', { class: 'note n-info' }, el('b', { text: 'Demonstração' }), el('span', { text: 'Escolha um perfil na faixa de cima para ver a plataforma como cada função.' })) : null,
      el('div', { class: 'panel stack' }, fLogin)))));
  desenharTema();
}

function telaPendente() {
  const app = $('#app'); app.textContent = ''; app.classList.remove('cheio');
  const bloq = S.eu.status === 'BLOQUEADO';
  app.append(el('section', { class: 'narrow' }, el('div', { class: 'panel stack' },
    el('span', { class: 'eyebrow', text: bloq ? 'Acesso bloqueado' : 'Aguardando aprovação' }),
    el('h1', { text: bloq ? 'Seu acesso à equipe está bloqueado' : 'Pedido recebido' }),
    el('p', { class: 'muted', text: bloq ? 'Fale com a Coordenação Geral para ser liberado novamente.' : 'A Coordenação Geral precisa aprovar este acesso. Enquanto isso, entre pela página inicial com o seu passaporte e senha da Plataforma.' }),
    el('div', { class: 'row' }, el('a', { class: 'btn ghost', href: '#/', text: 'Página inicial' }), el('button', { class: 'btn ghost', type: 'button', text: 'Sair', onclick: async () => { await sairTudo(); location.hash = '#/'; } })))));
}

// conta de policial sem cargo tentando abrir o painel
function telaSemCargo() {
  const app = $('#app'); app.textContent = ''; app.classList.remove('cheio');
  app.append(el('section', { class: 'narrow' }, el('div', { class: 'panel stack' },
    el('span', { class: 'eyebrow', text: 'Painel da equipe' }),
    el('h1', { text: 'Você ainda não tem cargo na equipe' }),
    el('p', { class: 'muted', text: `Com o seu cadastro (${S.eu.patente} ${S.eu.nome}) você já usa a BPE Central, o Gerador de R.O. e os Eventos. O painel da equipe aparece quando a Coordenação Geral der um cargo a você, em Pessoas.` }),
    el('div', { class: 'row' }, el('a', { class: 'btn acc', href: '#/', text: 'Página inicial' })))));
}

/* ============================================================== agenda */
const A = { ref: (() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; })(), dia: isoDia(new Date()), area: '', curso: '', instr: '', minhas: false };

async function telaAgenda(app) {
  const podeAlguma = S.areas.some(a => programa(a.id));
  const ini = new Date(A.ref); ini.setDate(1 - ini.getDay());
  const fim = new Date(ini); fim.setDate(fim.getDate() + 42);
  let turmas = await db.turmas(ini.toISOString(), fim.toISOString());
  const cont = await db.contagem(turmas.map(t => t.id));
  turmas = turmas.filter(t => (!A.area || areaDaTurma(t) === A.area) && (!A.curso || t.curso_id === A.curso) && (!A.instr || t.instrutor_id === A.instr || t.auxiliar_id === A.instr) && (!A.minhas || t.instrutor_id === S.eu.id || t.auxiliar_id === S.eu.id));
  const porDia = {}; turmas.forEach(t => (porDia[isoDia(new Date(t.inicio))] = porDia[isoDia(new Date(t.inicio))] || []).push(t));

  const hoje = new Date(); const prox7 = new Date(); prox7.setDate(prox7.getDate() + 7);
  const futuras = turmas.filter(t => new Date(t.inicio) >= hoje && t.status === 'AGENDADA');
  app.append(el('div', { class: 'head' },
    el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: papelTexto() }), el('h1', { text: 'Agenda de cursos' })),
    podeAlguma ? el('a', { class: 'btn acc', href: `#/programar?data=${A.dia}`, text: '+ Programar curso' }) : null));
  app.append(el('div', { class: 'kpis', style: { marginBottom: '16px' } },
    [['Turmas agendadas no período', futuras.length], ['Nos próximos 7 dias', futuras.filter(t => new Date(t.inicio) < prox7).length],
      ['Inscritos confirmados', futuras.reduce((s, t) => s + (cont[t.id] || 0), 0)], ['Minhas turmas', futuras.filter(t => t.instrutor_id === S.eu.id || t.auxiliar_id === S.eu.id).length]]
      .map(([t, v]) => el('div', { class: 'kpi' }, el('span', { class: 'eyebrow', text: t }), el('b', { text: String(v) })))));

  const selArea = el('select', { 'aria-label': 'Área' }, opt('', 'Todas as áreas'), S.areas.map(a => opt(a.id, a.nome, A.area === a.id)));
  const selCurso = el('select', { 'aria-label': 'Curso' }, opt('', 'Todos os cursos'), S.cursos.filter(c => !A.area || c.area_id === A.area).map(c => opt(c.id, c.nome, A.curso === c.id)));
  const instrutores = S.perfis.filter(p => p.status === 'ATIVO' && S.membros.some(m => m.perfil_id === p.id));
  const selInstr = el('select', { 'aria-label': 'Instrutor' }, opt('', 'Todos os instrutores'), instrutores.map(p => opt(p.id, `${p.patente} ${p.nome}`, A.instr === p.id)));
  const minhas = el('input', { type: 'checkbox', checked: A.minhas ? 'checked' : null });
  const muda = () => { A.area = selArea.value; A.curso = selCurso.value; A.instr = selInstr.value; A.minhas = minhas.checked; rotear(); };
  [selArea, selCurso, selInstr, minhas].forEach(x => x.addEventListener('change', muda));
  const mover = (n) => { A.ref.setMonth(A.ref.getMonth() + n); rotear(); };
  app.append(el('div', { class: 'cal-tools' },
    el('button', { class: 'btn ghost sm', type: 'button', 'aria-label': 'Mês anterior', text: '‹', onclick: () => mover(-1) }),
    el('span', { class: 'mes', text: `${MESES[A.ref.getMonth()]} ${A.ref.getFullYear()}` }),
    el('button', { class: 'btn ghost sm', type: 'button', 'aria-label': 'Próximo mês', text: '›', onclick: () => mover(1) }),
    el('button', { class: 'btn ghost sm', type: 'button', text: 'Hoje', onclick: () => { A.ref = new Date(); A.ref.setDate(1); A.ref.setHours(0, 0, 0, 0); A.dia = isoDia(new Date()); rotear(); } }),
    el('span', { class: 'grow' }), selArea, selCurso, selInstr, el('label', { class: 'check' }, minhas, 'Só as minhas')));

  const cal = el('div', { class: 'cal', role: 'grid' }, DOW.map(d => el('div', { class: 'dow', text: d })));
  const hojeIso = isoDia(new Date());
  for (let i = 0; i < 42; i++) {
    const d = new Date(ini); d.setDate(ini.getDate() + i); const k = isoDia(d); const lst = porDia[k] || [];
    const cel = el('button', { type: 'button', class: ['dia', d.getMonth() !== A.ref.getMonth() && 'fora', k < hojeIso && 'passado', k === hojeIso && 'hoje', k === A.dia && 'sel'].filter(Boolean).join(' '), 'aria-label': `${fmtData(d)}, ${lst.length} turma(s)`, onclick: () => { A.dia = k; rotear(); } },
      el('span', { class: 'n', text: String(d.getDate()) }),
      lst.slice(0, 3).map(t => el('span', { class: 'chip' + (t.status === 'CANCELADA' ? ' cancel' : ''), style: { '--c': curso(t.curso_id).cor }, title: `${fmtHora(new Date(t.inicio))} ${curso(t.curso_id).nome} · ${nomeP(t.instrutor_id)}` }, el('b', { text: fmtHora(new Date(t.inicio)) }), curso(t.curso_id).sigla || curso(t.curso_id).nome)),
      lst.length > 3 ? el('span', { class: 'mais', text: `+${lst.length - 3}` }) : null);
    cal.append(cel);
  }

  // lista para celular
  const listaDias = el('div', { class: 'lista-dias' });
  Object.keys(porDia).sort().filter(k => k.slice(0, 7) === isoDia(A.ref).slice(0, 7)).forEach(k => {
    const d = new Date(k + 'T12:00'); listaDias.append(el('div', { class: 'stack', style: { gap: '6px' } }, el('span', { class: 'eyebrow', text: fmtData(d) }), porDia[k].map(t => slot(t, cont))));
  });
  if (!listaDias.children.length) listaDias.append(el('div', { class: 'empty panel', text: 'Nenhuma turma neste mês.' }));

  // painel do dia
  const dSel = new Date(A.dia + 'T12:00'); const doDia = porDia[A.dia] || [];
  const ativas = doDia.filter(t => t.status !== 'CANCELADA');
  const H0 = 8, H1 = 24, pos = (iso) => { const x = new Date(iso); return Math.max(0, Math.min(100, ((x.getHours() + x.getMinutes() / 60 - H0) / (H1 - H0)) * 100)); };
  const linha = el('div', { class: 'dayline', title: 'Horários ocupados de 08h à meia-noite' },
    [12, 16, 20].map(h => el('i', { style: { left: ((h - H0) / (H1 - H0)) * 100 + '%' } })),
    ativas.map(t => el('span', { style: { left: pos(t.inicio) + '%', width: Math.max(1.5, pos(t.fim) - pos(t.inicio) || 100 - pos(t.inicio)) + '%', '--c': curso(t.curso_id).cor }, title: `${fmtHora(new Date(t.inicio))}–${fmtHora(new Date(t.fim))} ${curso(t.curso_id).nome}` })));
  const lado = el('aside', { class: 'lado' }, el('div', { class: 'panel stack', style: { gap: '12px' } },
    el('div', {}, el('span', { class: 'eyebrow', text: 'Dia selecionado' }), el('h2', { text: fmtData(dSel) })),
    el('div', {}, linha, el('div', { class: 'dayline-l' }, ['08h', '12h', '16h', '20h', '24h'].map(x => el('span', { text: x })))),
    el('p', { class: 'small muted', text: ativas.length ? `${ativas.length} turma(s) neste dia. Os horários fora das faixas coloridas estão livres.` : 'Dia livre: nenhuma turma programada.' }),
    doDia.map(t => slot(t, cont)),
    podeAlguma && A.dia >= hojeIso ? el('a', { class: 'btn acc', href: `#/programar?data=${A.dia}`, text: 'Programar curso neste dia' }) : null));
  app.append(el('div', { class: 'cal-wrap' }, el('div', {}, cal, listaDias), lado));
}
function slot(t, cont) {
  const c = curso(t.curso_id), [cls, txt] = STATUS_T[t.status];
  return el('a', { class: 'slot', href: '#/turma/' + t.id, style: { '--c': c.cor } },
    el('span', { class: 'h' }, fmtHora(new Date(t.inicio)), el('span', { class: 'sub', text: fmtHora(new Date(t.fim)) })),
    el('span', { style: { minWidth: '0' } }, el('strong', { text: c.nome }), el('span', { class: 'sub', text: `${nomeP(t.instrutor_id)} · ${t.local || 'local a definir'}` }),
      el('span', { class: 'row', style: { gap: '6px', marginTop: '4px' } }, el('span', { class: 'pill ' + cls, text: txt }), el('span', { class: 'sub', text: `${(cont && cont[t.id]) || 0}/${t.vagas} confirmados` }))));
}

/* ========================================================== programar */
async function telaProgramar(app, _id, q) {
  const editar = q.get('id') ? await db.turma(q.get('id')) : null;
  const areas = S.areas.filter(a => programa(a.id) || (editar && editar.instrutor_id === S.eu.id && a.id === areaDaTurma(editar)));
  if (!areas.length) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem permissão' }), el('span', { text: 'Seu perfil não inclui programar turmas.' }))); return; }
  const base = editar ? new Date(editar.inicio) : null;
  const selArea = el('select', { id: 'p-area' }, areas.map(a => opt(a.id, a.nome, editar ? a.id === areaDaTurma(editar) : false)));
  const selCurso = el('select', { id: 'p-curso' });
  const data = el('input', { id: 'p-data', type: 'date', value: editar ? isoDia(base) : (q.get('data') || isoDia(new Date())) });
  const hora = el('input', { id: 'p-hora', type: 'time', value: editar ? fmtHora(base) : '20:00', step: '300' });
  const dur = el('input', { id: 'p-dur', type: 'number', min: '10', max: '600', step: '5' });
  const selInstr = el('select', { id: 'p-instr' }), selAux = el('select', { id: 'p-aux' });
  const local = el('input', { id: 'p-local', type: 'text', maxlength: '80', placeholder: 'Ex.: Sala de briefing do BPE', value: editar ? editar.local : '' });
  const vagas = el('input', { id: 'p-vagas', type: 'number', min: '1', max: '200' });
  const obs = el('textarea', { id: 'p-obs', rows: '2', maxlength: '500', placeholder: 'Opcional: observações internas para a equipe' }); obs.value = editar ? editar.observacoes : '';
  const fimTxt = el('span', { class: 'small muted' }), conflitos = el('div', { class: 'stack', style: { gap: '8px' } }), err = el('div', { class: 'err' });

  function encherCursos() {
    const a = selArea.value; selCurso.textContent = '';
    S.cursos.filter(c => c.area_id === a && (c.ativo || (editar && editar.curso_id === c.id))).forEach(c => selCurso.append(opt(c.id, c.nome, editar && editar.curso_id === c.id)));
    const membros = S.membros.filter(m => m.area_id === a);
    const podeOutros = temPerm('turmas.gerir_area', a);
    selInstr.textContent = '';
    S.perfis.filter(p => p.status === 'ATIVO' && (membros.some(m => m.perfil_id === p.id && permsDe(p.id, a).some(x => x === 'turmas.programar' || x === 'turmas.gerir_area')) || (coord() && p.id === S.eu.id)))
      .filter(p => podeOutros || p.id === S.eu.id)
      .forEach(p => selInstr.append(opt(p.id, `${p.patente} ${p.nome}`, editar ? editar.instrutor_id === p.id : p.id === S.eu.id)));
    selAux.textContent = ''; selAux.append(opt('', 'Nenhum'));
    S.perfis.filter(p => p.status === 'ATIVO' && membros.some(m => m.perfil_id === p.id)).forEach(p => selAux.append(opt(p.id, `${p.patente} ${p.nome} (${nomeTpl(membros.find(m => m.perfil_id === p.id))})`, editar && editar.auxiliar_id === p.id)));
    encherCurso(!editar);
  }
  function encherCurso(forcar) {
    const c = curso(selCurso.value);
    if (forcar || !dur.value) dur.value = editar && !forcar ? Math.round((new Date(editar.fim) - new Date(editar.inicio)) / 60000) : c.duracao_min || 60;
    if (forcar || !vagas.value) vagas.value = editar && !forcar ? editar.vagas : c.vagas_padrao || 10;
    checar();
  }
  const intervalo = () => { const i = new Date(`${data.value}T${hora.value || '00:00'}`); return [i, new Date(i.getTime() + (Number(dur.value) || 0) * 60000)]; };
  let tCheck;
  async function checar() {
    const [i, f] = intervalo(); fimTxt.textContent = isNaN(i) ? '' : `Termina às ${fmtHora(f)}`;
    clearTimeout(tCheck); tCheck = setTimeout(async () => {
      conflitos.textContent = '';
      if (isNaN(i)) return;
      const d0 = new Date(i); d0.setHours(0, 0, 0, 0); const d1 = new Date(d0); d1.setDate(d1.getDate() + 2); d0.setDate(d0.getDate() - 1);
      const lst = (await db.turmas(d0.toISOString(), d1.toISOString())).filter(t => t.status !== 'CANCELADA' && (!editar || t.id !== editar.id) && new Date(t.inicio) < f && new Date(t.fim) > i);
      const mesmos = lst.filter(t => [t.instrutor_id, t.auxiliar_id].includes(selInstr.value) || (selAux.value && [t.instrutor_id, t.auxiliar_id].includes(selAux.value)));
      const mesmoLocal = lst.filter(t => local.value.trim() && t.local.trim().toLowerCase() === local.value.trim().toLowerCase() && !mesmos.includes(t));
      const outros = lst.filter(t => !mesmos.includes(t) && !mesmoLocal.includes(t));
      const item = (t) => el('li', { text: `${fmtHora(new Date(t.inicio))}–${fmtHora(new Date(t.fim))} · ${curso(t.curso_id).nome} · ${nomeP(t.instrutor_id)} · ${t.local || 'sem local'}` });
      if (mesmos.length) conflitos.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Choque de horário da equipe' }), el('span', { text: 'O instrutor ou o auxiliar já tem turma nesse horário:' }), el('ul', { style: { margin: '4px 0 0', paddingLeft: '18px' } }, mesmos.map(item))));
      if (mesmoLocal.length) conflitos.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Local ocupado' }), el('ul', { style: { margin: '4px 0 0', paddingLeft: '18px' } }, mesmoLocal.map(item))));
      if (outros.length) conflitos.append(el('div', { class: 'note n-info' }, el('b', { text: 'Outras turmas no mesmo horário' }), el('ul', { style: { margin: '4px 0 0', paddingLeft: '18px' } }, outros.map(item))));
      if (!lst.length) conflitos.append(el('div', { class: 'note n-ok' }, el('b', { text: 'Horário livre' }), el('span', { text: 'Nenhuma outra turma nesse horário.' })));
      conflitos.dataset.bloqueia = mesmos.length ? '1' : '';
    }, 250);
  }
  selArea.addEventListener('change', encherCursos); selCurso.addEventListener('change', () => encherCurso(true));
  [data, hora, dur, selInstr, selAux, local].forEach(x => x.addEventListener('input', checar));

  const salvar = el('button', { class: 'btn acc', type: 'submit', text: editar ? 'Salvar alterações' : 'Programar e gerar anúncio' });
  const form = el('form', { class: 'panel stack', novalidate: true },
    el('div', { class: 'grid2' }, campo('Área', selArea), campo('Curso', selCurso)),
    el('div', { class: 'grid3' }, campo('Data', data), campo('Início', hora), campo('Duração (min)', dur)), fimTxt,
    el('div', { class: 'grid2' }, campo('Instrutor', selInstr, temPerm('turmas.gerir_area', selArea.value) ? null : 'Como instrutor, você programa turmas só para você.'), campo('Auxiliar / estagiário', selAux)),
    el('div', { class: 'grid2' }, campo('Local', local), campo('Vagas', vagas)),
    campo('Observações', obs), conflitos, err,
    el('div', { class: 'row' }, salvar, el('a', { class: 'btn ghost', href: editar ? '#/turma/' + editar.id : '#/agenda', text: 'Cancelar' })));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault(); err.textContent = '';
    const [i, f] = intervalo();
    if (!selCurso.value) return (err.textContent = 'Escolha o curso. Se a lista estiver vazia, cadastre um curso nesta área.');
    if (isNaN(i)) return (err.textContent = 'Informe data e horário.');
    if (!editar && i < new Date()) return (err.textContent = 'Esse horário já passou.');
    if (!(Number(dur.value) >= 10)) return (err.textContent = 'A duração mínima é de 10 minutos.');
    if (!selInstr.value) return (err.textContent = 'Escolha o instrutor.');
    if (conflitos.dataset.bloqueia) return (err.textContent = 'O instrutor ou o auxiliar já tem turma nesse horário. Mude o horário ou a equipe.');
    salvar.disabled = true;
    try {
      const t = await db.salvarTurma({ ...(editar ? { id: editar.id } : {}), curso_id: selCurso.value, inicio: i.toISOString(), fim: f.toISOString(), instrutor_id: selInstr.value, auxiliar_id: selAux.value || null, local: local.value.trim(), vagas: Number(vagas.value) || 10, observacoes: obs.value.trim() });
      toast(editar ? 'Turma atualizada' : 'Turma programada e reservada na agenda');
      A.dia = isoDia(i); A.ref = new Date(i); A.ref.setDate(1); A.ref.setHours(0, 0, 0, 0);
      location.hash = '#/turma/' + t.id + (editar ? '' : '?novo=1');
    } catch (e) { err.textContent = msg(e); salvar.disabled = false; }
  });
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: editar ? 'Editar turma' : 'Nova turma' }), el('h1', { text: editar ? 'Editar programação' : 'Programar curso' }))),
    el('div', { class: 'narrow', style: { maxWidth: '760px', margin: '0' } }, form));
  encherCursos();
}

/* ============================================================== turma */
function editorAnuncio({ valor, vars, nomes, onInput, variaveis = VARIAVEIS, fill = preencher, rotulo = 'Texto do anúncio' }) {
  const ta = el('textarea', { spellcheck: 'true', 'aria-label': rotulo }); ta.value = valor || '';
  const prev = el('div', { class: 'dc-corpo' }), conta = el('div', { class: 'conta' });
  const atual = () => {
    const txt = vars ? fill(ta.value, vars) : ta.value;
    prev.innerHTML = renderDiscord(txt, nomes);
    conta.textContent = `${txt.length} / 2000 caracteres`; conta.classList.toggle('estouro', txt.length > 2000);
    if (onInput) onInput(ta.value);
  };
  ta.addEventListener('input', atual);
  const tools = el('div', { class: 'tools', role: 'toolbar', 'aria-label': 'Formatação do Discord' },
    FERRAMENTAS.map(f => f.sep ? el('span', { class: 'sep' }) : el('button', { type: 'button', title: f.d, 'aria-label': f.d, style: f.css || null, text: f.t, onclick: () => aplicar(ta, f) })));
  const selVar = el('select', { 'aria-label': 'Inserir variável' }, opt('', '+ variável'), variaveis.map(([v, d]) => opt(v, `${v} — ${d}`)));
  selVar.addEventListener('change', () => { if (selVar.value) aplicar(ta, { ins: selVar.value }); selVar.value = ''; });
  const selEmo = el('select', { 'aria-label': 'Inserir emoji' }, opt('', '+ emoji'), EMOJIS.map(e => opt(e, e)));
  selEmo.addEventListener('change', () => { if (selEmo.value) aplicar(ta, { ins: selEmo.value }); selEmo.value = ''; });
  tools.append(el('span', { class: 'sep' }), selVar, selEmo);
  const agora = new Date();
  const box = el('div', { class: 'editor' },
    el('div', {}, tools, ta, conta),
    el('div', { class: 'stack', style: { gap: '6px' } }, el('span', { class: 'eyebrow', text: 'Prévia no Discord' }),
      el('div', { class: 'dc' }, el('div', { class: 'dc-autor' }, el('div', { class: 'dc-av' }, el('img', { src: 'img/brasao-96.png', alt: '' })),
        el('div', { class: 'dc-corpo', style: { margin: 0 } }, el('div', { class: 'dc-nome' }, 'Plataforma BPE', el('span', { class: 'bot', text: 'APP' }), el('small', { text: `Hoje às ${fmtHora(agora)}` })), prev)))));
  atual();
  return { box, ta, texto: () => (vars ? fill(ta.value, vars) : ta.value), atualizar: atual };
}
function modelosPara(t) {
  const a = areaDaTurma(t);
  return S.modelos.filter(m => m.curso_id === t.curso_id || (!m.curso_id && m.area_id === a) || (!m.curso_id && !m.area_id))
    .sort((x, y) => (y.curso_id ? 4 : y.area_id ? 2 : 0) + (y.padrao ? 1 : 0) - ((x.curso_id ? 4 : x.area_id ? 2 : 0) + (x.padrao ? 1 : 0)));
}
async function varsDaTurma(t) {
  const c = curso(t.curso_id), a = area(c.area_id);
  let cargo = null; if (temPerm('anuncios.gerir', c.area_id)) { try { cargo = ((await db.discordArea(c.area_id)) || {}).cargo_id; } catch (_) {} }
  return { curso: c.nome, area: a.nome, descricao: c.descricao, inicio: t.inicio, fim: t.fim, instrutor: nomeP(t.instrutor_id), auxiliar: t.auxiliar_id ? nomeP(t.auxiliar_id) : '', local: t.local, vagas: t.vagas, link: linkInscricao(t), cargo_id: cargo };
}

async function telaTurma(app, id, q) {
  let t = await db.turma(id);
  if (!t) { app.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Turma não encontrada' }), el('a', { href: '#/agenda', text: 'Voltar para a agenda' }))); return; }
  const c = curso(t.curso_id), a = areaDaTurma(t);
  const souEquipe = t.instrutor_id === S.eu.id || t.auxiliar_id === S.eu.id;
  const podeEditar = temPerm('turmas.gerir_area', a) || t.instrutor_id === S.eu.id || t.criado_por === S.eu.id;
  const podePostar = programa(a) || souEquipe;
  const ini = new Date(t.inicio), fim = new Date(t.fim);
  const [cls, txt] = STATUS_T[t.status];

  const cab = el('div', { class: 'head' },
    el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: `${area(a).nome} · turma` }), el('h1', {}, el('span', { class: 'dotc', style: { '--c': c.cor } }), c.nome)),
    el('div', { class: 'row' }, el('span', { class: 'pill ' + cls, text: txt }), el('a', { class: 'btn ghost sm', href: '#/agenda', text: 'Agenda' })));
  app.append(cab);

  const info = el('dl', { class: 'info' });
  [['Data', fmtData(ini)], ['Horário', `${fmtHora(ini)} às ${fmtHora(fim)}`], ['Instrutor', nomeP(t.instrutor_id)], ['Auxiliar', t.auxiliar_id ? nomeP(t.auxiliar_id) : '—'], ['Local', t.local || 'a definir'], ['Vagas', String(t.vagas)]]
    .forEach(([k, v]) => info.append(el('dt', { text: k }), el('dd', { text: v })));
  if (t.observacoes) info.append(el('dt', { text: 'Observações' }), el('dd', { text: t.observacoes }));
  const meterTxt = el('span', { class: 'small mono' }), meter = el('div', { class: 'meter' }, el('i'));
  const link = linkInscricao(t);
  const lemb = el('p', { class: 'small muted', text: `Lembretes no Discord: 30 min ${t.lembrete30_em ? '✓ enviado' : '— pendente'} · 10 min ${t.lembrete10_em ? '✓ enviado' : '— pendente'}` });
  const acoes = el('div', { class: 'row' });
  const painelInfo = el('div', { class: 'panel stack' }, info, el('div', { class: 'stack', style: { gap: '6px' } }, meterTxt, meter),
    el('div', { class: 'stack', style: { gap: '6px' } }, el('span', { class: 'eyebrow', text: 'Link de inscrição' }),
      el('div', { class: 'linkbox' }, el('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Link de inscrição', onfocus: (e) => e.target.select() }), el('button', { class: 'btn sm', type: 'button', text: 'Copiar', onclick: () => copiar(link) }), el('a', { class: 'btn ghost sm', href: link, target: DEMO ? null : '_blank', text: 'Abrir' }))),
    lemb, acoes);

  if (podeEditar && t.status === 'AGENDADA') {
    acoes.append(el('a', { class: 'btn ghost sm', href: '#/programar?id=' + t.id, text: 'Editar' }));
    acoes.append(el('button', { class: 'btn sm', type: 'button', text: 'Iniciar aula', onclick: () => confirmar(painelInfo, 'Iniciar a aula agora? As inscrições pelo link se encerram e a lista de presença abre.', 'Iniciar aula', async () => { await db.salvarTurma({ id: t.id, status: 'EM_ANDAMENTO' }); toast('Aula iniciada'); rotear(); }) }));
    acoes.append(el('button', { class: 'btn danger sm', type: 'button', text: 'Cancelar turma', onclick: () => {
      const avisar = el('input', { type: 'checkbox', checked: 'checked' });
      const aviso = el('textarea', { rows: '3' }); aviso.value = `❌ **${c.nome}** de ${fmtData(ini)} às ${fmtHora(ini)} foi **cancelado**. Fique de olho no canal para a nova data.`;
      confirmar(painelInfo, 'Cancelar esta turma? Ela sai da agenda e a inscrição é encerrada.', 'Sim, cancelar', async () => {
        if (avisar.checked && podePostar) { try { await db.postarDiscord(t.id, aviso.value, 'AVISO'); } catch (e) { toast('Turma cancelada, mas o aviso não foi postado: ' + msg(e)); } }
        await db.salvarTurma({ id: t.id, status: 'CANCELADA' }); toast('Turma cancelada'); rotear();
      }, podePostar ? el('div', { class: 'stack', style: { gap: '6px' } }, el('label', { class: 'check' }, avisar, 'Avisar no canal do Discord'), aviso) : null);
    } }));
  }
  if (t.status === 'AGENDADA' && (conduzo(t) || podeEditar) && podeVerConteudo(a)) acoes.append(el('a', { class: 'btn ghost sm', href: linkPrevia(c.id, { turma: t.id }), text: '👁 Prévia do que o aluno vai ver' }));
  if (podeEditar && t.status === 'AGENDADA' && ini < new Date()) acoes.append(el('button', { class: 'btn sm', type: 'button', text: 'Marcar como concluída', onclick: async () => { await db.salvarTurma({ id: t.id, status: 'CONCLUIDA' }); toast('Turma concluída'); rotear(); } }));
  if (temPerm('turmas.gerir_area', a)) acoes.append(el('button', { class: 'btn danger sm', type: 'button', text: 'Excluir', onclick: () => confirmar(painelInfo, 'Excluir a turma e todas as inscrições dela? Isso não pode ser desfeito.', 'Sim, excluir', async () => { await db.excluirTurma(t.id); toast('Turma excluída'); location.hash = '#/agenda'; }) }));

  if (['EM_ANDAMENTO', 'CONCLUIDA'].includes(t.status)) {
    const aula = await painelAula(t, { podeEditar, podePostar });
    app.append(el('div', { class: 'tgrid' }, painelInfo, aula.resumo));
    app.append(el('div', { style: { marginTop: '18px' } }, aula.box));
    app._limpar = db.assinar(t.id, () => aula.recarregar());
    return;
  }

  // inscritos (tempo real)
  const tb = el('tbody'), ao = el('span', { class: 'live', text: 'ao vivo' });
  const inscritosBox = el('div', { class: 'panel stack' },
    el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('h2', { text: 'Inscritos' }), ao),
    el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['#', 'Nome', 'Patente', 'Passaporte', 'Discord', 'Situação', ''].map(h => el('th', { text: h })))), tb)));
  let lista = [];
  async function carregarInscritos() {
    lista = await db.inscricoes(t.id);
    const conf = lista.filter(i => i.confirmado);
    meterTxt.textContent = `${conf.length} de ${t.vagas} vagas confirmadas` + (lista.length > conf.length ? ` · ${lista.length - conf.length} desistiram` : '');
    meter.firstChild.style.width = Math.min(100, (conf.length / t.vagas) * 100) + '%';
    tb.textContent = '';
    if (!lista.length) { tb.append(el('tr', {}, el('td', { colspan: '7', class: 'empty', text: 'Ninguém se inscreveu ainda. Divulgue o anúncio com o link de inscrição.' }))); return; }
    lista.forEach((i, n) => tb.append(el('tr', {},
      el('td', { class: 'mono', text: String(n + 1) }), el('td', {}, el('strong', { text: i.nome })), el('td', { text: i.patente }), el('td', { class: 'mono', text: i.passaporte }),
      el('td', { title: i.discord_id || '', text: i.discord_id ? '✓' : '—' }),
      el('td', {}, el('span', { class: 'pill ' + (i.confirmado ? 'p-ok' : 'p-off'), text: i.confirmado ? 'Confirmado' : 'Desistiu' })),
      el('td', {}, (temPerm('turmas.gerir_area', a) || t.instrutor_id === S.eu.id) ? el('button', { class: 'btn danger sm', type: 'button', text: 'Remover', onclick: async () => { try { await db.excluirInscricao(i.id); carregarInscritos(); } catch (e) { toast(msg(e)); } } }) : null))));
  }
  inscritosBox.append(el('div', { class: 'row' }, el('button', { class: 'btn ghost sm', type: 'button', text: 'Copiar lista de confirmados', onclick: () => copiar(`**${c.nome} — ${fmtData(ini)} ${fmtHora(ini)}**\n` + lista.filter(i => i.confirmado).map((i, n) => `${n + 1}. ${i.patente} ${i.nome} · ${i.passaporte}`).join('\n')) })));
  await carregarInscritos();
  app._limpar = db.assinar(t.id, () => { carregarInscritos(); });

  // anúncio
  const vars = await varsDaTurma(t);
  const mods = modelosPara(t);
  const selMod = el('select', { 'aria-label': 'Modelo' }, mods.map(m => opt(m.id, `${m.nome}${m.curso_id ? ' (deste curso)' : m.area_id ? ' (desta área)' : ''}`)));
  const inicial = t.anuncio || (mods[0] ? preencher(mods[0].conteudo, vars) : '');
  const ed = editorAnuncio({ valor: inicial, nomes: { cargo: area(a).nome } });
  const err = el('div', { class: 'err' });
  const anuncioBox = el('div', { class: 'panel stack' },
    el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('h2', { text: 'Anúncio para o Discord' }),
      el('span', { class: 'small muted', text: t.anunciado_em ? `Postado em ${new Date(t.anunciado_em).toLocaleString('pt-BR')}` : 'Ainda não postado' })),
    el('div', { class: 'row' }, el('label', { class: 'f', style: { flex: '1', minWidth: '220px' } }, 'Modelo', selMod),
      el('button', { class: 'btn ghost sm', type: 'button', text: 'Gerar a partir do modelo', style: { alignSelf: 'end' }, onclick: () => { const m = mods.find(x => x.id === selMod.value); if (m) { ed.ta.value = preencher(m.conteudo, vars); ed.atualizar(); } } })),
    ed.box, err,
    el('div', { class: 'row' },
      el('button', { class: 'btn ghost', type: 'button', text: 'Copiar texto', onclick: () => copiar(ed.texto()) }),
      podeEditar ? el('button', { class: 'btn ghost', type: 'button', text: 'Salvar texto', onclick: async () => { try { await db.salvarTurma({ id: t.id, anuncio: ed.texto() }); toast('Texto salvo'); } catch (e) { err.textContent = msg(e); } } }) : null,
      podePostar && t.status === 'AGENDADA' ? el('button', { class: 'btn acc', type: 'button', text: t.anunciado_em ? 'Postar de novo no Discord' : 'Postar no Discord', onclick: async (ev) => {
        err.textContent = ''; ev.target.disabled = true;
        try { await db.postarDiscord(t.id, ed.texto(), 'ANUNCIO'); toast('Anúncio enviado ao canal do Discord'); rotear(); } catch (e) { err.textContent = msg(e); ev.target.disabled = false; }
      } }) : null),
    el('p', { class: 'small muted', text: 'Datas no formato do Discord aparecem para cada pessoa no fuso dela. O link de inscrição já está no texto.' }));
  if (q.get('novo')) anuncioBox.prepend(el('div', { class: 'note n-ok' }, el('b', { text: 'Turma programada' }), el('span', { text: 'A data já está reservada na agenda. Confira o anúncio abaixo, ajuste se quiser e poste no Discord.' })));

  app.append(el('div', { class: 'tgrid' }, painelInfo, inscritosBox));
  app.append(el('div', { style: { marginTop: '18px' } }, anuncioBox));
  if (q.get('novo')) return () => anuncioBox.scrollIntoView({ block: 'start' });
}

/* ================================================================ aula */
async function painelAula(t, { podeEditar, podePostar }) {
  const c = curso(t.curso_id), conduz = conduzo(t), aberta = t.status === 'EM_ANDAMENTO';
  const [criterios, questoes] = await Promise.all([db.criterios(t.curso_id), db.questoes(t.curso_id)]);
  const ativos = criterios.filter(x => x.ativo), temQuestoes = questoes.some(q => q.ativa);
  let lista = [], provas = [], avals = [], verDesist = false;
  const resumo = el('div', { class: 'panel stack' });
  const tb = el('tbody'), thead = el('thead');
  const tools = el('div', { class: 'aula-tools' });
  const box = el('div', { class: 'panel stack' },
    el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('div', { class: 'stack', style: { gap: '2px' } }, el('h2', { text: aberta ? 'Aula em andamento' : 'Resultado da turma' }),
      el('span', { class: 'small muted', text: aberta ? 'Confirme quem está presente e libere o conteúdo e a avaliação. A lista atualiza sozinha.' : 'Aula concluída. Você ainda pode lançar avaliações práticas e ajustar presenças.' })), el('span', { class: 'live', text: 'ao vivo' })),
    conduz ? tools : null,
    el('div', { class: 'tbl-wrap' }, el('table', { class: 'aula' }, thead, tb)));

  const sit = (i) => situacaoAluno({ inscricao: i, provas, avaliacoes: avals, criterios, temQuestoes });
  const visiveis = () => lista.filter(i => verDesist || i.confirmado || i.presente);
  const presentes = () => lista.filter(i => i.presente);
  const salvar = async (fn, ok) => { try { await fn(); if (ok) toast(ok); await recarregar(); } catch (e) { toast(msg(e)); } };

  function desenharTools() {
    tools.textContent = '';
    const pres = presentes();
    const liberadasProva = pres.filter(i => i.prova_liberada);
    if (aberta) {
      tools.append(
        el('button', { class: 'btn ghost sm', type: 'button', text: 'Todos os confirmados presentes', onclick: () => salvar(() => db.ajustarVarias(lista.filter(i => i.confirmado && !i.presente).map(i => i.id), { presente: true }), 'Presença marcada') }),
        el('button', { class: 'btn sm', type: 'button', text: 'Liberar conteúdo aos presentes', disabled: !pres.length, onclick: () => salvar(() => db.ajustarVarias(pres.filter(i => !i.conteudo_liberado).map(i => i.id), { conteudo_liberado: true }), 'Conteúdo liberado') }),
        temQuestoes ? el('button', { class: 'btn acc sm', type: 'button', text: 'Liberar avaliação aos presentes', disabled: !pres.length, onclick: () => {
          const ids = pres.filter(i => !i.prova_liberada && sit(i).tentativasFeitas < i.tentativas).map(i => i.id);
          if (!ids.length) return toast('Todos os presentes já fizeram ou estão com a avaliação liberada.');
          salvar(() => db.ajustarVarias(ids, { prova_liberada: true }), `Avaliação liberada para ${ids.length}`);
        } }) : null,
        liberadasProva.length ? el('button', { class: 'btn ghost sm', type: 'button', text: `Trancar avaliação (${liberadasProva.length})`, onclick: () => salvar(() => db.ajustarVarias(liberadasProva.map(i => i.id), { prova_liberada: false }), 'Avaliação trancada') }) : null);
    }
    tools.append(el('button', { class: 'btn ghost sm', type: 'button', text: '+ Incluir aluno presente', onclick: incluirAluno }),
      el('label', { class: 'check', style: { fontSize: '.84rem', marginLeft: 'auto' } }, el('input', { type: 'checkbox', checked: verDesist ? 'checked' : null, onchange: (e) => { verDesist = e.target.checked; desenharTabela(); } }), 'Mostrar quem desistiu'));
  }

  function desenharResumo() {
    const pres = presentes(), s = pres.map(sit);
    const enviadas = pres.filter(i => provas.some(p => p.inscricao_id === i.id)).length;
    const aprov = s.filter(x => x.final === 'APROVADO').length, reprov = s.filter(x => x.final === 'REPROVADO').length;
    const notas = s.filter(x => x.ultima).map(x => Number(x.ultima.nota));
    const media = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null;
    resumo.textContent = '';
    resumo.append(el('h2', { text: 'Resumo' }),
      el('div', { class: 'kpis', style: { gridTemplateColumns: 'repeat(2, minmax(0,1fr))' } },
        kpi('Presentes', `${pres.length}/${lista.filter(i => i.confirmado || i.presente).length}`),
        kpi('Avaliações enviadas', temQuestoes ? `${enviadas}/${pres.length}` : '—'),
        kpi('Aprovados', aprov), kpi('Média teórica', media === null ? '—' : fmtNota(media))),
      ...[reprov ? el('p', { class: 'small muted', text: `${reprov} reprovado${reprov > 1 ? 's' : ''} até agora. Você pode liberar nova tentativa pelo menu ⋯ do aluno.` }) : null].filter(Boolean),
      el('p', { class: 'small muted', text: `Nota mínima do curso: ${fmtNota(c.nota_minima ?? 7)} · ${temQuestoes ? questoes.filter(q => q.ativa).length + ' questões' : 'sem avaliação teórica'} · ${ativos.length ? ativos.length + ' critério(s) prático(s)' : 'sem avaliação prática'}` }));
    const rodape = el('div', { class: 'row' });
    rodape.append(el('button', { class: 'btn ghost sm', type: 'button', text: 'Copiar resultado', onclick: () => copiar(textoResultado()) }));
    if (podePostar) rodape.append(el('button', { class: 'btn ghost sm', type: 'button', text: 'Postar resultado no Discord', onclick: postarResultado }));
    if (aberta && podeEditar) rodape.append(el('button', { class: 'btn acc sm', type: 'button', text: 'Concluir aula', onclick: () => confirmar(resumo, 'Concluir a aula? As avaliações que ainda estiverem abertas serão trancadas.', 'Concluir', async () => {
      await db.ajustarVarias(lista.filter(i => i.prova_liberada).map(i => i.id), { prova_liberada: false });
      await db.salvarTurma({ id: t.id, status: 'CONCLUIDA' }); toast('Aula concluída'); rotear();
    }) }));
    resumo.append(rodape);
  }

  function textoResultado() {
    const pres = presentes().map(i => [i, sit(i)]);
    const grupo = (f, tit) => { const l = pres.filter(([, x]) => x.final === f); return l.length ? `**${tit}**\n` + l.map(([i, x]) => `- ${i.patente} ${i.nome}${x.ultima ? ` · ${fmtNota(x.ultima.nota)}` : ''}`).join('\n') + '\n' : ''; };
    return `# 📋 Resultado · ${c.nome}\n-# ${fmtData(new Date(t.inicio))} · ${nomeP(t.instrutor_id)}\n\n` + grupo('APROVADO', '✅ Aprovados') + grupo('REPROVADO', '❌ Reprovados') + grupo('EM ANDAMENTO', '⏳ Em andamento') + grupo('PRESENTE', '🟢 Presentes');
  }
  function postarResultado() {
    const ta = el('textarea', { rows: '12' }); ta.value = textoResultado().replace(/ · \d+,\d/g, '');
    const err = el('div', { class: 'err' });
    abrirSheet(el('h2', { text: 'Postar resultado no Discord' }), el('p', { class: 'small muted', text: 'Confira antes de postar. As notas foram retiradas do texto; inclua só se quiser.' }), ta, err,
      el('div', { class: 'row' }, el('button', { class: 'btn acc', type: 'button', text: 'Postar', onclick: async () => { try { await db.postarDiscord(t.id, ta.value, 'RESULTADO'); fecharSheet(); toast('Resultado postado'); } catch (e) { err.textContent = msg(e); } } }), el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
  }

  function desenharTabela() {
    thead.textContent = ''; tb.textContent = '';
    thead.append(el('tr', {}, ['Presente', 'Aluno', 'Conteúdo', temQuestoes ? 'Avaliação teórica' : null, ativos.length ? 'Avaliação prática' : null, 'Situação', ''].filter(x => x !== null).map(h => el('th', { text: h }))));
    const vis = visiveis();
    if (!vis.length) { tb.append(el('tr', {}, el('td', { colspan: '7', class: 'empty', text: 'Ninguém na lista. Use "+ Incluir aluno presente" para quem chegou sem inscrição.' }))); return; }
    vis.forEach(i => {
      const x = sit(i), feitas = x.tentativasFeitas, pode = conduz;
      const sw = (on, dis, fn, rot) => el('button', { class: 'sw', type: 'button', role: 'switch', 'aria-checked': String(!!on), 'aria-label': rot, disabled: dis || !pode ? 'disabled' : null, onclick: fn });
      let prova = null;
      if (temQuestoes) {
        const btnNota = x.ultima ? el('button', { class: 'lnkbtn', type: 'button', text: `${fmtNota(x.ultima.nota)} · ${x.ultima.acertos}/${x.ultima.total}`, title: 'Ver respostas', onclick: () => verProvas(i) }) : null;
        if (i.prova_liberada) prova = el('div', { class: 'row', style: { gap: '6px' } }, el('span', { class: 'pill p-info', text: feitas ? `Liberada (${feitas + 1}ª)` : 'Liberada' }), btnNota);
        else if (x.ultima) prova = el('div', { class: 'row', style: { gap: '6px' } }, el('span', { class: 'pill ' + SIT_PILL[x.ultima.situacao], text: SIT_TXT[x.ultima.situacao] }), btnNota);
        else prova = pode && i.presente && aberta ? el('button', { class: 'btn ghost sm', type: 'button', text: 'Liberar', onclick: () => salvar(() => db.ajustarInscricao(i.id, { prova_liberada: true })) }) : el('span', { class: 'muted small', text: i.presente ? 'Bloqueada' : '—' });
      }
      const pratica = ativos.length ? el('div', { class: 'pchips' }, ativos.map(cr => { const r = x.porCrit[cr.id]; return el('button', { class: 'pchip' + (r ? (r.situacao === 'APROVADO' ? ' ok' : ' bad') : ''), type: 'button', disabled: !pode || !i.presente ? 'disabled' : null, title: pode ? 'Avaliar' : '', onclick: () => avaliar(i, cr) }, cr.nome, el('b', { text: r ? fmtNota(r.nota) : '—' })); })) : null;
      const menu = pode ? menuAluno(i, x) : null;
      tb.append(el('tr', { class: i.presente ? '' : 'ausente' },
        el('td', {}, sw(i.presente, false, () => salvar(() => db.ajustarInscricao(i.id, { presente: !i.presente })), 'Presente')),
        el('td', { class: 'al' }, el('b', { text: `${i.patente} ${i.nome}` }), el('span', { text: `Passaporte ${i.passaporte}${i.origem === 'MANUAL' ? ' · incluído na aula' : ''}${!i.confirmado ? ' · desistiu' : ''}` })),
        el('td', {}, sw(i.conteudo_liberado, !i.presente, () => salvar(() => db.ajustarInscricao(i.id, { conteudo_liberado: !i.conteudo_liberado })), 'Conteúdo liberado')),
        temQuestoes ? el('td', {}, prova) : null, ativos.length ? el('td', {}, pratica) : null,
        el('td', {}, el('span', { class: 'pill ' + SIT_PILL[x.final], text: SIT_TXT[x.final] })),
        el('td', {}, menu)));
    });
  }

  function menuAluno(i, x) {
    const wrap = el('div', { class: 'menu-al' });
    const fechar = () => { const d = wrap.querySelector(':scope > div'); if (d) d.remove(); document.removeEventListener('click', fora); };
    const fora = (e) => { if (!wrap.contains(e.target)) fechar(); };
    const it = (txt, fn, cls) => el('button', { type: 'button', class: cls || null, text: txt, onclick: () => { fechar(); fn(); } });
    wrap.append(el('button', { class: 'btn ghost sm', type: 'button', text: '⋯', 'aria-label': 'Mais ações', onclick: (e) => {
      e.stopPropagation(); if (wrap.querySelector(':scope > div')) return fechar();
      const d = el('div', {},
        it('Copiar link pessoal do aluno', () => { copiar(linkAluno(t, i)); }),
        temQuestoes && x.tentativasFeitas >= i.tentativas && i.presente ? it('Liberar nova tentativa da avaliação', () => salvar(() => db.ajustarInscricao(i.id, { tentativas: i.tentativas + 1, prova_liberada: true }), 'Nova tentativa liberada')) : null,
        x.ultima ? it('Ver respostas da avaliação', () => verProvas(i)) : null,
        i.origem === 'MANUAL' && temPerm('turmas.gerir_area', areaDaTurma(t)) ? it('Remover da lista', () => salvar(() => db.excluirInscricao(i.id), 'Removido'), 'perigo') : null);
      wrap.append(d); setTimeout(() => document.addEventListener('click', fora));
    } }));
    return wrap;
  }

  function incluirAluno() {
    const pat = el('select', {}, opt('', 'Selecione'), PATENTES.map(p => opt(p, p)));
    const nome = el('input', { type: 'text', maxlength: '60' }), pass = el('input', { type: 'text', maxlength: '12', inputmode: 'numeric' });
    const err = el('div', { class: 'err' });
    abrirSheet(el('h2', { text: 'Incluir aluno presente' }), el('p', { class: 'small muted', text: 'Para quem chegou sem ter se inscrito pelo link. Ele entra como presente; depois copie o link pessoal dele no menu ⋯ para ele acessar o conteúdo e a avaliação.' }),
      el('div', { class: 'grid2' }, campo('Patente', pat), campo('Passaporte', pass)), campo('Nome no jogo', nome), err,
      el('div', { class: 'row' }, el('button', { class: 'btn acc', type: 'button', text: 'Incluir', onclick: async () => {
        err.textContent = ''; if (!pat.value || !nome.value.trim() || !pass.value.trim()) return (err.textContent = 'Preencha patente, passaporte e nome.');
        try { const n = await db.incluirAluno(t.id, { patente: pat.value, nome: nome.value, passaporte: pass.value }); fecharSheet(); await recarregar(); copiar(linkAluno(t, n)); toast('Aluno incluído. Link pessoal copiado.'); } catch (e) { err.textContent = msg(e); }
      } }), el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
  }

  function verProvas(i) {
    const pv = provas.filter(p => p.inscricao_id === i.id).sort((a, b) => b.tentativa - a.tentativa);
    abrirSheet(el('h2', { text: `Avaliação teórica · ${i.patente} ${i.nome}` }),
      ...pv.map(p => el('div', { class: 'stack' },
        el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('h3', { text: `${p.tentativa}ª tentativa · nota ${fmtNota(p.nota)} (${p.acertos}/${p.total})` }), el('span', { class: 'pill ' + SIT_PILL[p.situacao], text: SIT_TXT[p.situacao] })),
        el('span', { class: 'small muted', text: 'Enviada em ' + new Date(p.enviado_em).toLocaleString('pt-BR') }),
        el('div', { class: 'det-q' }, (p.detalhe || []).map(d => el('div', { class: d.ok ? '' : 'x' }, el('b', { text: `${d.n}. ${d.pergunta}` }),
          el('small', { text: `Marcou: ${d.marcada}` }), d.ok ? null : el('small', { text: `Correta: ${d.correta}` })))))),
      el('div', { class: 'row' }, el('button', { class: 'btn ghost', type: 'button', text: 'Fechar', onclick: fecharSheet })));
  }

  function avaliar(i, cr) {
    const regs = avals.filter(a => a.inscricao_id === i.id && a.criterio_id === cr.id).sort((a, b) => a.tentativa - b.tentativa);
    const ult = regs[regs.length - 1];
    let tentativa = ult ? ult.tentativa : 1;
    const form = formPratica(cr, ult ? ult.registro : {});
    const reg = form.registro, err = el('div', { class: 'err' });
    const obs = el('textarea', { rows: '2', placeholder: 'Observações (opcional)' }); obs.value = reg.obs || '';
    const tentTxt = el('span', { class: 'small muted' });
    const pintaTent = () => { tentTxt.textContent = `${tentativa}ª tentativa${ult && tentativa === ult.tentativa ? ` · lançada por ${nomeP(ult.avaliador_id)} em ${new Date(ult.criado_em).toLocaleString('pt-BR')}` : ''}`; };
    pintaTent();
    abrirSheet(el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Avaliação prática' }), el('h2', { text: `${cr.nome} · ${i.patente} ${i.nome}` }), tentTxt),
      cr.instrucoes ? el('div', { class: 'note n-info' }, el('b', { text: 'Instruções' }), el('span', { text: cr.instrucoes })) : null,
      form.corpo, obs, form.viva, err,
      el('div', { class: 'row' },
        el('button', { class: 'btn acc', type: 'button', text: 'Salvar avaliação', onclick: async () => {
          const r = form.resultado(); reg.obs = obs.value.trim();
          try { await db.salvarAvaliacao({ inscricao_id: i.id, turma_id: t.id, criterio_id: cr.id, tentativa, nota: r.nota, situacao: r.situacao, eliminado: r.elim, registro: reg }); fecharSheet(); toast('Avaliação salva'); recarregar(); } catch (e) { err.textContent = msg(e); }
        } }),
        ult && ult.situacao === 'REPROVADO' && tentativa === ult.tentativa ? el('button', { class: 'btn ghost', type: 'button', text: 'Lançar como nova tentativa', onclick: (e) => { tentativa = ult.tentativa + 1; pintaTent(); e.target.remove(); } }) : null,
        el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
  }

  async function recarregar() {
    [lista, provas, avals] = await Promise.all([db.inscricoes(t.id), db.provas([t.id]), db.avaliacoes([t.id])]);
    desenharTools(); desenharResumo(); desenharTabela();
  }
  await recarregar();
  return { box, resumo, recarregar };
}

/* Formulário de um critério prático (checklist ou repetição), com a nota ao vivo pelo calcPratica.
 * Usado na aula (painelAula → avaliar, que salva) e na prévia do aluno (que não salva). */
function formPratica(cr, registro = {}, { onChange } = {}) {
  const reg = JSON.parse(JSON.stringify(registro || {}));
  const cfg = cr.config || {};
  const viva = el('div', { class: 'nota-viva' }), corpo = el('div', { class: 'stack' });
  const resultado = () => calcPratica(cr, reg);
  const pintar = () => {
    const r = resultado(); viva.textContent = '';
    viva.append(...[el('b', { text: fmtNota(r.nota) }), el('span', { class: 'pill ' + SIT_PILL[r.situacao], text: SIT_TXT[r.situacao] }), r.elim ? el('span', { class: 'small', style: { color: 'var(--bad)' }, text: 'Item eliminatório não cumprido' }) : null, el('span', { class: 'small muted', text: `mínimo ${fmtNota(cr.nota_minima)}` })].filter(Boolean));
    if (onChange) onChange(r);
  };
  if (cr.tipo === 'repeticao') {
    reg.grade = reg.grade || [];
    const res = cfg.resultados || [], itens = Number(cfg.itens) || 0, ch = Number(cfg.chances) || 1;
    const tbody = el('tbody');
    for (let k = 0; k < itens; k++) {
      reg.grade[k] = reg.grade[k] || [];
      tbody.append(el('tr', {}, el('td', { text: `${cfg.rotuloItem || 'Item'} ${k + 1}` }), Array.from({ length: ch }, (_, j) => {
        const s = el('select', { 'aria-label': `${cfg.rotuloItem || 'Item'} ${k + 1}, chance ${j + 1}`, onchange: (e) => { reg.grade[k][j] = e.target.value === '' ? null : Number(e.target.value); pintar(); } }, opt('', '—'), res.map((r, ri) => opt(String(ri), `${r.rotulo} (${r.pct}%)`, reg.grade[k][j] === ri)));
        return el('td', {}, s);
      })));
    }
    corpo.append(el('p', { class: 'small muted', text: `Vale o melhor resultado de cada ${(cfg.rotuloItem || 'item').toLowerCase()}, com desconto de ${cfg.desconto || 0}% por chance extra usada.` }),
      el('div', { class: 'grade' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: '' }), Array.from({ length: ch }, (_, j) => el('th', { text: `${j + 1}ª chance` })))), tbody)));
  } else {
    reg.marcados = reg.marcados || [];
    corpo.append(el('div', { class: 'stack', style: { gap: '8px' } }, (cfg.criterios || []).map((it, k) => el('label', { class: 'check' },
      el('input', { type: 'checkbox', checked: reg.marcados[k] ? 'checked' : null, onchange: (e) => { reg.marcados[k] = e.target.checked; pintar(); } }),
      el('span', {}, it.rotulo, el('span', { class: 'small muted', text: ` · ${it.pontos} pt${it.pontos > 1 ? 's' : ''}` }), it.elim ? el('span', { class: 'pill p-bad', style: { marginLeft: '6px' }, text: 'eliminatório' }) : null)))));
  }
  pintar();
  return { corpo, viva, elemento: el('div', { class: 'stack' }, corpo, viva), resultado, registro: reg };
}

/* ============================================================ prévia do aluno
 * Percorre a jornada do aluno com as telas reais da página do aluno (inscricao.html?previa=…)
 * dentro de um iframe. Nada é salvo: a página em modo prévia usa dados simulados em memória. */
const ETAPAS_PREVIA = [
  ['anuncio', 'Anúncio no Discord', 'Como a turma aparece no canal, com o modelo de anúncio da área.'],
  ['inscricao', 'Inscrição', 'O formulário do link de inscrição. O envio é simulado e mostra a tela de presença confirmada.'],
  ['espera', 'Aguardando presença', 'O aluno abriu o link na hora da aula e espera o instrutor confirmar a presença.'],
  ['presenca', 'Presença confirmada', 'Presença marcada, conteúdo ainda fechado.'],
  ['material', 'Material liberado', 'O material que o aluno recebe na aula: só os tópicos visíveis, na mesma ordem.'],
  ['prova', 'Avaliação teórica', 'A prova como o aluno recebe: questões ativas, embaralhadas. O envio é corrigido aqui e não grava nada.'],
  ['resultado', 'Resultado', 'O que o aluno vê depois de enviar. Abaixo, só na prévia, a conferência das respostas.'],
  ['pratica', 'Avaliação prática', 'Visão do avaliador: o formulário de cada critério ativo, com a nota ao vivo. Sem botão Salvar.'],
];
const podeVerConteudo = (areaId) => temPerm('conteudo.ver', areaId) || temPerm('cursos.editar', areaId);
const linkPrevia = (cursoId, extra = {}) => '#/previa/' + cursoId + (Object.keys(extra).length ? '?' + new URLSearchParams(extra) : '');

async function telaPrevia(app, id, q) {
  const c = S.cursos.find(x => x.id === id);
  if (!c) { app.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Curso não encontrado' }), el('a', { href: '#/cursos', text: 'Voltar' }))); return; }
  if (!podeVerConteudo(c.area_id)) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem acesso' }), el('span', { text: 'A prévia do aluno é para quem vê o material e as avaliações deste curso.' }))); return; }
  const turmaId = q.get('turma') || '';
  const d = await db.previaCurso(c.id, turmaId || null);
  if (!d || d.erro) { app.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Prévia indisponível' }), el('span', { text: 'Não foi possível ler o conteúdo deste curso.' }))); return; }
  let etapa = ETAPAS_PREVIA.some(([k]) => k === q.get('etapa')) ? q.get('etapa') : 'inscricao';
  let cenario = q.get('cenario') || 'aprovado', disp = q.get('disp') === 'celular' ? 'celular' : 'pc', pronto = false;

  app.append(el('div', { class: 'head' },
    el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: `${area(c.area_id).nome} · prévia do aluno` }), el('h1', {}, el('span', { class: 'dotc', style: { '--c': c.cor } }), c.nome)),
    el('div', { class: 'row' }, d.turma ? el('a', { class: 'btn ghost sm', href: '#/turma/' + d.turma.id, text: 'Voltar à turma' }) : null, el('a', { class: 'btn ghost sm', href: `#/curso/${c.id}`, text: 'Conteúdo do curso' }))));
  app.append(el('p', { class: 'small muted', style: { marginTop: '-6px', marginBottom: '14px' }, text: d.turma ? `Com os dados reais da turma de ${fmtData(new Date(d.turma.inicio))} às ${fmtHora(new Date(d.turma.inicio))}. Nada é salvo nem enviado.` : 'Com uma turma de exemplo (amanhã às 20:00, você como instrutor). Nada é salvo nem enviado.' }));

  // etapas
  const lista = el('ol', { class: 'previa-etapas' });
  const botoes = ETAPAS_PREVIA.map(([k, t], n) => { const b = el('button', { type: 'button', 'data-e': k, onclick: () => ir(k) }, el('i', { text: String(n + 1) }), el('span', { text: t })); lista.append(el('li', {}, b)); return b; });

  // moldura com a página do aluno
  const src = new URL('inscricao.html?' + new URLSearchParams({ previa: c.id, ...(d.turma ? { turma: d.turma.id } : {}), etapa: ETAPAS_PREVIA.some(([k]) => k === etapa) && !['anuncio', 'pratica'].includes(etapa) ? etapa : 'inscricao', cenario }), location.href.split('#')[0]).href;
  const frame = el('iframe', { src, title: 'Página do aluno em modo prévia', class: 'previa-frame' });
  const moldura = el('div', { class: 'previa-moldura' }, frame);
  const painelProprio = el('div', { class: 'previa-propria', hidden: true });
  const desc = el('p', { class: 'small muted previa-desc' });
  const extraBar = el('div', { class: 'row previa-extra' });
  const seg = (val, txt) => el('button', { type: 'button', 'aria-pressed': String(disp === val), onclick: (e) => { disp = val; seg_.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); moldura.classList.toggle('celular', disp === 'celular'); guardarUrl(); } }, txt);
  const seg_ = el('div', { class: 'seg', role: 'group', 'aria-label': 'Tamanho da tela' }, seg('pc', '🖥 Computador'), seg('celular', '📱 Celular'));
  moldura.classList.toggle('celular', disp === 'celular');
  const centro = el('div', { class: 'previa-centro' }, el('div', { class: 'row previa-barra' }, seg_, extraBar), desc, moldura, painelProprio);

  app.append(el('div', { class: 'previa' },
    el('nav', { class: 'previa-lado', 'aria-label': 'Etapas da jornada do aluno' }, el('span', { class: 'eyebrow', text: 'Jornada do aluno' }), lista),
    centro,
    el('aside', { class: 'previa-rev' }, revisaoCurso(c, d))));

  function guardarUrl() { history.replaceState(null, '', '#/previa/' + c.id + '?' + new URLSearchParams({ ...(d.turma ? { turma: d.turma.id } : {}), etapa, ...(etapa === 'resultado' ? { cenario } : {}), ...(disp === 'celular' ? { disp } : {}) })); }
  function enviar() { if (pronto && frame.contentWindow && !['anuncio', 'pratica'].includes(etapa)) frame.contentWindow.postMessage({ tipo: 'previa', etapa, cenario }, location.origin); }
  function pintar() {
    botoes.forEach(b => b.setAttribute('aria-current', String(b.dataset.e === etapa)));
    const info = ETAPAS_PREVIA.find(([k]) => k === etapa);
    desc.textContent = info[2];
    extraBar.textContent = '';
    const proprio = etapa === 'anuncio' || etapa === 'pratica';
    moldura.hidden = proprio; painelProprio.hidden = !proprio; seg_.hidden = proprio;
    if (etapa === 'material') { const oc = d.todos.materiais.length - d.materiais.length; desc.textContent += oc ? ` ${oc} tópico${oc > 1 ? 's ocultos não aparecem' : ' oculto não aparece'} para o aluno.` : ''; }
    if (etapa === 'prova' && !d.questoes.length) desc.textContent = 'Este curso não tem questões ativas: o aluno não consegue fazer a avaliação teórica.';
    if (etapa === 'resultado') {
      const sel = el('select', { 'aria-label': 'Cenário do resultado', onchange: () => { cenario = sel.value; guardarUrl(); enviar(); } },
        [['aprovado', 'Aprovado'], ['reprovado', 'Reprovado'], ['nova', 'Nova tentativa liberada'], ...(cenario === 'enviada' ? [['enviada', 'A prova que enviei na prévia']] : [])].map(([v, t]) => opt(v, t, v === cenario)));
      extraBar.append(el('label', { class: 'f previa-cen' }, 'Cenário', sel));
      if (!c.mostrar_nota) desc.textContent += ' Este curso não mostra a nota: o aluno vê só "Avaliação enviada".';
    }
    if (etapa === 'anuncio') desenharAnuncio();
    if (etapa === 'pratica') desenharPratica();
  }
  function ir(k, cen) { etapa = k; if (cen) cenario = cen; guardarUrl(); pintar(); enviar(); }

  function desenharAnuncio() {
    painelProprio.textContent = '';
    if (!d.modelo) { painelProprio.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem modelo de anúncio' }), el('span', { text: 'Crie um modelo em Anúncios do Discord.' }))); return; }
    const ini = d.turma ? new Date(d.turma.inicio) : (() => { const x = new Date(); x.setDate(x.getDate() + 1); x.setHours(20, 0, 0, 0); return x; })();
    const fim = d.turma ? new Date(d.turma.fim) : new Date(ini.getTime() + (Number(c.duracao_min) || 60) * 60000);
    const vars = { curso: c.nome, area: area(c.area_id).nome, descricao: c.descricao, inicio: ini.toISOString(), fim: fim.toISOString(), instrutor: d.turma ? d.turma.instrutor : nomeP(S.eu.id), auxiliar: d.turma && d.turma.auxiliar_id ? nomeP(d.turma.auxiliar_id) : '', local: d.turma ? d.turma.local : '', vagas: d.turma ? d.turma.vagas : c.vagas_padrao, link: d.turma ? linkInscricao(d.turma) : new URL('inscricao.html?t=…', location.href.split('#')[0]).href, cargo_id: null };
    const prev = el('div', { class: 'dc-corpo' }); prev.innerHTML = renderDiscord(d.turma && d.turma.anuncio ? d.turma.anuncio : preencher(d.modelo.conteudo, vars), { cargo: area(c.area_id).nome });
    painelProprio.append(el('div', { class: 'panel stack' }, el('span', { class: 'eyebrow', text: d.turma && d.turma.anuncio ? 'Texto salvo nesta turma' : `Modelo: ${d.modelo.nome}` }),
      el('div', { class: 'dc' }, el('div', { class: 'dc-autor' }, el('div', { class: 'dc-av' }, el('img', { src: 'img/brasao-96.png', alt: '' })),
        el('div', { class: 'dc-corpo', style: { margin: 0 } }, el('div', { class: 'dc-nome' }, 'Plataforma BPE', el('span', { class: 'bot', text: 'APP' }), el('small', { text: `Hoje às ${fmtHora(new Date())}` })), prev)))));
  }
  function desenharPratica() {
    painelProprio.textContent = '';
    if (!d.criterios.length) { painelProprio.append(el('div', { class: 'note n-info' }, el('b', { text: 'Sem avaliação prática' }), el('span', { text: 'Nenhum critério ativo: o curso não exige avaliação prática.' }))); return; }
    painelProprio.append(el('div', { class: 'note n-info' }, el('b', { text: 'Visão de quem avalia' }), el('span', { text: 'Marque como se estivesse avaliando um aluno: a nota e a situação mudam na hora. Nada é salvo.' })));
    d.criterios.forEach(cr => {
      const f = formPratica(cr, {});
      painelProprio.append(el('section', { class: 'panel stack' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: `Critério ${cr.ordem} · ${cr.tipo === 'repeticao' ? 'repetição' : 'checklist'}` }), el('h2', { text: cr.nome })),
        cr.instrucoes ? el('div', { class: 'note n-info' }, el('b', { text: 'Instruções' }), el('span', { text: cr.instrucoes })) : null, f.corpo, f.viva));
    });
  }

  const ouvir = (e) => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
    const m = e.data || {};
    if (m.tipo === 'previa-pronta') { pronto = true; enviar(); }
    if (m.tipo === 'previa-etapa' && ETAPAS_PREVIA.some(([k]) => k === m.etapa)) { etapa = m.etapa; if (m.cenario) cenario = m.cenario; guardarUrl(); pintar(); }
  };
  window.addEventListener('message', ouvir);
  app._limpar = () => window.removeEventListener('message', ouvir);
  pintar();
}

/* Revisão do curso: avisos automáticos para conferir conteúdo antes da primeira turma. */
function revisaoCurso(c, d) {
  const av = []; // [nível, texto, aba]
  const ir = (aba) => `#/curso/${c.id}?aba=${aba}`;
  const T = d.todos;
  const ocultos = T.materiais.filter(m => !m.ativo).length, vazios = d.materiais.filter(m => !String(m.conteudo || '').trim());
  if (!d.materiais.length) av.push(['erro', 'Nenhum tópico visível: o aluno não recebe material.', 'material']);
  vazios.forEach(m => av.push(['aviso', `Tópico "${semMarcas(m.titulo)}" está vazio.`, 'material']));
  d.materiais.forEach(m => { const f = el('div'); f.append(renderConteudo(m.conteudo)); const n = [...f.querySelectorAll('.note b')].filter(b => /endereço inválido/.test(b.textContent)).length; if (n) av.push(['erro', `"${semMarcas(m.titulo)}": ${n} imagem/vídeo com endereço inválido.`, 'material']); });
  const qs = d.questoes;
  if (!qs.length) av.push(['erro', 'Nenhuma questão ativa: a avaliação teórica fica bloqueada para o aluno.', 'questoes']);
  else if (qs.length < 10) av.push(['aviso', `Só ${qs.length} questão(ões) ativa(s). Cada erro pesa ${fmtNota(10 / qs.length)} ponto(s) na nota.`, 'questoes']);
  const vistas = new Map();
  qs.forEach(q => {
    const ops = (q.opcoes || []).map(o => String(o).trim()), rot = `Questão ${q.ordem}`;
    if (ops.some(o => !o)) av.push(['erro', `${rot}: tem alternativa vazia.`, 'questoes']);
    if (new Set(ops.filter(Boolean).map(o => o.toLowerCase())).size < ops.filter(Boolean).length) av.push(['erro', `${rot}: tem alternativas repetidas.`, 'questoes']);
    if (!(q.correta >= 0 && q.correta < ops.length)) av.push(['erro', `${rot}: a alternativa correta não está marcada.`, 'questoes']);
    const k = String(q.pergunta || '').trim().toLowerCase(); if (vistas.has(k)) av.push(['aviso', `${rot}: mesma pergunta da questão ${vistas.get(k)}.`, 'questoes']); else vistas.set(k, q.ordem);
  });
  d.criterios.forEach(cr => {
    const cfg = cr.config || {}, rot = `Critério "${cr.nome}"`;
    if (cr.tipo === 'repeticao') {
      if (!(Number(cfg.itens) > 0)) av.push(['erro', `${rot}: sem itens para avaliar.`, 'pratica']);
      if (!(cfg.resultados || []).length) av.push(['erro', `${rot}: sem resultados possíveis.`, 'pratica']);
      else if (!(cfg.resultados || []).some(r => Number(r.pct) > 0)) av.push(['erro', `${rot}: nenhum resultado vale pontos, a nota será sempre 0.`, 'pratica']);
    } else {
      const its = cfg.criterios || [];
      if (!its.length) av.push(['erro', `${rot}: sem itens no checklist.`, 'pratica']);
      else if (!its.some(i => Number(i.pontos) > 0)) av.push(['erro', `${rot}: nenhum item soma pontos, a nota será sempre 0.`, 'pratica']);
    }
  });
  const ok = !av.length;
  const ICO_N = { erro: ['n-bad', 'Erro'], aviso: ['n-warn', 'Aviso'] };
  return el('div', { class: 'panel stack' },
    el('h2', { text: 'Revisão do curso' }),
    el('ul', { class: 'previa-fatos' },
      el('li', {}, el('b', { text: String(d.materiais.length) }), ` tópico(s) visível(is)${ocultos ? ` · ${ocultos} oculto(s)` : ''}`),
      el('li', {}, el('b', { text: String(qs.length) }), ` questão(ões) ativa(s)${T.questoes.length > qs.length ? ` · ${T.questoes.length - qs.length} inativa(s)` : ''}`),
      el('li', {}, el('b', { text: String(d.criterios.length) }), ` critério(s) prático(s) ativo(s)${T.criterios.length > d.criterios.length ? ` · ${T.criterios.length - d.criterios.length} desativado(s)` : ''}`),
      el('li', {}, `Nota mínima `, el('b', { text: fmtNota(c.nota_minima ?? 7) }), c.mostrar_nota ? ' · o aluno vê a própria nota' : ' · o aluno não verá a nota')),
    ok ? el('div', { class: 'note n-ok' }, el('b', { text: 'Nada a corrigir' }), el('span', { text: 'Nenhum problema encontrado automaticamente. Leia o material e as questões com calma mesmo assim.' }))
      : el('div', { class: 'stack', style: { gap: '8px' } }, av.map(([n, t, aba]) => el('a', { class: 'note ' + ICO_N[n][0] + ' previa-av', href: ir(aba) }, el('b', { text: ICO_N[n][1] }), el('span', { text: t })))),
    editaCurso(c) ? el('p', { class: 'small muted', text: 'Clique em um aviso para abrir o item no editor.' }) : null);
}

/* ----------------------------------------------- barra do editor de material */
const PREFIXOS_MAT = /^(ALERTA|ATEN[ÇC][ÃA]O|DICA|R[ÁA]DIO|C[ÓO]DIGO|TABELA|FONTE|IMAGEM|V[ÍI]DEO)\s*:\s*|^##\s+|^-\s+/i;
function prefixarLinhas(ta, pre) {
  const v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
  const ini = v.lastIndexOf('\n', s - 1) + 1, fim = v.indexOf('\n', e) < 0 ? v.length : v.indexOf('\n', e);
  const bloco = v.slice(ini, fim).split('\n').map(l => { const limpo = l.replace(PREFIXOS_MAT, ''); return l.trim() && l.startsWith(pre) ? limpo : pre + limpo; }).join('\n');
  ta.value = v.slice(0, ini) + bloco + v.slice(fim); ta.focus(); ta.setSelectionRange(ini + bloco.length, ini + bloco.length); ta.dispatchEvent(new Event('input', { bubbles: true }));
}
function inserirLinha(ta, linha) {
  const v = ta.value, s = ta.selectionEnd, ini = v.lastIndexOf('\n', s - 1) + 1, fim = v.indexOf('\n', s) < 0 ? v.length : v.indexOf('\n', s);
  const atual = v.slice(ini, fim).trim();
  const antes = atual ? v.slice(0, fim) + '\n' : v.slice(0, ini), depois = atual ? v.slice(fim) : v.slice(fim);
  ta.value = antes + linha + depois; const pos = antes.length + linha.length; ta.focus(); ta.setSelectionRange(pos, pos); ta.dispatchEvent(new Event('input', { bubbles: true }));
}
function barraMaterial(ta, cursoId) {
  const estado = el('span', { class: 'subindo' });
  const arquivo = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true, multiple: true });
  const subir = async (files) => {
    for (const f of files) {
      if (!/^image\//.test(f.type)) continue;
      estado.textContent = 'Enviando imagem…';
      try { const url = await db.enviarImagem(cursoId, f); inserirLinha(ta, `IMAGEM: ${url} | ${(f.name || '').replace(/\.[a-z0-9]+$/i, '').replace(/^image$/i, '') || 'legenda'}`); estado.textContent = ''; toast('Imagem incluída'); }
      catch (e) { estado.textContent = ''; toast(msg(e)); }
    }
  };
  arquivo.addEventListener('change', () => { subir([...arquivo.files]); arquivo.value = ''; });
  ta.addEventListener('paste', (e) => { const fs = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type)); if (fs.length) { e.preventDefault(); subir(fs); } });
  ta.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.items || [])].some(i => i.kind === 'file')) e.preventDefault(); });
  ta.addEventListener('drop', (e) => { const fs = [...(e.dataTransfer?.files || [])].filter(f => /^image\//.test(f.type)); if (fs.length) { e.preventDefault(); subir(fs); } });
  const urlIn = el('input', { type: 'url', placeholder: 'Cole o link do YouTube (ou de um vídeo .mp4)' }), legIn = el('input', { type: 'text', placeholder: 'Legenda (opcional)', style: { maxWidth: '220px' } });
  const formVideo = el('div', { class: 'mini-form', hidden: true }, urlIn, legIn,
    el('button', { class: 'btn sm', type: 'button', text: 'Inserir vídeo', onclick: () => { const u = urlIn.value.trim(); if (!/^https?:\/\//i.test(u)) return toast('Cole um link que comece com https://'); inserirLinha(ta, `VÍDEO: ${u}${legIn.value.trim() ? ' | ' + legIn.value.trim() : ''}`); urlIn.value = legIn.value = ''; formVideo.hidden = true; } }),
    el('button', { class: 'btn ghost sm', type: 'button', text: 'Cancelar', onclick: () => { formVideo.hidden = true; } }));
  const b = (t, d, fn, cls) => el('button', { type: 'button', class: cls || null, title: d, 'aria-label': d, text: t, onclick: fn });
  const sep = () => el('span', { class: 'sep' });
  const barra = el('div', { class: 'tools-mat', role: 'toolbar', 'aria-label': 'Formatação do material' },
    b('B', 'Negrito', () => aplicar(ta, { w: ['**', '**'] })), b('10-80', 'Destaque de código', () => aplicar(ta, { w: ['`', '`'] })), b('⌨ Tecla', 'Tecla (ex.: SHIFT)', () => aplicar(ta, { w: ['[[', ']]'] })),
    sep(), b('Subtítulo', 'Subtítulo', () => prefixarLinhas(ta, '## ')), b('• Lista', 'Item de lista', () => prefixarLinhas(ta, '- ')),
    sep(), b('Alerta', 'Caixa vermelha (ALERTA: Título | texto)', () => prefixarLinhas(ta, 'ALERTA: '), 't-alerta'), b('Atenção', 'Caixa amarela', () => prefixarLinhas(ta, 'ATENÇÃO: '), 't-atencao'), b('Dica', 'Caixa azul', () => prefixarLinhas(ta, 'DICA: '), 't-dica'),
    b('📻 Rádio', 'Exemplo de modulação', () => prefixarLinhas(ta, 'RÁDIO: ')),
    sep(), b('Código 10', 'Linha da tabela de códigos', () => inserirLinha(ta, 'CÓDIGO: 10-00 = significado')), b('Tabela', 'Linha de tabela com duas colunas', () => inserirLinha(ta, 'TABELA: esquerda = direita')), b('Fonte', 'Nota no rodapé', () => prefixarLinhas(ta, 'FONTE: ')),
    sep(), b('🖼 Imagem', 'Enviar imagem do computador (também dá para colar com Ctrl+V ou arrastar)', () => arquivo.click()), b('▶ Vídeo', 'Vídeo do YouTube', () => { formVideo.hidden = !formVideo.hidden; if (!formVideo.hidden) urlIn.focus(); }),
    arquivo, estado);
  return el('div', { class: 'stack', style: { gap: '6px' } }, barra, formVideo);
}

/* --------------------------------------------------------- histórico */
const TIPO_V = { CURSO: 'Dados do curso', MATERIAL: 'Tópico do material', QUESTAO: 'Questão', CRITERIO: 'Critério prático' };
const ACAO_V = { CRIOU: ['p-ok', 'Criou'], ALTEROU: ['p-info', 'Alterou'], EXCLUIU: ['p-bad', 'Excluiu'] };
const tituloV = (v) => { const x = v.depois || v.antes || {}; return semMarcas(x.titulo || x.pergunta || x.nome || '—'); };
function textoV(tipo, x) {
  if (!x) return '(não existia)';
  if (tipo === 'MATERIAL') return `${x.titulo}\n${x.ativo ? '' : '[oculto]\n'}\n${x.conteudo}`;
  if (tipo === 'QUESTAO') return `${x.topico ? '[' + x.topico + ']\n' : ''}${x.pergunta}\n\n${(x.opcoes || []).map((o, k) => `${k === x.correta ? '✓' : '·'} ${o}`).join('\n')}${x.ativa ? '' : '\n\n[inativa]'}`;
  if (tipo === 'CRITERIO') return `${x.nome} · ${x.tipo} · mínimo ${x.nota_minima}${x.ativo ? '' : ' · desativado'}\n${x.instrucoes || ''}\n\n${JSON.stringify(x.config, null, 1)}`;
  return `Nome: ${x.nome}\nSigla: ${x.sigla}\nNota mínima: ${x.nota_minima}\nAluno vê a nota: ${x.mostrar_nota ? 'sim' : 'não'}\nDuração: ${x.duracao_min} min · Vagas: ${x.vagas_padrao}\nAtivo: ${x.ativo ? 'sim' : 'não'}\n\n${x.descricao}`;
}
async function restaurarV(v) {
  const x = { ...v.antes }; delete x.atualizado_em; delete x.criado_em;
  if (v.tipo === 'MATERIAL') await db.salvarMaterial(x);
  else if (v.tipo === 'QUESTAO') await db.salvarQuestao(x);
  else if (v.tipo === 'CRITERIO') await db.salvarCriterio(x);
  else { const { id, area_id, nome, sigla, descricao, duracao_min, vagas_padrao, cor, ativo, nota_minima, mostrar_nota } = x; await db.salvarCurso({ id, area_id, nome, sigla, descricao, duracao_min, vagas_padrao, cor, ativo, nota_minima, mostrar_nota }); S.cursos = await db.cursos(); }
}
async function desfazerCriacao(v) {
  if (v.tipo === 'MATERIAL') await db.excluirMaterial(v.item_id); else if (v.tipo === 'QUESTAO') await db.excluirQuestao(v.item_id); else if (v.tipo === 'CRITERIO') await db.excluirCriterio(v.item_id);
}
async function abaHistorico(app, c) {
  const vs = await db.versoes(c.id);
  app.append(el('p', { class: 'small muted', style: { marginBottom: '12px' }, text: 'Cada alteração no material, nas questões, nos critérios e nos dados do curso fica registrada aqui. Restaurar também entra no histórico, então dá para desfazer.' }));
  if (!vs.length) { app.append(el('div', { class: 'empty panel', text: 'Nenhuma alteração registrada ainda.' })); return; }
  app.append(el('div', { class: 'hist' }, vs.map(v => {
    const [cls, txt] = ACAO_V[v.acao];
    const acoes = el('div', { class: 'row', style: { gap: '6px' } },
      el('button', { class: 'btn ghost sm', type: 'button', text: 'Ver', onclick: () => verVersao(v) }),
      v.acao !== 'CRIOU' ? el('button', { class: 'btn ghost sm', type: 'button', text: v.acao === 'EXCLUIU' ? 'Restaurar' : 'Voltar a como estava', onclick: (e) => confirmar(e.target.closest('.hist-item'), v.acao === 'EXCLUIU' ? 'Restaurar o item excluído?' : 'Voltar este item para como estava antes desta alteração?', 'Sim', async () => { await restaurarV(v); toast('Restaurado'); rotear(); }) }) : null,
      v.acao === 'CRIOU' && v.tipo !== 'CURSO' ? el('button', { class: 'btn ghost sm', type: 'button', text: 'Desfazer', onclick: (e) => confirmar(e.target.closest('.hist-item'), 'Excluir o item criado nesta alteração?', 'Sim, excluir', async () => { await desfazerCriacao(v); toast('Desfeito'); rotear(); }) }) : null);
    return el('div', { class: 'hist-item' }, el('time', { text: new Date(v.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) }),
      el('div', { class: 't' }, el('b', { text: tituloV(v) }), el('span', {}, el('span', { class: 'pill ' + cls, text: txt, style: { marginRight: '6px' } }), `${TIPO_V[v.tipo]} · por ${v.autor_id ? nomeP(v.autor_id) : 'sistema'}`)), acoes);
  })));
}
function verVersao(v) {
  abrirSheet(el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: `${TIPO_V[v.tipo]} · ${ACAO_V[v.acao][1]}` }), el('h2', { text: tituloV(v) }),
    el('span', { class: 'small muted', text: `${new Date(v.quando).toLocaleString('pt-BR')} · ${v.autor_id ? nomeP(v.autor_id) : 'sistema'}` })),
    el('div', { class: 'comparar' }, el('div', { class: 'antes stack', style: { gap: '6px' } }, el('span', { class: 'eyebrow', text: 'Antes' }), el('pre', { text: textoV(v.tipo, v.antes) })),
      el('div', { class: 'depois stack', style: { gap: '6px' } }, el('span', { class: 'eyebrow', text: 'Depois' }), el('pre', { text: textoV(v.tipo, v.depois) }))),
    el('div', { class: 'row' }, el('button', { class: 'btn ghost', type: 'button', text: 'Fechar', onclick: fecharSheet })));
  $('#sheet-in').classList.add('largo');
}

/* --------------------------------------------------------- duplicar */
function duplicarCurso(c) {
  const areas = S.areas.filter(a => criaCurso(a.id));
  const nome = el('input', { type: 'text', maxlength: '80', value: `${c.nome} (cópia)` }), sigla = el('input', { type: 'text', maxlength: '10', value: c.sigla });
  const ar = el('select', {}, areas.map(a => opt(a.id, a.nome, a.id === c.area_id)));
  const err = el('div', { class: 'err' });
  abrirSheet(el('h2', { text: 'Duplicar curso' }), el('p', { class: 'small muted', text: `Cria um curso novo com todo o material, as questões e os critérios práticos de "${c.nome}". As turmas e os resultados não são copiados. O curso novo fica com ${coord() ? 'as mesmas unidades do original' : 'a sua unidade'}; dá para mudar depois em "Dados do curso".` }),
    el('div', { class: 'grid2' }, campo('Nome do novo curso', nome), campo('Sigla', sigla)), campo('Área', ar), err,
    el('div', { class: 'row' }, el('button', { class: 'btn acc', type: 'button', text: 'Duplicar', onclick: async (e) => {
      err.textContent = ''; e.target.disabled = true;
      try { const id = await db.duplicarCurso(c.id, ar.value, nome.value.trim(), sigla.value.trim()); [S.cursos, S.cursoUnidades] = await Promise.all([db.cursos(), db.cursoUnidades()]); fecharSheet(); toast('Curso duplicado'); location.hash = '#/curso/' + id; }
      catch (x) { err.textContent = msg(x); e.target.disabled = false; }
    } }), el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
}

/* --------------------------------------------------- importar do Word */
let mammothPronto = null;
const carregarMammoth = () => (mammothPronto = mammothPronto || new Promise((ok, falha) => {
  if (window.mammoth) return ok(window.mammoth);
  const s = el('script', { src: 'js/vendor/mammoth.browser.min.js' }); s.onload = () => ok(window.mammoth); s.onerror = () => { mammothPronto = null; falha(new Error('Não foi possível carregar o leitor de Word.')); }; document.head.append(s);
}));
/** HTML do Word → tópicos no formato do material. Títulos 1 e 2 viram tópicos; título 3 em diante vira subtítulo. */
function htmlParaTopicos(html, nomeArquivo) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const topicos = []; let atual = null;
  const novo = (titulo) => { atual = { titulo: titulo.trim().slice(0, 120), linhas: [] }; topicos.push(atual); };
  const linha = (t) => { if (!atual) novo(''); atual.linhas.push(t); };
  const inl = (n) => [...n.childNodes].map(x => x.nodeType === 3 ? x.textContent : x.nodeName === 'STRONG' || x.nodeName === 'B' ? (x.textContent.trim() ? `**${x.textContent.trim()}** ` : '') : x.nodeName === 'IMG' ? '' : x.nodeName === 'A' ? `${x.textContent}${x.getAttribute('href') && !x.textContent.includes(x.getAttribute('href')) ? ' (' + x.getAttribute('href') + ')' : ''}` : x.nodeName === 'BR' ? ' ' : inl(x)).join('').replace(/\s+/g, ' ').replace(/\*\* ([.,;:!?])/g, '**$1').trim();
  const imgs = (n) => [...n.querySelectorAll('img')].forEach(i => i.getAttribute('src') && linha(`IMAGEM: ${i.getAttribute('src')}${i.getAttribute('alt') ? ' | ' + i.getAttribute('alt') : ''}`));
  const lista = (ul) => [...ul.children].forEach(li => { const sub = [...li.children].filter(x => /^(UL|OL)$/.test(x.nodeName)); const clone = li.cloneNode(true); clone.querySelectorAll('ul,ol').forEach(x => x.remove()); const t = inl(clone); if (t) linha('- ' + t); imgs(clone); sub.forEach(lista); });
  [...doc.body.children].forEach(n => {
    const tag = n.nodeName;
    if (/^H[12]$/.test(tag)) { if (n.textContent.trim()) novo(n.textContent); return; }
    if (/^H[3-6]$/.test(tag)) { if (n.textContent.trim()) linha('## ' + n.textContent.trim()); return; }
    if (tag === 'UL' || tag === 'OL') { lista(n); return; }
    if (tag === 'TABLE') { [...n.querySelectorAll('tr')].forEach(tr => { const c = [...tr.children].map(td => inl(td)); if (c.some(Boolean)) linha(`TABELA: ${c[0] || ''} = ${c.slice(1).join(' · ')}`); }); return; }
    const t = inl(n); if (t) linha(t); imgs(n);
  });
  topicos.forEach(tp => {
    if (!tp.titulo) { const p = tp.linhas[0]; if (p && p.length <= 80 && !/^[-A-ZÁ#]+:/.test(p) && !p.startsWith('- ')) { tp.titulo = p.replace(/\*\*/g, ''); tp.linhas.shift(); } else tp.titulo = (nomeArquivo || 'Material importado').replace(/\.docx$/i, ''); }
  });
  return topicos.map(tp => ({ titulo: tp.titulo, conteudo: tp.linhas.join('\n') })).filter(tp => tp.titulo || tp.conteudo);
}
function importarWord(c, mats) {
  const arq = el('input', { type: 'file', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  const estado = el('p', { class: 'small muted', text: 'Escolha um arquivo .docx. Títulos do Word (Título 1 e 2) viram tópicos; listas, tabelas, negrito e imagens são mantidos.' });
  const area_ = el('div', { class: 'stack' }), err = el('div', { class: 'err' });
  arq.addEventListener('change', async () => {
    const f = arq.files[0]; if (!f) return; area_.textContent = ''; err.textContent = '';
    estado.textContent = 'Lendo o arquivo…';
    try {
      const m = await carregarMammoth(); let nImg = 0;
      const r = await m.convertToHtml({ arrayBuffer: await f.arrayBuffer() }, { convertImage: m.images.imgElement(async (im) => {
        const b64 = await im.read('base64'); const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        estado.textContent = `Enviando imagem ${++nImg}…`;
        try { return { src: await db.enviarImagem(c.id, new Blob([u8], { type: im.contentType })) }; } catch (_) { return { src: '' }; }
      }) });
      const tps = htmlParaTopicos(r.value, f.name);
      if (!tps.length) { estado.textContent = 'Não encontrei texto neste arquivo.'; return; }
      estado.textContent = `${tps.length} tópico(s) encontrado(s)${nImg ? ` · ${nImg} imagem(ns)` : ''}. Revise e ajuste antes de salvar.`;
      const itens = tps.map((tp, k) => {
        const usar = el('input', { type: 'checkbox', checked: 'checked' }), tit = el('input', { type: 'text', maxlength: '120', value: tp.titulo }), ta = el('textarea', { rows: '8' }); ta.value = tp.conteudo;
        area_.append(el('div', { class: 'imp-top' }, el('label', { class: 'check' }, usar, `Tópico ${k + 1}`), campo('Título', tit), ta));
        return { usar, tit, ta };
      });
      const modo = el('select', {}, opt('fim', mats.length ? `Adicionar depois dos ${mats.length} tópicos atuais` : 'Adicionar ao material'), mats.length ? opt('subst', 'Substituir o material atual (dá para recuperar pelo Histórico)') : null);
      area_.append(campo('Como salvar', modo), err, el('div', { class: 'row' }, el('button', { class: 'btn acc', type: 'button', text: 'Salvar no curso', onclick: async (e) => {
        e.target.disabled = true; err.textContent = '';
        try {
          const sel = itens.filter(i => i.usar.checked); if (!sel.length) throw new Error('Marque pelo menos um tópico.');
          let ordem = 1;
          if (modo.value === 'subst') { for (const m0 of mats) await db.excluirMaterial(m0.id); } else ordem = (mats.at(-1)?.ordem || 0) + 1;
          for (const i of sel) await db.salvarMaterial({ curso_id: c.id, ordem: ordem++, titulo: i.tit.value.trim() || 'Sem título', conteudo: i.ta.value, ativo: true });
          fecharSheet(); toast(`${sel.length} tópico(s) importado(s)`); rotear();
        } catch (x) { err.textContent = msg(x); e.target.disabled = false; }
      } }), el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
    } catch (x) { estado.textContent = ''; err.textContent = msg(x); area_.append(err); }
  });
  abrirSheet(el('h2', { text: 'Importar material do Word' }), estado, arq, area_);
  $('#sheet-in').classList.add('largo');
}

window.__htmlParaTopicos = htmlParaTopicos;
/* ===================================================== conteúdo do curso */
async function telaCurso(app, id, q) {
  const c = S.cursos.find(x => x.id === id);
  if (!c) { app.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Curso não encontrado' }), el('a', { href: '#/cursos', text: 'Voltar' }))); return; }
  const pode = editaCurso(c), aba = q.get('aba') || 'material';
  const [mats, qs, crs] = await Promise.all([db.materiais(c.id), db.questoes(c.id), db.criterios(c.id)]);
  const recarregar = () => rotear();
  app.append(el('div', { class: 'head' },
    el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: `${area(c.area_id).nome} · conteúdo do curso` }), el('h1', {}, el('span', { class: 'dotc', style: { '--c': c.cor } }), c.nome)),
    el('div', { class: 'row' }, pode ? el('button', { class: 'btn ghost sm', type: 'button', text: 'Dados do curso', onclick: () => editarCurso(c) }) : null,
      S.areas.some(a => criaCurso(a.id)) ? el('button', { class: 'btn ghost sm', type: 'button', text: 'Duplicar curso', onclick: () => duplicarCurso(c) }) : null,
      podeVerConteudo(c.area_id) ? el('a', { class: 'btn sm', href: linkPrevia(c.id), text: '👁 Prévia do aluno' }) : null,
      el('a', { class: 'btn ghost sm', href: '#/cursos', text: 'Cursos' }))));
  app.append(el('p', { class: 'small muted', style: { marginTop: '-6px', marginBottom: '14px' }, text: `Nota mínima ${fmtNota(c.nota_minima ?? 7)} · ${c.mostrar_nota ? 'o aluno vê a própria nota ao enviar' : 'o aluno não vê a nota (só a equipe)'}${pode ? '' : ` · somente leitura: ${porqueNaoEdito(c)}`}` }));
  app.append(el('div', { class: 'row', style: { gap: '8px', marginTop: '-8px', marginBottom: '14px' } }, el('span', { class: 'small muted', text: 'Unidades responsáveis:' }), pillsUnidades(unidadesDoCurso(c.id), 'nenhuma (só a Coordenação Geral edita)')));
  const ab = (k, t, n) => el('a', { href: `#/curso/${c.id}?aba=${k}`, 'aria-current': aba === k ? 'page' : 'false' }, t, el('span', { class: 'n', text: String(n) }));
  app.append(el('nav', { class: 'abas' }, ab('material', 'Material de estudo', mats.length), ab('questoes', 'Avaliação teórica', qs.length), ab('pratica', 'Avaliação prática', crs.length),
    pode ? el('a', { href: `#/curso/${c.id}?aba=historico`, 'aria-current': aba === 'historico' ? 'page' : 'false' }, 'Histórico') : null));
  if (aba === 'historico' && pode) return abaHistorico(app, c);

  if (aba === 'material') {
    app.append(el('div', { class: 'row', style: { marginBottom: '12px' } },
      pode ? el('button', { class: 'btn acc sm', type: 'button', text: '+ Novo tópico', onclick: () => editarMaterial({ curso_id: c.id, ordem: (mats.at(-1)?.ordem || 0) + 1, titulo: '', conteudo: '', ativo: true }, recarregar) }) : null,
      pode ? el('button', { class: 'btn ghost sm', type: 'button', text: 'Importar do Word', onclick: () => importarWord(c, mats) }) : null,
      mats.length && podeVerConteudo(c.area_id) ? el('a', { class: 'btn ghost sm', href: linkPrevia(c.id, { etapa: 'material' }), text: 'Ver como o aluno vê' }) : null));
    app.append(mats.length ? el('div', { class: 'lista-ed' }, mats.map(m => el('div', { class: 'item-ed' + (m.ativo ? '' : ' off') },
      el('span', { class: 'ord', text: String(m.ordem) }),
      el('div', { style: { minWidth: '0' } }, el('h3', { text: semMarcas(m.titulo) }), el('span', { class: 'small muted', text: `${m.conteudo.split(/\n/).filter(Boolean).length} linhas${m.ativo ? '' : ' · oculto'}` })),
      el('button', { class: 'btn ghost sm', type: 'button', text: pode ? 'Editar' : 'Ver', onclick: () => editarMaterial(m, recarregar, !pode) }))))
      : el('div', { class: 'empty panel', text: 'Nenhum tópico ainda.' }));
  }
  if (aba === 'questoes') {
    const ativas = qs.filter(x => x.ativa).length;
    app.append(el('div', { class: 'row', style: { marginBottom: '12px' } },
      pode ? el('button', { class: 'btn acc sm', type: 'button', text: '+ Nova questão', onclick: () => editarQuestao({ curso_id: c.id, ordem: (qs.at(-1)?.ordem || 0) + 1, topico: qs.at(-1)?.topico || '', pergunta: '', opcoes: ['', '', '', ''], correta: 0, ativa: true }, recarregar) }) : null,
      el('span', { class: 'small muted', text: `${ativas} questões ativas entram na prova. A ordem das questões e das alternativas é embaralhada para cada aluno.` })));
    app.append(qs.length ? el('div', { class: 'lista-ed' }, qs.map(x => el('div', { class: 'item-ed' + (x.ativa ? '' : ' off') },
      el('span', { class: 'ord', text: String(x.ordem) }),
      el('div', { style: { minWidth: '0' } }, el('span', { class: 'eyebrow', text: x.topico || 'Sem tópico' }), el('h3', { text: x.pergunta }),
        el('div', { class: 'alts' }, x.opcoes.map((o, k) => el('span', { class: k === x.correta ? 'ok' : '', text: `${k === x.correta ? '✓' : '·'} ${o}` })))),
      pode ? el('button', { class: 'btn ghost sm', type: 'button', text: 'Editar', onclick: () => editarQuestao(x, recarregar) }) : null)))
      : el('div', { class: 'empty panel', text: 'Nenhuma questão ainda. Sem questões, o curso não tem avaliação teórica.' }));
  }
  if (aba === 'pratica') {
    app.append(el('div', { class: 'row', style: { marginBottom: '12px' } },
      pode ? el('button', { class: 'btn acc sm', type: 'button', text: '+ Novo critério', onclick: () => editarCriterio({ curso_id: c.id, ordem: (crs.at(-1)?.ordem || 0) + 1, nome: '', tipo: 'checklist', nota_minima: 7, ativo: true, instrucoes: '', config: { criterios: [{ rotulo: '', pontos: 1, elim: false }] } }, recarregar) }) : null,
      el('span', { class: 'small muted', text: 'Critérios ativos aparecem na aula para o instrutor lançar a nota de cada aluno.' })));
    app.append(crs.length ? el('div', { class: 'lista-ed' }, crs.map(x => el('div', { class: 'item-ed' + (x.ativo ? '' : ' off') },
      el('span', { class: 'ord', text: String(x.ordem) }),
      el('div', {}, el('h3', { text: x.nome }), el('span', { class: 'small muted', text: `${x.tipo === 'repeticao' ? `Repetição · ${x.config.itens} ${String(x.config.rotuloItem || 'itens').toLowerCase()} × ${x.config.chances} chances` : `Checklist · ${(x.config.criterios || []).length} itens`} · mínimo ${fmtNota(x.nota_minima)}${x.ativo ? '' : ' · desativado'}` })),
      pode ? el('button', { class: 'btn ghost sm', type: 'button', text: 'Editar', onclick: () => editarCriterio(x, recarregar) }) : null)))
      : el('div', { class: 'empty panel', text: 'Nenhum critério. Sem critério ativo, o curso não exige avaliação prática.' }));
  }
}

function botoesSalvar(err, salvar, excluir) {
  return el('div', { class: 'row' }, el('button', { class: 'btn acc', type: 'button', text: 'Salvar', onclick: async (e) => { err.textContent = ''; e.target.disabled = true; try { await salvar(); } catch (x) { err.textContent = msg(x); } e.target.disabled = false; } }),
    el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet }),
    excluir ? el('button', { class: 'btn danger', type: 'button', text: 'Excluir', style: { marginLeft: 'auto' }, onclick: (e) => confirmar(e.target.closest('.sheet'), 'Excluir definitivamente?', 'Sim, excluir', excluir) }) : null);
}

function editarMaterial(m, depois, soLer) {
  const tit = el('input', { type: 'text', maxlength: '120', value: m.titulo }), ord = el('input', { type: 'number', min: '1', value: m.ordem });
  const ativo = el('input', { type: 'checkbox', checked: m.ativo ? 'checked' : null });
  const ta = el('textarea', { spellcheck: 'true' }); ta.value = m.conteudo || '';
  const prev = el('div', { class: 'ed-prev mat-sec' });
  const pinta = () => { prev.textContent = ''; prev.append(el('div', { class: 'mat-h' }, el('span', { class: 'mat-n', text: String(ord.value).padStart(2, '0') }), el('h2', { text: semMarcas(tit.value) || 'Título' })), renderConteudo(ta.value)); };
  ta.addEventListener('input', pinta); tit.addEventListener('input', pinta); pinta();
  const err = el('div', { class: 'err' });
  abrirSheet(el('h2', { text: soLer ? semMarcas(m.titulo) : m.id ? 'Editar tópico' : 'Novo tópico' }),
    soLer ? null : el('div', { class: 'grid3' }, campo('Título', tit), campo('Ordem', ord), el('label', { class: 'check', style: { alignSelf: 'end', paddingBottom: '10px' } }, ativo, 'Visível para o aluno')),
    soLer ? prev : el('div', { class: 'ed-mat' }, el('div', { class: 'stack', style: { gap: '8px' } }, barraMaterial(ta, m.curso_id), ta,
      el('details', {}, el('summary', { class: 'small', text: 'Como formatar' }), el('div', { class: 'ajuda-fmt', style: { marginTop: '8px' } }, AJUDA_MATERIAL.map(([a, b]) => [el('code', { text: a }), el('span', { text: b })])))), prev),
    err, soLer ? el('div', { class: 'row' }, el('button', { class: 'btn ghost', type: 'button', text: 'Fechar', onclick: fecharSheet })) :
      botoesSalvar(err, async () => { await db.salvarMaterial({ ...(m.id ? { id: m.id } : {}), curso_id: m.curso_id, titulo: tit.value.trim(), ordem: Number(ord.value) || 1, ativo: ativo.checked, conteudo: ta.value }); fecharSheet(); toast('Tópico salvo'); depois(); },
        m.id ? async () => { await db.excluirMaterial(m.id); fecharSheet(); toast('Tópico excluído'); depois(); } : null));
  $('#sheet-in').classList.add('largo');
}

function editarQuestao(x, depois) {
  const top = el('input', { type: 'text', maxlength: '80', value: x.topico }), ord = el('input', { type: 'number', min: '1', value: x.ordem });
  const perg = el('textarea', { rows: '3', maxlength: '600' }); perg.value = x.pergunta;
  const ativa = el('input', { type: 'checkbox', checked: x.ativa ? 'checked' : null });
  const nome = 'corr-' + Math.random().toString(36).slice(2);
  const ops = x.opcoes.map((o, k) => ({ inp: el('input', { type: 'text', maxlength: '300', value: o, placeholder: `Alternativa ${'ABCD'[k]}` }), rad: el('input', { type: 'radio', name: nome, value: String(k), checked: k === x.correta ? 'checked' : null, 'aria-label': `Alternativa ${'ABCD'[k]} é a correta` }) }));
  const err = el('div', { class: 'err' });
  abrirSheet(el('h2', { text: x.id ? 'Editar questão' : 'Nova questão' }),
    el('div', { class: 'grid2' }, campo('Tópico', top), campo('Ordem', ord)), campo('Pergunta', perg),
    el('div', { class: 'stack', style: { gap: '8px' } }, el('span', { class: 'small muted', text: 'Marque a alternativa correta. Na prova, a ordem é embaralhada.' }),
      ops.map(o => el('label', { class: 'alt' }, o.rad, o.inp))),
    el('label', { class: 'check' }, ativa, 'Ativa (entra na prova)'), err,
    botoesSalvar(err, async () => {
      const correta = ops.findIndex(o => o.rad.checked);
      await db.salvarQuestao({ ...(x.id ? { id: x.id } : {}), curso_id: x.curso_id, topico: top.value.trim(), ordem: Number(ord.value) || 1, pergunta: perg.value.trim(), opcoes: ops.map(o => o.inp.value.trim()), correta: correta < 0 ? 0 : correta, ativa: ativa.checked });
      fecharSheet(); toast('Questão salva'); depois();
    }, x.id ? async () => { await db.excluirQuestao(x.id); fecharSheet(); toast('Questão excluída'); depois(); } : null));
}

function editarCriterio(x, depois) {
  const cfg = JSON.parse(JSON.stringify(x.config || {}));
  const nome = el('input', { type: 'text', maxlength: '80', value: x.nome }), ord = el('input', { type: 'number', min: '1', value: x.ordem });
  const min = el('input', { type: 'number', min: '0', max: '10', step: '0.5', value: x.nota_minima });
  const tipo = el('select', {}, opt('checklist', 'Checklist (itens com pontos)', x.tipo === 'checklist'), opt('repeticao', 'Repetição (itens com chances, ex.: rampas)', x.tipo === 'repeticao'));
  const ativo = el('input', { type: 'checkbox', checked: x.ativo ? 'checked' : null });
  const instr = el('textarea', { rows: '2' }); instr.value = x.instrucoes || '';
  const area_ = el('div', { class: 'stack' });
  const linha = (lista, k, campos) => el('div', { class: 'linha-cfg' }, ...campos, el('button', { class: 'btn ghost sm', type: 'button', text: '✕', 'aria-label': 'Remover linha', onclick: () => { lista.splice(k, 1); pinta(); } }));
  function pinta() {
    area_.textContent = '';
    if (tipo.value === 'checklist') {
      cfg.criterios = cfg.criterios && cfg.criterios.length ? cfg.criterios : [{ rotulo: '', pontos: 1, elim: false }];
      area_.append(el('span', { class: 'eyebrow', text: 'Itens avaliados' }),
        ...cfg.criterios.map((it, k) => linha(cfg.criterios, k, [
          el('input', { type: 'text', value: it.rotulo, placeholder: 'O que o aluno precisa fazer', oninput: (e) => (it.rotulo = e.target.value) }),
          el('input', { type: 'number', min: '0', value: it.pontos, 'aria-label': 'Pontos', oninput: (e) => (it.pontos = Number(e.target.value) || 0) }),
          el('label', { class: 'check', style: { fontSize: '.8rem' } }, el('input', { type: 'checkbox', checked: it.elim ? 'checked' : null, onchange: (e) => (it.elim = e.target.checked) }), 'Eliminatório')])),
        el('div', {}, el('button', { class: 'btn ghost sm', type: 'button', text: '+ item', onclick: () => { cfg.criterios.push({ rotulo: '', pontos: 1, elim: false }); pinta(); } })));
    } else {
      cfg.resultados = cfg.resultados && cfg.resultados.length ? cfg.resultados : [{ rotulo: 'Completou sem erro', pct: 100 }, { rotulo: 'Não completou', pct: 0 }];
      const num = (k, rot, mn, mx) => campo(rot, el('input', { type: 'number', min: mn, max: mx, value: cfg[k] ?? '', oninput: (e) => (cfg[k] = Number(e.target.value) || 0) }));
      area_.append(el('div', { class: 'grid2' }, campo('Nome de cada item', el('input', { type: 'text', value: cfg.rotuloItem || 'Item', oninput: (e) => (cfg.rotuloItem = e.target.value) })), num('itens', 'Quantidade de itens', 1, 50), num('chances', 'Chances por item', 1, 10), num('desconto', 'Desconto por chance extra (%)', 0, 100)),
        el('span', { class: 'eyebrow', text: 'Resultados possíveis' }),
        ...cfg.resultados.map((r, k) => linha(cfg.resultados, k, [
          el('input', { type: 'text', value: r.rotulo, placeholder: 'Ex.: Caiu certo, sem dano', oninput: (e) => (r.rotulo = e.target.value) }),
          el('input', { type: 'number', min: '0', max: '100', value: r.pct, 'aria-label': 'Percentual', oninput: (e) => (r.pct = Number(e.target.value) || 0) }), el('span', { class: 'small muted', text: '% do item' })])),
        el('div', {}, el('button', { class: 'btn ghost sm', type: 'button', text: '+ resultado', onclick: () => { cfg.resultados.push({ rotulo: '', pct: 0 }); pinta(); } })));
    }
  }
  tipo.addEventListener('change', pinta); pinta();
  const err = el('div', { class: 'err' });
  abrirSheet(el('h2', { text: x.id ? 'Editar critério prático' : 'Novo critério prático' }),
    el('div', { class: 'grid2' }, campo('Nome', nome), campo('Tipo', tipo), campo('Nota mínima (0 a 10)', min), campo('Ordem', ord)),
    campo('Instruções ao avaliador', instr), area_, el('label', { class: 'check' }, ativo, 'Ativo (aparece na aula)'), err,
    botoesSalvar(err, async () => {
      const limpo = tipo.value === 'checklist' ? { criterios: cfg.criterios.filter(i => i.rotulo.trim()) } : { itens: cfg.itens || 1, chances: cfg.chances || 1, desconto: cfg.desconto || 0, rotuloItem: cfg.rotuloItem || 'Item', resultados: cfg.resultados.filter(r => r.rotulo.trim()) };
      if (tipo.value === 'checklist' && !limpo.criterios.length) throw new Error('Inclua pelo menos um item.');
      if (tipo.value === 'repeticao' && !limpo.resultados.length) throw new Error('Inclua pelo menos um resultado.');
      await db.salvarCriterio({ ...(x.id ? { id: x.id } : {}), curso_id: x.curso_id, nome: nome.value.trim(), tipo: tipo.value, nota_minima: Number(min.value) || 0, ordem: Number(ord.value) || 1, ativo: ativo.checked, instrucoes: instr.value.trim(), config: limpo });
      fecharSheet(); toast('Critério salvo'); depois();
    }, x.id ? async () => { await db.excluirCriterio(x.id); fecharSheet(); toast('Critério excluído'); depois(); } : null));
}

/* ========================================================== relatórios */
const B = { dias: 90, area: '', curso: '', instr: '', busca: '' };
function escopoBI() {
  if (coord()) return { txt: 'Coordenação Geral: todas as áreas, cursos e instrutores.', ve: () => true };
  const sup = areasCom('relatorios.area').map(a => a.id);
  const minha = (t) => t.instrutor_id === S.eu.id || t.auxiliar_id === S.eu.id;
  if (sup.length) return { txt: `Relatórios da área: tudo de ${sup.map(a => area(a).nome).join(', ')}, mais as turmas que você conduziu.`, ve: (t) => sup.includes(areaDaTurma(t)) || minha(t) };
  return { txt: 'Suas turmas: as que você conduziu como instrutor ou auxiliar.', ve: minha };
}
const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
const fmtPct = (v) => (v === null ? '—' : v + '%');

async function telaRelatorios(app) {
  const esc = escopoBI();
  const ate = new Date(); ate.setHours(23, 59, 59, 999);
  const de = B.dias ? new Date(Date.now() - B.dias * 86400000) : new Date('2020-01-01');
  const todas = (await db.turmas(de.toISOString(), ate.toISOString())).filter(t => esc.ve(t) && new Date(t.inicio) <= new Date());
  const ids = todas.map(t => t.id);
  const [ins, provas, avals, criterios, questoes] = await Promise.all([db.inscricoesDe(ids), db.provas(ids), db.avaliacoes(ids), db.criterios(), db.questoes()]);

  const instrs = [...new Set(todas.map(t => t.instrutor_id))].map(perfil).filter(Boolean).sort((a, b) => a.nome.localeCompare(b.nome));
  const selA = el('select', { 'aria-label': 'Área' }, opt('', 'Todas as áreas'), S.areas.map(a => opt(a.id, a.nome, a.id === B.area)));
  const selC = el('select', { 'aria-label': 'Curso' }, opt('', 'Todos os cursos'), S.cursos.filter(c => !B.area || c.area_id === B.area).map(c => opt(c.id, c.nome, c.id === B.curso)));
  const selI = el('select', { 'aria-label': 'Instrutor' }, opt('', 'Todos os instrutores'), instrs.map(p => opt(p.id, `${p.patente} ${p.nome}`, p.id === B.instr)));
  const selP = el('select', { 'aria-label': 'Período' }, [[30, 'Últimos 30 dias'], [90, 'Últimos 90 dias'], [180, 'Últimos 6 meses'], [365, 'Últimos 12 meses'], [0, 'Todo o período']].map(([v, t]) => opt(String(v), t, v === B.dias)));
  selP.onchange = () => { B.dias = Number(selP.value); rotear(); };
  selA.onchange = () => { B.area = selA.value; B.curso = ''; rotear(); };
  selC.onchange = () => { B.curso = selC.value; rotear(); };
  selI.onchange = () => { B.instr = selI.value; rotear(); };

  const turmas = todas.filter(t => t.status !== 'CANCELADA' && (!B.area || areaDaTurma(t) === B.area) && (!B.curso || t.curso_id === B.curso) && (!B.instr || t.instrutor_id === B.instr));
  const canceladas = todas.filter(t => t.status === 'CANCELADA' && (!B.area || areaDaTurma(t) === B.area) && (!B.curso || t.curso_id === B.curso) && (!B.instr || t.instrutor_id === B.instr)).length;
  const tSet = new Set(turmas.map(t => t.id)), tPorId = Object.fromEntries(turmas.map(t => [t.id, t]));
  const lista = ins.filter(i => tSet.has(i.turma_id));
  const temQ = new Set(questoes.filter(q => q.ativa).map(q => q.curso_id));
  const sitDe = (i) => { const t = tPorId[i.turma_id]; return situacaoAluno({ inscricao: i, provas, avaliacoes: avals, criterios: criterios.filter(c => c.curso_id === t.curso_id), temQuestoes: temQ.has(t.curso_id) }); };
  const linhas = lista.map(i => ({ i, t: tPorId[i.turma_id], s: sitDe(i) }));
  const conf = linhas.filter(l => l.i.confirmado || l.i.origem === 'MANUAL'), pres = linhas.filter(l => l.i.presente);
  const aval = pres.filter(l => ['APROVADO', 'REPROVADO'].includes(l.s.final)), aprov = aval.filter(l => l.s.final === 'APROVADO');
  const notas = pres.filter(l => l.s.ultima).map(l => Number(l.s.ultima.nota));
  const media = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null;

  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Análise' }), el('h1', { text: 'Relatórios' })),
    el('div', { class: 'row no-print' }, el('button', { class: 'btn ghost sm', type: 'button', text: 'Exportar planilha (CSV)', onclick: () => exportarCSV(linhas) }), el('button', { class: 'btn ghost sm', type: 'button', text: 'Imprimir / PDF', onclick: () => window.print() }))));
  app.append(el('p', { class: 'small muted', style: { marginTop: '-6px', marginBottom: '12px' }, text: esc.txt }));
  app.append(el('div', { class: 'bi-filtros' }, selP, selA, selC, selI));
  app.append(el('div', { class: 'kpis' }, kpi('Turmas realizadas', turmas.length), kpi('Inscritos', conf.length), kpi('Comparecimento', fmtPct(pct(pres.length, conf.length))),
    kpi('Aprovados', aprov.length), kpi('Taxa de aprovação', fmtPct(pct(aprov.length, aval.length))), kpi('Média teórica', media === null ? '—' : fmtNota(media))));
  if (!turmas.length) { app.append(el('div', { class: 'empty panel', style: { marginTop: '16px' }, text: 'Nenhuma turma realizada com esses filtros.' })); return; }

  const grid = el('div', { class: 'bi-grid' }); app.append(grid);
  const painel = (tit, sub, ...kids) => el('div', { class: 'panel stack' }, el('div', { class: 'stack', style: { gap: '2px' } }, el('h2', { text: tit }), sub ? el('span', { class: 'small muted', text: sub }) : null), ...kids);

  // por mês: inscritos x presentes
  const meses = {}; linhas.forEach(l => { const d = new Date(l.t.inicio), k = `${d.getFullYear()}-${p2(d.getMonth() + 1)}`; const m = meses[k] = meses[k] || { ins: 0, pres: 0, turmas: new Set() }; if (l.i.confirmado || l.i.origem === 'MANUAL') m.ins++; if (l.i.presente) m.pres++; m.turmas.add(l.t.id); });
  const ks = Object.keys(meses).sort().slice(-12), max = Math.max(1, ...ks.map(k => meses[k].ins));
  grid.append(el('div', { class: 'full' }, painel('Alunos por mês', 'Inscritos e presentes nas turmas realizadas',
    el('div', { class: 'legenda' }, el('span', {}, el('i', { style: { background: 'var(--serie-1)' } }), 'Inscritos'), el('span', {}, el('i', { style: { background: 'var(--serie-2)' } }), 'Presentes')),
    el('div', { class: 'colunas', role: 'img', 'aria-label': 'Inscritos e presentes por mês' }, ks.map(k => el('div', {}, el('div', { class: 'par' },
      el('div', { class: 'col', style: { height: (meses[k].ins / max) * 100 + '%' }, title: `${k}: ${meses[k].ins} inscritos em ${meses[k].turmas.size} turmas` }, el('b', { text: String(meses[k].ins) })),
      el('div', { class: 'col s2', style: { height: (meses[k].pres / max) * 100 + '%' }, title: `${k}: ${meses[k].pres} presentes (${fmtPct(pct(meses[k].pres, meses[k].ins))})` }, el('b', { text: String(meses[k].pres) })))))),
    el('div', { class: 'colunas-l' }, ks.map(k => el('span', { text: MESES[Number(k.slice(5)) - 1].slice(0, 3) + '/' + k.slice(2, 4) }))))));

  // aprovação por curso
  const porCurso = {}; pres.forEach(l => { const c = porCurso[l.t.curso_id] = porCurso[l.t.curso_id] || { aval: 0, aprov: 0, pres: 0 }; c.pres++; if (['APROVADO', 'REPROVADO'].includes(l.s.final)) c.aval++; if (l.s.final === 'APROVADO') c.aprov++; });
  grid.append(painel('Aprovação por curso', 'Aprovados entre os presentes já avaliados', el('div', { class: 'barras' }, Object.entries(porCurso).sort((a, b) => b[1].aval - a[1].aval).map(([cid, v]) => {
    const p = pct(v.aprov, v.aval) ?? 0;
    return el('div', { class: 'barra', title: `${curso(cid).nome}: ${v.aprov} aprovados de ${v.aval} avaliados (${v.pres} presentes)` }, el('span', { text: curso(cid).nome }), el('div', { class: 'trilho' }, el('i', { style: { width: p + '%' } })), el('b', { text: `${p}% · ${v.aprov}/${v.aval}` }));
  }))));

  // instrutores
  const porInst = {}; turmas.forEach(t => { const v = porInst[t.instrutor_id] = porInst[t.instrutor_id] || { turmas: 0, pres: 0, aval: 0, aprov: 0, notas: [] }; v.turmas++; });
  pres.forEach(l => { const v = porInst[l.t.instrutor_id]; v.pres++; if (['APROVADO', 'REPROVADO'].includes(l.s.final)) v.aval++; if (l.s.final === 'APROVADO') v.aprov++; if (l.s.ultima) v.notas.push(Number(l.s.ultima.nota)); });
  grid.append(painel('Instrutores', 'Turmas conduzidas como instrutor principal', el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Instrutor', 'Turmas', 'Alunos', 'Aprovação', 'Média'].map(h => el('th', { text: h })))),
    el('tbody', {}, Object.entries(porInst).sort((a, b) => b[1].turmas - a[1].turmas).map(([pid, v]) => el('tr', {}, el('td', {}, el('strong', { text: nomeP(pid) })), el('td', { class: 'mono', text: String(v.turmas) }), el('td', { class: 'mono', text: String(v.pres) }), el('td', { class: 'mono', text: fmtPct(pct(v.aprov, v.aval)) }), el('td', { class: 'mono', text: v.notas.length ? fmtNota(v.notas.reduce((a, b) => a + b, 0) / v.notas.length) : '—' }))))))));

  // questões mais erradas
  const pq = {}; provas.filter(p => tSet.has(p.turma_id)).forEach(p => (p.detalhe || []).forEach(d => { const k = d.questao_id || d.pergunta; const v = pq[k] = pq[k] || { pergunta: d.pergunta, curso: p.curso_id, tot: 0, erros: 0 }; v.tot++; if (!d.ok) v.erros++; }));
  const piores = Object.values(pq).filter(v => v.tot >= 3).map(v => ({ ...v, taxa: pct(v.erros, v.tot) })).sort((a, b) => b.taxa - a.taxa).slice(0, 8);
  grid.append(painel('Questões com mais erros', 'Onde reforçar a explicação na aula (mínimo de 3 respostas)', piores.length ? el('div', { class: 'barras' }, piores.map(v => el('div', { class: 'barra', title: `${curso(v.curso).nome} · ${v.pergunta}\n${v.erros} erros em ${v.tot} respostas` }, el('span', { text: v.pergunta }), el('div', { class: 'trilho' }, el('i', { style: { width: v.taxa + '%' } })), el('b', { text: `${v.taxa}% erram` })))) : el('p', { class: 'muted small', text: 'Ainda não há provas suficientes.' })));

  // prática
  const pc = {}; avals.filter(a => tSet.has(a.turma_id)).forEach(a => { const v = pc[a.criterio_id] = pc[a.criterio_id] || { n: 0, soma: 0, aprov: 0 }; v.n++; v.soma += Number(a.nota); if (a.situacao === 'APROVADO') v.aprov++; });
  const crit = (id) => criterios.find(c => c.id === id) || { nome: 'Critério removido', curso_id: null };
  grid.append(painel('Avaliação prática', 'Média e aprovação por critério', Object.keys(pc).length ? el('div', { class: 'barras' }, Object.entries(pc).map(([id, v]) => { const m = v.soma / v.n; return el('div', { class: 'barra', title: `${curso(crit(id).curso_id).nome} · ${crit(id).nome}: média ${fmtNota(m)}, ${v.aprov} de ${v.n} aprovados` }, el('span', { text: crit(id).nome }), el('div', { class: 'trilho' }, el('i', { style: { width: m * 10 + '%' } })), el('b', { text: `média ${fmtNota(m)}` })); })) : el('p', { class: 'muted small', text: 'Nenhuma avaliação prática lançada no período.' })));

  // alunos
  const alunos = {}; linhas.forEach(l => { const a = alunos[l.i.passaporte] = alunos[l.i.passaporte] || { passaporte: l.i.passaporte, nome: l.i.nome, patente: l.i.patente, ultima: l.t.inicio, turmas: 0, pres: 0, aprov: [], reprov: 0 }; a.turmas++; if (l.i.presente) a.pres++; if (l.s.final === 'APROVADO') a.aprov.push(curso(l.t.curso_id).sigla || curso(l.t.curso_id).nome); if (l.s.final === 'REPROVADO') a.reprov++; if (l.t.inicio >= a.ultima) Object.assign(a, { ultima: l.t.inicio, nome: l.i.nome, patente: l.i.patente }); });
  const busca = el('input', { type: 'search', placeholder: 'Buscar por nome ou passaporte', value: B.busca, style: { maxWidth: '320px' } });
  const tbA = el('tbody');
  const pintaA = () => {
    B.busca = busca.value; const q = busca.value.trim().toLowerCase(); tbA.textContent = '';
    const l = Object.values(alunos).filter(a => !q || a.nome.toLowerCase().includes(q) || a.passaporte.toLowerCase().includes(q)).sort((a, b) => b.ultima.localeCompare(a.ultima));
    l.slice(0, 200).forEach(a => tbA.append(el('tr', {}, el('td', {}, el('button', { class: 'lnkbtn', type: 'button', text: `${a.patente} ${a.nome}`, onclick: () => historicoAluno(a.passaporte, linhas) })), el('td', { class: 'mono', text: a.passaporte }), el('td', { class: 'mono', text: `${a.pres}/${a.turmas}` }), el('td', { text: a.aprov.length ? [...new Set(a.aprov)].join(', ') : '—' }), el('td', { class: 'mono', text: String(a.reprov) }), el('td', { text: dataCurta(new Date(a.ultima)) }))));
    if (!l.length) tbA.append(el('tr', {}, el('td', { colspan: '6', class: 'empty', text: 'Ninguém encontrado.' })));
  };
  busca.addEventListener('input', pintaA); pintaA();
  grid.append(el('div', { class: 'full' }, painel('Alunos', 'Clique no nome para ver o histórico completo', busca, el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Aluno', 'Passaporte', 'Presença', 'Aprovado em', 'Reprovações', 'Última turma'].map(h => el('th', { text: h })))), tbA)))));
  if (canceladas) app.append(el('p', { class: 'small muted', style: { marginTop: '12px' }, text: `${canceladas} turma(s) cancelada(s) no período não entram nos números.` }));
}

function historicoAluno(passaporte, linhas) {
  const l = linhas.filter(x => x.i.passaporte === passaporte).sort((a, b) => b.t.inicio.localeCompare(a.t.inicio));
  const a = l[0].i;
  abrirSheet(el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Histórico do aluno' }), el('h2', { text: `${a.patente} ${a.nome}` }), el('span', { class: 'small muted mono', text: 'Passaporte ' + passaporte })),
    el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Data', 'Curso', 'Instrutor', 'Presença', 'Teórica', 'Prática', 'Situação'].map(h => el('th', { text: h })))),
      el('tbody', {}, l.map(x => el('tr', {}, el('td', { class: 'mono', text: dataCurta(new Date(x.t.inicio)) + '/' + String(new Date(x.t.inicio).getFullYear()).slice(2) }), el('td', { text: curso(x.t.curso_id).nome }), el('td', { text: nomeP(x.t.instrutor_id) }),
        el('td', { text: x.i.presente ? 'Presente' : 'Faltou' }), el('td', { class: 'mono', text: x.s.ultima ? `${fmtNota(x.s.ultima.nota)}${x.s.tentativasFeitas > 1 ? ` (${x.s.tentativasFeitas}ª)` : ''}` : SIT_TXT[x.s.teorica] }),
        el('td', { text: SIT_TXT[x.s.pratica] }), el('td', {}, el('span', { class: 'pill ' + SIT_PILL[x.s.final], text: SIT_TXT[x.s.final] }))))))),
    el('div', { class: 'row' }, el('button', { class: 'btn ghost', type: 'button', text: 'Fechar', onclick: fecharSheet })));
  $('#sheet-in').classList.add('largo');
}

// célula de planilha: texto que começa com = + - @ viraria fórmula no Excel (nome digitado por qualquer policial)
const csvCel = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+([.,]\d+)?$/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
function exportarCSV(linhas) {
  const esc = csvCel;
  const cab = ['Data', 'Curso', 'Área', 'Instrutor', 'Passaporte', 'Nome', 'Patente', 'Confirmado', 'Presente', 'Nota teórica', 'Tentativas', 'Teórica', 'Prática', 'Situação'];
  const rows = linhas.map(l => [new Date(l.t.inicio).toLocaleString('pt-BR'), curso(l.t.curso_id).nome, area(areaDaTurma(l.t)).nome, nomeP(l.t.instrutor_id), l.i.passaporte, l.i.nome, l.i.patente, l.i.confirmado ? 'sim' : 'não', l.i.presente ? 'sim' : 'não', l.s.ultima ? String(l.s.ultima.nota).replace('.', ',') : '', l.s.tentativasFeitas, SIT_TXT[l.s.teorica], SIT_TXT[l.s.pratica], SIT_TXT[l.s.final]]);
  const csv = '﻿' + [cab, ...rows].map(r => r.map(esc).join(';')).join('\r\n');
  const a = el('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: `relatorio-bpe-${isoDia(new Date())}.csv` });
  document.body.append(a); a.click(); a.remove();
}

/* ====================================================== gerador de R.O. */
async function telaRO(app) {
  if (!(temPermAlgum('ro.ver') || temPermAlgum('ro.gerir'))) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem acesso' }), el('span', { text: 'Seu perfil não inclui o controle do Gerador de R.O.' }))); return; }
  const de = new Date(Date.now() - 30 * 86400000).toISOString();
  const [us, usos] = await Promise.all([db.roUsuarios(), db.roUsos(de)]);
  const link = new URL('ro.html', location.href.split('#')[0]).href;
  const ativos30 = new Set(usos.map(u => u.usuario_id)).size, copias30 = usos.filter(u => u.tipo !== 'ACESSO').length;
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Ferramentas' }), el('h1', { text: 'Gerador de R.O.' })),
    el('a', { class: 'btn acc', href: link, target: DEMO ? null : '_blank', text: 'Abrir o gerador' })));
  app.append(el('div', { class: 'panel stack', style: { marginBottom: '16px' } }, el('span', { class: 'eyebrow', text: 'Link para divulgar' }),
    el('div', { class: 'linkbox' }, el('input', { type: 'text', readonly: true, value: link, onfocus: (e) => e.target.select(), 'aria-label': 'Link do gerador' }), el('button', { class: 'btn sm', type: 'button', text: 'Copiar', onclick: () => copiar(link) })),
    el('p', { class: 'small muted', text: 'Quem abrir entra com o passaporte e a senha da Plataforma BPE (ou cria o cadastro na primeira vez), em qualquer aparelho. Cada abertura e cada relatório copiado ficam registrados aqui. Se alguém esquecer a senha, use "Redefinir senha" na ficha da pessoa, em Pessoas.' })));
  app.append(el('div', { class: 'kpis', style: { marginBottom: '16px' } }, kpi('Cadastrados', us.length), kpi('Usaram nos últimos 30 dias', ativos30), kpi('Relatórios copiados (30 dias)', copias30), kpi('Bloqueados', us.filter(u => u.status === 'BLOQUEADO').length)));
  const porDia = {}; usos.filter(u => u.tipo !== 'ACESSO').forEach(u => { const k = u.quando.slice(0, 10); porDia[k] = (porDia[k] || 0) + 1; });
  const dias = Array.from({ length: 30 }, (_, k) => isoDia(new Date(Date.now() - (29 - k) * 86400000))), mx = Math.max(1, ...dias.map(d => porDia[d] || 0));
  app.append(el('div', { class: 'panel stack', style: { marginBottom: '16px' } }, el('h2', { text: 'Relatórios copiados por dia' }),
    el('div', { class: 'colunas', style: { height: '120px', gap: '3px' }, role: 'img', 'aria-label': 'Relatórios copiados por dia, últimos 30 dias' }, dias.map(d => el('div', {}, el('div', { class: 'col', style: { height: ((porDia[d] || 0) / mx) * 100 + '%' }, title: `${d.slice(8)}/${d.slice(5, 7)}: ${porDia[d] || 0} relatório(s)` })))),
    el('div', { class: 'colunas-l' }, el('span', { style: { textAlign: 'left' }, text: dataCurta(new Date(dias[0] + 'T12:00')) }), el('span', { style: { textAlign: 'right' }, text: 'hoje' }))));
  const tb = el('tbody');
  us.forEach(u => tb.append(el('tr', {}, el('td', {}, el('strong', { text: `${u.patente} ${u.nome}` })), el('td', { class: 'mono', text: u.passaporte }), el('td', { text: new Date(u.criado_em).toLocaleDateString('pt-BR') }),
    el('td', { text: u.ultimo_acesso ? new Date(u.ultimo_acesso).toLocaleString('pt-BR') : '—' }), el('td', { class: 'mono', text: String(u.acessos) }), el('td', { class: 'mono', text: String(u.copias) }),
    el('td', {}, el('span', { class: 'pill ' + (u.status === 'ATIVO' ? 'p-ok' : 'p-bad'), text: u.status === 'ATIVO' ? 'Ativo' : 'Bloqueado' })))));
  if (!us.length) tb.append(el('tr', {}, el('td', { colspan: '7', class: 'empty', text: 'Ninguém usou o gerador ainda.' })));
  app.append(el('div', { class: 'panel stack' }, el('h2', { text: 'Quem usa' }),
    el('p', { class: 'small muted' }, 'O cadastro do gerador é o da Plataforma BPE. Bloquear, redefinir senha e excluir ficam em ', vePessoas() ? el('a', { href: '#/pessoas', text: 'Pessoas' }) : 'Pessoas', '.'),
    el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Policial', 'Passaporte', 'Cadastro', 'Último uso', 'Acessos', 'Relatórios', 'Situação'].map(h => el('th', { text: h })))), tb))));
}


/* ============================================== página inicial e área do policial */
// Identidade do policial: o cadastro da Plataforma BPE (passaporte + senha; tabela ro_usuarios), guardado em 'bpe_ro'
// (o gerador lê a mesma chave, então quem entra aqui já abre o gerador sem digitar de novo).
const RO_K = 'bpe_ro';
const lerRO = () => { try { return JSON.parse(localStorage.getItem(RO_K) || 'null') || {}; } catch (_) { return {}; } };
const policial = () => { const v = lerRO(); return v.chave ? v : null; };
const gravarPolicial = (v) => { try { if (v) localStorage.setItem(RO_K, JSON.stringify(v)); else localStorage.removeItem(RO_K); } catch (_) {} };
const sairPolicial = () => { const v = lerRO(); gravarPolicial({ patente: v.patente, nome: v.nome, passaporte: v.passaporte }); }; // deixa os dados preenchidos para a próxima entrada
const PUBLICAS = new Set(['', 'inicio', 'evento', 'bpe', 'central']);
const rotaDe = () => (location.hash.slice(2) || '').split('?')[0].split('/')[0];
const localDe = (iso) => { const d = new Date(iso); return `${isoDia(d)}T${fmtHora(d)}`; };
const dataHora = (iso) => { const d = new Date(iso); return `${dataCurta(d)} ${fmtHora(d)}`; };

function telaPublica(r) {
  const app = $('#app'); app.textContent = ''; app.classList.add('cheio'); app.classList.remove('entra');
  const seq = ++rotaSeq, box = el('div', { class: 'pub' });
  const fn = { evento: telaEventoPolicial, bpe: telaEmBreve, central: telaCentral }[r] || telaPortal;
  Promise.resolve().then(() => fn(box, r))
    .catch(e => box.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Erro' }), el('span', { text: msg(e) }))))
    .then(() => {
      if (seq !== rotaSeq) return;
      void app.offsetWidth; app.classList.add('entra');
      app.replaceChildren(...(fn === telaPortal ? box.childNodes : [topoPublico(), box])); window.scrollTo(0, 0); desenharTema();
    });
}

function topoPublico() {
  const u = policial();
  return el('header', { class: 'pub-topo' },
    el('a', { class: 'pub-marca', href: '#/' }, el('img', { src: 'img/brasao-96.png', alt: '', width: '38', height: '38' }),
      el('span', {}, el('b', { text: CFG.NOME || 'Plataforma BPE' }), el('span', { text: 'Página inicial' }))),
    el('div', { class: 'row', style: { gap: '14px' } },
      u ? el('span', { class: 'pub-eu' }, el('b', { text: `${u.patente} ${u.nome}` }), ' · ', el('button', { class: 'lnk', type: 'button', text: 'Cadastro', title: 'Atualizar patente e nome', onclick: () => editarCadastro(() => telaPublica(rotaDe())) }), ' · ', el('button', { class: 'lnk', type: 'button', text: 'Sair', onclick: async () => { await sairTudo(); location.hash = '#/'; iniciar(); } }))
        : ehEquipe() ? el('span', { class: 'pub-eu' }, el('b', { text: `${S.eu.patente} ${S.eu.nome}`.trim() }), ' · ', el('a', { class: 'lnk', href: '#/painel', text: 'Painel' })) : null,
      seletorTema()));
}

// Acesso da Plataforma BPE: uma tela só, na página inicial. "Entrar" (passaporte + senha, o passaporte fica lembrado
// neste aparelho) e "Criar cadastro" (primeira vez) são separados. O Gerador de R.O. e as áreas internas mandam para cá
// com ?volta=<destino> e, depois de entrar, a pessoa segue para onde ia.
const voltaDe = () => { const v = new URLSearchParams(location.hash.split('?')[1] || '').get('volta') || ''; return /^(ro\.html|[a-z0-9][a-z0-9/-]*)$/i.test(v) ? v : ''; };
const irPara = (v) => { if (/\.html$/.test(v)) location.href = v; else location.hash = '#/' + v; };
const NOMES_DESTINO = { 'ro.html': 'Gerador de R.O.', central: 'BPE Central', evento: 'Eventos', bpe: 'BPE' };
function loginPolicial(_depois, _destino) { // compatibilidade: qualquer pedido de login vai para a tela única da página inicial
  const r = location.hash.slice(2).split('?')[0];
  location.hash = '#/' + (r && r !== 'inicio' ? '?volta=' + encodeURIComponent(r) : '');
}
const ESQUECI = 'Peça à Coordenação do BPE, no Discord, para redefinir sua senha da Plataforma BPE, informando seu passaporte. Quando liberarem, use "Criar cadastro" com o mesmo passaporte e uma senha nova.';

function cartaoAcesso(aoEntrar) {
  const v = lerRO();
  let modo = 'entrar';
  const box = el('div', { class: 'acesso', id: 'acesso' });
  const desenhar = (aviso) => {
    const err = el('div', { class: 'err', role: 'alert' });
    const seg = el('div', { class: 'seg acesso-modo', role: 'group', 'aria-label': 'Entrar ou criar cadastro' },
      el('button', { type: 'button', 'aria-pressed': String(modo === 'entrar'), text: 'Entrar', onclick: () => { modo = 'entrar'; desenhar(); } }),
      el('button', { type: 'button', 'aria-pressed': String(modo === 'criar'), text: 'Criar cadastro', onclick: () => { modo = 'criar'; desenhar(); } }));
    const pass = el('input', { type: 'text', name: 'username', inputmode: 'numeric', maxlength: '12', autocomplete: modo === 'entrar' ? 'username' : 'off', value: modo === 'entrar' ? (v.passaporte || '') : '' });
    const sen = el('input', { type: 'password', name: modo === 'entrar' ? 'password' : 'nova-senha', maxlength: '72', autocomplete: modo === 'entrar' ? 'current-password' : 'new-password' });
    const bt = el('button', { class: 'btn acc', type: 'submit', text: modo === 'entrar' ? 'Entrar' : 'Criar cadastro e entrar' });
    let corpo, pat, nome, sen2;
    if (modo === 'entrar') {
      const esq = el('div', { class: 'note n-info', hidden: true }, el('b', { text: 'Esqueceu a senha?' }), el('span', { text: ESQUECI }));
      corpo = [campo('Passaporte', pass), campo('Senha', sen), err,
        el('div', { class: 'row' }, bt, el('button', { class: 'lnk', type: 'button', text: 'Esqueci minha senha', onclick: () => (esq.hidden = !esq.hidden) })), esq,
        el('p', { class: 'small muted' }, 'Primeira vez na plataforma? ', el('button', { class: 'lnk', type: 'button', text: 'Criar cadastro', onclick: () => { modo = 'criar'; desenhar(); } }))];
    } else {
      pat = el('select', {}, opt('', 'Selecione'), PATENTES.map(p => opt(p, p)));
      nome = el('input', { type: 'text', maxlength: '60', autocomplete: 'off' });
      sen2 = el('input', { type: 'password', name: 'confirmar-senha', maxlength: '72', autocomplete: 'new-password' });
      corpo = [el('div', { class: 'grid2' }, campo('Patente', pat), campo('Passaporte', pass)), campo('Nome no jogo', nome),
        el('div', { class: 'grid2' }, campo('Crie uma senha', sen), campo('Repita a senha', sen2)),
        el('p', { class: 'small muted', text: 'Use o passaporte do jogo. A senha é pessoal, com pelo menos 4 caracteres, e vale em qualquer aparelho. Não precisa estar no Discord do BPE.' }), err,
        el('div', { class: 'row' }, bt, el('button', { class: 'lnk', type: 'button', text: 'Já tenho cadastro', onclick: () => { modo = 'entrar'; desenhar(); } }))];
    }
    const f = el('form', { class: 'stack', novalidate: true }, seg, aviso ? el('div', { class: 'note n-warn' }, el('span', { text: aviso })) : null, ...corpo);
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault(); err.textContent = '';
      const d = { passaporte: pass.value.trim(), senha: sen.value };
      if (!d.passaporte) return (err.textContent = 'Informe seu passaporte.');
      if (modo === 'criar') {
        d.patente = pat.value; d.nome = nome.value.trim();
        if (!d.patente || !d.nome) return (err.textContent = 'Preencha patente e nome no jogo.');
        if (d.senha.length < 4) return (err.textContent = 'Crie uma senha com pelo menos 4 caracteres.');
        if (d.senha !== sen2.value) return (err.textContent = 'As duas senhas não são iguais.');
      } else if (!d.senha) return (err.textContent = 'Informe sua senha.');
      bt.disabled = true;
      try {
        const r = await (modo === 'criar' ? db.platCriar(d) : db.platEntrar(d));
        gravarPolicial(r); toast(`Bem-vindo, ${r.patente} ${r.nome}`); aoEntrar(r);
      } catch (e) {
        bt.disabled = false; const m = msg(e); err.textContent = m;
        if (/ainda não tem cadastro/i.test(m)) { const p = d.passaporte; modo = 'criar'; desenhar(m); box.querySelector('input[name=username]').value = p; return; }
        if (/já tem cadastro/i.test(m)) { modo = 'entrar'; v.passaporte = d.passaporte; desenhar(m); return; }
        if (/senha incorreta|senhas erradas/i.test(m)) f.querySelector('.note.n-info')?.removeAttribute('hidden');
      }
    });
    box.replaceChildren(f);
    setTimeout(() => { if (document.activeElement && document.activeElement !== document.body && !box.contains(document.activeElement)) return; (modo === 'entrar' && pass.value ? sen : (modo === 'criar' ? pat : pass)).focus(); }, 30);
  };
  desenhar();
  return box;
}

// atualizar patente e nome (promoção): confere a senha pelo mesmo ro_entrar, que grava patente e nome novos
const ABR_RO = { 'Recruta': 'Rec.', 'Soldado': 'Sd.', 'Cabo': 'Cb.', '3º Sargento': '3º Sgt.', '2º Sargento': '2º Sgt.', '1º Sargento': '1º Sgt.', 'Subtenente': 'ST', 'Aspirante': 'Asp.', '2º Tenente': '2º Ten.', '1º Tenente': '1º Ten.', 'Capitão': 'Cap.', 'Major': 'Maj.', 'Tenente-Coronel': 'TC', 'Coronel': 'Cel.' };
const vozRO = (u) => `${ABR_RO[u.patente] || u.patente} ${u.nome} | ${u.passaporte}`; // como o gerador preenche "Você"
function editarCadastro(depois) {
  const u = policial(); if (!u) return loginPolicial(depois);
  const pat = el('select', {}, PATENTES.map(p => opt(p, p, p === u.patente)));
  const nome = el('input', { type: 'text', maxlength: '60', autocomplete: 'off', value: u.nome });
  const sen = el('input', { type: 'password', maxlength: '72', autocomplete: 'current-password' });
  const err = el('div', { class: 'err' }), bt = el('button', { class: 'btn acc', type: 'submit', text: 'Salvar' });
  const f = el('form', { class: 'stack', novalidate: true },
    el('div', { class: 'stack', style: { gap: '6px' } }, el('span', { class: 'eyebrow', text: `Passaporte ${u.passaporte}` }), el('h2', { text: 'Atualizar cadastro' }),
      el('p', { class: 'small muted', text: 'Foi promovido ou mudou o nome no jogo? Atualize aqui. Vale para toda a Plataforma BPE: BPE Central, eventos e Gerador de R.O. O passaporte não muda.' })),
    el('div', { class: 'grid2' }, campo('Patente', pat), campo('Nome no jogo', nome)),
    campo('Sua senha', sen, 'Para confirmar que é você.'), err,
    el('div', { class: 'row' }, bt, el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault(); err.textContent = '';
    if (nome.value.trim().length < 2) return (err.textContent = 'Informe seu nome no jogo.');
    if (sen.value.length < 4) return (err.textContent = 'Digite sua senha para confirmar.');
    bt.disabled = true;
    try {
      const r = await db.roEntrar({ patente: pat.value, nome: nome.value.trim(), passaporte: u.passaporte, senha: sen.value });
      gravarPolicial({ ...u, ...r });
      try { // o "Você" do gerador acompanha, se ainda estava no formato automático
        const k = 'gerador_ro_cfg_v1', c = JSON.parse(localStorage.getItem(k) || '{}');
        if (!c.nome || c.nome === vozRO(u)) { c.nome = vozRO(r); localStorage.setItem(k, JSON.stringify(c)); }
      } catch (_) {}
      fecharSheet(); toast(`Cadastro atualizado: ${r.patente} ${r.nome}`); if (depois) depois();
    } catch (e) { err.textContent = msg(e); bt.disabled = false; }
  });
  abrirSheet(f); $('#sheet-in').classList.add('estreito'); setTimeout(() => pat.focus(), 60);
}

function pedirLogin(box, oque) { // as áreas do policial mandam para a tela única de acesso da página inicial
  loginPolicial();
  box.append(el('p', { class: 'muted', text: `Entre na Plataforma BPE para abrir: ${oque}.` }));
}

async function telaPortal(box) {
  const u = policial();
  const ev = (await db.evPublicos().catch(() => []))[0];
  const instrutor = ehEquipe();
  const ITENS = [
    { t: 'BPE', d: 'O batalhão: unidades, hierarquia e contatos.', ico: ICO.bpe, tag: 'Em breve', vai: '#/bpe', login: true },
    { t: 'BPE Central', d: 'Mapa, procedimentos, manuais, ações e viaturas: o mesmo conteúdo do Discord.', ico: ICO.central, vai: '#/central', login: true },
    (instrutor || !u) && { t: 'Painel da equipe', d: instrutor ? `${papelTexto()}: o que o seu cargo permite gerenciar.` : 'Cursos, pessoas e cargos, eventos e BPE Central, conforme o cargo.', ico: ICO.cursos, tag: 'Equipe', vai: '#/painel', login: true },
    { t: 'Gerador de R.O.', d: 'Monte o relatório de ocorrência para colar no tablet.', ico: ICO.ro, vai: 'ro.html', login: true },
    { t: 'Eventos', d: ev ? `${ev.nome} · até ${dataHora(ev.fim)}` : 'Eventos e premiações do BPE.', ico: ICO.eventos, tag: ev ? 'Em andamento' : null, vai: '#/evento', login: true, destaque: !!ev },
  ].filter(Boolean);
  const ir = (it) => { if (it.vai.startsWith('#')) location.hash = it.vai; else location.href = it.vai; };
  const volta = voltaDe();
  if (u && volta) { irPara(volta); return; } // já tem acesso: segue direto para onde ia
  let destino = volta; // para onde ir depois de entrar
  const aviso = el('div', { class: 'note n-info acesso-destino', hidden: !volta }, el('span', { text: volta ? `Entre para abrir: ${volta === 'evento/gerir' ? 'Gerenciar eventos' : NOMES_DESTINO[volta.split('/')[0]] || 'Painel da equipe'}.` : '' }));
  const depoisDeEntrar = (r) => { if (r && r.aviso_conta) console.warn(r.aviso_conta); if (destino) irPara(destino); else iniciar(); };
  const menu = el('nav', { class: 'portal-menu', 'aria-label': 'Áreas da plataforma' }, ITENS.map(it =>
    el('a', { href: it.vai, class: 'portal-item' + (it.destaque ? ' destaque' : ''), onclick: (e) => {
      if (!(it.login && !policial())) return;
      e.preventDefault(); destino = it.vai.replace(/^#\//, '');
      aviso.hidden = false; aviso.firstChild.textContent = `Entre para abrir: ${it.t}.`;
      const a = document.getElementById('acesso'); a.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const campo1 = a.querySelector('input[type=password]') && a.querySelector('input[name=username]').value ? a.querySelector('input[type=password]') : a.querySelector('select, input'); if (campo1) campo1.focus({ preventScroll: true });
    } },
      el('span', { class: 'pi-ico', html: it.ico }),
      el('span', { class: 'pi-txt' }, el('b', {}, it.t, it.tag ? el('span', { class: 'pi-tag', text: it.tag }) : null), el('span', { text: it.d })),
      el('span', { class: 'pi-seta', 'aria-hidden': 'true', text: '›' }))));
  const quem = u
    ? el('div', { class: 'portal-eu' }, el('span', { class: 'av', text: iniciais(u.nome) }),
        el('span', { class: 'grow' }, el('b', { text: `${u.patente} ${u.nome}` }), el('span', { class: 'small muted', text: `Passaporte ${u.passaporte}` })),
        el('div', { class: 'row', style: { gap: '6px' } }, el('button', { class: 'btn ghost sm', type: 'button', text: 'Atualizar cadastro', onclick: () => editarCadastro(() => telaPublica('')) }),
          el('button', { class: 'btn ghost sm', type: 'button', text: 'Sair', onclick: async () => { await sairTudo(); iniciar(); } })))
    : el('div', { class: 'stack', style: { gap: '10px' } }, aviso, cartaoAcesso(depoisDeEntrar),
        el('p', { class: 'small muted', style: { textAlign: 'right' } }, el('a', { class: 'lnk', href: '#/entrar?antiga=1', text: 'Entrar com o login antigo da equipe (usuário e senha)' })));
  box.append(el('div', { class: 'porta' },
    el('div', { class: 'porta-arte' }, el('div', { class: 'estrelas' }), el('div', {},
      el('img', { src: 'img/brasao-512.webp', alt: 'Brasão do Batalhão de Polícia Estadual', width: '300', height: '300' }),
      el('h1', { text: CFG.NOME || 'Plataforma BPE' }),
      el('p', { text: CFG.SUBTITULO || 'Batalhão de Polícia Estadual' }),
      el('p', { class: 'porta-local', text: CFG.LOCAL === undefined ? 'Bahamas - Complexo' : CFG.LOCAL })), assinatura()),
    el('div', { class: 'porta-form' }, el('div', { class: 'stack' },
      el('div', { class: 'row', style: { justifyContent: 'flex-end' } }, seletorTema()),
      el('div', { class: 'stack', style: { gap: '8px' } }, el('span', { class: 'eyebrow', text: 'Bem-vindo' }),
        el('h1', { text: u ? `Olá, ${u.patente} ${u.nome}` : 'Bem-vindo à Plataforma BPE' }),
        el('p', { class: 'muted', text: u ? 'O Batalhão de Polícia Estadual num só lugar: BPE Central, cursos, Gerador de R.O. e eventos.' : 'Entre com seu passaporte e senha para acessar a BPE Central, o Gerador de R.O. e os eventos. Primeira vez? Crie seu cadastro aqui mesmo.' })),
      quem, menu))));
}

function telaEmBreve(box, r) {
  const [t, d] = r === 'bpe' ? ['BPE', 'O batalhão: unidades, hierarquia e contatos.'] : ['BPE Central', 'Procedimentos e manuais para policiais: apreensões, informes, regras de ação, perímetro, R.O. e fardamento.'];
  if (!policial()) return pedirLogin(box, t);
  box.append(el('section', { class: 'narrow' }, el('div', { class: 'panel stack' },
    el('span', { class: 'eyebrow', text: 'Em construção' }), el('h1', { text: t }), el('p', { class: 'muted', text: d }),
    el('p', { text: 'Esta área ainda está sendo preparada e vai aparecer aqui em breve.' }),
    el('div', {}, el('a', { class: 'btn ghost', href: '#/', text: 'Voltar à página inicial' })))));
}

/* ------------------------------------------------------------- BPE Central */
// Cópia da categoria "💻 BPE - Central" do Discord. O bot do Discord envia o conteúdo para o banco (08_central.sql)
// a cada edição, pelo /central plataforma e uma vez por dia. Aqui é só leitura.
const CENTRAL_SECOES = [
  ['mapa', 'Mapa', '🗺️'], ['procedimentos', 'Procedimentos', '📋'], ['manuais', 'Manuais', '📚'], ['acao-fechada', 'Ação fechada', '🏦'],
  ['acao-de-rua', 'Ação de rua', '🚨'], ['viaturas', 'Viaturas', '🚓'], ['fardamento', 'Fardamento', '👮'],
];
let centralCache = null; // { chave, quando, dados }
// links de imagem no texto (ShareX/Imgur e afins) também aparecem como imagem
const IMG_TXT = /https:\/\/[^\s<>()]+?\.(?:png|jpe?g|webp|gif)(?:\?[^\s<>()]*)?(?=$|[\s)<>])|https:\/\/i\.imgur\.com\/[A-Za-z0-9]+\.(?:png|jpe?g|webp|gif)/gi;
const imagensDoTexto = (t) => [...new Set(String(t || '').match(IMG_TXT) || [])].map(url => ({ url, nome: url.split('/').pop().split('?')[0] }));

// links do Discord para outra mensagem/tópico da Central viram links dentro da plataforma
let centralRolar = null; // id da mensagem para rolar até ela depois de abrir a seção/tópico
function linkInterno(a, onde) {
  const m = (a.getAttribute('href') || '').match(/^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/channels\/\d+\/(\d+)(?:\/(\d+))?\/?$/);
  if (!m) return;
  const alvo = onde.get(m[2] || '') || onde.get(m[1]);
  if (!alvo) return;
  a.setAttribute('href', `#/central/${alvo.secao}${alvo.topico_id ? '/' + alvo.topico_id : ''}`);
  a.removeAttribute('target');
  a.addEventListener('click', (e) => {
    const el_ = document.getElementById('m-' + alvo.id);
    if (el_ && m[2]) { e.preventDefault(); el_.scrollIntoView({ behavior: 'smooth', block: 'start' }); el_.classList.add('cx-alvo'); setTimeout(() => el_.classList.remove('cx-alvo'), 1600); }
    else if (m[2]) centralRolar = alvo.id;
  });
}
function centralMensagem(i, onde = new Map()) {
  const imgs = [...(i.imagens || []), ...imagensDoTexto(i.texto)].filter(m => /^(https:\/\/|img\/)/.test(m.url || ''));
  const arqs = (i.arquivos || []).filter(a => /^https:\/\//.test(a.url || ''));
  const corpo = i.texto ? el('div', { class: 'dc-corpo', html: renderDiscord(i.texto) }) : null;
  if (corpo) {
    corpo.querySelectorAll('pre.dc-pre').forEach(pre => {
      const bt = el('button', { class: 'cx-copiar', type: 'button', text: 'Copiar', title: 'Copiar o texto deste bloco', onclick: async () => {
        try { await navigator.clipboard.writeText(pre.firstChild ? pre.firstChild.textContent : ''); bt.textContent = 'Copiado ✓'; } catch (_) { bt.textContent = 'Não deu'; }
        setTimeout(() => (bt.textContent = 'Copiar'), 1500);
      } });
      pre.replaceChildren(el('span', { text: pre.textContent }), bt);
    });
    corpo.querySelectorAll('a[href]').forEach(a => linkInterno(a, onde));
  }
  return el('article', { class: 'dc cx-msg', id: 'm-' + i.id },
    corpo,
    imgs.length ? el('div', { class: 'cx-imgs' + (imgs.length === 1 ? ' um' : '') }, imgs.map(m =>
      el('a', { href: m.url, target: '_blank', rel: 'noopener noreferrer', title: 'Abrir a imagem em tamanho real' },
        el('img', { src: m.url, alt: m.nome || 'Imagem', loading: 'lazy', ...(m.largura && m.altura ? { width: String(m.largura), height: String(m.altura) } : {}),
          onerror: (e) => { e.target.closest('a').replaceChildren(el('span', { class: 'cx-falha', text: `Imagem indisponível: ${m.nome || ''}` })); } })))) : null,
    arqs.length ? el('div', { class: 'cx-arqs' }, arqs.map(a => el('a', { class: 'btn ghost sm', href: a.url, target: '_blank', rel: 'noopener noreferrer', text: `📎 ${a.nome || 'Arquivo'}` }))) : null);
}

// Modo "Gerenciar o que aparece" (só Coordenação Geral, logada na equipe): mostra tudo, com o que está oculto
// esmaecido, e liga/desliga seção, tópico ou mensagem para os policiais (10_central_visibilidade.sql).
let centralGerir = (() => { try { return sessionStorage.getItem('bpe_central_gerir') === '1'; } catch (_) { return false; } })();
const setGerir = (v) => { centralGerir = v; try { sessionStorage.setItem('bpe_central_gerir', v ? '1' : '0'); } catch (_) {} };

async function telaCentral(box) {
  const u = policial(), podeGerir = temPermAlgum('central.gerir'), gerir = podeGerir && centralGerir;
  if (!u && !podeGerir) return pedirLogin(box, 'BPE Central');
  if (!u && podeGerir && !gerir) setGerir(true);
  const modoGerir = podeGerir && centralGerir;
  const [, secQ, topQ] = location.hash.slice(2).split('?')[0].split('/');
  const chaveCache = modoGerir ? 'gestao' : u.chave;
  if (!centralCache || centralCache.chave !== chaveCache || Date.now() - centralCache.quando > 120000) {
    try { centralCache = { chave: chaveCache, quando: Date.now(), dados: await (modoGerir ? db.centralGestao() : db.centralConteudo(u.chave)) }; }
    catch (e) { if (!modoGerir && /sessão expirou|bloqueado/i.test(msg(e))) { sairPolicial(); return pedirLogin(box, 'BPE Central'); } throw e; }
  }
  const { itens = [], secoes = {}, ocultos = [] } = centralCache.dados || {};
  const oc = new Set(ocultos.map(o => o.ref));
  const onde = new Map(); itens.forEach(x => { onde.set(x.id, x); if (x.topico_id && !onde.has(x.topico_id)) onde.set(x.topico_id, x); });
  setTimeout(() => { if (!centralRolar) return; const alvo = document.getElementById('m-' + centralRolar); centralRolar = null; if (alvo) { alvo.scrollIntoView({ behavior: 'smooth', block: 'start' }); alvo.classList.add('cx-alvo'); setTimeout(() => alvo.classList.remove('cx-alvo'), 1600); } }, 120);

  // liga/desliga e redesenha (o conteúdo vem do cache; só a lista de ocultos muda)
  const alternar = async (tipo, ref, ocultar, bt) => {
    if (bt) bt.disabled = true;
    try {
      await db.centralOcultar(tipo, ref, ocultar);
      centralCache.dados.ocultos = (centralCache.dados.ocultos || []).filter(o => o.ref !== ref).concat(ocultar ? [{ ref, tipo }] : []);
      toast(ocultar ? 'Oculto para os policiais' : 'Visível para os policiais'); telaPublica('central');
    } catch (e) { toast(msg(e)); if (bt) bt.disabled = false; }
  };
  const chave = (tipo, ref, oculto, rotulo) => el('button', { type: 'button', class: 'cx-vis' + (oculto ? ' off' : ''), 'aria-pressed': String(!oculto),
    title: oculto ? `Oculto para os policiais. Clique para mostrar ${rotulo}.` : `Visível para os policiais. Clique para ocultar ${rotulo}.`,
    onclick: (e) => { e.preventDefault(); e.stopPropagation(); alternar(tipo, ref, !oculto, e.currentTarget); } },
    el('span', { class: 'cx-vis-bola', 'aria-hidden': 'true' }), oculto ? 'Oculto' : 'Visível');

  const msgDe = (x) => {
    const a = centralMensagem(x, onde);
    if (modoGerir) {
      const herdado = oc.has(x.secao) || (x.topico_id && oc.has(x.topico_id));
      if (oc.has(x.id) || herdado) a.classList.add('cx-oculto');
      a.prepend(el('div', { class: 'cx-barra' }, el('span', { class: 'small', text: herdado ? 'Oculto junto com a seção ou o tópico' : 'Esta mensagem' }), herdado ? null : chave('mensagem', x.id, oc.has(x.id), 'esta mensagem')));
    }
    return a;
  };
  const com = CENTRAL_SECOES.filter(([k]) => itens.some(i => i.secao === k));
  const sec = CENTRAL_SECOES.find(([k]) => k === secQ && (modoGerir || com.some(c => c[0] === k))) || com[0] || CENTRAL_SECOES[0];
  const doSec = itens.filter(i => i.secao === sec[0]).sort((a, b) => a.topico_ordem - b.topico_ordem || a.ordem - b.ordem);
  const cab = el('div', { class: 'stack', style: { gap: '6px' } },
    el('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'flex-end', gap: '10px', flexWrap: 'wrap' } },
      el('div', { class: 'stack', style: { gap: '6px' } }, el('span', { class: 'eyebrow', text: modoGerir ? 'Coordenação Geral · o que aparece para os policiais' : 'Somente para policiais' }), el('h1', { text: 'BPE Central' })),
      podeGerir ? el('button', { class: 'btn ' + (modoGerir ? 'acc' : 'ghost') + ' sm', type: 'button', text: modoGerir ? 'Concluir e ver como policial' : 'Gerenciar o que aparece',
        onclick: () => { if (modoGerir && !u) { toast('Para ver como policial, entre com seu passaporte na página inicial.'); setGerir(false); centralCache = null; location.hash = '#/?volta=central'; return; } setGerir(!modoGerir); centralCache = null; telaPublica('central'); } }) : null),
    el('p', { class: 'muted', text: modoGerir
      ? 'Tudo o que o bot copiou do Discord. O que estiver "Oculto" não aparece para os policiais; conteúdo novo chega visível. A escolha continua valendo nas próximas cópias.'
      : 'O mesmo conteúdo da categoria BPE - Central do Discord, atualizado pelo bot sempre que algo muda por lá.' }));
  const abas = el('nav', { class: 'abas', 'aria-label': 'Seções da BPE Central' }, (modoGerir ? CENTRAL_SECOES : com).map(([k, t, e]) => {
    const n = new Set(itens.filter(i => i.secao === k).map(i => i.topico_id || i.id)).size;
    return el('a', { href: `#/central/${k}`, 'aria-current': k === sec[0] ? 'page' : null, class: modoGerir && oc.has(k) ? 'cx-aba-oculta' : null },
      `${e} ${t}`, n ? el('span', { class: 'n', text: String(n) }) : null);
  }));
  const barraSecao = modoGerir ? el('div', { class: 'cx-barra cx-barra-secao' + (oc.has(sec[0]) ? ' off' : '') },
    el('span', {}, el('b', { text: `Seção ${sec[1]}` }), oc.has(sec[0]) ? ': oculta inteira para os policiais.' : ': aparece para os policiais.'), chave('secao', sec[0], oc.has(sec[0]), 'a seção inteira')) : null;
  const quando = secoes[sec[0]] && secoes[sec[0]].copiado_em;
  const rodape = el('p', { class: 'small muted', text: quando ? `Copiado do Discord em ${dataHora(quando)}.` : '' });
  const secao = (...filhos) => el('section', { class: 'cx' + (modoGerir ? ' cx-gerir' : '') }, cab, abas, barraSecao, ...filhos);
  if (!itens.length) {
    box.append(el('section', { class: 'cx' }, cab, el('div', { class: 'panel stack' }, el('b', { text: modoGerir ? 'O conteúdo ainda não foi copiado do Discord.' : 'Nada publicado na BPE Central ainda.' }),
      el('p', { class: 'muted', text: modoGerir ? 'Rode /central plataforma no Discord para copiar a Central.' : 'Quando a Coordenação liberar, os procedimentos, manuais e ações aparecem aqui.' }))));
    return;
  }
  if (!doSec.length) { box.append(secao(el('div', { class: 'panel muted', text: 'Nada publicado nesta seção no Discord.' }))); return; }
  const topicos = [];
  doSec.forEach(i => { if (!i.topico_id) return; let t = topicos.find(x => x.id === i.topico_id); if (!t) topicos.push(t = { id: i.topico_id, titulo: i.topico_titulo, fixado: i.topico_fixado, msgs: [] }); t.msgs.push(i); });
  if (!topicos.length) { box.append(secao(el('div', { class: 'cx-lista' }, doSec.map(msgDe)), rodape)); return; } // canal de texto
  // fórum: lista de tópicos (com busca) e o tópico aberto
  const comPino = (t) => (t.fixado && !/^📌/.test(t.titulo) ? '📌 ' : '') + t.titulo;
  let atual = topicos.find(t => t.id === topQ) || topicos[0];
  const busca = el('input', { type: 'search', placeholder: 'Buscar nos tópicos…', 'aria-label': 'Buscar nos tópicos' });
  const lista = el('nav', { class: 'cx-topicos', 'aria-label': 'Tópicos' });
  const leitura = el('div', { class: 'cx-leitura' });
  const abrir = (t, rolar) => {
    atual = t; history.replaceState(null, '', `#/central/${sec[0]}/${t.id}`);
    lista.querySelectorAll('a').forEach(a => a.setAttribute('aria-current', a.dataset.id === t.id ? 'page' : 'false'));
    leitura.replaceChildren(el('h2', { class: 'cx-titulo', text: comPino(t) }),
      modoGerir && !oc.has(sec[0]) ? el('div', { class: 'cx-barra' + (oc.has(t.id) ? ' off' : '') }, el('span', {}, el('b', { text: 'Tópico' }), oc.has(t.id) ? ': oculto inteiro para os policiais.' : ': aparece para os policiais.'), chave('topico', t.id, oc.has(t.id), 'o tópico inteiro')) : '',
      ...t.msgs.map(msgDe));
    if (rolar && matchMedia('(max-width: 860px)').matches) leitura.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const desenharLista = () => {
    const q = busca.value.trim().toLowerCase();
    const vis = topicos.filter(t => !q || (t.titulo + ' ' + t.msgs.map(m => m.texto).join(' ')).toLowerCase().includes(q));
    lista.replaceChildren(...(vis.length ? vis.map(t => el('a', { href: `#/central/${sec[0]}/${t.id}`, 'data-id': t.id, 'aria-current': t === atual ? 'page' : 'false',
      class: modoGerir && oc.has(t.id) ? 'cx-top-oculto' : null, title: modoGerir && oc.has(t.id) ? 'Oculto para os policiais' : null,
      onclick: (e) => { e.preventDefault(); abrir(t, true); } }, comPino(t))) : [el('span', { class: 'small muted', text: 'Nenhum tópico encontrado.' })]));
  };
  busca.addEventListener('input', desenharLista);
  desenharLista(); abrir(atual, false);
  box.append(secao(el('div', { class: 'cx-forum' }, el('div', { class: 'cx-lado' }, busca, lista), leitura), rodape));
}

/* ------------------------------------------------------------- eventos */
const CRIT_TXT = { DETIDOS: 'Ranking pelo número de detidos nos R.O.s validados. Empate: quem tiver mais R.O.s validados.', ROS: 'Ranking pelo número de R.O.s validados. Empate: quem tiver mais detidos.' };
const REG_ST = { PENDENTE: ['p-warn', 'Aguardando conferência'], VALIDADO: ['p-ok', 'Validado'], RECUSADO: ['p-bad', 'Recusado'] };
const EV_ST = { RASCUNHO: ['p-off', 'Rascunho'], ATIVO: ['p-ok', 'Ativo'], ENCERRADO: ['p-info', 'Encerrado'] };
const medalha = (p) => ['🥇', '🥈', '🥉'][p - 1] || `${p}º`;
const linkFotos = (u) => (/^https:\/\//.test(u || '') ? el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: 'Abrir' }) : el('span', { class: 'muted', text: '—' }));
function textoRegras(t) { // linhas que começam com "- " viram lista
  const out = []; let ul = null;
  String(t || '').split('\n').forEach(l => {
    const m = l.match(/^\s*[-•]\s+(.*)/);
    if (m) { if (!ul) out.push(ul = el('ul', { class: 'regras' })); ul.append(el('li', { text: m[1] })); }
    else { ul = null; if (l.trim()) out.push(el('p', { text: l })); }
  });
  return out;
}
// mesma regra do banco (ev_ranking): só validados; critério principal, desempate, e quem chegou primeiro
function rankingDe(e, regs) {
  const g = {};
  regs.filter(r => r.status === 'VALIDADO').sort((a, b) => a.criado_em.localeCompare(b.criado_em)).forEach(r => {
    const x = g[r.passaporte] = g[r.passaporte] || { passaporte: r.passaporte, detidos: 0, ros: 0 };
    Object.assign(x, { patente: r.patente, nome: r.nome, ult: r.criado_em }); x.detidos += r.detidos; x.ros++;
  });
  const [a, b] = e.criterio === 'ROS' ? ['ros', 'detidos'] : ['detidos', 'ros'];
  return Object.values(g).sort((x, y) => y[a] - x[a] || y[b] - x[b] || x.ult.localeCompare(y.ult)).map((x, k) => ({ ...x, pos: k + 1 }));
}
function tabelaRanking(lista, comPassaporte) {
  const tb = el('tbody');
  lista.forEach(x => tb.append(el('tr', { class: x.eu ? 'sou-eu' : null }, el('td', { class: 'mono', text: medalha(x.pos) }),
    el('td', {}, el('strong', { text: `${x.patente} ${x.nome}` }), x.eu ? el('span', { class: 'pill p-info', style: { marginLeft: '8px' }, text: 'Você' }) : null),
    comPassaporte ? el('td', { class: 'mono', text: x.passaporte }) : null,
    el('td', { class: 'mono', text: String(x.detidos) }), el('td', { class: 'mono', text: String(x.ros) }))));
  if (!lista.length) tb.append(el('tr', {}, el('td', { colspan: comPassaporte ? '5' : '4', class: 'empty', text: 'Nenhum R.O. validado ainda.' })));
  return el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Posição', 'Policial', comPassaporte ? 'Passaporte' : null, 'Detidos', 'R.O.s'].filter(Boolean).map(h => el('th', { text: h })))), tb));
}

// área de Eventos, separada do painel de cursos: aba Participar (policial) e aba Gerenciar (equipe com permissão)
async function telaEventoPolicial(box) {
  const [, aba, id] = (location.hash.slice(2) || '').split('?')[0].split('/');
  const equipe = ehEquipe();
  const gestor = equipe && podeEventos();
  const abas = el('nav', { class: 'abas', 'aria-label': 'Eventos' },
    el('a', { href: '#/evento', 'aria-current': aba !== 'gerir' ? 'page' : 'false', text: 'Participar' }),
    gestor ? el('a', { href: '#/evento/gerir', 'aria-current': aba === 'gerir' ? 'page' : 'false', text: 'Gerenciar eventos' }) : null);
  if (aba === 'gerir') {
    if (!gestor) { box.append(abas, el('section', { class: 'narrow' }, el('div', { class: 'panel stack' }, el('span', { class: 'eyebrow', text: 'Equipe do BPE' }), el('h1', { text: 'Gerenciar eventos' }),
      el('p', { class: 'muted', text: S.eu ? 'Seu cargo não inclui a gestão de eventos. Quem dá cargos é a Coordenação Geral, em Pessoas.' : 'Entre com o seu passaporte e senha para criar eventos e conferir os registros (é preciso ter o cargo).' }),
      S.eu ? null : el('div', {}, el('a', { class: 'btn acc', href: '#/?volta=evento/gerir', text: 'Entrar' }))))); return; }
    box.append(abas); return telaEventos(box, id);
  }
  if (gestor) box.append(abas);
  const u = policial();
  if (!u) {
    pedirLogin(box, 'Eventos');
    if (equipe && !gestor) box.append(el('p', { class: 'small muted', style: { textAlign: 'center' }, text: 'Seu perfil da equipe não inclui a gestão de eventos.' }));
    return;
  }
  let p;
  try { p = await db.evPainel(u.chave); }
  catch (e) { if (/sessão expirou/i.test(msg(e))) { sairPolicial(); return pedirLogin(box, 'Eventos'); } throw e; }
  box.append(el('div', { class: 'head' }, el('div', { class: 'stack' }, el('span', { class: 'eyebrow', text: 'Batalhão de Polícia Estadual' }), el('h1', { text: 'Eventos' }),
    el('p', { class: 'muted', text: 'Registre aqui cada R.O. com o número gerado no tablet. A Coordenação confere cada registro antes de ele contar no ranking.' }))));
  if (!p.eventos.length) { box.append(el('div', { class: 'panel empty', text: 'Nenhum evento em andamento agora. Fique de olho nos avisos do Discord da polícia.' })); return; }
  p.eventos.forEach(e => box.append(cartaoEvento(e, u)));
}

function cartaoEvento(e, u) {
  const agora = Date.now();
  const st = e.status === 'ENCERRADO' || !e.aberto && agora > new Date(e.fim).getTime() ? ['p-off', 'Encerrado']
    : agora < new Date(e.inicio).getTime() ? ['p-info', 'Começa ' + dataHora(e.inicio)]
    : agora > new Date(e.fim).getTime() ? ['p-warn', 'Encerrado · ainda recebe registros'] : ['p-ok', 'Em andamento'];
  const val = e.meus.filter(r => r.status === 'VALIDADO'), minha = (e.ranking || []).find(x => x.eu);
  const sec = el('section', { class: 'panel stack ev-card' });
  sec.append(el('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'flex-start' } },
    el('div', { class: 'stack', style: { gap: '6px' } }, el('h2', { text: e.nome }),
      el('span', { class: 'small muted', text: `${e.regiao} · de ${dataHora(e.inicio)} até ${dataHora(e.fim)}${e.prazo_horas ? ` · registros aceitos até ${e.prazo_horas}h depois do fim` : ''}` })),
    el('span', { class: 'pill ' + st[0], text: st[1] })));
  if (e.premiacao) sec.append(el('div', { class: 'ev-premio' }, el('b', { text: 'Premiação' }), el('span', { text: e.premiacao })));
  sec.append(el('div', { class: 'ev-info' },
    el('div', { class: 'stack', style: { gap: '8px' } }, el('h3', { text: 'Regras' }), ...textoRegras(e.descricao), el('p', { class: 'small muted', text: CRIT_TXT[e.criterio] })),
    el('div', { class: 'kpis' }, kpi('Meus R.O.s', e.meus.length), kpi('Validados', val.length), kpi('Detidos validados', val.reduce((s, r) => s + r.detidos, 0)), kpi('Minha posição', minha ? minha.pos + 'º' : '—'))));
  if (e.aberto) sec.append(formRegistro(e, u));
  const tb = el('tbody');
  e.meus.forEach(r => tb.append(el('tr', {},
    el('td', { class: 'mono', text: r.numero_ro }), el('td', { text: dataHora(r.quando) }), el('td', { text: r.local }), el('td', { class: 'mono', text: String(r.detidos) }),
    el('td', {}, linkFotos(r.link_fotos)),
    el('td', {}, el('span', { class: 'pill ' + REG_ST[r.status][0], text: REG_ST[r.status][1] }), r.motivo ? el('div', { class: 'small muted', text: r.motivo }) : null),
    el('td', {}, r.status === 'PENDENTE' ? el('button', { class: 'btn sm danger', type: 'button', text: 'Apagar', title: 'Apague se digitou algo errado e registre de novo.',
      onclick: () => confirmar(sec, `Apagar o registro do R.O. ${r.numero_ro}? Use isso se digitou algo errado; depois registre de novo.`, 'Apagar', async () => { await db.evExcluirMeu(u.chave, r.id); toast('Registro apagado'); telaPublica('evento'); }) }) : null))));
  if (!e.meus.length) tb.append(el('tr', {}, el('td', { colspan: '7', class: 'empty', text: 'Você ainda não registrou nenhum R.O. neste evento.' })));
  sec.append(el('div', { class: 'stack', style: { gap: '10px' } }, el('h3', { text: 'Meus registros' }),
    el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['R.O.', 'Ocorrência', 'Local', 'Detidos', 'Fotos', 'Situação', ''].map(h => el('th', { text: h })))), tb))));
  if (e.ranking) sec.append(el('div', { class: 'stack', style: { gap: '10px' } }, el('h3', { text: 'Ranking' }),
    el('p', { class: 'small muted', text: 'Só contam os R.O.s já validados pela Coordenação.' }), tabelaRanking(e.ranking, false)));
  return sec;
}

function formRegistro(e, u) {
  const ate = Math.min(Date.now(), new Date(e.fim).getTime());
  const num = el('input', { type: 'text', class: 'mono', maxlength: '20', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Ex.: 48213' });
  const quando = el('input', { type: 'datetime-local', value: localDe(new Date(ate).toISOString()), min: localDe(e.inicio), max: localDe(new Date(ate).toISOString()) });
  const local = el('input', { type: 'text', maxlength: '80', placeholder: `Ex.: praia de ${e.regiao}` });
  const det = el('input', { type: 'number', min: '1', max: '30', value: '1', inputmode: 'numeric' });
  const link = el('input', { type: 'url', maxlength: '500', placeholder: 'https://discord.com/channels/…' });
  const obs = el('textarea', { rows: '2', maxlength: '500' });
  const err = el('div', { class: 'err' }), bt = el('button', { class: 'btn acc', type: 'submit', text: 'Registrar R.O.' });
  const f = el('form', { class: 'ev-form stack', novalidate: true },
    el('div', { class: 'stack', style: { gap: '4px' } }, el('h3', { text: 'Registrar R.O.' }),
      el('p', { class: 'small muted', text: `Use o número que o tablet gerou. Vale só ocorrência em ${e.regiao}, durante o evento. O crédito é de quem abriu o R.O.` })),
    el('div', { class: 'grid2' }, campo('Número do R.O.', num), campo('Data e hora da ocorrência', quando),
      campo(`Local em ${e.regiao}`, local), campo('Detidos', det, 'Quantas pessoas foram presas neste R.O.')),
    campo('Link do tópico com as fotos (opcional)', link, 'No Discord da polícia, clique com o botão direito no tópico do R.O. → Copiar link.'),
    campo('Observação (opcional)', obs), err, el('div', {}, bt));
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault(); err.textContent = '';
    const q = new Date(quando.value);
    if (!num.value.trim()) return (err.textContent = 'Informe o número do R.O.');
    if (isNaN(q)) return (err.textContent = 'Informe a data e a hora da ocorrência.');
    if (local.value.trim().length < 2) return (err.textContent = 'Informe o local da ocorrência.');
    const d = Number(det.value); if (!(d >= 1 && d <= 30)) return (err.textContent = 'Informe quantos detidos (de 1 a 30).');
    if (link.value.trim() && !/^https:\/\//.test(link.value.trim())) return (err.textContent = 'O link das fotos precisa começar com https://');
    bt.disabled = true;
    try {
      const r = await db.evRegistrar(u.chave, { evento_id: e.id, numero_ro: num.value, quando: q.toISOString(), local: local.value, detidos: d, link_fotos: link.value.trim(), observacao: obs.value });
      toast(`R.O. ${r.numero_ro} registrado. Agora é aguardar a conferência.`); telaPublica('evento');
    } catch (x) { err.textContent = msg(x); bt.disabled = false; }
  });
  return f;
}

/* -------------------------------------------------- eventos: gestão (equipe) */
const podeEventos = () => temPermAlgum('eventos.validar') || temPermAlgum('eventos.gerir');
const EVF = { st: 'PENDENTE', busca: '' };
function baixarCSV(nome, cab, linhas) {
  const esc = csvCel;
  const csv = '﻿' + [cab, ...linhas].map(r => r.map(esc).join(';')).join('\r\n');
  const a = el('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: nome });
  document.body.append(a); a.click(); a.remove();
}
const nomeArquivo = (e) => e.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

async function telaEventos(app, id) {
  if (!podeEventos()) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem acesso' }), el('span', { text: 'Seu perfil não inclui os eventos.' }))); return; }
  const gere = temPermAlgum('eventos.gerir');
  const evs = await db.eventos();
  if (id) { const e = evs.find(x => x.id === id); if (!e) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Evento não encontrado' }), el('a', { href: '#/evento/gerir', text: 'Voltar aos eventos' }))); return; } return telaEventoGestao(app, e, gere); }
  const link = new URL('#/evento', location.href.split('#')[0]).href;
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Gerenciar' }), el('h1', { text: 'Eventos' })),
    gere ? el('button', { class: 'btn acc', type: 'button', text: 'Novo evento', onclick: () => editarEvento(null) }) : null));
  app.append(el('div', { class: 'panel stack', style: { marginBottom: '16px' } }, el('span', { class: 'eyebrow', text: 'Link para divulgar' }),
    el('div', { class: 'linkbox' }, el('input', { type: 'text', readonly: true, value: link, onfocus: (e) => e.target.select(), 'aria-label': 'Link da página de eventos' }), el('button', { class: 'btn sm', type: 'button', text: 'Copiar', onclick: () => copiar(link) })),
    el('p', { class: 'small muted', text: 'Os policiais entram com o cadastro da Plataforma BPE (passaporte e senha), mesmo sem estar no Discord do BPE, e registram cada R.O. pelo número do tablet. A página inicial também mostra o evento em andamento.' })));
  const regs = await Promise.all(evs.map(e => db.evRegistros(e.id).catch(() => [])));
  const grade = el('div', { class: 'cards' });
  evs.forEach((e, k) => {
    const r = regs[k], pend = r.filter(x => x.status === 'PENDENTE').length;
    grade.append(el('a', { class: 'card panel stack', href: '#/evento/gerir/' + e.id, style: { textDecoration: 'none', color: 'inherit', gap: '10px' } },
      el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('span', { class: 'pill ' + EV_ST[e.status][0], text: EV_ST[e.status][1] }), pend ? el('span', { class: 'pill p-warn', text: `${pend} para conferir` }) : null),
      el('h2', { text: e.nome }), el('span', { class: 'small muted', text: `${e.regiao} · ${dataHora(e.inicio)} até ${dataHora(e.fim)}` }),
      el('span', { class: 'small', text: `${r.length} registro(s) · ${r.filter(x => x.status === 'VALIDADO').length} validado(s) · ${new Set(r.map(x => x.passaporte)).size} participante(s)` })));
  });
  app.append(evs.length ? grade : el('div', { class: 'panel empty', text: gere ? 'Nenhum evento criado ainda. Clique em "Novo evento".' : 'Nenhum evento criado ainda.' }));
}

async function telaEventoGestao(app, e, gere) {
  const regs = await db.evRegistros(e.id);
  const acoes = el('div', { class: 'row' });
  if (gere) {
    acoes.append(el('button', { class: 'btn ghost', type: 'button', text: 'Editar', onclick: () => editarEvento(e) }));
    const prox = { RASCUNHO: ['ATIVO', 'Ativar evento', 'Ativar o evento? Ele aparece na página inicial e os policiais já podem registrar R.O.s (a partir do início).'], ATIVO: ['ENCERRADO', 'Encerrar evento', 'Encerrar o evento? Ninguém mais consegue registrar; o ranking continua visível por 30 dias.'], ENCERRADO: ['ATIVO', 'Reabrir', 'Reabrir o evento? Os policiais voltam a poder registrar enquanto estiver no prazo.'] }[e.status];
    acoes.append(el('button', { class: 'btn ' + (e.status === 'ATIVO' ? 'danger' : 'acc'), type: 'button', text: prox[1], onclick: (ev) => confirmar(ev.target.closest('.head'), prox[2], prox[1], async () => { await db.salvarEvento({ ...e, status: prox[0] }); toast('Evento atualizado'); telaPublica('evento'); }) }));
  }
  acoes.append(el('button', { class: 'btn acc', type: 'button', text: 'Gerar postagem', title: 'Texto para o Discord, com prévia: lançamento, parcial do ranking ou resultado', onclick: () => postagemEvento(e, regs) }));
  acoes.append(el('button', { class: 'btn ghost', type: 'button', text: 'Exportar registros', title: 'Planilha (CSV) com todos os registros, para conferência', onclick: () => baixarCSV(`evento-${nomeArquivo(e)}-registros.csv`,
    ['Nº do R.O.', 'Data da ocorrência', 'Local', 'Detidos', 'Passaporte', 'Patente', 'Nome', 'Link das fotos', 'Observação', 'Situação', 'Motivo', 'Conferido por', 'Conferido em', 'Registrado em'],
    regs.map(r => [r.numero_ro, new Date(r.quando).toLocaleString('pt-BR'), r.local, r.detidos, r.passaporte, r.patente, r.nome, r.link_fotos, r.observacao, REG_ST[r.status][1], r.motivo, r.conferido_por ? nomeP(r.conferido_por) : '', r.conferido_em ? new Date(r.conferido_em).toLocaleString('pt-BR') : '', new Date(r.criado_em).toLocaleString('pt-BR')])) }),
    el('button', { class: 'btn ghost', type: 'button', text: 'Exportar ranking', onclick: () => baixarCSV(`evento-${nomeArquivo(e)}-ranking.csv`, ['Posição', 'Patente', 'Nome', 'Passaporte', 'Detidos', 'R.O.s'], rankingDe(e, regs).map(x => [x.pos, x.patente, x.nome, x.passaporte, x.detidos, x.ros])) }));
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('a', { class: 'eyebrow', href: '#/evento/gerir', style: { textDecoration: 'none' }, text: 'Todos os eventos' }),
    el('h1', { text: e.nome }), el('div', { class: 'row', style: { gap: '8px' } }, el('span', { class: 'pill ' + EV_ST[e.status][0], text: EV_ST[e.status][1] }),
      el('span', { class: 'small muted', text: `${e.regiao} · ${dataHora(e.inicio)} até ${dataHora(e.fim)} · registros até ${e.prazo_horas}h depois · ranking ${e.ranking_publico ? 'visível para os policiais' : 'só para a equipe'}` }))), acoes));
  const kpis = el('div', { class: 'kpis', style: { marginBottom: '16px' } }), rank = el('div'), lista = el('div', { class: 'stack', style: { gap: '12px' } });
  app.append(kpis, el('div', { class: 'ev-gestao' }, el('section', { class: 'panel stack' }, el('h2', { text: 'Registros' }), lista), el('section', { class: 'panel stack' }, el('h2', { text: 'Ranking' }), el('p', { class: 'small muted', text: CRIT_TXT[e.criterio] }), rank)));
  const desenhar = () => {
    const n = (s) => regs.filter(r => r.status === s).length, val = regs.filter(r => r.status === 'VALIDADO');
    kpis.replaceChildren(kpi('Registros', regs.length), kpi('Para conferir', n('PENDENTE')), kpi('Validados', n('VALIDADO')), kpi('Recusados', n('RECUSADO')), kpi('Detidos validados', val.reduce((s, r) => s + r.detidos, 0)), kpi('Participantes', new Set(regs.map(r => r.passaporte)).size));
    rank.replaceChildren(tabelaRanking(rankingDe(e, regs), true));
    const q = EVF.busca.trim().toLowerCase();
    const vis = regs.filter(r => (EVF.st === 'TODOS' || r.status === EVF.st) && (!q || `${r.numero_ro} ${r.nome} ${r.patente} ${r.passaporte} ${r.local}`.toLowerCase().includes(q)));
    const seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Filtrar por situação' }, [['PENDENTE', 'Para conferir'], ['VALIDADO', 'Validados'], ['RECUSADO', 'Recusados'], ['TODOS', 'Todos']].map(([k, t]) =>
      el('button', { type: 'button', 'aria-pressed': String(EVF.st === k), text: `${t} (${k === 'TODOS' ? regs.length : n(k)})`, onclick: () => { EVF.st = k; desenhar(); } })));
    const busca = el('input', { type: 'search', placeholder: 'Buscar R.O., policial, passaporte ou local', value: EVF.busca, style: { maxWidth: '320px' }, oninput: (ev) => { EVF.busca = ev.target.value; clearTimeout(desenhar.t); desenhar.t = setTimeout(() => { desenhar(); const b = lista.querySelector('input[type=search]'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 250); } });
    const tb = el('tbody');
    vis.forEach(r => {
      const muda = async (status, motivo) => { try { Object.assign(r, await db.conferirRegistro(r.id, status, motivo)); toast(status === 'VALIDADO' ? `R.O. ${r.numero_ro} validado` : status === 'RECUSADO' ? `R.O. ${r.numero_ro} recusado` : 'Voltou para conferência'); desenhar(); } catch (x) { toast(msg(x)); } };
      const bts = el('div', { class: 'ev-acoes' },
        r.status !== 'VALIDADO' ? el('button', { class: 'btn sm acc', type: 'button', text: 'Validar', onclick: () => muda('VALIDADO') }) : null,
        r.status !== 'RECUSADO' ? el('button', { class: 'btn sm danger', type: 'button', text: 'Recusar', onclick: () => recusarRegistro(r, (m) => muda('RECUSADO', m)) }) : null,
        r.status !== 'PENDENTE' ? el('button', { class: 'btn sm ghost', type: 'button', text: 'Desfazer', title: 'Volta para "Para conferir"', onclick: () => muda('PENDENTE') }) : null);
      tb.append(el('tr', {},
        el('td', { class: 'mono' }, el('strong', { text: r.numero_ro })),
        el('td', {}, el('strong', { text: `${r.patente} ${r.nome}` }), el('div', { class: 'small muted mono', text: r.passaporte })),
        el('td', {}, el('span', { text: dataHora(r.quando) }), el('div', { class: 'small muted', text: r.local })),
        el('td', { class: 'mono', text: String(r.detidos) }), el('td', {}, linkFotos(r.link_fotos)),
        el('td', {}, el('span', { class: 'pill ' + REG_ST[r.status][0], text: REG_ST[r.status][1] }), r.motivo ? el('div', { class: 'small muted', text: r.motivo }) : null, r.observacao ? el('div', { class: 'small', text: '“' + r.observacao + '”' }) : null),
        el('td', {}, bts)));
    });
    if (!vis.length) tb.append(el('tr', {}, el('td', { colspan: '7', class: 'empty', text: EVF.st === 'PENDENTE' && !q ? 'Nada para conferir agora.' : 'Nenhum registro aqui.' })));
    lista.replaceChildren(el('div', { class: 'row', style: { justifyContent: 'space-between' } }, seg, busca),
      el('p', { class: 'small muted', text: 'Confira cada R.O. pelo número no tablet ou no tópico de fotos do Discord da polícia antes de validar.' }),
      el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['R.O.', 'Policial', 'Ocorrência', 'Detidos', 'Fotos', 'Situação', ''].map(h => el('th', { text: h })))), tb)));
  };
  desenhar();
}

/* ------------------------------------------- eventos: postagem para o Discord */
const EV_VARS = [
  ['{evento}', 'Nome do evento'], ['{regiao}', 'Região (ex.: Bahamas)'],
  ['{inicio}', 'Início por extenso (ex.: sábado, 20/12/2026 às 18:00)'], ['{fim}', 'Fim por extenso'],
  ['{inicio_discord}', 'Início no fuso de cada um (o Discord mostra)'], ['{fim_discord}', 'Fim no fuso de cada um'],
  ['{inicio_relativo}', '"em 2 dias" até o início, o Discord atualiza'], ['{fim_relativo}', '"em 3 dias" até o fim, o Discord atualiza'],
  ['{premiacao}', 'Premiação'], ['{regras}', 'Regras do evento'], ['{criterio}', 'Como o ranking é contado'],
  ['{link}', 'Link da página do evento na plataforma'], ['{ranking}', 'Ranking (5 primeiros, só validados)'],
  ['{total_ros}', 'Total de R.O.s validados'], ['{total_detidos}', 'Total de detidos validados'], ['{participantes}', 'Quantos policiais registraram'],
];
const ABR_PAT = (p) => ABR_RO[p] || p;
function preencherEvento(modelo, v) {
  const e = v.evento, ini = new Date(e.inicio), fim = new Date(e.fim), ui = Math.floor(ini / 1000), uf = Math.floor(fim / 1000);
  const rk = rankingDe(e, v.regs), val = v.regs.filter(r => r.status === 'VALIDADO');
  const un = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const map = {
    evento: e.nome, regiao: e.regiao, inicio: `${fmtData(ini)} às ${fmtHora(ini)}`, fim: `${fmtData(fim)} às ${fmtHora(fim)}`,
    inicio_discord: `<t:${ui}:F>`, fim_discord: `<t:${uf}:F>`, inicio_relativo: `<t:${ui}:R>`, fim_relativo: `<t:${uf}:R>`,
    premiacao: e.premiacao || 'a definir', regras: e.descricao || '', criterio: e.criterio === 'ROS' ? 'mais R.O.s validados; empate por detidos' : 'mais detidos nos R.O.s validados; empate por número de R.O.s',
    link: v.link, total_ros: String(val.length), total_detidos: String(val.reduce((s, r) => s + r.detidos, 0)), participantes: String(new Set(v.regs.map(r => r.passaporte)).size),
    ranking: rk.length ? rk.slice(0, 5).map(x => `${medalha(x.pos)} **${ABR_PAT(x.patente)} ${x.nome}** · ${un(x.detidos, 'detido', 'detidos')} em ${un(x.ros, 'R.O.', 'R.O.s')}`).join('\n') : '_Ainda não há R.O.s validados._',
  };
  return String(modelo || '').replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
}
const EV_MODELOS = {
  lancamento: ['Lançamento do evento', `# 🚓 {evento}
**Batalhão de Polícia Estadual · Evento em {regiao}**

🗓️ **Começa:** {inicio_discord} ({inicio_relativo})
🏁 **Termina:** {fim_discord}
🏆 **Premiação:** {premiacao}

{regras}

📋 **Como participar:** patrulhe em {regiao}, gere o R.O. no tablet e registre o número na plataforma:
➡️ {link}
-# Entre com seu cadastro da Plataforma BPE (passaporte e senha). Primeira vez? Crie o cadastro na página inicial. Ranking: {criterio}.`],
  parcial: ['Parcial do ranking', `# 📊 Parcial · {evento}
Como está o ranking até agora:

{ranking}

⏰ O evento termina {fim_relativo}. Ainda dá tempo!
➡️ Registre seus R.O.s: {link}
-# Só contam os R.O.s validados pela Coordenação. Até agora: {total_ros} R.O.s, {total_detidos} detidos e {participantes} policiais participando.`],
  resultado: ['Resultado final', `# 🏆 Resultado · {evento}
Obrigado a todos que patrulharam em {regiao}!

{ranking}

🎁 **Premiação:** {premiacao}
-# Ranking final com os R.O.s validados pela Coordenação: {total_ros} R.O.s, {total_detidos} detidos e {participantes} policiais participando.`],
};
// o texto editado fica guardado neste navegador, por evento e por tipo de postagem
const chaveModeloEv = (id, tipo) => `bpe_ev_post_${id}_${tipo}`;
function postagemEvento(e, regs) {
  const link = new URL('#/evento', location.href.split('#')[0]).href;
  const agora = Date.now();
  let tipo = agora > new Date(e.fim).getTime() || e.status === 'ENCERRADO' ? 'resultado' : agora < new Date(e.inicio).getTime() || !regs.some(r => r.status === 'VALIDADO') ? 'lancamento' : 'parcial';
  const lerModelo = (t) => { try { return localStorage.getItem(chaveModeloEv(e.id, t)) || EV_MODELOS[t][1]; } catch (_) { return EV_MODELOS[t][1]; } };
  const vars = { evento: e, regs, link };
  const lugar = el('div');
  let ed = null;
  const montar = () => {
    ed = editorAnuncio({ valor: lerModelo(tipo), vars, variaveis: EV_VARS, fill: preencherEvento, rotulo: 'Texto da postagem',
      onInput: (v) => { try { if (v === EV_MODELOS[tipo][1]) localStorage.removeItem(chaveModeloEv(e.id, tipo)); else localStorage.setItem(chaveModeloEv(e.id, tipo), v); } catch (_) {} } });
    lugar.replaceChildren(ed.box);
    seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === tipo)));
  };
  const seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Tipo de postagem' }, Object.entries(EV_MODELOS).map(([k, [t]]) =>
    el('button', { type: 'button', 'data-t': k, text: t, onclick: () => { tipo = k; montar(); } })));
  abrirSheet(
    el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Postagem para o Discord' }), el('h2', { text: e.nome })), seg),
    el('p', { class: 'small muted', text: 'Edite o texto à esquerda e confira a prévia à direita. As variáveis entre chaves são trocadas pelos dados do evento; o ranking usa só os R.O.s validados. Copie e cole no canal do Discord da polícia. O texto editado fica guardado neste navegador.' }),
    lugar,
    el('div', { class: 'row' },
      el('button', { class: 'btn acc', type: 'button', text: 'Copiar texto', onclick: () => { const t = ed.texto(); if (t.length > 2000) toast('Atenção: passou de 2000 caracteres, o Discord não aceita.'); copiar(t); } }),
      el('button', { class: 'btn ghost', type: 'button', text: 'Copiar o link do evento', onclick: () => copiar(link) }),
      el('button', { class: 'btn ghost', type: 'button', text: 'Voltar ao modelo padrão', onclick: () => { try { localStorage.removeItem(chaveModeloEv(e.id, tipo)); } catch (_) {} montar(); } }),
      el('button', { class: 'btn ghost', type: 'button', text: 'Fechar', style: { marginLeft: 'auto' }, onclick: fecharSheet })));
  $('#sheet-in').classList.add('largo');
  montar();
}

function recusarRegistro(r, fn) {
  const mot = el('textarea', { rows: '3', maxlength: '300', placeholder: 'Ex.: ocorrência fora de Bahamas; número do R.O. não confere; fora do período.' });
  const err = el('div', { class: 'err' });
  abrirSheet(el('span', { class: 'eyebrow', text: 'Recusar registro' }), el('h2', { text: `R.O. ${r.numero_ro} · ${r.patente} ${r.nome}` }),
    campo('Motivo (o policial vê)', mot), err,
    el('div', { class: 'row' }, el('button', { class: 'btn danger', type: 'button', text: 'Recusar', onclick: async () => { if (mot.value.trim().length < 3) return (err.textContent = 'Escreva o motivo para o policial saber o que aconteceu.'); fecharSheet(); await fn(mot.value.trim()); } }),
      el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
  setTimeout(() => mot.focus(), 60);
}

const REGRAS_PADRAO = 'Patrulhe em Bahamas e registre aqui cada R.O. com detidos.\n- Vale só ocorrência em Bahamas, dentro do período do evento.\n- O crédito é de quem abriu o R.O. no tablet.\n- Anexe as fotos no tópico do R.O. no Discord da polícia e cole o link aqui.\n- Cada registro é conferido pela Coordenação antes de contar no ranking.';
function editarEvento(e) {
  const ini0 = new Date(); ini0.setDate(ini0.getDate() + 1); ini0.setHours(18, 0, 0, 0);
  const fim0 = new Date(ini0); fim0.setDate(fim0.getDate() + 7); fim0.setHours(23, 59, 0, 0);
  const v = e || { nome: 'Operação Bahamas', regiao: 'Bahamas', inicio: ini0.toISOString(), fim: fim0.toISOString(), prazo_horas: 24, criterio: 'DETIDOS', ranking_publico: true, status: 'RASCUNHO', premiacao: '', descricao: REGRAS_PADRAO };
  const nome = el('input', { type: 'text', maxlength: '80', value: v.nome }), regiao = el('input', { type: 'text', maxlength: '40', value: v.regiao });
  const ini = el('input', { type: 'datetime-local', value: localDe(v.inicio) }), fim = el('input', { type: 'datetime-local', value: localDe(v.fim) });
  const prazo = el('input', { type: 'number', min: '0', max: '168', value: String(v.prazo_horas) });
  const crit = el('select', {}, opt('DETIDOS', 'Mais detidos (desempate: mais R.O.s)', v.criterio === 'DETIDOS'), opt('ROS', 'Mais R.O.s (desempate: mais detidos)', v.criterio === 'ROS'));
  const st = el('select', {}, Object.entries(EV_ST).map(([k, [, t]]) => opt(k, t, v.status === k)));
  const pub = el('input', { type: 'checkbox' }); pub.checked = !!v.ranking_publico;
  const prem = el('textarea', { rows: '2', maxlength: '1000' }); prem.value = v.premiacao;
  const regras = el('textarea', { rows: '7', maxlength: '4000' }); regras.value = v.descricao;
  const err = el('div', { class: 'err' });
  const salvar = async () => {
    err.textContent = '';
    const d = { ...(e || {}), nome: nome.value.trim(), regiao: regiao.value.trim(), inicio: new Date(ini.value).toISOString(), fim: new Date(fim.value).toISOString(), prazo_horas: Math.max(0, Math.min(168, Number(prazo.value) || 0)),
      criterio: crit.value, status: st.value, ranking_publico: pub.checked, premiacao: prem.value.trim(), descricao: regras.value.trim() };
    if (d.nome.length < 3) return (err.textContent = 'Dê um nome ao evento (pelo menos 3 letras).');
    if (d.regiao.length < 2) return (err.textContent = 'Informe a região.');
    if (!(new Date(d.fim) > new Date(d.inicio))) return (err.textContent = 'O fim precisa ser depois do início.');
    try { const s = await db.salvarEvento(d); fecharSheet(); toast('Evento salvo'); if (location.hash === '#/evento/gerir/' + s.id) telaPublica('evento'); else location.hash = '#/evento/gerir/' + s.id; } catch (x) { err.textContent = msg(x); }
  };
  const pe = el('div', { class: 'row' }, el('button', { class: 'btn acc', type: 'button', text: 'Salvar', onclick: salvar }), el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet }));
  if (e) pe.append(el('button', { class: 'btn danger', type: 'button', text: 'Excluir evento', style: { marginLeft: 'auto' }, onclick: () => confirmar(pe.parentNode, `Excluir "${e.nome}" e todos os registros dele? Isso não pode ser desfeito. Para só parar de receber registros, use "Encerrar evento".`, 'Sim, excluir', async () => { await db.excluirEvento(e.id); fecharSheet(); toast('Evento excluído'); location.hash = '#/evento/gerir'; }) }));
  abrirSheet(el('span', { class: 'eyebrow', text: e ? 'Editar evento' : 'Novo evento' }), el('h2', { text: e ? e.nome : 'Novo evento' }),
    el('div', { class: 'grid2' }, campo('Nome', nome), campo('Região', regiao, 'Aparece no formulário: "Local em …".'),
      campo('Início', ini), campo('Fim', fim),
      campo('Prazo para registrar (horas depois do fim)', prazo, 'Dá tempo de registrar as últimas ocorrências.'), campo('Critério do ranking', crit),
      campo('Situação', st, 'Rascunho não aparece para os policiais. Ativo recebe registros dentro do período.'),
      el('label', { class: 'f', style: { alignContent: 'start' } }, 'Ranking', el('span', { class: 'row', style: { gap: '8px', fontWeight: '500' } }, pub, 'Mostrar o ranking para os policiais'))),
    campo('Premiação', prem, 'Ex.: 1º lugar: R$ 100.000 · 2º: R$ 50.000 (dinheiro do jogo).'),
    campo('Regras', regras, 'Linhas que começam com "- " viram uma lista.'), err, pe);
  $('#sheet-in').classList.add('largo');
}

/* ====================================================== editor de cursos */
async function telaEditor(app) {
  const minhas = S.areas.filter(a => temPerm('cursos.editar', a.id));
  if (!minhas.length) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem acesso' }), el('span', { text: 'Seu perfil não inclui editar cursos em nenhuma área.' }))); return; }
  const [mats, qs, crs] = await Promise.all([db.materiais(), db.questoes(), db.criterios()]);
  const conta = (l, cid, f) => l.filter(x => x.curso_id === cid && (!f || x[f])).length;
  const criaveis = minhas.filter(a => criaCurso(a.id));
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Gestão' }), el('h1', { text: 'Editor de cursos' })),
    criaveis.length ? el('button', { class: 'btn acc', type: 'button', text: '+ Novo curso', onclick: () => editarCurso({ area_id: criaveis[0].id, nome: '', sigla: '', descricao: '', duracao_min: 60, vagas_padrao: 10, cor: '#2a5aa8', ativo: true, nota_minima: 7, mostrar_nota: false }) }) : null));
  app.append(el('p', { class: 'small muted', style: { marginTop: '-6px', marginBottom: '16px' }, text: coord() ? 'Coordenação Geral: você edita os cursos de todas as áreas e unidades.'
    : minhasUnidades().length ? `Você edita os cursos de ${nomesUnidades(minhasUnidades())} (áreas ${minhas.map(a => a.nome).join(' e ')}). Os cursos de outras unidades aparecem só para leitura.`
    : 'A Coordenação Geral ainda não marcou a sua unidade em Pessoas: até lá, você só vê os cursos.' }));
  minhas.forEach(a => {
    const lst = S.cursos.filter(c => c.area_id === a.id).sort((x, y) => editaCurso(y) - editaCurso(x));
    const tb = el('tbody');
    lst.forEach(c => {
      const ir = (aba, t) => el('a', { class: 'btn ghost sm', href: `#/curso/${c.id}?aba=${aba}`, text: t });
      const nm = conta(mats, c.id), nq = conta(qs, c.id, 'ativa'), nc = conta(crs, c.id, 'ativo');
      tb.append(el('tr', {},
        el('td', {}, el('div', { class: 'row', style: { gap: '8px', flexWrap: 'nowrap' } }, el('span', { class: 'dotc', style: { '--c': c.cor } }), el('div', {}, el('strong', { text: c.nome }), el('div', { class: 'small muted', text: `${c.sigla || '—'} · nota mínima ${fmtNota(c.nota_minima ?? 7)}${c.ativo ? '' : ' · inativo'}` })))),
        el('td', {}, pillsUnidades(unidadesDoCurso(c.id), 'nenhuma')),
        el('td', { class: 'mono', text: String(nm) }), el('td', { class: 'mono', text: String(nq) }), el('td', { class: 'mono', text: nc ? String(nc) : '—' }),
        el('td', {}, editaCurso(c) ? el('div', { class: 'row', style: { gap: '6px' } }, el('a', { class: 'btn acc sm', href: `#/curso/${c.id}?aba=material`, text: '✎ Material' }), ir('questoes', 'Teórica'), ir('pratica', 'Prática'), ir('historico', 'Histórico'), el('a', { class: 'btn ghost sm', href: linkPrevia(c.id), text: '👁 Prévia' }),
          el('button', { class: 'btn ghost sm', type: 'button', text: 'Dados', onclick: () => editarCurso(c) }))
          : el('div', { class: 'row', style: { gap: '6px' } }, el('a', { class: 'btn ghost sm', href: `#/curso/${c.id}?aba=material`, text: 'Ver' }), el('a', { class: 'btn ghost sm', href: linkPrevia(c.id), text: '👁 Prévia' }),
            el('span', { class: 'small muted', text: 'Somente leitura' })))));
    });
    if (!lst.length) tb.append(el('tr', {}, el('td', { colspan: '6', class: 'empty', text: 'Nenhum curso nesta área. Use "+ Novo curso".' })));
    app.append(el('section', { class: 'panel stack', style: { marginBottom: '16px' } },
      el('div', { class: 'row' }, el('h2', {}, el('span', { class: 'dotc', style: { '--c': a.cor } }), a.nome), el('span', { class: 'small muted', text: a.descricao })),
      el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Curso', 'Unidades', 'Tópicos', 'Questões ativas', 'Critérios práticos', 'Editar'].map(h => el('th', { text: h })))), tb))));
  });
  app.append(el('div', { class: 'note n-info' }, el('b', { text: 'Como funciona' }), el('span', { text: 'Cada curso tem material de estudo (com imagens, vídeos e importação do Word), avaliação teórica, avaliação prática e histórico de alterações. O que você salva aqui é o que o aluno recebe quando o instrutor libera na aula.' })));
}
/* ============================================================== cursos */
async function telaCursos(app) {
  const podeCriar = S.areas.filter(a => criaCurso(a.id));
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Catálogo' }), el('h1', { text: 'Cursos' })),
    podeCriar.length ? el('button', { class: 'btn acc', type: 'button', text: '+ Novo curso', onclick: () => editarCurso({ area_id: podeCriar[0].id, nome: '', sigla: '', descricao: '', duracao_min: 60, vagas_padrao: 10, cor: '#2a5aa8', ativo: true, nota_minima: 7, mostrar_nota: false }) }) : null));
  S.areas.forEach(a => {
    const lst = S.cursos.filter(c => c.area_id === a.id);
    app.append(el('section', { class: 'stack', style: { marginBottom: '22px', gap: '10px' } },
      el('div', { class: 'row' }, el('h2', {}, el('span', { class: 'dotc', style: { '--c': a.cor } }), a.nome), el('span', { class: 'small muted', text: a.descricao })),
      lst.length ? el('div', { class: 'cards' }, lst.map(c => el('div', { class: 'card' + (c.ativo ? '' : ' off'), style: { '--c': c.cor } },
        el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('h3', { text: c.nome }), el('span', { class: 'pill ' + (c.ativo ? 'p-ok' : 'p-off'), text: c.ativo ? 'Ativo' : 'Inativo' })),
        el('span', { class: 'small muted', text: c.descricao || 'Sem descrição.' }),
        el('span', { class: 'sub', text: `${c.sigla ? c.sigla + ' · ' : ''}${c.duracao_min} min · ${c.vagas_padrao} vagas por turma` }),
        pillsUnidades(unidadesDoCurso(c.id), 'Sem unidade responsável'),
        el('div', { class: 'row' }, el('a', { class: 'btn sm' + (editaCurso(c) ? ' acc' : ''), href: '#/curso/' + c.id, text: editaCurso(c) ? '✎ Editar conteúdo e avaliações' : 'Ver conteúdo' }), programa(a.id) && c.ativo ? el('a', { class: 'btn ghost sm', href: '#/agenda', text: 'Ver na agenda', onclick: () => { A.curso = c.id; A.area = ''; } }) : null, editaCurso(c) ? el('button', { class: 'btn ghost sm', type: 'button', text: 'Editar', onclick: () => editarCurso(c) }) : null))))
        : el('div', { class: 'empty panel', text: 'Nenhum curso nesta área ainda.' })));
  });
}
function editarCurso(c) {
  const areas = S.areas.filter(a => (c.id ? temPerm('cursos.editar', a.id) : criaCurso(a.id)) || a.id === c.area_id);
  // unidades responsáveis: Coordenação marca qualquer uma; os outros acrescentam qualquer uma, mas só tiram as suas
  const minhas = minhasUnidades(), atuais = c.id ? unidadesDoCurso(c.id) : (coord() ? [] : minhas.slice(0, 1));
  const cxUn = S.unidades.map(u => { const ck = el('input', { type: 'checkbox', value: u.id, checked: atuais.includes(u.id) ? 'checked' : null, disabled: !coord() && atuais.includes(u.id) && !minhas.includes(u.id) && !!c.id });
    return [u, ck, el('label', { class: 'check', title: ck.disabled ? 'Só a Coordenação Geral tira outra unidade do curso.' : null }, ck, u.nome, minhas.includes(u.id) ? el('span', { class: 'small muted', text: ' (sua)' }) : null)]; });
  const blocoUn = el('fieldset', { style: { border: '1px solid var(--line, rgba(128,128,128,.25))', borderRadius: '10px', padding: '10px 14px', margin: '0' } },
    el('legend', { class: 'eyebrow', style: { padding: '0 6px' }, text: 'Unidades responsáveis (quem edita)' }),
    S.unidades.length ? el('div', { class: 'row', style: { gap: '14px', flexWrap: 'wrap' } }, cxUn.map(([, , l]) => l)) : el('p', { class: 'small muted', text: 'Nenhuma unidade cadastrada. A Coordenação Geral cadastra em Cargos e perfis.' }),
    el('p', { class: 'small muted', style: { margin: '6px 0 0' }, text: coord() ? 'Só quem é de uma unidade marcada (e tem "Editar cursos" na área) edita o curso. Sem unidade, só a Coordenação Geral edita. Todos da equipe continuam vendo.'
      : 'Só quem é de uma unidade marcada edita o curso. Você pode dividir o curso com outra unidade, mas precisa manter a sua; tirar outra unidade é da Coordenação Geral.' }));
  const f = { area: el('select', {}, areas.map(a => opt(a.id, a.nome, a.id === c.area_id))), nome: el('input', { type: 'text', maxlength: '80', value: c.nome }), sigla: el('input', { type: 'text', maxlength: '10', value: c.sigla }),
    desc: el('textarea', { rows: '3', maxlength: '400' }), dur: el('input', { type: 'number', min: '10', max: '600', value: c.duracao_min }), vagas: el('input', { type: 'number', min: '1', max: '200', value: c.vagas_padrao }),
    cor: el('input', { type: 'color', value: c.cor, style: { height: '40px', width: '100%' } }), ativo: el('input', { type: 'checkbox', checked: c.ativo ? 'checked' : null }),
    min: el('input', { type: 'number', min: '0', max: '10', step: '0.5', value: c.nota_minima ?? 7 }), ver: el('input', { type: 'checkbox', checked: c.mostrar_nota ? 'checked' : null }) };
  f.desc.value = c.descricao || '';
  const err = el('div', { class: 'err' });
  abrirSheet(el('h2', { text: c.id ? 'Editar curso' : 'Novo curso' }),
    el('div', { class: 'grid2' }, campo('Área', f.area), campo('Nome', f.nome), campo('Sigla', f.sigla), campo('Cor na agenda', f.cor), campo('Duração padrão (min)', f.dur), campo('Vagas padrão', f.vagas), campo('Nota mínima para aprovar (0 a 10)', f.min)),
    blocoUn, campo('Descrição (entra no anúncio como {descricao})', f.desc), el('label', { class: 'check' }, f.ativo, 'Ativo (aparece para programar)'), el('label', { class: 'check' }, f.ver, 'O aluno vê a própria nota ao enviar a avaliação teórica'), err,
    el('div', { class: 'row' }, el('button', { class: 'btn acc', type: 'button', text: 'Salvar curso', onclick: async () => {
      err.textContent = '';
      if (!f.nome.value.trim()) return (err.textContent = 'Dê um nome ao curso.');
      const un = cxUn.filter(([, ck]) => ck.checked).map(([u]) => u.id), mudouUn = un.slice().sort().join() !== atuais.slice().sort().join() || !c.id;
      if (!coord() && !un.some(u => minhas.includes(u))) return (err.textContent = `Marque a sua unidade (${nomesUnidades(minhas) || 'nenhuma: peça à Coordenação Geral para marcar a sua em Pessoas'}).`);
      try { const salvo = await db.salvarCurso({ ...(c.id ? { id: c.id } : {}), area_id: f.area.value, nome: f.nome.value.trim(), sigla: f.sigla.value.trim(), descricao: f.desc.value.trim(), duracao_min: Number(f.dur.value) || 60, vagas_padrao: Number(f.vagas.value) || 10, cor: f.cor.value, ativo: f.ativo.checked, nota_minima: Number(f.min.value) || 0, mostrar_nota: f.ver.checked });
        if (mudouUn && salvo && salvo.id && (un.length || c.id)) await db.definirUnidadesCurso(salvo.id, un);
        [S.cursos, S.cursoUnidades] = await Promise.all([db.cursos(), db.cursoUnidades()]); fecharSheet(); toast(c.id ? 'Curso salvo' : 'Curso criado. Agora monte o material e as avaliações.');
        if (!c.id && salvo && salvo.id) location.hash = `#/curso/${salvo.id}?aba=material`; else rotear(); } catch (e) { err.textContent = msg(e); }
    } }), el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
}

/* ======================================================= modelos de anúncio */
async function telaAnuncios(app, id) {
  const podeEditar = (m) => coord() || (m.area_id && temPerm('anuncios.gerir', m.area_id)) || (m.curso_id && temPerm('anuncios.gerir', curso(m.curso_id).area_id));
  const escopos = () => [coord() && ['', 'Todas as áreas'], ...S.areas.filter(a => temPerm('anuncios.gerir', a.id)).map(a => ['a:' + a.id, 'Área: ' + a.nome]), ...S.cursos.filter(c => temPerm('anuncios.gerir', c.area_id)).map(c => ['c:' + c.id, 'Curso: ' + c.nome])].filter(Boolean);
  const escopoDe = (m) => (m.curso_id ? 'c:' + m.curso_id : m.area_id ? 'a:' + m.area_id : '');
  const rotEscopo = (m) => (m.curso_id ? 'Curso: ' + curso(m.curso_id).nome : m.area_id ? 'Área: ' + area(m.area_id).nome : 'Todas as áreas');
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Discord' }), el('h1', { text: 'Modelos de anúncio' })),
    escopos().length ? el('a', { class: 'btn acc', href: '#/anuncios/novo', text: '+ Novo modelo' }) : null));
  app.append(el('p', { class: 'muted', style: { marginBottom: '14px', maxWidth: '70ch' }, text: 'Ao programar uma turma, o anúncio é gerado a partir do modelo mais específico: primeiro o do curso, depois o da área, depois o geral. Use as variáveis entre chaves; elas são trocadas pelos dados da turma.' }));
  const lista = el('div', { class: 'cards', style: { marginBottom: '20px' } }, S.modelos.map(m => el('a', { class: 'card', href: '#/anuncios/' + m.id, style: { textDecoration: 'none', color: 'inherit', '--c': m.id === id ? 'var(--accent)' : 'var(--line)' } },
    el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('h3', { text: m.nome }), m.padrao ? el('span', { class: 'pill p-ok', text: 'Padrão' }) : null),
    el('span', { class: 'sub', text: rotEscopo(m) }), el('span', { class: 'small muted', text: m.conteudo.split('\n').find(l => l.trim()) || '' }))));
  if (!S.modelos.length) lista.append(el('div', { class: 'empty panel', text: 'Nenhum modelo ainda.' }));
  app.append(lista);
  if (!id) return;
  const m = id === 'novo' ? { nome: '', conteudo: S.modelos[0] ? S.modelos[0].conteudo : '# 📢 {curso}\n', area_id: null, curso_id: null, padrao: false } : S.modelos.find(x => x.id === id);
  if (!m) return;
  const edita = id === 'novo' || podeEditar(m);
  const prox = (await db.turmas(new Date().toISOString(), new Date(Date.now() + 60 * 864e5).toISOString())).find(t => t.status === 'AGENDADA');
  const exemplo = prox ? await varsDaTurma(prox) : { curso: 'Modulação e Mapeamento', area: 'Cursos', descricao: 'Descrição do curso.', inicio: new Date(Date.now() + 864e5).toISOString(), fim: new Date(Date.now() + 864e5 + 36e5).toISOString(), instrutor: 'Cabo Exemplo', local: 'Sala de briefing', vagas: 12, link: 'https://exemplo/inscricao.html?t=…', cargo_id: '1' };
  const nome = el('input', { type: 'text', maxlength: '60', value: m.nome, disabled: !edita });
  const esc = el('select', { disabled: !edita }, (edita ? escopos() : [[escopoDe(m), rotEscopo(m)]]).map(([v, t]) => opt(v, t, v === escopoDe(m))));
  const padrao = el('input', { type: 'checkbox', checked: m.padrao ? 'checked' : null, disabled: !edita });
  const ed = editorAnuncio({ valor: m.conteudo, vars: exemplo, nomes: { cargo: 'cargo da área' } });
  ed.ta.disabled = !edita;
  const err = el('div', { class: 'err' }), sec = el('section', { class: 'panel stack' });
  sec.append(el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('h2', { text: id === 'novo' ? 'Novo modelo' : 'Editar modelo' }), el('span', { class: 'small muted', text: prox ? `Prévia com a turma de ${curso(prox.curso_id).nome} em ${dataCurta(new Date(prox.inicio))}` : 'Prévia com dados de exemplo' })),
    el('div', { class: 'grid3' }, campo('Nome do modelo', nome), campo('Vale para', esc), el('label', { class: 'check', style: { alignSelf: 'end', paddingBottom: '10px' } }, padrao, 'Modelo padrão deste escopo')),
    ed.box, err,
    edita ? el('div', { class: 'row' },
      el('button', { class: 'btn acc', type: 'button', text: 'Salvar modelo', onclick: async () => {
        err.textContent = '';
        if (!nome.value.trim()) return (err.textContent = 'Dê um nome ao modelo.');
        if (ed.ta.value.length > 2000) return (err.textContent = 'O Discord aceita até 2000 caracteres.');
        const [tipo, ref] = esc.value ? esc.value.split(':') : ['', null];
        try {
          const salvo = await db.salvarModelo({ ...(m.id ? { id: m.id } : {}), nome: nome.value.trim(), conteudo: ed.ta.value, padrao: padrao.checked, area_id: tipo === 'a' ? ref : null, curso_id: tipo === 'c' ? ref : null });
          if (padrao.checked) for (const o of S.modelos) if (o.id !== salvo.id && o.padrao && escopoDe(o) === esc.value && podeEditar(o)) await db.salvarModelo({ id: o.id, padrao: false, nome: o.nome, conteudo: o.conteudo, area_id: o.area_id, curso_id: o.curso_id });
          S.modelos = await db.modelos(); toast('Modelo salvo'); location.hash = '#/anuncios/' + salvo.id; if (m.id) rotear();
        } catch (e) { err.textContent = msg(e); }
      } }),
      m.id ? el('button', { class: 'btn danger', type: 'button', text: 'Excluir modelo', onclick: () => confirmar(sec, `Excluir o modelo "${m.nome}"?`, 'Sim, excluir', async () => { await db.excluirModelo(m.id); S.modelos = await db.modelos(); location.hash = '#/anuncios'; }) }) : null)
      : el('p', { class: 'small muted', text: 'Seu perfil não inclui editar os modelos de anúncio desta área.' }));
  app.append(sec);
  return () => sec.scrollIntoView({ block: 'start' });
}

/* ============================================================== equipe */
/* ================================================================ equipe de cursos */
// A equipe de instrução de cada área de cursos (perfil por área). Cargos da plataforma ficam em Pessoas.
async function telaEquipe(app) {
  const aprova = temPermAlgum('equipe.aprovar'), monta = temPermAlgum('equipe.gerir');
  if (!(aprova || monta)) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem permissão' }), el('span', { text: 'Seu perfil não inclui a gestão da equipe.' }))); return; }
  const busca = el('input', { type: 'search', placeholder: 'Buscar por nome, usuário ou passaporte', style: { maxWidth: '360px' } });
  const pend = S.perfis.filter(p => p.status === 'PENDENTE');
  const mostrarTodos = el('input', { type: 'checkbox' });
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: coord() ? 'Coordenação Geral' : 'Gestão da equipe' }), el('h1', { text: 'Equipe' })), busca));
  app.append(el('div', { class: 'kpis', style: { marginBottom: '16px' } }, [['Ativos', S.perfis.filter(p => p.status === 'ATIVO').length], aprova && ['Aguardando aprovação', pend.length], ...S.areas.map(a => ['Equipe · ' + a.nome, S.membros.filter(m => m.area_id === a.id).length])].filter(Boolean).map(([t, v]) => kpi(t, v))));
  const tb = el('tbody');
  app.append(el('label', { class: 'check', style: { marginBottom: '10px' } }, mostrarTodos, 'Mostrar também quem ainda não é da equipe (para incluir alguém numa área)'));
  app.append(el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Nome', 'Passaporte', 'Situação', ...S.areas.map(a => a.nome), ''].map(h => el('th', { text: h })))), tb)));
  app.append(el('p', { class: 'small muted', style: { marginTop: '10px' }, text: 'Cada pessoa recebe um perfil de permissão em cada área (escolha no seletor da coluna da área). Depois, o botão ⚙ ao lado dá ou tira permissões só daquela pessoa, naquela área. Quem é da Coordenação Geral tem todas as permissões e não precisa de perfil. '
    + (coord() ? 'Os perfis (Supervisor, Instrutor, Estagiário e os que você criar) são editados em Cargos e perfis. Coordenação Geral e cargos da plataforma são dados em Pessoas.' : 'Você só atribui perfis e permissões que você também tem, e não nomeia quem monta equipe: isso é da Coordenação Geral.') }));

  // as mesmas regras do banco (posso_atribuir / posso_mexer_membro), para a tela já mostrar só o que é possível
  const cabe = (a, perms) => coord() || (temPerm('equipe.gerir', a) && perms.every(x => temPerm(x, a)) && !perms.includes('equipe.gerir'));
  const possoMexer = (p, a) => coord() || (p.id !== S.eu.id && !p.coordenador && temPerm('equipe.gerir', a) && cabe(a, permsDe(p.id, a)));
  const recarregar = async () => { [S.perfis, S.membros] = await Promise.all([db.perfis(), db.membros()]); montarBarra(); marcarNav('equipe'); desenhar(); };

  function desenhar() {
    const qy = busca.value.trim().toLowerCase(); tb.textContent = '';
    const ordem = { PENDENTE: 0, ATIVO: 1, BLOQUEADO: 2 };
    const daEquipe = (p) => p.coordenador || S.membros.some(m => m.perfil_id === p.id) || p.status === 'PENDENTE';
    S.perfis.filter(p => mostrarTodos.checked || qy || daEquipe(p)).filter(p => !qy || [p.nome, p.usuario, p.passaporte].some(x => String(x || '').toLowerCase().includes(qy))).sort((x, y) => ordem[x.status] - ordem[y.status] || x.nome.localeCompare(y.nome)).forEach(p => {
      const st = { ATIVO: ['p-ok', 'Ativo'], PENDENTE: ['p-warn', 'Aguardando'], BLOQUEADO: ['p-bad', 'Bloqueado'] }[p.status];
      const eu = p.id === S.eu.id;
      const tr = el('tr', {}, el('td', {}, el('strong', { text: `${p.patente} ${p.nome}` }), el('span', { class: 'sub', text: `${p.ro_id ? 'cadastro da Plataforma' : '@' + p.usuario + ' (conta antiga)'}${p.discord_id ? ' · Discord ✓' : ''}${eu ? ' · você' : ''}${p.coordenador ? ' · Coordenação Geral: todas as permissões' : ''}` })),
        el('td', { class: 'mono', text: p.passaporte || '—' }), el('td', {}, el('span', { class: 'pill ' + st[0], text: st[1] })));
      S.areas.forEach(a => {
        const m = membroDe(p.id, a.id);
        const pode = !eu && p.status === 'ATIVO' && possoMexer(p, a.id);
        const opcoes = S.permPerfis.filter(t => t.escopo !== 'PLATAFORMA').filter(t => cabe(a.id, t.permissoes) || (m && m.perfil_permissao_id === t.id));
        const s = el('select', { disabled: !pode, 'aria-label': `Perfil de ${p.nome} em ${a.nome}`, style: { minWidth: '130px' } }, opt('', '—'), opcoes.map(t => opt(t.id, t.nome, m && m.perfil_permissao_id === t.id)));
        s.addEventListener('change', async () => {
          try { await db.definirMembro(p.id, a.id, s.value || null); S.membros = await db.membros(); toast(s.value ? `${p.nome}: ${tplDe(s.value).nome} em ${a.nome}${personalizado(m) ? ' (ajustes individuais zerados)' : ''}` : `${p.nome} saiu de ${a.nome}`); desenhar(); }
          catch (e) { toast(msg(e)); desenhar(); }
        });
        const porque = eu ? (coord() ? 'Você é da Coordenação Geral e já tem todas as permissões.' : 'Ninguém altera as próprias permissões.')
          : p.status !== 'ATIVO' ? 'Aprove o acesso desta pessoa primeiro.' : !m ? 'Escolha um perfil nesta área primeiro; depois o ⚙ ajusta as permissões só desta pessoa.'
          : !pode ? 'Você não pode alterar as permissões desta pessoa.' : `Personalizar as permissões de ${p.nome} em ${a.nome}`;
        const aj = el('button', { class: 'btn sm ' + (personalizado(m) ? 'acc' : 'ghost'), type: 'button', text: personalizado(m) ? '⚙ ajustado' : '⚙', disabled: !(m && pode),
          title: porque, 'aria-label': porque, onclick: () => personalizarMembro(p, a, m, cabe, async () => { S.membros = await db.membros(); desenhar(); }) });
        tr.append(el('td', {}, el('div', { class: 'row', style: { gap: '6px', flexWrap: 'nowrap' } }, s, aj)));
      });
      const acoes = el('div', { class: 'row', style: { flexWrap: 'nowrap' } });
      const muda = (status, t) => el('button', { class: 'btn sm ' + (status === 'BLOQUEADO' ? 'danger' : status === 'ATIVO' && p.status === 'PENDENTE' ? 'acc' : 'ghost'), type: 'button', text: t,
        onclick: async () => { try { await db.atualizarPerfil(p.id, { status }); await recarregar(); toast(`${p.nome}: ${{ ATIVO: 'ativo', BLOQUEADO: 'bloqueado' }[status]}`); } catch (e) { toast(msg(e)); } } });
      if (!eu && aprova && !(p.coordenador && !coord())) {
        if (p.status === 'PENDENTE') acoes.append(muda('ATIVO', 'Aprovar'), muda('BLOQUEADO', 'Recusar'));
        else if (p.status === 'ATIVO') acoes.append(muda('BLOQUEADO', 'Bloquear'));
        else acoes.append(muda('ATIVO', 'Reativar'));
      }
      if (!eu && coord()) acoes.append(el('button', { class: 'btn sm danger', type: 'button', text: 'Excluir', title: 'Apaga o acesso desta pessoa à plataforma. Quem já deu aula não pode ser excluído (use Bloquear).',
        onclick: (ev) => confirmar(ev.target.closest('.tbl-wrap').parentNode, `Excluir ${p.patente} ${p.nome} (@${p.usuario}) da plataforma? O login e as funções dele são apagados e isso não pode ser desfeito. Quem já deu aula não pode ser excluído: nesse caso, use Bloquear.`, 'Excluir pessoa',
          async () => { await db.pessoaExcluir(p.id, p.ro_id || null); await recarregar(); toast(`${p.nome} foi excluído da plataforma`); }) }));
      tr.append(el('td', {}, acoes)); tb.append(tr);
    });
    if (!tb.children.length) tb.append(el('tr', {}, el('td', { colspan: String(4 + S.areas.length), class: 'empty', text: 'Ninguém encontrado.' })));
  }
  busca.addEventListener('input', desenhar); mostrarTodos.addEventListener('change', desenhar); desenhar();
}

/* ================================================================ pessoas */
// Todo mundo da plataforma numa lista só: cadastros de policial (passaporte e senha) e contas antigas da equipe.
// Na ficha de cada pessoa: acesso (bloquear, senha), cargo na plataforma e perfil em cada área de cursos.
const PS = { busca: '', filtro: 'todos' };
const situacaoPessoa = (x) => (x.ro_id ? x.ro_status : x.perfil_status) || 'ATIVO';
const ST_PESSOA = { ATIVO: ['p-ok', 'Ativo'], PENDENTE: ['p-warn', 'Aguardando aprovação'], BLOQUEADO: ['p-bad', 'Bloqueado'] };
const contaAntiga = (x) => !!x.perfil_id && !x.ro_id;
const comCargo = (x) => x.coordenador || !!x.cargo_id || S.membros.some(m => m.perfil_id === x.perfil_id);
const equipeTexto = (x) => S.membros.filter(m => m.perfil_id === x.perfil_id).map(m => `${nomeTpl(m)} · ${area(m.area_id).nome}`).join(', ');

async function telaPessoas(app) {
  if (!vePessoas()) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem permissão' }), el('span', { text: 'Pessoas é da Coordenação Geral (e de quem ela der um cargo com essa permissão). A equipe de cada área de cursos fica em Equipe.' }))); return; }
  let lista = await db.pessoas();
  const busca = el('input', { type: 'search', placeholder: 'Buscar por nome, passaporte ou unidade', value: PS.busca, style: { maxWidth: '320px' } });
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Gestão da plataforma' }), el('h1', { text: 'Pessoas' })), busca));
  const kpis = el('div', { class: 'kpis', style: { marginBottom: '14px' } });
  app.append(kpis, el('div', { class: 'note n-info', style: { marginBottom: '14px' } }, el('b', { text: 'Como funciona' }),
    el('span', { text: 'Todo cadastro novo (página inicial, passaporte e senha) entra como policial: BPE Central, Gerador de R.O. e Eventos. Clique em uma pessoa para mudar o acesso, dar um cargo na plataforma (Coordenação Geral, Supervisão da plataforma e os que você criar em Cargos e perfis) ou incluí-la na equipe de instrução de uma área de cursos.' })));
  const filtros = el('div', { class: 'seg', role: 'group', 'aria-label': 'Filtrar pessoas', style: { marginBottom: '12px', flexWrap: 'wrap' } });
  const tb = el('tbody');
  app.append(filtros, el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Pessoa', 'Passaporte', 'Cargo', 'Unidade', 'Equipe de instrução', 'Situação', 'Último acesso', ''].map(h => el('th', { text: h })))), tb)));

  const recarregar = async (abrir) => {
    [lista, S.perfis, S.membros, S.perfisUnidades] = await Promise.all([db.pessoas(), db.perfis(), db.membros(), db.perfisUnidades().catch(() => S.perfisUnidades)]);
    S.eu = S.perfis.find(p => p.id === S.eu.id) || S.eu;
    montarBarra(); marcarNav('pessoas'); desenhar();
    if (abrir) { const x = lista.find(y => (abrir.perfil_id && y.perfil_id === abrir.perfil_id) || (abrir.ro_id && y.ro_id === abrir.ro_id)); if (x) fichaPessoa(x, lista, recarregar); else fecharSheet(); }
  };
  const FILTROS = [['todos', 'Todos', () => true], ['cargo', 'Com cargo', comCargo], ['policiais', 'Policiais', (x) => !comCargo(x) && !contaAntiga(x)],
    ['bloqueados', 'Bloqueados', (x) => situacaoPessoa(x) === 'BLOQUEADO'], ['antigas', 'Contas antigas da equipe', contaAntiga]];
  function desenhar() {
    PS.busca = busca.value;
    const qy = busca.value.trim().toLowerCase();
    kpis.replaceChildren(kpi('Cadastros', lista.filter(x => x.ro_id).length), kpi('Com cargo', lista.filter(comCargo).length), kpi('Bloqueados', lista.filter(x => situacaoPessoa(x) === 'BLOQUEADO').length),
      ...(lista.some(contaAntiga) ? [kpi('Contas antigas a unir', lista.filter(contaAntiga).length)] : []));
    filtros.replaceChildren(...FILTROS.filter(([k, , f]) => k !== 'antigas' || lista.some(f)).map(([k, t, f]) => el('button', { type: 'button', 'aria-pressed': String(PS.filtro === k), text: `${t} (${lista.filter(f).length})`, onclick: () => { PS.filtro = k; desenhar(); } })));
    const f = (FILTROS.find(([k]) => k === PS.filtro) || FILTROS[0])[2];
    const ordem = { PENDENTE: 0, ATIVO: 1, BLOQUEADO: 2 };
    tb.textContent = '';
    lista.filter(f).filter(x => !qy || [x.nome, x.passaporte, x.usuario, x.perfil_id ? nomesUnidades(unidadesDe(x.perfil_id)) : ''].some(v => String(v || '').toLowerCase().includes(qy)))
      .sort((a, b) => (ordem[situacaoPessoa(a)] - ordem[situacaoPessoa(b)]) || (comCargo(b) - comCargo(a)) || a.nome.localeCompare(b.nome))
      .forEach(x => {
        const st = ST_PESSOA[situacaoPessoa(x)] || ST_PESSOA.ATIVO, eu = x.perfil_id === S.eu.id;
        const abrir = () => fichaPessoa(x, lista, recarregar);
        tb.append(el('tr', { class: 'clicavel', style: { cursor: 'pointer' }, onclick: (e) => { if (!e.target.closest('button')) abrir(); } },
          el('td', {}, el('strong', { text: `${x.patente} ${x.nome}`.trim() }),
            el('span', { class: 'sub', text: [eu ? 'você' : null, contaAntiga(x) ? `conta antiga @${x.usuario}` : null, x.ro_id && !x.perfil_id ? 'ainda não entrou depois da conta única' : null, x.reentrada_liberada ? 'aguardando nova senha' : null].filter(Boolean).join(' · ') })),
          el('td', { class: 'mono', text: x.passaporte || '—' }),
          el('td', {}, el('span', { class: 'pill ' + (x.coordenador ? 'p-warn' : x.cargo_id ? 'p-info' : 'p-off'), text: nomeCargo(x) })),
          el('td', { class: 'small', text: x.perfil_id ? nomesUnidades(unidadesDe(x.perfil_id)) || '—' : '—' }),
          el('td', { class: 'small', text: equipeTexto(x) || '—' }),
          el('td', {}, el('span', { class: 'pill ' + st[0], text: st[1] })),
          el('td', { class: 'small', text: x.ultimo_acesso ? new Date(x.ultimo_acesso).toLocaleString('pt-BR') : '—' }),
          el('td', {}, el('button', { class: 'btn sm ghost', type: 'button', text: 'Abrir', onclick: abrir }))));
      });
    if (!tb.children.length) tb.append(el('tr', {}, el('td', { colspan: '8', class: 'empty', text: 'Ninguém encontrado.' })));
  }
  busca.addEventListener('input', desenhar); desenhar();
}

function fichaPessoa(x, lista, recarregar) {
  const eu = x.perfil_id === S.eu.id, sit = situacaoPessoa(x), st = ST_PESSOA[sit] || ST_PESSOA.ATIVO;
  const p = x.perfil_id ? perfil(x.perfil_id) : null;
  const err = el('div', { class: 'err' });
  const tenta = (fn, ok) => async (ev) => { err.textContent = ''; if (ev && ev.target) ev.target.disabled = true; try { await fn(); toast(ok); await recarregar(x); } catch (e) { err.textContent = msg(e); if (ev && ev.target) ev.target.disabled = false; } };
  const secao = (t, ...k) => el('section', { class: 'panel stack', style: { gap: '10px' } }, el('h3', { style: { margin: '0' }, text: t }), ...k);
  const nome = `${x.patente} ${x.nome}`.trim();

  // 1) acesso
  // sem ser da Coordenação, só em quem é só policial (o banco confere o mesmo: so_policial)
  const soPolicial = !comCargo(x);
  const podeSit = !eu && (coord() || (soPolicial && (temPermAlgum('pessoas.gerir') || (contaAntiga(x) && temPermAlgum('equipe.aprovar')))));
  const podeSenha = !!x.ro_id && !eu && (coord() || (soPolicial && (temPermAlgum('pessoas.gerir') || temPermAlgum('ro.gerir'))));
  const acoesAcesso = el('div', { class: 'row', style: { gap: '8px' } });
  if (podeSit) {
    if (sit === 'PENDENTE') acoesAcesso.append(el('button', { class: 'btn sm acc', type: 'button', text: 'Aprovar', onclick: tenta(() => db.pessoaSituacao(x.perfil_id, x.ro_id, 'ATIVO'), `${x.nome}: aprovado`) }),
      el('button', { class: 'btn sm danger', type: 'button', text: 'Recusar', onclick: tenta(() => db.pessoaSituacao(x.perfil_id, x.ro_id, 'BLOQUEADO'), `${x.nome}: recusado`) }));
    else if (sit === 'ATIVO') acoesAcesso.append(el('button', { class: 'btn sm danger', type: 'button', text: 'Bloquear', title: 'A pessoa deixa de entrar em toda a plataforma (Central, gerador, eventos e painel).', onclick: tenta(() => db.pessoaSituacao(x.perfil_id, x.ro_id, 'BLOQUEADO'), `${x.nome}: bloqueado`) }));
    else acoesAcesso.append(el('button', { class: 'btn sm', type: 'button', text: 'Desbloquear', onclick: tenta(() => db.pessoaSituacao(x.perfil_id, x.ro_id, 'ATIVO'), `${x.nome}: desbloqueado`) }));
  }
  if (podeSenha) acoesAcesso.append(x.reentrada_liberada ? el('span', { class: 'pill p-ok', text: 'Aguardando nova senha' })
    : el('button', { class: 'btn sm ghost', type: 'button', text: 'Redefinir senha', title: 'Use quando a pessoa esquecer a senha.', onclick: (ev) => confirmar(ev.target.closest('.panel'),
      `Redefinir a senha de ${nome}? No próximo acesso, ${x.nome} usa "Criar cadastro" com o mesmo passaporte e escolhe uma senha nova; os outros aparelhos são desconectados. Avise para fazer isso logo: até lá, quem usar esse passaporte primeiro define a senha.`, 'Redefinir senha',
      tenta(() => db.pessoaRedefinirSenha(x.ro_id), 'Pronto: no próximo acesso ela cria uma senha nova')) }));
  const blocoAcesso = secao('Acesso à plataforma',
    el('div', { class: 'row', style: { gap: '8px' } }, el('span', { class: 'pill ' + st[0], text: st[1] }),
      el('span', { class: 'small muted', text: x.ro_id ? `Cadastro em ${new Date(x.criado_em).toLocaleDateString('pt-BR')} · ${x.acessos} acesso(s) ao gerador · ${x.copias} relatório(s)` : `Conta antiga da equipe: entra com o usuário @${x.usuario}` })),
    acoesAcesso.children.length ? acoesAcesso : el('p', { class: 'small muted', text: eu ? 'Este é você.' : !soPolicial ? 'Só a Coordenação Geral muda o acesso de quem tem cargo ou é da equipe de cursos.' : 'Seu cargo não permite mudar o acesso desta pessoa.' }));

  // 2) cargo na plataforma (só a Coordenação Geral muda)
  const cargos = S.permPerfis.filter(t => t.escopo === 'PLATAFORMA');
  const podeCargo = coord() && !!x.perfil_id && !eu && sit !== 'BLOQUEADO';
  const atual = x.coordenador ? 'COORD' : (x.cargo_id || '');
  const opcoes = [['', 'Policial', 'BPE Central, Gerador de R.O. e Eventos. É o acesso de todo cadastro novo.', []],
    ['COORD', 'Coordenação Geral', 'Tudo: pessoas, cargos, cursos, eventos e BPE Central.', []],
    ...cargos.map(t => [t.id, t.nome, t.descricao, t.permissoes])];
  const nomeRadio = 'cargo-' + (x.perfil_id || x.ro_id);
  const blocoCargo = secao('Cargo na plataforma',
    el('div', { class: 'stack', style: { gap: '6px' } }, opcoes.map(([v, t, d, perms]) => {
      const r = el('input', { type: 'radio', name: nomeRadio, value: v, checked: v === atual ? 'checked' : null, disabled: !podeCargo });
      r.addEventListener('change', () => { if (!r.checked) return;
        const fazer = tenta(() => db.definirCargo(x.perfil_id, v === 'COORD', v === 'COORD' ? null : v || null), `${x.nome}: ${t}`);
        if (v !== 'COORD') return fazer();
        const antes = r.closest('.stack').querySelector(`input[value="${atual}"]`); if (antes) antes.checked = true; // só muda depois de confirmar
        confirmar(r.closest('.panel'), `Dar a Coordenação Geral a ${nome}? A pessoa passa a ter todas as permissões, inclusive dar cargos e excluir pessoas.`, 'Sim, dar Coordenação', fazer); });
      return el('label', { class: 'check', style: { alignItems: 'flex-start', opacity: podeCargo || v === atual ? null : '.6' } }, r,
        el('span', { class: 'stack', style: { gap: '2px' } }, el('b', { text: t }), el('small', { class: 'muted', style: { fontWeight: '400' }, text: d || '' }),
          perms.length ? el('span', { class: 'row', style: { gap: '4px', flexWrap: 'wrap' } }, perms.map(k => el('span', { class: 'pill p-info', style: { fontSize: '11px' }, text: PERM_ROT[k] || k }))) : null));
    })),
    !x.perfil_id ? el('p', { class: 'small muted', text: `${x.nome} ainda não entrou na plataforma depois da conta única. O cargo é liberado quando ${x.nome} entrar uma vez pela página inicial.` })
      : !coord() ? el('p', { class: 'small muted', text: 'Só a Coordenação Geral dá cargos na plataforma.' })
      : eu ? el('p', { class: 'small muted', text: 'Ninguém muda o próprio cargo.' }) : null,
    coord() ? el('p', { class: 'small muted' }, 'Crie ou edite cargos em ', el('a', { href: '#/permissoes', text: 'Cargos e perfis' }), '.') : null);

  // 2b) unidade(s) do BPE (só a Coordenação Geral marca): define de quais cursos a pessoa pode ser editora
  const podeUn = coord() && !!x.perfil_id;
  const minhasX = x.perfil_id ? unidadesDe(x.perfil_id) : [];
  const blocoUnidade = secao('Unidade no BPE',
    el('p', { class: 'small muted', text: 'Para editar ou criar um curso, a pessoa precisa de "Editar cursos" no perfil da área e ser de uma das unidades responsáveis pelo curso. Ver os cursos não depende da unidade.' }),
    S.unidades.length ? el('div', { class: 'row', style: { gap: '14px', flexWrap: 'wrap' } }, S.unidades.map(u => {
      const ck = el('input', { type: 'checkbox', checked: minhasX.includes(u.id) ? 'checked' : null, disabled: !podeUn });
      ck.addEventListener('change', tenta(() => db.definirUnidadesPessoa(x.perfil_id, S.unidades.filter(v => v.id === u.id ? ck.checked : minhasX.includes(v.id)).map(v => v.id)),
        `${x.nome}: ${ck.checked ? 'agora é da ' : 'saiu da '}${u.nome}`));
      return el('label', { class: 'check' }, ck, u.nome);
    })) : el('p', { class: 'small muted', text: 'Nenhuma unidade cadastrada.' }),
    !x.perfil_id ? el('p', { class: 'small muted', text: `Liberado depois que ${x.nome} entrar uma vez pela página inicial.` })
      : !coord() ? el('p', { class: 'small muted', text: 'Só a Coordenação Geral define a unidade.' }) : null,
    coord() ? el('p', { class: 'small muted' }, 'Cadastre ou renomeie unidades em ', el('a', { href: '#/permissoes', text: 'Cargos e perfis' }), '.') : null);

  // 3) equipe de instrução (perfil por área) — mesmas regras do banco (posso_atribuir / posso_mexer_membro)
  const cabe = (a, perms) => coord() || (temPerm('equipe.gerir', a) && perms.every(k => temPerm(k, a)) && !perms.includes('equipe.gerir'));
  const possoMexer = (a) => coord() || (!!p && p.id !== S.eu.id && !p.coordenador && temPerm('equipe.gerir', a) && cabe(a, permsDe(p.id, a)));
  const perfisArea = S.permPerfis.filter(t => t.escopo !== 'PLATAFORMA');
  const blocoEquipe = secao('Equipe de instrução (cursos)',
    el('p', { class: 'small muted', text: 'Perfil em cada área de cursos. O ⚙ dá ou tira permissões só desta pessoa, naquela área.' }),
    S.areas.length ? el('div', { class: 'stack', style: { gap: '8px' } }, S.areas.map(a => {
      const m = x.perfil_id ? membroDe(x.perfil_id, a.id) : null;
      const pode = !!p && !eu && p.status === 'ATIVO' && possoMexer(a.id);
      const ops = perfisArea.filter(t => cabe(a.id, t.permissoes) || (m && m.perfil_permissao_id === t.id));
      const sel = el('select', { disabled: !pode, 'aria-label': `Perfil de ${x.nome} em ${a.nome}`, style: { minWidth: '160px' } }, opt('', '— fora da área'), ops.map(t => opt(t.id, t.nome, m && m.perfil_permissao_id === t.id)));
      sel.addEventListener('change', tenta(() => db.definirMembro(x.perfil_id, a.id, sel.value || null), sel.value ? `${x.nome}: ${(tplDe(sel.value) || {}).nome} em ${a.nome}` : `${x.nome} saiu de ${a.nome}`));
      const porque = !p ? 'Liberado depois que a pessoa entrar uma vez.' : eu ? 'Ninguém altera as próprias permissões.' : p.status !== 'ATIVO' ? 'Desbloqueie ou aprove primeiro.' : !m ? 'Escolha um perfil nesta área primeiro.' : !pode ? 'Você não pode alterar as permissões desta pessoa.' : `Personalizar as permissões em ${a.nome}`;
      const aj = el('button', { class: 'btn sm ' + (personalizado(m) ? 'acc' : 'ghost'), type: 'button', text: personalizado(m) ? '⚙ ajustado' : '⚙', disabled: !(m && pode), title: porque, 'aria-label': porque,
        onclick: () => personalizarMembro(p, a, m, cabe, async () => { await recarregar(x); }) });
      return el('div', { class: 'row', style: { gap: '8px', flexWrap: 'nowrap' } }, el('span', { style: { minWidth: '90px' } }, el('span', { class: 'dot-cor', style: { display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', background: a.cor, marginRight: '6px' } }), a.nome), sel, aj);
    })) : el('p', { class: 'small muted', text: 'Nenhuma área de cursos criada.' }));

  // 4) unir conta antiga / excluir (Coordenação)
  const extra = [];
  if (coord() && contaAntiga(x)) {
    const cand = lista.filter(y => y.ro_id && (!y.perfil_id || (!y.coordenador && !y.cargo_id && !S.membros.some(m => m.perfil_id === y.perfil_id))));
    const mesmo = cand.find(y => String(y.passaporte).toUpperCase() === String(x.passaporte || '').trim().toUpperCase());
    const sel = el('select', { 'aria-label': 'Cadastro de policial' }, opt('', 'Escolha o cadastro de policial…'), cand.map(y => opt(y.ro_id, `${y.patente} ${y.nome} · ${y.passaporte}${y === mesmo ? ' (mesmo passaporte)' : ''}`, y === mesmo)));
    extra.push(secao('Unir ao cadastro de policial',
      el('p', { class: 'small muted', text: `Esta conta antiga (@${x.usuario}) ainda entra com usuário e senha. Unida ao cadastro de policial da mesma pessoa, ela passa a entrar só com passaporte e senha, mantendo cargo, áreas e o histórico de aulas. A própria pessoa também pode unir, entrando com o login antigo.` }),
      el('div', { class: 'row', style: { gap: '8px' } }, sel, el('button', { class: 'btn sm acc', type: 'button', text: 'Unir', onclick: (ev) => {
        if (!sel.value) return (err.textContent = 'Escolha o cadastro de policial.');
        const y = cand.find(z => z.ro_id === sel.value);
        confirmar(ev.target.closest('.panel'), `Unir a conta @${x.usuario} (${nome}) ao cadastro de ${y.patente} ${y.nome} (passaporte ${y.passaporte})? Confira se é a mesma pessoa.`, 'Sim, unir', tenta(() => db.pessoaUnir(x.perfil_id, y.ro_id), 'Contas unidas'));
      } }))));
  }
  if (coord() && !eu) extra.push(secao('Excluir da plataforma',
    el('p', { class: 'small muted', text: x.turmas ? `${x.nome} já deu aula (${x.turmas} turma(s)): para não perder o histórico, use Bloquear.` : 'Apaga o cadastro, a conta, os cargos e o histórico de uso do gerador. A pessoa pode se cadastrar de novo depois, como policial.' }),
    el('div', {}, el('button', { class: 'btn sm danger', type: 'button', text: 'Excluir pessoa', disabled: !!x.turmas, onclick: (ev) => confirmar(ev.target.closest('.panel'),
      `Excluir ${nome} (passaporte ${x.passaporte || '—'}) da plataforma? Isso não pode ser desfeito.`, 'Excluir pessoa', async () => { err.textContent = ''; try { await db.pessoaExcluir(x.perfil_id, x.ro_id); toast(`${x.nome} foi excluído da plataforma`); fecharSheet(); await recarregar(); } catch (e) { err.textContent = msg(e); } }) }))));

  abrirSheet(el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: `Passaporte ${x.passaporte || '—'}` }), el('h2', { style: { margin: '0' }, text: nome }),
      el('span', { class: 'small muted', text: [nomeCargo(x), x.perfil_id ? nomesUnidades(unidadesDe(x.perfil_id)) : null, equipeTexto(x), x.discord_id ? 'Discord ✓' : null].filter(Boolean).join(' · ') })),
    err, blocoAcesso, blocoCargo, blocoUnidade, blocoEquipe, ...extra,
    el('div', { class: 'row' }, el('button', { class: 'btn ghost', type: 'button', text: 'Fechar', onclick: fecharSheet })));
  $('#sheet-in').classList.add('largo');
}

// lista de caixinhas com o catálogo de permissões; marca = tem a permissão
// escopo 'PLATAFORMA': só as permissões de um cargo da plataforma; 'AREA': as de uma área de cursos
const permsDoEscopo = (escopo) => (escopo === 'PLATAFORMA' ? (k) => PERM_PLAT.includes(k) : (k) => !PERM_SO_PLAT.includes(k));
function caixasPermissoes(marcadas, { bloqueada = () => false, nota = () => null, escopo = 'AREA' } = {}) {
  const caixas = {}, vale = permsDoEscopo(escopo);
  const grupos = PERMISSOES.map(([g, l]) => [g, l.filter(([k]) => vale(k))]).filter(([, l]) => l.length);
  const box = el('div', { class: 'stack', style: { gap: '14px' } }, grupos.map(([grupo, lista]) => el('fieldset', { style: { border: '1px solid var(--line, rgba(128,128,128,.25))', borderRadius: '10px', padding: '10px 14px', margin: '0' } },
    el('legend', { class: 'eyebrow', style: { padding: '0 6px' }, text: grupo }),
    lista.map(([k, rot, desc]) => {
      const ck = el('input', { type: 'checkbox', checked: marcadas.includes(k) ? 'checked' : null, disabled: bloqueada(k) });
      caixas[k] = ck;
      return el('label', { class: 'check', style: { margin: '8px 0', opacity: bloqueada(k) ? '.55' : null } }, ck,
        el('span', { class: 'stack', style: { gap: '2px' } }, el('span', {}, rot, nota(k) ? el('span', { class: 'pill p-info', style: { marginLeft: '8px', fontSize: '11px' }, text: nota(k) }) : null), el('small', { class: 'muted', style: { fontWeight: '400' }, text: desc })));
    }))));
  return { box, marcadas: () => Object.entries(caixas).filter(([, c]) => c.checked).map(([k]) => k) };
}

function personalizarMembro(p, a, m, cabe, depois) {
  const t = tplDe(m.perfil_permissao_id) || { nome: 'Sem perfil', permissoes: [] };
  const base = t.permissoes;
  const efetivas = permsMembro(m);
  const err = el('div', { class: 'err' });
  // sem ser da Coordenação: só mexe no que ele próprio tem, e nunca em "equipe.gerir"
  const bloqueada = (k) => !coord() && (k === 'equipe.gerir' || !temPerm(k, a.id));
  const cx = caixasPermissoes(efetivas, { bloqueada, nota: (k) => (base.includes(k) ? 'do perfil' : null) });
  const resumo = el('p', { class: 'small muted' });
  const atualizaResumo = () => { const sel = cx.marcadas(); const ext = sel.filter(k => !base.includes(k)), rem = base.filter(k => !sel.includes(k));
    resumo.textContent = !ext.length && !rem.length ? `Igual ao perfil ${t.nome}.` : `Ajustes só desta pessoa: ${[...ext.map(k => '+ ' + PERM_ROT[k]), ...rem.map(k => '− ' + PERM_ROT[k])].join(' · ')}`; };
  cx.box.addEventListener('change', atualizaResumo); atualizaResumo();
  abrirSheet(el('h2', { text: `Permissões de ${p.patente} ${p.nome}` }),
    el('p', { class: 'small muted', text: `Área ${a.nome} · perfil ${t.nome}. Marque ou desmarque para dar ou tirar permissões só desta pessoa, nesta área. As marcadas "do perfil" vêm do perfil ${t.nome}.` }),
    cx.box, resumo, err,
    el('div', { class: 'row' },
      el('button', { class: 'btn acc', type: 'button', text: 'Salvar', onclick: async (ev) => {
        const sel = cx.marcadas(); const ext = sel.filter(k => !base.includes(k)), rem = base.filter(k => !sel.includes(k));
        if (!coord() && !cabe(a.id, sel)) return (err.textContent = 'Você só pode dar permissões que você também tem.');
        ev.target.disabled = true;
        try { await db.definirMembro(p.id, a.id, m.perfil_permissao_id, ext, rem); fecharSheet(); toast('Permissões salvas'); await depois(); }
        catch (e) { err.textContent = msg(e); ev.target.disabled = false; }
      } }),
      el('button', { class: 'btn ghost', type: 'button', text: `Voltar ao padrão do perfil`, onclick: async (ev) => {
        ev.target.disabled = true;
        try { await db.definirMembro(p.id, a.id, m.perfil_permissao_id, [], []); fecharSheet(); toast(`Voltou ao padrão do perfil ${t.nome}`); await depois(); }
        catch (e) { err.textContent = msg(e); ev.target.disabled = false; }
      } }),
      el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
}

/* ================================================= perfis de permissão */
async function telaPermissoes(app) {
  if (!coord()) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem permissão' }), el('span', { text: 'Só a Coordenação Geral edita cargos e perfis.' }))); return; }
  [S.permPerfis, S.unidades, S.perfisUnidades, S.cursoUnidades] = await Promise.all([db.permPerfis(), db.unidades().catch(() => []), db.perfisUnidades().catch(() => []), db.cursoUnidades().catch(() => [])]);
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Coordenação Geral' }), el('h1', { text: 'Cargos e perfis' }))));
  app.append(el('div', { class: 'note n-info', style: { marginBottom: '16px' } }, el('b', { text: 'Como funciona' }),
    el('span', { text: 'Um cargo ou perfil é um pacote de permissões. O cargo da plataforma vale em tudo (pessoas, BPE Central, eventos, Gerador de R.O.). O perfil da equipe de instrução vale numa área de cursos. Quem não tem nenhum é policial. Dê cargos e perfis em Pessoas. Mudar um pacote aqui muda na hora para todos que o usam. A Coordenação Geral tem todas as permissões, sempre.' })));
  const bloco = (escopo, titulo, desc, novoTxt) => {
    const grade = el('div', { class: 'stack', style: { gap: '12px' } });
    S.permPerfis.filter(t => (t.escopo || 'AREA') === escopo).forEach(t => {
      const uso = escopo === 'PLATAFORMA' ? S.perfis.filter(p => p.cargo_id === t.id).length : S.membros.filter(m => m.perfil_permissao_id === t.id).length;
      grade.append(el('div', { class: 'panel stack', style: { gap: '10px' } },
        el('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'flex-start' } },
          el('div', { class: 'stack', style: { gap: '2px' } }, el('h3', { style: { margin: '0' } }, t.nome, t.codigo ? el('span', { class: 'pill p-off', style: { marginLeft: '8px', fontSize: '11px' }, text: 'padrão' }) : null),
            el('span', { class: 'small muted', text: `${t.descricao ? t.descricao + ' · ' : ''}${uso} ${escopo === 'PLATAFORMA' ? 'pessoa(s)' : 'atribuição(ões) na equipe'}` })),
          el('div', { class: 'row', style: { gap: '6px' } },
            el('button', { class: 'btn sm', type: 'button', text: 'Editar', onclick: () => editarPermPerfil(t) }),
            el('button', { class: 'btn sm ghost', type: 'button', text: 'Duplicar', onclick: () => editarPermPerfil({ nome: `${t.nome} (cópia)`.slice(0, 40), descricao: t.descricao, permissoes: [...t.permissoes], escopo }) }),
            !t.codigo ? el('button', { class: 'btn sm danger', type: 'button', text: 'Excluir', disabled: uso > 0, title: uso ? 'Em uso: troque o cargo ou perfil dessas pessoas em Pessoas antes de excluir.' : null,
              onclick: (ev) => confirmar(ev.target.closest('.panel'), `Excluir ${t.nome}?`, 'Excluir', async () => { await db.excluirPermPerfil(t.id); toast('Excluído'); rotear(); }) }) : null)),
        el('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } }, t.permissoes.length ? t.permissoes.map(k => el('span', { class: 'pill p-info', text: PERM_ROT[k] || k })) : el('span', { class: 'small muted', text: 'Nenhuma permissão.' }))));
    });
    if (!grade.children.length) grade.append(el('p', { class: 'small muted', text: 'Nenhum ainda.' }));
    return el('section', { class: 'stack', style: { gap: '10px', marginBottom: '26px' } },
      el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('div', { class: 'stack', style: { gap: '2px' } }, el('h2', { style: { margin: '0' }, text: titulo }), el('span', { class: 'small muted', text: desc })),
        el('button', { class: 'btn acc sm', type: 'button', text: novoTxt, onclick: () => editarPermPerfil({ nome: '', descricao: '', permissoes: [], escopo }) })), grade);
  };
  app.append(bloco('PLATAFORMA', 'Cargos da plataforma', 'Valem em tudo: pessoas, BPE Central, eventos e Gerador de R.O.', '+ Novo cargo'),
    bloco('AREA', 'Perfis da equipe de instrução', 'Valem numa área de cursos (Cursos, Academy…): agenda, aulas, cursos, anúncios e relatórios.', '+ Novo perfil'),
    blocoUnidades());
}

// unidades do BPE (12_unidades.sql): a pessoa recebe a unidade em Pessoas; o curso marca as unidades que o editam
function blocoUnidades() {
  const grade = el('div', { class: 'stack', style: { gap: '8px' } });
  S.unidades.forEach(u => {
    const pessoas = S.perfisUnidades.filter(x => x.unidade_id === u.id).length, cursos = S.cursoUnidades.filter(x => x.unidade_id === u.id).length;
    grade.append(el('div', { class: 'panel row', style: { justifyContent: 'space-between', gap: '10px' } },
      el('div', { class: 'stack', style: { gap: '2px' } }, el('h3', { style: { margin: '0' } }, el('span', { class: 'dotc', style: { '--c': u.cor } }), u.nome, u.sigla ? el('span', { class: 'small muted', text: ' · ' + u.sigla }) : null),
        el('span', { class: 'small muted', text: `${pessoas} pessoa(s) · ${cursos} curso(s)` })),
      el('div', { class: 'row', style: { gap: '6px' } }, el('button', { class: 'btn sm', type: 'button', text: 'Editar', onclick: () => editarUnidade(u) }),
        el('button', { class: 'btn sm danger', type: 'button', text: 'Excluir', disabled: cursos > 0, title: cursos ? 'Marcada em cursos: tire a unidade desses cursos antes de excluir.' : null,
          onclick: (ev) => confirmar(ev.target.closest('.panel'), `Excluir a unidade ${u.nome}?${pessoas ? ` ${pessoas} pessoa(s) deixam de ser dela.` : ''}`, 'Excluir', async () => {
            try { await db.excluirUnidade(u.id); [S.unidades, S.perfisUnidades] = await Promise.all([db.unidades(), db.perfisUnidades()]); toast('Unidade excluída'); rotear(); } catch (e) { toast(msg(e)); } }) }))));
  });
  if (!grade.children.length) grade.append(el('p', { class: 'small muted', text: 'Nenhuma unidade ainda.' }));
  return el('section', { class: 'stack', style: { gap: '10px', marginBottom: '26px' } },
    el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('div', { class: 'stack', style: { gap: '2px' } }, el('h2', { style: { margin: '0' }, text: 'Unidades do BPE' }),
      el('span', { class: 'small muted', text: 'Cada curso marca as unidades responsáveis; só quem é delas (e tem "Editar cursos") edita. Marque a unidade de cada pessoa em Pessoas.' })),
      el('button', { class: 'btn acc sm', type: 'button', text: '+ Nova unidade', onclick: () => editarUnidade({ nome: '', sigla: '', cor: '#2a5aa8' }) })), grade);
}
function editarUnidade(u) {
  const nome = el('input', { type: 'text', maxlength: '40', value: u.nome }), sigla = el('input', { type: 'text', maxlength: '10', value: u.sigla || '' }), cor = el('input', { type: 'color', value: u.cor || '#2a5aa8', style: { height: '40px', width: '100%' } });
  const err = el('div', { class: 'err' });
  abrirSheet(el('h2', { text: u.id ? `Editar ${u.nome}` : 'Nova unidade' }), el('div', { class: 'grid2' }, campo('Nome', nome), campo('Sigla', sigla), campo('Cor', cor)), err,
    el('div', { class: 'row' }, el('button', { class: 'btn acc', type: 'button', text: 'Salvar', onclick: async (ev) => {
      err.textContent = ''; if (nome.value.trim().length < 2) return (err.textContent = 'Dê um nome à unidade.');
      ev.target.disabled = true;
      try { await db.salvarUnidade({ ...(u.id ? { id: u.id } : {}), nome: nome.value.trim(), sigla: sigla.value.trim(), cor: cor.value, ordem: S.unidades.length + 1 }); S.unidades = await db.unidades(); fecharSheet(); toast('Unidade salva'); rotear(); }
      catch (e) { err.textContent = msg(e); ev.target.disabled = false; }
    } }), el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
}

function editarPermPerfil(t) {
  const escopo = t.escopo || 'AREA', plat = escopo === 'PLATAFORMA';
  const nome = el('input', { type: 'text', maxlength: '40', value: t.nome }), desc = el('input', { type: 'text', maxlength: '200', value: t.descricao || '', placeholder: plat ? 'Opcional: o que esse cargo faz' : 'Opcional: para que serve este perfil' });
  const cx = caixasPermissoes(t.permissoes || [], { escopo });
  const err = el('div', { class: 'err' });
  const uso = t.id ? (plat ? S.perfis.filter(p => p.cargo_id === t.id).length : S.membros.filter(m => m.perfil_permissao_id === t.id).length) : 0;
  abrirSheet(el('h2', { text: t.id ? `Editar ${t.nome}` : plat ? 'Novo cargo da plataforma' : 'Novo perfil da equipe de instrução' }),
    uso ? el('div', { class: 'note n-warn' }, el('b', { text: `Em uso por ${uso} ${plat ? 'pessoa(s)' : 'atribuição(ões)'}` }), el('span', { text: 'A mudança vale na hora para todos que usam este pacote.' })) : null,
    el('div', { class: 'grid2' }, campo('Nome', nome), campo('Descrição', desc)),
    cx.box, err,
    el('div', { class: 'row' },
      el('button', { class: 'btn acc', type: 'button', text: 'Salvar', onclick: async (ev) => {
        if (nome.value.trim().length < 2) return (err.textContent = 'Dê um nome (pelo menos 2 letras).');
        ev.target.disabled = true;
        try { await db.salvarPermPerfil({ id: t.id, nome: nome.value.trim(), descricao: desc.value.trim(), permissoes: cx.marcadas(), escopo }); S.permPerfis = await db.permPerfis(); fecharSheet(); toast('Salvo'); montarBarra(); rotear(); }
        catch (e) { err.textContent = msg(e); ev.target.disabled = false; }
      } }),
      el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
}

/* ======================================================== configurações */
async function telaConfig(app) {
  const minhas = S.areas.filter(a => temPerm('anuncios.gerir', a.id));
  if (!minhas.length) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem permissão' }), el('span', { text: 'Seu perfil não inclui as configurações do Discord de nenhuma área.' }))); return; }
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Áreas e Discord' }), el('h1', { text: 'Configurações' })),
    coord() ? el('button', { class: 'btn acc', type: 'button', text: '+ Nova área', onclick: () => editarArea({ nome: '', descricao: '', cor: '#2a5aa8' }) }) : null));
  app.append(el('div', { class: 'note n-info', style: { marginBottom: '16px' } }, el('b', { text: 'Como pegar o webhook' }),
    el('span', { text: 'No Discord: Configurações do canal → Integrações → Webhooks → Novo webhook → Copiar URL do webhook. Cada área pode postar num canal diferente. O link fica guardado no banco e não aparece para instrutores.' })));
  for (const a of minhas) {
    const d = (await db.discordArea(a.id)) || {};
    const hook = el('input', { type: 'url', placeholder: 'https://discord.com/api/webhooks/…', value: d.webhook_url || '' });
    const cargo = el('input', { type: 'text', inputmode: 'numeric', maxlength: '20', placeholder: 'Opcional', value: d.cargo_id || '' });
    const err = el('div', { class: 'err' });
    app.append(el('section', { class: 'card', style: { '--c': a.cor, marginBottom: '14px' } },
      el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('h2', { text: a.nome }),
        el('div', { class: 'row' }, el('span', { class: 'pill ' + (d.webhook_url ? 'p-ok' : 'p-warn'), text: d.webhook_url ? 'Discord ligado' : 'Discord não configurado' }), coord() ? el('button', { class: 'btn ghost sm', type: 'button', text: 'Editar área', onclick: () => editarArea(a) }) : null)),
      el('span', { class: 'small muted', text: a.descricao }),
      el('div', { class: 'grid2' }, campo('Webhook do canal de anúncios', hook), campo('ID do cargo para mencionar', cargo, 'Discord → Configurações do servidor → Cargos → clique com o direito no cargo → Copiar ID. Vira {cargo} nos modelos e é marcado nos lembretes.')),
      err,
      el('div', { class: 'row' },
        el('button', { class: 'btn', type: 'button', text: 'Salvar', onclick: async () => { err.textContent = ''; try { await db.salvarDiscordArea(a.id, { webhook_url: hook.value.trim(), cargo_id: cargo.value.replace(/\D/g, '') }); toast('Discord da área salvo'); rotear(); } catch (e) { err.textContent = msg(e); } } }),
        el('button', { class: 'btn ghost', type: 'button', text: 'Enviar mensagem de teste', onclick: async () => { err.textContent = ''; try { await db.testarWebhook(a.id); toast('Mensagem de teste enviada. Confira o canal.'); } catch (e) { err.textContent = msg(e); } } }))));
  }
}
function editarArea(a) {
  const nome = el('input', { type: 'text', maxlength: '40', value: a.nome }), desc = el('textarea', { rows: '2', maxlength: '200' }), cor = el('input', { type: 'color', value: a.cor, style: { height: '40px', width: '100%' } });
  desc.value = a.descricao || ''; const err = el('div', { class: 'err' });
  abrirSheet(el('h2', { text: a.id ? 'Editar área' : 'Nova área' }), el('div', { class: 'grid2' }, campo('Nome', nome), campo('Cor', cor)), campo('Descrição', desc), err,
    el('div', { class: 'row' }, el('button', { class: 'btn acc', type: 'button', text: 'Salvar área', onclick: async () => {
      if (!nome.value.trim()) return (err.textContent = 'Dê um nome à área.');
      try { await db.salvarArea({ ...(a.id ? { id: a.id } : { ordem: S.areas.length + 1 }), nome: nome.value.trim(), descricao: desc.value.trim(), cor: cor.value }); S.areas = await db.areas(); fecharSheet(); toast('Área salva'); montarBarra(); rotear(); } catch (e) { err.textContent = msg(e); }
    } }), el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
}

/* ============================================================ meu perfil */
async function telaPerfil(app) {
  const p = S.eu, unida = !!p.ro_id;
  const nome = el('input', { type: 'text', maxlength: '60', value: p.nome, disabled: unida }), pat = el('select', { disabled: unida }, PATENTES.map(x => opt(x, x, x === p.patente)));
  const pass = el('input', { type: 'text', maxlength: '12', value: p.passaporte, disabled: unida }), dc = el('input', { type: 'text', maxlength: '20', inputmode: 'numeric', value: p.discord_id || '' });
  const s1 = el('input', { type: 'password', autocomplete: 'new-password' }), err = el('div', { class: 'err' }), err2 = el('div', { class: 'err' });
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: papelTexto() }), el('h1', { text: 'Meu perfil' }))),
    el('div', { class: 'narrow stack', style: { margin: '0', maxWidth: '640px' } },
      el('div', { class: 'panel stack' }, el('div', { class: 'grid2' }, campo('Nome no jogo', nome), campo('Patente', pat), campo('Passaporte', pass), campo('ID do Discord', dc, AJUDA_DISCORD)),
        unida ? el('p', { class: 'small muted' }, 'Nome, patente e passaporte vêm do seu cadastro da Plataforma. Foi promovido? ',
          el('button', { class: 'lnk', type: 'button', text: 'Atualizar cadastro', onclick: () => editarCadastro(async () => { S.eu = await db.meuPerfil(); await carregarTudo(); montarBarra(); rotear(); }) }), '.') : null,
        err,
        el('div', {}, el('button', { class: 'btn', type: 'button', text: 'Salvar perfil', onclick: async () => {
          err.textContent = ''; const d = dc.value.replace(/\D/g, '');
          if (d && !/^[0-9]{17,20}$/.test(d)) return (err.textContent = 'O ID do Discord tem de 17 a 20 números.');
          try { S.eu = await db.atualizarPerfil(p.id, unida ? { discord_id: d || null } : { nome: nome.value.trim(), patente: pat.value, passaporte: pass.value.trim(), discord_id: d || null }); S.perfis = await db.perfis(); montarBarra(); toast('Perfil salvo'); } catch (e) { err.textContent = msg(e); }
        } }))),
      unida ? el('div', { class: 'panel stack' }, el('h3', { text: 'Senha' }),
          el('p', { class: 'small muted', text: 'Você entra com o passaporte e a senha da Plataforma BPE, na página inicial. Esqueceu a senha? Peça a outro coordenador para redefinir, em Pessoas.' }))
        : el('div', { class: 'panel stack' }, el('h3', { text: 'Trocar senha (conta antiga)' }), campo('Nova senha', s1, 'Mínimo 6 caracteres.'), err2,
          el('div', {}, el('button', { class: 'btn ghost', type: 'button', text: 'Trocar senha', onclick: async () => { err2.textContent = ''; if (s1.value.length < 6) return (err2.textContent = 'A senha precisa ter pelo menos 6 caracteres.'); try { await db.trocarSenha(s1.value); s1.value = ''; toast('Senha alterada'); } catch (e) { err2.textContent = msg(e); } } })))));
}

iniciar();
