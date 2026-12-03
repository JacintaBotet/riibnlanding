import * as THREE from './motor.js';
import { GLTFLoader, MeshoptDecoder, RoomEnvironment } from './motor.js';

const base = new URL('.', import.meta.url);
const nombres = ['mesa', 'panel_desplegable', 'carrito', 'carrito_conpantalla'];
const orden = [[-1.35, 1.15], [-2.65, -1.15], [1.12, 1.10], [2.43, -1.22]];
const nombresAccesibles = ['Mesa modular','Panel desplegable','Carrito bibliográfico','Carrito con pantalla y pizarra'];
const escalasPiso = [100, 62, 46, 52, 40];
const focos = [[81, 1.4, 44.5], [81, 1, 63], [90, 0.4, 36], [85, 0.3, 22], [80, 0.2, 7.2]];
const direccion = new THREE.Vector3();
const objetivo = new THREE.Vector3();
const destino = new THREE.Vector3();
const caja = new THREE.Box3();
const medida = new THREE.Vector3();
const medio = new THREE.Vector3();

const PALETA = [[.988,.941,.553],[.835,.553,.392],[.627,.776,.8],[.157,.357,.353]];
// Maqueta: todo pasa a blanco papel; sólo la zona encendida conserva su color y tiñe el piso.
function iluminarZona(material, zona) {
  const nombre = material.name || '';
  const vidrioRecinto = nombre.startsWith('Vidrio acustico laminado');
  const suelo = nombre.startsWith('BN Piso') || nombre.startsWith('BN Madera');
  const vidrio = nombre.startsWith('Degrade Vidrio') || nombre.includes('Vidrio laminado');
  if (material.transmission !== undefined) material.transmission = 0;
  if (vidrio || vidrioRecinto) { material.transparent = true; material.opacity = .22; material.depthWrite = false; }
  if (suelo) { material.polygonOffset = true; material.polygonOffsetFactor = 1; material.polygonOffsetUnits = 1; }
  material.onBeforeCompile = shader => {
    shader.uniforms.pesosZona = zona;
    shader.vertexShader = 'varying vec2 vPlanta; varying float vNormalVertical;\n' + shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvPlanta = (modelMatrix * vec4(transformed, 1.0)).xz; vNormalVertical=normal.y;'
    );
    shader.fragmentShader = 'varying vec2 vPlanta; varying float vNormalVertical; uniform vec4 pesosZona;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      ${vidrioRecinto ? 'if(abs(vNormalVertical)>.9) discard;' : ''}
      float recinto = step(0.0, vPlanta.y) * step(vPlanta.y, 14.2 - 0.51 * abs(vPlanta.x - 81.0)) * step(abs(vPlanta.x - 81.0), 20.2);
      float envolvente = step(vPlanta.y, max(17.4 + .36 * abs(vPlanta.x - 85.0), 34.0 - abs(vPlanta.x - 63.0) * .86));
      float telon = min(min(distance(vPlanta,vec2(99.35,31.6)),distance(vPlanta,vec2(66.95,36.2))),min(min(distance(vPlanta,vec2(55.95,36.2)),distance(vPlanta,vec2(61.35,42.35))),min(distance(vPlanta,vec2(104.95,36.2)),distance(vPlanta,vec2(93.95,36.2)))));
      int sector = recinto > .5 ? 3 : telon < 2.75 ? 1 : envolvente > .5 ? 2 : 0;
      vec3 tono = sector==3 ? vec3(${PALETA[3]}) : sector==2 ? vec3(${PALETA[2]}) : sector==1 ? vec3(${PALETA[1]}) : vec3(${PALETA[0]});
      float luz = pesosZona[sector];
      float l = dot(outgoingLight, vec3(.2126,.7152,.0722));
      vec3 maqueta = mix(vec3(l*1.15), vec3(.93,.925,.91), .52);
      ${suelo ? 'vec3 encendido = tono * (.82 + l*.3);' : 'vec3 encendido = outgoingLight;'}
      outgoingLight = mix(maqueta, encendido, luz);
      #include <opaque_fragment>`
    );
  };
  material.customProgramCacheKey = () => (vidrioRecinto ? 'v' : suelo ? 's' : 'm') + '-riibn-maqueta';
}

const clamp = n => Math.min(1, Math.max(0, Number(n) || 0));

