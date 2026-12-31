'use strict';
// Ícones da interface desenhados em SVG (sem imagens de fora): menu, pokébolas, poções, frutas e moedas.
const ICON = (() => {
  const OUT = '#1b1530';
  let uid = 0;
  const svg = (body, vb = 32, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 ${vb} ${vb}" aria-hidden="true">${body}</svg>`;

  // ---------- pokébolas ----------
  function ball(cx, cy, r, top, extra = '', bottom = '#f6f3ff') {
    const id = 'b' + (++uid), w = Math.max(1, r * 0.17);
    return `<defs><radialGradient id="${id}" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <clipPath id="${id}c"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath></defs>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${bottom}"/>
      <g clip-path="url(#${id}c)"><rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${r}" fill="${top}"/>${extra}
        <rect x="${cx - r}" y="${cy - w / 2}" width="${2 * r}" height="${w}" fill="${OUT}"/></g>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/>
      <circle cx="${cx}" cy="${cy}" r="${r - w / 2}" fill="none" stroke="${OUT}" stroke-width="${w}"/>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.33}" fill="${OUT}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.2}" fill="#fff"/>`;
  }
  const BALLS = {
    'poke-ball': () => ball(16, 16, 13, '#ef3b4a'),
    'great-ball': () => ball(16, 16, 13, '#3d7bf5', `<path d="M4 9 L10 3 L12.5 5.5 L7 12Z M28 9 L22 3 L19.5 5.5 L25 12Z" fill="#ef3b4a"/>`),
    'ultra-ball': () => ball(16, 16, 13, '#22232e', `<path d="M8.5 15V5.5h3.2V15Z M20.3 15V5.5h3.2V15Z" fill="#ffd23f"/>`),
    'net-ball': () => ball(16, 16, 13, '#22c3b2', `<path d="M3 9h26M3 5h26M9 3v12M16 3v12M23 3v12" stroke="#e9fffb" stroke-width="1.1" opacity=".85"/>`),
    'afk-ball': () => { const g = 'g' + (++uid); return `<defs><linearGradient id="${g}" x1="0" x2="1"><stop offset="0" stop-color="#a26bff"/><stop offset="1" stop-color="#ff5fd2"/></linearGradient></defs>` + ball(16, 16, 13, `url(#${g})`, `<path d="M11 6.5h6l-6 6h6" stroke="#fff" stroke-width="1.6" fill="none" stroke-linejoin="round" opacity=".9"/>`); },
  };
  const ballIcon = (k, color) => svg(BALLS[k] ? BALLS[k]() : ball(16, 16, 13, color || '#8f88ad'));

  // ---------- cura ----------
  function bottle(c1, c2, cap = '#b8b2d6') {
    const g = 'p' + (++uid);
    return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <rect x="12" y="2.5" width="8" height="5" rx="1.5" fill="${cap}" stroke="${OUT}" stroke-width="1.4"/>
      <path d="M10 8.5h12l1.5 3v14.5a3.5 3.5 0 0 1-3.5 3.5h-8A3.5 3.5 0 0 1 8.5 26V11.5Z" fill="#eef0ff" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M9.6 15.5h12.8V26a2.6 2.6 0 0 1-2.6 2.6h-7.6A2.6 2.6 0 0 1 9.6 26Z" fill="url(#${g})"/>
      <rect x="11.3" y="11" width="2" height="12" rx="1" fill="#fff" opacity=".7"/>`;
  }
  function crystal(c1, c2) {
    const g = 'r' + (++uid);
    return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <path d="M16 2.5 26 12 16 29.5 6 12Z" fill="url(#${g})" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M6 12h20M16 2.5 12 12l4 17.5M16 2.5l4 9.5-4 17.5" fill="none" stroke="${OUT}" stroke-width="1" opacity=".45"/>
      <path d="M11 8.5 13.5 6" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`;
  }
  const HEAL = {
    potion: () => bottle('#c084fc', '#8b3df0'),
    'super-potion': () => bottle('#ffb057', '#f0612a'),
    'hyper-potion': () => bottle('#ff8fd0', '#e0368f'),
    'moomoo-milk': () => bottle('#ffffff', '#cfd8ff', '#6aa2ff'),
    'sacred-potion': () => bottle('#ffe58a', '#e0a91c', '#ffd23f'),
    'mist-potion': () => bottle('#8ff7ec', '#22b8c9'),
    revive: () => crystal('#fff3a3', '#f2b91c'),
    'sacred-revive': () => crystal('#ffe8ff', '#ff5fd2'),
    'sacred-ash': () => `<path d="M10 7h12l-1.5 4.5h-9Z" fill="#cbb98a" stroke="${OUT}" stroke-width="1.4" stroke-linejoin="round"/><path d="M11.5 11.5h9C26 15 26 27 16 29 6 27 6 15 11.5 11.5Z" fill="#e7c96a" stroke="${OUT}" stroke-width="1.6"/><path d="M12 17c2 1.5 6 1.5 8 0" stroke="${OUT}" stroke-width="1.2" fill="none" opacity=".5"/>`,
  };
  const healIcon = k => svg(HEAL[k] ? HEAL[k]() : bottle('#c084fc', '#8b3df0'));

  // ---------- frutas ----------
  const BERRY = { oran: '#3b82f6', sitrus: '#facc15', cheri: '#ef4444', chesto: '#6366f1', pecha: '#f9a8d4', rawst: '#22c55e', aspear: '#fde047', leppa: '#f87171', persim: '#fb7185', lum: '#4ade80', figy: '#dc2626', wiki: '#a855f7', mago: '#f472b6', iapapa: '#eab308', razz: '#e11d48', bluk: '#4f46e5', nanab: '#fde68a', pinap: '#facc15' };
  function berryIcon(k) {
    const c = BERRY[String(k).replace(/-berry$/, '')] || '#c084fc', g = 'f' + (++uid);
    return svg(`<defs><radialGradient id="${g}" cx=".35" cy=".35" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <path d="M16 9c-1-3-3-5-6-5.5 2.5 2.5 4 4 5 6.5" fill="#3fbf6b" stroke="${OUT}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M16 9.5c2-3.5 5.5-5 9-4.5-1.5 3-4.5 5-8.5 5" fill="#55d67f" stroke="${OUT}" stroke-width="1.2" stroke-linejoin="round"/>
      <circle cx="16" cy="19" r="10" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><circle cx="16" cy="19" r="10" fill="url(#${g})"/>
      <circle cx="12" cy="17" r="1" fill="${OUT}" opacity=".35"/><circle cx="19" cy="22" r="1" fill="${OUT}" opacity=".35"/><circle cx="20" cy="15.5" r="1" fill="${OUT}" opacity=".35"/>`);
  }

  // ---------- moedas e outros ----------
  const coin = () => svg(`<circle cx="16" cy="16" r="13" fill="#f6c443" stroke="${OUT}" stroke-width="1.6"/><circle cx="16" cy="16" r="9.5" fill="none" stroke="#b9821a" stroke-width="1.4"/><text x="16" y="21" text-anchor="middle" font-size="13" font-weight="900" fill="#8a5a06" font-family="Segoe UI">₽</text><path d="M8 10.5A9.5 9.5 0 0 1 13 6.8" stroke="#fff6c9" stroke-width="1.6" stroke-linecap="round" fill="none"/>`);
  const gem = (c1 = '#7cf2ff', c2 = '#2f8cff') => svg(crystal(c1, c2));
  const OTHER = {
    stone: () => svg(`<path d="M7 20 11 8l9-3 6 9-3 11-12 2Z" fill="#9aa3c7" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/><path d="M11 8l4 7 11-1M15 15l-4 12" stroke="${OUT}" stroke-width="1" fill="none" opacity=".4"/><path d="M22 6l1 2.5 2.5 1-2.5 1L22 13l-1-2.5-2.5-1 2.5-1Z" fill="#fff"/>`),
    treasure: () => svg(`<rect x="5" y="13" width="22" height="14" rx="2" fill="#c98a3a" stroke="${OUT}" stroke-width="1.6"/><path d="M5 15a11 8 0 0 1 22 0" fill="#e0a64e" stroke="${OUT}" stroke-width="1.6"/><rect x="13.5" y="13" width="5" height="6" rx="1" fill="#ffd23f" stroke="${OUT}" stroke-width="1.2"/>`),
    held: () => svg(`<circle cx="16" cy="18" r="9" fill="none" stroke="#ffd23f" stroke-width="3.5"/><circle cx="16" cy="18" r="9" fill="none" stroke="${OUT}" stroke-width="1" opacity=".4"/><path d="M16 3l2.4 4.6L16 12l-2.4-4.4Z" fill="#7cf2ff" stroke="${OUT}" stroke-width="1.2"/>`),
    evo: () => svg(`<path d="M18 3 7 18h8l-2 11 12-16h-8Z" fill="#ffd23f" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>`),
    material: () => svg(`<path d="M16 4 27 10v12L16 28 5 22V10Z" fill="#9b8cff" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/><path d="M5 10l11 6 11-6M16 16v12" stroke="${OUT}" stroke-width="1.2" fill="none" opacity=".5"/>`),
    misc: () => svg(`<rect x="6" y="9" width="20" height="17" rx="3" fill="#b9a6ff" stroke="${OUT}" stroke-width="1.6"/><path d="M6 14h20M16 9v17" stroke="${OUT}" stroke-width="1.2" opacity=".5"/><path d="M11 9c0-4 4-5 5 0 1-5 5-4 5 0" fill="none" stroke="${OUT}" stroke-width="1.4"/>`),
  };

  // ícone de um item da bolsa a partir da chave e da categoria do jogo
  function item(k, cat) {
    if (cat === 'ball' || /-ball$/.test(k)) return ballIcon(k);
    if (cat === 'heal' || HEAL[k]) return healIcon(k);
    if (cat === 'berry' || /-berry$/.test(k)) return berryIcon(k);
    return (OTHER[cat] || OTHER.misc)();
  }

  // ---------- menu ----------
  const NAV = {
    contas: () => svg(ball(9, 9, 7.2, '#a26bff') + ball(23, 9, 7.2, '#38e8d6') + ball(9, 23, 7.2, '#ff9a4d') + ball(23, 23, 7.2, '#ff5fd2')),
    hunts: () => svg(`${ball(22, 10, 7.5, '#ef3b4a')}
      <path d="M3 29c1-6 2-10 4.5-14 .5 5 .5 9 0 14M8 29c1-7 3.5-12 7-16-.5 6-1.5 11-3 16M13 29c1.5-5 4-9 8-11-1.5 4-2.5 7-3 11M18 29c2-4 5-6.5 9.5-7.5-2.5 2.5-4 5-5 7.5" fill="#46d27c" stroke="#1d6b3f" stroke-width="1.3" stroke-linejoin="round"/>`),
    calc: () => { const g = 'n' + (++uid); return svg(`<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a26bff"/><stop offset="1" stop-color="#38e8d6"/></linearGradient></defs>
      <path d="M16 2.5 27.7 9.25v13.5L16 29.5 4.3 22.75V9.25Z" fill="rgba(162,107,255,.14)" stroke="#b9a3ff" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M16 9.5 22.5 13 20.5 21 16 24.5 9 20.5 11 12Z" fill="url(#${g})" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M16 2.5V29.5M4.3 9.25 27.7 22.75M27.7 9.25 4.3 22.75" stroke="#b9a3ff" stroke-width=".8" opacity=".45"/>`); },
    farm: () => { const g = 'n' + (++uid); return svg(`<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fd8ff"/><stop offset="1" stop-color="#3d7bf5"/></linearGradient></defs>
      <path d="M8.5 12.5 3 9l1.5 7.5L3 23l5.5-3.5M23.5 12.5 29 9l-1.5 7.5L29 23l-5.5-3.5" fill="#cfe6ff" stroke="${OUT}" stroke-width="1.4" stroke-linejoin="round"/>
      <ellipse cx="16" cy="16" rx="8.5" ry="7.5" fill="url(#${g})" stroke="${OUT}" stroke-width="1.6"/>
      <path d="M12.5 13.5a4.5 3.5 0 0 1 5-2.5" stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none"/>
      <path d="M16 21.5v-6.5M13 17.5l3-3 3 3" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`); },
    radar: () => svg(`<circle cx="16" cy="16" r="13" fill="rgba(56,232,214,.12)" stroke="#38e8d6" stroke-width="1.6"/><circle cx="16" cy="16" r="8.5" fill="none" stroke="#38e8d6" stroke-width="1.1" opacity=".6"/><circle cx="16" cy="16" r="4" fill="none" stroke="#38e8d6" stroke-width="1" opacity=".5"/>
      <path d="M16 16 16 3A13 13 0 0 1 28.5 12.5Z" fill="#38e8d6" opacity=".45"/>
      <path d="M22 5.5l1.3 3.2 3.2 1.3-3.2 1.3L22 14.5l-1.3-3.2-3.2-1.3 3.2-1.3Z" fill="#ffd23f" stroke="#7a5a00" stroke-width=".8" stroke-linejoin="round"/>`),
    bolsa: () => svg(`<path d="M11 8V6.5a5 5 0 0 1 10 0V8" fill="none" stroke="${OUT}" stroke-width="2.6"/><path d="M11 8V6.5a5 5 0 0 1 10 0V8" fill="none" stroke="#e9894a" stroke-width="1.3"/>
      <rect x="5" y="8" width="22" height="21" rx="5" fill="#f07a3a" stroke="${OUT}" stroke-width="1.6"/>
      <path d="M5 15.5c4 2.5 18 2.5 22 0V13a5 5 0 0 0-5-5H10a5 5 0 0 0-5 5Z" fill="#ff9d5c" stroke="${OUT}" stroke-width="1.4"/>
      <rect x="10.5" y="20" width="11" height="6.5" rx="2" fill="#d45f25" stroke="${OUT}" stroke-width="1.3"/><rect x="14.5" y="15.5" width="3" height="4" rx="1" fill="#ffd23f" stroke="${OUT}" stroke-width="1.1"/>`),
    hist: () => svg(`<rect x="6" y="3" width="20" height="26" rx="3.5" fill="#ef3b4a" stroke="${OUT}" stroke-width="1.6"/><circle cx="11" cy="8" r="2.6" fill="#7cf2ff" stroke="${OUT}" stroke-width="1.2"/><circle cx="16" cy="7.2" r="1" fill="#ffd23f"/><circle cx="19" cy="7.2" r="1" fill="#46d27c"/>
      <rect x="9" y="12.5" width="14" height="9.5" rx="1.5" fill="#d9fff9" stroke="${OUT}" stroke-width="1.2"/><path d="M11 19.5l3-3 2.5 2 3.5-4" stroke="#1d8c7c" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="10" y="24.5" width="6" height="1.8" rx=".9" fill="${OUT}" opacity=".5"/>`),
    guia: () => svg(`<path d="M16 7.5C13 5 8.5 4.5 4 5v20c4.5-.5 9 0 12 2.5Z" fill="#b9a6ff" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/><path d="M16 7.5C19 5 23.5 4.5 28 5v20c-4.5-.5-9 0-12 2.5Z" fill="#d9ceff" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>${ball(22, 14, 4.3, '#ef3b4a')}<path d="M7 10.5c2.5-.3 4.5 0 6 .8M7 14.5c2.5-.3 4.5 0 6 .8M7 18.5c2.5-.3 4.5 0 6 .8" stroke="${OUT}" stroke-width="1.1" opacity=".5" fill="none"/>`),
    ajustes: () => svg(`<path d="M17.8 3h-3.6l-.6 3.4a10 10 0 0 0-2.7 1.6L7.6 6.8 5.8 9.9 8.4 12.2a10 10 0 0 0 0 3.6l-2.6 2.3 1.8 3.1 3.3-1.2a10 10 0 0 0 2.7 1.6l.6 3.4h3.6l.6-3.4a10 10 0 0 0 2.7-1.6l3.3 1.2 1.8-3.1-2.6-2.3a10 10 0 0 0 0-3.6l2.6-2.3-1.8-3.1-3.3 1.2a10 10 0 0 0-2.7-1.6Z" transform="translate(0 2)" fill="#a9a2c9" stroke="${OUT}" stroke-width="1.5" stroke-linejoin="round"/><circle cx="16" cy="16" r="4.2" fill="#38e8d6" stroke="${OUT}" stroke-width="1.5"/>`),
  };

  return { nav: k => (NAV[k] ? NAV[k]() : ''), item, coin, gem, ballIcon };
})();
