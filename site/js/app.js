import { db, DEMO } from './db.js';
import { VARIAVEIS, preencher, renderDiscord, FERRAMENTAS, EMOJIS, aplicar, fmtData, fmtHora } from './discord.js';

/* ================================================================ base */
const CFG = window.BPE_CONFIG || {};
const PATENTES = ['Recruta', 'Soldado', 'Cabo', '3º Sargento', '2º Sargento', '1º Sargento', 'Subtenente', 'Aspirante', '2º Tenente', '1º Tenente', 'Capitão', 'Major', 'Tenente-Coronel', 'Coronel'];
const FUNCOES = { SUPERVISOR: 'Supervisor', INSTRUTOR: 'Instrutor', ESTAGIARIO: 'Estagiário' };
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
function abrirSheet(...kids) { const s = $('#sheet-in'); s.textContent = ''; s.append(...kids); $('#sheet').hidden = false; $('#sheet').scrollTop = 0; }
function fecharSheet() { $('#sheet').hidden = true; }
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') fecharSheet(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) fecharSheet(); });
const opt = (v, t, sel) => el('option', { value: v, selected: sel ? 'selected' : null, text: t });
const campo = (rot, input, ajuda) => el('label', { class: 'f' }, rot, input, ajuda ? el('small', { text: ajuda }) : null);
const AJUDA_DISCORD = 'Opcional. Discord → Configurações → Avançado → ative o Modo desenvolvedor. Depois clique no seu nome e em "Copiar ID do usuário".';

/* ======================================================== estado e papéis */
const S = { eu: null, perfis: [], areas: [], cursos: [], membros: [], modelos: [] };
const coord = () => !!(S.eu && S.eu.coordenador);
const funcao = (area) => (S.membros.find(m => m.perfil_id === S.eu.id && m.area_id === area) || {}).funcao || null;
const gere = (area) => coord() || funcao(area) === 'SUPERVISOR';
const programa = (area) => coord() || ['SUPERVISOR', 'INSTRUTOR'].includes(funcao(area));
const souSupervisor = () => S.membros.some(m => m.perfil_id === S.eu.id && m.funcao === 'SUPERVISOR');
const perfil = (id) => S.perfis.find(p => p.id === id);
const nomeP = (id) => { const p = perfil(id); return p ? `${p.patente} ${p.nome}`.trim() : '—'; };
const curso = (id) => S.cursos.find(c => c.id === id) || { nome: 'Curso removido', area_id: null, cor: '#888' };
const area = (id) => S.areas.find(a => a.id === id) || { nome: '—' };
const areaDaTurma = (t) => curso(t.curso_id).area_id;
const papelTexto = () => coord() ? 'Coordenação Geral' : (() => { const fs = S.membros.filter(m => m.perfil_id === S.eu.id); return fs.length ? fs.map(m => `${FUNCOES[m.funcao]} · ${area(m.area_id).nome}`).join(' | ') : 'Sem área definida'; })();
const linkInscricao = (t) => new URL('inscricao.html?t=' + t.token, location.href.split('#')[0]).href;

async function carregarTudo() {
  const [perfis, areas, cursos, membros, modelos] = await Promise.all([db.perfis(), db.areas(), db.cursos(), db.membros(), db.modelos()]);
  Object.assign(S, { perfis, areas, cursos, membros, modelos });
  S.eu = perfis.find(p => p.id === S.eu.id) || S.eu;
}

