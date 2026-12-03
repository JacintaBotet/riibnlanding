// RiiBN · El archivo en común — V06.
// Todo avanza con el scroll y nada se toca. Cada escena fija tiene pasos:
// al cruzar un paso se dispara una animación con tiempo propio (no se arrastra con la rueda).
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = n => Math.max(0, Math.min(1, n));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- utilidades ---------- */
function progreso(sec) {
  const fijo = sec.querySelector('.fijo') || sec.firstElementChild;
  return clamp(-sec.getBoundingClientRect().top / Math.max(1, sec.offsetHeight - fijo.offsetHeight));
}
const enVista = sec => { const r = sec.getBoundingClientRect(); return r.bottom > -50 && r.top < innerHeight + 50; };
const escenas = [];
function escena(sec, fn) { if (sec) escenas.push({ sec, fn, ultimo: -1 }); }
let pedido = false;
function pintar() {
  pedido = false;
  for (const e of escenas) if (enVista(e.sec)) e.fn(progreso(e.sec));
}
const pedir = () => { if (!pedido) { pedido = true; requestAnimationFrame(pintar); } };
addEventListener('scroll', pedir, { passive: true });
addEventListener('resize', pedir);

function contar(el, hasta, dur = 1300) {
  const dec = String(hasta).includes(',') || String(hasta).includes('.') ? 1 : 0;
  const fin = parseFloat(String(hasta).replace(',', '.'));
  const span = el.querySelector('span');
  const fmt = v => v.toFixed(dec).replace('.', ',');
  if (reduced.matches) { el.firstChild.nodeValue = fmt(fin); return; }
  const t0 = performance.now();
  const paso = t => {
    const k = clamp((t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    if (span) el.firstChild.nodeValue = fmt(fin * e); else el.textContent = fmt(fin * e);
    if (k < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

/* ---------- folio y registro ---------- */
const folio = $('#folio');
const hojas = $$('[data-folio]');
const obsFolio = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) {
    folio.textContent = e.target.dataset.folio;
    document.body.toggleAttribute('data-oscuro', e.target.hasAttribute('data-oscuro'));
  }
}), { rootMargin: '-50% 0px -50% 0px' });
hojas.forEach(h => obsFolio.observe(h));

/* ---------- revelados ---------- */
const obsRv = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); obsRv.unobserve(e.target); }
}), { threshold: .18, rootMargin: '0px 0px -6% 0px' });
$$('.rv').forEach(el => obsRv.observe(el));
$$('.piramide li').forEach((li, i) => li.style.setProperty('--i', i));

/* ---------- palabras: cada título entra palabra por palabra ---------- */
function partir(el) {
  let k = 0;
  const recorrer = nodo => {
    for (const hijo of [...nodo.childNodes]) {
      if (hijo.nodeType === 3) {
        const frag = document.createDocumentFragment();
        hijo.textContent.split(/(\s+)/).forEach(t => {
          if (!t) return;
          if (/^\s+$/.test(t)) { frag.append(' '); return; }
          const w = document.createElement('span'); w.className = 'w';
          const i = document.createElement('i'); i.textContent = t; i.style.setProperty('--k', k++);
          w.append(i); frag.append(w);
        });
        hijo.replaceWith(frag);
      } else if (hijo.nodeType === 1) recorrer(hijo);
    }
  };
  recorrer(el);
}
$$('.palabras').forEach(partir);

/* ---------- escenas por pasos genéricas ---------- */
const contados = new WeakSet();
$$('.pista[data-pasos]').forEach(sec => {
  const n = +sec.dataset.pasos, partes = $$('[data-en]', sec);
  escena(sec, p => {
    const paso = Math.min(n - 1, Math.floor(p * n * 1.04));
    if (sec.dataset.paso === String(paso)) return;
    sec.dataset.paso = paso;
    partes.forEach(el => el.classList.toggle('on', paso >= +el.dataset.en));
    $$('.on strong[data-v]', sec).forEach(st => { if (!contados.has(st)) { contados.add(st); contar(st, st.dataset.v, 1600); } });
  });
});

/* ---------- 001 · tapa ---------- */
const tapa = $('#inicio');
const encender = () => requestAnimationFrame(() => tapa.classList.add('vivo'));
(document.fonts?.ready || Promise.resolve()).then(() => setTimeout(encender, 150));
escena(tapa, p => {
  const paso = p < .1 ? 0 : p < .62 ? 1 : 2;
  if (tapa.dataset.paso !== String(paso)) {
    tapa.dataset.paso = paso;
    $$('.tapa-titulo, .tapa-bajada', tapa).forEach(el => el.classList.toggle('on', paso >= 1));
  }
});

