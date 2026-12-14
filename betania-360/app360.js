/* Vista 360° del dron con lotes y casas en Three.js — Betania Residencial (prototipo)
   La foto es una esfera alrededor de la cámara; los lotes están en metros reales, en el mismo
   marco que la foto (calibrado con las calles ya construidas), así que calzan desde aquí. */
import * as THREE from 'three';
import { crearInspector } from './detalle-arquitectonico.js?v=6';
import { construirViviendas } from './viviendas.js?v=5';
import { prepararDetalle } from './panorama-detalle.js';
import { construirParque } from './parque.js';

const C = window.BETANIA_CONFIG || {};
const D = window.BETANIA_360;
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ESTADO = { disponible: 'Disponible', vendido: 'Vendido', reservado: 'Reservado' };
const COL = { disponible: new THREE.Color('#22c55e'), vendido: new THREE.Color('#ef4444'), reservado: new THREE.Color('#f59e0b') };
const SECC = window.BETANIA_SECCIONES || [];
const ZONAS = Object.fromEntries(SECC.map((s) => [s.z, s.n]));
const AREA_REF = { vivienda: '100,5 m²', local: '73,7 m²' };
function aviso(t, ms = 4000) { const el = $('#aviso'); el.textContent = t; el.hidden = false; clearTimeout(aviso.t); aviso.t = setTimeout(() => (el.hidden = true), ms); }

// ---------- Escena ----------
const cont = $('#mapa');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (cause) {
  throw Object.assign(new Error('No se pudo crear el contexto WebGL 2', { cause }), { code: 'WEBGL_NO_DISPONIBLE' });
}
// Mantén detalle desde el dron, con un límite menor para el visor táctil.
const tactil = matchMedia('(pointer: coarse)');
const movimientoReducido = matchMedia('(prefers-reduced-motion: reduce)');
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
cont.appendChild(renderer.domElement);
let cuadroPendiente = false;
function pedirCuadro() {
  if (cuadroPendiente) return;
  cuadroPendiente = true;
  requestAnimationFrame(dibujar);
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, 1, 10000);

// Esfera con la foto: mapeo equirectangular por dirección (igual al de la calibración)
const grande = renderer.capabilities.maxTextureSize >= 8192 && Math.min(innerWidth, innerHeight) > 700;
const cargador = new THREE.TextureLoader();
async function cargarTextura(recurso) {
  try {
    return await cargador.loadAsync('img/' + recurso);
  } catch (cause) {
    throw Object.assign(new Error('No se pudo cargar ' + recurso, { cause }), { code: 'RECURSO_360', recurso });
  }
}
const panorama = grande ? cargarTextura('pano_8k.jpg').catch(() => cargarTextura('pano_4k.jpg'))
  : cargarTextura('pano_4k.jpg');
const [tex, entorno, techo, copa, pasto, ventana, puerta, vidrioPatio, estuco, adoquin] = await Promise.all([
  panorama,
  // Las -hd salen de herramientas/texturas_hd.py (recortes del render oficial a resolución completa).
  ...['ambiente-2k.jpg', 'cubierta.webp', 'copa.webp', 'pradera.webp', 'ventanal-hd.webp', 'puerta-hd.webp',
    'vidrio-patio-hd.webp', 'estuco-hd.webp', 'adoquin.webp'].map(cargarTextura),
]);
for (const textura of [entorno, techo, copa, pasto, ventana, puerta, vidrioPatio, estuco, adoquin]) textura.colorSpace = THREE.SRGBColorSpace;
for (const textura of [techo, copa, pasto, ventana, puerta, vidrioPatio, estuco, adoquin]) textura.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
entorno.mapping = THREE.EquirectangularReflectionMapping;
scene.environment = entorno;
scene.environmentIntensity = .42;
tex.colorSpace = THREE.NoColorSpace;
tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
const esfera = new THREE.Mesh(
  new THREE.SphereGeometry(5000, 64, 32),
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.BackSide, depthWrite: false,
    uniforms: { map: { value: tex } },
    vertexShader: `out vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D map; in vec3 vDir; layout(location = 0) out highp vec4 fragColor;
      void main(){
        vec3 d = normalize(vDir);
        vec2 uv = vec2(atan(d.z, d.x)*0.15915494 + 0.5, asin(clamp(d.y,-1.0,1.0))*0.31830989 + 0.5);
        vec2 uvB = vec2(fract(uv.x + 0.5), uv.y);
        vec2 dx = dFdx(uv), dy = dFdy(uv), dxB = dFdx(uvB), dyB = dFdy(uvB);
        if (abs(dxB.x) < abs(dx.x)) dx.x = dxB.x;
        if (abs(dyB.x) < abs(dy.x)) dy.x = dyB.x;
        fragColor = textureGrad(map, uv, dx, dy);
      }`,
  }),
);
esfera.renderOrder = -2;
scene.add(esfera);
const actualizarDetalle = prepararDetalle(scene, renderer, pedirCuadro);

// Luz del sol tomada de la foto (9:47 a. m.)
const sol = new THREE.Vector3(...D.sol).normalize();
// Más sol y menos cielo: el contraste de la foto, con caras al sol claras y caras en sombra legibles.
const luz = new THREE.DirectionalLight(0xfff2dc, 3.0);
scene.add(new THREE.HemisphereLight(0xdae6f2, 0x897e62, .6));
scene.add(luz, luz.target);

// ---------- Lotes ----------
const L = D.lotes;
const n = L.length;
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
let ySuelo = 0, cx = 0, cz = 0;
for (const l of L) for (const c of l.c) { ySuelo += c[1]; cx += c[0]; cz += c[2]; }
ySuelo /= n * 4; cx /= n * 4; cz /= n * 4;

