/* Ubicación de Betania en 3D: imagen satelital sobre el relieve real y los lugares cercanos de OpenStreetMap.
   Metros locales con centro en Betania: x hacia el este, z hacia el sur, y la altura. */
import * as THREE from 'three';

const $ = s => document.querySelector(s);
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Centro de Betania: promedio de los contornos de las etapas (betania-3d/data.js), como en betania-360/herramientas/lugares.py.
const LAT0 = 3.224043, LON0 = -76.557421;
const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110574;
const metros = (lat, lon) => [(lon - LON0) * KX, (LAT0 - lat) * KY];
const km = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} km`;

const CAT = {
  educacion: ['Educación', '#f4b740', 'M3 9.5 12 5l9 4.5-9 4.5zM7 11.5v4c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5v-4'],
  salud: ['Salud', '#ff7b6e', 'M12 6v12M6 12h12'],
  compras: ['Compras', '#79e3d2', 'M6 8h12l-1 11H7zM9.5 8V7a2.5 2.5 0 0 1 5 0v1'],
  comida: ['Restaurantes', '#ffad6b', 'M8 4v16M6 4v4a2 2 0 0 0 4 0V4M16 20V4c-2 1-3 3.5-3 6.5h3'],
  servicios: ['Servicios', '#a6cbff', 'M4 10l8-5 8 5M6 10v7M10 10v7M14 10v7M18 10v7M4 19h16'],
  recreacion: ['Recreación', '#c6f07a', 'M12 20v-5M12 4l5 7h-3l3 4H7l3-4H7z'],
};
const TIPO = { school: 'Colegio', kindergarten: 'Jardín infantil', university: 'Universidad', college: 'Universidad', hospital: 'Hospital',
  clinic: 'Clínica', pharmacy: 'Droguería', supermarket: 'Supermercado', department_store: 'Almacén', mall: 'Centro comercial',
  restaurant: 'Restaurante', cafe: 'Café', fast_food: 'Comida rápida', bank: 'Banco', fuel: 'Estación de servicio', police: 'Policía',
  fire_station: 'Bomberos', townhall: 'Alcaldía', place_of_worship: 'Iglesia', park: 'Parque', sports_centre: 'Centro deportivo',
  stadium: 'Estadio', swimming_pool: 'Piscina' };
const icono = c => `<i class="icono" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${CAT[c][2]}"/></svg></i>`;

const lugares = window.BETANIA_UBICACION.lugares.map(([cat, tipo, nombre, lat, lon], i) =>
  ({ i, cat, tipo, nombre, lat, lon, d: Math.hypot(...metros(lat, lon)) }));
const porDistancia = [...lugares].sort((a, b) => a.d - b.d);
let activo = null, mapa = null;

// Panel: cómo llegar, filtros y lista (funciona aunque el mapa 3D no cargue).
$('#como').href = `https://www.google.com/maps/dir/?api=1&destination=${LAT0},${LON0}`;
$('#waze').href = `https://waze.com/ul?ll=${LAT0},${LON0}&navigate=yes`;
$('#filtros').innerHTML = [['todo', 'Todo', '#fff'], ...Object.entries(CAT).map(([k, [n, c]]) => [k, n, c])]
  .map(([k, n, c]) => `<button type="button" data-filtro="${k}" aria-pressed="false" style="--c:${c}"><i></i>${n}</button>`).join('');
function filtrar(k) {
  for (const b of $('#filtros').children) b.setAttribute('aria-pressed', b.dataset.filtro === k);
  $('#lista').innerHTML = porDistancia.filter(l => k === 'todo' || l.cat === k).map(l => `<li><button type="button" data-i="${l.i}"
    style="--c:${CAT[l.cat][1]}" aria-current="${l === activo}">${icono(l.cat)}<span><b>${esc(l.nombre)}</b><small>${TIPO[l.tipo]} · ${km(l.d)}</small></span></button></li>`).join('');
  for (const l of lugares) l.el?.classList.toggle('oculto', k !== 'todo' && l.cat !== k);
}
$('#filtros').onclick = e => { const b = e.target.closest('button'); if (b) filtrar(b.dataset.filtro); };
$('#lista').onclick = e => { const b = e.target.closest('button'); if (b) seleccionar(lugares[b.dataset.i]); };
filtrar('todo');

