// Lo que el suelo no dice — quiz interactivo del SCPTu (Grupo 9, Mecánica de Suelos UNAL)
// Historia ramificada al estilo de las películas interactivas: nodos (preguntas), segmentos por opción,
// registro de la ruta, mapa de decisiones y prueba automática de todas las rutas.
{
const D = window.DATOS;
const $ = (s, r = document) => r.querySelector(s);
const LETRAS = ['A', 'B', 'C', 'D'];
const NOMBRES = { laura: 'Ing. Laura · geotecnista', andres: 'Ing. Andrés', martinez: 'Ing. Martínez · residente', ramiro: 'Don Ramiro · gerente', narrador: 'Narrador', operador: 'Operador' };
const COLOR = { laura: '#3b6fb6', andres: '#2e8b57', martinez: '#c0392b', ramiro: '#5d6670', narrador: '#a8820f', operador: '#e67e22' };
const ver = (sel, si = true) => (typeof sel === 'string' ? $(sel) : sel).classList.toggle('oculto', !si);
const fmt = (x, d = 1) => x.toFixed(d).replace('.', ',');

// ------------------------------------------------------------------ control de flujo (cancelable)
class Abortado extends Error {}
let corrida = 0;
const pendientes = new Set();
const chk = t => { if (t !== corrida) throw new Abortado(); };
function espera(registrar) {
  return new Promise(res => { const fin = v => { pendientes.delete(fin); res(v); }; pendientes.add(fin); registrar(fin); });
}
async function dormir(ms, t) { await espera(fin => setTimeout(fin, ms)); chk(t); }

const estado = { idx: -1, respuestas: {}, decision: null, finales: new Set(), visitados: new Set(), ruta: [], voto: null, avanzar: null, saltarVideo: null, mapa: false, alFinal: true, revelados: new Set() };
const DEV = new URLSearchParams(location.search).has('dev') || location.hash === '#dev';
document.documentElement.classList.toggle('dev', DEV);
if (DEV) { try { if (localStorage.getItem('scptu_modo') === 'cada') estado.alFinal = false; } catch {} }

// ------------------------------------------------------------------ sonido
const Sonido = {
  on: true,
  alternar() { this.on = !this.on; $('#bSon .ondas').style.display = this.on ? '' : 'none'; Musica.duck(false); $('#video video').muted = !this.on; if (!this.on) Voz.saltar(); }
};
function sfx(n, vol = .6) { if (!Sonido.on) return; const a = new Audio('aud/' + n + '.mp3'); a.volume = vol; a.play().catch(() => {}); }
const Musica = {
  a: null, pausada: false,
  iniciar() { if (!this.a) { this.a = new Audio('aud/musica.mp3'); this.a.loop = true; } this.duck(false); if (!this.pausada) this.a.play().catch(() => {}); },
  duck(si) { if (this.a) this.a.volume = Sonido.on ? (si ? .035 : .09) : 0; },
  pausa(si) { this.pausada = si; if (!this.a) return; si ? this.a.pause() : this.a.play().catch(() => {}); }
};

// ------------------------------------------------------------------ voces: MP3 si existe; si no, voz del navegador; si no, solo subtítulos
function oraciones(txt) {
  const m = txt.match(/[^.!?…]+(?:[.!?…]+[»”"]?|$)/g) || [txt];
  const out = [];
  for (const s of m.map(x => x.trim()).filter(Boolean)) {
    if (out.length && out[out.length - 1].length < 28) out[out.length - 1] += ' ' + s; else out.push(s);
  }
  return out;
}
function trozos(txt) {
  const o = oraciones(txt), tot = o.reduce((s, x) => s + x.length, 0);
  let a = 0;
  return o.map(x => { const r = { txt: x, a: a / tot, b: (a + x.length) / tot }; a += x.length; return r; });
}
const trozoEn = (tz, f) => (tz.find(z => f < z.b) || tz[tz.length - 1]).txt;

const Sub = {
  mostrar(quien, txt) { const n = $('#sub .nom'); n.textContent = NOMBRES[quien] || quien; n.style.background = COLOR[quien] || '#555'; $('#sub .txt').textContent = txt; ver('#sub'); },
  texto(txt) { const e = $('#sub .txt'); if (e.textContent !== txt) e.textContent = txt; },
  ocultar() { ver('#sub', false); }
};

const Voz = (() => {
  let voces = [], audio = null, cortar = null;
  const cargar = () => { try { voces = speechSynthesis.getVoices().filter(v => /^es([-_]|$)/i.test(v.lang)); } catch { voces = []; } };
  if ('speechSynthesis' in window) { cargar(); speechSynthesis.onvoiceschanged = cargar; }
  const FEM = /salom|dalia|elvira|paloma|helena|sabina|laura|lupe|paulina|marta|m[oó]nica|camila|catalina|ximena|elena|irene|luc[ií]a|sof[ií]a|beatriz|larissa|ver[oó]nica|triana|abril|estrella|nuria|google espa/i;
  const MASC = /gonzalo|jorge|[aá]lvaro|pablo|ra[uú]l|diego|andr[eé]s|tom[aá]s|enrique|carlos|gerardo|emilio|alonso|dar[ií]o|lorenzo|federico|jos[eé]|juan|arnau|sa[uú]l|teo|hugo|mateo|alex|antonio/i;
  const AJ = { narrador: [.95, 1], laura: [1.05, 1.03], andres: [1.12, 1.07], martinez: [.92, .98], ramiro: [.8, .93] };
  const ORDEN = ['narrador', 'martinez', 'andres', 'ramiro'];
  function elegir(quien) {
    if (!voces.length) cargar();
    if (!voces.length) return null;
    const fem = quien === 'laura';
    const pts = v => (/natural|online|neural/i.test(v.name) ? 6 : 0) + (/es[-_]CO/i.test(v.lang) ? 3 : /es[-_](MX|US|419)/i.test(v.lang) ? 1.5 : 0)
      + ((fem ? FEM : MASC).test(v.name) ? 4 : (fem ? MASC : FEM).test(v.name) ? -4 : 0);
    const lista = [...voces].sort((a, b) => pts(b) - pts(a));
    if (fem) return lista[0];
    const pool = lista.filter(v => !FEM.test(v.name));
    const base = pool.length ? pool : lista;
    const top = base.filter(v => pts(v) >= pts(base[0]) - 3);
    return top[Math.max(0, ORDEN.indexOf(quien)) % top.length];
  }
  function saltar() { if (cortar) cortar(); }
  let suelto = null;
  function callar() { if (suelto) { const s = suelto; suelto = null; s(); Musica.duck(false); } }
  function decir(id, alTerminar) {
    callar();
    const L = D.lineas[id];
    let hecho = false;
    const terminar = () => { if (hecho) return; hecho = true; suelto = null; Musica.duck(false); if (alTerminar) alTerminar(); };
    if (!L || !Sonido.on) { setTimeout(terminar, 2500); return; }
    Musica.duck(true);
    if (L.mp3) {
      const a = new Audio('aud/' + id + '.mp3');
      suelto = () => { a.pause(); terminar(); };
      a.onended = terminar; a.onerror = terminar; a.play().catch(terminar);
    } else if ('speechSynthesis' in window && (cargar(), voces.length)) {
      const u = new SpeechSynthesisUtterance(L.voz), v = elegir(L.quien), [p, r] = AJ[L.quien] || [1, 1];
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-CO';
      u.pitch = p; u.rate = r; u.onend = terminar; u.onerror = terminar;
      suelto = () => { try { speechSynthesis.cancel(); } catch {} terminar(); };
      speechSynthesis.speak(u);
    } else setTimeout(terminar, 2500);
  }
  async function hablar(id, t) {
    const L = D.lineas[id];
    if (!L) return;
    const tz = trozos(L.sub);
    Sub.mostrar(L.quien, tz[0].txt);
    Escena.habla(L.quien, true);
    Musica.duck(true);
    Avance.saltar();
    await espera(fin => {
      let hecho = false;
      const terminar = () => { if (hecho) return; hecho = true; cortar = null; fin(); };
      cortar = () => { if (audio) { audio.pause(); audio = null; } try { speechSynthesis.cancel(); } catch {} terminar(); };
      const prog = f => Sub.texto(trozoEn(tz, f));
      const porTiempo = () => {
        const dur = Math.max(2200, L.sub.length * 68), t0 = performance.now();
        const iv = setInterval(() => { if (hecho) return clearInterval(iv); const f = (performance.now() - t0) / dur; prog(Math.min(.999, f)); if (f >= 1) { clearInterval(iv); terminar(); } }, 100);
      };
      if (Sonido.on && L.mp3) {
        audio = new Audio('aud/' + id + '.mp3');
        audio.ontimeupdate = () => { if (audio && audio.duration) prog(audio.currentTime / audio.duration); };
        audio.onended = () => { audio = null; terminar(); };
        audio.onerror = () => { audio = null; porTiempo(); };
        audio.play().catch(() => { audio = null; porTiempo(); });
      } else if (Sonido.on && 'speechSynthesis' in window && (cargar(), voces.length)) {
        const v = elegir(L.quien), [p, r] = AJ[L.quien] || [1, 1];
        const ors = oraciones(L.voz), tot = ors.reduce((s, o) => s + o.length, 0);
        let i = 0, acum = 0;
        try { speechSynthesis.cancel(); } catch {}
        const sig = () => {
          if (hecho) return;
          if (i >= ors.length) return terminar();
          const o = ors[i++], base = acum; acum += o.length;
          const u = new SpeechSynthesisUtterance(o);
          if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-CO';
          u.pitch = p; u.rate = r;
          u.onstart = () => prog(base / tot);
          u.onboundary = e => prog((base + (e.charIndex || 0)) / tot);
          u.onend = sig; u.onerror = sig;
          speechSynthesis.speak(u);
        };
        sig();
        setTimeout(terminar, L.voz.length * 130 + 4000); // seguro si el navegador no avisa el final
      } else porTiempo();
    });
    Escena.habla(L.quien, false);
    Musica.duck(false);
    Avance.ocultar();
    chk(t);
  }
  return { hablar, saltar, cargar, decir, callar, parar: () => { saltar(); callar(); } };
})();

// ------------------------------------------------------------------ escena ilustrada (2.5D)
const Escena = {
  els: {},
  // entrada: 'lado' (llegan dando saltitos desde su lado), 'caer' (caen a su puesto como fichas), false (ya están)
  montar(fondo, personas, monitor, rotulos = [], { mesa = false, entrada = 'lado', cortina = true } = {}) {
    const e = $('#escena');
    e.classList.toggle('con-mesa', !!mesa); e.classList.toggle('mesa-img', mesa === 'img');
    this.enfocar(null, true);
    $('.fondo', e).style.backgroundImage = `url(img/${fondo}.webp)`;
    const rc = $('.rotulos', e);
    rc.innerHTML = '';
    rotulos.forEach((r, k) => {
      const d = document.createElement('div');
      d.className = 'rot ' + (r.clase || ''); d.textContent = r.txt;
      Object.assign(d.style, { left: r.x + '%', top: r.y + '%', animationDelay: (r.demora ?? .6 + k * .5) + 's' });
      rc.appendChild(d);
    });
    const mon = $('.monitor', e);
    if (monitor && fondo === 'F5_oficina' && D.pantalla_F5) {
      const [u0, v0, u1, v1] = D.pantalla_F5;
      Object.assign(mon.style, { left: u0 * 100 + '%', top: v0 * 100 + '%', width: (u1 - u0) * 100 + '%', height: (v1 - v0) * 100 + '%' });
      mon.src = `img/${monitor}.webp`; mon.hidden = false;
    } else mon.hidden = true;
    const c = $('.pers', e);
    c.innerHTML = '';
    this.els = {};
    for (const p of personas) {
      const d = document.createElement('div'), ent = document.createElement('div'), vida = document.createElement('div');
      d.className = 'p' + (p.espejo ? ' espejo' : '');
      d.dataset.x = p.x; d.style.left = p.x + '%';
      if (p.alto) d.style.height = p.alto + 'cqh';
      ent.className = 'ent';
      vida.className = 'vida';   // cada uno respira a su ritmo
      vida.style.setProperty('--rd', (3.2 + Math.random() * 1.6).toFixed(2) + 's');
      vida.style.setProperty('--rdl', (-Math.random() * 3).toFixed(2) + 's');
      const i = new Image();
      i.alt = NOMBRES[p.quien] || p.quien;
      i.src = `img/${p.pose ? p.quien + '_' + p.pose : p.quien}.webp`;
      vida.appendChild(i); ent.appendChild(vida); d.appendChild(ent); c.appendChild(d);
      this.els[p.quien] = d;
    }
    if (entrada) this.entrar(entrada);
    if (cortina) { const w = $('.cortina', e); w.classList.remove('va'); void w.offsetWidth; w.classList.add('va'); }
  },
  entrar(tipo = 'lado') {
    Object.values(this.els).forEach((d, k) => {
      const ent = $('.ent', d), izq = +d.dataset.x < 50, espejo = d.classList.contains('espejo');
      const cls = tipo === 'caer' ? 'caer' : (izq !== espejo ? 'izq' : 'der');
      ent.className = 'ent'; void ent.offsetWidth; ent.classList.add(cls);
      ent.style.setProperty('--edl', ((tipo === 'caer' ? .15 : .25) + k * .2).toFixed(2) + 's');
    });
  },
  img(q) { const d = this.els[q]; return d ? $('img', d) : null; },
  pose(q, pose) {
    const i = this.img(q);
    if (!i || !pose) return;
    i.src = `img/${q}_${pose}.webp`;
    i.classList.remove('pop'); void i.offsetWidth; i.classList.add('pop');
    setTimeout(() => i.classList.remove('pop'), 480);
  },
  habla(q, si) {
    const d = this.els[q];
    if (!d) return;
    d.classList.toggle('habla', si);
    this.enfocar(si ? q : null);
  },
  // la cámara se acerca al que habla (no en la sala de reunión: allí la pantalla debe quedar quieta bajo el análisis)
  enfocar(q, ya = false) {
    const cam = $('#escena .camara');
    clearTimeout(this._tf);
    if (q && this.els[q] && !$('#escena').classList.contains('mesa-img')) {
      cam.style.setProperty('--fx', this.els[q].dataset.x + '%'); cam.classList.add('foco');
    } else if (ya) cam.classList.remove('foco');
    else this._tf = setTimeout(() => cam.classList.remove('foco'), 900);
  },
  saltar(quienes = Object.keys(this.els)) {
    for (const q of quienes) {
      const d = this.els[q];
      if (!d) continue;
      d.classList.remove('salta'); void d.offsetWidth; d.classList.add('salta');
      setTimeout(() => d.classList.remove('salta'), 1250);
    }
  },
  sello(arriba, grande) {
    const e = $('#escena .sello');
    $('small', e).textContent = arriba; $('b', e).textContent = grande;
    e.classList.remove('va'); void e.offsetWidth; e.classList.add('va');
  },
  sacudir() { const cam = $('#escena .camara'); cam.classList.remove('sacude'); void cam.offsetWidth; cam.classList.add('sacude'); setTimeout(() => cam.classList.remove('sacude'), 600); }
};

// ------------------------------------------------------------------ esquemas 2D de cada pregunta: el hospital, el río y el problema
const Esquema = (() => {
  const S0 = 80; // superficie del terreno en el dibujo (viewBox 400 × 260)
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const pill = (x, y, txt, { a = 'middle', bg = 'rgba(255,255,255,.94)', c = '#1a2330', fs = 10.5, borde = '#c3ccd6' } = {}) => {
    const w = txt.length * fs * .5 + 12, x0 = a === 'middle' ? x - w / 2 : a === 'end' ? x - w : x;
    return `<rect x="${x0.toFixed(1)}" y="${(y - fs * 1.02).toFixed(1)}" width="${w.toFixed(1)}" height="${(fs * 1.42).toFixed(1)}" rx="${(fs * .7).toFixed(1)}" fill="${bg}" stroke="${borde}" stroke-width=".8"/>` +
      `<text x="${(x0 + w / 2).toFixed(1)}" y="${y}" text-anchor="middle" font-size="${fs}" font-weight="800" fill="${c}">${esc(txt)}</text>`;
  };
  const verde = { bg: '#2fb45f', c: '#fff', borde: '#2fb45f' }, azul = { bg: '#2f7de1', c: '#fff', borde: '#2f7de1' }, rojo = { bg: '#e5383b', c: '#fff', borde: '#e5383b' };
  // hospital de 6 pisos con la base en (x, y)
  const hosp = (x, y, s = .8) => {
    let v = '';
    for (let k = 0; k < 6; k++) for (let j = 0; j < 5; j++) if (!(k === 5 && j === 2)) v += `<rect x="${6 + j * 19.5}" y="${-57.5 + k * 10}" width="12" height="5" rx="1" fill="#4a90c8"/>`;
    let pisos = '';
    for (let k = 1; k < 6; k++) pisos += `<line x1="0" x2="104" y1="${-60 + k * 10}" y2="${-60 + k * 10}" stroke="#d3dae1"/>`;
    return `<g transform="translate(${x},${y}) scale(${s})"><rect x="-4" y="-2" width="112" height="4" fill="#9aa5b1"/>` +
      `<rect x="0" y="-60" width="104" height="60" fill="#f4f6f8" stroke="#33404d" stroke-width="1.4"/>${pisos}${v}` +
      `<rect x="45" y="-9" width="14" height="9" fill="#5d6d7e"/><rect x="40" y="-12" width="24" height="3" fill="#c0392b"/>` +
      `<rect x="-2" y="-63" width="108" height="3.5" fill="#c9d1d9" stroke="#33404d" stroke-width=".8"/>` +
      `<rect x="10" y="-76" width="13" height="13" fill="#fff" stroke="#c0392b"/><rect x="15" y="-74" width="3" height="9" fill="#e5383b"/><rect x="12" y="-71" width="9" height="3" fill="#e5383b"/></g>`;
  };
  const hospEt = (x, txt = 'Hospital · 6 pisos', o) => pill(x + 41.6, 13, txt, o);
  // fondo común: cielo, terreno con granos, río a la izquierda (su nivel = nivel freático) y línea del NF
  const base = ({ m, id, nf = 2, nfEt = false, capas = '' }) => {
    const yw = S0 + nf * m, yb = yw + 12, xb = 70 - 20 * (yw - S0) / (yb - S0), suelo = `0,${yb} 50,${yb} 70,${S0} 400,${S0} 400,260 0,260`;
    let s = `<defs><pattern id="gr${id}" width="14" height="12" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.3" fill="#8c6a35" opacity=".45"/><circle cx="10" cy="8" r="1.1" fill="#8c6a35" opacity=".4"/></pattern>` +
      `<linearGradient id="ci${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe8ff"/><stop offset="1" stop-color="#f1f8ff"/></linearGradient>` +
      `<clipPath id="cs${id}"><polygon points="${suelo}"/></clipPath></defs>` +
      `<rect width="400" height="260" fill="url(#ci${id})"/><polygon points="${suelo}" fill="#e2c48e"/>` +
      `<g clip-path="url(#cs${id})">${capas}</g><polygon points="${suelo}" fill="url(#gr${id})"/>` +
      `<polygon points="0,${yw} ${xb.toFixed(1)},${yw} 50,${yb} 0,${yb}" fill="#3d8fe0"/>` +
      `<path d="M0,${yb} L50,${yb} L70,${S0} L400,${S0}" fill="none" stroke="#6b4f2a" stroke-width="1.5"/><line x1="70" y1="${S0 - 1}" x2="400" y2="${S0 - 1}" stroke="#4f9a37" stroke-width="3"/>` +
      `<text x="22" y="${yw - 5}" text-anchor="middle" font-size="10" font-weight="800" fill="#1f5fa8">Río</text>` +
      `<line x1="${xb.toFixed(1)}" y1="${yw}" x2="400" y2="${yw}" class="fluye" stroke="#1f6fd0" stroke-width="${nfEt ? 2 : 1.2}" stroke-dasharray="6 4" opacity="${nfEt ? 1 : .55}"/>`;
    if (nfEt) s += `<polygon points="382,${yw - 9} 394,${yw - 9} 388,${yw - 1}" fill="#1f6fd0"/>` + pill(378, yw - 6, 'Nivel freático (NF) · 2 m', { a: 'end', c: '#1f5fa8' });
    return { s, yw, yb, clip: `clip-path="url(#cs${id})"` };
  };
  const camion = x => `<rect x="${x - 17}" y="${S0 - 14}" width="30" height="12" rx="1.5" fill="#f5c400" stroke="#8a6d00"/><rect x="${x - 23}" y="${S0 - 11}" width="7" height="9" fill="#f5c400" stroke="#8a6d00"/>` +
    `<circle cx="${x - 16}" cy="${S0 - 1.5}" r="3" fill="#222"/><circle cx="${x + 8}" cy="${S0 - 1.5}" r="3" fill="#222"/><rect x="${x - 1.5}" y="${S0 - 42}" width="3" height="28" fill="#d4a900"/>`;
  const varilla = (x, z, m, col = '#9aa5ae') => `<line x1="${x}" y1="${S0 - 40}" x2="${x}" y2="${S0 + z * m}" stroke="${col}" stroke-width="2.6"/><polygon points="${x - 4},${S0 + z * m} ${x + 4},${S0 + z * m} ${x},${S0 + z * m + 8}" fill="#7d8a95"/>`;
  const Q = {
    1: () => {
      const m = 18, B = base({ m, id: 1, nfEt: true }), yw = B.yw;
      return B.s +
        `<line x1="108" y1="${S0}" x2="120" y2="${S0 - 30}" stroke="#7d8a95" stroke-width="1.6"/><line x1="132" y1="${S0}" x2="120" y2="${S0 - 30}" stroke="#7d8a95" stroke-width="1.6"/><line x1="120" y1="${S0}" x2="120" y2="${S0 - 30}" stroke="#7d8a95" stroke-width="2.4"/>` +
        `<rect x="116" y="${S0}" width="8" height="${6 * m}" fill="#fff" stroke="#5d6670"/><rect class="sube" x="117" y="${yw}" width="6" height="${S0 + 6 * m - yw}" fill="#5cc2ff"/>` +
        pill(120, S0 - 38, 'Sondeo: agua a 2 m') + hosp(205, S0) + hospEt(205) +
        `<g class="preg"><text x="262" y="212" text-anchor="middle" font-size="60" font-weight="800" fill="#1f6fd0" opacity=".85">?</text>${pill(262, 244, '¿Cómo está el suelo aquí abajo?')}</g>` +
        `<g class="resp"><rect x="0" y="${yw}" width="400" height="${260 - yw}" fill="#6fbaff" opacity=".55"/>` +
        pill(250, 172, 'Saturado: el agua llena todos los vacíos (S = 1)', azul) + pill(250, 202, 'u = 0 en el NF y crece 9,8 kPa por metro', { c: '#1f5fa8' }) +
        pill(128, 104, 'Encima: aire y agua', { a: 'start', fs: 9.5 }) + '</g>';
    },
    2: () => {
      const m = 13.5, B = base({ m, id: 2 }), l0 = S0 + 6.2 * m, lh = .8 * m;
      let puntos = '';
      for (let z = 1.5, k = 0; z <= 12.01; z += 1.5, k++) puntos += `<circle class="pt" style="animation-delay:${(.4 + k * .35).toFixed(2)}s" cx="110" cy="${S0 + z * m}" r="3.6" fill="#ff7a1a" stroke="#b34700"/>`;
      let traza = `M222,${S0}`;
      for (let y = S0 + 3, k = 0; y <= S0 + 12 * m; y += 3, k++) { const enLente = y >= l0 && y <= l0 + lh; traza += ` L${(enLente ? 252 : 220 + 7 * Math.abs(Math.sin(k * 1.7)) + 4 * Math.abs(Math.sin(k * .45))).toFixed(1)},${y}`; }
      return B.s +
        `<rect x="0" y="${l0}" width="400" height="${lh}" fill="#f2a07b" stroke="#c0392b" stroke-dasharray="4 3"/>` + pill(262, l0 - 6, 'Capa delgada: 6,2 a 7,0 m', { a: 'start', c: '#c0392b' }) +
        `<line x1="96" y1="${S0}" x2="110" y2="${S0 - 32}" stroke="#7d8a95" stroke-width="1.6"/><line x1="124" y1="${S0}" x2="110" y2="${S0 - 32}" stroke="#7d8a95" stroke-width="1.6"/>` +
        `<rect x="105" y="${S0 - 26}" width="10" height="12" fill="#c0392b"/><line x1="110" y1="${S0 - 32}" x2="110" y2="${S0 + 12 * m}" stroke="#8d99a3" stroke-width="2.4"/>${puntos}` +
        pill(110, S0 - 44, 'SPT: golpes, 1 dato cada 1,5 m') + camion(205) + `<g class="crece">${varilla(205, 12, m)}</g>` + hosp(285, S0) + hospEt(285) +
        `<g class="preg"><text x="246" y="150" text-anchor="middle" font-size="40" font-weight="800" fill="#2f7de1">?</text>${pill(213, 214, '¿Y el cono, cómo mide?', { a: 'start' })}</g>` +
        `<g class="resp"><path class="traza" pathLength="1" d="${traza}" fill="none" stroke="#2fb45f" stroke-width="2"/>${pill(213, 214, 'Mide sin parar, casi cada 2 cm', { a: 'start', ...verde })}</g>`;
    },
    3: () => {
      const m = 8.6, yB = S0 + 12 * m, zc = 16;
      const capas = `<rect x="0" y="${yB}" width="400" height="${260 - yB}" fill="#9fb7c9"/><rect x="0" y="${yB}" width="400" height="${260 - yB}" fill="url(#fi3)"/><line x1="0" x2="400" y1="${yB}" y2="${yB}" stroke="#5c7488" stroke-width="1.2"/>`;
      const B = base({ m, id: 3, capas });
      const defs = `<defs><pattern id="fi3" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r=".7" fill="#4d6577"/></pattern></defs>`;
      let gotas = '';
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; gotas += `<circle class="gota" style="animation-delay:${(k * .1).toFixed(1)}s" cx="${(300 + Math.cos(a) * 11).toFixed(1)}" cy="${(S0 + zc * m - 3 + Math.sin(a) * 9).toFixed(1)}" r="2.2" fill="#2f86ff"/>`; }
      const flecha = (x, y, d) => `<line x1="${x}" y1="${y}" x2="${x + d * 16}" y2="${y}" stroke="#2f86ff" stroke-width="1.8"/><polygon points="${x + d * 16},${y - 3.5} ${x + d * 16},${y + 3.5} ${x + d * 22},${y}" fill="#2f86ff"/>`;
      return defs + B.s + camion(300) + `<g class="crece">${varilla(300, zc, m)}</g>` + `<rect x="296" y="${S0 + zc * m - 4}" width="8" height="3" fill="#2f7de1"/>` + hosp(150, S0) + hospEt(150) +
        pill(310, S0 + zc * m - 2, 'u₂', { a: 'start', ...azul }) +
        `<g class="preg">${pill(12, 150, 'Capa A · de 0 a 12 m', { a: 'start' })}${pill(12, 222, 'Capa B · desde 12 m', { a: 'start' })}${pill(392, 250, 'u₂ se dispara desde 12 m: ¿por qué?', { a: 'end' })}</g>` +
        `<g class="resp">${flecha(306, 130, 1)}${flecha(294, 130, -1)}${flecha(306, 160, 1)}${flecha(294, 160, -1)}${gotas}` +
        `${pill(12, 150, 'Arena: el agua sale rápido', { a: 'start', c: '#8a5a00' })}${pill(12, 222, 'Arcilla: k bajísima, el agua queda atrapada', { a: 'start', c: '#1f5fa8' })}</g>`;
    },
    4: () => {
      const m = 12;
      const capas = D.capas.filter(c => c.a < 16).map(c => `<rect x="0" y="${S0 + c.a * m}" width="400" height="${(c.b - c.a) * m}" fill="${c.color}"/><line x1="0" x2="400" y1="${S0 + c.a * m}" y2="${S0 + c.a * m}" stroke="#8c6a35" stroke-width=".6" opacity=".6"/>`).join('');
      const B = base({ m, id: 4, capas });
      let arcos = '';
      [40, 80, 120].forEach((r, i) => { arcos += `<path class="onda" style="animation-delay:${(i * .35).toFixed(2)}s" d="M${130 - r},${S0} A${r},${r} 0 0,0 ${130 + r},${S0}" fill="none" stroke="#e67e22" stroke-width="2.4" stroke-dasharray="7 4" opacity="${1 - i * .25}"/>`; });
      return B.s + `<g ${B.clip}>${arcos}</g>` +
        `<rect x="116" y="${S0 - 5}" width="28" height="5" fill="#8a5a2b"/><g class="martillo"><line x1="152" y1="${S0 - 30}" x2="138" y2="${S0 - 8}" stroke="#8a5a2b" stroke-width="2"/><rect x="146" y="${S0 - 38}" width="12" height="9" fill="#3a3f44" transform="rotate(-30 152 ${S0 - 33})"/></g>` +
        pill(110, S0 - 50, 'Golpe en la viga → onda de corte') + camion(170) + `<g class="crece">${varilla(170, 10, m)}</g>` + `<rect x="166" y="${S0 + 10 * m - 14}" width="8" height="6" fill="#ff8a1f"/>` +
        pill(180, S0 + 10 * m - 8, 'Geófono: mide cuándo llega', { a: 'start' }) + hosp(285, S0) + hospEt(285) +
        `<g class="preg"><text x="300" y="168" text-anchor="middle" font-size="40" font-weight="800" fill="#e67e22">?</text>${pill(392, 248, 'Si llega más rápido, ¿el suelo es…?', { a: 'end' })}</g>` +
        `<g class="resp">${pill(392, 226, 'Más rígido: Gmax = ρ·Vs²', { a: 'end', ...verde })}${pill(392, 249, 'Aquí Vs30 = 156 m/s: suelo blando, perfil E', { a: 'end' })}</g>`;
    },
    5: () => {
      const m = 14, B = base({ m, id: 5, nfEt: true }), l0 = S0 + 6.2 * m, lh = .8 * m;
      const defs = `<defs><pattern id="su5" width="10" height="8" patternUnits="userSpaceOnUse"><rect width="10" height="8" fill="#f6c9ad"/><circle cx="3" cy="3" r="2.4" fill="#e8a57f" stroke="#b0603a" stroke-width=".5"/><circle cx="8" cy="6.5" r="2" fill="#e8a57f" stroke="#b0603a" stroke-width=".5"/></pattern></defs>`;
      let sismo = '';
      for (const x of [120, 220, 320]) sismo += `<g class="sismo" style="animation-delay:${(x / 400).toFixed(2)}s"><polyline points="${x},256 ${x - 5},249 ${x + 5},242 ${x - 5},235 ${x + 5},228 ${x},222" fill="none" stroke="#e5383b" stroke-width="2"/><polygon points="${x - 5},223 ${x + 5},223 ${x},214" fill="#e5383b"/></g>`;
      let ola = `M0,${l0 + lh / 2}`;
      for (let x = 10; x <= 400; x += 10) ola += ` Q${x - 5},${l0 + lh / 2 + (x / 10 % 2 ? -3 : 3)} ${x},${l0 + lh / 2}`;
      const cx = 165 + 41.6;
      return defs + B.s + `<rect x="0" y="${l0}" width="400" height="${lh}" fill="url(#su5)" stroke="#c0392b" stroke-dasharray="4 3"/>` +
        pill(12, l0 - 6, 'Lente de arena suelta · 6,2 a 7,0 m', { a: 'start', c: '#c0392b' }) + sismo + pill(12, 246, 'Sismo', { a: 'start', ...rojo }) +
        `<g class="preg"><g class="tiembla">${hosp(165, S0)}</g>${hospEt(165)}<text x="330" y="${l0 + lh - 1}" text-anchor="middle" font-size="30" font-weight="800" fill="#c0392b">?</text>${pill(392, 205, '¿Qué le pasa al lente en un sismo?', { a: 'end' })}</g>` +
        `<g class="resp"><rect class="licua" x="0" y="${l0}" width="400" height="${lh}" fill="#5cc2ff" opacity=".75"/><path d="${ola}" fill="none" stroke="#fff" stroke-width="1.4"/>` +
        `<g class="inclina" style="transform-origin:${cx}px ${S0}px"><g transform="translate(0,6) rotate(-5 ${cx} ${S0})">${hosp(165, S0)}</g></g>${pill(cx, 13, 'El hospital se inclina y se hunde', rojo)}` +
        `<polygon points="104,${S0} 118,${S0} 111,${S0 - 7}" fill="#d9b46a" stroke="#a07d3a"/><polygon points="300,${S0} 314,${S0} 307,${S0 - 7}" fill="#d9b46a" stroke="#a07d3a"/>` +
        `${pill(392, 205, 'Se licúa: u sube y σ′ = σ − u → 0', { a: 'end', ...rojo })}</g>`;
    }
  };
  return {
    existe: n => !!Q[n],
    mostrar(n) {
      const e = $('#esquema');
      if (!Q[n]) { ver(e, false); return false; }
      const p = D.preguntas.find(x => x.id === n), c = $('.ctx', e);
      c.innerHTML = '';
      if (p && p.contexto) for (const [et, k] of [['En campo:', 'campo'], ['En el SCPTu:', 'scptu']]) {
        const d = document.createElement('p'), b = document.createElement('b');
        b.textContent = et + ' '; d.append(b, document.createTextNode(p.contexto[k])); c.appendChild(d);
      }
      $('.svg', e).innerHTML = `<svg viewBox="0 0 400 260" role="img" aria-label="Esquema de la pregunta ${n}">${Q[n]()}</svg>`;
      e.classList.remove('resuelto'); e.classList.toggle('peq', n === 3); ver(e);
      return true;
    },
    resolver() { $('#esquema').classList.add('resuelto'); },
    ocultar() { ver('#esquema', false); }
  };
})();

// ------------------------------------------------------------------ botones de avance, tarjetas, insignias
const Avance = {
  saltar() { const a = $('#avance'); a.innerHTML = '<button class="btn sec" type="button">Saltar →</button>'; a.firstChild.onclick = () => Voz.saltar(); ver(a); },
  ocultar() { ver('#avance', false); }
};
async function esperarAvance(t, txt) {
  const a = $('#avance');
  a.innerHTML = '';
  const b = document.createElement('button');
  b.className = 'btn'; b.type = 'button'; b.textContent = txt;
  a.appendChild(b); ver(a);
  b.focus({ preventScroll: true });
  await espera(fin => { estado.avanzar = () => { estado.avanzar = null; ver(a, false); fin(); }; b.onclick = estado.avanzar; });
  chk(t);
}
function chip(n, titulo) {
  const c = $('#chipP');
  if (!n) { ver(c, false); return; }
  $('.n', c).textContent = n; $('b', c).textContent = titulo;
  ver(c);
}
function titulo3d(txt, peq) { const e = $('#titulo3d'); e.textContent = txt; if (peq) { const s = document.createElement('small'); s.textContent = peq; e.appendChild(s); } ver(e); }
function limpiar3D() { for (const s of ['#titulo3d', '#registro', '#medidor', '#tarjetaVs', '#pista']) ver(s, false); Registro.modo = null; }
function limpiarTodo() {
  for (const s of ['#escena', '#esquema', '#analisis', '#votacion', '#porque', '#chipP', '#avance', '#video', '#final', '#inicio', '#sub']) ver(s, false);
  if (estado.cerrarVoto) estado.cerrarVoto();
  limpiar3D(); Video.parar(); estado.voto = null; estado.avanzar = null; estado.saltarVideo = null;
}

// ------------------------------------------------------------------ votación (opciones tipo plataforma de streaming)
function mostrarOpciones(enunciado, opciones) {
  const v = $('#votacion'), en = $('.enun', v);
  // efecto de entrada: las palabras del enunciado saltan una a una y las opciones caen como fichas que encajan
  en.innerHTML = '';
  const palabras = enunciado.split(/\s+/);
  palabras.forEach((w, k) => { const sp = document.createElement('span'); sp.className = 'w'; sp.style.setProperty('--k', k); sp.textContent = w; en.append(sp, ' '); });
  const d = Math.min(1.5, .25 + palabras.length * .045);
  v.style.setProperty('--d', d.toFixed(2) + 's');
  const ops = $('.ops', v);
  ops.style.setProperty('--n', opciones.length);
  ops.innerHTML = '';
  opciones.forEach((o, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'op';
    const l = document.createElement('span'); l.className = 'l'; l.textContent = LETRAS[i];
    const s = document.createElement('span'); s.textContent = o.txt;
    if (o.nota) { const sm = document.createElement('small'); sm.textContent = o.nota; s.appendChild(sm); }
    b.append(l, s);
    b.style.setProperty('--k', i);
    ops.appendChild(b);
    setTimeout(() => sfx('whoosh', .16), (d + i * .2 + .25) * 1000);
  });
  v.classList.remove('entra'); void v.offsetWidth; v.classList.add('entra');
  const aviso = $('.aviso', v);
  aviso.className = 'aviso'; aviso.textContent = '';
  ver(v);
  return { ops, aviso };
}
function votar(enunciado, opciones, t, { quien = 'narrador' } = {}) {
  const { ops, aviso } = mostrarOpciones(enunciado, opciones);
  aviso.textContent = 'Voten a mano alzada · quien presenta marca la opción (teclas 1, 2, 3)';
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  return espera(fin => {
    let cerrado = false;
    const timers = [];
    const empujon = id => {
      const L = D.lineas[id];
      if (cerrado || estado.mapa || !L) return;
      aviso.className = 'aviso habla';
      aviso.textContent = `${NOMBRES[L.quien] || L.quien}: «${L.sub}»`;
      Escena.habla(L.quien, true);
      Voz.decir(id, () => Escena.habla(L.quien, false));
    };
    timers.push(setTimeout(() => empujon('espera1_' + quien), 12000));
    timers.push(setTimeout(() => empujon('espera2_' + quien), 30000));
    const cerrar = () => { cerrado = true; timers.forEach(clearTimeout); Voz.callar(); Escena.habla(quien, false); estado.voto = null; estado.cerrarVoto = null; };
    const elegir = i => { if (cerrado) return; cerrar(); fin(i); };
    [...ops.children].forEach((b, i) => { b.onclick = () => elegir(i); });
    estado.voto = { n: opciones.length, elegir };
    estado.cerrarVoto = cerrar;
  }).then(i => { chk(t); return i; });
}
function marcarOpciones(el, correcta) {
  [...$('#votacion .ops').children].forEach((b, i) => {
    b.onclick = null;
    if (correcta < 0) b.classList.add(i === el ? 'elegida' : 'apagada');
    else if (i === correcta) b.classList.add('bien');
    else if (i === el) b.classList.add('mal');
    else b.classList.add('apagada');
  });
}
function porque(p, el) {
  const bien = el === p.correcta, e = $('#porque');
  e.className = 'anim' + (bien ? '' : ' mal');
  e.innerHTML = '';
  if (el >= 0) { const b = document.createElement('b'); b.textContent = (bien ? '¡Correcto! ' : `Opción ${LETRAS[el]}: `); e.append(b, document.createTextNode(p.por_que[el])); }
  if (!bien) { const c = document.createElement('div'); if (el >= 0) c.style.marginTop = '.4cqw'; const bb = document.createElement('b'); bb.textContent = `La correcta es la ${LETRAS[p.correcta]}: `; c.append(bb, document.createTextNode(p.por_que[p.correcta])); e.appendChild(c); }
  if (p.consecuencia) {
    const c = document.createElement('div'); c.className = 'cons ' + (bien ? 'bien' : 'mal');
    const bb = document.createElement('b'); bb.textContent = `Para el hospital (${p.consecuencia.medicion}): `;
    c.append(bb, document.createTextNode(bien ? p.consecuencia.bien : p.consecuencia.mal)); e.appendChild(c);
  }
  ver(e);
}

// ------------------------------------------------------------------ video (decisión final y finales A/B)
const Video = {
  el: () => $('#video video'),
  bucle(src) { const v = this.el(); v.loop = true; v.src = src; v.muted = !Sonido.on; v.volume = .55; v.play().catch(() => {}); },
  async reproducir(src, t) {
    const v = this.el();
    v.loop = false; v.src = src; v.muted = !Sonido.on; v.volume = 1;
    const a = $('#avance'); a.innerHTML = '<button class="btn sec" type="button">Saltar video →</button>'; ver(a);
    await espera(fin => {
      const listo = () => { v.onended = null; estado.saltarVideo = null; fin(); };
      v.onended = listo; estado.saltarVideo = listo; a.firstChild.onclick = listo;
      v.play().catch(() => { v.controls = true; });
    });
    v.controls = false; v.pause(); ver(a, false);
    chk(t);
  },
  // clip corto de Blender (sin sonido ni botón): sigue solo al terminar o con →; si no carga, sigue igual
  async clip(src, t) {
    const v = this.el();
    v.loop = false; v.muted = true; v.src = src;
    ver('#video');
    await espera(fin => {
      let listo = false;
      const f = () => { if (listo) return; listo = true; clearTimeout(tm); v.onended = v.onerror = null; estado.saltarVideo = null; fin(); };
      const tm = setTimeout(f, 9000);
      v.onended = f; v.onerror = f; estado.saltarVideo = f;
      v.play().catch(f);
    });
    chk(t);
  },
  // video con sonido y letreros que aparecen en su momento (t en segundos); devuelve false si no se pudo ver
  async conMomentos(src, t, momentos = []) {
    const v = this.el(), a = $('#avance'), hechos = new Set();
    let fallo = false, saltado = false;
    v.loop = false; v.muted = !Sonido.on; v.volume = 1; v.src = src;
    ver('#video'); Musica.duck(true);
    a.innerHTML = '<button class="btn sec" type="button">Saltar video →</button>'; ver(a);
    await espera(fin => {
      let listo = false;
      const f = () => { if (listo) return; listo = true; v.onended = v.onerror = v.ontimeupdate = null; estado.saltarVideo = null; fin(); };
      v.ontimeupdate = () => momentos.forEach((m, i) => {
        if (hechos.has(i) || v.currentTime < m.t) return;
        hechos.add(i); chip(m.tit, m.sub); if (m.sfx) sfx(m.sfx, .45);
      });
      v.onended = f; v.onerror = () => { fallo = true; f(); };
      estado.saltarVideo = a.firstChild.onclick = () => { saltado = true; f(); };
      v.play().catch(() => { v.muted = true; v.play().catch(() => { fallo = true; f(); }); });
    });
    ver(a, false); v.pause(); Musica.duck(false);
    if (saltado && v.duration) { v.currentTime = Math.max(0, v.duration - .05); const m = momentos[momentos.length - 1]; if (m) chip(m.tit, m.sub); }
    chk(t);
    return !fallo;
  },
  parar() { const v = this.el(); v.pause(); v.onended = null; v.removeAttribute('src'); v.load(); }
};

// ------------------------------------------------------------------ medidores HTML
const prof = D.perfil;
const idxZ = z => Math.max(0, Math.min(prof.z.length - 1, Math.round(z * 10)));
function sigmaEn(z) { let s = 0; for (const c of D.capas) { if (z <= c.a) break; s += c.gamma * (Math.min(z, c.b) - c.a); } return s; }
const ZL = (D.capas.find(c => /lente/i.test(c.nombre)).a + D.capas.find(c => /lente/i.test(c.nombre)).b) / 2;
const Medidor = {
  fila: (et, col, f, val) => `<div class="fila"><span>${et}</span><div class="barra"><i style="width:${Math.max(0, Math.min(100, f * 100))}%;background:${col}"></i></div><span class="v">${val}</span></div>`,
  u2(z) {
    const i = idxZ(z), u0 = prof.u0[i], u2 = prof.u2[i], esc = 1.0;
    const arc = z >= 12 && z < 26;
    $('#medidor').innerHTML = `<h4>Presión del agua en el cono · z = ${fmt(z)} m</h4>`
      + this.fila('u₀', '#7fb6ff', u0 / esc, fmt(u0 * 1000, 0) + ' kPa') + this.fila('u₂', '#2f7de1', u2 / esc, fmt(u2 * 1000, 0) + ' kPa')
      + `<div style="color:${arc ? '#ff8a80' : '#9fe0b5'};margin-top:.3cqw">${arc ? 'Arcilla: el agua no escapa → u₂ ≫ u₀' : 'Arena: el agua escapa → u₂ ≈ u₀'}</div>`;
  },
  licuacion(k) {
    const s = sigmaEn(ZL), u0 = 9.81 * (ZL - D.nf), u = u0 + (s - u0) * k, sp = s - u;
    $('#medidor').innerHTML = `<h4>En el lente suelto · z = ${fmt(ZL)} m</h4>`
      + this.fila('σ', '#c9d1d9', s / 130, fmt(s, 0) + ' kPa') + this.fila('u', '#2f7de1', u / 130, fmt(u, 0) + ' kPa')
      + this.fila('σ′', '#ffcd1f', sp / 130, fmt(sp, 0) + ' kPa')
      + `<div style="margin-top:.3cqw;color:${k > .97 ? '#ff8a80' : '#cfd8e2'}">${k > .97 ? 'σ′ = σ − u = 0 → licuación' : 'σ′ = σ − u'}</div>`;
  }
};

// ------------------------------------------------------------------ registro del cono (gráfica que se dibuja mientras baja)
const Registro = {
  modo: null, ultimo: -1,
  mostrar(modo) {
    this.modo = modo; this.ultimo = -1;
    if (!modo) { ver('#registro', false); return; }
    const ley = { general: [['#1f4fa8', 'qt (MPa)'], ['#13a3c7', 'u₂ (MPa)']], spt: [['#1f4fa8', 'qt del cono (continuo)'], ['#ff6a00', 'SPT (cada 1,5 m)']],
      poros: [['#1f4fa8', 'qt (MPa)'], ['#13a3c7', 'u₂ medida'], ['#8aa', 'u₀ hidrostática']], ondas: [['#1f4fa8', 'qt (MPa)'], ['#e67e22', 'Vs (m/s)']] }[modo];
    $('#registro .ley').innerHTML = ley.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('');
    ver('#registro');
    this.dibujar(modo, 0, true);
  },
  dibujar(modo, hasta, forzar) {
    if (modo !== this.modo) return;
    if (!forzar && Math.abs(hasta - this.ultimo) < .04) return;
    this.ultimo = hasta;
    const cv = $('#registro canvas'), dpr = Math.min(devicePixelRatio || 1, 2);
    const W = cv.clientWidth * dpr, H = cv.clientHeight * dpr;
    if (!W || !H) return;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d'), fs = Math.round(11 * dpr * (W / dpr / 260));
    g.clearRect(0, 0, W, H);
    const L = 30 * dpr * (W / dpr / 260), T = 16 * dpr, B = 4 * dpr, G = 10 * dpr;
    const cw = (W - L - G) / 2, ph = H - T - B;
    const Y = z => T + ph * z / 30;
    const cols = [L, L + cw + G];
    // capas
    for (const c of D.capas) { g.fillStyle = /lente/i.test(c.nombre) ? 'rgba(242,120,90,.35)' : c.color + '66'; for (const x of cols) g.fillRect(x, Y(c.a), cw, Y(c.b) - Y(c.a)); }
    g.strokeStyle = '#2f7de1'; g.setLineDash([4 * dpr, 3 * dpr]); g.lineWidth = dpr;
    for (const x of cols) { g.beginPath(); g.moveTo(x, Y(D.nf)); g.lineTo(x + cw, Y(D.nf)); g.stroke(); }
    g.setLineDash([]);
    g.fillStyle = '#334'; g.font = `700 ${fs}px Nunito, sans-serif`; g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let z = 0; z <= 30; z += 5) g.fillText(z + ' m', L - 4 * dpr, Y(z));
    g.strokeStyle = '#99a'; for (const x of cols) g.strokeRect(x, T, cw, ph);
    const serie = (x0, max, arr, col, ancho, hastaZ, dash) => {
      g.strokeStyle = col; g.lineWidth = ancho * dpr; g.setLineDash(dash || []); g.beginPath();
      const n = idxZ(hastaZ);
      for (let i = 0; i <= n; i++) { const x = x0 + cw * Math.min(1, arr[i] / max), y = Y(prof.z[i]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke(); g.setLineDash([]);
    };
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#223';
    const titulo = (x, t) => g.fillText(t, x + cw / 2, T - 4 * dpr);
    if (modo === 'ondas') {
      titulo(cols[0], 'qt (0–20 MPa)'); titulo(cols[1], 'Vs (0–300 m/s)');
      serie(cols[0], 20, prof.qt, '#1f4fa8', 1.4, hasta);
      serie(cols[1], 300, prof.vs, '#e67e22', 2.4, hasta);
    } else {
      titulo(cols[0], 'qt (0–20 MPa)'); titulo(cols[1], 'u₂ (0–1 MPa)');
      serie(cols[0], 20, prof.qt, '#1f4fa8', 1.4, hasta);
      if (modo === 'poros') serie(cols[1], 1, prof.u0, '#8aa', 1.4, hasta, [4 * dpr, 3 * dpr]);
      serie(cols[1], 1, prof.u2, '#13a3c7', modo === 'poros' ? 2.6 : 1.4, hasta);
      if (modo === 'spt') {
        g.fillStyle = '#ff6a00';
        for (let z = 1.5; z <= hasta + 1e-6; z += 1.5) { const x = cols[0] + cw * Math.min(1, prof.qt[idxZ(z)] / 20); g.beginPath(); g.arc(x, Y(z), 4.2 * dpr, 0, 7); g.fill(); }
      }
    }
    if (hasta > 0 && hasta < 30) { g.strokeStyle = '#e5383b'; g.lineWidth = 1.5 * dpr; g.beginPath(); g.moveTo(L, Y(hasta)); g.lineTo(W, Y(hasta)); g.stroke(); }
  }
};

// ------------------------------------------------------------------ escena 3D (Three.js): bloque de suelo de juguete con el ensayo
let THREE = null, OrbitControls = null;
const VISTAS = {
  portada: { cam: [30, 4, 56], obj: [-12, -13, 0] },
  general: { cam: [44, 10, 66], obj: [4, -10, 0] },
  agua: { cam: [-12, -4, 60], obj: [-5, -14.5, 3] },
  spt: { cam: [21, 3, 31], obj: [5, -5.5, 3] },
  poros: { cam: [-15, -9, 24], obj: [1, -13.5, 4] },
  ondas: { cam: [-3, 1, 50], obj: [-2.5, -9.5, 3] },
  licuacion: { cam: [26, 6, 41], obj: [3, -2.2, 2] },
  escenario: { cam: [34, 5, 62], obj: [3, -9, 1] }
};
const E3 = {
  ok: false, vistaAct: 'general', t: 0, d: 30, descenso: false,
  init() {
    const T = THREE, canvas = $('#gl');
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    const sc = this.sc = new T.Scene();
    sc.background = new T.Color('#0c1218'); sc.fog = new T.Fog('#0c1218', 85, 170);
    const cam = this.cam = new T.PerspectiveCamera(36, 16 / 9, .1, 500);
    cam.position.set(...VISTAS.portada.cam);
    const ctl = this.ctl = new OrbitControls(cam, canvas);
    ctl.enableDamping = true; ctl.dampingFactor = .08; ctl.target.set(...VISTAS.portada.obj); ctl.minDistance = 6; ctl.maxDistance = 100;
    ctl.autoRotate = true; ctl.autoRotateSpeed = .5;
    sc.add(new T.HemisphereLight('#dbe8ff', '#3b2c1c', 1.15));
    const sol = new T.DirectionalLight('#fff0d8', 2.4);
    sol.position.set(22, 40, 30); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -32, right: 32, top: 30, bottom: -40, near: 1, far: 130 });
    sol.shadow.bias = -.0005; sc.add(sol);
    const rel = new T.DirectionalLight('#9cc4ff', .75); rel.position.set(-30, 10, 22); sc.add(rel);
    this.mundo = new T.Group(); sc.add(this.mundo);
    this.construir();
    new ResizeObserver(() => this.ajustar()).observe($('#stage'));
    this.ajustar();
    this.reloj = new T.Clock();
    this.ok = true;
    const bucle = () => { requestAnimationFrame(bucle); this.cuadro(); };
    bucle();
  },
  ajustar() { const s = $('#stage').getBoundingClientRect(); if (!s.width) return; this.r.setSize(s.width, s.height, false); this.cam.aspect = s.width / s.height; this.cam.updateProjectionMatrix(); this.W = s.width; this.H = s.height; },
  texLadrillo() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#9b9b9b'; g.fillRect(0, 0, 256, 256);
    for (let f = 0; f < 4; f++) {
      const y = f * 64, off = (f % 2) * 64;
      for (let x = -128; x < 256; x += 128) {
        const gx = x + off, gr = g.createLinearGradient(0, y, 0, y + 64);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(.8, '#efefef'); gr.addColorStop(1, '#d6d6d6');
        g.fillStyle = gr; g.fillRect(gx + 3, y + 3, 122, 58);
        g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(gx + 3, y + 3, 122, 4);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  },
  mat(color, w, h, extra = {}) { const t = this.tex.clone(); t.needsUpdate = true; t.repeat.set(w / 3.2, h / 2.2); return new THREE.MeshStandardMaterial({ color, map: t, roughness: .5, ...extra }); },
  construir() {
    const T = THREE, m = this.mundo;
    this.tex = this.texLadrillo();
    const AN = 24, FO = 10, ZF = 5;
    Object.assign(this, { AN, FO, ZF, CX: -5, CZ: ZF + .35, VX: -1.6 });
    const COL = ['#a8916f', '#e3b95a', '#f3c6a0', '#cc9c40', '#8fa4b6', '#bc8c3a'];
    this.capas = D.capas.map((c, i) => {
      const h = c.b - c.a;
      const mats = [this.mat(COL[i], FO, h), this.mat(COL[i], FO, h), this.mat(COL[i], AN, FO), this.mat(COL[i], AN, FO), this.mat(COL[i], AN, h), this.mat(COL[i], AN, h)];
      const b = new T.Mesh(new T.BoxGeometry(AN, h - .03, FO), mats);
      b.position.y = -(c.a + c.b) / 2; b.receiveShadow = true;
      m.add(b);
      return { c, mats, mesh: b };
    });
    this.lente = this.capas.find(k => /lente/i.test(k.c.nombre));
    this.arcilla = this.capas.find(k => /arcilla/i.test(k.c.nombre));
    // superficie: pasto con botones de juguete y río
    const pastoM = new T.MeshStandardMaterial({ color: '#5aa83e', roughness: .55 });
    const pasto = new T.Mesh(new T.BoxGeometry(AN, .35, 7.6), pastoM);
    pasto.position.set(0, .175, 1.2); pasto.castShadow = pasto.receiveShadow = true; m.add(pasto);
    const rio = new T.Mesh(new T.BoxGeometry(AN, .14, 2.4), new T.MeshStandardMaterial({ color: '#2f86d6', roughness: .1, metalness: .1, transparent: true, opacity: .92 }));
    rio.position.set(0, .07, -3.8); m.add(rio);
    const pos = [];
    for (let x = -11.4; x <= 11.41; x += 1.2) for (let z = -2; z <= 4.41; z += 1.2) pos.push([x, z]);
    const studs = new T.InstancedMesh(new T.CylinderGeometry(.27, .27, .2, 18), pastoM, pos.length);
    const o = this.tmp = new T.Object3D();
    pos.forEach(([x, z], i) => { o.position.set(x, .45, z); o.updateMatrix(); studs.setMatrixAt(i, o.matrix); });
    studs.castShadow = true; m.add(studs);
    // nivel freático y agua
    const nf = this.nf = new T.Mesh(new T.BoxGeometry(AN + .14, .08, FO + .14), new T.MeshStandardMaterial({ color: '#39a0ff', emissive: '#1f6fd0', emissiveIntensity: .8, transparent: true, opacity: .85 }));
    nf.position.y = -D.nf; m.add(nf);
    const hs = 30 - D.nf;
    const satG = new T.PlaneGeometry(AN, hs); satG.translate(0, -hs / 2, 0);
    this.sat = new T.Mesh(satG, new T.MeshBasicMaterial({ color: '#2a86ff', transparent: true, opacity: 0, depthWrite: false }));
    this.sat.position.set(0, -D.nf, ZF + .03); m.add(this.sat);
    const f = new T.Shape(); f.moveTo(0, 0); f.lineTo(0, -hs); f.lineTo(-6, -hs); f.lineTo(0, 0);
    this.tri = new T.Group();
    this.tri.add(new T.Mesh(new T.ShapeGeometry(f), new T.MeshBasicMaterial({ color: '#2a86ff', transparent: true, opacity: .55, side: T.DoubleSide, depthWrite: false })));
    for (let z = 6; z <= 30; z += 6) { const L = 6 * (z - D.nf) / hs; this.tri.add(new T.ArrowHelper(new T.Vector3(1, 0, 0), new T.Vector3(-L, -(z - D.nf), .05), L, 0xffffff, .55, .4)); }
    this.tri.position.set(-AN / 2 - .2, -D.nf, ZF); this.tri.visible = false; m.add(this.tri);
    // cono sísmico (piezocono) y su varilla
    const metal = new T.MeshStandardMaterial({ color: '#b9c2c9', metalness: .75, roughness: .3 });
    this.vara = new T.Mesh(new T.CylinderGeometry(.13, .13, 1, 16), metal); this.vara.castShadow = true; m.add(this.vara);
    this.punta = new T.Group(); m.add(this.punta);
    const cono = new T.Mesh(new T.ConeGeometry(.21, .55, 24), metal); cono.rotation.x = Math.PI; cono.position.y = .275; this.punta.add(cono);
    const filtro = new T.Mesh(new T.CylinderGeometry(.215, .215, .1, 24), new T.MeshStandardMaterial({ color: '#2f7de1', emissive: '#2f7de1', emissiveIntensity: .6 })); filtro.position.y = .6; this.punta.add(filtro);
    const manga = new T.Mesh(new T.CylinderGeometry(.2, .2, .9, 24), new T.MeshStandardMaterial({ color: '#7d8a95', metalness: .6, roughness: .35 })); manga.position.y = 1.15; this.punta.add(manga);
    this.geof = new T.Mesh(new T.CylinderGeometry(.205, .205, .3, 24), new T.MeshStandardMaterial({ color: '#ff8a1f', emissive: '#ff8a1f', emissiveIntensity: .4 })); this.geof.position.y = 1.9; this.punta.add(this.geof);
    m.add(this.hacerCamion());
    this.spt = this.hacerSPT(); m.add(this.spt);
    this.hosp = this.hacerHospital(); m.add(this.hosp);
    // columnas de grava bajo el hospital (se ven en el corte) y grietas en la fachada
    this.columnas = new T.Group(); m.add(this.columnas);
    const grava = new T.MeshStandardMaterial({ color: '#a7adb3', roughness: .95 });
    for (const x of [3.4, 5.3, 7.2, 9.1, 11.0]) {
      const g = new T.CylinderGeometry(.34, .34, 7.8, 18); g.translate(0, -3.9, 0);
      const c = new T.Mesh(g, grava); c.position.set(x, .3, this.ZF + .02); c.scale.y = .001; this.columnas.add(c);
    }
    this.columnas.visible = false;
    this.grietas = new T.Group(); this.hosp.add(this.grietas);
    const negro = new T.MeshBasicMaterial({ color: '#1b1b1b' });
    for (const [x, y, r, l] of [[-2.6, 2.2, .7, 1.6], [-2.1, 1.3, -.5, 1.1], [1.8, 4.6, .6, 1.8], [2.4, 3.7, -.8, 1.0], [-.6, 5.9, .4, 1.3]]) {
      const k = new T.Mesh(new T.BoxGeometry(.07, l, .02), negro); k.position.set(x, y, 2.13); k.rotation.z = r; this.grietas.add(k);
    }
    this.grietas.visible = false;
    // viga y martillo para la onda de corte
    const madera = new T.MeshStandardMaterial({ color: '#8a5a2b', roughness: .7 });
    const viga = new T.Mesh(new T.BoxGeometry(2.4, .32, .8), madera); viga.position.set(this.VX, .51, ZF - .5); viga.castShadow = true; m.add(viga);
    this.martillo = new T.Group(); this.martillo.position.set(this.VX + 1.9, .85, ZF - .5); m.add(this.martillo);
    const mango = new T.Mesh(new T.CylinderGeometry(.06, .06, 1.8, 10), madera); mango.rotation.z = Math.PI / 2; mango.position.x = -.9; this.martillo.add(mango);
    const cab = new T.Mesh(new T.BoxGeometry(.45, .45, .45), new T.MeshStandardMaterial({ color: '#3a3f44', metalness: .5, roughness: .4 })); cab.position.x = -1.8; cab.castShadow = true; this.martillo.add(cab);
    this.ondas = [0, 1, 2].map(() => {
      const a = new T.Mesh(new T.RingGeometry(.955, 1, 96, 1, Math.PI, Math.PI), new T.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false }));
      a.position.set(this.VX, .35, ZF + .5); m.add(a); return a;
    });
    // barras de Vs (al lado izquierdo del bloque)
    this.barras = new T.Group(); m.add(this.barras);
    for (const c of D.capas) {
      const b = new T.Mesh(new T.BoxGeometry(1, (c.b - c.a) - .14, .7), new T.MeshStandardMaterial({ color: c.vs >= 200 ? '#f39c12' : '#f7cf86', roughness: .4 }));
      b.userData.L = c.vs / 280 * 5; b.position.set(-AN / 2 - .3, -(c.a + c.b) / 2, ZF - .4); b.scale.x = .001; this.barras.add(b);
    }
    this.barras.visible = false;
    // gotas de agua (presión de poros y licuación)
    this.gotasMat = new T.MeshStandardMaterial({ color: '#5cc2ff', emissive: '#1f7fe0', emissiveIntensity: .9, transparent: true, opacity: .9 });
    this.gotas = new T.InstancedMesh(new T.SphereGeometry(.09, 10, 8), this.gotasMat, 160);
    this.gotas.visible = false; m.add(this.gotas);
    this.sem = Array.from({ length: 160 }, () => ({ a: Math.random() * Math.PI * 2, r: Math.random(), f: Math.random(), x: Math.random() * 2 - 1 }));
    // volcanes de arena
    this.volcanes = new T.Group(); m.add(this.volcanes);
    for (const [x, z] of [[-1, 3.6], [1.4, 1.6], [5.5, 3.9], [10.2, 4.1]]) { const v = new T.Mesh(new T.ConeGeometry(.6, .5, 16), new T.MeshStandardMaterial({ color: '#d9b46a', roughness: .8 })); v.position.set(x, .6, z); v.scale.setScalar(.001); this.volcanes.add(v); }
    this.etiquetas();
    this.ponerCono(30);
  },
  hacerCamion() {
    const T = THREE, g = new T.Group();
    const am = new T.MeshStandardMaterial({ color: '#f5c400', roughness: .4 }), gr = new T.MeshStandardMaterial({ color: '#e9ecef', roughness: .5 });
    const ne = new T.MeshStandardMaterial({ color: '#222', roughness: .7 }), vi = new T.MeshStandardMaterial({ color: '#24435e', roughness: .2, metalness: .3 });
    const add = (geo, mat, x, y, z) => { const k = new T.Mesh(geo, mat); k.position.set(x, y, z); k.castShadow = k.receiveShadow = true; g.add(k); return k; };
    add(new T.BoxGeometry(6, .6, 2.6), am, 0, .95, 0);
    add(new T.BoxGeometry(1.8, 1.7, 2.5), am, -2.3, 2.1, 0);
    add(new T.BoxGeometry(.06, .8, 2.1), vi, -3.22, 2.4, 0);
    add(new T.BoxGeometry(3.6, 1.8, 2.5), gr, .9, 2.15, 0);
    for (const x of [-2.2, 1.9]) for (const z of [-1.3, 1.3]) add(new T.CylinderGeometry(.55, .55, .45, 20), ne, x, .6, z).rotation.x = Math.PI / 2;
    for (let x = -.6; x <= 2.41; x += .6) for (const z of [-.6, 0, .6]) add(new T.CylinderGeometry(.2, .2, .15, 14), gr, x, 3.12, z);
    add(new T.BoxGeometry(.4, 6, .4), am, 1.2, 3.3, 1.75);
    add(new T.BoxGeometry(1.2, .35, 1.0), am, 1.2, 6.2, 2.05);
    g.position.set(this.CX - 1.2, .35, 3.2);
    return g;
  },
  // hospital de 6 pisos (de bloques) sobre el lote, a la derecha del sondeo
  hacerHospital() {
    const T = THREE, g = new T.Group(), W = 8, P = 4.2, HP = 1.15, H = 6 * HP, Y0 = .3;
    const add = (geo, mat, x, y, z) => { const k = new T.Mesh(geo, mat); k.position.set(x, y, z); k.castShadow = k.receiveShadow = true; g.add(k); return k; };
    add(new T.BoxGeometry(W + .6, Y0, P + .6), new T.MeshStandardMaterial({ color: '#9aa5b1', roughness: .6 }), 0, Y0 / 2, 0);
    const bl = '#eef1f4';
    add(new T.BoxGeometry(W, H, P), [this.mat(bl, P, H), this.mat(bl, P, H), this.mat(bl, W, P), this.mat(bl, W, P), this.mat(bl, W, H), this.mat(bl, W, H)], 0, Y0 + H / 2, 0);
    const losa = new T.MeshStandardMaterial({ color: '#c9d1d9', roughness: .5 });
    for (let k = 1; k <= 6; k++) add(new T.BoxGeometry(W + .14, .1, P + .14), losa, 0, Y0 + k * HP, 0);
    const vid = new T.MeshStandardMaterial({ color: '#3f86c6', emissive: '#16446e', emissiveIntensity: .35, metalness: .3, roughness: .2 });
    const ventanas = [];
    for (let k = 0; k < 6; k++) {
      const y = Y0 + k * HP + .62;
      for (const x of [-3, -1.5, 0, 1.5, 3]) { if (!(k === 0 && x === 0)) ventanas.push([x, y, P / 2 + .03, 0]); ventanas.push([x, y, -P / 2 - .03, 0]); }
      for (const z of [-1.2, 0, 1.2]) { ventanas.push([W / 2 + .03, y, z, Math.PI / 2]); ventanas.push([-W / 2 - .03, y, z, Math.PI / 2]); }
    }
    const vi = new T.InstancedMesh(new T.BoxGeometry(.85, .5, .06), vid, ventanas.length), o = new T.Object3D();
    ventanas.forEach(([x, y, z, r], i) => { o.position.set(x, y, z); o.rotation.set(0, r, 0); o.updateMatrix(); vi.setMatrixAt(i, o.matrix); });
    g.add(vi);
    add(new T.BoxGeometry(1.2, .85, .06), new T.MeshStandardMaterial({ color: '#25313d', metalness: .4, roughness: .2 }), 0, Y0 + .43, P / 2 + .04);
    const rojo = new T.MeshStandardMaterial({ color: '#d63a32', roughness: .4 });
    add(new T.BoxGeometry(2.4, .14, 1.1), rojo, 0, Y0 + 1.0, P / 2 + .55);
    // letrero con la cruz y helipuerto en la terraza
    const blanco = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .4 });
    add(new T.BoxGeometry(1.5, 1.5, .16), blanco, -2.4, Y0 + H + .85, P / 2 - .3);
    add(new T.BoxGeometry(1.0, .3, .2), rojo, -2.4, Y0 + H + .85, P / 2 - .27);
    add(new T.BoxGeometry(.3, 1.0, .2), rojo, -2.4, Y0 + H + .85, P / 2 - .27);
    add(new T.CylinderGeometry(1.35, 1.35, .08, 32), new T.MeshStandardMaterial({ color: '#3a3f44', roughness: .6 }), 1.6, Y0 + H + .09, -.1);
    for (const x of [1.25, 1.95]) add(new T.BoxGeometry(.16, .03, 1.0), blanco, x, Y0 + H + .14, -.1);
    add(new T.BoxGeometry(.6, .03, .16), blanco, 1.6, Y0 + H + .14, -.1);
    g.position.set(7.2, .35, .2);
    this.hospY = g.position.y;
    return g;
  },
  hacerSPT() {
    const T = THREE, g = new T.Group(), met = new T.MeshStandardMaterial({ color: '#8d99a3', metalness: .6, roughness: .35 });
    const X = 2.2, Z = this.ZF + .35, apex = new T.Vector3(X, 5.4, Z - .6);
    for (const [x, z] of [[X - 1.3, 3.4], [X + 1.3, 3.4], [X, Z - .1]]) {
      const base = new T.Vector3(x, .35, z), leg = new T.Mesh(new T.CylinderGeometry(.08, .08, base.distanceTo(apex), 10), met);
      leg.position.copy(base).add(apex).multiplyScalar(.5); leg.lookAt(apex); leg.rotateX(Math.PI / 2); leg.castShadow = true; g.add(leg);
    }
    this.sptRod = new T.Mesh(new T.CylinderGeometry(.1, .1, 1, 12), met); g.add(this.sptRod);
    const mart = new T.Mesh(new T.CylinderGeometry(.28, .28, .7, 16), new T.MeshStandardMaterial({ color: '#c0392b', roughness: .4 })); mart.position.set(X, 2.6, Z); g.add(mart);
    this.sptPuntos = [];
    for (let z = 1.5; z <= 28.6; z += 1.5) { const p = new T.Mesh(new T.SphereGeometry(.3, 18, 14), new T.MeshStandardMaterial({ color: '#ff7a1a', emissive: '#ff5a00', emissiveIntensity: .5 })); p.position.set(X, -z, Z); p.visible = false; g.add(p); this.sptPuntos.push({ z, p }); }
    Object.assign(this, { SX: X, SZ: Z });
    g.visible = false;
    return g;
  },
  ponerCono(d) { this.d = d; const top = 6.0, bot = -d + 1.95; this.vara.scale.y = top - bot; this.vara.position.set(this.CX, (top + bot) / 2, this.CZ); this.punta.position.set(this.CX, -d, this.CZ); },
  ponerSPT(d) { const top = 2.3, bot = -d; this.sptRod.scale.y = Math.max(.01, top - bot); this.sptRod.position.set(this.SX, (top + bot) / 2, this.SZ); for (const k of this.sptPuntos) k.p.visible = k.z <= d + .01; },
  lenteBrillo(k) { for (const m of this.lente.mats) { m.emissive.set('#ff3b1f'); m.emissiveIntensity = k * .9; } },
  etiquetas() {
    const cont = $('#etiquetas'), V3 = THREE.Vector3;
    this.ets = [];
    const et = (txt, p, vistas, clase = '') => { const e = document.createElement('div'); e.className = 'et ' + clase; e.textContent = txt; cont.appendChild(e); const o = { e, pos: new V3(...p), vistas }; this.ets.push(o); return o; };
    for (const c of D.capas) et(c.nombre, [6.6, -(c.a + c.b) / 2, this.ZF + .05], null, /lente/i.test(c.nombre) ? 'lenteEt' : '').capa = c;
    for (let z = 0; z <= 30; z += 5) et(z + ' m', [12.5, -z, this.ZF], null, 'prof izq');
    et('NF · 2 m', [-11.7, -D.nf + .6, this.ZF + .05], null, 'agua izq');
    et('u = 0 en el nivel freático', [-11.7, -D.nf - 1.1, this.ZF + .05], ['agua'], 'agua izq');
    et('u = ρw·g·z: crece 9,8 kPa por metro', [-15.4, -17, this.ZF], ['agua'], 'der');
    et('u ≈ 275 kPa a 30 m', [-18.4, -30, this.ZF], ['agua'], 'agua der');
    et('Saturado: S = 1', [-3, -9, this.ZF + .1], ['agua'], 'agua');
    et('Encima: aire y agua (S < 1)', [-3.2, -1, this.ZF + .1], ['agua']);
    et('Cono: registro continuo', [this.CX, 7.3, this.CZ], ['spt', 'general'], 'amarilla');
    et('SPT: 1 dato cada 1,5 m', [2.2, 6.4, this.ZF], ['spt'], 'alerta');
    this.etU2 = et('u₂', [0, 0, 0], ['poros'], 'agua'); this.etU2.sigue = [.75, .6, 0];
    this.etGeo = et('Geófono', [0, 0, 0], ['ondas'], 'amarilla'); this.etGeo.sigue = [.85, 1.9, 0];
    et('Viga + martillo', [this.VX, 1.9, this.ZF - .5], ['ondas']);
    this.etLlego = et('', [0, 0, 0], ['ondas'], 'ok'); this.etLlego.sigue = [-1.9, 1.2, 0];
    this.etVs = D.capas.map(c => et(c.vs + ' m/s', [-12.4 - c.vs / 280 * 5, -(c.a + c.b) / 2, this.ZF - .4], ['ondas'], 'der'));
    this.etHosp = et('Hospital proyectado · 6 pisos', [7.2, 9.6, .2], ['general', 'spt', 'licuacion'], 'amarilla');
    et('Hospital · 6 pisos', [7.2, 3.2, 2.5], ['agua', 'poros', 'ondas']);
    this.etInc = et('Sin mejorar el suelo, el hospital se inclina', [7.2, 5, 2.6], ['licuacion'], 'alerta');
    this.etLic = et('¡Lente licuado! σ′ → 0', [-2, -6.6, this.ZF + .1], ['licuacion'], 'alerta');
    this.etVol = et('Volcanes de arena', [3.5, 1.8, 2.4], ['licuacion', 'escenario']);
    this.etCol = et('Columnas de grava: el lente ya no se licúa', [7.2, -9.4, this.ZF + .1], ['escenario'], 'ok');
    this.etLicE = et('', [-2.2, -6.6, this.ZF + .1], ['escenario'], 'alerta');
    this.etAmp = et('', [7.2, 10.6, .2], ['escenario'], 'alerta');
    this.etCons = et('', [-2.2, -19, this.ZF + .1], ['escenario'], 'alerta');
    this.etOk = et('¡El hospital sigue en pie!', [7.2, 10.6, .2], ['escenario'], 'ok');
  },
  actualizarEtiquetas() {
    const v = this.v || (this.v = new THREE.Vector3()), W = this.W, H = this.H;
    for (const o of this.ets) {
      let vis = !o.oculta && (o.vistas ? o.vistas.includes(this.vistaAct) : true);
      if (vis) {
        if (o.sigue) v.set(this.punta.position.x + o.sigue[0], this.punta.position.y + o.sigue[1], this.punta.position.z + o.sigue[2]); else v.copy(o.pos);
        this.mundo.localToWorld(v); v.project(this.cam);
        if (v.z > 1 || Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.02) vis = false;
        else { o.e.style.left = ((v.x + 1) / 2 * W).toFixed(1) + 'px'; o.e.style.top = ((1 - v.y) / 2 * H).toFixed(1) + 'px'; }
      }
      o.e.style.opacity = vis ? 1 : 0;
    }
  },
  // tiempo de viaje de la onda de corte (en ms reales) y su versión en cámara lenta
  tReal(z) { let s = 0; for (const c of D.capas) { if (z <= c.a) break; s += (Math.min(z, c.b) - c.a) / c.vs; } return s * 1000; },
  profEn(tv) { let z = 0, t = 0; for (const c of D.capas) { const dt = (c.b - c.a) / (c.vs / 30); if (t + dt >= tv) return z + (tv - t) * (c.vs / 30); t += dt; z = c.b; } return 30; },
  vista(nombre, { descenso = false } = {}) {
    this.vistaAct = nombre; this.t = 0; this.descenso = descenso;
    const V = VISTAS[nombre], T = THREE;
    this.vuelo = { p0: this.cam.position.clone(), o0: this.ctl.target.clone(), p1: new T.Vector3(...V.cam), o1: new T.Vector3(...V.obj), k: 0 };
    this.ctl.enabled = false; this.ctl.autoRotate = false;
    this.tri.visible = nombre === 'agua'; this.tri.scale.x = .001; this.sat.material.opacity = 0;
    this.spt.visible = nombre === 'spt';
    this.gotas.visible = nombre === 'poros' || nombre === 'licuacion' || nombre === 'escenario';
    this.columnas.visible = nombre === 'escenario' && !!(this.esc && this.esc.mejora); this.columnas.children.forEach(c => { c.scale.y = .001; });
    this.grietas.visible = false;
    for (const m of this.arcilla.mats) { m.emissive.set('#000000'); m.emissiveIntensity = 0; }
    for (const o of [this.etCol, this.etLicE, this.etAmp, this.etCons, this.etOk]) o.oculta = true;
    this.barras.visible = nombre === 'ondas'; this.barras.children.forEach(b => { b.scale.x = .001; });
    this.volcanes.children.forEach(v => v.scale.setScalar(.001));
    this.ondas.forEach(o => { o.material.opacity = 0; });
    this.mundo.position.set(0, 0, 0); this.lenteBrillo(0);
    this.hosp.rotation.set(0, 0, 0); this.hosp.position.y = this.hospY; this.etInc.oculta = true; this.etHosp.oculta = false;
    this.etLlego.oculta = true; this.etLic.oculta = true; this.etVol.oculta = true; this.etVs.forEach(o => { o.oculta = true; });
    this.llego = false; this.golpe = -1; this.sismo = false; this.vsCard = false;
    for (const o of this.ets) if (o.capa) o.e.classList.toggle('alerta', /lente/i.test(o.capa.nombre) && (nombre === 'spt' || nombre === 'licuacion'));
    this.ponerCono({ general: descenso ? 0 : 30, agua: 30, spt: 0, poros: 8, ondas: 15, licuacion: 30 }[nombre]);
    if (nombre === 'spt') this.ponerSPT(0);
  },
  cuadro() {
    const dt = Math.min(.05, this.reloj.getDelta()); this.t += dt;
    const t = this.t, V = this.vistaAct;
    if (this.vuelo) {
      const v = this.vuelo; v.k = Math.min(1, v.k + dt / 1.8);
      const e = v.k < .5 ? 4 * v.k ** 3 : 1 - (-2 * v.k + 2) ** 3 / 2;
      this.cam.position.lerpVectors(v.p0, v.p1, e); this.ctl.target.lerpVectors(v.o0, v.o1, e);
      if (v.k >= 1) { this.vuelo = null; this.ctl.enabled = true; this.ctl.autoRotate = V === 'general' && !this.descenso; }
    }
    if (V === 'general' && this.descenso) { const d = Math.min(30, Math.max(0, t - 1.5) * 2.6); this.ponerCono(d); Registro.dibujar('general', d); }
    if (V === 'agua') {
      const k = Math.min(1, Math.max(0, (t - 1) / 3));
      this.sat.material.opacity = .3 * k; this.sat.scale.y = Math.max(.001, k);
      this.tri.scale.x = Math.min(1, Math.max(.001, (t - 3) / 1.5));
      this.nf.material.emissiveIntensity = .8 + .6 * Math.sin(t * 4);
    }
    if (V === 'spt') {
      const d = Math.min(12, Math.max(0, (t - 1.5) * 1.2));
      this.ponerCono(d); this.ponerSPT(d); Registro.dibujar('spt', d);
      this.lenteBrillo(d > 7 ? .5 + .5 * Math.sin(t * 5) : 0);
    }
    if (V === 'poros') {
      const d = Math.min(16, 8 + Math.max(0, t - 1.2) * .8);
      this.ponerCono(d); Registro.dibujar('poros', d); Medidor.u2(d); this.gotasPoros(d, t);
    }
    if (V === 'ondas') this.animOndas(t);
    if (V === 'licuacion') this.animLicuacion(t);
    if (V === 'escenario') this.animEscenario(t);
    this.ctl.update();
    this.r.render(this.sc, this.cam);
    this.actualizarEtiquetas();
  },
  gotasPoros(d, t) {
    const arc = d >= 12 && d < 26, o = this.tmp, p = this.punta.position;
    this.gotasMat.emissiveIntensity = arc ? 1.5 : .6;
    this.sem.forEach((s, i) => {
      let r, sc;
      if (arc) { r = .32 + .6 * s.r + .07 * Math.sin(t * 6 + i); sc = 1.3; } else { const f = (s.f + t * .55) % 1; r = .35 + 3.4 * f; sc = 1 - f; }
      o.position.set(p.x + Math.cos(s.a) * r, p.y + .6 + Math.sin(s.a) * r * .9, p.z + .18 + s.x * .15);
      o.scale.setScalar(Math.max(.001, sc)); o.updateMatrix(); this.gotas.setMatrixAt(i, o.matrix);
    });
    this.gotas.instanceMatrix.needsUpdate = true;
  },
  animOndas(t) {
    const per = 4.4, k = t % per, ciclo = Math.floor(t / per);
    this.martillo.rotation.z = k < .6 ? -.95 * (k / .6) : k < .75 ? -.95 + 1.0 * ((k - .6) / .15) : .05 * Math.max(0, 1 - (k - .75) / .5);
    if (k >= .75 && this.golpe !== ciclo) { this.golpe = ciclo; sfx('martillo_viga', .45); }
    const te = Math.max(0, k - .75);
    this.ondas.forEach((o, i) => {
      const z = this.profEn(Math.max(0, te - i * .12)), r = Math.max(.01, z);
      o.scale.set(r, r, 1);
      o.material.opacity = te > 0 && z < 30 ? .9 * (1 - i * .3) * (1 - Math.min(1, Math.max(0, (te - 3.1) / .5))) : 0;
    });
    const llego = this.profEn(te) >= this.d;
    if (llego && !this.llego) { this.llego = true; this.etLlego.e.textContent = '¡Llegó la onda! t ≈ ' + Math.round(this.tReal(this.d)) + ' ms'; this.etLlego.oculta = false; }
    this.geof.material.emissiveIntensity = llego && te < 3.4 ? 1.6 + .4 * Math.sin(t * 20) : .4;
    const gb = Math.min(1, Math.max(0, (t - 4.6) / 2));
    this.barras.children.forEach(b => { const L = Math.max(.001, gb * b.userData.L); b.scale.x = L; b.position.x = -this.AN / 2 - .2 - L / 2; });
    if (gb > .95) this.etVs.forEach(o => { o.oculta = false; });
    if (t > 8 && !this.vsCard) { this.vsCard = true; const c = $('#tarjetaVs'); c.textContent = `Vs30 = ${fmt(D.vs30, 0)} m/s → perfil E (NSR-10)`; ver(c); }
    Registro.dibujar('ondas', this.d);
  },
  // el sismo de diseño con las consecuencias de lo que el análisis no vio (F = {lic, cons, amp, mejora, licP})
  escenario(F) {
    this.esc = F;
    this.etLicE.e.textContent = `${F.licP.join(', ')} mal: el lente se licúa y el hospital se inclina`;
    this.etAmp.e.textContent = 'P4 mal: la sacudida supera la de diseño y la estructura se agrieta';
    this.etCons.e.textContent = 'P3 mal: años después, la arcilla blanda se consolida y el hospital se asienta';
  },
  animEscenario(t) {
    const F = this.esc || {}, cl = v => Math.min(1, Math.max(0, v)), o = this.tmp;
    if (F.mejora) {
      const kc = cl((t - .8) / 1.8);
      this.columnas.children.forEach((c, i) => { c.scale.y = Math.max(.001, cl(kc * 1.4 - i * .1)); });
      this.etCol.oculta = kc < .95;
    }
    const t0 = 3.2, t1 = 10.5, en = t > t0 && t < t1;
    const env = en ? cl((t - t0) / .6) * (t > t1 - 2.5 ? cl((t1 - t) / 2.5) : 1) : 0;
    const a = (F.amp ? .55 : .28) * env;
    this.mundo.position.set(a * Math.sin(t * 37), a * .35 * Math.sin(t * 23 + 1), 0);
    if (!this.sismo && t > t0) { this.sismo = true; sfx('sismo', .55); }
    const k = F.lic ? cl((t - t0 - .8) / 4.5) : 0, kv = cl((k - .6) / .4);
    this.lenteBrillo(F.lic ? k * (.75 + .25 * Math.sin(t * 8)) : 0);
    const zl = D.capas.find(c => /lente/i.test(c.nombre)).a;
    this.gotasMat.emissiveIntensity = 1.1;
    this.sem.forEach((s, i) => {
      const f = (s.f + t * .32) % 1, vis = F.lic && k > .25;
      o.position.set(s.x * 10.5, -zl + (zl + .5) * f, this.ZF + .25);
      o.scale.setScalar(vis ? Math.max(.001, 1.2 * (1 - f * .4)) : .001); o.updateMatrix(); this.gotas.setMatrixAt(i, o.matrix);
    });
    this.gotas.instanceMatrix.needsUpdate = true;
    this.volcanes.children.forEach((v, i) => v.scale.setScalar(Math.max(.001, kv * (1 + .15 * Math.sin(t * 9 + i)))));
    this.etVol.oculta = kv < .5;
    let rot = 0, y = this.hospY;
    if (F.lic) { rot += -.075 * kv; y -= .45 * kv; }
    if (F.amp) rot += .045 * Math.sin(t * 7) * env;
    this.grietas.visible = !!F.amp && t > t0 + 2.5;
    const kc2 = F.cons ? cl((t - t1 - .6) / 3.5) : 0;
    if (F.cons) {
      for (const m of this.arcilla.mats) { m.emissive.set('#3a7bd5'); m.emissiveIntensity = kc2 * (.45 + .2 * Math.sin(t * 4)); }
      y -= .55 * kc2; rot += -.02 * kc2;
    }
    this.hosp.rotation.z = rot; this.hosp.position.y = y;
    this.etLicE.oculta = !(F.lic && kv > .5);
    this.etAmp.oculta = !(F.amp && t > t0 + 2.5);
    this.etCons.oculta = !(F.cons && kc2 > .3);
    this.etOk.oculta = !(!F.lic && !F.amp && !F.cons && t > t1);
  },
  animLicuacion(t) {
    const amp = t > .8 && t < 9.5 ? .3 * Math.min(1, (t - .8) / .6) * (t > 6.5 ? Math.max(0, (9.5 - t) / 3) : 1) : 0;
    this.mundo.position.set(amp * Math.sin(t * 37), amp * .35 * Math.sin(t * 23 + 1), 0);
    if (!this.sismo && t > .8) { this.sismo = true; sfx('sismo', .55); }
    const k = Math.min(1, Math.max(0, (t - 1.5) / 5));
    this.lenteBrillo(k * (.75 + .25 * Math.sin(t * 8)));
    Medidor.licuacion(k);
    const o = this.tmp, zl = D.capas.find(c => /lente/i.test(c.nombre)).a;
    this.gotasMat.emissiveIntensity = 1.1;
    this.sem.forEach((s, i) => {
      const f = (s.f + t * .32) % 1, vis = k > .25;
      o.position.set(s.x * 10.5, -zl + (zl + .5) * f, this.ZF + .25);
      o.scale.setScalar(vis ? Math.max(.001, 1.2 * (1 - f * .4)) : .001); o.updateMatrix(); this.gotas.setMatrixAt(i, o.matrix);
    });
    this.gotas.instanceMatrix.needsUpdate = true;
    const kv = Math.min(1, Math.max(0, (k - .6) / .4));
    this.volcanes.children.forEach((v, i) => v.scale.setScalar(Math.max(.001, kv * (1 + .15 * Math.sin(t * 9 + i)))));
    this.etLic.oculta = k < .97; this.etVol.oculta = kv < .5;
    this.hosp.rotation.z = -.075 * kv; this.hosp.position.y = this.hospY - .45 * kv;
    this.etInc.oculta = kv < .6; this.etHosp.oculta = kv >= .6;
  }
};