/* ---------- 004–005 · plataforma y mesa ---------- */
import('./digital/digital.js').then(({ montarDigital }) => {
  montarDigital($('#digital'));
  $('#red')?.setAttribute('data-folio', '004');
  $('#mesa')?.setAttribute('data-folio', '005');
  $('#red')?.setAttribute('data-oscuro', '');
  ['#red', '#mesa'].forEach(s => $(s) && obsFolio.observe($(s)));
  // los títulos de la plataforma también entran con su máscara
  $$('#digital h2').forEach(h => { h.classList.add('rv'); obsRv.observe(h); });
});

/* ---------- 006 · film: el edificio + del ruido al silencio ---------- */
const cine = $('#espacio'), lienzo = $('#film'), ctx = lienzo.getContext('2d');
const TOTAL = 205, cuadros = new Array(TOTAL);
let cargados = false, fActual = 0, fMeta = 0, fRaf = 0, capActual = -1, barraLista = false;
const rutaCuadro = i => `secuencia/piso-${String(i + 1).padStart(3, '0')}.webp`;
function cargarCuadros() {
  if (cargados) return; cargados = true;
  const orden = [];
  for (let paso = 16; paso >= 1; paso = paso / 2 | 0) { for (let i = 0; i < TOTAL; i += paso) if (!orden.includes(i)) orden.push(i); if (paso === 1) break; }
  let k = 0;
  const siguiente = () => {
    for (let n = 0; n < 6 && k < orden.length; n++, k++) {
      const i = orden[k], im = new Image(); im.decoding = 'async'; im.src = rutaCuadro(i);
      im.onload = () => { (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { cuadros[i] = im; if (Math.abs(i - fActual) < 3) dibujarCuadro(); }); };
    }
    if (k < orden.length) setTimeout(siguiente, 60);
  };
  siguiente();
}
new IntersectionObserver(([e]) => { if (e.isIntersecting) cargarCuadros(); }, { rootMargin: '2400px' }).observe(cine);
function tamLienzo() {
  const r = devicePixelRatio > 1 ? 1.5 : 1;
  lienzo.width = Math.round(lienzo.clientWidth * r); lienzo.height = Math.round(lienzo.clientHeight * r);
  dibujarCuadro();
}
new ResizeObserver(tamLienzo).observe(lienzo);
function cuadroCercano(i) {
  for (let d = 0; d < TOTAL; d++) { if (cuadros[i - d]) return cuadros[i - d]; if (cuadros[i + d]) return cuadros[i + d]; }
}
function pintarCuadro(im, alfa) {
  const W = lienzo.width, H = lienzo.height, s = Math.max(W / im.naturalWidth, H / im.naturalHeight);
  const w = im.naturalWidth * s, h = im.naturalHeight * s;
  ctx.globalAlpha = alfa;
  ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
}
// Fundido entre los dos cuadros vecinos: el film no salta de imagen en imagen.
function dibujarCuadro() {
  if (!lienzo.width) return;
  const a = Math.floor(fActual), t = fActual - a;
  const A = cuadroCercano(a), B = cuadros[Math.min(TOTAL - 1, a + 1)];
  if (!A) return;
  ctx.imageSmoothingQuality = 'high';
  pintarCuadro(A, 1);
  if (B && t > .01) pintarCuadro(B, t);
  ctx.globalAlpha = 1;
}
function animarFilm() {
  fRaf = 0;
  const d = fMeta - fActual;
  fActual = Math.abs(d) < .01 || reduced.matches ? fMeta : fActual + d * .09;
  dibujarCuadro();
  if (fActual !== fMeta) fRaf = requestAnimationFrame(animarFilm);
}
const caps = [[0, 'BN—01 · Exterior'], [44, 'BN—02 · Planta'], [86, 'BN—03 · Telones'], [133, 'BN—04 · Bullrich']];
const capitulos = $$('.capitulo', cine), barra = $('.ruido-barra', cine);
escena(cine, p => {
  fMeta = p * (TOTAL - 1);
  if (!fRaf) fRaf = requestAnimationFrame(animarFilm);
  cine.querySelector('.tira').style.setProperty('--p', (p * 100).toFixed(2) + '%');
  let cap = 0; caps.forEach(([f], i) => { if (fMeta >= f) cap = i; });
  if (cap !== capActual) {
    capActual = cap; cine.dataset.cap = cap;
    capitulos.forEach(c => c.classList.toggle('on', +c.dataset.cap === cap));
    $('#filmTC').textContent = caps[cap][1];
  }
  const verBarra = cap >= 2;
  barra.classList.toggle('on', verBarra);
  if (verBarra && !barraLista) { barraLista = true; $$('b[data-n]', barra).forEach(b => contar(b, b.dataset.n, 1600)); }
});