function seleccionar(l) {
  activo = l;
  const d = $('#detalle');
  d.style.setProperty('--c', CAT[l.cat][1]);
  $('#d-tipo').textContent = `${CAT[l.cat][0]} · ${TIPO[l.tipo]}`;
  $('#d-nombre').textContent = l.nombre;
  $('#d-dist').textContent = `A ${km(l.d)} de Betania en línea recta.`;
  $('#d-como').href = `https://www.google.com/maps/dir/?api=1&origin=${LAT0},${LON0}&destination=${l.lat},${l.lon}`;
  d.hidden = false;
  for (const b of $('#lista').querySelectorAll('button')) b.setAttribute('aria-current', +b.dataset.i === l.i);
  for (const o of lugares) o.el?.classList.toggle('activo', o === l);
  mapa?.enfocar(l);
}
function soltar() {
  activo = null;
  $('#detalle').hidden = true;
  for (const b of $('#lista').querySelectorAll('[aria-current=true]')) b.setAttribute('aria-current', false);
  for (const o of lugares) o.el?.classList.remove('activo');
  mapa?.centrar();
}
$('#cerrar').onclick = soltar;
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#detalle').hidden) soltar(); });

// Teselas web (Mercator): satélite de Esri y relieve Terrarium de Mapzen, unidas en un lienzo.
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const RELIEVE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const REGION = [-76.66, 3.17, -76.48, 3.42], NUCLEO = [-76.585, 3.198, -76.525, 3.28]; // [oeste, sur, este, norte]
const EXAGERACION = 1.3;
const tx = (lon, z) => (lon + 180) / 360 * 2 ** z;
const ty = (lat, z) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z;
const imagen = url => new Promise((ok, mal) => Object.assign(new Image(), { crossOrigin: 'anonymous', onload: e => ok(e.target), onerror: mal, src: url }));

