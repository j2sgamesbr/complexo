
import { db, DEMO } from './db.js?v=dev';
import { montarMaterial, fmtNota } from './aula.js?v=dev';
const PATENTES = ['Recruta', 'Soldado', 'Cabo', '3º Sargento', '2º Sargento', '1º Sargento', 'Subtenente', 'Aspirante', '2º Tenente', '1º Tenente', 'Capitão', 'Major', 'Tenente-Coronel', 'Coronel'];
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const p2 = (n) => String(n).padStart(2, '0');
const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); } kids.flat().forEach(x => x != null && x !== false && e.append(x)); return e; };
const guarda = { get() { try { return JSON.parse(localStorage.getItem('bpe_inscrito')) || {}; } catch (_) { return {}; } }, set(v) { try { localStorage.setItem('bpe_inscrito', JSON.stringify(v)); } catch (_) {} } };
const minhas = { get() { try { return JSON.parse(localStorage.getItem('bpe_minhas')) || {}; } catch (_) { return {}; } }, set(v) { try { localStorage.setItem('bpe_minhas', JSON.stringify(v)); } catch (_) {} } };
if (DEMO) $('#demo').hidden = false;
{ // tema claro / escuro / sistema
  const I = { light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', dark: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>', auto: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>' };
  const N = { light: 'Tema claro', dark: 'Tema escuro', auto: 'Seguir o sistema' };
  const atual = () => document.documentElement.dataset.theme || 'auto';
  const box = $('#tema');
  const pinta = () => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === atual())));
  Object.keys(I).forEach(t => { const b = el('button', { type: 'button', 'data-t': t, title: N[t], 'aria-label': N[t] }); b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[t]}</svg>`;
    b.addEventListener('click', () => { if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; try { localStorage.setItem('bpe_tema', t); } catch (_) {} pinta(); }); box.append(b); });
  pinta();
}
$('#sub').textContent = (window.BPE_CONFIG || {}).SUBTITULO || 'Batalhão de Polícia Estadual';
const prm = new URLSearchParams(location.search);
const token = prm.get('t') || '';
const chaves = { get() { try { return JSON.parse(localStorage.getItem('bpe_aluno')) || {}; } catch (_) { return {}; } }, set(v) { try { localStorage.setItem('bpe_aluno', JSON.stringify(v)); } catch (_) {} } };
if (prm.get('a') && token) { const m = chaves.get(); m[token] = prm.get('a'); chaves.set(m); history.replaceState(null, '', location.pathname + '?t=' + encodeURIComponent(token)); }
let espiao = null; // atualização automática enquanto espera o instrutor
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
    try { const au = await db.aulaAluno(token, chave); if (au.turma.status !== 'AGENDADA') return salaDeAula(au, chave); }
    catch (e) { const m = chaves.get(); delete m[token]; chaves.set(m); }
  }
  app.textContent = '';
  let t = null;
  try { t = token ? await db.turmaPublica(token) : null; } catch (e) { app.append(el('div', { class: 'note n-bad' }, el('b', { text: 'Erro' }), el('span', { text: e.message }))); return; }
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
      const nt = await db.inscrever(token, { ...d, chave: chaves.get()[token] });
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
    try { await db.inscrever(token, { ...d, confirmado: false, chave: chaves.get()[token] }); const m = minhas.get(); delete m[token]; minhas.set(m); toast('Sua vaga foi liberada'); carregar(); }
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
  if (au.material) { document.body.classList.add('aula'); app.append(el('h2', { text: 'Material do curso' }), montarMaterial(au.material)); }
  // continua olhando enquanto houver algo para mudar
  if (t.status !== 'CANCELADA' && !(t.status === 'CONCLUIDA' && !a.prova_liberada)) {
    const sig = JSON.stringify([a, au.ultima && au.ultima.tentativa, !!au.material, t.status]);
    espiao = setInterval(async () => { try { const n = await db.aulaAluno(token, chave); if (JSON.stringify([n.aluno, n.ultima && n.ultima.tentativa, !!n.material, n.turma.status]) !== sig) { clearInterval(espiao); salaDeAula(n, chave); } } catch (_) {} }, DEMO ? 2000 : 5000);
  }
}
function espera(tit, txt, pulso) { return el('div', { class: 'panel espera' }, pulso ? el('div', { class: 'pulso' }) : null, el('h2', { text: tit }), el('p', { class: 'muted', text: txt })); }

async function fazerProva(chave) {
  clearInterval(espiao); espiao = null;
  let qs;
  try { qs = await db.provaAluno(token, chave); } catch (e) { toast(e.message); return carregar(); }
  document.body.classList.remove('aula');
  const resp = new Array(qs.length).fill(null);
  app.textContent = '';
  const cont = el('span', { class: 'small mono' }), barra = el('div', { class: 'meter' }, el('i'));
  const pinta = () => { const n = resp.filter(x => x !== null).length; cont.textContent = `${n}/${qs.length} respondidas`; barra.firstChild.style.width = (n / qs.length) * 100 + '%'; };
  app.append(el('div', { class: 'stack', style: { gap: '4px' } }, el('span', { class: 'eyebrow', text: 'Avaliação teórica' }), el('h1', { text: `${qs.length} questões` }), el('p', { class: 'muted small', text: 'Marque uma alternativa em cada questão. Não feche esta página até enviar.' })));
  qs.forEach((q, k) => app.append(el('fieldset', { class: 'questao', id: 'q' + k, style: { border: '1px solid var(--line)' } },
    el('legend', { class: 'qn', text: `QUESTÃO ${q.n}${q.topico ? ' · ' + q.topico.toUpperCase() : ''}` }), el('h3', { text: q.pergunta }),
    q.opcoes.map((o, j) => el('label', { class: 'alt' }, el('input', { type: 'radio', name: 'q' + k, value: String(j), onchange: () => { resp[k] = j; pinta(); } }), el('span', { text: o }))))));
  const err = el('div', { class: 'err' });
  const enviar = el('button', { class: 'btn acc', type: 'button', text: 'Enviar avaliação', onclick: async () => {
    const vazias = resp.map((r, k) => (r === null ? k : -1)).filter(k => k >= 0);
    if (vazias.length && !enviar.dataset.ok) { enviar.dataset.ok = '1'; enviar.textContent = `Enviar mesmo assim (${vazias.length} em branco)`; err.textContent = `Faltam ${vazias.length} questão(ões). Elas contam como erro.`; document.getElementById('q' + vazias[0]).scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    enviar.disabled = true; err.textContent = '';
    try { const au = await db.enviarProva(token, chave, resp); window.scrollTo(0, 0); toast('Avaliação enviada'); salaDeAula(au, chave); }
    catch (e) { err.textContent = e.message; enviar.disabled = false; }
  } });
  app.append(err, el('div', { class: 'prova-barra' }, cont, barra, enviar));
  pinta(); window.scrollTo(0, 0);
}

function toast(t) { const x = $('#toast'); x.textContent = t; x.hidden = false; setTimeout(() => (x.hidden = true), 3000); }
carregar();
