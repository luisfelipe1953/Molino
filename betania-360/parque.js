/* Parque de Betania en Three.js, construido a partir del plano general.
   Todo se define en píxeles del plano (2576 × 2409) y se lleva al marco de la foto 360°
   con la transformación afín BETANIA_PX_A_3D (error < 2 cm). */
import * as THREE from 'three';
import { construirCancha } from './cancha.js';
import { crearCopa } from './vegetacion.js';

// Coordenadas tomadas del recorte del plano (x2) con origen en (860, 860) px
const P = (cx, cy) => [860 + cx / 2, 860 + cy / 2];
const M_PX = 0.28; // metros por píxel del plano

const DISENO = {
  contorno: [[163, 42], [1060, 42], [1060, 540], [30, 540]],
  plazas: [
    [[148, 42], [352, 42], [352, 292], [118, 292]],
    [[112, 302], [352, 302], [352, 540], [32, 540]],
  ],
  futuro: [[660, 46], [1046, 46], [1046, 276], [660, 276]],
  centroCancha: [990.25, 939.75], // coordenadas en píxeles del plano completo
  gimnasio: [[165, 306], [345, 306], [345, 410], [165, 410]],
  juegos: [[185, 488, 22, '#3d8bfd'], [225, 470, 19, '#f5b700'], [262, 490, 22, '#e85d4a'], [298, 470, 19, '#27b36a'], [330, 492, 21, '#8e5cf0']],
  fuentes: [[120, 380, 15], [104, 476, 15]],
  senderos: [
    [[120, 297], [1060, 297]],
    [[36, 527], [1060, 527]],
    [[600, 527], [600, 472], [622, 436], [672, 418], [900, 400], [945, 382], [966, 342], [970, 297]],
    [[970, 297], [970, 527]],
    [[1052, 46], [1052, 540]],
  ],
  bancas: [[400, 312], [540, 312], [700, 312], [860, 312], [640, 400], [700, 398], [290, 426], [330, 426], [850, 428], [760, 540]],
  arboles: [
    [405, 92], [503, 75], [478, 140], [552, 188], [598, 105], [612, 232], [420, 482], [497, 484],
    [645, 355], [715, 350], [785, 352], [858, 345], [928, 333], [1005, 330], [1003, 392], [1012, 455], [1003, 505],
    [645, 455], [718, 462], [790, 470], [870, 462], [935, 440], [380, 230], [560, 255],
  ],
  arbolGrande: [455, 322, 125],
};

