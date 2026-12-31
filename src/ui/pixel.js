'use strict';
/* global S, $, $$ */
// Figuras do jogo, molduras (normal, shiny, shiny perfeito), pokébolas em pixel.

// ---------- figuras ----------
// O endereço muda a cada versão do jogo: o motor descobre o atual e o app guarda o último que funcionou.
let artBase = localStorage.getItem('sky-art') || 'https://pokeafk.io/v/3ac2d01984/assets/';
function setArt(u) { if (!/^https:\/\/pokeafk\.io\/v\/[0-9a-f]+\/assets\/$/.test(u || '') || u === artBase) return; const old = artBase; artBase = u; localStorage.setItem('sky-art', u); $$('img.spr').forEach(i => { i.src = i.src.replace(old, u); i.classList.remove('miss'); }); }
const monUrl = (dex, shiny) => `${artBase}mon/front/${+dex}${shiny ? 's' : ''}.png`;
const monImg = (dex, shiny, cls = '') => dex ? `<img class="spr ${cls}" src="${monUrl(dex, shiny)}" alt="" loading="lazy" draggable="false">` : '<span class="spr none">?</span>';
// sem internet ou figura que não existe: some com o quadrado quebrado
document.addEventListener('error', e => { const i = e.target; if (i && i.classList && i.classList.contains('spr')) i.classList.add('miss'); }, true);

const STAR = '<svg viewBox="0 0 9 9" shape-rendering="crispEdges"><path fill="currentColor" d="M4 0h1v3h1v1h3v1H6v1H5v3H4V6H3V5H0V4h3V3h1z"/></svg>';
const STARS = [[8, 10, 30], [80, 14, 38], [86, 58, 24], [6, 56, 34], [24, 30, 16], [70, 36, 18], [46, 5, 20]].map(([x, y, z], k) => `<i class="mst" style="left:${x}%;top:${y}%;width:${z}px;height:${z}px;animation-delay:${(-k * .37).toFixed(2)}s">${STAR}</i>`).join('');
const ivSum = m => Array.isArray(m?.ivs) ? m.ivs.reduce((a, b) => a + (+b || 0), 0) : Number.isFinite(+m?.iv) && m?.iv !== null ? +m.iv : null;
const isPerfect = m => ivSum(m) === 186;
// moldura grande
function monFrame(m, cls = '') {
  const pic = monImg(m.dex, m.shiny);
  return m.shiny ? `<div class="mf-sh ${isPerfect(m) ? 'perf' : ''} ${cls}"><div class="mf-in"><div class="mf-ray"></div>${pic}${STARS}</div></div>` : `<div class="mf-no ${cls}"><div class="mf-in">${pic}</div></div>`;
}
// moldura pequena das listas
const monThumb = m => `<span class="mt ${m.shiny ? 'sh' : ''} ${m.shiny && isPerfect(m) ? 'perf' : ''}"><span>${monImg(m.dex, m.shiny)}</span></span>`;

// ---------- pokébola em pixel ----------
const pxBall = c => `<svg class="pxball" viewBox="0 0 16 20" shape-rendering="crispEdges" aria-hidden="true"><g transform="translate(0 4)"><path fill="#2b2a4c" d="M5 0h6v1h2v1h1v1h1v2h1v6h-1v2h-1v1h-1v1h-2v1H5v-1H3v-1H2v-1H1v-2H0V5h1V3h1V2h1V1h2z"/><path fill="${c}" d="M5 1h6v1h2v1h1v2h1v2H1V5h1V3h1V2h2z"/><path fill="#fff" opacity=".55" d="M4 3h3v1H5v1H4z"/><path fill="#fff" d="M1 9h14v2h-1v2h-1v1h-2v1H5v-1H3v-1H2v-2H1z"/><path fill="#2b2a4c" d="M6 6h4v4H6z"/><path fill="#fff" d="M7 7h2v2H7z"/></g></svg>`;
// cenário das contas desligadas: campo
const TREES = [[14, 56, 1.1], [136, 54, 1.2], [36, 62, .8], [118, 63, .75]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s}) translate(-10 -26)"><path fill="#1c5b4b" d="M9 0h2v3h2v4h2v3h-2v3h3v4h2v4H2v-4h2v-4h3v-3H5V7h2V3h2z"/><path fill="#704327" d="M8 21h4v4H8z"/></g>`).join('');
const sceneSvg = `<svg class="scene" viewBox="0 0 170 90" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges" aria-hidden="true">${TREES}</svg>`;