const ENC = 0.96; // encoger hacia el centro para ver las divisiones
const pos = new Float32Array(n * 6 * 3), colF = new Float32Array(n * 6 * 4);
const posL = new Float32Array(n * 8 * 3), colL = new Float32Array(n * 8 * 4);
const ordenTri = [0, 1, 2, 0, 2, 3], ordenLin = [0, 1, 1, 2, 2, 3, 3, 0];
L.forEach((l, i) => {
  const ce = l.c.reduce((s, c) => s.add(V(c)), new THREE.Vector3()).multiplyScalar(0.25);
  l.centro = ce;
  l.q = l.c.map((c) => V(c).sub(ce).multiplyScalar(ENC).add(ce).setY(c[1] + 0.15));
  ordenTri.forEach((k, j) => l.q[k].toArray(pos, (i * 6 + j) * 3));
  ordenLin.forEach((k, j) => l.q[k].toArray(posL, (i * 8 + j) * 3));
});
const gF = new THREE.BufferGeometry();
gF.setAttribute('position', new THREE.BufferAttribute(pos, 3));
gF.setAttribute('color', new THREE.BufferAttribute(colF, 4));
const relleno = new THREE.Mesh(gF, new THREE.MeshBasicMaterial({ toneMapped: false, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
const gL = new THREE.BufferGeometry();
gL.setAttribute('position', new THREE.BufferAttribute(posL, 3));
gL.setAttribute('color', new THREE.BufferAttribute(colL, 4));
const bordes = new THREE.LineSegments(gL, new THREE.LineBasicMaterial({ toneMapped: false, vertexColors: true, transparent: true, depthWrite: false }));
relleno.renderOrder = 1; bordes.renderOrder = 2;
scene.add(relleno, bordes);

// ---------- Casas (ilustrativas) ----------
adoquin.wrapS=adoquin.wrapT=estuco.wrapS=estuco.wrapT=THREE.RepeatWrapping;
const arquitectura = construirViviendas(L, C, {techo, copa, pasto, ventanal:ventana, puerta, vidrioPatio, estuco, adoquin});
const casas = arquitectura.grupo;
const parque = construirParque(window.BETANIA_PX_A_3D, copa, pasto);
scene.add(casas, parque);
const cancha = parque.getObjectByName('Cancha múltiple');
const pista = cancha.getObjectByName('Pista deportiva');
const inspector = crearInspector(renderer, entorno, pedirCuadro);
function detenerCamara() {
  vuelo++; lonV=latV=0;
  if (girar) $('#b-girar').click();
}
$('#detalle-cancha').onclick = () => {
  detenerCamara();
  const modelo=cancha.clone(true);
  modelo.position.set(0,0,0);modelo.quaternion.identity();
  inspector.abrir({modelo,...cancha.userData.medidas,titulo:'Cancha múltiple',angulo:.78,altura:.51,
    liberarModelo:()=>modelo.traverse(m=>{if(m.isInstancedMesh)m.dispose();})});
};


// Receptor de sombras en el plano inclinado calibrado con la foto.
const A = window.BETANIA_PX_A_3D;
const esquinas = [[0,0],[2576,0],[2576,2409],[0,2409]].map(([x,z]) =>
  A.map(f => f[0]*x + f[1]*z + f[2]));
const geoSuelo = new THREE.BufferGeometry();
geoSuelo.setAttribute('position', new THREE.Float32BufferAttribute(esquinas.flat(),3));
geoSuelo.setIndex([0,1,2,0,2,3]); geoSuelo.computeVertexNormals();
const suelo = new THREE.Mesh(geoSuelo, new THREE.ShadowMaterial({
  opacity:.37, depthWrite:false, side:THREE.DoubleSide,
}));
suelo.receiveShadow = true; scene.add(suelo);

// Plano general sobre la foto: la misma calibración de los lotes lleva sus píxeles al terreno.
// Se recorta a las etapas y al parque para que alrededor siga viéndose la foto real.
const [[a0, b0, c0], , [a2, b2, c2]] = A, det = a0 * b2 - b0 * a2;
const aPlano = (p) => [(b2 * (p[0] - c0) - b0 * (p[2] - c2)) / det, (a0 * (p[2] - c2) - a2 * (p[0] - c0)) / det];
console.assert(Math.hypot(aPlano(esquinas[2])[0] - 2576, aPlano(esquinas[2])[1] - 2409) < .5, 'calibración del plano');
let plano = null, planoListo = null, verPlano = false;
// Dibujado aquí con los mismos lotes del 360 (no la imagen de la urbanizadora): nítido y alineado exacto.
const PLANO_COL = { disponible: ['#c6efd3', '#15803d'], vendido: ['#efe7e2', '#a8564e'], reservado: ['#fde4b8', '#b45309'] };
async function crearPlano() {
  const S = grande ? 1.6 : 1, lienzo = document.createElement('canvas'); lienzo.width = 2576 * S; lienzo.height = 2409 * S;
  const g = lienzo.getContext('2d'); g.scale(S, S); g.lineJoin = 'round';
  const pxM = Math.hypot(...[0, 1].map((k) => aPlano(L[0].c[0])[k] - aPlano(L[0].c[1])[k])) / V(L[0].c[0]).distanceTo(V(L[0].c[1]));
  const trazo = (pts, relleno, borde, ancho) => {
    g.beginPath(); pts.forEach((p) => g.lineTo(...aPlano(p))); g.closePath();
    if (relleno) { g.fillStyle = relleno; g.fill(); }
    if (borde) { g.strokeStyle = borde; g.lineWidth = ancho * pxM; g.stroke(); }
  };
  // calzada: etapas y parque con un trazo ancho que cubre las calles entre ellas; borde suave contra la foto
  g.filter = 'blur(6px)';
  for (const c of [...SECC.map((s) => s.p3), parque.userData.esquinas]) trazo(c, '#5d6266', '#5d6266', 70 / pxM);
  g.filter = 'none';
  for (const l of L) trazo(l.c, '#d9d4ca', '#d9d4ca', 3.2); // andenes alrededor de las manzanas
  trazo(parque.userData.esquinas, '#9cc584', '#d9d4ca', 1.6);
  g.save(); g.clip(); g.fillStyle = '#6fa45a'; // copas de árboles, siempre en el mismo sitio
  const [xs, ys] = [0, 1].map((k) => parque.userData.esquinas.map((p) => aPlano(p)[k]));
  const azar = (k) => Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1;
  for (let i = 1; i < 220; i++) {
    const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * azar(i), y = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * azar(i + .5);
    g.beginPath(); g.arc(x, y, (1.6 + azar(i + .25) * 2.2) * pxM, 0, 7); g.fill();
  }
  g.restore();
  trazo(parque.userData.esquinasCancha, '#3f7c76', '#f4f1ea', .5);
  for (const l of L) trazo(l.c, PLANO_COL[l.e][0], '#ffffff', .35);
  for (const s of SECC) trazo(s.p3, null, s.col, 1.1);
  // números de lote derechos vistos desde el dron (la cámara está en el origen)
  const cam = aPlano([0, 0, 0]);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${2.3 * pxM}px Inter, system-ui, sans-serif`;
  for (const l of L) {
    const [x, y] = aPlano(l.centro.toArray());
    g.save(); g.translate(x, y); g.rotate(Math.atan2(x - cam[0], cam[1] - y));
    g.fillStyle = PLANO_COL[l.e][1]; g.fillText(l.l, 0, 0); g.restore();
  }
  const mapa = new THREE.CanvasTexture(lienzo);
  mapa.colorSpace = THREE.SRGBColorSpace; mapa.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const geo = geoSuelo.clone(); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  const malla = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: mapa, transparent: true, depthWrite: false,
    toneMapped: false, side: THREE.DoubleSide, opacity: +$('#mezcla-plano').value }));
  malla.name = 'Plano general';
  return malla;
}
luz.position.set(cx, ySuelo, cz).addScaledVector(sol, 800); luz.target.position.set(cx, ySuelo, cz);
luz.castShadow = true;
const resolucionSombra = grande ? 4096 : 2048;
luz.shadow.mapSize.set(resolucionSombra,resolucionSombra);
const camSol = luz.shadow.camera;
camSol.position.copy(luz.position); camSol.lookAt(luz.target.position); camSol.updateMatrixWorld();
const cajaSol = new THREE.Box3();
for (const lote of L) for (const p of lote.c) cajaSol.expandByPoint(V(p).applyMatrix4(camSol.matrixWorldInverse));
Object.assign(camSol,{left:cajaSol.min.x-22,right:cajaSol.max.x+22,bottom:cajaSol.min.y-22,top:cajaSol.max.y+22,
  near:-cajaSol.max.z-35,far:-cajaSol.min.z+35});
camSol.updateProjectionMatrix();
luz.shadow.bias = -.00013; luz.shadow.normalBias = .11;

// ---------- Master plan IA sobre el terreno ----------
// Las mismas imágenes del recorrido (toma cenital del 360 pasada por IA) se pegan al terreno con la homografía
// píxel del master plan (1672x944) → metros (x, z), ajustada con las esquinas de los lotes (error medio 2 cm).
// Desde el punto del dron se ven como la foto; reemplazan las casas y el parque en 3D.
const IA_H = [0.0133626295, 0.5223273764, -300.4214511344, -0.5223141304, 0.0134610937, 384.9477386268, 4.48e-08, 4.63e-08, 1.0], IA_Y = [0.01201067, -0.01527362, -249.36604586];
const IA_IMGS = [['masterplan-360-v8', [0, 0, 100]], ['etapa-23', [12.35, 2, 42]], ['etapa-45', [18.15, 37.6, 42]]]; // recorte en % del plano
const aplicarH = (h, u, v) => { const w = h[6] * u + h[7] * v + h[8]; return [(h[0] * u + h[1] * v + h[2]) / w, (h[3] * u + h[4] * v + h[5]) / w]; };
const IA_HI = (() => { const m = new THREE.Matrix3().set(...IA_H).invert().elements; return [0, 1, 2].flatMap(f => [m[f], m[f + 3], m[f + 6]]); })();
let ia = null;
async function mallaIA(nombre, [x0, y0, w]) {
  const img = new Image(); img.src = '../recorrido/media/' + nombre + '.webp'; await img.decode();
  const X0 = x0 * 16.72, Y0 = y0 * 9.44, ancho = w * 16.72, alto = w * 9.44, k = img.width / ancho;
  const lienzo = document.createElement('canvas'); lienzo.width = img.width; lienzo.height = img.height;
  const g = lienzo.getContext('2d');
  const metros = Math.hypot(...[0, 1].map(i => aplicarH(IA_H, X0 + ancho, Y0)[i] - aplicarH(IA_H, X0, Y0)[i]));
  const pxM = img.width / metros; // solo las etapas y el parque: alrededor sigue la foto 360 original
  g.filter = `blur(${3 * pxM}px)`; g.lineJoin = 'round'; g.lineWidth = 16 * pxM;
  for (const contorno of [...SECC.map((s) => s.p3), parque.userData.esquinas]) {
    g.beginPath(); contorno.forEach((p) => { const [u, v] = aplicarH(IA_HI, p[0], p[2]); g.lineTo((u - X0) * k, (v - Y0) * k); }); g.closePath(); g.fill(); g.stroke();
  }
  g.filter = 'none'; g.globalCompositeOperation = 'source-in'; g.drawImage(img, 0, 0);
  const mapa = new THREE.CanvasTexture(lienzo);
  mapa.colorSpace = THREE.SRGBColorSpace; mapa.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const N = 40, pos = [], uv = [], idx = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const [x, z] = aplicarH(IA_H, X0 + ancho * i / N, Y0 + alto * j / N);
    pos.push(x, IA_Y[0] * x + IA_Y[1] * z + IA_Y[2] + .03, z); uv.push(i / N, 1 - j / N);
    if (i < N && j < N) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const malla = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: mapa, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  malla.renderOrder = w < 100 ? .5 : 0; malla.name = 'IA ' + nombre;
  return malla;
}
// En táctiles solo el plano completo, para no llenar la memoria del celular; no depende del alto de la ventana (portátiles de 768 px).
const etapasIA = renderer.capabilities.maxTextureSize >= 8192 && !matchMedia('(pointer: coarse)').matches;
Promise.all(IA_IMGS.filter((d, i) => etapasIA || !i).map(d => mallaIA(...d))).then(mallas => {
  ia = new THREE.Group(); ia.add(...mallas); scene.add(ia); actualizarCapas();
}, (e) => console.warn('Sin master plan IA; se quedan las casas 3D.', e));
let fotoOriginal = false, verCasas = true, verParque = true;
function actualizarCapas() {
  if (ia) ia.visible = !fotoOriginal && verCasas;
  casas.visible = !fotoOriginal && verCasas && visibles.vendido && !ia;
  parque.visible = !fotoOriginal && verParque && !ia?.visible;
  suelo.visible = casas.visible || parque.visible;
  relleno.visible = bordes.visible = !fotoOriginal && mostrarLotes;
  if (plano) plano.visible = verPlano;
  renderer.shadowMap.needsUpdate = true;
  pintar();
}

// ---------- Estado, filtros, colores ----------
const visibles = { disponible: true, vendido: true, reservado: true };
let zonaSel = '', sel = -1, hover = -1, mostrarLotes = true;
function pintar() {
  pedirCuadro();
  $('#detalle-cancha').hidden = zonaSel !== 'cancha' || !(parque.visible || ia?.visible);
  const casasOn = casas.visible || !!ia?.visible;
  const cuenta = { disponible: 0, vendido: 0, reservado: 0 };
  L.forEach((l, i) => {
    l.visible = visibles[l.e];
    l.enSec = !zonaSel || l.z === zonaSel;
    if (l.enSec || zonaSel === 'parque' || zonaSel === 'cancha') cuenta[l.e]++;
    const c = i === sel ? new THREE.Color('#ffffff') : COL[l.e];
    let aF = i === sel ? .80 : i === hover ? .62 : casasOn && l.e === 'vendido' ? .065 : .23;
    let aL = casasOn && l.e === 'vendido' ? .28 : .72;
    if (!l.enSec) { aF = 0.06; aL = 0.12; }
    if (!l.visible || !mostrarLotes) aF = aL = 0;
    for (let j = 0; j < 6; j++) colF.set([c.r, c.g, c.b, aF], (i * 6 + j) * 4);
    for (let j = 0; j < 8; j++) colL.set([c.r, c.g, c.b, aL], (i * 8 + j) * 4);
  });
  gF.attributes.color.needsUpdate = true; gL.attributes.color.needsUpdate = true;
  for (const k in cuenta) { const b = document.querySelector(`#conteo [data-estado=${k}] b`); if (b) b.textContent = cuenta[k]; }
  for (const r of cintas) r.m.visible = !fotoOriginal && mostrarLotes && (!zonaSel || r.z === zonaSel);

}
$('#conteo').innerHTML = Object.keys(ESTADO).map((k) =>
  `<button type="button" class="${k}" data-estado="${k}" aria-pressed="true"><b>0</b><span>${ESTADO[k]}s</span></button>`).join('');
$('#conteo').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-estado]'); if (!b) return;
  visibles[b.dataset.estado] = !visibles[b.dataset.estado];
  b.setAttribute('aria-pressed', String(visibles[b.dataset.estado]));
  if (sel >= 0 && !visibles[L[sel].e]) cerrar();
  actualizarCapas();
});