/* ============================================================== layout */
let limpar = null; // desfaz assinaturas da tela anterior
const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO = {
  agenda: SVG('<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M7.5 13.5h3M13.5 13.5h3M7.5 17h3"/>'),
  cursos: SVG('<path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z"/><path d="M7 9.8V15c0 1.4 2.2 3 5 3s5-1.6 5-3V9.8M21 7.5V13"/>'),
  anuncios: SVG('<path d="M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1Z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.8 6a8.5 8.5 0 0 1 0 12"/>'),
  equipe: SVG('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.6c2.6.2 4.4 1.9 5 4.9"/>'),
  config: SVG('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'),
  sol: SVG('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  lua: SVG('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>'),
  auto: SVG('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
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
const iniciais = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();

function montarBarra() {
  const logado = !!(S.eu && S.eu.status === 'ATIVO');
  $('#side').hidden = $('#topo').hidden = !logado;
  $('#shell').classList.toggle('sem-menu', !logado);
  if (!logado) return;
  const pend = S.perfis.filter(p => p.status === 'PENDENTE').length;
  const gestao = coord() || souSupervisor();
  const menu = $('#menu'); menu.textContent = '';
  const item = (r, t, n) => el('a', { href: '#/' + r, 'data-r': r, onclick: () => abrirMenu(false) }, el('span', { html: ICO[r], style: { display: 'contents' } }), t, n ? el('span', { class: 'dot', text: String(n), title: `${n} aguardando aprovação` }) : null);
  menu.append(el('span', { class: 'grupo', text: 'Operação' }), item('agenda', 'Agenda de cursos'), item('cursos', 'Cursos'), item('anuncios', 'Anúncios do Discord'));
  if (gestao) menu.append(el('span', { class: 'grupo', text: 'Gestão' }), item('equipe', 'Equipe', pend), item('config', 'Configurações'));
  const pe = $('#side-pe'); pe.textContent = '';
  pe.append(el('a', { class: 'eu', href: '#/perfil', onclick: () => abrirMenu(false) }, el('span', { class: 'av', text: iniciais(S.eu.nome) }), el('span', { style: { minWidth: '0' } }, el('b', { text: `${S.eu.patente} ${S.eu.nome}`.trim() }), el('span', { text: papelTexto() }))),
    seletorTema(),
    el('button', { class: 'sair', type: 'button', html: ICO.sair + '<span>Sair</span>', onclick: async () => { await db.sair(); location.hash = ''; iniciar(); } }));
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
    tok ? el('a', { href: 'inscricao.html?t=' + tok, text: 'Abrir página de inscrição de exemplo' }) : null,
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
  await montarDemo();
  if (!S.eu) { montarBarra(); return telaLogin(); }
  if (S.eu.status !== 'ATIVO') { montarBarra(); return telaPendente(); }
  await carregarTudo();
  db.marcarAcesso().catch(() => {});
  montarBarra();
  rotear();
}
window.addEventListener('hashchange', () => { if (S.eu && S.eu.status === 'ATIVO') rotear(); });

function rotear() {
  fecharSheet();
  const [caminho, qs] = (location.hash.slice(2) || 'agenda').split('?');
  const q = new URLSearchParams(qs || '');
  const [rota, id] = caminho.split('/');
  marcarNav(rota);
  const app = $('#app');
  const telas = { agenda: telaAgenda, programar: telaProgramar, turma: telaTurma, cursos: telaCursos, anuncios: telaAnuncios, equipe: telaEquipe, config: telaConfig, perfil: telaPerfil };
  // monta a tela fora da página e só troca se ainda for a navegação mais recente
  const seq = ++rotaSeq, box = el('div');
  Promise.resolve().then(() => (telas[rota] || telaAgenda)(box, id, q))
    .catch(e => { box.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Erro' }), el('span', { text: msg(e) }))); })
    .then(depois => {
      if (seq !== rotaSeq) { if (box._limpar) box._limpar(); return; }
      if (limpar) limpar();
      limpar = box._limpar || null;
      app.classList.remove('cheio', 'entra'); void app.offsetWidth; app.classList.add('entra');
      app.replaceChildren(...box.childNodes); window.scrollTo(0, 0);
      if (typeof depois === 'function') depois();
    });
}
let rotaSeq = 0;

function telaLogin() {
  const app = $('#app'); app.textContent = ''; app.classList.remove('entra');
  const err = el('div', { class: 'err' }), err2 = el('div', { class: 'err' });
  const fLogin = el('form', { class: 'stack', novalidate: true },
    campo('Usuário ou e-mail', el('input', { id: 'l-user', type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', placeholder: 'Ex.: marreta' })),
    campo('Senha', el('input', { id: 'l-senha', type: 'password', autocomplete: 'current-password' })), err,
    el('button', { class: 'btn', type: 'submit', text: 'Entrar' }));
  fLogin.addEventListener('submit', async (ev) => {
    ev.preventDefault(); err.textContent = '';
    try { await db.entrar($('#l-user').value, $('#l-senha').value); iniciar(); } catch (e) { err.textContent = msg(e); }
  });
  const pat = el('select', { id: 's-pat' }, opt('', 'Selecione'), PATENTES.map(p => opt(p, p)));
  const fSol = el('form', { class: 'stack', novalidate: true, hidden: true },
    el('div', { class: 'grid2' },
      campo('Usuário (para entrar)', el('input', { id: 's-user', type: 'text', maxlength: '30', autocapitalize: 'none', spellcheck: 'false', placeholder: 'Ex.: bloom' })),
      campo('Senha', el('input', { id: 's-senha', type: 'password', autocomplete: 'new-password' }), 'Mínimo 6 caracteres.'),
      campo('Nome no jogo', el('input', { id: 's-nome', type: 'text', maxlength: '60' })),
      campo('Patente', pat),
      campo('Passaporte', el('input', { id: 's-pass', type: 'text', maxlength: '12', inputmode: 'numeric' })),
      campo('ID do Discord', el('input', { id: 's-dc', type: 'text', maxlength: '20', inputmode: 'numeric' }), AJUDA_DISCORD)),
    campo('E-mail (opcional)', el('input', { id: 's-email', type: 'email', autocomplete: 'email' }), 'Só se quiser poder recuperar a senha por e-mail.'),
    err2, el('button', { class: 'btn acc', type: 'submit', text: 'Enviar pedido de acesso' }));
  fSol.addEventListener('submit', async (ev) => {
    ev.preventDefault(); err2.textContent = '';
    const d = { usuario: $('#s-user').value.trim().toLowerCase(), senha: $('#s-senha').value, nome: $('#s-nome').value.trim(), patente: pat.value, passaporte: $('#s-pass').value.trim(), discord_id: $('#s-dc').value.replace(/\D/g, ''), email: $('#s-email').value.trim() };
    if (!/^[a-z0-9._-]{3,30}$/.test(d.usuario)) return (err2.textContent = 'Usuário: de 3 a 30 letras minúsculas, números, ponto, hífen ou _ (sem espaço).');
    if (d.senha.length < 6) return (err2.textContent = 'A senha precisa ter pelo menos 6 caracteres.');
    if (!d.nome || !d.patente || !d.passaporte) return (err2.textContent = 'Preencha nome, patente e passaporte.');
    if (d.discord_id && !/^[0-9]{17,20}$/.test(d.discord_id)) return (err2.textContent = 'O ID do Discord tem de 17 a 20 números.');
    try {
      if (!(await db.usuarioDisponivel(d.usuario))) return (err2.textContent = 'Este usuário já existe. Escolha outro.');
      const r = await db.solicitarAcesso(d);
      if (r.comSessao) iniciar();
      else { fSol.hidden = true; fLogin.hidden = false; err.textContent = ''; toast('Pedido enviado. Entre depois que a coordenação aprovar.'); }
    } catch (e) { err2.textContent = msg(e); }
  });
  const alterna = el('button', { class: 'btn ghost sm', type: 'button', text: 'Solicitar acesso à plataforma', onclick: () => { fSol.hidden = !fSol.hidden; fLogin.hidden = !fSol.hidden; alterna.textContent = fSol.hidden ? 'Solicitar acesso à plataforma' : 'Já tenho acesso: entrar'; } });
  app.classList.add('cheio');
  app.append(el('div', { class: 'porta' },
    el('div', { class: 'porta-arte' }, el('div', { class: 'estrelas' }), el('div', {},
      el('img', { src: 'img/brasao-512.webp', alt: 'Brasão do Batalhão de Polícia Estadual', width: '300', height: '300' }),
      el('h1', { text: CFG.NOME || 'Plataforma BPE' }),
      el('p', { text: 'Agenda de cursos, turmas, inscrições e avisos no Discord num só lugar, para toda a equipe de instrução.' }))),
    el('div', { class: 'porta-form' }, el('div', { class: 'stack' },
      el('div', { class: 'row', style: { justifyContent: 'flex-end' } }, seletorTema()),
      el('div', { class: 'stack', style: { gap: '8px' } }, el('span', { class: 'eyebrow', text: 'Acesso da equipe' }), el('h1', { text: 'Entrar na plataforma' }),
        el('p', { class: 'muted', text: 'Coordenação, supervisão, instrutores e estagiários. Quem vai fazer um curso não precisa de conta: usa o link de inscrição do anúncio.' })),
      DEMO ? el('div', { class: 'note n-info' }, el('b', { text: 'Demonstração' }), el('span', { text: 'Escolha um perfil na faixa de cima para ver a plataforma como cada função.' })) : null,
      el('div', { class: 'panel stack' }, fLogin, fSol), el('div', {}, alterna)))));
  desenharTema();
}

function telaPendente() {
  const app = $('#app'); app.textContent = ''; app.classList.remove('cheio');
  const bloq = S.eu.status === 'BLOQUEADO';
  app.append(el('section', { class: 'narrow' }, el('div', { class: 'panel stack' },
    el('span', { class: 'eyebrow', text: bloq ? 'Acesso bloqueado' : 'Aguardando aprovação' }),
    el('h1', { text: bloq ? 'Seu acesso está bloqueado' : 'Pedido recebido' }),
    el('p', { class: 'muted', text: bloq ? 'Fale com a Coordenação Geral para ser liberado novamente.' : 'A Coordenação Geral ou um supervisor precisa aprovar seu acesso e definir sua área. Depois disso, entre de novo.' }),
    el('div', { class: 'row' }, el('button', { class: 'btn ghost', type: 'button', text: 'Verificar de novo', onclick: iniciar }), el('button', { class: 'btn ghost', type: 'button', text: 'Sair', onclick: async () => { await db.sair(); iniciar(); } })))));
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
  if (!areas.length) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem permissão' }), el('span', { text: 'Só supervisores, instrutores e a coordenação programam cursos.' }))); return; }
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
    const podeOutros = gere(a);
    selInstr.textContent = '';
    S.perfis.filter(p => p.status === 'ATIVO' && (membros.some(m => m.perfil_id === p.id && m.funcao !== 'ESTAGIARIO') || (coord() && p.id === S.eu.id)))
      .filter(p => podeOutros || p.id === S.eu.id)
      .forEach(p => selInstr.append(opt(p.id, `${p.patente} ${p.nome}`, editar ? editar.instrutor_id === p.id : p.id === S.eu.id)));
    selAux.textContent = ''; selAux.append(opt('', 'Nenhum'));
    S.perfis.filter(p => p.status === 'ATIVO' && membros.some(m => m.perfil_id === p.id)).forEach(p => selAux.append(opt(p.id, `${p.patente} ${p.nome} (${FUNCOES[membros.find(m => m.perfil_id === p.id).funcao]})`, editar && editar.auxiliar_id === p.id)));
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
    el('div', { class: 'grid2' }, campo('Instrutor', selInstr, gere(selArea.value) ? null : 'Como instrutor, você programa turmas só para você.'), campo('Auxiliar / estagiário', selAux)),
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
function editorAnuncio({ valor, vars, nomes, onInput }) {
  const ta = el('textarea', { spellcheck: 'true', 'aria-label': 'Texto do anúncio' }); ta.value = valor || '';
  const prev = el('div', { class: 'dc-corpo' }), conta = el('div', { class: 'conta' });
  const atual = () => {
    const txt = vars ? preencher(ta.value, vars) : ta.value;
    prev.innerHTML = renderDiscord(txt, nomes);
    conta.textContent = `${txt.length} / 2000 caracteres`; conta.classList.toggle('estouro', txt.length > 2000);
    if (onInput) onInput(ta.value);
  };
  ta.addEventListener('input', atual);
  const tools = el('div', { class: 'tools', role: 'toolbar', 'aria-label': 'Formatação do Discord' },
    FERRAMENTAS.map(f => f.sep ? el('span', { class: 'sep' }) : el('button', { type: 'button', title: f.d, 'aria-label': f.d, style: f.css || null, text: f.t, onclick: () => aplicar(ta, f) })));
  const selVar = el('select', { 'aria-label': 'Inserir variável' }, opt('', '+ variável'), VARIAVEIS.map(([v, d]) => opt(v, `${v} — ${d}`)));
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
  return { box, ta, texto: () => (vars ? preencher(ta.value, vars) : ta.value), atualizar: atual };
}
function modelosPara(t) {
  const a = areaDaTurma(t);
  return S.modelos.filter(m => m.curso_id === t.curso_id || (!m.curso_id && m.area_id === a) || (!m.curso_id && !m.area_id))
    .sort((x, y) => (y.curso_id ? 4 : y.area_id ? 2 : 0) + (y.padrao ? 1 : 0) - ((x.curso_id ? 4 : x.area_id ? 2 : 0) + (x.padrao ? 1 : 0)));
}
async function varsDaTurma(t) {
  const c = curso(t.curso_id), a = area(c.area_id);
  let cargo = null; if (gere(c.area_id)) { try { cargo = ((await db.discordArea(c.area_id)) || {}).cargo_id; } catch (_) {} }
  return { curso: c.nome, area: a.nome, descricao: c.descricao, inicio: t.inicio, fim: t.fim, instrutor: nomeP(t.instrutor_id), auxiliar: t.auxiliar_id ? nomeP(t.auxiliar_id) : '', local: t.local, vagas: t.vagas, link: linkInscricao(t), cargo_id: cargo };
}

async function telaTurma(app, id, q) {
  let t = await db.turma(id);
  if (!t) { app.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Turma não encontrada' }), el('a', { href: '#/agenda', text: 'Voltar para a agenda' }))); return; }
  const c = curso(t.curso_id), a = areaDaTurma(t);
  const souEquipe = t.instrutor_id === S.eu.id || t.auxiliar_id === S.eu.id;
  const podeEditar = gere(a) || t.instrutor_id === S.eu.id || t.criado_por === S.eu.id;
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
    acoes.append(el('button', { class: 'btn ghost sm', type: 'button', text: 'Iniciar aula', onclick: () => toast('A aula (presença, conteúdo e avaliação) chega na próxima etapa.') }));
    acoes.append(el('button', { class: 'btn danger sm', type: 'button', text: 'Cancelar turma', onclick: () => {
      const avisar = el('input', { type: 'checkbox', checked: 'checked' });
      const aviso = el('textarea', { rows: '3' }); aviso.value = `❌ **${c.nome}** de ${fmtData(ini)} às ${fmtHora(ini)} foi **cancelado**. Fique de olho no canal para a nova data.`;
      confirmar(painelInfo, 'Cancelar esta turma? Ela sai da agenda e a inscrição é encerrada.', 'Sim, cancelar', async () => {
        if (avisar.checked && podePostar) { try { await db.postarDiscord(t.id, aviso.value, 'AVISO'); } catch (e) { toast('Turma cancelada, mas o aviso não foi postado: ' + msg(e)); } }
        await db.salvarTurma({ id: t.id, status: 'CANCELADA' }); toast('Turma cancelada'); rotear();
      }, podePostar ? el('div', { class: 'stack', style: { gap: '6px' } }, el('label', { class: 'check' }, avisar, 'Avisar no canal do Discord'), aviso) : null);
    } }));
  }
  if (podeEditar && ['AGENDADA', 'EM_ANDAMENTO'].includes(t.status) && ini < new Date()) acoes.append(el('button', { class: 'btn sm', type: 'button', text: 'Marcar como concluída', onclick: async () => { await db.salvarTurma({ id: t.id, status: 'CONCLUIDA' }); toast('Turma concluída'); rotear(); } }));
  if (gere(a)) acoes.append(el('button', { class: 'btn danger sm', type: 'button', text: 'Excluir', onclick: () => confirmar(painelInfo, 'Excluir a turma e todas as inscrições dela? Isso não pode ser desfeito.', 'Sim, excluir', async () => { await db.excluirTurma(t.id); toast('Turma excluída'); location.hash = '#/agenda'; }) }));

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
      el('td', {}, (gere(a) || t.instrutor_id === S.eu.id) ? el('button', { class: 'btn danger sm', type: 'button', text: 'Remover', onclick: async () => { try { await db.excluirInscricao(i.id); carregarInscritos(); } catch (e) { toast(msg(e)); } } }) : null))));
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

/* ============================================================== cursos */
async function telaCursos(app) {
  const podeCriar = S.areas.filter(a => gere(a.id));
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Catálogo' }), el('h1', { text: 'Cursos' })),
    podeCriar.length ? el('button', { class: 'btn acc', type: 'button', text: '+ Novo curso', onclick: () => editarCurso({ area_id: podeCriar[0].id, nome: '', sigla: '', descricao: '', duracao_min: 60, vagas_padrao: 10, cor: '#2a5aa8', ativo: true }) }) : null));
  S.areas.forEach(a => {
    const lst = S.cursos.filter(c => c.area_id === a.id);
    app.append(el('section', { class: 'stack', style: { marginBottom: '22px', gap: '10px' } },
      el('div', { class: 'row' }, el('h2', {}, el('span', { class: 'dotc', style: { '--c': a.cor } }), a.nome), el('span', { class: 'small muted', text: a.descricao })),
      lst.length ? el('div', { class: 'cards' }, lst.map(c => el('div', { class: 'card' + (c.ativo ? '' : ' off'), style: { '--c': c.cor } },
        el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('h3', { text: c.nome }), el('span', { class: 'pill ' + (c.ativo ? 'p-ok' : 'p-off'), text: c.ativo ? 'Ativo' : 'Inativo' })),
        el('span', { class: 'small muted', text: c.descricao || 'Sem descrição.' }),
        el('span', { class: 'sub', text: `${c.sigla ? c.sigla + ' · ' : ''}${c.duracao_min} min · ${c.vagas_padrao} vagas por turma` }),
        el('div', { class: 'row' }, programa(a.id) && c.ativo ? el('a', { class: 'btn sm', href: '#/agenda', text: 'Ver na agenda', onclick: () => { A.curso = c.id; A.area = ''; } }) : null, gere(a.id) ? el('button', { class: 'btn ghost sm', type: 'button', text: 'Editar', onclick: () => editarCurso(c) }) : null))))
        : el('div', { class: 'empty panel', text: 'Nenhum curso nesta área ainda.' })));
  });
}
function editarCurso(c) {
  const areas = S.areas.filter(a => gere(a.id));
  const f = { area: el('select', {}, areas.map(a => opt(a.id, a.nome, a.id === c.area_id))), nome: el('input', { type: 'text', maxlength: '80', value: c.nome }), sigla: el('input', { type: 'text', maxlength: '10', value: c.sigla }),
    desc: el('textarea', { rows: '3', maxlength: '400' }), dur: el('input', { type: 'number', min: '10', max: '600', value: c.duracao_min }), vagas: el('input', { type: 'number', min: '1', max: '200', value: c.vagas_padrao }),
    cor: el('input', { type: 'color', value: c.cor, style: { height: '40px', width: '100%' } }), ativo: el('input', { type: 'checkbox', checked: c.ativo ? 'checked' : null }) };
  f.desc.value = c.descricao || '';
  const err = el('div', { class: 'err' });
  abrirSheet(el('h2', { text: c.id ? 'Editar curso' : 'Novo curso' }),
    el('div', { class: 'grid2' }, campo('Área', f.area), campo('Nome', f.nome), campo('Sigla', f.sigla), campo('Cor na agenda', f.cor), campo('Duração padrão (min)', f.dur), campo('Vagas padrão', f.vagas)),
    campo('Descrição (entra no anúncio como {descricao})', f.desc), el('label', { class: 'check' }, f.ativo, 'Ativo (aparece para programar)'), err,
    el('div', { class: 'row' }, el('button', { class: 'btn acc', type: 'button', text: 'Salvar curso', onclick: async () => {
      err.textContent = '';
      if (!f.nome.value.trim()) return (err.textContent = 'Dê um nome ao curso.');
      try { await db.salvarCurso({ ...(c.id ? { id: c.id } : {}), area_id: f.area.value, nome: f.nome.value.trim(), sigla: f.sigla.value.trim(), descricao: f.desc.value.trim(), duracao_min: Number(f.dur.value) || 60, vagas_padrao: Number(f.vagas.value) || 10, cor: f.cor.value, ativo: f.ativo.checked });
        S.cursos = await db.cursos(); fecharSheet(); toast('Curso salvo'); rotear(); } catch (e) { err.textContent = msg(e); }
    } }), el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: fecharSheet })));
}

/* ======================================================= modelos de anúncio */
async function telaAnuncios(app, id) {
  const podeEditar = (m) => coord() || (m.area_id && gere(m.area_id)) || (m.curso_id && gere(curso(m.curso_id).area_id));
  const escopos = () => [coord() && ['', 'Todas as áreas'], ...S.areas.filter(a => gere(a.id)).map(a => ['a:' + a.id, 'Área: ' + a.nome]), ...S.cursos.filter(c => gere(c.area_id)).map(c => ['c:' + c.id, 'Curso: ' + c.nome])].filter(Boolean);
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
      : el('p', { class: 'small muted', text: 'Só supervisores da área e a coordenação editam este modelo.' }));
  app.append(sec);
  return () => sec.scrollIntoView({ block: 'start' });
}

/* ============================================================== equipe */
async function telaEquipe(app) {
  if (!(coord() || souSupervisor())) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem permissão' }), el('span', { text: 'Só a coordenação e supervisores gerenciam a equipe.' }))); return; }
  const busca = el('input', { type: 'search', placeholder: 'Buscar por nome, usuário ou passaporte', style: { maxWidth: '360px' } });
  const pend = S.perfis.filter(p => p.status === 'PENDENTE');
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: coord() ? 'Coordenação Geral' : 'Supervisão' }), el('h1', { text: 'Equipe' })), busca));
  app.append(el('div', { class: 'kpis', style: { marginBottom: '16px' } }, [['Ativos', S.perfis.filter(p => p.status === 'ATIVO').length], ['Aguardando aprovação', pend.length], ...S.areas.map(a => ['Equipe · ' + a.nome, S.membros.filter(m => m.area_id === a.id).length])].map(([t, v]) => kpi(t, v))));
  const tb = el('tbody');
  app.append(el('div', { class: 'tbl-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Nome', 'Passaporte', 'Situação', ...S.areas.map(a => a.nome), coord() ? 'Coordenação' : null, ''].filter(Boolean).map(h => el('th', { text: h })))), tb)));
  app.append(el('p', { class: 'small muted', style: { marginTop: '10px' }, text: 'Supervisores incluem instrutores e estagiários na própria área. Só a Coordenação Geral nomeia supervisores e outros coordenadores.' }));
  function desenhar() {
    const qy = busca.value.trim().toLowerCase(); tb.textContent = '';
    const ordem = { PENDENTE: 0, ATIVO: 1, BLOQUEADO: 2 };
    S.perfis.filter(p => !qy || [p.nome, p.usuario, p.passaporte].some(x => String(x || '').toLowerCase().includes(qy))).sort((x, y) => ordem[x.status] - ordem[y.status] || x.nome.localeCompare(y.nome)).forEach(p => {
      const st = { ATIVO: ['p-ok', 'Ativo'], PENDENTE: ['p-warn', 'Aguardando'], BLOQUEADO: ['p-bad', 'Bloqueado'] }[p.status];
      const eu = p.id === S.eu.id;
      const tr = el('tr', {}, el('td', {}, el('strong', { text: `${p.patente} ${p.nome}` }), el('span', { class: 'sub', text: `@${p.usuario}${p.discord_id ? ' · Discord ✓' : ''}` })),
        el('td', { class: 'mono', text: p.passaporte || '—' }), el('td', {}, el('span', { class: 'pill ' + st[0], text: st[1] })));
      S.areas.forEach(a => {
        const m = S.membros.find(x => x.perfil_id === p.id && x.area_id === a.id);
        const pode = !eu && (coord() || (funcao(a.id) === 'SUPERVISOR' && (!m || m.funcao !== 'SUPERVISOR')));
        const s = el('select', { disabled: !pode || p.status !== 'ATIVO', 'aria-label': `Função em ${a.nome}`, style: { minWidth: '130px' } }, opt('', '—'),
          Object.entries(FUNCOES).filter(([k]) => coord() || k !== 'SUPERVISOR' || (m && m.funcao === k)).map(([k, v]) => opt(k, v, m && m.funcao === k)));
        s.addEventListener('change', async () => { try { await db.definirMembro(p.id, a.id, s.value || null); S.membros = await db.membros(); toast(`${p.nome}: ${s.value ? FUNCOES[s.value] : 'retirado'} em ${a.nome}`); } catch (e) { toast(msg(e)); desenhar(); } });
        tr.append(el('td', {}, s));
      });
      if (coord()) {
        const ck = el('input', { type: 'checkbox', checked: p.coordenador ? 'checked' : null, disabled: eu || p.status !== 'ATIVO', 'aria-label': 'Coordenação Geral' });
        ck.addEventListener('change', async () => { try { await db.atualizarPerfil(p.id, { coordenador: ck.checked }); S.perfis = await db.perfis(); toast(ck.checked ? `${p.nome} agora é da Coordenação Geral` : `${p.nome} saiu da Coordenação Geral`); } catch (e) { toast(msg(e)); ck.checked = !ck.checked; } });
        tr.append(el('td', {}, el('label', { class: 'check' }, ck)));
      }
      const acoes = el('div', { class: 'row', style: { flexWrap: 'nowrap' } });
      const muda = (status, t) => el('button', { class: 'btn sm ' + (status === 'BLOQUEADO' ? 'danger' : status === 'ATIVO' && p.status === 'PENDENTE' ? 'acc' : 'ghost'), type: 'button', text: t, onclick: async () => { try { await db.atualizarPerfil(p.id, { status }); S.perfis = await db.perfis(); montarBarra(); marcarNav('equipe'); toast(`${p.nome}: ${t.toLowerCase()}`); desenhar(); } catch (e) { toast(msg(e)); } } });
      if (!eu && !(p.coordenador && !coord())) {
        if (p.status === 'PENDENTE') acoes.append(muda('ATIVO', 'Aprovar'), muda('BLOQUEADO', 'Recusar'));
        else if (p.status === 'ATIVO') acoes.append(muda('BLOQUEADO', 'Bloquear'));
        else acoes.append(muda('ATIVO', 'Reativar'));
      }
      tr.append(el('td', {}, acoes)); tb.append(tr);
    });
    if (!tb.children.length) tb.append(el('tr', {}, el('td', { colspan: '9', class: 'empty', text: 'Ninguém encontrado.' })));
  }
  busca.addEventListener('input', desenhar); desenhar();
}