// ------------------------------------------------------------------ el grafo de la historia (nodos, segmentos y ruta)
const NODOS = [{ id: 'inicio', tit: 'Inicio', sub: 'El lote junto al río' }]
  .concat(D.preguntas.map((p, i) => ({ id: 'p' + (i + 1), tit: 'Pregunta ' + (i + 1), sub: p.tema, q: i })))
  .concat([{ id: 'dec', tit: 'La reunión', sub: 'Análisis, repaso y veredicto' }, { id: 'esc', tit: 'El sismo', sub: 'Consecuencias de cada error' }]);
function registrar(nodo, opcion, bien) {
  estado.ruta.push({ nodo, opcion, bien, hora: new Date().toLocaleTimeString('es-CO') });
}
const aciertos = () => Object.values(estado.respuestas).filter(r => r.bien).length;
const revelada = i => !estado.alFinal || estado.revelados.has(i);
function pintarHud() {
  const N = D.preguntas.length, vistas = D.preguntas.filter((_, i) => revelada(i)).length;
  const n = Object.entries(estado.respuestas).filter(([k, r]) => r.bien && revelada(+k.slice(1) - 1)).length;
  $('#aciertos').textContent = vistas === N ? `Aciertos ${n}/${N}` : vistas ? `Aciertos ${n}/${vistas}` : 'Resultados al final';
  const pips = $('#pips');
  if (!pips.children.length) { for (let i = 0; i <= D.preguntas.length; i++) { const s = document.createElement('span'); if (i === D.preguntas.length) s.className = 'dec'; pips.appendChild(s); } }
  [...pips.children].forEach((s, i) => {
    const r = i < D.preguntas.length ? estado.respuestas['p' + (i + 1)] : null;
    s.classList.toggle('act', estado.idx === i);
    const rv = revelada(i);
    s.classList.toggle('hecho', !!(r && !rv)); s.classList.toggle('bien', !!(r && r.bien && rv)); s.classList.toggle('mal', !!(r && !r.bien && rv));
    if (i === D.preguntas.length) s.classList.toggle('bien', estado.decision !== null);
  });
}

