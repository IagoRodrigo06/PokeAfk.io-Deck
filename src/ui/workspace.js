/* Group navigation delegates to the existing go(tab) lifecycle; no game state is touched. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DeckWorkspace = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const groups = Object.freeze({
    monitor: ['dashboard', 'saude', 'notificacoes', 'eventos'],
    progress: ['hunts', 'farm', 'levels', 'calc', 'hist'],
    inventory: ['colecao', 'bolsa', 'recursos'],
    market: ['radar', 'financeiro'],
    tools: ['lives', 'extensoes', 'dados', 'guia'],
    settings: ['ajustes']
  });
  const groupFor = tab => Object.keys(groups).find(key => groups[key].includes(tab)) || null;
  function mount(doc, navigate) {
    const qs = s => [...doc.querySelectorAll(s)];
    const sub = doc.getElementById('nav');
    const buttons = qs('#nav button[data-tab]');
    const primary = qs('#groupNav button[data-group]');
    const accounts = doc.querySelector('#accountNav button');
    const shortcut = doc.getElementById('quickAccounts');
    const remembered = {};
    const syncBadges = () => primary.forEach(b => {
      b.querySelector('.group-dot').hidden = !buttons.some(s =>
        groupFor(s.dataset.tab) === b.dataset.group && s.querySelector('.badge:not([hidden])'));
    });
    function select(tab) {
      const group = groupFor(tab);
      if (group) remembered[group] = tab;
      for (const b of buttons) {
        b.hidden = !group || groupFor(b.dataset.tab) !== group;
        const active = b.dataset.tab === tab;
        b.classList.toggle('on', active);
        if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      }
      // Keep the order consistent with the grouped menu, regardless of legacy HTML order.
      if (group) for (const key of groups[group]) sub.appendChild(buttons.find(b => b.dataset.tab === key));
      for (const b of primary) {
        const active = b.dataset.group === group;
        b.classList.toggle('on', active);
        b.setAttribute('aria-pressed', String(active));
      }
      accounts.classList.toggle('on', tab === 'contas');
      shortcut.classList.toggle('on', tab === 'contas');
      for (const b of [accounts, shortcut]) {
        if (tab === 'contas') b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      }
      doc.body.dataset.workspace = group || tab;
      syncBadges();
    }
    for (const b of buttons) b.onclick = () => navigate(b.dataset.tab);
    for (const b of primary) b.onclick = () => navigate(remembered[b.dataset.group] || groups[b.dataset.group][0]);
    accounts.onclick = shortcut.onclick = () => navigate('contas');
    const observer = new MutationObserver(syncBadges);
    for (const b of qs('#nav .badge')) observer.observe(b, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true, characterData: true });
    select('contas');
    return { select, disconnect: () => observer.disconnect() };
  }
  return { groups, groupFor, mount };
});
