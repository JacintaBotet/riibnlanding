// Plataforma y mesa de trabajo — V07.
// La plataforma real corre dentro de una pantalla limpia, a escala nítida (sin deformación).
// Cada paso del scroll cambia de vista; la mesa se arma entera con un solo gesto.
const url = path => new URL(path, import.meta.url).href;
const clamp = n => Math.min(1, Math.max(0, n));
const ease = n => 1 - Math.pow(1 - n, 3);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pasos = [
  ['Descubrir', '#/', 'Un catálogo de fuentes y de investigaciones compartidas.'],
  ['Buscar', '#/buscar/parasoles', 'Una búsqueda por «parasoles» cruza el catálogo con preguntas de la comunidad.'],
  ['Consultar', '#/fuente/A06', 'La ficha reúne autoría, procedencia y condiciones de consulta.'],
  ['Relacionar', '#/inv/testa', 'La misma fuente se incorpora a una investigación sobre la fachada de Testa.']
];
const fases = [
  ['Pregunta', 'Mora propone investigar los parasoles ausentes de la fachada.'],
  ['Hipótesis', 'Josefina registra una posible explicación en la mesa compartida.'],
  ['Fuente', 'Jacinta acerca los documentos del concurso de 1962.'],
  ['Hallazgo', 'La investigación publicada relaciona su ausencia con los recortes de presupuesto durante la obra.']
];
const pregunta = '¿Por qué nunca se instalaron los parasoles de Testa?';
const progreso = (sec, alto) => clamp(-sec.getBoundingClientRect().top / Math.max(1, sec.offsetHeight - alto));
const ico = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M2 2l4 18 5-6 8-1Z" fill="currentColor" stroke="#111" stroke-width="1.5"/></svg>';
const APP_W = 1440, APP_H = 900;