// cuántas rutas hay y a qué escenario del sismo lleva cada una (se recorren todas las combinaciones de respuestas)
function conteoRutas() {
  const N = D.preguntas.length, iArc = D.preguntas.findIndex(p => p.eje === 'Arcilla'), iRig = D.preguntas.findIndex(p => p.eje === 'Rigidez');
  const esc = new Map();
  let tot = 0;
  const rec = (i, bien) => {
    if (i === N) {
      tot++;
      const k = [D.preguntas.some((p, j) => p.clave && !bien[j]) ? 'licuación' : '', bien[iArc] ? '' : 'consolidación', bien[iRig] ? '' : 'sacudida amplificada'].filter(Boolean).join(' + ') || 'sin daños';
      esc.set(k, (esc.get(k) || 0) + 1);
      return;
    }
    D.preguntas[i].opciones.forEach((_, k) => rec(i + 1, [...bien, k === D.preguntas[i].correcta]));
  };
  rec(0, []);
  return { tot, esc, sinDanos: esc.get('sin daños') || 0 };
}
const Mapa = {
  abrir() { this.dibujar(); ver('#prueba', false); ver('#mapa'); estado.mapa = true; },
  cerrar() { ver('#mapa', false); estado.mapa = false; },
  alternar() { estado.mapa ? this.cerrar() : this.abrir(); },
  dibujar() {
    const svg = $('#grafo'), NS = 'http://www.w3.org/2000/svg';
    svg.setAttribute('viewBox', '0 0 1500 520');
    svg.innerHTML = '';
    const el = (tag, at, padre = svg) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); padre.appendChild(e); return e; };
    const Y = 190, OY = 345, X = i => 80 + i * 190;
    const pos = {}; NODOS.forEach((n, i) => { pos[n.id] = [X(i), Y]; });
    const curva = (x1, y1, x2, y2, clase) => el('path', { d: `M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`, class: clase || '' });
    const lado = (x1, y1, x2, y2, clase) => el('path', { d: `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`, class: clase || '' });
    const capaL = el('g', {}), capaN = el('g', {});
    // aristas
    const visto = id => estado.visitados.has(id);
    capaL.appendChild(lado(pos.inicio[0] + 70, Y, pos.p1[0] - 70, Y, visto('p1') ? 'ruta' : ''));
    D.preguntas.forEach((p, i) => {
      const id = 'p' + (i + 1), [x] = pos[id], sig = i < D.preguntas.length - 1 ? 'p' + (i + 2) : 'dec', r = estado.respuestas[id];
      p.opciones.forEach((_, k) => {
        const ox = x + (k - 1) * 46, en = r && r.op === k;
        capaL.appendChild(curva(x, Y + 34, ox, OY - 15, en ? 'ruta' : ''));
        capaL.appendChild(curva(ox, OY + 15, pos[sig][0] - 60, Y + 34, en && visto(sig) ? 'ruta' : ''));
      });
    });
    // de la reunión se pasa al sismo: nadie elige; las consecuencias salen de cada respuesta incorrecta
    const [dx] = pos.dec, [ex] = pos.esc;
    capaL.appendChild(lado(dx + 70, Y, ex - 70, Y, visto('esc') ? 'ruta' : ''));
    const { esc: escs } = conteoRutas();
    const et = el('text', { x: ex, y: Y + 60, 'text-anchor': 'middle', class: 'umbral' }, capaN);
    et.textContent = `${escs.size} escenarios según los errores`;
    // nodos
    NODOS.forEach(n => {
      const [x, y] = pos[n.id], q = n.q;
      const salto = true;
      const g = el('g', { class: 'nodo' + (visto(n.id) ? ' visto' : '') + (estado.idx === q && q !== undefined ? ' actual' : '') + (salto ? ' salto' : ''), tabindex: salto ? 0 : -1 }, capaN);
      el('rect', { x: x - 70, y: y - 34, width: 140, height: 68, rx: 12 }, g);
      const t1 = el('text', { x, y: y - 9, 'text-anchor': 'middle', style: 'font-family:Fredoka,sans-serif;font-size:15px' }, g); t1.textContent = n.tit;
      const pal = n.sub.split(' '), lin = ['']; for (const w of pal) { if ((lin[lin.length - 1] + ' ' + w).trim().length > 20) lin.push(w); else lin[lin.length - 1] = (lin[lin.length - 1] + ' ' + w).trim(); }
      lin.slice(0, 2).forEach((l, j) => { const t = el('text', { x, y: y + 9 + j * 14, 'text-anchor': 'middle', style: 'font-size:11.5px;fill:#cfd8e2' }, g); t.textContent = l; });
      if (q !== undefined && D.preguntas[q] && D.preguntas[q].clave) { const k = el('text', { x, y: y - 44, 'text-anchor': 'middle', class: 'umbral' }, g); k.textContent = '★ clave para el final'; }
      if (salto) { const ir = () => { this.cerrar(); saltarA(n.id); }; g.addEventListener('click', ir); g.addEventListener('keydown', e => { if (e.key === 'Enter') ir(); }); }
    });
    // opciones (círculos)
    D.preguntas.forEach((p, i) => {
      const id = 'p' + (i + 1), [x] = pos[id], r = estado.respuestas[id];
      p.opciones.forEach((txt, k) => {
        const g = el('g', { class: 'op' + (revelada(i) ? (k === p.correcta && r ? ' correcta' : '') + (r && r.op === k ? ' elegida' : '') : (r && r.op === k ? ' anotada' : '')) }, capaN);
        el('circle', { cx: x + (k - 1) * 46, cy: OY, r: 15 }, g);
        const tt = el('text', { x: x + (k - 1) * 46, y: OY }, g); tt.textContent = LETRAS[k];
        const ti = el('title', {}, g); ti.textContent = txt;
      });
    });
    // ruta registrada
    const reg = el('text', { x: 20, y: 470, style: 'font-size:13px;fill:#a9b4bf' });
    reg.textContent = estado.ruta.length ? 'Ruta: ' + estado.ruta.map(r => `${r.nodo.toUpperCase()}→${LETRAS[r.opcion]}`).join('  ·  ') : 'Ruta: todavía no hay decisiones.';
    const { tot, esc, sinDanos } = conteoRutas();
    const nr = el('text', { x: 20, y: 498, style: 'font-size:13px;fill:#a9b4bf' });
    nr.textContent = `${NODOS.length} nodos · ${D.preguntas.length * 3} segmentos de respuesta · ${tot} rutas posibles · ${esc.size} escenarios del sismo · ${sinDanos} ruta(s) sin daños (las 5 bien)`;
  }
};

