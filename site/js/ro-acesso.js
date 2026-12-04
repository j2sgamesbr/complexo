// Portão do Gerador de R.O.: cadastro com senha pessoal (patente, nome, passaporte, senha) e registro de uso para controle.
import { db, DEMO } from './db.js?v=dev';

const PATENTES = ['Recruta', 'Soldado', 'Cabo', '3º Sargento', '2º Sargento', '1º Sargento', 'Subtenente', 'Aspirante', '2º Tenente', '1º Tenente', 'Capitão', 'Major', 'Tenente-Coronel', 'Coronel'];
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

function formulario(erro) {
  const u = ler() || {};
  const dlg = document.getElementById('dlg'); if (dlg && dlg.open) dlg.close(); // o gerador abre as configurações quando não tem nome; o cadastro preenche
  portao.innerHTML = `<form class="cx" novalidate>
    <img src="img/brasao-96.png" alt="Brasão do BPE">
    <h1>Gerador de R.O.</h1>
    <p>Entre com seu passaporte e sua senha pessoal. Na primeira vez, o cadastro é criado com a senha que você escolher. Ele serve para a Coordenação saber quem está usando.</p>
    <div class="g2"><label>Patente<select id="ro-pat"><option value="">Selecione</option>${PATENTES.map(p => `<option${p === u.patente ? ' selected' : ''}>${p}</option>`).join('')}</select></label>
    <label>Passaporte<input id="ro-pass" name="username" inputmode="numeric" maxlength="12" autocomplete="username"></label></div>
    <label>Nome no jogo<input id="ro-nome" maxlength="60" autocomplete="off"></label>
    <label>Senha pessoal<input id="ro-senha" name="password" type="password" maxlength="72" autocomplete="current-password">
      <span class="dica">Primeira vez? Crie uma senha de pelo menos 4 caracteres e guarde. Nas próximas, use a mesma, em qualquer aparelho. </span></label>
    <div class="err" id="ro-err"></div>
    <button type="submit">Entrar no gerador</button>
    <button type="button" class="esqueci" aria-expanded="false" aria-controls="ro-esq">Esqueci minha senha</button>
    <div class="esq" id="ro-esq" hidden>
      <b>Esqueceu a senha? A Coordenação redefine para você.</b>
      <ol>
        <li>Chame a <b>Coordenação do BPE</b> no Discord e peça para <b>redefinir sua senha do Gerador de R.O.</b>, informando seu passaporte.</li>
        <li>Quando avisarem que está liberado, volte a esta tela.</li>
        <li>Preencha patente, passaporte e nome e digite uma <b>senha nova</b>. Ela passa a valer a partir daí.</li>
      </ol>
      Por segurança, a senha antiga para de funcionar e os outros aparelhos em que você estava conectado saem do gerador.
    </div>
    <div class="assin">Desenvolvido por <b>Marreta | @J2Sgames</b><br>Discord: <b>@J2Sgames</b> · <a href="https://kick.com/j2sgames" target="_blank" rel="noopener">Kick</a></div>
    ${DEMO ? '<div class="demo">Demonstração: os dados ficam só neste navegador.</div>' : ''}
  </form>`;
  portao.querySelector('#ro-pass').value = u.passaporte || '';
  portao.querySelector('#ro-nome').value = u.nome || '';
  portao.querySelector('#ro-err').textContent = erro || '';
  const esq = portao.querySelector('#ro-esq'), btEsq = portao.querySelector('.esqueci');
  const mostrarEsq = (v) => { esq.hidden = !v; btEsq.setAttribute('aria-expanded', String(v)); };
  btEsq.addEventListener('click', () => mostrarEsq(esq.hidden));
  portao.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const d = { patente: portao.querySelector('#ro-pat').value, passaporte: portao.querySelector('#ro-pass').value.trim(), nome: portao.querySelector('#ro-nome').value.trim(), senha: portao.querySelector('#ro-senha').value };
    const err = portao.querySelector('#ro-err'), bt = portao.querySelector('button[type="submit"]');
    if (!d.patente || !d.passaporte || !d.nome) { err.textContent = 'Preencha patente, passaporte e nome.'; return; }
    if (d.senha.length < 4) { err.textContent = 'Informe sua senha (na primeira vez, crie uma com pelo menos 4 caracteres).'; return; }
    bt.disabled = true; err.textContent = '';
    try {
      const r = await db.roEntrar(d); gravar(r);
      await db.roAcesso(r.chave);
      const cfg = JSON.parse(localStorage.getItem('gerador_ro_cfg_v1') || '{}');
      if (!cfg.nome) { location.reload(); return; } // recarrega para preencher "Você" com o cadastro
      liberar(r);
    } catch (e) { err.textContent = e.message; bt.disabled = false; if (/senha incorreta|senhas erradas/i.test(e.message)) mostrarEsq(true); }
  });
}

function liberar(u) {
  portao.remove();
  const h = document.querySelector('header');
  if (h && !document.getElementById('ro-eu')) {
    const s = document.createElement('span'); s.id = 'ro-eu';
    s.innerHTML = '👤 <b></b> <a title="Sair deste aparelho. Para entrar de novo, use passaporte e senha.">sair</a>';
    s.querySelector('b').textContent = `${u.patente} ${u.nome}`;
    s.querySelector('a').addEventListener('click', () => { const v = ler() || {}; gravar({ patente: v.patente, nome: v.nome, passaporte: v.passaporte }); location.reload(); }); // sai, mas deixa os dados preenchidos para a próxima entrada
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
  const pm = !document.getElementById('pmF')?.hidden;
  registrar(b.id === 'btnCopy' && !pm ? 'RELATORIO' : 'MENSAGEM');
}, true);
document.addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 'Enter') registrar(document.getElementById('pmF')?.hidden ? 'RELATORIO' : 'MENSAGEM'); }, true);

(async () => {
  const u = ler();
  if (!u || !u.chave) return formulario();
  try { const r = await db.roAcesso(u.chave); gravar({ ...u, ...r }); liberar({ ...u, ...r }); }
  catch (e) { formulario(e.message); }
})();