const CAPAS = [
  {id:'techo', mats:['Degrade Alu crudo cepillado','Glass','BN Carpinteria','Cielorraso'], alza:[0,26,26,26], fuera:true},
  {id:'alucobond', mats:['Alucobond Celeste','Alucobond Verde'], alza:[0,0,21,21]},
  {id:'fenolico', mats:['Degrade Fenolico'], alza:[0,0,15.8,15.8]},
  {id:'lana', mats:['Degrade Lana de vidrio'], alza:[0,0,10.6,10.6]},
  {id:'yeso', mats:['Degrade Placa de yeso','Degrade Junta'], alza:[0,0,5.3,5.3]},
  {id:'huevera', mats:['Huevera celeste','Huevera verde'], alza:[0,0,0,0]},
  {id:'vidrio', mats:['Vidrio acustico laminado'], alza:[0,0,26.5,30]}
];
const memoria = new Map();
function leerBytes(nombre){
  if(!memoria.has(nombre)) memoria.set(nombre, import(new URL('datos/'+nombre+'.js',base).href).then(({default:b64})=>{
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for(let k=0;k<bin.length;k++) bytes[k]=bin.charCodeAt(k);
    return bytes;
  }));
  return memoria.get(nombre);
}
const capaDe = nombre => CAPAS.find(c => c.mats.some(m => nombre.startsWith(m)));