// prueba automática: recorre todos los segmentos que usan las rutas y verifica que existan (como en las herramientas de ramificación)
async function probarRutas() {
  const caja = $('#prueba');
  caja.innerHTML = '<b>Probando todas las rutas…</b>'; ver(caja);
  const img = src => new Promise(r => { const i = new Image(); i.onload = () => r(true); i.onerror = () => r(false); i.src = src; });
  const media = (src, tag) => new Promise(r => { const m = document.createElement(tag); let h = false; const fin = v => { if (h) return; h = true; m.removeAttribute('src'); r(v); }; m.preload = 'metadata'; m.onloadedmetadata = () => fin(true); m.onerror = () => fin(false); setTimeout(() => fin(false), 10000); m.src = src; });
  const linea = id => !!D.lineas[id];
  const filas = [];
  const fila = async (seg, que, prom) => filas.push([seg, que, await prom]);
  await fila('Inicio', 'Fondo F2_caseta', img('img/F2_caseta.webp'));
  await fila('Inicio', 'Líneas intro1 e intro2', Promise.resolve(linea('intro1') && linea('intro2')));
  for (const q of ['ramiro_exige', 'martinez_confiado', 'laura_explica', 'andres_explica']) await fila('Inicio', 'Personaje ' + q, img(`img/${q}.webp`));
  for (const [i, p] of D.preguntas.entries()) {
    const s = 'Pregunta ' + (i + 1);
    await fila(s, 'Fondo ' + p.fondo, img(`img/${p.fondo}.webp`));
    for (const ps of new Set([p.pose, p.pose_bien, p.pose_mal])) await fila(s, `Pose ${p.quien}_${ps}`, img(`img/${p.quien}_${ps}.webp`));
    if (p.extra) await fila(s, 'Personaje ' + p.extra, img(`img/${p.extra}.webp`));
    if (p.monitor) await fila(s, 'Monitor ' + p.monitor, img(`img/${p.monitor}.webp`));
    await fila(s, 'Pregunta hablada ' + p.linea, Promise.resolve(linea(p.linea)));
    await fila(s, `Reacciones ok_/mal_${p.quien}`, Promise.resolve(linea('ok_' + p.quien) && linea('mal_' + p.quien)));
    await fila(s, 'Explicación ' + p.explica.join(', '), Promise.resolve(p.explica.every(linea)));
    await fila(s, `Frases de espera de ${p.quien}`, Promise.resolve(linea('espera1_' + p.quien) && linea('espera2_' + p.quien)));
    await fila(s, 'Vista 3D «' + p.vista + '»', Promise.resolve(!!VISTAS[p.vista]));
    await fila(s, 'Esquema del problema', Promise.resolve(Esquema.existe(p.id)));
    await fila(s, 'Contexto «En campo / En el SCPTu»', Promise.resolve(!!(p.contexto && p.contexto.campo && p.contexto.scptu)));
    await fila(s, `Frase «anotado» (modo resultados al final)`, Promise.resolve(linea('anotado' + p.id)));
    for (let k = 0; k < p.opciones.length; k++) await fila(s, `Segmento opción ${LETRAS[k]} (texto y porqué)`, Promise.resolve(!!p.opciones[k] && !!p.por_que[k]));
    await fila(s, 'Respuesta correcta válida', Promise.resolve(p.correcta >= 0 && p.correcta < p.opciones.length));
  }
  const dd = D.decision;
  await fila('Reunión', 'Líneas reunion, ramiro_si y ramiro_no', Promise.resolve(['reunion', 'ramiro_si', 'ramiro_no'].every(linea)));
  await fila('Reunión', 'Cada opción tiene su conclusión para el análisis', Promise.resolve(D.preguntas.every(p => (p.conclusiones || []).length === p.opciones.length && p.eje)));
  await fila('Reunión', 'Poses de Don Ramiro (exige y escéptico)', Promise.all([img('img/ramiro_exige.webp'), img('img/ramiro_esceptico.webp')]).then(v => v.every(Boolean)));
  await fila('Reunión', `Decisión de Don Ramiro: análisis con ${nombresClave()} → SCPTu; si no → SPT`, Promise.resolve(D.decision.opciones[finalPorAnalisis(true)].final === 'B' && D.decision.opciones[finalPorAnalisis(false)].final === 'A' && D.preguntas.some(p => p.clave)));
  await fila('Veredicto', 'Cada pregunta dice qué mide del SCPTu y su consecuencia (bien / mal)', Promise.resolve(D.preguntas.every(p => p.consecuencia && p.consecuencia.medicion && p.consecuencia.bien && p.consecuencia.mal)));
  await fila('Veredicto', 'Poses de la mesa con daños (Ramiro alarmado, Martínez preocupado, Laura preocupada, Andrés sorprendido)', Promise.all(['ramiro_alarmado', 'martinez_preocupado', 'laura_preocupada', 'andres_sorprendido'].map(x => img(`img/${x}.webp`))).then(v => v.every(Boolean)));
  await fila('Sismo', 'Escena 3D del sismo y preguntas de arcilla y rigidez identificadas', Promise.resolve(!!VISTAS.escenario && D.preguntas.some(p => p.eje === 'Arcilla') && D.preguntas.some(p => p.eje === 'Rigidez')));
  for (const e of ['L0C0A0', 'L0C0A1', 'L0C1A0', 'L0C1A1', 'L1C0A0', 'L1C0A1', 'L1C1A0', 'L1C1A1'])
    await fila('Sismo 3D', 'Video del caso ' + e, media(`videos/sismo_${e}.mp4`, 'video'));
  for (const o of dd.opciones) await fila('Epílogo', 'Video ' + o.video, media('videos/' + o.video, 'video'));
  await fila('Peritaje', 'Línea de entrada y fondo F5_oficina', Promise.all([Promise.resolve(linea('peritaje')), img('img/F5_oficina.webp'), img('img/ramiro_esceptico.webp')]).then(v => v.every(Boolean)));
  await fila('Cierre', 'Líneas fin_alto, fin_medio, fin_bajo, cierre', Promise.resolve(['fin_alto', 'fin_medio', 'fin_bajo', 'cierre'].every(linea)));
  await fila('Cierre', 'Fondo F6_hospital', img('img/F6_hospital.webp'));
  for (const n of ['acierto', 'golpe_malo', 'whoosh', 'martillo_viga', 'sismo', 'musica']) await fila('Sonido', n + '.mp3', media('aud/' + n + '.mp3', 'audio'));
  for (const [id, L] of Object.entries(D.lineas)) if (L.mp3) await fila('Voces', `${id}.mp3 (${L.quien})`, media('aud/' + id + '.mp3', 'audio'));
  await fila('3D', 'Three.js cargado', Promise.resolve(E3.ok));
  const malos = filas.filter(f => !f[2]).length, { tot, esc, sinDanos } = conteoRutas();
  const conMp3 = Object.values(D.lineas).filter(l => l.mp3).length;
  caja.innerHTML = `<b>${malos ? `${malos} segmento(s) con problemas: revisar antes de presentar.` : `Todo en orden: las ${tot} rutas posibles pasan solo por segmentos verificados y llevan a ${esc.size} escenarios del sismo (${sinDanos} sin daños).`}</b>`
    + `<div style="margin:.4cqw 0 .8cqw">Voces: ${conMp3 === Object.keys(D.lineas).length ? `las ${conMp3} líneas tienen audio grabado.` : `${conMp3} de ${Object.keys(D.lineas).length} líneas con audio; el resto usa la voz del navegador con subtítulos.`}</div>`
    + '<table><tr><th>Segmento</th><th>Qué se verificó</th><th>Estado</th></tr>'
    + filas.map(([a, b, c]) => `<tr><td>${a}</td><td>${b}</td><td class="${c ? 'ok' : 'x'}">${c ? 'OK' : 'FALLA'}</td></tr>`).join('') + '</table>'
    + '<p><button class="btn sec" id="bCerrarPrueba" type="button">Cerrar</button></p>';
  $('#bCerrarPrueba').onclick = () => ver(caja, false);
}