// ---------- Secciones (etapas) ----------
// contorno de cada etapa como una cinta de 1,6 m sobre el terreno, en su color
const cintas = SECC.map((sec) => {
  const p = sec.p3.map((q) => new THREE.Vector3(q[0], q[1] + 0.4, q[2]));
  const v = [], w = 0.42;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    const d = new THREE.Vector3().subVectors(b, a).setY(0).normalize();
    const nrm = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(w);
    const a1 = a.clone().add(nrm), a2 = a.clone().sub(nrm), b1 = b.clone().add(nrm), b2 = b.clone().sub(nrm);
    v.push(...a1.toArray(), ...a2.toArray(), ...b1.toArray(), ...b1.toArray(), ...a2.toArray(), ...b2.toArray());
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: sec.col, transparent: true, opacity: 0.65, toneMapped:false, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 3; scene.add(m);
  return { z: sec.z, m };
});
const opcionesZona = [{z:'',n:'Todas las etapas',col:'#586451'}, ...SECC,
  {z:'parque',n:'Parque',col:'#3f8f3a'}, {z:'cancha',n:'Cancha',col:'#477d79'}];
const selectorZona = $('#secciones');
for(const s of opcionesZona) selectorZona.add(new Option(s.n,s.z));
selectorZona.onchange=()=>elegirSeccion(selectorZona.value);
function elegirSeccion(z) {
  if (fotoOriginal && z) modoFoto(false);
  zonaSel = z;
  selectorZona.value=z;
  const zona=opcionesZona.find(s=>s.z===z);
  $('.elegir-zona i').style.background=zona?.col;
  $('.panel summary span').textContent=z ? zona.n+' · Capas' : 'Etapas y capas';
  if (sel >= 0 && z && L[sel].z !== z) cerrar(); else pintar();
  if (z === 'parque' || z === 'cancha') {
    verParque=true; actualizarCapas(); $('#b-parque').setAttribute('aria-pressed','true');
    if(z==='cancha') {
      $('.panel').open=false; ajustarVista();
      encuadrar(parque.userData.esquinasCancha,7);
    } else encuadrar(parque.userData.esquinas);
  }
  else if (z) encuadrar(L.filter((l) => l.z === z).flatMap((l) => l.c)); else inicio();
}
const toggle = (id, fn) => { const b = $(id); b.onclick = () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(v)); fn(v); pedirCuadro(); }; };
toggle('#b-lotes', (v) => { mostrarLotes = v; hover = -1; if (!v) cerrar(); actualizarCapas(); });
toggle('#b-casas', (v) => { verCasas = v; actualizarCapas(); });
let girar = false; toggle('#b-girar', (v) => (girar = v));
let verLugares = true; toggle('#b-lugares', (v) => (verLugares = v));
toggle('#b-parque', v => { verParque = v; actualizarCapas(); });
function modoFoto(activo, conPlano = false) {
  fotoOriginal = activo; verPlano = activo && conPlano;
  $('#vista-foto').setAttribute('aria-pressed', String(activo && !verPlano));
  $('#vista-plano').setAttribute('aria-pressed', String(verPlano));
  $('#vista-proyecto').setAttribute('aria-pressed', String(!activo));
  $('#mezcla-plano').hidden = !verPlano;
  $('#tipo-vista').textContent = verPlano ? 'Plano general sobre la foto · Jamundí' : activo ? 'Fotografía del dron · Jamundí' : 'Proyección ilustrativa · Jamundí';
  if (activo) { cerrar(); hover = -1; renderer.domElement.style.cursor = ''; }
  actualizarCapas();
}
// La cámara no cambia de rumbo al comparar las tres capas.
let cambioVista = 0;
async function comparar(foto, sobreponer = false) {
  const id = ++cambioVista;
  if (sobreponer && !plano) {
    $('#vista-plano').setAttribute('aria-busy', 'true');
    try {
      planoListo ??= crearPlano().then(m => { plano = m; m.visible = false; scene.add(m); });
      await planoListo;
    } catch {
      planoListo = null;
      if (id === cambioVista) aviso('No se pudo cargar el plano general.');
      return;
    } finally {
      $('#vista-plano').removeAttribute('aria-busy');
    }
  }
  if (id !== cambioVista || (foto === fotoOriginal && sobreponer === verPlano)) return;
  if (movimientoReducido.matches || !document.startViewTransition) return modoFoto(foto, sobreponer);
  document.startViewTransition(() => {
    if (id !== cambioVista) return;
    modoFoto(foto, sobreponer);
    dibujar();
  });
}
$('#vista-foto').onclick = () => comparar(true);
$('#vista-proyecto').onclick = () => comparar(false);
$('#vista-plano').onclick = () => comparar(true, true);
$('#mezcla-plano').oninput = (e) => { if (plano) plano.material.opacity = +e.target.value; pedirCuadro(); };
for (const contenedor of ['#conteo','#b-casas','#b-parque','#b-lotes']) {
  $(contenedor).addEventListener('click', () => { if (fotoOriginal) modoFoto(false); }, true);
}

