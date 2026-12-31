'use strict';
/* Roda dentro da página do jogo, num mundo isolado, só quando a conta está em 4K.
   O jogo desenha o mapa em pixels pequenos (16 px por quadradinho) e o navegador estica. Aqui o mapa é redesenhado por
   cima com iluminação estilo RTX: contorno alisado (xBR), raios de sol com sombra projetada, luz que tinge o que está em
   volta, brilho nas luzes e reflexo na água. É simulado a partir da imagem 2D (não usa o ray tracing da placa).
   Personagens e Pokémon ficam com o desenho original: o mapa usa poucas cores, tiradas das imagens de mapa que a página já
   carregou, e o que está fora delas é personagem.
   É só imagem: não lê dados, não clica e não manda nada. Os nomes ficam numa camada do jogo por cima desta. */
(() => {
  if (window.__sky4k) { window.__sky4k.on(); return; }
  const VS = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
  // máscara dos personagens: primeiro cada pixel fora da paleta do mapa, depois a mancha que eles formam
  const FM = `#version 300 es
precision highp float; precision highp int; uniform sampler2D T, L, G; uniform vec2 S, O; out vec4 o;
void main(){ vec3 c = texelFetch(T, ivec2(gl_FragCoord.x, O.y - gl_FragCoord.y), 0).rgb; ivec3 k = ivec3(c * 255. + .5) >> 2; int i = k.r << 12 | k.g << 6 | k.b;
  float w = smoothstep(.12, .3, c.b - c.r) * smoothstep(-.06, .06, c.b - c.g), wa = 0.; vec3 gm = texture(G, vec2(gl_FragCoord.x, O.y - gl_FragCoord.y) / O).rgb; wa = smoothstep(.5, .8, gm.b - gm.r + .3);
  // g = folha, pela cor do próprio pixel: assim a marca anda junto com o mapa e não pisca
  float gb = (c.g - c.b) / max(c.g, .05), lm = dot(c, vec3(.299, .587, .114)), lf = max(step(.35, gb) * step(c.r - .05, c.g), step(lm, .45) * step(-.01, c.g - c.b) * step(.08, c.g - c.r));
  o = vec4(texelFetch(L, ivec2(i & 511, i >> 9), 0).r > .5 ? 0. : 1. - w * wa, lf, 0., 1.); }`;
  const FD = `#version 300 es
precision highp float; uniform sampler2D T, V; uniform vec2 S, O; out vec4 o;
void main(){ ivec2 b = ivec2(gl_FragCoord.xy), m = ivec2(O) - 1; vec2 t = vec2(0.); float n = 0.; for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { if (i * i + j * j > 10) continue; t += texelFetch(T, clamp(b + ivec2(i, j), ivec2(0), m), 0).rg; n += 1.; }
  float d = t.x / n, all = texelFetch(V, ivec2(0), 0).a, on = 1. - smoothstep(.45, .6, all);        // quase tudo fora da paleta: a cena está tingida, não dá para separar
  o = vec4(max(step(.5, d), texelFetch(T, b, 0).r * step(.2, d)) * on, t.y / n, 0., 1.); }`;
  // média da tela inteira, misturada com a dos quadros anteriores: decide dia, caverna e cena tingida sem dar saltos
  const FV = `#version 300 es
precision highp float; uniform sampler2D T, G; uniform vec2 S, O; out vec4 o;
void main(){ vec4 a = vec4(0.); for (int j = 0; j < 12; j++) for (int i = 0; i < 18; i++) { vec2 u = (vec2(i, j) + .5) / vec2(18., 12.); a += vec4(texture(G, u).rgb, 0.); } for (int j = 0; j < 20; j++) for (int i = 0; i < 30; i++) a.a += texture(T, (vec2(i, j) + .5) / vec2(30., 20.)).r * .36; o = a / 216.; }`;
  // 1: no tamanho do mapa. rgb = o que emite luz; a = sombra (um raio de cada ponto até o sol, no alto à esquerda)
  const F1 = `#version 300 es
precision highp float; uniform sampler2D T, M, G; uniform vec2 S, O; out vec4 o;
float lum(vec3 a){ return dot(a, vec3(.299, .587, .114)); }
float tall(vec2 u){ return clamp((lum(texture(G, u).rgb) - lum(textureLod(T, u, 0.).rgb)) * 3.2 - .22, 0., 1.); }
void main(){
  vec2 u = vec2(gl_FragCoord.x, O.y - gl_FragCoord.y) / O; vec3 c = textureLod(T, u, 0.).rgb;
  float l = lum(c), hi = max(c.r, max(c.g, c.b)), sa = hi - min(c.r, min(c.g, c.b)), ar = lum(texture(G, u).rgb), sh = 0.;
  for (int i = 1; i <= 26; i++) { float k = float(i); sh = max(sh, tall(u + vec2(-.62, -.78) * k / S) * (1. - k / 27.)); }
  float gr = clamp((c.g - max(c.r, c.b)) * 5., 0., 1.);
  float e = smoothstep(.7, 1., hi) * smoothstep(.35, .8, sa) * (1. - gr) + smoothstep(.1, .35, l - ar) * smoothstep(.75, 1., l) * .8;
  e *= 1. - .75 * texture(M, gl_FragCoord.xy / O).r;
  o = vec4(c * e, clamp(sh * 1.95 - tall(u) * .6, 0., 1.));
}`;
  // 2 e 3: borram a luz e a sombra
  const F2 = `#version 300 es
precision highp float; uniform sampler2D T; uniform vec2 S, O; out vec4 o;
void main(){ vec2 u = gl_FragCoord.xy / O; vec4 a = vec4(0.); float t = 0.; for (int i = -6; i <= 6; i++) { float k = float(i), w = exp(-k * k / 14.); a += texture(T, u + S * k) * w; t += w; } o = a / t; }`;
  const FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D T, A, B, M, G, V; uniform vec2 S, O; uniform float t0; out vec4 o;
vec3 c[25], y[25];
float wat(vec3 a){ return smoothstep(.12, .3, a.b - a.r) * smoothstep(-.06, .06, a.b - a.g); }
float d(vec3 a, vec3 b){ vec3 k = abs(a - b); return k.x * 3. + k.y + k.z; }
int id(ivec2 v, int r){ v = r == 0 ? v : r == 1 ? ivec2(-v.y, v.x) : r == 2 ? -v : ivec2(v.y, -v.x); return (v.y + 2) * 5 + v.x + 2; }
float lum(vec3 a){ return dot(a, vec3(.299, .587, .114)); }
void main(){
  vec2 uv = vec2(gl_FragCoord.x, O.y - gl_FragCoord.y) / O, px = uv * S;
  // vento: a copa inteira balança junto e devagar; na borda o movimento some aos poucos, para não rasgar. Tronco, chão e personagens ficam parados
  #define MK(p) texelFetch(M, clamp(ivec2(p.x, S.y - p.y), ivec2(0), ivec2(S) - 1), 0).rg
  float ch = MK(px).r, gust = .55 + .45 * sin(t0 * .5 + px.x * .012 + px.y * .008), wind = sin(t0 * 1.7 + px.x * .035 + px.y * .022) + .35 * sin(t0 * 2.9 + px.x * .05 - px.y * .03);
  vec2 pw = px + vec2(wind * .95 * gust * smoothstep(.35, .85, texture(M, vec2(uv.x, 1. - uv.y)).g) * (1. - ch), 0.);
  if (MK(pw).r < .5) px = pw;
  bool leaf = ch < .5 && MK(px).g > .45; uv = px / S; ivec2 b = ivec2(floor(px)), m = ivec2(S) - 1; vec2 q = fract(px) - .5;
  for (int j = 0; j < 25; j++) { vec3 a = texelFetch(T, clamp(b + ivec2(j % 5 - 2, j / 5 - 2), ivec2(0), m), 0).rgb; c[j] = a; float l = lum(a); y[j] = vec3(l, (a.b - l) * .56, (a.r - l) * .71); }
  vec3 res = c[12]; float dl = clamp(.75 * S.x / O.x, .18, .5);
  for (int r = 0; r < 4; r++) {
    vec2 p = (r == 0 ? q : r == 1 ? vec2(q.y, -q.x) : r == 2 ? -q : vec2(-q.y, q.x)) + .5;
    if (p.x + p.y < .7) continue;
    int iF = id(ivec2(1, 0), r), iH = id(ivec2(0, 1), r);
    vec3 E = y[12], F = y[iF], H = y[iH], I = y[id(ivec2(1, 1), r)], B = y[id(ivec2(0, -1), r)], C = y[id(ivec2(1, -1), r)], D = y[id(ivec2(-1, 0), r)], G = y[id(ivec2(-1, 1), r)];
    vec3 F4 = y[id(ivec2(2, 0), r)], I4 = y[id(ivec2(2, 1), r)], H5 = y[id(ivec2(0, 2), r)], I5 = y[id(ivec2(1, 2), r)];
    const float t = .05;
    if (d(E, F) < t || d(E, H) < t) continue;
    float w1 = d(E, C) + d(E, G) + d(I, H5) + d(I, F4) + 4. * d(H, F), w2 = d(H, D) + d(H, I5) + d(F, I4) + d(F, B) + 4. * d(E, I);
    if (w1 >= w2) continue;
    bool ok = (d(F, B) >= t && d(F, C) >= t) || (d(H, D) >= t && d(H, G) >= t) || (d(E, I) < t && (d(F, I4) >= t || d(H, I5) >= t)) || d(E, G) < t || d(E, C) < t;
    if (!ok) continue;
    float k = smoothstep(1.5 - dl, 1.5 + dl, p.x + p.y), fg = d(F, G), hc = d(H, C);
    if (2. * fg <= hc && d(E, G) >= t && d(D, G) >= t) k = max(k, smoothstep(1. - dl, 1. + dl, p.y + .5 * p.x));
    if (fg >= 2. * hc && d(E, C) >= t && d(B, C) >= t) k = max(k, smoothstep(1. - dl, 1. + dl, p.x + .5 * p.y));
    res = mix(res, d(E, F) <= d(E, H) ? c[iF] : c[iH], k);
  }
  // folha em pixel nítido, cada uma com luz de um lado e sombra do outro (em quartos de pixel)
  vec3 z = res;
  if (leaf) {
    float hl = clamp((y[12].x - y[6].x) * 3., 0., 1.), dk = clamp((y[12].x - y[18].x) * 3., 0., 1.), tl = step(q.x + q.y, -.02), br = step(.3, q.x + q.y);
    vec2 sp = floor(fract(px) * 2.); float gr = fract(sin(dot(vec4(y[7].x, y[11].x, y[13].x, y[17].x), vec4(127.1, 311.7, 74.7, 269.5)) + dot(sp, vec2(12.99, 78.23))) * 4375.85) - .5;   // sorteio pelos vizinhos: igual em qualquer posição da tela
    z = c[12]; z = clamp((z - .32) * 1.16 + .32, 0., 1.); z *= 1. + .26 * hl * tl - .3 * dk * br + .13 * gr;
  }
  if (ch > .5) z = c[12];
  vec3 own = c[12]; z = clamp(z, 0., 1.); vec2 fv = vec2(uv.x, 1. - uv.y), e = 1. / S;
  vec4 sm = texture(A, fv), sb = texture(B, fv + vec2(wind, 0.) * .5 * gust * smoothstep(.0, .4, texture(G, uv - vec2(5., 7.) * e).g - texture(G, uv - vec2(5., 7.) * e).b) * e);
  // água: só manchas grandes de azul. O raio sobe até a margem e devolve o que está do outro lado, tremendo com a onda
  float w = wat(z) * smoothstep(.5, .85, wat(texture(G, uv).rgb)) * smoothstep(.4, .75, wat((texture(G, uv + vec2(17., 0.) * e).rgb + texture(G, uv - vec2(17., 0.) * e).rgb + texture(G, uv + vec2(0., 17.) * e).rgb + texture(G, uv - vec2(0., 17.) * e).rgb) * .25));
  if (w > .01) {
    float wv = sin(px.y * .9 + t0 * 1.7) * .7 + sin(px.y * .37 - t0 * 1.1 + px.x * .12) * .9, k = 0.; bool hit = false;
    for (int i = 1; i <= 44; i++) { k = float(i); if (wat(textureLod(T, uv - vec2(0., k) * e, 0.).rgb) < .35) { hit = true; break; } }
    vec3 sky = mix(vec3(.25, .62, 1.), vec3(.75, .93, 1.), .5 + .5 * sin(px.y * .16 + wv * .5));
    vec3 rf = hit ? mix(textureLod(T, uv - vec2(wv, 2. * k) * e, 0.).rgb, sky, smoothstep(10., 44., k)) : sky;
    float gl = pow(max(0., sin(px.x * .55 + wv * 1.6 + t0) * sin(px.y * .8 - t0 * 1.3 + px.x * .13)), 14.);
    z = mix(z, z * vec3(.55, .82, 1.02) * .72 + rf * .34, w) + vec3(1., .97, .85) * gl * .7 * w;
  }
  // relevo: a inclinação do desenho recebe mais ou menos sol
  float lx = lum(textureLod(T, uv + vec2(e.x, 0.), 0.).rgb) - lum(textureLod(T, uv - vec2(e.x, 0.), 0.).rgb), ly = lum(textureLod(T, uv + vec2(0., e.y), 0.).rgb) - lum(textureLod(T, uv - vec2(0., e.y), 0.).rgb);
  float rel = clamp(dot(vec2(lx, ly), vec2(.62, .78)) * .9, -.3, .34) * (1. - w);
  float sh = mix(sm.a, sb.a, .88) * (1. - w * .6);
  // sol fora da tela, no alto à esquerda: feixes em leque que se mexem devagar, e nuvens passando
  vec2 v = uv - .5, asp = vec2(S.x / S.y, 1.), sd = (uv - vec2(-.12, -.22)) * asp; float an = atan(sd.y, sd.x), ds = length(sd);
  float ray = (.5 + .5 * sin(an * 21. + t0 * .13)) * (.5 + .5 * sin(an * 34. - t0 * .19 + 1.7)); ray = smoothstep(.22, .85, ray) * smoothstep(1.9, .2, ds);
  float cl = sin(uv.x * 4.1 + t0 * .11) + sin(uv.y * 5.3 - uv.x * 2.2 + t0 * .08) + sin((uv.x + uv.y) * 7.1 - t0 * .1) * .6; cl = smoothstep(.5, 2.2, cl);
  vec3 sc = texelFetch(V, ivec2(0), 0).rgb;
  float day = smoothstep(.36, .5, lum(sc)) * (1. - smoothstep(.12, .22, sc.r - sc.b) * step(sc.g, sc.r));                    // caverna e lugar escuro: sem sol, só as luzes
  ray *= day; cl *= day; sh = min(1., sh * 1.1);
  vec3 sun = mix(vec3(1.02, 1., 1.), vec3(1.34, 1.13, .80), day) * (1. - .97 * sh) * (1. - .34 * cl) * (1. + rel * 1.5 + ray * .32 + .24 * day * smoothstep(1.1, 0., ds)), amb = vec3(.27, .36, .60);
  vec3 gi = texture(G, uv).rgb; gi = gi * gi / max(.25, lum(gi));                    // cor que rebate do chão e das paredes
  float gn = clamp((z.g - max(z.r, z.b)) * 9., 0., 1.) * smoothstep(.03, .1, z.b - z.r) * (1. - w); z = mix(z, z * vec3(1., .86, .74), gn);   // só o verde-menta do chão perde o tom de menta; o dos Pokémon fica
  z = pow(z, vec3(2.)); z *= sun * .9 + amb * .48 + gi * .14;
  vec3 bl = sb.rgb * .5 + textureLod(B, fv, 2.5).rgb * .7; z += bl * (.12 + .88 * smoothstep(.0, .22, lum(z))) * (1. - .8 * clamp(lum(z) * 1.6, 0., 1.));                                       // brilho em volta das luzes
  z += vec3(1., .84, .5) * (ray * .04 + .09 * day * exp(-ds * 2.6));                          // ar iluminado
  float gs = wat(res) * (1. - w), sw = fract((px.x + px.y) * .011 - t0 * .16); z += vec3(1., .98, .9) * gs * exp(-pow((sw - .5) * 16., 2.)) * .3;   // brilho correndo nos vidros
  vec2 mc = px / 26. + vec2(t0 * .10, -t0 * .16), mi = floor(mc); float rn = fract(sin(dot(mi, vec2(127.1, 311.7))) * 43758.5), md = length((fract(mc) - .5 - .3 * vec2(sin(t0 * .6 + rn * 40.), cos(t0 * .5 + rn * 60.))) * 26.);
  z += vec3(1., .85, .45) * step(.72, rn) * (.5 + .5 * sin(t0 * 1.6 + rn * 90.)) * (exp(-md * md * 1.4) * .5 + exp(-md * .75) * .1) * day;                // poeira dourada no sol
  z = z * (1. + z * .16) / (1. + z * .3); z = pow(clamp(z, 0., 1.), vec3(1. / 2.));   // volta para a tela sem estourar o branco
  float g = lum(z), s = max(z.r, max(z.g, z.b)) - min(z.r, min(z.g, z.b)); z = mix(vec3(g), z, 1.2 + .34 * (1. - s) - .5 * clamp((z.g - max(z.r, z.b)) * 4., 0., 1.) - .55 * clamp((min(z.r, z.g) - z.b) * 2.2, 0., 1.) * step(z.g, z.r));        // cor viva
  z = clamp(z, 0., 1.); z = mix(z, z * z * (3. - 2. * z), .4); z *= 1.03 - .55 * dot(v, v);
  // personagem: o desenho do jogo, com a cor só um pouco mais viva e clara
  if (ch > .5) { own = pow(own, vec3(.95)) * 1.05; z = mix(vec3(lum(own)), own, 1.16) + sb.rgb * .08; }
  o = vec4(clamp(z, 0., 1.), 1.);
}`;
  // paleta do mapa: lê as cores das imagens de mapa que a própria página já baixou. Sem nenhuma, nada é tratado como personagem
  const pal = { px: new Uint8Array(262144).fill(255), v: 0, n: 0, seen: new Set(), busy: Promise.resolve(), obs: null };
  function readMap(url) {
    if (pal.seen.has(url)) return; pal.seen.add(url);
    pal.busy = pal.busy.then(async () => {
      try {
        const im = new Image(); im.src = url; await im.decode();
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
        const d = new Uint32Array(g.getImageData(0, 0, c.width, c.height).data.buffer); if (!pal.n++) pal.px.fill(0);
        let last = 0; for (let i = 0; i < d.length; i++) { const p = d[i]; if (p === last || p >>> 24 < 200) continue; last = p; pal.px[(p >>> 2 & 63) << 12 | (p >>> 10 & 63) << 6 | (p >>> 18 & 63)] = 255; }
        pal.v++;
      } catch { }
      await new Promise(r => setTimeout(r, 30));
    });
  }
  function watchMaps() {
    if (pal.obs) return;
    const take = l => { for (const e of l.getEntries()) if (/\/assets\/(maps|neve)\/[^?]+\.png/.test(e.name) && !/-mini|\.sea\./.test(e.name)) readMap(e.name); };
    try { pal.obs = new PerformanceObserver(take); pal.obs.observe({ type: 'resource', buffered: true }); } catch { }
  }
  const live = new Map(); let raf = 0, scan = 0, on = false;
  function make(src) {
    const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) { api.error = 'sem WebGL2'; return null; }
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error('4K: ' + gl.getShaderInfoLog(x)); return x; };
    const prog = f => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); gl.useProgram(p); const u = {}; for (const [k, n] of [['T', 0], ['A', 1], ['B', 2], ['L', 4], ['M', 6], ['G', 7], ['V', 8]]) gl.uniform1i(gl.getUniformLocation(p, k), n); for (const k of ['S', 'O', 't0']) u[k] = gl.getUniformLocation(p, k); return { p, u }; };
    const pm = prog(FM), pd = prog(FD), pv = prog(FV), p1 = prog(F1), p2 = prog(F2), p3 = prog(FS);
    gl.bindVertexArray(gl.createVertexArray());
    const tex = (n, mip) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    tex(0, 1); const lut = tex(4, 0); let lutV = -1; for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    const buf = [1, 2, 3, 5, 6, 7].map(n => ({ n, t: tex(n, n === 2), f: gl.createFramebuffer() }));   // 1 luz crua, 2 borrada, 3 meio do caminho, 5 e 6 personagens, 7 média da vizinhança
    const flt = gl.getExtension('EXT_color_buffer_float'), vt = tex(8, 0), vf = gl.createFramebuffer(); let warm = 0;
    if (flt) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 1, 1, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, vf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, vt, 0);
    const size = (w, h) => { it.hw = Math.max(1, w >> 1); it.hh = Math.max(1, h >> 1); for (const b of buf) { gl.activeTexture(gl.TEXTURE0 + b.n); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, b.n === 1 || b.n === 5 || b.n === 6 ? w : it.hw, b.n === 1 || b.n === 5 || b.n === 6 ? h : it.hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b.t, 0); } };
    const pass = (p, f, w, h, sx, sy, unit) => { gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); if (unit != null) gl.uniform1i(gl.getUniformLocation(p.p, 'T'), unit); gl.uniform2f(p.u.S, sx, sy); gl.uniform2f(p.u.O, w, h); if (p.u.t0) gl.uniform1f(p.u.t0, performance.now() / 1000 % 3600); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    cv.setAttribute('data-sky4k', ''); cv.setAttribute('aria-hidden', 'true');
    src.after(cv);
    const it = { cv, gl, place() {
      const cs = getComputedStyle(src), w = src.offsetWidth, h = src.offsetHeight;
      cv.style.cssText = `position:absolute;margin:0;pointer-events:none;image-rendering:auto;left:${src.offsetLeft}px;top:${src.offsetTop}px;width:${w}px;height:${h}px;z-index:${cs.zIndex};transform:${cs.transform};transform-origin:${cs.transformOrigin};opacity:${cs.opacity};display:${cs.display === 'none' || cs.visibility === 'hidden' ? 'none' : 'block'}`;
      // desenha pelo menos no dobro do que aparece na tela e deixa o navegador reduzir: é o que apaga o degrau em janela pequena
      const one = w * devicePixelRatio, k = one / src.width < 3 ? 2 : 1, W = Math.min(3840, Math.round(one * k)), H = Math.round(W * h / (w || 1));
      if (W > 0 && H > 0 && (cv.width !== W || cv.height !== H)) { cv.width = W; cv.height = H; }
    }, draw() {
      if (!src.width || !src.height || gl.isContextLost()) { cv.style.display = 'none'; return; }
      if (it.sw !== src.width || it.sh !== src.height || it.css !== src.style.cssText || it.dpr !== devicePixelRatio) { if (it.sw !== src.width || it.sh !== src.height) size(src.width, src.height); it.sw = src.width; it.sh = src.height; it.css = src.style.cssText; it.dpr = devicePixelRatio; it.place(); }
      gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
      const w = src.width, h = src.height;
      if (lutV !== pal.v) { lutV = pal.v; gl.activeTexture(gl.TEXTURE4); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 512, 512, 0, gl.RED, gl.UNSIGNED_BYTE, pal.px); }
      pass(p2, buf[2].f, it.hw, it.hh, 1.15 / it.hw, 0, 0); pass(p2, buf[5].f, it.hw, it.hh, 0, 1.15 / it.hh, 3);
      pass(pm, buf[3].f, w, h, w, h);
      gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, warm < 8 ? 1 : flt ? .035 : .12); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); pass(pv, vf, 1, 1, w, h, 5); gl.disable(gl.BLEND); warm++;
      pass(pd, buf[4].f, w, h, w, h, 5);
      pass(p1, buf[0].f, w, h, w, h);
      pass(p2, buf[2].f, it.hw, it.hh, 1 / it.hw, 0, 1); pass(p2, buf[1].f, it.hw, it.hh, 0, 1 / it.hh, 3);
      gl.activeTexture(gl.TEXTURE2); gl.generateMipmap(gl.TEXTURE_2D); pass(p3, null, cv.width, cv.height, w, h);
    }, end() { cv.remove(); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } };
    return it;
  }
  // só o mapa: a tela de entrada e as cenas que têm a camada de nomes logo depois
  const worlds = () => [...document.querySelectorAll('canvas.title-scene, canvas')].filter(c => !c.hasAttribute('data-sky4k') && c.offsetWidth > 200 && (c.classList.contains('title-scene') || [c.nextElementSibling, c.nextElementSibling?.nextElementSibling].some(n => n?.classList.contains('scene-names')))).slice(0, 2);
  function find() {
    const now = worlds();
    for (const [src, it] of live) if (!now.includes(src) || !it.cv.isConnected || it.gl.isContextLost()) { it.end(); live.delete(src); }
    for (const src of now) { if (!live.has(src)) { try { const it = make(src); if (it) live.set(src, it); } catch (e) { api.error = String(e.message || e); api.off(); return; } } live.get(src)?.place(); }
  }
  const tick = () => { if (!on) return; for (const it of live.values()) { try { it.draw(); } catch (e) { api.error = String(e.message || e); api.off(); return; } } raf = requestAnimationFrame(tick); };
  const api = window.__sky4k = {
    on() { if (on) return; on = true; api.error = ''; watchMaps(); find(); scan = setInterval(find, 1000); raf = requestAnimationFrame(tick); },
    off() { on = false; cancelAnimationFrame(raf); clearInterval(scan); for (const it of live.values()) it.end(); live.clear(); },
    info: () => ({ on, mapas: pal.n, error: api.error, maps: [...live].map(([s, i]) => [s.width, s.height, i.cv.width, i.cv.height]) }),
  };
  api.on();
})();