// ------------------------------------------------------------------ segmentos de la historia
function personasDe(p) {
  const arr = [{ quien: p.quien, pose: p.pose, x: p.fondo === 'F5_oficina' ? 15 : 24 }];
  if (p.extra && !Esquema.existe(p.id)) arr.push({ quien: p.extra, x: 79 });
  return arr;
}
async function intro(t) {
  estado.visitados.add('inicio'); estado.idx = -1; pintarHud();
  // 1) el problema: el hospital que se va a construir junto al río, con su entorno
  Escena.montar('F6_hospital', [], null, [
    { txt: 'Hospital de 6 pisos (proyecto)', x: 72, y: 30, clase: 'amarilla' },
    { txt: 'Río', x: 17, y: 58, clase: 'agua' },
    { txt: 'Ciudad: zona sísmica', x: 22, y: 36 }]);
  chip('El problema', 'Un hospital junto al río');
  ver('#escena');
  await dormir(700, t);
  await Voz.hablar('intro1', t);
  Sub.ocultar();
  await dormir(600, t);
  // 2) el equipo que va a explorar el suelo
  chip(null);
  Escena.montar('F2_caseta', [['ramiro', 'exige', 14], ['martinez', 'confiado', 37], ['laura', 'explica', 62], ['andres', 'explica', 86]].map(([quien, pose, x]) => ({ quien, pose, x, alto: 58 })));
  await dormir(400, t);
  await Voz.hablar('intro2', t);
  Sub.ocultar();
  // 3) el lote en 3D: dónde va el hospital y qué hay debajo
  ver('#escena', false);
  if (E3.ok) E3.vista('general', { descenso: true });
  titulo3d('El sondeo de prueba', 'Laura ya hizo un SCPTu de prueba en el lote: con sus respuestas, ustedes lo analizan');
  Registro.mostrar('general'); ver('#pista');
  if (!E3.ok) Registro.dibujar('general', 30, true);
  await dormir(1500, t);
  await esperarAvance(t, 'Empezar las preguntas →');
  limpiar3D();
}
async function pregunta(i, t) {
  const p = D.preguntas[i], id = 'p' + (i + 1);
  estado.idx = i; estado.visitados.add(id); pintarHud(); limpiar3D();
  Escena.montar(p.fondo, personasDe(p), p.monitor);
  chip(`Pregunta ${i + 1} de ${D.preguntas.length}`, p.tema);
  Escena.sello(`Pregunta ${i + 1} de ${D.preguntas.length}`, p.tema || '');
  ver('#escena'); sfx('whoosh', .4);
  await dormir(1500, t);
  Esquema.mostrar(p.id);
  await dormir(400, t);
  // el narrador lee el recuadro «En campo / En el SCPTu» (solo cuando ya tiene su audio grabado)
  const ctx = D.lineas['ctx' + p.id];
  if (ctx && ctx.mp3) { await Voz.hablar('ctx' + p.id, t); Sub.ocultar(); await dormir(300, t); }
  await Voz.hablar(p.linea, t);
  Sub.ocultar();
  const el = await votar(p.enunciado, p.opciones.map(txt => ({ txt })), t, { quien: p.quien });
  const bien = el === p.correcta;
  estado.respuestas[id] = { op: el, bien }; registrar(id, el, bien); pintarHud();
  if (estado.alFinal) {
    // como en una obra real: la respuesta queda anotada y el resultado se sabe al final, en el peritaje
    marcarOpciones(el, -1); sfx('whoosh', .45);
    Escena.saltar([p.quien]);
    const av = $('#votacion .aviso'); av.className = 'aviso'; av.textContent = '';
    chip(`Respuesta ${LETRAS[el]} anotada`, 'el resultado se sabrá al final');
    // la decisión de diseño que sale de lo que eligieron (sin decir si está bien o mal)
    const dec = (p.decisiones || [])[el], idDec = `dec${p.id}${LETRAS[el].toLowerCase()}`;
    if (dec) {
      await dormir(700, t); ver('#votacion', false);
      const e = $('#porque'); e.className = 'anim decision'; e.innerHTML = '';
      const b = document.createElement('b'); b.textContent = 'Decisión para el diseño: ';
      e.append(b, document.createTextNode(dec.replace(/^Anotado:\s*/, ''))); ver(e);
    }
    if (D.lineas[idDec] && D.lineas[idDec].mp3) await Voz.hablar(idDec, t);
    else if (D.lineas['anotado' + p.id]) await Voz.hablar('anotado' + p.id, t);
    Sub.ocultar();
    await dormir(dec ? 2600 : 700, t);
    ver('#votacion', false); ver('#porque', false); Esquema.ocultar(); chip(null);
    await dormir(400, t);
    return;
  }
  marcarOpciones(el, p.correcta);
  await explicacion(i, el, t, i < D.preguntas.length - 1 ? 'Siguiente pregunta →' : 'Ir a la decisión final →');
}
// el porqué de una respuesta: veredicto, esquema resuelto, reacción del personaje y vista 3D
async function explicacion(i, el, t, boton) {
  const p = D.preguntas[i], bien = el === p.correcta;
  Esquema.resolver();
  sfx(el < 0 ? 'whoosh' : bien ? 'acierto' : 'golpe_malo', .6);
  if (el >= 0) Escena.pose(p.quien, bien ? p.pose_bien : p.pose_mal);
  if (el >= 0) { if (bien) Escena.saltar(); else Escena.sacudir(); }
  await dormir(900, t);
  ver('#votacion', false);
  porque(p, el);
  if (el >= 0) await Voz.hablar((bien ? 'ok_' : 'mal_') + p.quien, t); else await dormir(1500, t);
  Sub.ocultar();
  await dormir(bien ? 2200 : 3600, t);
  ver('#porque', false);
  sfx('whoosh', .45);
  ver('#escena', false); chip(null); Esquema.ocultar();
  if (E3.ok) E3.vista(p.vista);
  titulo3d('Vista 3D · ' + p.tema, 'Visto en clase: ' + p.clase);
  Registro.mostrar({ spt: 'spt', poros: 'poros', ondas: 'ondas' }[p.vista] || null);
  ver('#medidor', p.vista === 'poros' || p.vista === 'licuacion'); ver('#pista');
  if (!E3.ok) { Registro.mostrar({ agua: 'poros', licuacion: 'poros' }[p.vista] || Registro.modo || 'general'); Registro.dibujar(Registro.modo, 30, true); }
  await dormir(1300, t);
  for (const e of p.explica) await Voz.hablar(e, t);
  Sub.ocultar();
  await esperarAvance(t, boton);
  limpiar3D();
}
// peritaje (modo «resultados al final»): después del sismo se revisa cada respuesta con su esquema y su vista 3D
// voz solo si la línea ya está grabada (si no, el texto en pantalla basta)
async function hablarSiHay(id, t) { if (D.lineas[id] && D.lineas[id].mp3) { await Voz.hablar(id, t); Sub.ocultar(); } }
async function peritaje(t) {
  estado.revelados.clear(); estado.idx = -1; estado.visitados.add('peritaje'); pintarHud(); limpiar3D();
  Musica.pausa(false);
  Escena.montar('F5_oficina', [{ quien: 'laura', pose: 'explica', x: 15 }, { quien: 'ramiro', pose: 'esceptico', x: 85 }], 'registro_scptu');
  chip('Repaso del análisis', 'Cada respuesta y lo que significa para el hospital');
  ver('#escena'); sfx('whoosh', .4);
  await dormir(900, t);
  await hablarSiHay('repaso', t);
  await dormir(900, t);
  for (let i = 0; i < D.preguntas.length; i++) {
    const p = D.preguntas[i], r = estado.respuestas['p' + (i + 1)], el = r ? r.op : -1;
    estado.idx = i; estado.revelados.add(i); pintarHud(); limpiar3D();
    Escena.montar(p.fondo, personasDe(p), p.monitor);
    chip(`Resultado ${i + 1} de ${D.preguntas.length}`, p.tema);
    ver('#escena'); sfx('whoosh', .4);
    Esquema.mostrar(p.id);
    const { aviso } = mostrarOpciones(p.enunciado, p.opciones.map(txt => ({ txt })));
    aviso.textContent = el >= 0 ? `Ustedes eligieron la ${LETRAS[el]}…` : 'Esta pregunta no se respondió';
    if (el >= 0) $('#votacion .ops').children[el].classList.add('elegida');
    await dormir(1800, t);
    [...$('#votacion .ops').children].forEach(b => b.classList.remove('elegida'));
    marcarOpciones(el, p.correcta);
    await explicacion(i, el, t, i < D.preguntas.length - 1 ? 'Siguiente pregunta →' : 'Ver el veredicto →');
  }
}
// la reunión con Don Ramiro: cada respuesta es una conclusión del análisis del grupo. El hospital se salva solo si el
// análisis une las preguntas «clave» (P1 agua saturada + P2 el cono ve la capa delgada + P5 el lente se licúa).
function analisis() {
  const filas = D.preguntas.map((p, i) => {
    const r = estado.respuestas['p' + (i + 1)];
    return { p, ok: !!(r && r.bien), txt: r ? p.conclusiones[r.op] : 'Sin respuesta: este punto quedó sin analizar.' };
  });
  const claves = filas.filter(f => f.p.clave), falla = claves.find(f => !f.ok);
  let concl;
  if (!falla) concl = 'El lente de 6,2 m está saturado y puede licuarse, y solo un registro continuo lo encuentra: se explora todo el lote con SCPTu y se mejora el suelo.';
  else if (falla.p.eje === 'Exploración') concl = 'No se ve por qué pagar el cono: el resto del lote se explora con el SPT de siempre, cada 1,5 m.';
  else concl = 'El análisis no ve riesgo de licuación: no hay razón para pagar más, y el resto del lote se explora con el SPT de siempre.';
  return { filas, salva: !falla, concl };
}
const finalPorAnalisis = salva => D.decision.opciones.findIndex(o => o.final === (salva ? 'B' : 'A'));
const nombresClave = () => D.preguntas.map((p, i) => p.clave ? 'P' + (i + 1) : null).filter(Boolean).join(' + ');
async function decision(t) {
  const N = D.preguntas.length, A = analisis();
  estado.idx = N; estado.visitados.add('dec'); pintarHud(); limpiar3D();
  // mesa redonda: Laura y Andrés exponen junto a la pantalla; Don Ramiro y Martínez escuchan sentados a la mesa
  Escena.montar('F9_reunion', [
    { quien: 'ramiro', pose: 'esceptico', x: 38.5, alto: 42 }, { quien: 'martinez', pose: 'confiado', x: 61.5, alto: 42 },
    { quien: 'laura', pose: 'senala', x: 11, alto: 64 }, { quien: 'andres', pose: 'senala', x: 89, alto: 64, espejo: true }
  ], null, [], { mesa: 'img', entrada: false, cortina: false });
  chip('La reunión', '¿Convencen a Don Ramiro?');
  sfx('whoosh', .5);
  await Video.clip('videos/reunion_entrada.mp4', t);
  ver('#escena');
  await dormir(450, t);
  Escena.entrar('caer'); ver('#video', false);
  setTimeout(() => sfx('whoosh', .3), 500);
  await dormir(1900, t);
  Video.parar();
  await Voz.hablar('reunion', t);
  Sub.ocultar();
  const caja = $('#analisis'), ol = $('ol', caja), con = $('.concl', caja);
  ol.innerHTML = ''; con.textContent = ''; con.className = 'concl';
  ver(caja);
  await dormir(600, t);
  for (const [i, f] of A.filas.entries()) {
    const li = document.createElement('li');
    const e = document.createElement('b'); e.textContent = `P${i + 1} · ${f.p.eje}`;
    const x = document.createElement('span'); x.textContent = f.txt;
    li.append(e, x); ol.appendChild(li);
    sfx('whoosh', .25);
    await dormir(1500, t);
  }
  con.textContent = 'Conclusión: ' + A.concl; con.classList.add(A.salva ? 'bien' : 'mal');
  sfx(A.salva ? 'acierto' : 'golpe_malo', .5);
  if (A.salva) Escena.saltar(['laura', 'andres']); else Escena.sacudir();
  await dormir(3200, t);
  Escena.pose('ramiro', A.salva ? 'exige' : 'esceptico');
  await Voz.hablar(A.salva ? 'ramiro_si' : 'ramiro_no', t);
  Sub.ocultar();
  const el = finalPorAnalisis(A.salva);
  estado.decision = el; registrar('dec', el, null); pintarHud();
  await esperarAvance(t, estado.alFinal ? 'Repasar el análisis →' : 'Ver el veredicto →');
  ver(caja, false); ver('#escena', false); chip(null);
  if (estado.alFinal) await peritaje(t);
  await veredicto(t);
  await sismo(t);
  await pantallaFinal(t);
}
// qué falló del análisis y qué le pasa al hospital por eso
function consecuencias() {
  const ok = i => { const r = estado.respuestas['p' + (i + 1)]; return !!(r && r.bien); };
  const N = D.preguntas.length, mal = D.preguntas.map((p, i) => i).filter(i => !ok(i));
  const claves = D.preguntas.map((p, i) => i).filter(i => D.preguntas[i].clave);
  const licP = claves.filter(i => !ok(i)).map(i => 'P' + (i + 1));
  const iArc = D.preguntas.findIndex(p => p.eje === 'Arcilla'), iRig = D.preguntas.findIndex(p => p.eje === 'Rigidez');
  const F = { lic: licP.length > 0, licP, cons: !ok(iArc), amp: !ok(iRig), mejora: licP.length === 0, mal, N };
  F.efectos = [];
  if (F.lic) F.efectos.push('el lente de 6,2 m se licúa: el hospital se inclina, se hunde y salen volcanes de arena');
  if (F.amp) F.efectos.push('la sacudida es mayor que la de diseño y la estructura se agrieta');
  if (F.cons) F.efectos.push('con los años, la arcilla blanda se consolida y el hospital se asienta');
  return F;
}
async function veredicto(t) {
  const F = consecuencias();
  estado.idx = D.preguntas.length; pintarHud(); limpiar3D();
  Escena.montar('F9_reunion', [
    { quien: 'ramiro', pose: F.mal.length ? 'alarmado' : 'exige', x: 38.5, alto: 42 }, { quien: 'martinez', pose: F.mal.length ? 'preocupado' : 'confiado', x: 61.5, alto: 42 },
    { quien: 'laura', pose: F.mal.length ? 'preocupada' : 'explica', x: 11, alto: 64 }, { quien: 'andres', pose: F.mal.length ? 'sorprendido' : 'explica', x: 89, alto: 64, espejo: true }
  ], null, [], { mesa: 'img', entrada: 'caer' });
  chip('El veredicto', F.mal.length ? 'Lo que el análisis no vio' : 'Un análisis completo');
  const caja = $('#analisis'), ol = $('ol', caja), con = $('.concl', caja);
  $('h4', caja).textContent = F.mal.length ? 'Dado que el análisis fue incompleto…' : 'El análisis fue completo';
  $('.regla', caja).textContent = F.mal.length ? 'Cada error es una medición del SCPTu mal leída. Esto es lo que se diseñó mal:'
    : 'Cada medición del SCPTu se leyó bien. Así se diseñó el hospital:';
  ol.innerHTML = ''; con.textContent = ''; con.className = 'concl';
  ver('#escena'); ver(caja); sfx('whoosh', .4);
  await dormir(800, t);
  const filas = F.mal.length ? F.mal : D.preguntas.map((p, i) => i);
  for (const i of filas) {
    const p = D.preguntas[i], li = document.createElement('li');
    const e = document.createElement('b'); e.textContent = `P${i + 1} · ${p.consecuencia.medicion}`;
    const x = document.createElement('span'); x.textContent = F.mal.length ? p.consecuencia.mal : p.consecuencia.bien;
    li.append(e, x); ol.appendChild(li);
    sfx('whoosh', .25);
    await dormir(1300, t);
  }
  con.textContent = F.mal.length ? 'En el sismo de diseño: ' + F.efectos.join('; ') + '.'
    : 'Con el diseño hecho a partir del SCPTu, el hospital está preparado para el sismo de diseño.';
  con.classList.add(F.mal.length ? 'mal' : 'bien'); sfx(F.mal.length ? 'golpe_malo' : 'acierto', .5);
  if (F.mal.length) Escena.sacudir(); else Escena.saltar();
  await dormir(1200, t);
  await hablarSiHay(F.mal.length ? 'veredicto_mal' : 'veredicto_bien', t);
  await esperarAvance(t, 'Ver el sismo →');
  ver(caja, false); ver('#escena', false); chip(null);
  $('h4', caja).textContent = 'Análisis del grupo';
}
// el sismo de diseño: clip 3D de Blender según los errores del análisis (8 casos); si no carga, la escena 3D de la página
function momentosSismo(F) {
  const m = [
    { t: .2, tit: 'El sismo de diseño', sub: 'El lote completo: todas las capas que midió el SCPTu, hasta la roca' },
    { t: 2.4, tit: 'El foco del sismo', sub: 'La falla se rompe en la roca, bajo el lote' },
    { t: 3.8, tit: 'Las ondas suben', sub: 'Atraviesan cada capa del suelo hasta llegar al hospital' },
    { t: 5.4, tit: F.amp ? 'La sacudida se amplifica (P4)' : 'Llega la sacudida', sub: F.amp ? 'El perfil blando no se clasificó bien: el suelo sacude más de lo que se diseñó' : 'El suelo blando la amplifica y el diseño ya lo tenía en cuenta' }];
  if (F.lic) m.push({ t: 6.4, tit: `El lente se licúa (${F.licP.join(', ')})`, sub: 'El hospital se inclina, se hunde y salen volcanes de arena', sfx: 'golpe_malo' });
  else m.push({ t: 6.4, tit: 'Columnas de grava', sub: 'El análisis vio el lente: con las columnas ya no se licúa' });
  if (F.amp) m.push({ t: 7.3, tit: 'La fachada se agrieta (P4)', sub: 'Caen bloques: la estructura no se diseñó para esa sacudida', sfx: 'golpe_malo' });
  if (F.cons) m.push({ t: 9.9, tit: 'Años después… (P3)', sub: 'La arcilla blanda de 12 a 26 m se consolida y el hospital se asienta', sfx: 'tension' });
  if (!F.mal.length) m.push({ t: 9.9, tit: 'Sin daños', sub: 'El hospital sigue en pie: así se ve un diseño hecho con un buen análisis del suelo', sfx: 'acierto' });
  else if (!F.cons) m.push({ t: 9.9, tit: 'Después del sismo', sub: 'Cada daño viene de una medición del SCPTu mal leída' });
  return m;
}
async function sismo(t) {
  const F = consecuencias();
  estado.visitados.add('esc'); limpiar3D();
  const etq = `L${+F.lic}C${+F.cons}A${+F.amp}`;
  const ok = await Video.conMomentos(`videos/sismo_${etq}.mp4`, t, momentosSismo(F));
  if (!ok) {
    ver('#video', false); Video.parar();
    if (!E3.ok) return;
    E3.escenario(F); E3.vista('escenario');
    titulo3d('El sismo de diseño', F.mal.length ? 'Lo que le pasa al hospital por lo que el análisis no vio' : 'Hospital diseñado con el SCPTu: columnas de grava, perfil bien clasificado y la arcilla prevista');
    ver('#pista');
    await dormir(F.cons ? 15500 : 11500, t);
  }
  await hablarSiHay(F.mal.length ? 'sismo_mal' : 'sismo_bien', t);
  await esperarAvance(t, 'Ver el resultado final →');
  ver('#video', false); Video.parar(); chip(null);
  limpiar3D();
}
async function verFinal(k, t) {
  const o = D.decision.opciones[k];
  estado.finales.add(o.final); estado.visitados.add('fin' + o.final);
  Musica.pausa(true); ver('#final', false); ver('#escena', false); ver('#video');
  await Video.reproducir('videos/' + o.video, t);
  ver('#video', false); Video.parar();
}
async function pantallaFinal(t) {
  D.preguntas.forEach((_, i) => estado.revelados.add(i));
  estado.idx = -1; pintarHud();
  const n = aciertos(), N = D.preguntas.length, f = $('#final');
  $('.fondo', f).style.backgroundImage = 'url(img/F6_hospital.webp)';
  $('.elenco', f).innerHTML = ['ramiro_exige', 'martinez_confiado', 'laura_explica', 'andres_explica'].map(x => `<img src="img/${x}.webp" alt="">`).join('');
  $('.punt .g', f).innerHTML = `${n}<small>/${N}</small>`;
  $('.punt p', f).textContent = n === N ? '¡El suelo ya no tiene secretos para ustedes!' : n >= 3 ? '¡Muy bien! Unos detalles más y son geotecnistas.' : 'El suelo sí guarda secretos: por eso hay que explorarlo bien.';
  const ol = $('ol', f); ol.innerHTML = '';
  D.preguntas.forEach((p, i) => {
    const r = estado.respuestas['p' + (i + 1)], li = document.createElement('li');
    const m = document.createElement('span'); m.className = 'm ' + (r ? (r.bien ? 'b' : 'x') : 'x'); m.textContent = r ? (r.bien ? '✓' : '✗') : '–';
    const d = document.createElement('div'); d.textContent = `P${i + 1} · ${p.tema}`;
    const s = document.createElement('small'); s.textContent = r ? `Eligieron ${LETRAS[r.op]}${r.bien ? '' : ' · correcta: ' + LETRAS[p.correcta]}` : 'Sin responder'; d.appendChild(s);
    li.append(m, d); ol.appendChild(li);
  });
  if (estado.decision !== null) {
    const F = consecuencias(), li = document.createElement('li');
    li.innerHTML = '<span class="m d">★</span>';
    const d = document.createElement('div'); d.textContent = 'El sismo · ' + (F.mal.length ? 'el hospital sufre daños' : 'el hospital sigue en pie');
    const s = document.createElement('small'); s.textContent = F.mal.length ? F.efectos.join('; ') : 'el análisis leyó bien las cinco mediciones del SCPTu'; d.appendChild(s);
    li.appendChild(d); ol.appendChild(li);
  }
  const bO = $('#bOtro');
  bO.hidden = estado.decision === null;
  bO.textContent = 'Ver la historia en video';
  ver(f); Musica.pausa(false);
  await dormir(700, t);
  await Voz.hablar(n === N ? 'fin_alto' : n >= 3 ? 'fin_medio' : 'fin_bajo', t);
  await Voz.hablar('cierre', t);
  Sub.ocultar();
}