function lienzo(w, h, dibujar, repetir = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  dibujar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; return t;
}
function ruido(ctx, w, h, base, vars, n = 2200, r = 2.2) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = vars[i % vars.length]; ctx.globalAlpha = 0.35 + Math.random() * 0.4;
    ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, Math.random() * r + 0.6, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function construirParque(A, texCopa, texPasto) {
  const g = new THREE.Group(); g.name = 'parque';
  const a3 = (px, py, dy = 0) => new THREE.Vector3(
    A[0][0] * px + A[0][1] * py + A[0][2],
    A[1][0] * px + A[1][1] * py + A[1][2] + dy,
    A[2][0] * px + A[2][1] * py + A[2][2]);
  // ejes del plano en 3D (para orientar objetos)
  const ex = a3(1, 0).sub(a3(0, 0)).setY(0).normalize();           // +x del plano ≈ este
  const ey = new THREE.Vector3(0, 1, 0);
  const ez = new THREE.Vector3().crossVectors(ex, ey).normalize();  // ≈ norte
  const Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, ey, ez));

  // --- materiales ---
  texPasto.wrapS = texPasto.wrapT = THREE.RepeatWrapping;
  const texPiso = lienzo(256, 256, (c, w, h) => {
    ruido(c, w, h, '#cfcac1', ['#c4beb3', '#d9d4cb'], 900, 1.5);
    c.strokeStyle = 'rgba(120,110,100,.35)'; c.lineWidth = 2;
    for (let i = 0; i <= w; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
  });
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, ...o });
  const mPasto = std({ map: texPasto });
  const mPiso = std({ map: texPiso });
  const mSendero = std({ color: '#d8cdbb' });
  const mBorde = std({ color: '#ab9e83' });
  const mCaucho = std({ color: '#a87558' });

  // --- piezas ---
  function poligono(ptsCrop, mat, dy, uvM = 10) {
    const px = ptsCrop.map(([x, y]) => P(x, y));
    const tri = THREE.ShapeUtils.triangulateShape(px.map(([x, y]) => new THREE.Vector2(x, y)), []);
    const pos = [], uv = [];
    for (const t of tri) for (const k of t) {
      const [x, y] = px[k]; pos.push(...a3(x, y, dy).toArray()); uv.push((x * M_PX) / uvM, (y * M_PX) / uvM);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m); return m;
  }
  function cinta(lineaCrop, anchoM, mat, dy) {
    const px = lineaCrop.map(([x, y]) => P(x, y)); const w = anchoM / M_PX / 2; const pos = [];
    for (let i = 0; i < px.length - 1; i++) {
      const [x0, y0] = px[i], [x1, y1] = px[i + 1]; const L = Math.hypot(x1 - x0, y1 - y0);
      const nx = -(y1 - y0) / L * w, ny = (x1 - x0) / L * w;
      const q = [[x0 + nx, y0 + ny], [x0 - nx, y0 - ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny]].map(([x, y]) => a3(x, y, dy).toArray());
      pos.push(...q[0], ...q[1], ...q[2], ...q[2], ...q[1], ...q[3]);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m); return m;
  }
  function disco(cx, cy, rCrop, mat, dy) {
    const [x, y] = P(cx, cy); const r = rCrop / 2; const pos = [];
    for (let i = 0; i < 32; i++) {
      const a0 = (i / 32) * Math.PI * 2, a1 = ((i + 1) / 32) * Math.PI * 2;
      pos.push(...a3(x, y, dy).toArray(), ...a3(x + Math.cos(a0) * r, y + Math.sin(a0) * r, dy).toArray(), ...a3(x + Math.cos(a1) * r, y + Math.sin(a1) * r, dy).toArray());
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m); return m;
  }
  const cajaGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const mobiliario = [];
  function caja(cx, cy, w, h, d, color, dy = 0, rot = 0) {
    const [x, y] = P(cx, cy);
    const m = new THREE.Object3D();
    m.position.copy(a3(x, y, dy)); m.quaternion.copy(Q); m.rotateY(rot); m.scale.set(w, h, d);
    mobiliario.push({m,color}); return m;
  }

  // suelo y pisos
  poligono(DISENO.contorno, mPasto, 0.25, 8);
  DISENO.plazas.forEach((p) => poligono(p, mPiso, 0.32, 4));
  DISENO.senderos.forEach((s) => { cinta(s, 3.0, mBorde, 0.34); cinta(s, 2.3, mSendero, 0.38); });
  const cancha = construirCancha();
  const ejeLargo = a3(0,1).sub(a3(0,0)).normalize();
  const ejeCorto = a3(1,0).sub(a3(0,0)).normalize();
  const normal = ejeLargo.clone().cross(ejeCorto).normalize();
  const marco = new THREE.Matrix4().makeBasis(ejeCorto,normal,ejeCorto.clone().cross(normal));
  cancha.quaternion.setFromRotationMatrix(marco);
  cancha.position.copy(a3(...DISENO.centroCancha,.47)); g.add(cancha);
  cancha.updateMatrixWorld();
  g.userData.esquinasCancha = [[-9,0,-17],[9,0,-17],[9,2,17],[-9,2,17]].map(
    p => cancha.localToWorld(new THREE.Vector3(...p)).toArray());
  // gimnasio al aire libre y juegos
  poligono(DISENO.gimnasio, mCaucho, 0.4);
  [[200, 330], [235, 360], [270, 330], [305, 360], [320, 330]].forEach(([x, y], i) => {
    caja(x, y, 0.12, 2.2, 0.12, '#2b6cb0', 0.4); caja(x, y, 1.8, 0.12, 0.12, '#2b6cb0', 2.2);
    if (i % 2) caja(x, y + 12, 1.2, 0.5, 0.6, '#f0a500', 0.4);
  });
  const cauchos = ['#768f96','#b69563','#a66a53','#739683','#907e8b'];
  DISENO.juegos.forEach(([x, y, r], i) => {
    const col = cauchos[i];
    disco(x, y, r, std({color:col}), .42);
    if (i%2 === 0) {
      for (const dx of [-5,5]) for (const dz of [-5,5]) caja(x+dx,y+dz,.10,2.55,.10,'#81664c',.42);
      caja(x,y,1.6,.14,1.6,'#9d805e',1.52); caja(x,y,2.0,.15,2.0,col,2.97);
      const t=caja(x,y+11,.62,.11,2.3,'#bec2b9',.98); t.rotateX(-.49);
    } else {
      for (const dx of [-9,9]) caja(x+dx,y,.12,2.35,.14,'#706957',.42);
      caja(x,y,2.7,.13,.14,'#716650',2.76);
      for (const dx of [-2,2]) caja(x+dx,y,.035,1.6,.035,'#656862',1.10);
      caja(x,y,.72,.08,.37,'#8f704d',1.02);
    }
  });
  DISENO.fuentes.forEach(([x,y,r]) => {
    disco(x,y,r,std({color:'#a19b90'}),.46);
    disco(x,y,r*.80,std({color:'#6f9c99',roughness:.16,metalness:.22}),.49);
  });
  DISENO.bancas.forEach(([x,y]) => {
    for (const dx of [-5,5]) caja(x+dx,y,.15,.37,.4,'#595950',.38);
    caja(x,y,1.9,.11,.47,'#977758',.73);
    caja(x,y+1.5,1.9,.32,.085,'#876c51',.84);
  });

  // árbol de 4 m con copa de 3,5 m y algunos más grandes, más el samán central
  const nA = DISENO.arboles.length;
  const tronco = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.32, 1, 6).translate(0, 0.5, 0), std({ color: '#6b4a2f', side: THREE.FrontSide }), nA + 6);
  const {geometria:follaje, material:hojas} = crearCopa(texCopa);
  const copa = new THREE.InstancedMesh(follaje, hojas, nA + 6);
  tronco.castShadow = copa.castShadow = true; copa.receiveShadow = true;
  const M4 = new THREE.Matrix4(), S = new THREE.Vector3(), I = new THREE.Quaternion(), verdes = ['#fff4d6', '#e8f2e4', '#f0f1d8', '#fffde7'].map((c) => new THREE.Color(c));
  let k = 0;
  const arbol = (pos, rCopa, alto, color) => {
    tronco.setMatrixAt(k, M4.compose(pos, I, S.set(1 + rCopa / 6, alto * 0.55, 1 + rCopa / 6)));
    const c = pos.clone(); c.y += alto * 0.50;
    copa.setMatrixAt(k, M4.compose(c, I, S.set(rCopa * 1.13, rCopa, rCopa * 1.06)));
    copa.setColorAt(k, color); k++;
  };
  DISENO.arboles.forEach(([x, y], i) => {
    const r = 3 + ((i * 37) % 10) / 10 * 1.6;
    arbol(a3(...P(x, y), 0.3), r, 6.5 + r * 0.6, verdes[i % verdes.length]);
  });
  const [gx, gy, gr] = DISENO.arbolGrande; const R = (gr / 2) * M_PX; // ≈ 17 m de copa
  const cen = a3(...P(gx, gy), 0.3);
  arbol(cen, R * 0.62, 15, verdes[2]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, p = cen.clone().addScaledVector(ex, Math.cos(a) * R * 0.45).addScaledVector(ez, Math.sin(a) * R * 0.45);
    arbol(p, R * 0.42, 12.5, verdes[i % 4]);
  }
  tronco.count = copa.count = k;
  g.add(tronco, copa);

  // área 3 de futuro desarrollo
  const letrero = lienzo(512, 180, (c, w, h) => {
    c.fillStyle = '#414e40'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f1edd9'; c.textAlign = 'center';
    c.font = '600 43px sans-serif'; c.fillText('Desarrollo futuro', w/2, 77);
    c.font = '35px sans-serif'; c.fillText('1.800 m²', w/2, 134);
  }, false);
  const aviso = new THREE.Mesh(new THREE.PlaneGeometry(6,2.1),
    new THREE.MeshBasicMaterial({map:letrero, toneMapped:false, side:THREE.DoubleSide}));
  aviso.position.copy(a3(...P(747,275),2.4)); aviso.lookAt(0,0,0); g.add(aviso);
  for (const x of [731,762]) caja(x,275,.13,2,.13,'#665c4b',.35);

  const piezas = new THREE.InstancedMesh(cajaGeo, std({color:0xffffff,side:THREE.FrontSide}), mobiliario.length);
  for (const [i,{m,color}] of mobiliario.entries()) {
    m.updateMatrix(); piezas.setMatrixAt(i,m.matrix); piezas.setColorAt(i,new THREE.Color(color));
  }
  piezas.castShadow = piezas.receiveShadow = true; g.add(piezas);
  // puntos para encuadrar la cámara
  g.userData.esquinas = DISENO.contorno.map(([x, y]) => a3(...P(x, y)).toArray());
  return g;
}