/* ---------- 007 · degradé acústico ---------- */
const zonas = [
  ['Vista general', 'Un piso,<br>cuatro ritmos.', 'Desde la rampa hasta el recinto más íntimo, la conversación va cediendo lugar al silencio.', 'nave', 'El quinto piso entero'],
  ['Espacio plaza', 'Espacio<br>plaza.', 'La rampa y los espacios abiertos habilitan el encuentro. Se puede circular, hablar y trabajar en grupo.', 'plaza', 'Plaza · voz alta'],
  ['Puntos filtro', 'Puntos<br>filtro.', 'Los telones naranjas se cierran en círculo alrededor de una mesa. La voz se atenúa y el grupo gana privacidad.', 'filtro', 'Filtro · telones'],
  ['Sala Bullrich', 'Sala<br>Bullrich.', 'El recinto celeste invita al trabajo individual con bibliografía y computadora. Se entra por una puerta giratoria.', 'bullrich-puerta', 'Bullrich · puerta giratoria'],
  ['Sala Testa', 'Sala<br>Testa.', 'Dentro de Bullrich, una segunda envolvente verde protege el espacio de máxima concentración.', 'testa-lab', 'Testa · silencio']
];
const tonos = [[236, 234, 228], [252, 240, 141], [213, 141, 100], [160, 198, 204], [40, 91, 90]];
const acu = $('#acustica'), zTxt = $('.zona-txt', acu), zFoto = $('#zonePhoto');
const fotos = zonas.map(z => { const im = new Image(); im.loading = 'lazy'; im.alt = z[4]; im.src = `r/${z[3]}-1400.webp`; zFoto.append(im); return im; });
const pie = document.createElement('figcaption'); zFoto.append(pie);
const rielLi = $$('.riel li', acu), cursor = $('.cursor', acu);
let zActual = -1, piso = null, zTimer = 0;
function tinte(p) {
  const x = p * (tonos.length - 1), i = Math.min(tonos.length - 2, Math.floor(x)), t = x - i;
  const c = tonos[i].map((v, k) => Math.round(v + (tonos[i + 1][k] - v) * t));
  const fuerza = .10 + .34 * p;
  acu.style.setProperty('--tinte', `rgba(${c},${fuerza.toFixed(3)})`);
}
escena(acu, p => {
  const z = Math.min(4, Math.floor(p * 5));
  tinte(p);
  piso?.actualizar(p, z - 1);
  if (z === zActual) return;
  zActual = z;
  cursor.style.setProperty('--pos', (z * 25) + '%');
  rielLi.forEach((li, i) => li.classList.toggle('on', i === z));
  fotos.forEach((f, i) => f.classList.toggle('on', i === z));
  pie.textContent = `[0${z}]  ${zonas[z][4]}`;
  $('#zoneMeta').textContent = zonas[z][0];
  clearTimeout(zTimer);
  zTxt.classList.add('cambia');
  zTimer = setTimeout(() => {
    $('#zoneNum').textContent = '0' + z;
    $('#zoneName').innerHTML = zonas[z][1];
    $('#zoneCopy').textContent = zonas[z][2];
    zTxt.classList.remove('cambia');
  }, reduced.matches ? 0 : 380);
  acu.classList.toggle('silencio', z >= 4);
});

/* ---------- 009 · despiece ---------- */
const desp = $('#despiece'), articulos = $$('.desp-pasos article', desp);
const etiquetas = new Map($$('.desp-etiquetas span', desp).map(s => [s.dataset.id, s]));
let despModelo = null, dActual = -1;
escena(desp, p => {
  const d = Math.min(3, Math.floor(p * 4.1));
  if (d === dActual) return;
  dActual = d; desp.dataset.paso = d;
  articulos.forEach((a, i) => a.classList.toggle('on', i === d));
  $('#despMeta').textContent = `0${d + 1} / 04`;
  despModelo?.paso(d);
});