// ---------- Ficha ----------
function abrir(i) {
  sel = i; pintar();
  const l = L[i];
  const tieneCasa = l.e === 'vendido' && l.t === 'vivienda';
  const mz = L.filter((x) => x.m === l.m), libres = mz.filter((x) => x.e === 'disponible').length;
  const wa = C.WHATSAPP ? `<a class="cta" target="_blank" rel="noopener" href="https://wa.me/${encodeURIComponent(C.WHATSAPP)}?text=${encodeURIComponent(`Hola, quiero información del lote ${l.l} de la manzana ${l.m} en Betania Residencial.`)}">Solicitar información</a>` : '';
  $('#ficha-cuerpo').innerHTML = `
    <h2>Manzana ${l.m} · Lote ${l.l}</h2>
    <p class="sub">${esc(ZONAS[l.z] || l.z)} · ${l.t === 'local' ? 'Local comercial' : 'Lote para vivienda'}</p>
    <span class="chip ${l.e}">${ESTADO[l.e]}</span>
    <dl>
      <dt>Frente aprox.</dt><dd>${l.f.toLocaleString('es-CO')} m</dd>
      <dt>Área de la tipología</dt><dd>${AREA_REF[l.t]}</dd>
      <dt>Disponibles en la manzana</dt><dd>${libres} de ${mz.length}</dd>
      <dt>Código</dt><dd>${esc(l.id)}</dd>
    </dl>
    <p class="nota">El área es de referencia y puede variar por lote. Confirma las medidas y el precio al cotizar.</p>${wa}
    <div class="acciones-ficha">
      <a class="enlace-lote" href="../planos.html${l.t === 'local' ? '#tipo-local-altillo' : ''}" target="_top">Ver planos ↗</a>
      ${tieneCasa ? '<button id="ver-fachada" type="button">Ver fachada en 3D</button>' : ''}
      <button class="compartir" id="compartir" type="button">Compartir este lote</button>
    </div>`;
  $('#compartir').onclick = async (ev) => {
    const url = new URL('?lote=' + encodeURIComponent(l.id), location.href).href;
    if (navigator.share) return navigator.share({ title: `Manzana ${l.m} · Lote ${l.l} · Betania Residencial`, url }).catch(() => {});
    try { await navigator.clipboard.writeText(url); ev.target.textContent = 'Enlace copiado'; }
    catch { prompt('Copia el enlace de este lote:', url); } // clipboard falla fuera de https
  };
  const verFachada=$('#ver-fachada');
  if(verFachada) verFachada.onclick=()=>verCasa(l);
  $('#ficha').hidden = false;
  $('#ficha').scrollTop = 0;
  $('#lote-activo').textContent = 'Mz ' + l.m + ' · Lote ' + l.l;
}
// Abre la casa del lote en el estudio 3D, con animación de entrada y medidas.
function verCasa(l) {
  detenerCamara();
  const casa=arquitectura.detalleVivienda(l.id);
  inspector.abrir({...casa,rumbo:casa.orientacion+yawFoto,titulo:(l.t === 'local' ? 'Local · ' : 'Vivienda · ')+'Mz '+l.m+' · Lote '+l.l,angulo:-.36,altura:.30});
}
function cerrar() { sel = -1; pintar(); $('#ficha').hidden = true; }
$('#cerrar').onclick = cerrar;