// ------------------------------------------------------------------ arranque, saltos del mapa y teclado
function correr(fn) {
  corrida++;
  for (const f of [...pendientes]) f(undefined);
  pendientes.clear();
  Voz.parar();
  try { speechSynthesis.cancel(); } catch {}
  limpiarTodo();
  const t = corrida;
  ver('#hud'); Musica.iniciar();
  fn(t).catch(e => { if (!(e instanceof Abortado)) console.error(e); });
}
async function jugarDesde(k, t) {
  if (k <= 0) await intro(t);
  for (let i = Math.max(0, k - 1); i < D.preguntas.length; i++) await pregunta(i, t);
  await decision(t);
}
function saltarA(id) {
  if (id === 'inicio') return correr(t => jugarDesde(0, t));
  if (id === 'dec') return correr(t => decision(t));
  if (id === 'esc') return correr(async t => { await veredicto(t); await sismo(t); await pantallaFinal(t); });
  const i = parseInt(id.slice(1), 10);
  correr(t => jugarDesde(i, t));
}
function reiniciar() {
  Object.assign(estado, { idx: -1, respuestas: {}, decision: null, ruta: [] });
  estado.revelados.clear();
  estado.finales.clear(); estado.visitados.clear();
  correr(t => jugarDesde(0, t));
}
function pantallaCompleta() {
  try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); } catch {}
}

