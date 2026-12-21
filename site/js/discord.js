// Variáveis dos modelos de anúncio e prévia no estilo do Discord.

export const VARIAVEIS = [
  ['{curso}', 'Nome do curso'], ['{area}', 'Área (Cursos, Academy…)'], ['{descricao}', 'Descrição do curso'],
  ['{data}', 'Data por extenso (ex.: sábado, 12/12)'], ['{hora}', 'Horário de início (ex.: 20:00)'], ['{hora_fim}', 'Horário de término'],
  ['{data_discord}', 'Data e hora que o Discord mostra no fuso de cada um'], ['{relativo}', '"em 2 horas" — o Discord atualiza sozinho'],
  ['{duracao}', 'Duração (ex.: 60 min)'], ['{instrutor}', 'Patente e nome do instrutor'], ['{auxiliar}', 'Estagiário/auxiliar (se houver)'],
  ['{local}', 'Local'], ['{vagas}', 'Total de vagas'], ['{link}', 'Link de inscrição'], ['{cargo}', 'Menção ao cargo da área (se configurado)'],
];

const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const p2 = (n) => String(n).padStart(2, '0');
export const fmtData = (d) => `${DIAS[d.getDay()]}, ${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
export const fmtHora = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

export function preencher(modelo, v) {
  const ini = new Date(v.inicio), fim = new Date(v.fim), unix = Math.floor(ini.getTime() / 1000);
  const map = {
    curso: v.curso, area: v.area, descricao: v.descricao || '', data: fmtData(ini), hora: fmtHora(ini), hora_fim: fmtHora(fim),
    data_discord: `<t:${unix}:F>`, relativo: `<t:${unix}:R>`, duracao: Math.round((fim - ini) / 60000) + ' min',
    instrutor: v.instrutor || '', auxiliar: v.auxiliar || '—', local: v.local || 'a definir', vagas: String(v.vagas || ''),
    link: v.link || '', cargo: v.cargo_id ? `<@&${v.cargo_id}>` : '',
  };
  return String(modelo || '').replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
}

/* ---------------- prévia: subconjunto do markdown do Discord ---------------- */
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function timestamp(unix, f) {
  const d = new Date(Number(unix) * 1000);
  if (isNaN(d)) return '';
  const data = d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (f === 'R') {
    const s = Math.round((d - Date.now()) / 1000), a = Math.abs(s);
    const [n, u] = a < 60 ? [a, 'segundo'] : a < 3600 ? [Math.round(a / 60), 'minuto'] : a < 86400 ? [Math.round(a / 3600), 'hora'] : [Math.round(a / 86400), 'dia'];
    const txt = `${n} ${u}${n !== 1 ? 's' : ''}`;
    return s >= 0 ? `em ${txt}` : `há ${txt}`;
  }
  return { t: hora, T: d.toLocaleTimeString('pt-BR'), d: d.toLocaleDateString('pt-BR'), D: data, f: `${data} ${hora}`, F: `${DIAS[d.getDay()]}, ${data} ${hora}` }[f || 'f'] || `${data} ${hora}`;
}

function inline(s, nomes) {
  // s já vem escapado
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  s = s.replace(/&lt;t:(-?\d+)(?::([tTdDfFR]))?&gt;/g, (_, u, f) => `<span class="dc-ts">${esc(timestamp(u, f))}</span>`);
  s = s.replace(/&lt;@&amp;(\d+)&gt;/g, (_, id) => `<span class="dc-men">@${esc((nomes && nomes.cargo) || 'cargo')}</span>`);
  s = s.replace(/&lt;@!?(\d+)&gt;/g, (_, id) => `<span class="dc-men">@${esc((nomes && nomes.usuarios && nomes.usuarios[id]) || 'usuário')}</span>`);
  s = s.replace(/@(everyone|here)\b/g, '<span class="dc-men">@$1</span>');
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  s = s.replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>');
  s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  s = s.replace(/__(.+?)__/g, '<u>$1</u>');
  s = s.replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>');
  s = s.replace(/(^|[^\w])_(?!\s)(.+?)_(?!\w)/g, '$1<i>$2</i>');
  s = s.replace(/~~(.+?)~~/g, '<s>$1</s>');
  s = s.replace(/\|\|(.+?)\|\|/g, '<span class="dc-spoiler" title="Spoiler">$1</span>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
  return s;
}

export function renderDiscord(texto, nomes) {
  // blocos de código como o Discord: ```texto``` numa linha só, ou em várias linhas (a 1ª linha pode ser só a linguagem)
  const blocos = [];
  const fonte = esc(String(texto || '')).replace(/```(?:([\w+-]+)\n)?([\s\S]*?)```/g, (m, _lang, c, pos, tudo) => {
    const antes = pos === 0 || tudo[pos - 1] === '\n' ? '' : '\n', depois = pos + m.length >= tudo.length || tudo[pos + m.length] === '\n' ? '' : '\n';
    return `${antes}\u0001${blocos.push(c.replace(/^\n+|\n+$/g, '')) - 1}\u0001${depois}`;
  });
  const linhas = fonte.split('\n');
  const out = [];
  let i = 0, lista = null;
  const fechaLista = () => { if (lista) { out.push(`</${lista}>`); lista = null; } };
  while (i < linhas.length) {
    let l = linhas[i];
    const bloco = l.match(/^\u0001(\d+)\u0001$/);
    if (bloco) { fechaLista(); out.push(`<pre class="dc-pre">${blocos[bloco[1]]}</pre>`); i++; continue; }
    if (/^```/.test(l)) {
      fechaLista(); const buf = []; i++;
      while (i < linhas.length && !/^```/.test(linhas[i])) buf.push(linhas[i++]);
      out.push(`<pre class="dc-pre">${buf.join('\n')}</pre>`); i++; continue;
    }
    if (/^&gt;&gt;&gt; /.test(l)) { fechaLista(); const resto = [l.slice(13)].concat(linhas.slice(i + 1)); out.push(`<blockquote>${resto.map(x => inline(x, nomes)).join('<br>')}</blockquote>`); break; }
    let m;
    if ((m = l.match(/^(#{1,3}) (.+)$/))) { fechaLista(); out.push(`<div class="dc-h${m[1].length}">${inline(m[2], nomes)}</div>`); i++; continue; }
    if ((m = l.match(/^-# (.+)$/))) { fechaLista(); out.push(`<div class="dc-sub">${inline(m[1], nomes)}</div>`); i++; continue; }
    if ((m = l.match(/^&gt; ?(.*)$/))) { fechaLista(); const q = [m[1]]; i++; while (i < linhas.length && (m = linhas[i].match(/^&gt; ?(.*)$/))) { q.push(m[1]); i++; } out.push(`<blockquote>${q.map(x => inline(x, nomes)).join('<br>')}</blockquote>`); continue; }
    if ((m = l.match(/^\s*[-*] (.+)$/))) { if (lista !== 'ul') { fechaLista(); out.push('<ul>'); lista = 'ul'; } out.push(`<li>${inline(m[1], nomes)}</li>`); i++; continue; }
    if ((m = l.match(/^\s*\d+\. (.+)$/))) { if (lista !== 'ol') { fechaLista(); out.push('<ol>'); lista = 'ol'; } out.push(`<li>${inline(m[1], nomes)}</li>`); i++; continue; }
    fechaLista();
    out.push(l.trim() === '' ? '<div class="dc-br"></div>' : `<div>${inline(l, nomes)}</div>`);
    i++;
  }
  fechaLista();
  return out.join('');
}

/* ---------------- barra de formatação ---------------- */
export const FERRAMENTAS = [
  { t: 'B', d: 'Negrito', w: ['**', '**'], css: 'font-weight:800' },
  { t: 'I', d: 'Itálico', w: ['*', '*'], css: 'font-style:italic' },
  { t: 'U', d: 'Sublinhado', w: ['__', '__'], css: 'text-decoration:underline' },
  { t: 'S', d: 'Riscado', w: ['~~', '~~'], css: 'text-decoration:line-through' },
  { sep: true },
  { t: 'H1', d: 'Título grande', l: '# ' }, { t: 'H2', d: 'Título médio', l: '## ' }, { t: 'H3', d: 'Título pequeno', l: '### ' },
  { t: '-#', d: 'Texto pequeno (subtexto)', l: '-# ' },
  { sep: true },
  { t: '•', d: 'Lista', l: '- ' }, { t: '1.', d: 'Lista numerada', l: '1. ' }, { t: '❝', d: 'Citação', l: '> ' },
  { t: '</>', d: 'Código', w: ['`', '`'] }, { t: '▤', d: 'Bloco de código', w: ['```\n', '\n```'] },
  { t: '▒', d: 'Spoiler', w: ['||', '||'] }, { t: '🔗', d: 'Link com texto', link: true },
  { sep: true },
  { t: '@cargo', d: 'Mencionar o cargo da área', ins: '{cargo}' }, { t: '@everyone', d: 'Mencionar todos', ins: '@everyone' },
];
export const EMOJIS = ['📢', '🗓️', '⏰', '👮', '📍', '🎟️', '✅', '❌', '⚠️', '🚓', '📻', '🎓', '⭐', '🔔', '📌', '➡️'];

export function aplicar(ta, f) {
  const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value, sel = v.slice(s, e);
  let novo, cs, ce;
  if (f.w) { const txt = sel || 'texto'; novo = v.slice(0, s) + f.w[0] + txt + f.w[1] + v.slice(e); cs = s + f.w[0].length; ce = cs + txt.length; }
  else if (f.l) {
    const ini = v.lastIndexOf('\n', s - 1) + 1, fimSel = e === s ? e : e;
    const bloco = v.slice(ini, fimSel).split('\n').map(x => (x.startsWith(f.l) ? x.slice(f.l.length) : f.l + x.replace(/^(#{1,3} |-# |- |1\. |> )/, ''))).join('\n');
    novo = v.slice(0, ini) + bloco + v.slice(fimSel); cs = ini; ce = ini + bloco.length;
  } else if (f.link) { const txt = sel || 'texto do link'; const ins = `[${txt}](https://)`; novo = v.slice(0, s) + ins + v.slice(e); cs = s + txt.length + 3; ce = cs + 8; }
  else { const ins = f.ins; novo = v.slice(0, s) + ins + v.slice(e); cs = ce = s + ins.length; }
  ta.value = novo; ta.focus(); ta.setSelectionRange(cs, ce); ta.dispatchEvent(new Event('input', { bubbles: true }));
}