// ---------- Cámara y controles ----------
const yawFoto = D.yaw;
let lon = 0, lat = 0, lonV = 0, latV = 0;
function mirarRumbo(az, el) { lon = az - yawFoto; lat = el; pedirCuadro(); }
function inicio(animar = true) {
  const v = C.VISTA_INICIAL || {};
  const lonF = (v.rumbo ?? 205) - yawFoto, latF = v.inclinacion ?? -36, fovF = v.fov ?? 78;
  if (animar) return animarA(lonF, latF, fovF);
  lon = lonF; lat = latF; camera.fov = fovF; camera.updateProjectionMatrix();
}
inicio(false);
$('#b-inicio').onclick = () => {
  if (girar) $('#b-girar').click();
  cerrar();
  elegirSeccion('');
};
function apuntar() {
  lat = Math.max(-89, Math.min(30, lat));
  const a = THREE.MathUtils.degToRad(lon), e = THREE.MathUtils.degToRad(lat);
  camera.lookAt(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
}
function volarA(i) {
  const c = L[i].centro;
  const fovLote = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2*Math.atan(36/c.length())),9,18);
  // Centrar la unidad en el espacio libre entre los controles y la ficha inferior.
  let latLote = THREE.MathUtils.radToDeg(Math.atan2(c.y, Math.hypot(c.x, c.z)));
  if (matchMedia('(max-width:700px)').matches && !$('#ficha').hidden) {
    const borde = $('.vistas').getBoundingClientRect().bottom;
    const delta = ($('#ficha').offsetHeight - borde) / innerHeight;
    latLote -= THREE.MathUtils.radToDeg(Math.atan(delta * Math.tan(THREE.MathUtils.degToRad(fovLote / 2))));
  }
  animarA(THREE.MathUtils.radToDeg(Math.atan2(c.z, c.x)), latLote, fovLote, 900);
}