export function montarModelo(contenedor, tipo = 'familia') {
  const despiece = tipo === 'despiece';
  const piso = tipo === 'piso' || despiece;
  let paso = 0, entrada = -1;
  const capas = new Map(CAPAS.map(c => [c.id, {def:c, mallas:[], actual:0, caja:new THREE.Box3()}]));
  let seleccionado = nombres.includes(tipo) ? tipo : 'familia';
  let progreso = 0, zona = -1, giroUsuario = 0, arrastre = null;
  let ancho = 0, alto = 0, raf = 0, ultimo = 0, cerca = false, visible = false;
  let cargando = false, descartado = false, primera = true;
  const reducir = matchMedia('(prefers-reduced-motion: reduce)');
  const modelos = new Map();
  const uniformeZona = {value:new Float32Array([1,1,1,1])};
  const pesosDestino = new Float32Array(4);
  const centro = new THREE.Vector3();
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(despiece ? 26 : piso ? 30 : 33, 1, piso ? 1.5 : .035, piso ? 700 : 900);
  const lona = document.createElement('canvas');
  lona.setAttribute('role','img');
  lona.setAttribute('aria-label',piso ? 'Axonometría del quinto piso de la Biblioteca Nacional' : 'Familia de mobiliario RiiBN en su escala relativa original');
  lona.style.cssText = 'display:block;width:100%;height:100%;opacity:0;transition:opacity .55s;pointer-events:none';
  if(piso)lona.style.transition='none';
  const poster = document.createElement('img');
  poster.loading = 'lazy';
  poster.alt = lona.getAttribute('aria-label');
  poster.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain';
  const mostrarPoster = () => {
    const nombre = piso ? (zona < 0 ? 'piso' : 'zona-'+zona) : seleccionado;
    poster.src = new URL(nombre+'.webp', base).href;
  };
  mostrarPoster();
  contenedor.append(poster,lona);
  lona.style.display = 'none';
  lona.addEventListener('webglcontextlost', () => {
    if(descartado)return;
    contenedor.dataset.modelo = 'alternativa';
    cancelAnimationFrame(raf);
    raf=0;
    lona.style.display='none';
    mostrarPoster();
    poster.style.display='block';
  });
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let renderer, entorno, suelo, luz;
  const iniciar = () => {
    const opciones = {alpha:true, antialias:true, powerPreference:'high-performance'};
    const context = lona.getContext('webgl2', opciones);
    if(!context)throw new Error('WebGL no disponible');
    renderer = new THREE.WebGLRenderer({...opciones,canvas:lona,context});
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .86;
    renderer.transmissionResolutionScale = .7;
    renderer.shadowMap.enabled = !piso;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.type = THREE.VSMShadowMap;
    const generador = new THREE.PMREMGenerator(renderer);
    const habitacion = new RoomEnvironment();
    entorno = generador.fromScene(habitacion,.045);
    habitacion.dispose();
    generador.dispose();
    escena.environment = entorno.texture;
    escena.environmentIntensity = .57;
    escena.add(new THREE.HemisphereLight(0xfffcf3,0x636a64,.51));
    luz = new THREE.DirectionalLight(0xfff6e8,1.95);
    luz.position.set(-4,9,5);
    escena.add(luz);
    if (!piso) {
      luz.castShadow = true;
      Object.assign(luz.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.1,far:22});
      luz.shadow.camera.updateProjectionMatrix();
      luz.shadow.mapSize.set(1024,1024);
      luz.shadow.radius = 3.5;
      luz.shadow.blurSamples = 8;
      luz.shadow.normalBias = .009;
      suelo = new THREE.Mesh(new THREE.PlaneGeometry(32,32),new THREE.ShadowMaterial({opacity:.14,depthWrite:false}));
      suelo.rotation.x = -Math.PI/2;
      suelo.receiveShadow = true;
      suelo.position.y = -.003;
      escena.add(suelo);
    }
    dimensionar();
  };

  function dimensionar() {
    ancho = Math.max(1,contenedor.clientWidth);
    alto = Math.max(1,contenedor.clientHeight);
    if (renderer) renderer.setSize(ancho,alto,false);
    camara.aspect = ancho / alto;
    camara.updateProjectionMatrix();
    pedirFrame();
  }
  function retirar(arbol) {
    const materiales = new Set(), texturas = new Set();
    arbol.traverse(obj => {
      obj.geometry?.dispose();
      if(obj.material) for(const m of [].concat(obj.material)) materiales.add(m);
    });
    materiales.forEach(m => {
      Object.values(m).forEach(v => { if(v?.isTexture) texturas.add(v); });
      m.dispose();
    });
    texturas.forEach(t => { t.dispose(); t.source?.data?.close?.(); });
  }
  async function cargar() {
    if (descartado || cargando) return;
    cargando = true;
    try {
      iniciar();
      const piezas = piso ? ['todo'] : nombres.includes(tipo) ? [tipo] : nombres;
      await Promise.all(piezas.map(async nombre => {
        const bytes = await leerBytes(nombre);
        const gltf = await new Promise((ok,mal)=>loader.parse(bytes.buffer.slice(0),base,ok,mal));
        const grupo = gltf.scene;
        if(descartado){retirar(grupo);return;}
        const indice = nombres.indexOf(nombre);
        grupo.traverse(m => {
          if(!m.isMesh) return;
          m.castShadow = !piso;
          m.receiveShadow = !piso;
          if(despiece){
            const c = capaDe(m.material.name||'');
            if(c){ const capa = capas.get(c.id); capa.mallas.push(m); m.userData.y0 = m.position.y; if(c.fuera){m.material.transparent=true;} }
            else iluminarZona(m.material, uniformeZona);
          } else if(piso){ if(/^(Degrade Alu crudo|Cielorraso|Glass$)/.test(m.material.name||'')){ m.visible=false; } iluminarZona(m.material, uniformeZona); }
        });
        grupo.updateMatrixWorld(true);
        caja.setFromObject(grupo,true);
        caja.getCenter(medio);
        caja.getSize(medida);
        if(!piso) {
          if(nombre === "carrito"){
            grupo.rotation.y = Math.PI + 1.02;
            grupo.updateMatrixWorld(true);
            caja.setFromObject(grupo,true).getCenter(medio);
          }
          grupo.position.set(orden[indice][0]-medio.x, -caja.min.y, orden[indice][1]-medio.z);
          // Traslación de exposición en metros: los cuatro modelos conservan su escala.
          grupo.updateMatrixWorld(true);
        }
        if(despiece) for(const capa of capas.values()){ capa.caja.makeEmpty(); for(const m of capa.mallas) capa.caja.expandByObject(m,true); }
        if(!piso){ grupo.userData.y0 = grupo.position.y; grupo.userData.base = {x:grupo.position.x, z:grupo.position.z, ry:grupo.rotation.y}; }
        modelos.set(nombre,{grupo,altura:medida.y,ancho:medida.x,fondo:medida.z});
        escena.add(grupo);
      }));
      if(descartado) return;
      renderer.shadowMap.needsUpdate = true;
      contenedor.dataset.modelo = 'listo';
      pedirFrame();
    } catch(error) {
      if(descartado) return;
      contenedor.dataset.modelo = 'alternativa';
      mostrarPoster();
      poster.style.display='block';
      lona.style.display='none';
    }
  }

  let deriva = 0, orbita = 0, corrimiento = 0;
  function encuadrar() {
    let azimut, elevacion, distancia;
    if(despiece){
      const vistas=[[81,1,40,118,-.62,.62],[81,3,30,104,-.56,.70],[80,11,18,112,-.50,.42],[78,15,8,98,-.42,.40]];
      const v=vistas[Math.min(3,paso)];
      pesosDestino.fill(1);
      objetivo.set(v[0],v[1],v[2]);
      azimut=v[4]+deriva; elevacion=v[5];
      distancia=v[3]*Math.max(1,1.5/camara.aspect);
    }else if(piso){
      const indice = zona + 1;
      const v = focos[indice];
      objetivo.set(v[0],v[1],v[2]);
      for(let i=0;i<4;i++) pesosDestino[i] = indice===0 || i===indice-1 ? 1 : 0;
      azimut = -.48 + indice*.07 + deriva*.5;
      elevacion = indice===0 ? .95 : 1.0;
      distancia = escalasPiso[indice] * Math.max(1, 1.37/camara.aspect) * 1.38;
    }else if(seleccionado==='familia'){
      objetivo.set(-.08,.77,0);
      azimut = .16 + .12*progreso + deriva;
      elevacion = .30 + .025*progreso;
      distancia = Math.max(6.7, 8.35/(camara.aspect*2*Math.tan(THREE.MathUtils.degToRad(camara.fov/2)))) + .25;
    }else{
      const i = nombres.indexOf(seleccionado), m = modelos.get(seleccionado);
      if(!m)return;
      objetivo.set(0,m.altura*.5,0);
      azimut = [.55,.50,.65,.60][i] + .27 * progreso + deriva*.6 + orbita;
      elevacion = [.48,.31,.35,.30][i];
      const span = Math.hypot(m.ancho * Math.cos(azimut),m.fondo * Math.sin(azimut)) * 1.21;
      const vertical = m.altura*Math.cos(elevacion) + m.fondo*.48*Math.sin(elevacion);
      distancia = Math.max(vertical,span/camara.aspect)*1.48/(2*Math.tan(THREE.MathUtils.degToRad(camara.fov/2))) + .35;
    }
    azimut += giroUsuario;
    direccion.set(Math.sin(azimut)*Math.cos(elevacion),Math.sin(elevacion),Math.cos(azimut)*Math.cos(elevacion));
    destino.copy(objetivo).addScaledVector(direccion,distancia);
  }
  function pedirFrame(continuar=false){
    if(descartado || !visible || raf || !renderer || contenedor.dataset.modelo!=='listo')return;
    if(piso){
      if(document.hidden)return;
      if(!continuar)ultimo=performance.now();
    }
    raf=requestAnimationFrame(dibujar);
  }
  function dibujar(t){
    raf=0;
    if(!visible||descartado)return;
    const delta = Math.min(.25,(t-ultimo)/1000);
    ultimo=t;
    if(!reducir.matches) deriva = Math.sin(t/1000*.11)*.10;
    encuadrar();
    let enMovimiento = !reducir.matches;
    const factor = primera || reducir.matches ? 1 : 1-Math.exp(-Math.max(0,delta)*(piso && !despiece ? 2.2 : 4.5));
    let colorEnMovimiento=false;
    if(piso){
      const pesos = uniformeZona.value;
      for(let i=0;i<4;i++){
        const diferencia=pesosDestino[i]-pesos[i];
        pesos[i]=Math.abs(diferencia)<.002 ? pesosDestino[i] : pesos[i]+factor*diferencia;
        colorEnMovimiento ||= Math.abs(pesos[i]-pesosDestino[i])>.001;
      }
    }
    camara.position.lerp(destino,factor);
    centro.lerp(objetivo,factor);
    camara.lookAt(centro);
    if(!piso){
      // Cada pieza se aísla: la elegida va al centro y la cámara la rodea; las demás salen de cuadro.
      if(seleccionado!=='familia' && !reducir.matches) orbita += delta*.32;
      const f = reducir.matches ? 1 : 1-Math.exp(-delta*2.6);
      for(const [n,m] of modelos){
        const g = m.grupo, b = g.userData.base; if(!b) continue;
        let tx = b.x, tz = b.z;
        if(seleccionado!=='familia'){
          const o = orden[nombres.indexOf(n)];
          if(n===seleccionado){ tx = b.x - o[0]; tz = b.z - o[1]; }
          else { tx = b.x*2.6 + (b.x>=0 ? 7 : -7); tz = b.z - 4; }
        }
        g.position.x += (tx-g.position.x)*f; g.position.z += (tz-g.position.z)*f;
        let caida = 0, vuelta = 0;
        if(entrada>=0){
          const edad=(t-entrada)/1000, k=Math.min(1,Math.max(0,(edad-nombres.indexOf(n)*.22)/1.1)), e=1-Math.pow(1-k,3);
          caida=(1-e)*1.8; vuelta=(1-e)*.9;
        }
        g.position.y = (g.userData.y0||0) + caida;
        g.rotation.y = b.ry + vuelta*.4;
        g.visible = seleccionado==='familia' || n===seleccionado || Math.abs(g.position.x) < 12;
      }
      if(entrada>=0 && (t-entrada)/1000>2.4) entrada=-2;
      renderer.shadowMap.needsUpdate = true;
    }
    if(despiece){
      const f = reducir.matches ? 1 : 1-Math.exp(-delta*3.2);
      for(const capa of capas.values()){
        const meta = capa.def.alza[Math.min(3,paso)];
        capa.actual += (meta-capa.actual)*f;
        for(const m of capa.mallas){ m.position.y = m.userData.y0 + capa.actual; if(capa.def.fuera){ m.material.opacity = Math.max(0,1-capa.actual/14); m.visible = m.material.opacity>.02; } }
      }
      if(etiquetar) etiquetar(proyectar());
    }
    if(!piso){
      const meta = seleccionado!=='familia' && ancho>900 ? ancho*.15 : 0;
      corrimiento += (meta-corrimiento)*(reducir.matches ? 1 : 1-Math.exp(-delta*2.6));
      camara.setViewOffset(ancho,alto,corrimiento,0,ancho,alto);
    }
    lona.style.display='block';
    renderer.render(escena,camara);
    poster.style.display='none';
    lona.style.opacity='1';
    primera=false;
    if(enMovimiento || colorEnMovimiento || camara.position.distanceToSquared(destino)>.000005 || centro.distanceToSquared(objetivo)>.000005)pedirFrame(true);
  }
  const proximidad = new IntersectionObserver(([e])=>{cerca=e.isIntersecting;if(cerca)cargar();},{rootMargin:'1600px'});
  const visibilidad = new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(visible){if(!piso&&entrada===-1&&!reducir.matches)entrada=performance.now();pedirFrame();}});
  const refrescarPiso = () => pedirFrame();
  if(piso){
    reducir.addEventListener('change',refrescarPiso);
    document.addEventListener('visibilitychange',refrescarPiso);
  }
  const tamanio = new ResizeObserver(dimensionar);
  proximidad.observe(contenedor);
  visibilidad.observe(contenedor);
  tamanio.observe(contenedor);
  let etiquetar = null;
  const punto = new THREE.Vector3();
  function proyectar(){
    const out=[];
    for(const capa of capas.values()){
      if(capa.caja.isEmpty()) continue;
      const c=capa.caja;
      punto.set(c.min.x+(c.max.x-c.min.x)*.97, c.max.y+capa.actual-.4, c.min.z+(c.max.z-c.min.z)*.42).project(camara);
      out.push({id:capa.def.id,x:(punto.x*.5+.5)*ancho,y:(-punto.y*.5+.5)*alto,z:punto.z});
    }
    return out;
  }
  return {
    paso(n){ paso=Math.max(0,Math.min(3,n|0)); pedirFrame(); },
    alEtiquetar(fn){ etiquetar=fn; },
    actualizar(p,z=-1){
      const avance=clamp(p);
      if(piso){
        const siguiente=Number.isFinite(z) ? Math.max(-1,Math.min(3,Math.trunc(z))) : -1;
        if(zona===siguiente && (avance===progreso || reducir.matches)){
          progreso=avance;
          return;
        }
        if(zona!==siguiente){
          zona=siguiente;
          if(contenedor.dataset.modelo!=='listo')mostrarPoster();
        }
      }
      progreso=avance;
      pedirFrame();
    },
    enfocar(nombre){
      if(piso || !(nombre==='familia'||nombres.includes(nombre))||seleccionado===nombre)return;
      seleccionado=nombre;giroUsuario=0;
      lona.setAttribute('aria-label',nombresAccesibles[nombres.indexOf(nombre)]||'Familia completa de mobiliario RiiBN');
      if(contenedor.dataset.modelo!=='listo')mostrarPoster();
      pedirFrame();
    },
    liberar(){
      descartado=true;
      if(piso){
        reducir.removeEventListener('change',refrescarPiso);
        document.removeEventListener('visibilitychange',refrescarPiso);
      }
      cancelAnimationFrame(raf);proximidad.disconnect();visibilidad.disconnect();tamanio.disconnect();
      retirar(escena);entorno?.dispose();renderer?.dispose();lona.remove();poster.remove();
    }
  };
}