async function mosaico(plantilla, z, [w, s, e, n], relleno) {
  const x0 = Math.floor(tx(w, z)), x1 = Math.floor(tx(e, z)), y0 = Math.floor(ty(n, z)), y1 = Math.floor(ty(s, z));
  const lienzo = Object.assign(document.createElement('canvas'), { width: (x1 - x0 + 1) * 256, height: (y1 - y0 + 1) * 256 });
  const ctx = lienzo.getContext('2d', { willReadFrequently: !!relleno });
  if (relleno) { ctx.fillStyle = relleno; ctx.fillRect(0, 0, lienzo.width, lienzo.height); }
  const tareas = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    tareas.push(imagen(plantilla.replace('{z}', z).replace('{x}', x).replace('{y}', y)).then(i => ctx.drawImage(i, (x - x0) * 256, (y - y0) * 256)));
  }
  if ((await Promise.allSettled(tareas)).every(t => t.status === 'rejected')) throw new Error('No cargó ninguna tesela de ' + plantilla);
  return { lienzo, ctx, u: lon => (tx(lon, z) - x0) * 256, v: lat => (ty(lat, z) - y0) * 256 };
}
// Altura en metros, interpolada entre píxeles Terrarium: (R·256 + G + B/256) − 32768.
function relieve(m) {
  const W = m.lienzo.width, H = m.lienzo.height, p = m.ctx.getImageData(0, 0, W, H).data;
  const h = (x, y) => { const i = (Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4; return p[i] * 256 + p[i + 1] + p[i + 2] / 256 - 32768; };
  return (lat, lon) => {
    const x = m.u(lon) - .5, y = m.v(lat) - .5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    return (h(x0, y0) * (1 - fx) + h(x0 + 1, y0) * fx) * (1 - fy) + (h(x0, y0 + 1) * (1 - fx) + h(x0 + 1, y0 + 1) * fx) * fy;
  };
}
// Bordes del lienzo a transparente, para que el mapa se funda con el cielo.
function desvanecer(m, [w, s, e, n], f) {
  const c = m.ctx, x0 = m.u(w), x1 = m.u(e), y0 = m.v(n), y1 = m.v(s);
  c.globalCompositeOperation = 'destination-in';
  for (const g of [c.createLinearGradient(x0, 0, x1, 0), c.createLinearGradient(0, y0, 0, y1)]) {
    g.addColorStop(0, '#0000'); g.addColorStop(f, '#000'); g.addColorStop(1 - f, '#000'); g.addColorStop(1, '#0000');
    c.fillStyle = g; c.fillRect(0, 0, m.lienzo.width, m.lienzo.height);
  }
  c.globalCompositeOperation = 'source-over';
}

async function iniciarMapa() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const escena = new THREE.Scene(), camara = new THREE.PerspectiveCamera(42, 1, 30, 200000);
  escena.fog = new THREE.Fog(0xd9d6c9, 15000, 45000);

  const [satelite, dem] = await Promise.all([mosaico(ESRI, 13, REGION), mosaico(RELIEVE, 11, REGION, 'rgb(131,232,0)')]); // relleno: 1000 m
  const altura = relieve(dem), h0 = altura(LAT0, LON0);
  const alto = (lat, lon) => (altura(lat, lon) - h0) * EXAGERACION;
  const sobre = (x, z, dy) => alto(LAT0 - z / KY, LON0 + x / KX) + dy;

  function suelo(caja, cols, filas, m, borde, elevar) {
    const [w, s, e, n] = caja, [x0, z0] = metros(n, w), [x1, z1] = metros(s, e);
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, cols, filas).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position, uv = g.attributes.uv, W = m.lienzo.width, H = m.lienzo.height;
    for (let i = 0; i < p.count; i++) {
      const lon = LON0 + p.getX(i) / KX, lat = LAT0 - p.getZ(i) / KY;
      p.setY(i, alto(lat, lon) + elevar);
      uv.setXY(i, m.u(lon) / W, 1 - m.v(lat) / H);
    }
    g.computeVertexNormals();
    desvanecer(m, caja, borde);
    const t = new THREE.CanvasTexture(m.lienzo);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: !elevar,
      polygonOffset: !!elevar, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }
  escena.add(suelo(REGION, 160, 220, satelite, .06, 0));
  // La imagen detallada de Betania y Jamundí llega después y aparece suave, sin frenar el vuelo de llegada.
  let cerca = null;
  mosaico(ESRI, 15, NUCLEO).then(m => {
    cerca = suelo(NUCLEO, 120, 170, m, .14, 2);
    cerca.renderOrder = 1;
    cerca.material.opacity = 0;
    escena.add(cerca);
  }).catch(console.error);
  escena.add(new THREE.AmbientLight(0xffffff, 2.1));
  const sol = new THREE.DirectionalLight(0xfff1dc, 1.5);
  sol.position.set(4000, 6000, 2500);
  escena.add(sol);

  // Betania: contorno real de las etapas y dos ondas que salen de su centro.
  const relleno = new THREE.MeshBasicMaterial({ color: 0xd8eda8, transparent: true, opacity: .38, depthWrite: false, side: THREE.DoubleSide });
  const linea = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9 });
  for (const s of window.BETANIA_SECCIONES || []) {
    const p = s.ll.map(([lon, lat]) => metros(lat, lon));
    const g = new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2);
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) q.setY(i, sobre(q.getX(i), q.getZ(i), 6));
    const area = new THREE.Mesh(g, relleno), borde = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(p.map(([x, z]) => new THREE.Vector3(x, sobre(x, z, 7), z))), linea);
    area.renderOrder = borde.renderOrder = 2;
    escena.add(area, borde);
  }
  const ondas = [0, .5].map(f => {
    const o = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd8eda8, transparent: true, depthWrite: false, fog: false }));
    o.position.y = 8; o.renderOrder = 2; o.userData.f = f;
    escena.add(o);
    return o;
  });

  // Etiquetas HTML pegadas a puntos del terreno.
  const etiquetas = [], capa = $('#etiquetas');
  const fijar = (el, lat, lon, encoger) => { const [x, z] = metros(lat, lon); capa.append(el); etiquetas.push([el, new THREE.Vector3(x, alto(lat, lon), z), encoger]); };
  for (const [n, lat, lon] of window.BETANIA_UBICACION.referencias) fijar(Object.assign(document.createElement('div'), { className: 'ref', innerHTML: `<span>${esc(n)}</span>` }), lat, lon);
  for (const l of lugares) {
    l.el = Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1, className: 'pin', innerHTML: `${icono(l.cat)}<span>${esc(l.nombre)}</span>` });
    l.el.style.setProperty('--c', CAT[l.cat][1]);
    l.el.style.setProperty('--retraso', (l.d / 1000 * .07).toFixed(2) + 's');
    l.el.onclick = () => seleccionar(l);
    fijar(l.el, l.lat, l.lon, true);
  }
  const marca = Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1, className: 'betania', innerHTML: '<b>Betania Residencial</b>' });
  marca.onclick = soltar;
  fijar(marca, LAT0, LON0);
  filtrar($('#filtros [aria-pressed=true]').dataset.filtro);

  // Arco animado de Betania al lugar elegido, con un punto que lo recorre.
  const materialArco = new THREE.MeshBasicMaterial({ transparent: true, opacity: .95, depthWrite: false, fog: false });
  const viajero = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
  let arco = null, inicioArco = 0;
  function trazar(l) {
    quitarArco();
    const [x, z] = metros(l.lat, l.lon), a = new THREE.Vector3(0, 12, 0), b = new THREE.Vector3(x, alto(l.lat, l.lon) + 12, z);
    const m = a.clone().lerp(b, .5);
    m.y += 120 + l.d * .3;
    materialArco.color.set(CAT[l.cat][1]);
    arco = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 128, 8 + l.d * .0028, 8), materialArco);
    arco.renderOrder = 3;
    viajero.scale.setScalar(14 + l.d * .005);
    viajero.visible = false;
    inicioArco = performance.now();
    escena.add(arco, viajero);
  }
  function quitarArco() {
    if (!arco) return;
    escena.remove(arco, viajero);
    arco.geometry.dispose();
    arco = null;
  }

  // Cámara en órbita: giro (0 = mirando al norte), inclinación desde la vertical y distancia al punto mirado.
  const INICIO = { x: 900, z: -2300, dist: 9000, giro: 10, incl: 60 };
  const angosta = () => Math.max(1, 1 / (camara.aspect * 1.25)); // en pantallas verticales hay que alejarse más
  const inicio = () => ({ ...INICIO, dist: INICIO.dist * Math.sqrt(angosta()) });
  const vista = { x: 0, z: -9000, dist: 52000, giro: -50, incl: 12 };
  let mover = null, girando = !reducido;
  function ir(destino, ms = 1500) {
    const a = { ...vista }, b = { ...vista, ...destino }, t0 = performance.now(), dg = ((b.giro - a.giro) % 360 + 540) % 360 - 180;
    mover = t => {
      const k = reducido ? 1 : Math.min(1, (t - t0) / ms), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      for (const c of ['x', 'z', 'incl']) vista[c] = a[c] + (b[c] - a[c]) * e;
      vista.giro = a.giro + dg * e;
      vista.dist = Math.exp(Math.log(a.dist) + (Math.log(b.dist) - Math.log(a.dist)) * e);
      if (k === 1) mover = null;
    };
  }
  const parar = () => { mover = null; girando = false; };
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));

  const lienzo = renderer.domElement, toques = new Map();
  lienzo.addEventListener('pointerdown', e => { lienzo.setPointerCapture(e.pointerId); toques.set(e.pointerId, [e.clientX, e.clientY]); parar(); });
  lienzo.addEventListener('pointermove', e => {
    const antes = toques.get(e.pointerId);
    if (!antes) return;
    if (toques.size === 1) {
      vista.giro -= (e.clientX - antes[0]) * .22;
      vista.incl = lim(vista.incl - (e.clientY - antes[1]) * .18, 8, 74);
    } else {
      const [, otro] = [...toques].find(([id]) => id !== e.pointerId);
      const d0 = Math.hypot(antes[0] - otro[0], antes[1] - otro[1]), d1 = Math.hypot(e.clientX - otro[0], e.clientY - otro[1]);
      if (d0 && d1) vista.dist = lim(vista.dist * d0 / d1, 1200, 60000);
    }
    toques.set(e.pointerId, [e.clientX, e.clientY]);
  });
  for (const t of ['pointerup', 'pointercancel']) lienzo.addEventListener(t, e => toques.delete(e.pointerId));
  lienzo.addEventListener('wheel', e => { e.preventDefault(); parar(); vista.dist = lim(vista.dist * Math.exp(e.deltaY * .0012), 1200, 60000); }, { passive: false });
  $('#acercar').onclick = () => { girando = false; ir({ dist: Math.max(1200, vista.dist / 1.7) }, 500); };
  $('#alejar').onclick = () => { girando = false; ir({ dist: Math.min(60000, vista.dist * 1.7) }, 500); };
  $('#centrar').onclick = soltar;

  // El centro de la vista va en la parte del mapa que no tapa el panel.
  let techo = 0; // lo que tapa el menú: ahí no se dibujan etiquetas
  function ajustar() {
    const W = innerWidth, H = innerHeight, p = $('.panel').getBoundingClientRect(), nav = $('.nav-betania').offsetHeight;
    techo = nav - 6;
    const movil = matchMedia('(max-width: 760px)').matches, cx = movil ? W / 2 : (p.right + W) / 2, cy = movil ? (nav + p.top) / 2 : (nav + H) / 2;
    renderer.setSize(W, H);
    camara.aspect = W / H;
    camara.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
  }
  addEventListener('resize', ajustar);
  ajustar();
  $('#mapa').prepend(lienzo);

  const v = new THREE.Vector3();
  let antes = performance.now();
  renderer.setAnimationLoop(t => {
    const dt = Math.min(.1, (t - antes) / 1000);
    antes = t;
    if (mover) mover(t); else if (girando) vista.giro += dt * 1.2;
    if (cerca && cerca.material.opacity < 1) cerca.material.opacity = Math.min(1, cerca.material.opacity + dt * .8);
    const inc = vista.incl * Math.PI / 180, g = vista.giro * Math.PI / 180, r = Math.sin(inc) * vista.dist;
    camara.position.set(vista.x - Math.sin(g) * r, Math.cos(inc) * vista.dist, vista.z + Math.cos(g) * r);
    camara.lookAt(vista.x, 0, vista.z);
    escena.fog.near = vista.dist * 1.4;
    escena.fog.far = vista.dist * 4.5;
    for (const o of ondas) {
      const f = reducido ? .4 : (t / 3600 + o.userData.f) % 1;
      o.scale.setScalar(60 + f * 1100);
      o.material.opacity = .75 * (1 - f);
    }
    if (arco) {
      const k = reducido ? 1 : Math.min(1, (t - inicioArco) / 1200), n = arco.geometry.index.count;
      arco.geometry.setDrawRange(0, Math.ceil(n * (1 - (1 - k) ** 3) / 6) * 6);
      viajero.visible = k === 1 && !reducido;
      if (viajero.visible) viajero.position.copy(arco.geometry.parameters.path.getPoint((t - inicioArco - 1200) / 2600 % 1));
    }
    renderer.render(escena, camara);
    const W = innerWidth, H = innerHeight;
    for (const [el, pos, encoger] of etiquetas) {
      v.copy(pos).project(camara);
      const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, s = encoger ? lim(8000 / camara.position.distanceTo(pos), .62, 1) : 1;
      el.classList.toggle('fuera', v.z > 1 || x < 12 || x > W - 12 || y < techo || y > H + 60);
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(3)})`;
    }
  });

  $('#carga').classList.add('fuera');
  ir(inicio(), 4200);
  setTimeout(() => $('#mapa').classList.add('listo'), reducido ? 0 : 3200); // los pines salen al final del vuelo
  return {
    enfocar(l) {
      const [x, z] = metros(l.lat, l.lon);
      girando = false;
      trazar(l);
      // Vista de lado sobre el arco y un poco hacia el lugar, para que Betania no quede bajo la tarjeta.
      ir({ x: x * .56, z: z * .56, dist: lim(l.d * 2 * angosta(), 4500, 56000), incl: 46, giro: Math.atan2(x, -z) * 180 / Math.PI - 35 }, 1800);
    },
    centrar() { quitarArco(); ir(inicio(), 1600); },
  };
}

iniciarMapa().then(m => { mapa = m; if (activo) m.enfocar(activo); }).catch(e => {
  console.error(e);
  $('#carga').textContent = 'No se pudo cargar el mapa 3D. La lista de lugares sigue disponible.';
});