// Gira y acerca la vista para que la etapa elegida llene la pantalla
let vuelo = 0;
function animarA(lonF, latF, fovF, ms = 1000) {
  const id = ++vuelo;
  if (movimientoReducido.matches) {
    lon = lonF; lat = latF; camera.fov = fovF; camera.updateProjectionMatrix();
    lonV = latV = 0; pedirCuadro(); return;
  }
  const lon0 = lon, lat0 = lat, fov0 = camera.fov;
  let dl = lonF - lon0; dl = ((dl + 540) % 360) - 180;
  const t0 = performance.now(); lonV = latV = 0;
  (function paso(t) {
    if (id !== vuelo) return;
    const k = Math.min(1, (t - t0) / ms), s = k * k * (3 - 2 * k);
    lon = lon0 + dl * s; lat = lat0 + (latF - lat0) * s; camera.fov = fov0 + (fovF - fov0) * s; camera.updateProjectionMatrix();
    pedirCuadro();
    if (k < 1) requestAnimationFrame(paso);
  })(t0);
}
function encuadrar(pts, minimo = 18) {
  const dirs = pts.map((p) => new THREE.Vector3(...p).normalize());
  const cen = dirs.reduce((s, d) => s.add(d), new THREE.Vector3()).normalize();
  const lonF = THREE.MathUtils.radToDeg(Math.atan2(cen.z, cen.x));
  const latF = Math.max(-89, THREE.MathUtils.radToDeg(Math.asin(cen.y)));
  // ejes de una cámara que mira a cen
  const cam = new THREE.PerspectiveCamera(); cam.lookAt(cen); cam.updateMatrixWorld();
  const inv = cam.matrixWorld.clone().invert();
  let tv = 0.02;
  const asp = (innerWidth - PANEL()) / innerHeight, margen = innerWidth > 700 ? 1.35 : 1.15;
  for (const d of dirs) {
    const q = d.clone().applyMatrix4(inv); if (q.z >= -0.05) continue;
    tv = Math.max(tv, Math.abs(q.y / q.z), Math.abs(q.x / q.z) / asp);
  }
  const fov = THREE.MathUtils.clamp(2 * THREE.MathUtils.radToDeg(Math.atan(tv * margen)), minimo, 95);
  animarA(lonF, latF, fov);
}
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
function elegir(x, y) {
  if (fotoOriginal || !mostrarLotes) return -1;
  ptr.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const objetos = casas.visible ? [arquitectura.seleccion, relleno] : [relleno];
  for (const hit of ray.intersectObjects(objetos,false)) {
    const i = hit.object === relleno ? Math.floor(hit.faceIndex/2) : arquitectura.indicesLote[Math.floor(hit.faceIndex/10)];
    if (L[i].visible && L[i].enSec) return i;
  }
  return -1;
}
const toques = new Map(); let arrastre = null, distPinza = 0, movido = 0;
const el = renderer.domElement;
const ayuda = $('#ayuda-360');
el.tabIndex = 0;
el.setAttribute('role', 'region');
el.setAttribute('aria-label', 'Vista 360°. Usa las flechas para girar, + y − para acercar o alejar, y H para mostrar u ocultar los controles.');
el.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || toques.size >= 2) return;
  vuelo++;
  lonV = latV = 0;
  if (e.pointerType === 'mouse') el.focus({ preventScroll: true });
  el.setPointerCapture(e.pointerId); toques.set(e.pointerId, [e.clientX, e.clientY]);
  arrastre = { x: e.clientX, y: e.clientY };
  movido = toques.size === 1 ? 0 : Infinity;
  if (girar) $('#b-girar').click();
  cont.classList.add('arrastrando');
  if (toques.size === 2) { const [p, q] = [...toques.values()]; distPinza = Math.max(1, Math.hypot(p[0] - q[0], p[1] - q[1])); }
});
el.addEventListener('pointermove', (e) => {
  if (toques.has(e.pointerId)) {
    toques.set(e.pointerId, [e.clientX, e.clientY]);
    if (toques.size === 2) {
      const [p, q] = [...toques.values()], dd = Math.max(1, Math.hypot(p[0] - q[0], p[1] - q[1]));
      ajustarZoom(distPinza / dd);
      distPinza = dd;
      ayuda.hidden = true;
      return;
    }
    const f = camera.fov / innerHeight;
    const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
    movido += Math.abs(dx) + Math.abs(dy);
    lonV = -dx * f; latV = dy * f; lon += lonV; lat += latV;
    arrastre = { x: e.clientX, y: e.clientY };
    if (movido >= 6) ayuda.hidden = true;
    pedirCuadro();
  } else if (!toques.size && e.pointerType === 'mouse') {
    const h = elegir(e.clientX, e.clientY);
    if (h !== hover) { hover = h; pintar(); el.style.cursor = h >= 0 ? 'pointer' : ''; }
  }
});
const soltar = (e) => {
  if (!toques.delete(e.pointerId)) return;
  if (e.type === 'pointerup' && arrastre && movido < 6 && toques.size === 0) {
    const i = elegir(e.clientX,e.clientY);
    if (i>=0) { abrir(i); if (L[i].e === 'vendido' && casas.visible) verCasa(L[i]); }
    else {
      cerrar();
      if (parque.visible) {
        ptr.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);ray.setFromCamera(ptr,camera);
        if(ray.intersectObject(pista,false).length) elegirSeccion('cancha');
      }
    }
    lonV=latV=0;
  }
  if (toques.size) {
    const [x, y] = toques.values().next().value;
    arrastre = { x, y };
  } else {
    arrastre = null;
    cont.classList.remove('arrastrando');
    if (e.type !== 'pointerup' || movido === Infinity || movimientoReducido.matches) lonV = latV = 0;
  }
  pedirCuadro();
};
for (const evento of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(evento, soltar);
function ajustarZoom(factor) {
  camera.fov = THREE.MathUtils.clamp(camera.fov * factor, 7, 95);
  camera.updateProjectionMatrix();
  pedirCuadro();
}
el.addEventListener('wheel', (e) => {
  if (e.ctrlKey || !e.deltaY) return;
  e.preventDefault();
  vuelo++;
  lonV = latV = 0;
  if (girar) $('#b-girar').click();
  const unidad = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
  ajustarZoom(Math.exp(THREE.MathUtils.clamp(e.deltaY * unidad * .001, -.35, .35)));
  ayuda.hidden = true;
}, { passive: false });

$('#buscar').addEventListener('submit', (e) => {
  e.preventDefault();
  const m = ($('#q').value.match(/\d+/g) || []).map(Number);
  const i = L.findIndex((l) => l.m === m[0] && l.l === m[1]);
  if (m.length < 2) aviso('Escribe manzana y lote, por ejemplo 15-7.');
  else if (i < 0) aviso(`No encontré el lote ${m[1]} en la manzana ${m[0]}.`);
  else {
    $('#q').blur();
    verBusqueda(false);
    enfocarLote(i);
  }
});
function enfocarLote(i) {
  const lote = L[i];
  if (fotoOriginal) modoFoto(false);
  if (!mostrarLotes) $('#b-lotes').click();
  if (!visibles[lote.e]) document.querySelector(`#conteo [data-estado="${lote.e}"]`).click();
  if (zonaSel && zonaSel !== lote.z) elegirSeccion(lote.z);
  if (girar) $('#b-girar').click();
  abrir(i);
  volarA(i);
}
document.addEventListener('keydown', (e) => {
  if ($('#detalle-modelo').open || e.target.matches('input,select')) return;
  if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('sin-ui');
  if (e.key === 'Escape') cerrar();
  const tecla = { ArrowLeft: () => girarVista(-15), ArrowRight: () => girarVista(15), ArrowUp: () => girarVista(0, 8),
    ArrowDown: () => girarVista(0, -8), '+': () => acercar(1 / 1.25), '-': () => acercar(1.25) }[e.key];
  if (tecla && (e.target === document.body || e.target === el || e.target.closest('.controles'))) {
    e.preventDefault();
    ayuda.hidden = true;
    tecla();
  }
});

// ---------- Botones de giro, acercamiento, brújula y pantalla completa ----------
function girarVista(grados, alto = 0) { if (girar) $('#b-girar').click(); animarA(lon + grados, lat + alto, camera.fov, 600); }
function acercar(k) { animarA(lon, lat, THREE.MathUtils.clamp(camera.fov * k, 7, 95), 400); }
$('#b-izq').onclick = () => girarVista(-45);
$('#b-der').onclick = () => girarVista(45);
$('#b-acercar').onclick = () => acercar(1 / 1.4);
$('#b-alejar').onclick = () => acercar(1.4);
$('#brujula').onclick = () => { if (girar) $('#b-girar').click(); animarA(-yawFoto, lat, camera.fov, 800); };
const botonPantalla = $('#b-pantalla');
botonPantalla.hidden = !document.fullscreenEnabled; // iPhone no la permite
botonPantalla.onclick = () => document.fullscreenElement ? document.exitFullscreen()
  : document.documentElement.requestFullscreen().catch(() => aviso('Tu navegador no permitió la pantalla completa.'));
document.addEventListener('fullscreenchange', () => botonPantalla.setAttribute('aria-pressed', String(!!document.fullscreenElement)));
function verBusqueda(activa) {
  $('#buscar').hidden=!activa;
  $('#b-buscar').setAttribute('aria-expanded',activa);
  if (activa) {
    if (matchMedia('(max-width:700px)').matches && sel >= 0) cerrar();
    $('.panel').open = true;
    $('.panel').scrollTop=0;
    $('#q').focus();
  }
}
$('#b-buscar').onclick=()=>verBusqueda($('#buscar').hidden);
$('.panel').addEventListener('toggle',()=>{if(!$('.panel').open) verBusqueda(false)});
$('#q').onkeydown=e=>{
  if(e.key==='Escape'){verBusqueda(false);$('#b-buscar').focus()}
};

// ---------- Etiquetas de manzana ----------
const manz = new Map();
L.forEach((l) => { const m = manz.get(l.m) || { v: new THREE.Vector3(), n: 0, z: l.z }; m.v.add(l.centro); m.n++; manz.set(l.m, m); });
const capaEtq = $('#etiquetas');
const etqs = [...manz].map(([num, m]) => {
  const d = document.createElement('div'); d.className = 'etq ui'; d.textContent = 'Mz ' + num; capaEtq.appendChild(d);
  return { d, num, z: m.z, p: m.v.divideScalar(m.n).add(new THREE.Vector3(0, 3, 0)) };
});
const tmp = new THREE.Vector3();

// ---------- Lugares del entorno, calles y etapas sobre la foto ----------
const etiqueta = (clase, html) => { const d = document.createElement(clase === 'pin ui' ? 'button' : 'div'); d.className = clase; d.innerHTML = html; capaEtq.appendChild(d); return d; };
// los lugares lejanos se acercan sobre su misma dirección: más allá de 10 km quedarían fuera del plano lejano de la cámara
const lugares = (window.BETANIA_LUGARES || []).map((g) => {
  const d = etiqueta('lugar ui', `<span>${esc(g.n)}${g.d ? `<small>${esc(g.d)}</small>` : ''}</span><i></i>`);
  d.style.setProperty('--alto', g.alto + 'px');
  return { d, p: V(g.p).normalize().multiplyScalar(1000) };
});
const a3 = (x, y) => { const v = new THREE.Vector3(...A.map((f) => f[0] * x + f[1] * y + f[2])); v.y += .3; return v; };
// calles del plano: [letra, x donde empieza, y del eje] en píxeles de la planta general
const calles = [['D', 522, 1799], ['E', 570, 1649.5], ['F', 595, 1506.5], ['G', 595, 1363.5], ['H', 858, 1220.5], ['I', 1448, 1077.5],
  ['J', 1448, 934.5], ['K', 990, 791.5], ['L', 1568, 647.5], ['M', 1664, 504.5], ['N', 1688, 361.5]]
  .map(([letra, x, y]) => ({ d: etiqueta('calle ui', 'Calle ' + letra), p: a3(x + 70, y), q: a3(x + 170, y) }));
const centro = (pts) => pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
const pines = [
  ...SECC.map((s) => ({ ...s, lotes: L.filter((l) => l.z === s.z) })).filter((s) => s.lotes.length).map((s) => {
    const libres = s.lotes.filter((l) => l.e === 'disponible').length;
    return { z: s.z, n: s.n, col: s.col, p: centro(s.lotes.map((l) => l.centro)),
      nota: libres ? libres + (libres === 1 ? ' disponible' : ' disponibles') : 'Vendida' };
  }),
  { z: 'parque', n: 'Parque', col: '#3f8f3a', p: centro(parque.userData.esquinas.map(V)), nota: '' },
].map((s) => {
  const d = etiqueta('pin ui', `<i style="background:${esc(s.col)}"></i>${esc(s.n)}${s.nota ? `<small>${esc(s.nota)}</small>` : ''}`);
  d.type = 'button';
  d.onclick = () => elegirSeccion(s.z);
  return { d, p: s.p.setY(s.p.y + 4) };
});
function proyectar(d, p, ver) {
  tmp.copy(p).project(camera);
  const on = ver && tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05;
  d.style.display = on ? '' : 'none';
  if (on) d.style.left = ((tmp.x + 1) / 2) * innerWidth + 'px', d.style.top = ((1 - tmp.y) / 2) * innerHeight + 'px';
  return on;
}
function moverLugares(verCalles) {
  for (const { d, p } of lugares) proyectar(d, p, verLugares);
  const verPines = !fotoOriginal && !zonaSel && mostrarLotes && camera.fov >= 42;
  for (const { d, p } of pines) proyectar(d, p, verPines);
  for (const { d, p, q } of calles) {
    if (!proyectar(d, p, verCalles)) continue;
    const x = tmp.x * innerWidth, y = tmp.y * innerHeight;
    tmp.copy(q).project(camera);
    let ang = THREE.MathUtils.radToDeg(Math.atan2(y - tmp.y * innerHeight, tmp.x * innerWidth - x));
    if (ang > 90) ang -= 180; else if (ang < -90) ang += 180; // que nunca quede de cabeza
    d.style.transform = `translate(-50%,-50%) rotate(${ang.toFixed(1)}deg)`;
  }
  $('#brujula svg').style.transform = `rotate(${(-(lon + yawFoto)).toFixed(1)}deg)`;
}
function moverEtiquetas() {
  const marca = $('#lote-activo');
  if (sel >= 0 && !fotoOriginal && mostrarLotes) {
    const l = L[sel];
    tmp.copy(l.centro);
    tmp.y += casas.visible && l.e === 'vendido' ? (l.t === 'local' ? C.ALTURA_LOCAL_M || 4.5 : C.ALTURA_CASA_M || 6.4) + 1.2 : .8;
    tmp.project(camera);
    marca.hidden = tmp.z >= 1 || Math.abs(tmp.x)>1 || Math.abs(tmp.y)>1;
    marca.style.left = ((tmp.x+1)*.5)*innerWidth+'px';
    marca.style.top = ((1-tmp.y)*.5)*innerHeight+'px';
  } else marca.hidden = true;
  const ver = !fotoOriginal && camera.fov < 42 && mostrarLotes;
  for (const { d, num, p, z } of etqs) {
    tmp.copy(p).project(camera);
    const on = ver && (sel < 0 || L[sel].m !== num) && (!zonaSel || z === zonaSel) && tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05;
    d.style.display = on ? '' : 'none';
    if (on) d.style.left = ((tmp.x + 1) / 2) * innerWidth + 'px', d.style.top = ((1 - tmp.y) / 2) * innerHeight + 'px';
  }
  moverLugares(ver);
}

// ---------- Bucle ----------
const PANEL = () => (innerWidth > 700 && $('.panel').open ? $('.panel').getBoundingClientRect().right : 0);
function ajustarVista() {
  const limite = tactil.matches ? 1.65 : 2;
  const escala = Math.min(limite, Math.max(devicePixelRatio, Math.sqrt(4e6 / (innerWidth * innerHeight))));
  if (renderer.getPixelRatio() !== escala) renderer.setPixelRatio(escala);
  camera.aspect = innerWidth / innerHeight;
  if (PANEL()) camera.setViewOffset(innerWidth, innerHeight, -PANEL() / 2, 0, innerWidth, innerHeight); else camera.clearViewOffset();
  camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); pedirCuadro();
}
ajustarVista();
addEventListener('resize', ajustarVista);
$('.panel').addEventListener('toggle', ajustarVista);
pintar();
function dibujar() {
  cuadroPendiente = false;
  if (inspector.dibujar()) return;
  if (girar) {
    lon += 0.04;
    pedirCuadro();
  } else if (!arrastre && Math.max(Math.abs(lonV), Math.abs(latV)) > 0.005) {
    lon += lonV; lat += latV;
    lonV *= 0.9; latV *= 0.9;
    pedirCuadro();
  }
  apuntar();
  camera.updateMatrixWorld();
  actualizarDetalle(camera);
  renderer.render(scene, camera);
  moverEtiquetas();
}
const parametros = new URLSearchParams(location.search);
const codigoInicial = parametros.get('lote');
if (codigoInicial) {
  const i = L.findIndex(l => l.id === codigoInicial);
  if (i >= 0) enfocarLote(i); else aviso('Esta unidad no figura en el plano.');
} else if (parametros.get('vista') === 'cancha') elegirSeccion('cancha');
else if (!movimientoReducido.matches) {
  const destino = [lon, lat, camera.fov];
  camera.fov = Math.min(95, camera.fov + 8);
  lat += 4;
  lon -= 5;
  animarA(...destino, 1350);
}
if (codigoInicial || parametros.get('vista') === 'cancha') ayuda.hidden = true;
$('#carga').classList.add('fuera');
window.betania360 = { scene, camera, renderer, L, abrir, volarA, mirarRumbo, elegirSeccion, parque };
