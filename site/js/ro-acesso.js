// Portão do Gerador de R.O.: exige o acesso da Plataforma BPE (passaporte + senha) e registra o uso para controle.
// Quem não entrou vai para a tela única de acesso na página inicial (index.html#/?volta=ro.html) e volta para cá depois.
import { db, DEMO } from './db.js?v=dev';

const CHAVE = 'bpe_ro';
const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch (_) { return null; } };
const gravar = (v) => { try { if (v) localStorage.setItem(CHAVE, JSON.stringify(v)); else localStorage.removeItem(CHAVE); } catch (_) {} };

const css = document.createElement('style');
css.textContent = `
#ro-portao { position: fixed; inset: 0; z-index: 999; display: grid; place-items: center; padding: 20px; overflow: auto;
  background: radial-gradient(80% 70% at 30% 20%, #1d3f86 0%, #0e1f45 55%, #060c1a 100%); font-family: "Segoe UI", system-ui, sans-serif; color: #eef2fa; }
#ro-portao .cx { width: min(440px, 100%); background: rgba(10,18,36,.82); border: 1px solid rgba(255,255,255,.1); border-top: 3px solid #c39a3b; border-radius: 14px; padding: 26px; display: grid; gap: 14px; box-shadow: 0 24px 60px rgba(0,0,0,.5); }
#ro-portao img { width: 92px; height: 92px; justify-self: center; filter: drop-shadow(0 8px 20px rgba(0,0,0,.5)); }
#ro-portao h1 { margin: 0; text-align: center; font-size: 22px; }
#ro-portao p { margin: 0; text-align: center; color: rgba(238,242,250,.72); font-size: 13.5px; line-height: 1.5; }
#ro-portao label { display: grid; gap: 5px; font-size: 12.5px; font-weight: 600; color: rgba(238,242,250,.85); }
#ro-portao input, #ro-portao select { width: 100%; padding: 10px 11px; border-radius: 8px; border: 1px solid #2b3a55; background: #0b1324; color: #eef2fa; font: inherit; font-size: 15px; }
#ro-portao input:focus, #ro-portao select:focus { outline: none; border-color: #c39a3b; }
#ro-portao .g2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
#ro-portao button { padding: 11px; border-radius: 8px; border: 0; background: linear-gradient(180deg, #d8b45c, #b48a2c); color: #1c1404; font-weight: 800; font-size: 15px; cursor: pointer; }
#ro-portao button:disabled { opacity: .6; }
#ro-portao .dica { font-size: 12px; font-weight: 400; color: rgba(238,242,250,.6); }
#ro-portao .esqueci { justify-self: center; background: none; border: 0; padding: 0; color: #d8b45c; font-size: 13px; font-weight: 600; text-decoration: underline; cursor: pointer; }
#ro-portao .esq { background: rgba(195,154,59,.1); border: 1px solid rgba(195,154,59,.35); border-radius: 10px; padding: 12px 14px; font-size: 13px; line-height: 1.55; color: rgba(238,242,250,.85); }
#ro-portao .esq b { color: #eef2fa; }
#ro-portao .esq ol { margin: 6px 0 0; padding-left: 18px; }
#ro-portao .err { color: #ff8a80; font-size: 13px; min-height: 1em; text-align: center; }
#ro-portao .demo { font-size: 12px; text-align: center; color: #d8b45c; }
#ro-portao .assin { text-align: center; font-size: 12px; color: rgba(238,242,250,.6); line-height: 1.5; }
#ro-portao .assin b { color: #eef2fa; }
#ro-portao .assin a { color: inherit; }
#ro-eu { display: inline-flex; gap: 8px; align-items: center; font-size: 12px; color: var(--mut, #8b97a8); }
#ro-eu b { color: var(--txt, #e6ebf2); }
#ro-eu a { color: var(--acc, #2f7cf6); cursor: pointer; }`;
document.head.append(css);

const portao = document.createElement('div');
portao.id = 'ro-portao';
document.body.append(portao);

// aviso de erro (acesso bloqueado, sem conexão): o login em si fica na página inicial
function formulario(erro) {
  const dlg = document.getElementById('dlg'); if (dlg && dlg.open) dlg.close();
  portao.innerHTML = `<div class="cx">
    <img src="img/brasao-96.png" alt="Brasão do BPE">
    <h1>Gerador de R.O.</h1>
    <div class="err" id="ro-err"></div>
    <button type="button" id="ro-de-novo">Tentar de novo</button>
    <a class="esqueci" href="index.html#/?volta=ro.html">Ir para a página inicial da Plataforma BPE</a>
    <div class="assin">Desenvolvido por <b>Marreta | @J2Sgames</b><br>Discord: <b>@J2Sgames</b> · <a href="https://kick.com/j2sgames" target="_blank" rel="noopener">Kick</a></div>
  </div>`;
  portao.querySelector('#ro-err').textContent = erro || '';
  portao.querySelector('#ro-de-novo').addEventListener('click', () => location.reload());
}

function liberar(u) {
  portao.remove();
  const h = document.querySelector('header');
  if (h && !document.getElementById('ro-eu')) {
    const s = document.createElement('span'); s.id = 'ro-eu';
    s.innerHTML = '👤 <b></b> <a title="Sair da Plataforma BPE neste aparelho. Para entrar de novo, use passaporte e senha.">sair</a>';
    s.querySelector('b').textContent = `${u.patente} ${u.nome}`;
    s.querySelector('a').addEventListener('click', async () => { const v = ler() || {}; gravar({ patente: v.patente, nome: v.nome, passaporte: v.passaporte }); await db.sair().catch(() => {}); location.href = 'index.html'; }); // sai da conta toda (também da equipe), mas deixa os dados preenchidos para a próxima entrada
    h.insertBefore(s, document.getElementById('btnNovo'));
  }
}

// registro de uso: cada relatório / mensagem copiada
function registrar(tipo) {
  const u = ler(); if (!u || !u.chave) return;
  let det = '';
  if (tipo === 'RELATORIO') { const m = document.querySelector('#occBox input:checked'); det = m ? (m.closest('label')?.textContent || '').trim() : ''; }
  db.roUso(u.chave, tipo, det).catch(() => {});
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('#btnCopy, [data-copy]'); if (!b) return;
  const ro = !document.getElementById('f')?.hidden; // PM e Escalação contam como mensagem
  registrar(b.id === 'btnCopy' && ro ? 'RELATORIO' : 'MENSAGEM');
}, true);
document.addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 'Enter') registrar(document.getElementById('f')?.hidden ? 'MENSAGEM' : 'RELATORIO'); }, true);

const paraEntrada = () => { portao.innerHTML = '<div class="cx"><img src="img/brasao-96.png" alt="Brasão do BPE"><h1>Plataforma BPE</h1><p>Abrindo a tela de acesso…</p></div>'; location.replace('index.html#/?volta=ro.html'); };
(async () => {
  const u = ler();
  if (!u || !u.chave) return paraEntrada();
  try { const r = await db.roAcesso(u.chave); gravar({ ...u, ...r }); liberar({ ...u, ...r }); }
  catch (e) {
    if (/sessão expirou|bloqueado/i.test(e.message || '')) { gravar({ patente: u.patente, nome: u.nome, passaporte: u.passaporte }); if (/bloqueado/i.test(e.message)) return formulario(e.message); return paraEntrada(); }
    formulario(e.message); // falha de rede etc.: mostra o erro
  }
})();