/* ---------- 010 · galería de materiales ---------- */
const muestras = [
  ['m15-alucobond-celeste', 'B', 'Alucobond celeste', 'Piel exterior de Bullrich', 'Panel compuesto de aluminio de 4 mm, atornillado en seco. Es la terminación: casi no aísla, pero le da color y módulo a la curva.'],
  ['m16-policarbonato', 'B', 'Policarbonato opalino', 'Cubierta de Bullrich', 'Las celdas del panel alveolar dejan pasar una luz difusa sobre los puestos individuales.'],
  ['m17-lana-mineral', 'BT', 'Lana mineral', 'Núcleo del muro', 'Entre dos caras rígidas, la lana sin comprimir trabaja como resorte: es lo que frena la voz.'],
  ['m18-perfileria', 'BT', 'Perfilería', 'Estructura del muro', 'Montantes y soleras cada 40 o 60 cm reciben las placas y dejan la cavidad continua para el material absorbente.'],
  ['m19-acceso', 'BT', 'Vidrio y aluminio', 'Acceso', 'La puerta giratoria funciona como esclusa: nunca queda un paso abierto entre la plaza y la sala.'],
  ['m20-alucobond-verde', 'T', 'Alucobond verde', 'Piel exterior de Testa', 'La segunda envolvente se reconoce por el verde. Achica otra vez la escala dentro de Bullrich.'],
  ['m21-vidrio-acustico', 'T', 'Vidrio acústico laminado', 'Cubierta de Testa', 'Dos hojas de 6 mm y una interlámina: deja pasar la luz y cierra la sala por arriba.']
];
const cinta = $('#cinta');
cinta.innerHTML = muestras.map(([f, sala, t, uso, txt], i) => `<article class="muestra" data-sala="${sala}"><figure><img src="materialidad/${f}.webp" loading="lazy" alt="Detalle de ${t}"><b class="cod">M${15 + i}</b><span class="etq">${sala === 'BT' ? 'B + T' : sala}</span></figure><div><small>${uso}</small><h4>${t}</h4><p>${txt}</p></div></article>`).join('');
const tarjetas = [...cinta.children];
let gActual = -1;
escena($('#materiales'), p => {
  const g = Math.min(6, Math.floor(p * 7));
  if (g === gActual) return;
  gActual = g;
  const t = tarjetas[g], centro = innerWidth < 900 ? 0 : innerWidth * .5 - t.offsetWidth * .5 - parseFloat(getComputedStyle(cinta).paddingLeft);
  cinta.style.transform = `translateX(${-(t.offsetLeft - parseFloat(getComputedStyle(cinta).paddingLeft)) + Math.max(0, centro)}px)`;
  tarjetas.forEach((c, i) => c.classList.toggle('on', i === g));
  $('#galN').textContent = 'M' + (15 + g);
  $('#materiales').classList.toggle('lejos', g > 0);
  $('#galBar').parentElement.style.setProperty('--g', ((g + 1) / 7 * 100) + '%');
});

/* ---------- 012 · mobiliario ---------- */
const objetos = [
  ['[P—00]&nbsp;&nbsp;&nbsp;/Vista de conjunto', ['Una familia', 'en movimiento.'], 'Cuatro piezas móviles para reunir fuentes, compartir una pantalla y armar una mesa de investigación.', 'familia', null, []],
  ['[P—01]&nbsp;&nbsp;&nbsp;/Mesa', ['Mesa', 'modular.'], 'Dos mesas se unen por el lado largo y arman un hexágono. En el centro, un círculo para bajar los cargadores al piso.', 'mesa', 'p-mesa', [['[01] Función', 'Trabajar solo o en grupo.'], ['[02] Medidas', '1,20 × 1,00 m · h 0,75'], ['[03] Materialidad', 'Abedul · aluminio']]],
  ['[P—02]&nbsp;&nbsp;&nbsp;/Panel desplegable', ['Panel', 'desplegable.'], 'Las hojas articuladas ruedan y se abren para delimitar el lugar de trabajo. Una cara recibe fuentes y la otra, anotaciones.', 'panel_desplegable', 'p-panel-verde', [['[01] Función', 'Delimitar y exponer.'], ['[02] Caras', 'Fieltro · vidrio opalino'], ['[03] Movimiento', 'Ruedas · hojas plegables']]],
  ['[P—03]&nbsp;&nbsp;&nbsp;/Carrito bibliográfico', ['Carrito', 'bibliográfico.'], 'La bibliografía acompaña al grupo. Los estantes abiertos permiten ver, trasladar y compartir el material en la mesa.', 'carrito', 'p-carrito', [['[01] Función', 'Llevar las fuentes a la mesa.'], ['[02] Partes', 'Estantes · cajones · ganchos']]],
  ['[P—04]&nbsp;&nbsp;&nbsp;/Carrito con pantalla', ['Pantalla', 'y pizarra.'], 'Una cara muestra la investigación digital. Al girar el carrito, la pizarra ofrece una superficie para escribir en común.', 'carrito_conpantalla', 'p-pantalla', [['[01] Función', 'Mostrar y escribir en común.'], ['[02] Caras', 'Pantalla · pizarra']]]
];
const pie2 = $('#piezas'), objRender = $('#objRender');
const renders = objetos.map(o => { if (!o[4]) return null; const im = new Image(); im.loading = 'lazy'; im.alt = ''; im.src = `r/${o[4]}-1400.webp`; objRender.append(im); return im; });
let oActual = -1, familia = null, oTimer = 0;
escena(pie2, p => {
  const o = Math.min(4, Math.floor(p * 5));
  familia?.actualizar(p);
  if (o === oActual) return;
  oActual = o;
  familia?.enfocar(objetos[o][3]);
  renders.forEach((im, i) => im?.classList.toggle('on', i === o));
  $$('#escalaObj li').forEach((li, i) => li.classList.toggle('on', i === o));
  $('#escalaObj i').style.setProperty('--k', o);
  const nombre = $('#objName'), fichas = $('.obj-fichas', pie2);
  nombre.classList.add('cambia'); fichas.classList.add('cambia');
  clearTimeout(oTimer);
  oTimer = setTimeout(() => {
    $('#objMeta').innerHTML = objetos[o][0];
    nombre.innerHTML = objetos[o][1].map(t => `<span>${t}</span>`).join('');
    $('#objCopy').textContent = objetos[o][2];
    $('#objSpecs').innerHTML = objetos[o][5].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    requestAnimationFrame(() => { nombre.classList.remove('cambia'); fichas.classList.remove('cambia'); });
  }, reduced.matches ? 0 : 360);
});