function ponerModo(alFinal) {
  estado.alFinal = alFinal;
  try { localStorage.setItem('scptu_modo', alFinal ? 'final' : 'cada'); } catch {}
  for (const [id, on] of [['#mFinal', alFinal], ['#mCada', !alFinal]]) { $(id).classList.toggle('on', on); $(id).setAttribute('aria-checked', on); }
  $('#paso4').innerHTML = alFinal
    ? 'Las respuestas <b>no se revelan</b> en el momento: como en una obra real, todo se sabe al final.'
    : 'Después de cada respuesta, una <b>vista 3D</b> explica el porqué; se puede girar con el mouse.';
  pintarHud();
}
$('#mFinal').onclick = () => ponerModo(true);
$('#mCada').onclick = () => ponerModo(false);
ponerModo(estado.alFinal);
function verReglas(si) { ver('#reglasV', si); if (si) $('#bCerrarReglas').focus({ preventScroll: true }); }
$('#bReglas').onclick = () => verReglas(true);
$('#bCerrarReglas').onclick = () => verReglas(false);
$('#reglasV').addEventListener('click', e => { if (e.target.id === 'reglasV') verReglas(false); });
$('#bEmpezar').onclick = () => { Voz.cargar(); reiniciar(); };
$('#bVerMapa').onclick = () => Mapa.abrir();
$('#bMapa').onclick = () => Mapa.alternar();
$('#bMapa2').onclick = () => Mapa.abrir();
$('#bCerrarMapa').onclick = () => Mapa.cerrar();
$('#bProbar').onclick = () => probarRutas();
$('#bSon').onclick = () => Sonido.alternar();
$('#bPant').onclick = () => pantallaCompleta();
$('#bOtraVez').onclick = () => reiniciar();
$('#bOtro').onclick = () => {
  // epílogo: el video del final que corresponde a la reunión (SPT → A, SCPTu → B)
  const k = estado.decision ?? finalPorAnalisis(false);
  correr(async t => { await verFinal(k, t); await pantallaFinal(t); });
};
addEventListener('keydown', e => {
  if (!$('#reglasV').classList.contains('oculto')) { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); verReglas(false); } return; }
  if (e.key === 'Tab') { if (DEV) { e.preventDefault(); Mapa.alternar(); } return; }
  if (estado.mapa) { if (e.key === 'Escape') Mapa.cerrar(); return; }
  const k = e.key.toLowerCase();
  if (estado.voto) {
    const i = { 1: 0, 2: 1, 3: 2, a: 0, b: 1, c: 2 }[k];
    if (i !== undefined && i < estado.voto.n) { estado.voto.elegir(i); return; }
  }
  if (k === 'arrowright') { if (estado.avanzar) estado.avanzar(); else if (estado.saltarVideo) estado.saltarVideo(); else Voz.saltar(); }
  else if (k === 'f') pantallaCompleta();
  else if (k === 'm') Sonido.alternar();
});

// precarga de imágenes y carga de Three.js (si no hay internet, el quiz sigue sin la vista 3D)
for (const s of new Set(D.preguntas.flatMap(p => [p.fondo, `${p.quien}_${p.pose}`, `${p.quien}_${p.pose_bien}`, `${p.quien}_${p.pose_mal}`, p.extra, p.monitor]).concat(['F2_caseta', 'F6_hospital']))) if (s) new Image().src = `img/${s}.webp`;
if (DEV) window.__dbg = { E3, estado, consecuencias };
(async () => {
  try {
    THREE = await import('three');
    ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
    E3.init();
  } catch (e) {
    console.warn('Vista 3D no disponible:', e);
    $('#gl').style.background = 'radial-gradient(circle at 40% 40%, #1d2a38, #0c1218)';
  }
  ver('#cargando', false);
  ver('#inicio');
  pintarHud();
})();
}
