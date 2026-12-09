
import { db, DEMO } from './db.js?v=dev';
import { montarMaterial, fmtNota } from './aula.js?v=dev';
const PATENTES = ['Recruta', 'Soldado', 'Cabo', '3º Sargento', '2º Sargento', '1º Sargento', 'Subtenente', 'Aspirante', '2º Tenente', '1º Tenente', 'Capitão', 'Major', 'Tenente-Coronel', 'Coronel'];
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const p2 = (n) => String(n).padStart(2, '0');
const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); } kids.flat().forEach(x => x != null && x !== false && e.append(x)); return e; };
const prm = new URLSearchParams(location.search);
// Prévia do aluno (?previa=<curso_id>): as mesmas telas, com dados simulados e nada salvo. Só para a equipe.
const PREVIA = prm.get('previa') || '';

/* ------------------------------------------------ memória do aluno
 * Modo real: no aparelho (localStorage). Prévia: só na RAM desta página, para não
 * mexer em bpe_aluno, bpe_inscrito e bpe_minhas de quem também é aluno neste navegador. */
const caixaLocal = (k) => ({ get() { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (_) { return {}; } }, set(v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} } });
const caixaRam = () => { let v = {}; return { get: () => JSON.parse(JSON.stringify(v)), set: (x) => { v = JSON.parse(JSON.stringify(x || {})); } }; };
const memoria = PREVIA ? { guarda: caixaRam(), minhas: caixaRam(), chaves: caixaRam() } : { guarda: caixaLocal('bpe_inscrito'), minhas: caixaLocal('bpe_minhas'), chaves: caixaLocal('bpe_aluno') };
const { guarda, minhas, chaves } = memoria;

/* ------------------------------------------------ fonte de dados
 * Modo real: o banco (as regras e a correção da prova ficam no servidor). Prévia: troca por fontePrevia. */
let fonte = {
  turmaPublica: (tk) => db.turmaPublica(tk),
  inscrever: (tk, d) => db.inscrever(tk, d),
  aulaAluno: (tk, ch) => db.aulaAluno(tk, ch),
  provaAluno: (tk, ch) => db.provaAluno(tk, ch),
  enviarProva: (tk, ch, r) => db.enviarProva(tk, ch, r),
};