/* ---------- 014 · lo que se descubre ---------- */
const desc = $('#balance'), grafo = $('#grafo'), svg = $('.red-lineas', grafo);
const nodos = $$('.nodo', grafo), relatos = $$('.red-relato p', desc);
const enlaces = [['n-fuente', 'n-preg', 1], ['n-fuente', 'n-hip', 1], ['n-preg', 'n-hip', 1], ['n-fuente', 'n-hall', 2], ['n-hip', 'n-hall', 2], ['n-hall', 'n-inv1', 3], ['n-fuente', 'n-inv2', 3], ['n-hall', 'n-inv2', 3]];
function trazar() {
  const b = grafo.getBoundingClientRect();
  const c = cls => { const r = $('.' + cls, grafo); const q = { x: r.offsetLeft + r.offsetWidth / 2, y: r.offsetTop + r.offsetHeight / 2 }; return q; };
  svg.innerHTML = enlaces.map(([a, z, k]) => { const A = c(a), Z = c(z), m = (A.x + Z.x) / 2; return `<path pathLength="1" data-k="${k}" d="M${A.x} ${A.y} C ${m} ${A.y}, ${m} ${Z.y}, ${Z.x} ${Z.y}"/>`; }).join('');
  svg.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`);
  marcarRed(nActual, true);
}
let nActual = -1;
function marcarRed(n, forzar) {
  if (n === nActual && !forzar) return;
  nActual = n;
  nodos.forEach(el => el.classList.toggle('on', +el.dataset.paso <= n));
  $$('path', svg).forEach(pa => pa.classList.toggle('on', +pa.dataset.k <= n));
  relatos.forEach((r, i) => r.classList.toggle('on', i === n));
  $('#redN').textContent = `0${Math.max(0, n) + 1} / 04`;
  $('.escalon', desc).classList.toggle('vivo', n >= 0);
}
new ResizeObserver(trazar).observe(grafo);
escena(desc, p => marcarRed(Math.min(3, Math.floor(p * 4.2))));

/* ---------- modelos 3D: se montan cerca de su escena ---------- */
const montar = (sel, tipo, alListo) => {
  const cont = $(sel); if (!cont) return;
  new IntersectionObserver(([e], obs) => {
    if (!e.isIntersecting) return; obs.disconnect();
    import('./modelos/escena.js').then(({ montarModelo }) => alListo(montarModelo(cont, tipo))).catch(() => {});
  }, { rootMargin: '1800px' }).observe(cont);
};
montar('#floorView', 'piso', m => { piso = m; pedir(); });
montar('#despView', 'despiece', m => {
  despModelo = m; m.paso(Math.max(0, dActual));
  m.alEtiquetar(lista => {
    for (const { id, x, y, z } of lista) { const s = etiquetas.get(id); if (!s) continue; const W = s.parentElement.clientWidth; s.style.transform = `translate(${Math.min(x, W - s.offsetWidth - 60).toFixed(1)}px,${y.toFixed(1)}px)`; s.style.visibility = z < 1 ? 'visible' : 'hidden'; }
  });
});
montar('#familyView', 'familia', m => { familia = m; if (oActual >= 0) m.enfocar(objetos[oActual][3]); pedir(); });

pintar();
