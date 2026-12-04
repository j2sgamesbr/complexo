// Regras da aula, usadas pelo painel do instrutor, pela página do aluno e pelos relatórios.

const mk = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v); }
  kids.flat(Infinity).forEach(x => x != null && x !== false && e.append(x));
  return e;
};

/* ------------------------------------------------ material do curso
 * Uma instrução por linha (mesmo formato da plataforma antiga):
 *   texto → parágrafo · "- item" → lista · "## Subtítulo"
 *   ALERTA: / ATENÇÃO: / DICA: texto  (ou "Título | texto")  → caixas
 *   RÁDIO: texto → exemplo de modulação · CÓDIGO: 10-20 = Localização · TABELA: a = b · FONTE: nota
 *   **negrito**  `10-80`  [[SHIFT]]
 */
export const AJUDA_MATERIAL = [
  ['texto comum', 'parágrafo'], ['- item', 'item de lista'], ['## Subtítulo', 'subtítulo'],
  ['ALERTA: texto', 'caixa vermelha (ALERTA: Título | texto)'], ['ATENÇÃO: texto', 'caixa amarela'], ['DICA: texto', 'caixa azul'],
  ['RÁDIO: texto', 'exemplo de modulação'], ['CÓDIGO: 10-20 = Localização', 'tabela de códigos'], ['TABELA: esquerda = direita', 'tabela de duas colunas'],
  ['FONTE: texto', 'nota no rodapé'], ['IMAGEM: endereço | legenda', 'imagem (use o botão 🖼 para enviar do computador)'],
  ['VÍDEO: link do YouTube | legenda', 'vídeo dentro do material'], ['**negrito**  `10-80`  [[SHIFT]]', 'destaques'],
];
export function inline(txt) {
  const frag = document.createDocumentFragment();
  String(txt).split(/(\*\*[^*]+\*\*|`[^`]+`|\[\[[^\]]+\]\])/g).forEach(p => {
    if (!p) return;
    if (/^\*\*[^*]+\*\*$/.test(p)) frag.append(mk('strong', { text: p.slice(2, -2) }));
    else if (/^`[^`]+`$/.test(p)) frag.append(mk('span', { class: 'code', text: p.slice(1, -1) }));
    else if (/^\[\[[^\]]+\]\]$/.test(p)) frag.append(mk('span', { class: 'kbd', text: p.slice(2, -2) }));
    else frag.append(document.createTextNode(p));
  });
  return frag;
}
export const semMarcas = (t) => String(t).replace(/\*\*|`|\[\[|\]\]/g, '');
// endereços aceitos em imagens e vídeos (nada de javascript: e afins)
const urlSegura = (u) => /^demo-img:[a-z0-9-]+$/i.test(u) || /^https?:\/\/[^\s"'<>]+$/i.test(u) || /^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(u);
export function idYouTube(u) {
  const m = String(u).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i);
  return m ? m[1] : null;
}
function midia(tipo, resto) {
  const j = resto.indexOf(' | '); const url = (j >= 0 ? resto.slice(0, j) : resto).trim(), leg = j >= 0 ? resto.slice(j + 3).trim() : '';
  if (!urlSegura(url)) return mk('div', { class: 'note n-warn' }, mk('b', { text: tipo === 'imagem' ? 'Imagem com endereço inválido' : 'Vídeo com endereço inválido' }), mk('span', { text: url || '(vazio)' }));
  const cap = leg ? mk('figcaption', {}, inline(leg)) : null;
  if (tipo === 'imagem') {
    const src = /^demo-img:/i.test(url) ? ((window.__bpeImagemDemo && window.__bpeImagemDemo(url)) || '') : url; // demonstração: imagem guardada no navegador
    const img = mk('img', { src, alt: leg || 'Imagem do material', loading: 'lazy' });
    const a = /^demo-img:/i.test(url) ? img : mk('a', { href: url, target: '_blank', rel: 'noopener', title: 'Abrir em tamanho real' }, img);
    return mk('figure', { class: 'midia' }, a, cap);
  }
  const yt = idYouTube(url);
  if (yt) {
    const t = (url.match(/[?&]t=(\d+)/) || [])[1];
    return mk('figure', { class: 'midia' }, mk('div', { class: 'video' }, mk('iframe', { src: `https://www.youtube-nocookie.com/embed/${yt}${t ? '?start=' + t : ''}`, title: leg || 'Vídeo do material', loading: 'lazy', allow: 'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen', allowfullscreen: 'true', referrerpolicy: 'strict-origin-when-cross-origin' })), cap);
  }
  if (/\.(mp4|webm)(\?|$)/i.test(url)) return mk('figure', { class: 'midia' }, mk('video', { src: url, controls: 'true', preload: 'metadata' }), cap);
  return mk('p', {}, mk('a', { class: 'btn ghost sm', href: url, target: '_blank', rel: 'noopener', text: '▶ ' + (leg || 'Assistir ao vídeo') }));
}
const CAIXAS = { alerta: ['n-bad', 'Alerta'], atencao: ['n-warn', 'Atenção'], dica: ['n-info', 'Dica'] };
export function renderConteudo(txt) {
  const frag = document.createDocumentFragment();
  let ul = null, grid = null;
  const fecha = () => { ul = null; grid = null; };
  String(txt || '').split(/\r?\n/).forEach(raw => {
    const l = raw.trim();
    if (!l) { fecha(); return; }
    if (/^-\s+/.test(l)) { grid = null; if (!ul) { ul = mk('ul'); frag.append(ul); } ul.append(mk('li', {}, inline(l.replace(/^-\s+/, '')))); return; }
    const m = l.match(/^(ALERTA|ATEN[ÇC][ÃA]O|DICA|R[ÁA]DIO|C[ÓO]DIGO|TABELA|FONTE|IMAGEM|V[ÍI]DEO)\s*:\s*(.*)$/i);
    if (m) {
      const tipo = m[1].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), resto = m[2];
      if (tipo === 'codigo' || tipo === 'tabela') {
        ul = null; if (!grid) { grid = mk('div', { class: 'codes' }); frag.append(grid); }
        const i = resto.indexOf('='); const esq = i >= 0 ? resto.slice(0, i).trim() : resto, dir = i >= 0 ? resto.slice(i + 1).trim() : '';
        grid.append(mk('div', { class: 'cr' }, tipo === 'codigo' ? mk('span', { class: 'code', text: esq }) : mk('strong', {}, inline(esq)), mk('span', {}, inline(dir))));
        return;
      }
      fecha();
      if (tipo === 'imagem' || tipo === 'video') { frag.append(midia(tipo, resto)); return; }
      if (tipo === 'radio') { frag.append(mk('figure', { class: 'radio' }, mk('figcaption', { text: 'Rádio' }), mk('blockquote', {}, inline(resto)))); return; }
      if (tipo === 'fonte') { frag.append(mk('p', { class: 'small muted' }, inline(resto))); return; }
      const [cls, rot] = CAIXAS[tipo]; const j = resto.indexOf(' | ');
      frag.append(mk('div', { class: 'note ' + cls }, mk('b', { text: j >= 0 ? resto.slice(0, j) : rot }), mk('span', {}, inline(j >= 0 ? resto.slice(j + 3) : resto))));
      return;
    }
    fecha();
    if (/^##\s+/.test(l)) { frag.append(mk('h3', {}, inline(l.replace(/^##\s+/, '')))); return; }
    frag.append(mk('p', {}, inline(l)));
  });
  return frag;
}
/** Material completo com índice lateral. secoes = [{titulo, conteudo}] */
export function montarMaterial(secoes) {
  const toc = mk('nav', { class: 'mat-toc', 'aria-label': 'Tópicos' }), doc = mk('div', { class: 'mat-doc' });
  if (!secoes.length) doc.append(mk('p', { class: 'muted', text: 'O material deste curso ainda não foi cadastrado.' }));
  secoes.forEach((s, i) => {
    const id = 'sec-' + (i + 1), n = String(i + 1).padStart(2, '0');
    doc.append(mk('section', { class: 'mat-sec', id }, mk('div', { class: 'mat-h' }, mk('span', { class: 'mat-n', text: n }), mk('h2', {}, inline(s.titulo))), renderConteudo(s.conteudo)));
    const a = mk('a', { href: '#' + id }, mk('span', { text: n }), semMarcas(s.titulo));
    a.addEventListener('click', (e) => { e.preventDefault(); document.getElementById(id).scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    toc.append(a);
  });
  return mk('div', { class: 'material' }, toc, doc);
}

/* ------------------------------------------------ avaliação prática
 * checklist: config.criterios = [{rotulo, pontos, elim}]  · registro.marcados = [bool]
 * repeticao: config = {itens, chances, desconto, rotuloItem, resultados: [{rotulo, pct}]} · registro.grade = [[idx|null]]
 */
export function calcPratica(crit, reg) {
  const cfg = crit.config || {}; let nota = 0, elim = false; const itensNota = [];
  if (crit.tipo === 'repeticao') {
    const itens = Number(cfg.itens) || 0, chances = Number(cfg.chances) || 1, desc = Number(cfg.desconto) || 0, res = cfg.resultados || [];
    let soma = 0;
    for (let i = 0; i < itens; i++) {
      const linha = (reg.grade && reg.grade[i]) || []; let best = -1, bestIdx = 0;
      for (let j = 0; j < chances; j++) { const v = linha[j]; if (v === null || v === undefined || v === '' || !res[v]) continue; const p = Number(res[v].pct) || 0; if (p > best) { best = p; bestIdx = j; } }
      const item = best < 0 ? 0 : Math.max(0, best - desc * bestIdx); itensNota.push(item); soma += item;
    }
    nota = itens ? soma / itens / 10 : 0;
  } else {
    const cs = cfg.criterios || [], marc = reg.marcados || []; let total = 0, got = 0;
    cs.forEach((c, i) => { const p = Number(c.pontos) || 0; total += p; if (marc[i]) got += p; else if (c.elim) elim = true; });
    nota = total ? (got / total) * 10 : 0;
  }
  nota = Math.round(nota * 10) / 10;
  return { nota, elim, itensNota, situacao: (!elim && nota >= Number(crit.nota_minima)) ? 'APROVADO' : 'REPROVADO' };
}

/* ------------------------------------------------ situação do aluno no curso
 * Teórica: vale a última prova. Prática: vale a última avaliação de cada critério ativo.
 * Curso sem questões não exige teórica; sem critério ativo não exige prática.
 */
export function situacaoAluno({ inscricao, provas, avaliacoes, criterios, temQuestoes }) {
  const pv = provas.filter(p => p.inscricao_id === inscricao.id).sort((a, b) => a.tentativa - b.tentativa);
  const ult = pv[pv.length - 1] || null;
  const teorica = !temQuestoes ? 'DISPENSADA' : !ult ? 'PENDENTE' : ult.situacao;
  const ativos = criterios.filter(c => c.ativo);
  const porCrit = {};
  ativos.forEach(c => {
    const regs = avaliacoes.filter(a => a.inscricao_id === inscricao.id && a.criterio_id === c.id).sort((a, b) => a.tentativa - b.tentativa);
    const u = regs[regs.length - 1]; porCrit[c.id] = u ? { nota: Number(u.nota), situacao: u.situacao, tentativa: u.tentativa, id: u.id } : null;
  });
  const sts = ativos.map(c => (porCrit[c.id] ? porCrit[c.id].situacao : 'PENDENTE'));
  const pratica = !ativos.length ? 'DISPENSADA' : sts.every(s => s === 'APROVADO') ? 'APROVADO' : sts.some(s => s === 'REPROVADO') ? 'REPROVADO' : 'PENDENTE';
  const ok = (s) => s === 'APROVADO' || s === 'DISPENSADA';
  let final = 'EM ANDAMENTO';
  if (!inscricao.presente) final = 'AUSENTE';
  else if (teorica === 'REPROVADO' || pratica === 'REPROVADO') final = 'REPROVADO';
  else if (ok(teorica) && ok(pratica) && !(teorica === 'DISPENSADA' && pratica === 'DISPENSADA')) final = 'APROVADO';
  else if (teorica === 'DISPENSADA' && pratica === 'DISPENSADA') final = 'PRESENTE';
  return { ultima: ult, tentativasFeitas: pv.length, teorica, pratica, porCrit, final };
}
export const SIT_PILL = { APROVADO: 'p-ok', REPROVADO: 'p-bad', PENDENTE: 'p-off', 'EM ANDAMENTO': 'p-info', AUSENTE: 'p-off', PRESENTE: 'p-ok', DISPENSADA: 'p-off' };
export const SIT_TXT = { APROVADO: 'Aprovado', REPROVADO: 'Reprovado', PENDENTE: 'Pendente', 'EM ANDAMENTO': 'Em andamento', AUSENTE: 'Ausente', PRESENTE: 'Presente', DISPENSADA: 'Não exigida' };
export const fmtNota = (n) => (n === null || n === undefined || n === '' ? '—' : Number(n).toFixed(1).replace('.', ','));