/* ======================================================== configurações */
async function telaConfig(app) {
  const minhas = S.areas.filter(a => gere(a.id));
  if (!minhas.length) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Sem permissão' }), el('span', { text: 'Configurações são da coordenação e dos supervisores.' }))); return; }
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
  const p = S.eu;
  const nome = el('input', { type: 'text', maxlength: '60', value: p.nome }), pat = el('select', {}, PATENTES.map(x => opt(x, x, x === p.patente)));
  const pass = el('input', { type: 'text', maxlength: '12', value: p.passaporte }), dc = el('input', { type: 'text', maxlength: '20', inputmode: 'numeric', value: p.discord_id || '' });
  const s1 = el('input', { type: 'password', autocomplete: 'new-password' }), err = el('div', { class: 'err' }), err2 = el('div', { class: 'err' });
  app.append(el('div', { class: 'head' }, el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: papelTexto() }), el('h1', { text: 'Meu perfil' }))),
    el('div', { class: 'narrow stack', style: { margin: '0', maxWidth: '640px' } },
      el('div', { class: 'panel stack' }, el('div', { class: 'grid2' }, campo('Nome no jogo', nome), campo('Patente', pat), campo('Passaporte', pass), campo('ID do Discord', dc, AJUDA_DISCORD)), err,
        el('div', {}, el('button', { class: 'btn', type: 'button', text: 'Salvar perfil', onclick: async () => {
          err.textContent = ''; const d = dc.value.replace(/\D/g, '');
          if (d && !/^[0-9]{17,20}$/.test(d)) return (err.textContent = 'O ID do Discord tem de 17 a 20 números.');
          try { S.eu = await db.atualizarPerfil(p.id, { nome: nome.value.trim(), patente: pat.value, passaporte: pass.value.trim(), discord_id: d || null }); S.perfis = await db.perfis(); montarBarra(); toast('Perfil salvo'); } catch (e) { err.textContent = msg(e); }
        } }))),
      el('div', { class: 'panel stack' }, el('h3', { text: 'Trocar senha' }), campo('Nova senha', s1, 'Mínimo 6 caracteres.'), err2,
        el('div', {}, el('button', { class: 'btn ghost', type: 'button', text: 'Trocar senha', onclick: async () => { err2.textContent = ''; if (s1.value.length < 6) return (err2.textContent = 'A senha precisa ter pelo menos 6 caracteres.'); try { await db.trocarSenha(s1.value); s1.value = ''; toast('Senha alterada'); } catch (e) { err2.textContent = msg(e); } } })))));
}

iniciar();
