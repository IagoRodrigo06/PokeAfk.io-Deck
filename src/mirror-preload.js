'use strict';
// Roda isolado (contextIsolation) dentro de cada conta. Só age quando o Deck marca esta conta como LÍDER:
// repassa os seus cliques, rolagem e teclas para o app espelhar nas outras contas.
// Nunca repassa: digitação em campos de texto (chat), nem cliques em comprar, vender, trocar, enviar, pagar, anunciar.
const { ipcRenderer } = require('electron');

let leader = false, lastMove = 0;
ipcRenderer.on('mirror:role', (_e, isLeader) => { leader = !!isLeader; });

const DANGER_ATTR = /^data-(buy|sell|trade|pay|deposit|unlist|offer-go|offer-hold|list$|gift|send|withdraw|saque|confirm|accept|bid)/i;
const DANGER_TEXT = /\b(comprar|compra|vender|venda|anunciar|trocar|troca|enviar|pagar|doar|sacar|depositar|aceitar|confirmar|buy|sell|trade|send|pay|confirm|accept)\b/i;

function dangerous(el) {
  for (let n = el, d = 0; n && n.nodeType === 1 && d < 8; n = n.parentElement, d++) {
    for (const a of n.attributes) if (DANGER_ATTR.test(a.name)) return true;
    const tag = n.tagName;
    if ((tag === 'BUTTON' || n.getAttribute('role') === 'button' || tag === 'A') && DANGER_TEXT.test((n.innerText || n.getAttribute('aria-label') || '').slice(0, 80))) return true;
    if (n.getAttribute('role') === 'alertdialog') return true;
  }
  return false;
}
const typing = el => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const pos = e => ({ fx: e.clientX / window.innerWidth, fy: e.clientY / window.innerHeight });
const mods = e => [e.shiftKey && 'shift', e.ctrlKey && 'control', e.altKey && 'alt', e.metaKey && 'meta'].filter(Boolean);
const BTN = ['left', 'middle', 'right'];
const send = ev => ipcRenderer.send('mirror:input', ev);

window.addEventListener('pointerdown', e => {
  if (!leader || !e.isTrusted || e.pointerType !== 'mouse') return;
  if (dangerous(e.target)) { send({ kind: 'blocked', why: 'compra/venda/troca/envio' }); return; }
  if (typing(e.target)) { send({ kind: 'blocked', why: 'campo de texto' }); return; }
  send({ kind: 'down', ...pos(e), button: BTN[e.button] || 'left', mods: mods(e), clicks: e.detail || 1 });
}, true);
window.addEventListener('pointerup', e => {
  if (!leader || !e.isTrusted || e.pointerType !== 'mouse') return;
  if (dangerous(e.target) || typing(e.target)) { send({ kind: 'up', ...pos(e), button: BTN[e.button] || 'left', mods: [], cancel: true }); return; }
  send({ kind: 'up', ...pos(e), button: BTN[e.button] || 'left', mods: mods(e), clicks: e.detail || 1 });
}, true);
window.addEventListener('pointermove', e => {
  if (!leader || !e.isTrusted || e.pointerType !== 'mouse') return;
  const t = performance.now(); if (t - lastMove < 45) return; lastMove = t;
  send({ kind: 'move', ...pos(e), buttons: e.buttons });
}, true);
window.addEventListener('wheel', e => {
  if (!leader || !e.isTrusted) return;
  send({ kind: 'wheel', ...pos(e), dx: -e.deltaX, dy: -e.deltaY });
}, { capture: true, passive: true });
for (const type of ['keydown', 'keyup']) {
  window.addEventListener(type, e => {
    if (!leader || !e.isTrusted || e.repeat && type === 'keydown' && e.key.length === 1) return;
    if (typing(document.activeElement)) return;              // chat e campos: nunca espelha
    if (type === 'keydown' && e.key === 'Enter') return;      // Enter abre/envia o chat
    send({ kind: type === 'keydown' ? 'keyDown' : 'keyUp', key: e.key, code: e.code, mods: mods(e) });
  }, true);
}