if (DEMO && !PREVIA) $('#demo').hidden = false;
const tema = (() => { // tema claro / escuro / sistema
  const I = { light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', dark: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>', auto: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>' };
  const N = { light: 'Tema claro', dark: 'Tema escuro', auto: 'Seguir o sistema' };
  const atual = () => document.documentElement.dataset.theme || 'auto';
  const box = $('#tema');
  const pinta = () => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === atual())));
  const aplica = (t) => { if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; pinta(); };
  Object.keys(I).forEach(t => { const b = el('button', { type: 'button', 'data-t': t, title: N[t], 'aria-label': N[t] }); b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[t]}</svg>`;
    b.addEventListener('click', () => { aplica(t); try { localStorage.setItem('bpe_tema', t); } catch (_) {} }); box.append(b); });
  pinta();
  return { aplica };
})();
$('#sub').textContent = (window.BPE_CONFIG || {}).SUBTITULO || 'Batalhão de Polícia Estadual';
const token = PREVIA ? 'previa' : (prm.get('t') || '');
if (!PREVIA && prm.get('a') && token) { const m = chaves.get(); m[token] = prm.get('a'); chaves.set(m); history.replaceState(null, '', location.pathname + '?t=' + encodeURIComponent(token)); }
let espiao = null; // atualização automática enquanto espera o instrutor (nunca na prévia)
const app = $('#app');

function cartao(t) {
  const i = new Date(t.inicio), f = new Date(t.fim), livres = Math.max(0, t.vagas - t.confirmados);
  return el('div', { class: 'ticket' },
    el('div', { class: 'dt' }, el('span', { text: DIAS[i.getDay()].slice(0, 3) }), el('b', { text: p2(i.getDate()) }), el('span', { text: MES[i.getMonth()] })),
    el('div', { class: 'bd' }, el('span', { class: 'eyebrow', text: t.area }), el('h1', { text: t.curso }),
      el('span', { class: 'mono', text: `${p2(i.getHours())}:${p2(i.getMinutes())} às ${p2(f.getHours())}:${p2(f.getMinutes())} · ${DIAS[i.getDay()]}, ${p2(i.getDate())}/${p2(i.getMonth() + 1)}` }),
      el('span', { text: `Instrutor: ${t.instrutor}` }), el('span', { text: `Local: ${t.local || 'a definir'}` }),
      el('span', { class: 'pill ' + (livres ? 'p-ok' : 'p-bad'), text: livres ? `${livres} vaga${livres > 1 ? 's' : ''} disponíve${livres > 1 ? 'is' : 'l'}` : 'Vagas esgotadas' })));
}

async function carregar() {
  clearInterval(espiao); espiao = null; document.body.classList.remove('aula');
  const chave = chaves.get()[token];
  if (chave) {
    try { const au = await fonte.aulaAluno(token, chave); if (au.turma.status !== 'AGENDADA') return salaDeAula(au, chave); }
    catch (e) { const m = chaves.get(); delete m[token]; chaves.set(m); }
  }
  app.textContent = '';
  let t = null;
  try { t = token ? await fonte.turmaPublica(token) : null; } catch (e) { app.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Erro' }), el('span', { text: e.message }))); return; }
  if (!t) { app.append(el('div', { class: 'panel stack' }, el('h1', { text: 'Link inválido' }), el('p', { class: 'muted', text: 'Este link de inscrição não existe. Confira o anúncio no Discord ou peça o link ao instrutor.' }))); return; }
  app.append(cartao(t));
  if (t.descricao) app.append(el('p', { class: 'muted', text: t.descricao }));
  const fechado = t.status !== 'AGENDADA' || new Date(t.inicio) < new Date();
  if (fechado) { app.append(el('div', { class: 'note n-warn' }, el('b', { text: t.status === 'CANCELADA' ? 'Turma cancelada' : 'Inscrições encerradas' }), el('span', { text: t.status === 'CANCELADA' ? 'Acompanhe o canal do Discord para a nova data.' : 'Esta turma já começou ou foi encerrada. Se você está na aula, peça ao instrutor o seu link pessoal: ele abre o conteúdo e a avaliação para você.' }))); return; }

  const g = guarda.get(), ja = minhas.get()[token];
  if (ja && ja.confirmado) return confirmado(t, ja);
  const pat = el('select', { id: 'f-pat' }, el('option', { value: '', text: 'Selecione a patente' }), PATENTES.map(p => el('option', { value: p, text: p, selected: p === g.patente ? 'selected' : null })));
  const err = el('div', { class: 'err' });
  const conf = el('input', { type: 'checkbox', id: 'f-conf' });
  const btn = el('button', { class: 'btn acc', type: 'submit', text: 'Confirmar minha participação' });
  const form = el('form', { class: 'panel stack', novalidate: true },
    el('h2', { text: 'Confirme sua presença' }),
    el('div', { class: 'grid2' },
      el('label', { class: 'f' }, 'Patente', pat),
      el('label', { class: 'f' }, 'Passaporte', el('input', { id: 'f-pass', type: 'text', inputmode: 'numeric', maxlength: '12', autocomplete: 'off', value: g.passaporte || '' }))),
    el('label', { class: 'f' }, 'Nome no jogo', el('input', { id: 'f-nome', type: 'text', maxlength: '60', autocomplete: 'off', value: g.nome || '' })),
    el('label', { class: 'f' }, 'ID do Discord (opcional)', el('input', { id: 'f-dc', type: 'text', inputmode: 'numeric', maxlength: '20', autocomplete: 'off', value: g.discord_id || '' }),
      el('small', { text: 'Com ele, você é marcado no canal nos lembretes de 30 e 10 minutos antes do curso.' })),
    el('details', {}, el('summary', { text: 'Como pegar meu ID do Discord' }), el('ol', {},
      el('li', { text: 'Discord → Configurações de usuário → Avançado.' }), el('li', { text: 'Ative o "Modo desenvolvedor".' }),
      el('li', { text: 'Clique no seu nome (ou na sua foto) e em "Copiar ID do usuário".' }), el('li', { text: 'Cole aqui: são 17 a 20 números.' }))),
    el('label', { class: 'check' }, conf, 'Confirmo que vou participar deste curso no dia e horário acima.'),
    err, btn);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault(); err.textContent = '';
    const d = { patente: pat.value, passaporte: $('#f-pass').value.trim(), nome: $('#f-nome').value.trim(), discord_id: $('#f-dc').value.replace(/\D/g, ''), confirmado: true };
    if (!d.patente || !d.passaporte || !d.nome) return (err.textContent = 'Preencha patente, passaporte e nome.');
    if (d.discord_id && !/^[0-9]{17,20}$/.test(d.discord_id)) return (err.textContent = 'O ID do Discord tem de 17 a 20 números.');
    if (!conf.checked) return (err.textContent = 'Marque a confirmação de participação.');
    btn.disabled = true;
    try {
      const nt = await fonte.inscrever(token, { ...d, chave: chaves.get()[token] });
      if (nt.chave) { const mc = chaves.get(); mc[token] = nt.chave; chaves.set(mc); }
      guarda.set({ patente: d.patente, passaporte: d.passaporte, nome: d.nome, discord_id: d.discord_id });
      const m = minhas.get(); m[token] = { ...d }; minhas.set(m);
      app.textContent = ''; app.append(cartao(nt)); confirmado(nt, d);
    } catch (e) { err.textContent = e.message; btn.disabled = false; }
  });
  app.append(form);
}

function confirmado(t, d) {
  const i = new Date(t.inicio);
  const box = el('div', { class: 'panel stack' },
    el('div', { class: 'note n-ok' }, el('b', { text: 'Presença confirmada' }), el('span', { text: `${d.patente} ${d.nome}, te esperamos ${DIAS[i.getDay()]} às ${p2(i.getHours())}:${p2(i.getMinutes())}.` })),
    el('p', { class: 'small muted', text: d.discord_id ? 'Você será marcado no Discord 30 e 10 minutos antes do início.' : 'Você não informou o ID do Discord, então não será marcado nos lembretes. Fique de olho no canal.' }),
    chaves.get()[token] ? el('div', { class: 'note n-info' }, el('b', { text: 'Na hora do curso, volte a esta página' }), el('span', { text: 'Use este mesmo aparelho e navegador. Quando o instrutor confirmar sua presença, o conteúdo e a avaliação abrem aqui.' })) : null);
  const sair = el('button', { class: 'btn danger sm', type: 'button', text: 'Não vou mais poder ir', onclick: async () => {
    sair.disabled = true;
    try { await fonte.inscrever(token, { ...d, confirmado: false, chave: chaves.get()[token] }); const m = minhas.get(); delete m[token]; minhas.set(m); toast('Sua vaga foi liberada'); carregar(); }
    catch (e) { toast(e.message); sair.disabled = false; }
  } });
  box.append(el('div', { class: 'row' }, sair, el('button', { class: 'btn ghost sm', type: 'button', text: 'Corrigir meus dados', onclick: () => { const m = minhas.get(); m[token] = { ...m[token], confirmado: false }; minhas.set(m); carregar(); } })));
  app.append(box);
}
/* ---------------------------------------------------------- sala de aula */
function salaDeAula(au, chave) {
  const { turma: t, aluno: a } = au;
  app.textContent = ''; app.append(cartao(t));
  const passo = (on, ico, txt) => el('div', { class: on ? 'on' : '' }, el('i', { text: on ? '✓' : ico }), txt);
  app.append(el('div', { class: 'passos' }, passo(a.presente, '1', 'Presença confirmada'), passo(a.conteudo_liberado, '2', 'Conteúdo liberado'), passo(a.feitas > 0, '3', 'Avaliação enviada')));
  const quem = `${a.patente} ${a.nome}`;
  if (t.status === 'CANCELADA') app.append(el('div', { class: 'note n-warn' }, el('b', { text: 'Turma cancelada' }), el('span', { text: 'Acompanhe o canal do Discord.' })));
  else if (!a.presente) app.append(espera(t.status === 'CONCLUIDA' ? 'Aula encerrada' : 'Aguardando o instrutor confirmar sua presença', t.status === 'CONCLUIDA' ? `${quem}, sua presença não foi registrada nesta turma.` : `${quem}, esta página atualiza sozinha. Avise o instrutor que você chegou.`, t.status !== 'CONCLUIDA'));
  if (a.prova_liberada) {
    app.append(el('div', { class: 'panel stack' }, el('div', { class: 'note n-ok' }, el('b', { text: a.feitas ? `Nova tentativa liberada (${a.feitas + 1}ª)` : 'Avaliação liberada' }), el('span', { text: 'Responda com calma. Depois de enviar, não dá para alterar.' })),
      el('button', { class: 'btn acc', type: 'button', text: 'Começar avaliação', onclick: () => fazerProva(chave) })));
  } else if (au.ultima) {
    const vis = au.ultima.nota !== null && au.ultima.nota !== undefined;
    app.append(el('div', { class: 'panel stack' }, el('div', { class: 'note ' + (vis ? (au.ultima.situacao === 'APROVADO' ? 'n-ok' : 'n-bad') : 'n-info') }, el('b', { text: vis ? `${au.ultima.situacao === 'APROVADO' ? 'Aprovado' : 'Reprovado'} na avaliação teórica · nota ${fmtNota(au.ultima.nota)}` : 'Avaliação enviada' }),
      el('span', { text: vis ? `Você acertou ${au.ultima.acertos} de ${au.ultima.total} questões.` : 'O instrutor vai divulgar o resultado. Se ainda houver avaliação prática, siga as orientações dele.' }))));
  } else if (a.presente && !a.conteudo_liberado && t.status === 'EM_ANDAMENTO') app.append(espera('Presença confirmada', 'Aguarde o instrutor liberar o conteúdo. Esta página atualiza sozinha.', true));
  if (PREVIA && au._conferencia) app.append(conferencia(au._conferencia));
  if (au.material) { document.body.classList.add('aula'); app.append(el('h2', { text: 'Material do curso' }), montarMaterial(au.material)); }
  // continua olhando enquanto houver algo para mudar
  if (!PREVIA && t.status !== 'CANCELADA' && !(t.status === 'CONCLUIDA' && !a.prova_liberada)) {
    const sig = JSON.stringify([a, au.ultima && au.ultima.tentativa, !!au.material, t.status]);
    espiao = setInterval(async () => { try { const n = await fonte.aulaAluno(token, chave); if (JSON.stringify([n.aluno, n.ultima && n.ultima.tentativa, !!n.material, n.turma.status]) !== sig) { clearInterval(espiao); salaDeAula(n, chave); } } catch (_) {} }, DEMO ? 2000 : 5000);
  }
}
function espera(tit, txt, pulso) { return el('div', { class: 'panel espera' }, pulso ? el('div', { class: 'pulso' }) : null, el('h2', { text: tit }), el('p', { class: 'muted', text: txt })); }

async function fazerProva(chave) {
  clearInterval(espiao); espiao = null;
  if (PREVIA) { P.etapa = 'prova'; avisar('previa-etapa', { etapa: 'prova' }); }
  let qs;
  try { qs = await fonte.provaAluno(token, chave); } catch (e) { toast(e.message); return PREVIA ? semProva(e.message) : carregar(); }
  document.body.classList.remove('aula');
  const resp = new Array(qs.length).fill(null);
  app.textContent = '';
  const cont = el('span', { class: 'small mono' }), barra = el('div', { class: 'meter' }, el('i'));
  const pinta = () => { const n = resp.filter(x => x !== null).length; cont.textContent = `${n}/${qs.length} respondidas`; barra.firstChild.style.width = (n / qs.length) * 100 + '%'; };
  app.append(el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Avaliação teórica' }), el('h1', { text: `${qs.length} questões` }), el('p', { class: 'muted small', text: 'Marque uma alternativa em cada questão. Não feche esta página até enviar.' }),
    PREVIA ? el('div', { class: 'previa-acao' }, el('span', { class: 'small', text: 'Só na prévia: a ordem das questões e das alternativas muda para cada aluno.' }), el('button', { class: 'btn ghost sm', type: 'button', text: '↻ Embaralhar de novo', onclick: () => fazerProva(chave) })) : null));
  qs.forEach((q, k) => app.append(el('fieldset', { class: 'questao', id: 'q' + k, style: { border: '1px solid var(--line)' } },
    el('legend', { class: 'qn', text: `QUESTÃO ${q.n}${q.topico ? ' · ' + q.topico.toUpperCase() : ''}` }), el('h3', { text: q.pergunta }),
    q.opcoes.map((o, j) => el('label', { class: 'alt' }, el('input', { type: 'radio', name: 'q' + k, value: String(j), onchange: () => { resp[k] = j; pinta(); } }), el('span', { text: o }))))));
  const err = el('div', { class: 'err' });
  const enviar = el('button', { class: 'btn acc', type: 'button', text: 'Enviar avaliação', onclick: async () => {
    const vazias = resp.map((r, k) => (r === null ? k : -1)).filter(k => k >= 0);
    if (vazias.length && !enviar.dataset.ok) { enviar.dataset.ok = '1'; enviar.textContent = `Enviar mesmo assim (${vazias.length} em branco)`; err.textContent = `Faltam ${vazias.length} questão(ões). Elas contam como erro.`; document.getElementById('q' + vazias[0]).scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    enviar.disabled = true; err.textContent = '';
    try { const au = await fonte.enviarProva(token, chave, resp); window.scrollTo(0, 0); toast('Avaliação enviada'); salaDeAula(au, chave); }
    catch (e) { err.textContent = e.message; enviar.disabled = false; }
  } });
  app.append(err, el('div', { class: 'prova-barra' }, cont, barra, enviar));
  pinta(); window.scrollTo(0, 0);
}

function toast(t) { const x = $('#toast'); x.textContent = t; x.hidden = false; setTimeout(() => (x.hidden = true), 3000); }

/* ================================================================ prévia
 * Monta os mesmos objetos que aula_aluno / prova_aluno devolvem, com os dados do curso
 * lidos pela sessão da equipe (db.previaCurso). A prova é embaralhada e corrigida aqui,
 * no navegador: isso só é possível porque quem abre a prévia já pode ver o gabarito.
 * O fluxo real do aluno continua 100% no servidor. */
const P = { d: null, etapa: 'inscricao', cenario: 'aprovado', perm: [], enviada: null };
const ETAPAS_ALUNO = ['inscricao', 'espera', 'presenca', 'material', 'prova', 'resultado'];
function avisar(tipo, extra = {}) { if (PREVIA && window.parent !== window) window.parent.postMessage({ tipo, ...extra }, location.origin); }
const embaralhar = (n) => { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function turmaSim(status) {
  const d = P.d, c = d.curso;
  if (d.turma) return { curso: c.nome, area: d.area.nome, descricao: c.descricao, inicio: d.turma.inicio, fim: d.turma.fim, local: d.turma.local, vagas: d.turma.vagas, status, instrutor: d.turma.instrutor, confirmados: d.turma.confirmados };
  const ini = new Date(); ini.setDate(ini.getDate() + 1); ini.setHours(20, 0, 0, 0);
  const fim = new Date(ini.getTime() + (Number(c.duracao_min) || 60) * 60000);
  return { curso: c.nome, area: d.area.nome, descricao: c.descricao, inicio: ini.toISOString(), fim: fim.toISOString(), local: 'a definir', vagas: Number(c.vagas_padrao) || 10, status, instrutor: `${d.eu.patente} ${d.eu.nome}`.trim(), confirmados: 0 };
}
function corrigir(pares, respostas) {
  let acertos = 0;
  const detalhe = pares.map((x, k) => {
    const r = respostas[k], marc = (typeof r === 'number' && r >= 0 && r < x.p.length) ? x.p[r] : null, ok = marc === x.q.correta;
    if (ok) acertos++;
    return { n: k + 1, questao_id: x.q.id, topico: x.q.topico, pergunta: x.q.pergunta, marcada: marc === null ? '(em branco)' : x.q.opcoes[marc], correta: x.q.opcoes[x.q.correta], ok };
  });
  const total = detalhe.length, nota = total ? Math.round((acertos / total) * 100) / 10 : 0;
  return { tentativa: 1, enviado_em: new Date().toISOString(), acertos, total, nota, situacao: nota >= Number(P.d.curso.nota_minima ?? 7) ? 'APROVADO' : 'REPROVADO', detalhe };
}
// prova de exemplo: aprovado acerta tudo; reprovado fica uma questão abaixo da nota mínima
function provaExemplo(aprovado) {
  const qs = P.d.questoes, n = qs.length, min = Number(P.d.curso.nota_minima ?? 7);
  const certas = aprovado ? n : Math.max(0, Math.ceil((n * min) / 10) - 1);
  return corrigir(qs.map(q => ({ q, p: q.opcoes.map((_, j) => j) })), qs.map((q, k) => (k < certas ? q.correta : (q.correta + 1) % q.opcoes.length)));
}
// o aluno só recebe a nota quando o curso mostra a nota (igual ao servidor)
const mascarar = (r) => (P.d.curso.mostrar_nota ? { tentativa: r.tentativa, enviado_em: r.enviado_em, situacao: r.situacao, nota: r.nota, acertos: r.acertos, total: r.total } : { tentativa: r.tentativa, enviado_em: r.enviado_em, situacao: null, nota: null, acertos: null, total: r.total });

function aulaSim(etapa, cenario) {
  const g = { patente: 'Soldado', nome: 'Aluno de exemplo', passaporte: '0000', ...guarda.get() };
  const a = { nome: g.nome, patente: g.patente, passaporte: g.passaporte, confirmado: true, presente: etapa !== 'espera', conteudo_liberado: false, prova_liberada: false, tentativas: 1, feitas: 0 };
  let ultima = null, material = null, conf = null;
  if (etapa === 'material' || etapa === 'resultado') { a.conteudo_liberado = true; material = P.d.materiais.map(m => ({ titulo: m.titulo, conteudo: m.conteudo })); }
  if (etapa === 'resultado' && P.d.questoes.length) {
    const r = cenario === 'enviada' && P.enviada ? P.enviada : provaExemplo(cenario === 'aprovado' || cenario === 'enviada');
    a.feitas = 1; ultima = mascarar(r); conf = r;
    if (cenario === 'nova') { a.tentativas = 2; a.prova_liberada = true; }
  }
  return { turma: turmaSim(etapa === 'inscricao' ? 'AGENDADA' : 'EM_ANDAMENTO'), aluno: a, ultima, material, _conferencia: conf };
}
const fontePrevia = {
  async turmaPublica() { return turmaSim('AGENDADA'); },
  async inscrever(_tk, d) {
    if (!/^[0-9A-Z-]{1,12}$/i.test(String(d.passaporte || '').trim())) throw new Error('Passaporte inválido: use só números e letras.');
    const t = turmaSim('AGENDADA');
    return { ...t, confirmados: t.confirmados + (d.confirmado ? 1 : 0), chave: d.chave ? null : 'previa' };
  },
  async aulaAluno() { return aulaSim(P.etapa, P.cenario); },
  async provaAluno() {
    const qs = P.d.questoes;
    if (!qs.length) throw new Error('Este curso ainda não tem questões cadastradas. Avise o instrutor.');
    P.perm = embaralhar(qs.length).map(i => ({ q: qs[i], p: embaralhar(qs[i].opcoes.length) }));
    return P.perm.map((x, k) => ({ n: k + 1, topico: x.q.topico, pergunta: x.q.pergunta, opcoes: x.p.map(j => x.q.opcoes[j]) }));
  },
  async enviarProva(_tk, _ch, respostas) {
    P.enviada = corrigir(P.perm, respostas); P.etapa = 'resultado'; P.cenario = 'enviada';
    avisar('previa-etapa', { etapa: 'resultado', cenario: 'enviada' });
    return aulaSim('resultado', 'enviada');
  },
};
function conferencia(r) {
  return el('div', { class: 'panel stack previa-conf' },
    el('span', { class: 'eyebrow', text: 'Só na prévia · conferência do instrutor' }),
    el('h3', { text: `Nota ${fmtNota(r.nota)} · ${r.acertos}/${r.total} · ${r.situacao === 'APROVADO' ? 'Aprovado' : 'Reprovado'}` }),
    el('p', { class: 'small muted', text: P.d.curso.mostrar_nota ? 'O aluno vê a nota acima. Esta lista de respostas só a equipe vê.' : 'Este curso não mostra a nota ao aluno: ele vê só "Avaliação enviada". Esta conferência só a equipe vê.' }),
    el('div', { class: 'det-q' }, r.detalhe.map(d => el('div', { class: d.ok ? '' : 'x' }, el('b', { text: `${d.n}. ${d.pergunta}` }),
      el('small', { text: `Marcou: ${d.marcada}` }), d.ok ? null : el('small', { text: `Correta: ${d.correta}` })))));
}
function semProva(m) { app.textContent = ''; app.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Sem avaliação teórica' }), el('span', { text: m }))); }
function irPara(etapa, cenario) {
  if (!ETAPAS_ALUNO.includes(etapa)) etapa = 'inscricao';
  P.etapa = etapa; if (cenario) P.cenario = cenario;
  clearInterval(espiao); espiao = null; document.body.classList.remove('aula'); window.scrollTo(0, 0);
  if (etapa === 'inscricao') { minhas.set({}); chaves.set({}); return carregar(); }
  if (etapa === 'prova') return fazerProva('previa');
  salaDeAula(aulaSim(etapa, P.cenario), 'previa');
}
async function iniciarPrevia() {
  document.body.classList.add('previa'); document.title = 'Prévia do aluno · BPE';
  document.body.prepend(el('div', { class: 'previa-faixa', role: 'note' }, el('b', { text: 'PRÉVIA' }), ' · nada é salvo nem enviado'));
  window.addEventListener('storage', (e) => { if (e.key === 'bpe_tema') tema.aplica(e.newValue); }); // o tema trocado no painel vale aqui também
  const negar = (txt) => { app.textContent = ''; app.append(el('div', { class: 'panel stack' }, el('h1', { text: 'Prévia indisponível' }), el('p', { class: 'muted', text: txt }))); avisar('previa-erro'); };
  let d = null;
  try { d = await db.previaCurso(PREVIA, prm.get('turma') || null); } catch (e) { return negar(e.message); }
  if (!d || d.erro) return negar(d && d.erro === 'curso' ? 'Curso não encontrado.' : 'A prévia é para a equipe: entre no painel e abra pelo curso.');
  P.d = d; fonte = fontePrevia;
  guarda.set({ patente: 'Soldado', passaporte: '0000', nome: 'Aluno de exemplo', discord_id: '' });
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== window.parent) return;
    const m = e.data || {}; if (m.tipo === 'previa') irPara(m.etapa, m.cenario);
  });
  irPara(prm.get('etapa') || 'inscricao', prm.get('cenario'));
  avisar('previa-pronta');
}

if (PREVIA) iniciarPrevia(); else carregar();