export function montarDigital(elemento) {
  elemento.insertAdjacentHTML('beforeend', `
    <section id="red" class="dg-seccion dg-red" aria-labelledby="dg-titulo-red">
      <div class="dg-sticky">
        <header class="cab dg-cab"><span>[CAP—02]&nbsp;&nbsp;&nbsp;/Plataforma digital</span><span>jacintabotet.github.io/riibn</span></header>
        <div class="dg-red-titulo"><h2 id="dg-titulo-red"><span>Entrar al</span><span>archivo.</span></h2></div>
        <div class="dg-equipo"><div class="dg-pantalla"><div class="dg-screen" inert><img class="dg-cover" src="${url('inicio.jpg')}" alt="Inicio de la plataforma RiiBN" loading="lazy"></div></div><i class="dg-pie"></i></div>
        <div class="dg-controls"><span class="dg-num">01</span><div class="dg-registro"><small class="dg-red-count">01 / 04</small><strong class="dg-red-paso">Descubrir</strong></div><p class="dg-caption">${pasos[0][2]}</p><ol class="dg-pasos" aria-hidden="true"><li class="on">Descubrir</li><li>Buscar</li><li>Consultar</li><li>Relacionar</li></ol></div>
      </div>
    </section>
    <section id="mesa" class="dg-seccion dg-mesa" aria-labelledby="dg-titulo-mesa">
      <div class="dg-sticky">
        <header class="cab dg-cab"><span>[CAP—03]&nbsp;&nbsp;&nbsp;/Mesa de trabajo</span><span>MB · JL · JB</span></header><div class="dg-mesa-head"><h2 id="dg-titulo-mesa"><span>Investigar</span> <span>en común.</span></h2></div>
        <div class="dg-studio">
          <figure class="dg-room"><img src="${url('../r/p-mesa-1400.webp')}" alt="Render de la mesa modular: tapa oscura en trapecio, pasacables circular y patas de aluminio con ruedas" loading="lazy"><figcaption>[P—01] /Mesa modular</figcaption></figure>
          <div class="dg-workspace">
            <div class="dg-desk-bar"><span>Mesa de trabajo</span><span>MB · JL · JB</span></div>
            <div class="dg-board">
              <svg class="dg-edges" aria-hidden="true"><path/><path/><path/></svg>
              <article class="dg-paper dg-question" data-node="0"><small>Pregunta</small><strong></strong></article>
              <article class="dg-paper dg-hyp" data-node="1"><small>Hipótesis 01</small><strong>Los parasoles se postergaron durante la obra por falta de presupuesto.</strong></article>
              <article class="dg-paper dg-source" data-node="2"><small>Fuente / 1962</small><img src="${url('app/media/660e07dbcd3b03a49b.jpeg')}" alt="Perspectiva del proyecto ganador del concurso de 1962" loading="lazy"><strong>Documentos del concurso</strong></article>
              <article class="dg-paper dg-finding" data-node="3"><small>Hallazgo</small><strong>Estaban en el proyecto ganador. Se eliminaron durante la obra.</strong></article>
              <span class="dg-cursor dg-c1" aria-hidden="true">${ico}<b>Mora</b></span><span class="dg-cursor dg-c2" aria-hidden="true">${ico}<b>Josefina</b></span><span class="dg-cursor dg-c3" aria-hidden="true">${ico}<b>Jacinta</b></span>
            </div>
          </div>
        </div>
        <div class="dg-foot"><div class="dg-fases">${fases.map((f, i) => `<div data-f="${i}"><small>0${i + 1}</small><strong>${f[0]}</strong><p>${f[1]}</p></div>`).join('')}</div></div>
      </div>
    </section>`);
  const $ = s => elemento.querySelector(s);
  const red = $('#red'), mesa = $('#mesa'), screen = $('.dg-screen'), pantalla = $('.dg-pantalla');
  const board = $('.dg-board'), papers = [...board.querySelectorAll('.dg-paper')];
  const paths = [...board.querySelectorAll('.dg-edges path')];
  const coords = [[.05, .07], [.47, .23], [.07, .55], [.58, .68]];
  let index = 0, frame, frameReady = false, pedido = false;

  /* ---------- plataforma ---------- */
  function escalar() {
    const k = pantalla.clientWidth / APP_W;
    screen.style.transform = `scale(${k})`;
    pantalla.style.height = (APP_H * k) + 'px';
  }
  function iniciar() {
    if (frame) return;
    frame = document.createElement('iframe');
    frame.title = 'Catálogo e investigaciones de RiiBN';
    frame.tabIndex = -1;
    frame.src = url('app/index.html?home' + pasos[index][1]);
    frame.addEventListener('load', () => {
      frameReady = true; screen.classList.add('dg-loaded');
      if (frame.contentWindow.location.pathname.endsWith('/index.html')) frame.contentWindow.location.replace(url('app/index.html' + pasos[index][1]));
    });
    screen.append(frame);
  }
  function elegir(i) {
    if (index === i) return;
    index = i;
    const ctr = $('.dg-controls');
    ctr.classList.add('cambia');
    setTimeout(() => {
      $('.dg-num').textContent = '0' + (i + 1);
      $('.dg-red-count').textContent = '0' + (i + 1) + ' / 04';
      $('.dg-red-paso').textContent = pasos[i][0];
      $('.dg-caption').textContent = pasos[i][2];
      ctr.classList.remove('cambia');
    }, reduced() ? 0 : 280);
    elemento.querySelectorAll('.dg-pasos li').forEach((li, k) => li.classList.toggle('on', k === i));
    screen.classList.add('pasa'); setTimeout(() => screen.classList.remove('pasa'), 700);
    if (frameReady) {
      const app = frame.contentWindow;
      if (app.location.pathname.endsWith('/index.html')) app.location.replace(url('app/index.html' + pasos[i][1]));
    }
  }

  /* ---------- mesa: una sola secuencia ---------- */
  let t0 = 0, jugando = false, vistaMesa = false, loop = 0;
  function posicionar(i, x, y) {
    const n = papers[i], w = board.clientWidth, h = board.clientHeight;
    x = Math.max(0, Math.min(w - n.offsetWidth, x)); y = Math.max(0, Math.min(h - n.offsetHeight, y));
    n.style.left = x + 'px'; n.style.top = y + 'px';
    return [x + n.offsetWidth / 2, y + n.offsetHeight / 2];
  }
  function dibujarMesa(t) {
    loop = 0;
    if (!vistaMesa) return;
    const edad = jugando ? (reduced() ? 99 : (t - t0) / 1000) : 0;
    const w = board.clientWidth, h = board.clientHeight;
    // 0–1 s pregunta; 1 s hipótesis; 1,8 s fuente; 2,6 s hallazgo; las líneas se trazan detrás.
    const aparece = [0, 1.0, 1.8, 2.6].map(s => clamp((edad - s) / .5));
    const tipeo = clamp(edad / .95);
    const txt = pregunta.slice(0, Math.max(1, Math.ceil(pregunta.length * tipeo)));
    const q = papers[0].lastElementChild; if (q.textContent !== txt) q.textContent = txt;
    const centros = papers.map((n, i) => {
      const a = ease(aparece[i]);
      n.style.opacity = a; n.style.transform = `translateY(${(1 - a) * 24}px) scale(${.94 + a * .06})`;
      const desliz = i === 2 ? (1 - a) * w * .18 : 0;
      return posicionar(i, coords[i][0] * w + desliz, coords[i][1] * h);
    });
    [[0, 1], [1, 2], [2, 3]].forEach(([a, b], j) => {
      const [x, y] = centros[a], [ex, ey] = centros[b], m = (x + ex) / 2;
      paths[j].setAttribute('d', `M ${x} ${y} C ${m} ${y}, ${m} ${ey}, ${ex} ${ey}`);
      paths[j].setAttribute('pathLength', '1');
      paths[j].style.strokeDashoffset = String(1 - ease(clamp((edad - [1.2, 2.0, 2.8][j]) / .6)));
    });
    const fase = edad < 1 ? 0 : edad < 1.8 ? 1 : edad < 2.6 ? 2 : 3;
    elemento.querySelectorAll('.dg-fases>div').forEach((d, k) => d.classList.toggle('on', jugando && k <= fase));
    papers.forEach((n, k) => n.classList.toggle('dg-selected', jugando && k === fase));
    // Los cursores no se quedan quietos: recorren las notas, cada uno a su ritmo.
    const s = t / 1000;
    [...board.querySelectorAll('.dg-cursor')].forEach((c, i) => {
      const ciclo = [[0, 1, 3], [1, 0, 2], [2, 3, 1]][i];
      const tramo = (s * (.32 + i * .07) + i * .4) % ciclo.length, a = Math.floor(tramo), f = ease(clamp((tramo - a) * 1.6));
      const [x1, y1] = centros[ciclo[a]], [x2, y2] = centros[ciclo[(a + 1) % ciclo.length]];
      const x = x1 + (x2 - x1) * f + Math.sin(s * 1.7 + i) * 14, y = y1 + (y2 - y1) * f + Math.cos(s * 1.3 + i * 2) * 10;
      c.style.transform = `translate(${Math.min(w - 80, Math.max(4, x)).toFixed(1)}px,${Math.min(h - 30, Math.max(4, y + 12)).toFixed(1)}px)`;
      c.style.opacity = jugando && edad > .3 + i * .5 ? 1 : 0;
    });
    if (!reduced()) loop = requestAnimationFrame(dibujarMesa);
  }
  new IntersectionObserver(([e]) => { vistaMesa = e.isIntersecting; if (vistaMesa && !loop) loop = requestAnimationFrame(dibujarMesa); }).observe(mesa);

  function pintar() {
    pedido = false;
    const r = red.getBoundingClientRect();
    if (r.bottom >= 0 && r.top <= innerHeight) {
      const p = progreso(red, red.firstElementChild.offsetHeight);
      red.classList.toggle('abierto', p > .03);
      if (p > .0 || r.top < innerHeight) iniciar();
      elegir(p < .3 ? 0 : p < .55 ? 1 : p < .78 ? 2 : 3);
    }
    const m = mesa.getBoundingClientRect();
    if (m.top < innerHeight * .35 && !jugando) { jugando = true; t0 = performance.now(); mesa.classList.add('jugando'); }
    if (m.top > innerHeight * .9 && jugando) { jugando = false; mesa.classList.remove('jugando'); }
  }
  const pedir = () => { if (!pedido) { pedido = true; requestAnimationFrame(pintar); } };
  addEventListener('scroll', pedir, { passive: true });
  new ResizeObserver(() => { escalar(); pedir(); }).observe(pantalla);
  escalar(); pintar();
}
