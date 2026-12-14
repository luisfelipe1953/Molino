import * as T from '../betania-360/vendor/three/three.module.min.js';
import plantas from './planos/plantas.js';

// Unidades en cm. X y Z son los de la planta, el acceso mira hacia +Z e Y sube desde el primer piso.
const NIVEL = 275, LOSA = 20, MURO = NIVEL - LOSA, PRETIL = 65, CORTE = 150, CIMA = 900;
const limitar = T.MathUtils.clamp;
const media = matchMedia('(prefers-reduced-motion:reduce)');
const fino = matchMedia('(pointer:fine)').matches;
const BLANCO = 0xf4f1ea, NEGRO = 0x2a2a28, NOGAL = 0x7d553a, ROBLE = 0xb68b5e, LINO = 0xe4d8c2,
  HUESO = 0xf7f4ec, OLIVA = 0x6e7b5d, ARCILLA = 0xb86d4b, PIEDRA = 0xc9c3b7, VIDRIO = 0xe4eeec;

// Lo que los planos no dibujan: el recorrido de cada escalera ('d' es un descanso y el resto
// dice hacia dónde sube), los huecos reales de la losa, las barandas y la ventana del estudio
// que se ve en el render de la fachada.
const EXTRAS = {
  unifamiliar: {
    escalera: [[335, 695, 495, 810, '+x'], [495, 695, 655, 810, 'd'], [495, 570, 655, 695, '-z']],
    hueco: [[340, 695, 495, 805], [495, 570, 650, 805]],
    zonas2: [['interior', 340, 570, 495, 695], ['piso', 325, 1310, 650, 1330]],
    barandas2: [[340, 695, 495, 695], [495, 570, 495, 695], [325, 1324, 650, 1324]],
    ventanas1: [[400, 985, 600, 1000]],
    tanque: [560, 110],
    paneles: [[0, 317, 1330, 255, 615]],
    marcos: [[317, 1330, 337, 1344, 255, 615], [650, 1330, 670, 1344, 255, 615],
      [317, 1330, 670, 1344, 518, 615], [317, 1330, 670, 1344, 255, 279]],
  },
  bifamiliar: {
    escalera: [[20, 1060, 145, 1245, '-z'], [20, 1000, 285, 1060, 'd'], [160, 1060, 285, 1245, '+z']],
    muretes1: [[145, 1060, 160, 1245]],
    hueco: [[20, 1000, 280, 1240]],
    barandas2: [[280, 1000, 280, 1190], [470, 20, 470, 245]],
    tanque: [385, 120],
    paneles: [[280, 670, 1310, 255, 615]],
  },
  'local-altillo': {
    escalera: [[20, 450, 130, 885, '-z']],
    hueco: [[20, 450, 130, 875]],
    zonas2: [['interior', 20, 430, 130, 450]],
    barandas2: [[150, 430, 660, 430]],
    ventanas2: [[150, 990, 660, 1000]],
    paneles: [[0, 670, 1000, 255, 615]],
  },
  'local-apto': {
    escalera: [[20, 450, 130, 885, '-z']],
    hueco: [[20, 450, 130, 830]],
    paneles: [[0, 670, 1000, 255, 615]],
  },
};

const cargar = nombre => new Promise((ok, mal) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => mal(new Error('No se pudo cargar ' + nombre));
  img.src = new URL('../betania-360/img/' + nombre, import.meta.url).href;
});
const [ambiente, adoquin, pradera, puertaImg, estuco] = await Promise.all(
  ['ambiente-2k.jpg', 'adoquin.webp', 'pradera.webp', 'puerta-hd.webp', 'estuco-hd.webp'].map(cargar));

function textura(fuente, repetir = true) {
  const t = new T.Texture(fuente);
  t.colorSpace = T.SRGBColorSpace;
  if (repetir) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
function lienzo(lado, pintar) {
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  pintar(c.getContext('2d'), lado);
  return textura(c);
}
// Vetas y trama en gris claro: cada pieza las tiñe con su propio color.
const veta = lienzo(256, (g, n) => {
  g.fillStyle = '#ececec'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 110; i++) {
    const y = Math.random() * n, fase = Math.random() * 6.3, onda = 1 + (i % 3);
    g.strokeStyle = `rgba(80,50,22,${.03 + Math.random() * .09})`;
    g.lineWidth = .5 + Math.random() * 2.4;
    g.beginPath();
    for (let x = 0; x <= n; x += 8) g.lineTo(x, y + Math.sin(x / n * 6.283 * onda + fase) * 3);
    g.stroke();
  }
});
const tejido = lienzo(64, (g, n) => {
  const d = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const v = 226 + ((i % n + (i / n | 0)) % 2) * 12 + Math.random() * 17;
    d.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(d, 0, 0);
});
const estucoClaro = lienzo(512, (g, n) => {
  g.drawImage(estuco, 0, 0, n, n);
  g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, 0, n, n);
});
const panel = lienzo(256, (g, n) => {
  g.drawImage(estuco, 0, 0, n, n);
  g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, 0, n, n);
  g.fillStyle = 'rgba(45,35,25,.6)'; g.fillRect(0, 0, n, 2); g.fillRect(0, 0, 2, n);
});
const cielo = textura(ambiente, false);
cielo.mapping = T.EquirectangularReflectionMapping;

// El plano de corte deja ver cada piso por dentro. Las caras traseras que descubre se pintan
// planas, como el muro relleno de los planos, y así el corte se lee macizo.
const plano = new T.Plane(new T.Vector3(0, -1, 0), CIMA);
const CAPA = {obra: '.09,.231,.208', madera: '.43,.32,.22', otro: '.35,.35,.32'};
function material(parametros, {escala = 0, capa = 'otro', corte = true} = {}) {
  const m = new T.MeshStandardMaterial(parametros);
  if (corte) Object.assign(m, {clippingPlanes: [plano], clipShadows: true});
  if (corte && capa) m.side = T.DoubleSide;
  m.customProgramCacheKey = () => [escala, corte && capa].join();
  m.onBeforeCompile = s => {
    if (escala) {
      // Textura proyectada en coordenadas del mundo: el grano no se estira con la escala de cada pieza.
      s.vertexShader = 'varying vec3 vMundo, vEje;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 pm = vec4(transformed, 1.); vec3 nm = objectNormal;
        #ifdef USE_INSTANCING
          pm = instanceMatrix * pm; nm = mat3(instanceMatrix) * nm;
        #endif
        vMundo = (modelMatrix * pm).xyz; vEje = abs(normalize(mat3(modelMatrix) * nm));`);
      s.fragmentShader = 'varying vec3 vMundo, vEje;\n' + s.fragmentShader.replace('#include <map_fragment>', `
        vec2 uvMundo = vEje.x > vEje.y && vEje.x > vEje.z ? vMundo.zy : vEje.y > vEje.z ? vMundo.xz : vMundo.xy;
        diffuseColor *= texture2D(map, uvMundo * ${escala.toFixed(5)});`);
    }
    if (corte && capa) s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>',
      `#include <dithering_fragment>\n  if (!gl_FrontFacing) gl_FragColor = vec4(${CAPA[capa]}, 1.);`);
  };
  return m;
}
const MAT = {
  obra: material({map: estucoClaro, roughness: .92}, {escala: 1 / 190, capa: 'obra'}),
  panel: material({map: panel, roughness: .86}, {escala: 1 / 120, capa: 'obra'}),
  madera: material({map: veta, roughness: .56}, {escala: 1 / 120, capa: 'madera'}),
  tela: material({map: tejido, roughness: 1}, {escala: 1 / 14}),
  liso: material({roughness: .17}),
  metal: material({roughness: .36, metalness: .7}),
  hoja: material({roughness: .72}),
  vidrio: Object.assign(new T.MeshStandardMaterial({roughness: .03, metalness: .15, transparent: true, opacity: .28,
    depthWrite: false, side: T.DoubleSide}), {clippingPlanes: [plano]}),
  'p-obra': material({map: textura(estuco), roughness: .95}, {escala: 1 / 60, corte: false}),
  'p-hoja': material({roughness: .78}, {corte: false}),
};
const puertaMat = material({map: textura(puertaImg, false), roughness: .5}, {capa: 'madera'});

function textil() {
  const g = new T.BoxGeometry(1, 1, 1, 4, 4, 4), p = g.attributes.position;
  const v = new T.Vector3(), q = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    q.copy(v).clampScalar(-.38, .38);
    v.sub(q).normalize().multiplyScalar(.12).add(q);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
const FORMA = {caja: new T.BoxGeometry(), cilindro: new T.CylinderGeometry(.5, .5, 1, 28),
  hoja: new T.SphereGeometry(.5, 9, 7), esfera: new T.SphereGeometry(.5, 14, 10), tela: textil()};

// Restar del perímetro los espacios y vanos. Combinar las celdas contiguas para no
// repetir caras de muro a lo largo de una misma línea.
function recortar(losas, huecos) {
  const limites = [...losas, ...huecos];
  const eje = k => [...new Set(limites.flatMap(r => [r[k], r[k + 2]]))].sort((a, b) => a - b);
  const xs = eje(0), zs = eje(1), lista = [];
  for (let j = 1; j < zs.length; j++) {
    let inicio = null;
    for (let i = 1; i <= xs.length; i++) {
      const x = xs[i - 1], z = zs[j - 1];
      const dentro = r => x >= r[0] && x < r[2] && z >= r[1] && z < r[3];
      if (losas.some(dentro) && !huecos.some(dentro)) {
        inicio ??= x;
      } else if (inicio !== null) {
        const anterior = lista.find(r => r[0] === inicio && r[2] === x && r[3] === z);
        if (anterior) anterior[3] = zs[j];
        else lista.push([inicio, z, x, zs[j]]);
        inicio = null;
      }
    }
  }
  return lista;
}
const interseccion = (as, bs) => as.flatMap(a => bs.map(b => [Math.max(a[0], b[0]), Math.max(a[1], b[1]),
  Math.min(a[2], b[2]), Math.min(a[3], b[3])])).filter(r => r[0] < r[2] && r[1] < r[3]);

// Franja de un grueso dado por dentro del borde de una superficie (los pretiles de la cubierta).
// Los planos vienen en una retícula de 5 cm, así que se recorre celda por celda.
function contorno(rects, grueso = 15) {
  const P = 5, W = Math.max(...rects.map(r => r[2])) / P, H = Math.max(...rects.map(r => r[3])) / P;
  const lleno = new Uint8Array(W * H), borde = new Uint8Array(W * H);
  for (const [x, z, u, v] of rects) for (let j = z / P; j < v / P; j++) lleno.fill(1, j * W + x / P, j * W + u / P);
  const hay = (i, j) => i >= 0 && j >= 0 && i < W && j < H && lleno[j * W + i];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!hay(i, j)) continue;
    for (let s = 1; s <= grueso / P && !borde[j * W + i]; s++)
      for (const [a, b] of [[s, 0], [-s, 0], [0, s], [0, -s], [s, s], [-s, s], [s, -s], [-s, -s]])
        if (!hay(i + a, j + b)) borde[j * W + i] = 1;
  }
  const lista = [];
  let previas = new Map();
  for (let j = 0; j < H; j++) {
    const fila = new Map();
    for (let i = 0; i < W;) {
      if (!borde[j * W + i]) { i++; continue; }
      let f = i;
      while (f < W && borde[j * W + f]) f++;
      let r = previas.get(i * 1e4 + f);
      if (r) r[3] = (j + 1) * P;
      else lista.push(r = [i * P, j * P, f * P, (j + 1) * P]);
      fila.set(i * 1e4 + f, r);
      i = f;
    }
    previas = fila;
  }
  return lista;
}
function patron(g, img, cm) {
  const p = g.createPattern(img, 'repeat');
  p.setTransform(new DOMMatrix().scale(cm / img.width));
  return p;
}

function construir(tipo) {
  const p1 = plantas[tipo + '-1'], p2 = plantas[tipo + '-2'], ex = EXTRAS[tipo] ?? {};
  const largo = Math.max(...p1.losas.map(r => r[3]));
  const local = tipo.startsWith('local');
  const raiz = new T.Group(), arboles = new T.Group(), lotes = {}, objeto = new T.Object3D(), desechar = [];
  let semilla = 2773, base = 0, destino = 'casa', g;
  const azar = () => ((semilla = semilla * 16807 % 2147483647) - 1) / 2147483646;
  function pieza(x, z, w, d, h, y, c, m = 'obra', f = 'caja', giro = 0, rotX = 0, rotZ = 0) {
    objeto.position.set(x, base + y + h / 2, z);
    objeto.scale.set(w, h, d);
    objeto.rotation.set(rotX, giro, rotZ, 'YXZ');
    objeto.updateMatrix();
    (lotes[destino + '|' + m + '|' + f] ??= []).push([objeto.matrix.clone(), c]);
  }
  const cilindro = (x, z, r, h, y, c, m = 'obra') => pieza(x, z, r, r, h, y, c, m, 'cilindro');
  // Pieza alineada con un vano: t corre a lo largo del muro y el grueso lo atraviesa.
  const vano = (a, b, enX) => (t, l, grueso, h, y, c, m = 'obra') =>
    enX ? pieza(a + t, b, l, grueso, h, y, c, m) : pieza(a, b + t, grueso, l, h, y, c, m);

  // Las sombras de contacto se hornean en el piso una sola vez: girar en el móvil sigue siendo ligero.
  function sombra(x, z, w, d, radio = 14, opacidad = .36) {
    const k = g.getTransform().a;
    g.save();
    g.shadowColor = `rgba(46,30,17,${opacidad})`;
    g.shadowBlur = radio * k; g.shadowOffsetX = 5000;
    g.fillStyle = '#27241e'; g.fillRect(x - w / 2 - 5000 / k, z - d / 2, w, d);
    g.restore();
  }
  function baldosas(x, z, u, v, lado, fondo, junta, variacion = 6) {
    g.fillStyle = fondo; g.fillRect(x, z, u - x, v - z);
    for (let i = x; i < u; i += lado) for (let j = z; j < v; j += lado) {
      const t = (azar() - .5) * variacion;
      g.fillStyle = t > 0 ? `rgba(255,253,245,${t / 30})` : `rgba(70,52,34,${-t / 30})`;
      g.fillRect(i, j, lado, lado);
    }
    g.strokeStyle = junta; g.lineWidth = .6;
    g.beginPath();
    for (let i = x + lado; i < u; i += lado) { g.moveTo(i, z); g.lineTo(i, v); }
    for (let j = z + lado; j < v; j += lado) { g.moveTo(x, j); g.lineTo(u, j); }
    g.stroke();
  }
  function tablas(x, z, u, v) {
    for (let i = x; i < u; i += 19) {
      for (let j = z - azar() * 160; j < v;) {
        const l = 90 + azar() * 110, tono = 168 + azar() * 26 | 0;
        g.fillStyle = `rgb(${tono + 36},${tono + 4},${tono - 36})`;
        g.fillRect(i, j, 19, l);
        for (let k = 0; k < 5; k++) {
          g.fillStyle = `rgba(95,58,25,${.05 + azar() * .08})`;
          g.fillRect(i + 1 + azar() * 17, j + azar() * l * .3, .5, l * (.4 + azar() * .6));
        }
        g.strokeStyle = 'rgba(80,50,24,.38)'; g.lineWidth = .45; g.strokeRect(i, j, 19, l);
        j += l;
      }
    }
  }
  function pasto(x, z, u, v) {
    g.fillStyle = patron(g, pradera, 110); g.fillRect(x, z, u - x, v - z);
    for (let i = 0; i < (u - x) * (v - z) / 45; i++) {
      g.fillStyle = azar() < .5 ? 'rgba(232,244,176,.11)' : 'rgba(22,52,22,.13)';
      g.fillRect(x + azar() * (u - x), z + azar() * (v - z), 1.2, 3.5);
    }
  }
  // Lienzo del piso con los acabados de cada espacio, a la escala de la planta.
  function suelo(p, zonas, escaleras, abiertos, sup) {
    const alto = Math.max(...p.losas.map(r => r[3])), k = fino ? 2 : 1.3;
    const color = document.createElement('canvas'), aspereza = document.createElement('canvas');
    color.width = Math.round(670 * k); color.height = Math.round(alto * k);
    aspereza.width = 168; aspereza.height = Math.round(alto / 4);
    g = color.getContext('2d');
    const r = aspereza.getContext('2d');
    g.scale(k, k); r.scale(.25, .25);
    const forma = new Path2D();
    for (const [x, z, u, v] of recortar(p.losas, abiertos)) forma.rect(x, z, u - x, v - z);
    g.clip(forma); r.clip(forma);
    g.fillStyle = '#b8b3a8'; g.fillRect(0, 0, 670, alto);
    r.fillStyle = '#ccc'; r.fillRect(0, 0, 670, alto);
    function pintar(tipoZona, [x, z, u, v]) {
      if (tipoZona === 'vacio') return;
      g.save(); g.beginPath(); g.rect(x, z, u - x, v - z); g.clip();
      let rugosidad = .5;
      if (tipoZona === 'verde') { pasto(x, z, u, v); rugosidad = 1; }
      else if (tipoZona === 'piso' && !sup && Math.min(u - x, v - z) <= 110) {
        pasto(x, z, u, v); rugosidad = .9;
        for (let j = z + 8; j < v - 30; j += 60) {
          g.fillStyle = '#d4cfc5'; g.fillRect(x + 9, j, u - x - 18, 48);
          g.fillStyle = 'rgba(40,30,20,.12)'; g.fillRect(x + 9, j + 46, u - x - 18, 2);
        }
      }
      else if (tipoZona === 'piso' && !sup) {
        g.fillStyle = patron(g, adoquin, 90); g.fillRect(x, z, u - x, v - z);
        g.fillStyle = 'rgba(120,110,95,.12)'; g.fillRect(x, z, u - x, v - z); rugosidad = .85;
      }
      else if (tipoZona === 'humedo') { baldosas(x, z, u, v, 30, '#e5e3dd', '#c6c2ba'); rugosidad = .3; }
      else if (tipoZona === 'piso') { baldosas(x, z, u, v, 45, '#cdc5b8', '#a99f90'); rugosidad = .6; }
      else if (sup || tipoZona === 'closet') { tablas(x, z, u, v); rugosidad = .55; }
      else if (local) { baldosas(x, z, u, v, 80, '#d2cdc5', '#b8b1a5', 3); rugosidad = .45; }
      else { baldosas(x, z, u, v, 60, '#e3dcd0', '#c6bdaf'); rugosidad = .34; }
      g.restore();
      const gris = Math.round(rugosidad * 255);
      r.fillStyle = `rgb(${gris},${gris},${gris})`; r.fillRect(x, z, u - x, v - z);
    }
    for (const [tipoZona, ...rect] of zonas) pintar(tipoZona, rect);
    for (const rect of [...escaleras, ...p.puertas]) pintar('interior', rect);
    return () => {
      const mapa = new T.CanvasTexture(color), rugoso = new T.CanvasTexture(aspereza);
      mapa.colorSpace = T.SRGBColorSpace; mapa.anisotropy = 8;
      const mat = material({map: mapa, roughnessMap: rugoso, roughness: 1, alphaTest: .5}, {capa: null});
      const malla = new T.Mesh(new T.PlaneGeometry(670, alto), mat);
      malla.rotation.x = -Math.PI / 2;
      malla.position.set(335, base + .4, alto / 2);
      malla.receiveShadow = true;
      raiz.add(malla);
      desechar.push(mapa, rugoso, mat, malla.geometry);
    };
  }

  // Carpintería negra con vidrio, como en el render: marco, parales y un paño por módulo.
  function carpinteria(a, b, enX, L, s, h, partes) {
    const en = vano(a, b, enX);
    en(0, L, 7, 5, s, NEGRO, 'metal');
    en(0, L, 7, 5, h - 5, NEGRO, 'metal');
    for (const t of [-1, 1]) en(t * (L / 2 - 2.5), 5, 7, h - s, s, NEGRO, 'metal');
    for (let i = 1; i < partes; i++) en(-L / 2 + i * L / partes, 4, 6, h - s - 10, s + 5, NEGRO, 'metal');
    en(0, L - 6, 1.2, h - s - 10, s + 5, VIDRIO, 'vidrio');
  }
  function alturas([x, z, u, v], zonas, sup) {
    if (zonas.some(([k, a, b, c, d]) => k === 'humedo' && a <= u + 2 && c >= x - 2 && b <= v + 2 && d >= z - 2)) return [150, 215];
    if (!sup && local) return [12, 240];
    return Math.max(u - x, v - z) >= 140 ? [55, 225] : [95, 220];
  }
  function ventana([x, z, u, v], [s, h]) {
    const w = u - x, d = v - z, enX = w > d, a = (x + u) / 2, b = (z + v) / 2, L = enX ? w : d;
    pieza(a, b, w, d, s, 0, BLANCO);
    if (h < MURO) pieza(a, b, w, d, MURO - h, h, BLANCO);
    if (s > 20) vano(a, b, enX)(0, L + 6, (enX ? d : w) + 7, 3, s - 3, PIEDRA);
    carpinteria(a, b, enX, L, s, h, Math.max(1, Math.round(L / 95)));
    sombra(a, b, w + 6, d + 6, 16, .45);
  }
  function puerta([x, z, u, v], zonas, escaleras) {
    const w = u - x, d = v - z, enX = w > d, a = (x + u) / 2, b = (z + v) / 2, L = enX ? w : d, e = enX ? d : w;
    const dentro = (px, pz) => zonas.some(([k, zx, zz, zu, zv]) => /interior|humedo|closet/.test(k)
      && zx <= px && px <= zu && zz <= pz && pz <= zv)
      || escaleras.some(([zx, zz, zu, zv]) => zx <= px && px <= zu && zz <= pz && pz <= zv);
    const s = e / 2 + 6;
    const exterior = !(enX ? dentro(a, b - s) && dentro(a, b + s) : dentro(a - s, b) && dentro(a + s, b));
    // Ventanales a patios y balcones, y la vitrina de los locales; la entrada del apartamento es de madera.
    const vidriera = exterior && (L >= 150 || (local && !(tipo === 'local-apto' && a < 150)));
    const cabeza = vidriera ? 235 : exterior ? 222 : 210;
    const en = vano(a, b, enX);
    pieza(a, b, w, d, MURO - cabeza, cabeza, BLANCO);
    if (vidriera) carpinteria(a, b, enX, L, 0, cabeza, L >= 150 ? 2 : 1);
    else if (exterior) {
      const hoja = new T.Mesh(new T.BoxGeometry(L - 4, cabeza - 2, 5), puertaMat);
      hoja.position.set(a, base + cabeza / 2 - 1, b);
      hoja.rotation.y = enX ? 0 : Math.PI / 2;
      hoja.castShadow = hoja.receiveShadow = true;
      raiz.add(hoja);
      desechar.push(hoja.geometry);
      en(L / 2 - 12, 2.5, e + 6, 32, 98, NEGRO, 'metal');
    } else {
      for (const t of [-1, 1]) en(t * (L / 2 - 2), 4, e + 3, cabeza, 0, ROBLE, 'madera');
      en(0, L, e + 3, 4, cabeza - 4, ROBLE, 'madera');
    }
  }
  function escalera(tramos) {
    const pasos = tramos.map(([x, z, u, v, s]) => s === 'd' ? 1 : Math.max(1, Math.round((s[1] === 'x' ? u - x : v - z) / 28)));
    const contrahuella = NIVEL / (pasos.reduce((a, b) => a + b) + 1);
    let k = 0;
    tramos.forEach(([x, z, u, v, s], i) => {
      for (let j = 0; j < pasos[i]; j++) {
        let [x0, z0, x1, z1] = [x, z, u, v];
        if (s !== 'd') {
          const enX = s[1] === 'x', a = enX ? x : z, b = enX ? u : v, l = (b - a) / pasos[i];
          const c = s[0] === '+' ? a + j * l : b - (j + 1) * l;
          if (enX) [x0, x1] = [c, c + l]; else [z0, z1] = [c, c + l];
        }
        const h = ++k * contrahuella;
        pieza((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, h - 4, 0, 0xe9e4da);
        pieza((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0 + 1, z1 - z0 + 1, 4, h - 4, ROBLE, 'madera');
      }
    });
  }
  function baranda([x0, z0, x1, z1], alto = 96) {
    const l = Math.hypot(x1 - x0, z1 - z0), giro = Math.atan2(x1 - x0, z1 - z0), a = (x0 + x1) / 2, b = (z0 + z1) / 2;
    pieza(a, b, 1.2, l - 6, alto - 9, 4, VIDRIO, 'vidrio', 'caja', giro);
    pieza(a, b, 4.5, l, 4, alto - 4, NEGRO, 'metal', 'caja', giro);
    pieza(a, b, 5, l, 4, 0, NEGRO, 'metal', 'caja', giro);
    for (const t of [-.5, .5]) pieza(a + (x1 - x0) * t * (1 - 4 / l), b + (z1 - z0) * t * (1 - 4 / l), 4, 4, alto, 0, NEGRO, 'metal');
  }
  function closet(x, z, u, v) {
    const w = u - x, d = v - z, a = (x + u) / 2, b = (z + v) / 2, enX = w > d, L = enX ? w : d, n = Math.max(1, Math.round(L / 55));
    pieza(a, b, w - 2, d - 2, 228, 0, 0xdccdb4, 'madera');
    for (let i = 1; i < n; i++) for (const lado of [-1, 1]) {
      const t = -L / 2 + i * L / n, e = lado * ((enX ? d : w) / 2 - .6);
      if (enX) pieza(a + t, b + e, .8, 1.6, 220, 4, 0x6b5a45, 'madera');
      else pieza(a + e, b + t, 1.6, .8, 220, 4, 0x6b5a45, 'madera');
    }
    sombra(a, b, w + 8, d + 8, 14, .45);
  }

  // Mobiliario indicativo, independiente de los contornos y las cotas.
  function planta(x, z, s = 1) {
    cilindro(x, z, 34 * s, 34 * s, 0, 0xb27a5c);
    cilindro(x, z, 31 * s, 2, 34 * s, 0x4d3927);
    cilindro(x, z, 4 * s, 45 * s, 35 * s, 0x5b6033, 'hoja');
    for (let i = 0; i < 27; i++) {
      const a = i * 2.4, radio = (12 + azar() * 13) * s;
      pieza(x + Math.sin(a) * radio, z + Math.cos(a) * radio, (11 + azar() * 7) * s, 55 * s, 9 * s, (60 + azar() * 34) * s,
        [0x3f633c, 0x799046, 0x456237, 0x87995a][i % 4], 'hoja', 'hoja', a, -.25 - azar() * .85);
    }
    sombra(x, z, 52 * s, 48 * s, 21);
  }
  function mesa(x, z, w = 150, d = 82) {
    sombra(x, z, w + 34, d + 25, 26, .34);
    for (const l of [-1, 1]) for (const a of [-1, 1]) {
      pieza(x + l * (w / 2 - 12), z + a * (d / 2 - 12), 6, 6, 72, 0, NOGAL, 'madera');
      const cx = x + l * w / 4, cz = z + a * (d / 2 + 16);
      for (const i of [-1, 1]) for (const j of [-1, 1]) pieza(cx + i * 18, cz + j * 17, 3, 3, 43, 0, NOGAL, 'madera');
      pieza(cx, cz, 44, 42, 7, 42, LINO, 'tela', 'tela');
      pieza(cx, cz + a * 20, 43, 5, 40, 46, NOGAL, 'madera', 'tela');
      sombra(cx, cz, 46, 44, 12, .22);
    }
    pieza(x, z, w, d, 5, 72, ROBLE, 'madera', 'tela');
    cilindro(x, z, 28, 5, 77, HUESO, 'liso');
    for (let i = -1; i < 2; i++) pieza(x + i * 6, z + i * 3, 10, 10, 10, 82, i ? OLIVA : ARCILLA, 'hoja', 'hoja');
  }
  function sala(x, z, s = 1) {
    const m = (a, b, w, d, h, y, c, mat = 'tela', f = 'tela') => pieza(x + a * s, z + b * s, w * s, d * s, h * s, y * s, c, mat, f);
    sombra(x, z, 207 * s, 213 * s, 20, .38);
    m(0, 0, 205, 244, 1.5, 0, 0xcbbfa9);
    m(-80, 0, 88, 222, 28, 6, 0x958c7d);
    m(-120, 0, 19, 224, 64, 24, LINO);
    for (let i = -1; i <= 1; i++) {
      m(-74, i * 66, 73, 64, 14, 31, 0xece2cf);
      m(-102, i * 66, 24, 63, 42, 40, 0xe3d6c1);
    }
    for (const i of [-1, 1]) {
      m(-80, i * 105, 86, 15, 45, 20, LINO);
      m(-81, i * 78, 19, 36, 32, 44, i > 0 ? ARCILLA : OLIVA);
    }
    cilindro(x + 30 * s, z, 54 * s, 34 * s, 2, NOGAL, 'madera');
    cilindro(x + 30 * s, z, 83 * s, 6, 35 * s, 0xefece5, 'liso');
    m(34, -11, 20, 25, 4, 41, OLIVA);
    cilindro(x + 11 * s, z + 9 * s, 12 * s, 8, 41 * s, ARCILLA, 'liso');
    m(132, 0, 38, 184, 46, 0, NOGAL, 'madera', 'caja');
    m(132, 0, 40, 185, 4, 46, ROBLE, 'madera', 'caja');
    m(132, 0, 6, 116, 64, 54, 0x16181a, 'liso', 'caja');
  }
  function cama(x, z, w = 146, rotar = false) {
    const m = (a, b, l, d, h, y, c, mat = 'tela', f = 'tela') =>
      rotar ? pieza(x + b, z + a, d, l, h, y, c, mat, f) : pieza(x + a, z + b, l, d, h, y, c, mat, f);
    sombra(x, z, rotar ? 222 : w + 12, rotar ? w + 12 : 222, 22, .5);
    m(0, 12, w + 45, 205, 1.5, 0, 0xc4b9a3);
    m(0, 0, w + 6, 205, 27, 6, NOGAL, 'madera', 'caja');
    m(0, -103, w + 12, 10, 100, 0, 0x9a8b78);
    m(0, 0, w, 198, 25, 32, HUESO);
    m(0, 29, w + 4, 144, 12, 49, 0xf2ebdd);
    m(0, 62, w + 6, 45, 6, 61, OLIVA);
    for (const l of [-1, 1]) {
      m(l * w / 4, -68, w / 2 - 5, 37, 15, 56, HUESO);
      m(l * (w / 2 + 26), -78, 37, 42, 47, 0, ROBLE, 'madera', 'caja');
      m(l * (w / 2 + 26), -78, 18, 18, 22, 47, LINO);
    }
  }
  function cocina(x, z, w, d) {
    // shortcut: los tres mesones del proyecto corren en Z contra el muro de +X; otra cocina necesitaría girarlo.
    const n = d - 74, c = z - 37;
    sombra(x, z, w + 15, d + 12);
    pieza(x, c, w, n, 86, 0, 0xc9b190, 'madera');
    pieza(x, c, w + 2, n + 2, 4, 86, 0xf2f0ea, 'liso');
    pieza(x, c - n / 4, 44, 40, 1, 90, 0x8e9493, 'metal');
    cilindro(x + w / 2 - 9, c - n / 4, 3, 30, 90, 0xb9bcbc, 'metal');
    pieza(x, c + n / 4, 52, 54, 1, 90, 0x141414, 'liso');
    pieza(x, z + d / 2 - 36, 66, 68, 184, 0, 0xcfd2d0, 'metal');
    pieza(x + w / 2 - 17, c, 34, n, 72, 150, 0xe7e0d3, 'madera');
  }
  function bano(x, z, ancho = false) {
    const m = (a, b, w, d, h, y, c, mat = 'liso', f = 'tela') =>
      ancho ? pieza(x + b, z + a, d, w, h, y, c, mat, f) : pieza(x + a, z + b, w, d, h, y, c, mat, f);
    m(0, -30, 42, 56, 38, 0, 0xfbfaf6);
    m(0, -30, 34, 40, 3, 38, 0xeeeae2);
    m(0, 29, 61, 43, 72, 0, ROBLE, 'madera', 'caja');
    m(0, 29, 62, 46, 5, 72, 0xf4f2ed);
    m(0, 29, 40, 30, 4, 77, 0xffffff);
    sombra(x, z, ancho ? 110 : 70, ancho ? 70 : 110, 12, .3);
  }
  function escritorio(x, z) {
    sombra(x, z, 150, 70, 16, .35);
    for (const l of [-1, 1]) pieza(x + l * 64, z, 4, 52, 72, 0, NOGAL, 'madera');
    pieza(x, z, 140, 56, 4, 72, ROBLE, 'madera');
    pieza(x, z, 46, 32, 2, 76, 0x2b2d2f, 'metal');
    cilindro(x, z - 55, 44, 44, 0, OLIVA, 'tela');
    pieza(x, z - 76, 44, 8, 40, 44, OLIVA, 'tela', 'tela');
  }
  function ropas(x, z, separacion) {
    pieza(x, z, 96, 62, 86, 0, 0xe9e7e1, 'liso');
    pieza(x, z, 98, 64, 4, 86, 0xf6f5f1, 'liso');
    pieza(x + separacion, z, 62, 62, 88, 0, 0xf7f7f5, 'liso');
    cilindro(x + separacion, z + 4, 34, 2, 88, 0xc9cfd1, 'metal');
    sombra(x + separacion / 2, z, 200, 74, 14, .35);
  }
  function estante(x, z) {
    for (const y of [0, 45, 90, 135]) pieza(x, z, 40, 190, 3, y + 8, ROBLE, 'madera');
    for (const t of [-1, 1]) pieza(x, z + t * 95, 40, 3, 146, 0, NOGAL, 'madera');
    for (const y of [11, 56, 101]) for (let i = 0; i < 6; i++)
      pieza(x - 4 + azar() * 8, z - 80 + i * 32, 22, 22, 16 + azar() * 20, y, [ARCILLA, OLIVA, HUESO, 0x8aa1b1, LINO][i % 5], 'liso');
    sombra(x, z, 48, 200, 14, .4);
  }
  function carro(x, z) {
    const pintura = 0xe9e8e3;
    sombra(x, z, 190, 430, 34, .65);
    pieza(x, z, 176, 416, 42, 22, pintura, 'liso', 'tela');
    pieza(x, z - 4, 170, 330, 30, 52, pintura, 'liso', 'tela');
    pieza(x, z - 22, 152, 236, 44, 76, 0x1f2529, 'liso', 'tela');
    pieza(x, z - 28, 144, 196, 7, 118, pintura, 'liso', 'tela');
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pieza(x + sx * 80, z + sz * 132, 62, 62, 22, 20, 0x1a1a1a, 'metal', 'cilindro', 0, 0, Math.PI / 2);
        pieza(x + sx * 91.5, z + sz * 132, 36, 36, 1.5, 30.25, 0xaeb0b0, 'metal', 'cilindro', 0, 0, Math.PI / 2);
      }
      pieza(x + sx * 60, z + 207, 34, 3, 9, 50, 0xf3f0e2, 'liso');
      pieza(x + sx * 62, z - 207, 30, 3, 8, 54, 0x9b2c22, 'liso');
      pieza(x + sx * 90, z + 40, 9, 14, 6, 84, pintura, 'liso');
    }
  }
  function arbol(x, z, s) {
    cilindro(x, z, 18 * s, 240 * s, 0, 0x6e5c49, 'p-obra');
    for (let i = 0; i < 4; i++) pieza(x, z, 6 * s, 6 * s, 130 * s, 150 * s, 0x6e5c49, 'p-obra', 'cilindro', i * 1.6, .55);
    for (let i = 0; i < 85; i++) {
      const a = azar() * 6.283, r = Math.sqrt(azar()), t = (36 + azar() * 40) * s;
      pieza(x + Math.cos(a) * r * 165 * s, z + Math.sin(a) * r * 165 * s, t * 1.15, t * 1.15, t * .85,
        (235 + azar() * 210 * (1 - r * r)) * s, [0x4c6a37, 0x5d7c41, 0x6c8a4b, 0x42603a, 0x7a9655][i % 5], 'p-hoja', 'esfera', azar() * 6);
    }
  }
  function amueblar(id) {
    switch (id) {
      case 'unifamiliar-1':
        cocina(620, 406, 62, 236); mesa(166, 566); sala(150, 850, .87); escritorio(534, 950); bano(421, 614);
        ropas(593, 50, -120); carro(500, 1268);
        planta(75, 73, 1.48); planta(192, 60, .91); planta(75, 1200, .78); planta(94, 1352, 1.38);
        planta(153, 1440, .64); planta(392, 1049, .8);
        break;
      case 'unifamiliar-2':
        cama(476, 214, 151, true); cama(158, 1145, 130); cama(506, 1025, 141);
        sala(159, 452, .78); bano(438, 458, true); bano(94, 781); planta(590, 1290, .58);
        break;
      case 'bifamiliar-1': case 'bifamiliar-2':
        cama(142, 211, 130); cama(148, 828, 124); bano(82, 502); bano(231, 502); cocina(615, 385, 63, 232);
        mesa(499, 595, 129, 72); sala(482, 831, .86); ropas(350, 52, 84);
        if (id.endsWith('1')) { planta(564, 94, 1.35); planta(100, 1330, 1.42); planta(202, 1420, .82); carro(525, 1265); }
        else escritorio(529, 1244);
        break;
      case 'local-apto-2':
        cama(497, 148, 141, true); cama(473, 805, 165, true); cocina(475, 472, 62, 229);
        bano(136, 88, true); bano(114, 905, true); sala(166, 308, .89); planta(289, 474, .83);
        break;
      case 'local-altillo-2':
        escritorio(200, 220); mesa(470, 215, 140, 80); planta(85, 80, 1.1); planta(610, 70, .9);
        break;
      default:
        pieza(470, 140, 200, 60, 98, 0, 0xcdb79a, 'madera');
        pieza(470, 140, 204, 64, 4, 98, 0xf2f0ea, 'liso');
        estante(632, 560); estante(632, 780);
        planta(85, 80, 1.35); planta(594, 80, 1.08); planta(588, 913, 1.24);
    }
  }

  function nivel(n) {
    const sup = n === 2, p = sup ? p2 : p1, extra = clave => ex[clave + n] ?? [];
    base = sup ? NIVEL : 0;
    const zonas = [...p.zonas, ...extra('zonas')];
    const ventanas = [...p.ventanas, ...extra('ventanas')];
    const escaleras = p.escaleras.map(r => r.slice(1));
    const tramos = sup ? [] : ex.escalera ?? [];
    const pasos = [...escaleras, ...tramos.map(r => r.slice(0, 4))];
    const huecos = [...zonas.map(r => r.slice(1)), ...pasos, ...ventanas, ...p.puertas];
    const abiertos = sup ? [...zonas.filter(r => r[0] === 'vacio').map(r => r.slice(1)), ...(ex.hueco ?? escaleras)] : [];
    const cerrar = suelo(p, zonas, escaleras, abiertos, sup);
    if (sup) for (const [x, z, u, v] of recortar(p.losas, abiertos)) pieza((x + u) / 2, (z + v) / 2, u - x, v - z, LOSA, -LOSA, BLANCO);
    // Bajo la losa de arriba los muros van completos; en el antejardín quedan como muretes.
    const techo = sup ? p.losas : p2.losas;
    const muros = [
      ...recortar(interseccion(p.losas, techo), huecos).map(r => [r, MURO]),
      ...(sup ? [] : recortar(p.losas, [...huecos, ...techo]).map(r => [r, 45])),
      ...p.columnas.map(r => [r, MURO]),
      ...extra('muretes').map(r => [r, NIVEL]),
    ];
    for (const [[x, z, u, v], h] of muros) {
      pieza((x + u) / 2, (z + v) / 2, u - x, v - z, h, 0, BLANCO);
      sombra((x + u) / 2, (z + v) / 2, u - x + 6, v - z + 6, 16, .55);
    }
    for (const r of ventanas) ventana(r, alturas(r, zonas, sup));
    for (const r of p.puertas) puerta(r, zonas, pasos);
    if (tramos.length) escalera(tramos);
    for (const r of extra('barandas')) baranda(r);
    for (const [k, x, z, u, v] of zonas) if (k === 'closet') closet(x, z, u, v);
    amueblar(tipo + '-' + n);
    cerrar();
  }
  function cubierta() {
    base = 0;
    const patios = p2.zonas.filter(([k, x, z, u, v]) => k === 'vacio' && p1.zonas.some(([q, a, b, c, d]) =>
      q === 'verde' && a <= (x + u) / 2 && (x + u) / 2 <= c && b <= (z + v) / 2 && (z + v) / 2 <= d)).map(r => r.slice(1));
    const techo = recortar(p2.losas, patios), y = 2 * NIVEL - LOSA;
    for (const [x, z, u, v] of techo) pieza((x + u) / 2, (z + v) / 2, u - x, v - z, LOSA, y, 0xd2cfc8);
    for (const [x, z, u, v] of contorno(techo)) pieza((x + u) / 2, (z + v) / 2, u - x, v - z, PRETIL, y + LOSA, BLANCO);
    if (ex.tanque) {
      const [x, z] = ex.tanque;
      cilindro(x, z, 116, 8, y + LOSA, 0xb9b5ad);
      cilindro(x, z, 104, 112, y + LOSA + 8, 0x2e3130, 'liso');
    }
  }
  // Revestimiento greige y marcos oscuros del render; los paneles se recortan alrededor de las ventanas.
  function fachada() {
    base = 0;
    for (const [x0, x1, z, y0, y1] of ex.paneles ?? []) {
      const vanos = [];
      for (const [n, p] of [[1, p1], [2, p2]]) {
        const zonas = [...p.zonas, ...(ex['zonas' + n] ?? [])];
        for (const r of [...p.ventanas, ...(ex['ventanas' + n] ?? [])]) {
          if (r[3] !== z || r[2] <= x0 || r[0] >= x1) continue;
          const [s, h] = alturas(r, zonas, n === 2);
          vanos.push([r[0], (n - 1) * NIVEL + s, r[2], (n - 1) * NIVEL + h]);
        }
      }
      for (const [a, y, b, y2] of recortar([[x0, y0, x1, y1]], vanos)) pieza((a + b) / 2, z + 1.5, b - a, 3, y2 - y, y, 0xb0a596, 'panel');
    }
    for (const [x, z, u, v, y0, y1] of ex.marcos ?? []) pieza((x + u) / 2, (z + v) / 2, u - x, v - z, y1 - y0, y0, 0x3a3b36);
  }
  function terreno() {
    const L = 4600, n = fino ? 2048 : 1024, k = n / L, f = largo;
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const t = c.getContext('2d');
    t.setTransform(k, 0, 0, k, (L / 2 - 335) * k, (L / 2 - largo / 2) * k);
    t.fillStyle = patron(t, pradera, 110); t.fillRect(-3000, -3000, 7000, 7000);
    for (let i = 0; i < 260; i++) {
      const x = -2300 + azar() * 5300, z = -2300 + azar() * 5300 + largo / 2, r = 60 + azar() * 260;
      const m = t.createRadialGradient(x, z, 0, x, z, r);
      m.addColorStop(0, azar() < .5 ? 'rgba(30,60,25,.13)' : 'rgba(225,235,160,.1)');
      m.addColorStop(1, 'rgba(0,0,0,0)');
      t.fillStyle = m; t.fillRect(x - r, z - r, 2 * r, 2 * r);
    }
    t.fillStyle = '#d6d2c9'; t.fillRect(-3000, f, 7000, 160);
    for (const [k1, x, , u, v] of p1.zonas) if (k1 === 'piso' && v === largo && u - x > 110) { t.fillStyle = '#cbc6bc'; t.fillRect(x, f, u - x, 266); }
    t.strokeStyle = 'rgba(120,112,100,.45)'; t.lineWidth = 1.2; t.beginPath();
    for (let x = -3000; x < 4000; x += 100) { t.moveTo(x, f); t.lineTo(x, f + 160); }
    t.stroke();
    t.fillStyle = '#e4e0d8'; t.fillRect(-3000, f + 250, 7000, 16);
    t.fillStyle = '#5b5e60'; t.fillRect(-3000, f + 266, 7000, 720);
    for (let i = 0; i < 9000; i++) {
      t.fillStyle = azar() < .5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.1)';
      t.fillRect(-2400 + azar() * 5400, f + 266 + azar() * 720, 4, 4);
    }
    t.fillStyle = '#e8e2cf';
    for (let x = -3000; x < 4000; x += 600) t.fillRect(x, f + 620, 300, 12);
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'destination-in';
    const desvanecer = t.createRadialGradient(n / 2, n / 2, n * .17, n / 2, n / 2, n * .5);
    desvanecer.addColorStop(0, '#000'); desvanecer.addColorStop(1, 'rgba(0,0,0,0)');
    t.fillStyle = desvanecer; t.fillRect(0, 0, n, n);
    const mapa = new T.CanvasTexture(c);
    mapa.colorSpace = T.SRGBColorSpace; mapa.anisotropy = 8;
    const mat = new T.MeshStandardMaterial({map: mapa, roughness: .95, transparent: true, depthWrite: false});
    const malla = new T.Mesh(new T.PlaneGeometry(L, L), mat);
    malla.rotation.x = -Math.PI / 2;
    malla.position.set(335, -1, largo / 2);
    malla.receiveShadow = true;
    malla.renderOrder = -1;
    raiz.add(malla);
    desechar.push(mapa, mat, malla.geometry);
  }

  nivel(1); nivel(2); cubierta(); fachada(); terreno();
  base = 0; destino = 'arbol';
  arbol(-310, largo + 230, 1.05); arbol(990, largo + 190, .9); arbol(-270, 260, 1.15);
  const color = new T.Color();
  for (const [clave, grupo] of Object.entries(lotes)) {
    const [d, m, f] = clave.split('|');
    const inst = new T.InstancedMesh(FORMA[f], MAT[m], grupo.length);
    grupo.forEach(([matriz, c], i) => { inst.setMatrixAt(i, matriz); inst.setColorAt(i, color.set(c)); });
    inst.castShadow = m !== 'vidrio';
    inst.receiveShadow = true;
    (d === 'arbol' ? arboles : raiz).add(inst);
    desechar.push(inst);
  }
  raiz.add(arboles);
  raiz.position.set(-335, 0, -largo / 2);
  return {raiz, arboles, largo, espacios: [p1.espacios, p2.espacios], liberar() { desechar.forEach(o => o.dispose()); }};
}

export function iniciar(canvas) {
  const renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: true});
  renderer.setPixelRatio(Math.min(fino ? 2 : 1.6, devicePixelRatio));
  Object.assign(renderer, {localClippingEnabled: true, toneMapping: T.NeutralToneMapping, toneMappingExposure: 1.12});
  Object.assign(renderer.shadowMap, {enabled: true, type: T.PCFSoftShadowMap, autoUpdate: false});
  const escena = new T.Scene();
  escena.environment = cielo;
  escena.environmentIntensity = .5;
  const camara = new T.PerspectiveCamera(30, 1, 30, 40000);
  // Sol de media mañana por delante y a la izquierda: modela la fachada y entra en las habitaciones.
  const sol = new T.DirectionalLight(0xfff0dc, 2.7);
  sol.position.set(-850, 2300, 1900);
  sol.castShadow = true;
  Object.assign(sol.shadow.camera, {left: -1300, right: 1300, top: 1300, bottom: -1300, near: 800, far: 5600});
  sol.shadow.camera.updateProjectionMatrix();
  sol.shadow.mapSize.set(2048, 2048);
  sol.shadow.bias = -.0003; sol.shadow.normalBias = 1.5;
  escena.add(sol, new T.HemisphereLight(0xfff9ef, 0xd2c3a8, .8));

  const capa = document.createElement('div');
  capa.className = 'rotulos';
  capa.setAttribute('aria-hidden', 'true');
  canvas.after(capa);
  const estado = {angulo: .6, elevacion: .3, radio: 900, alto: 250, corte: CIMA, zoom: 1, dx: 0, dy: 0};
  const centro = new T.Vector3(), dir = new T.Vector3(), derecha = new T.Vector3(), arriba = new T.Vector3(), v = new T.Vector3();
  let modelo, clave, piso = 0, anchoPx, altoPx, cuadro = 0, anim = null, rotulos = [];
  const suave = k => k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;

  function vista(n) {
    const apaisado = anchoPx > altoPx * 1.12, {largo} = modelo;
    if (!n) return {angulo: apaisado ? .4 : .3, elevacion: .26, radio: Math.hypot(670, Math.max(largo, 1250), 640) * .43, alto: 245, corte: CIMA};
    return {angulo: apaisado ? 1.15 : .3, elevacion: .98, radio: Math.hypot(670, largo) * .46,
      alto: (n - 1) * NIVEL + 40, corte: (n - 1) * NIVEL + CORTE};
  }
  function animar(hasta, dur = 1250) {
    capa.classList.remove('visibles');
    if (media.matches) dur = 1;
    const desde = {};
    for (const k in hasta) desde[k] = estado[k];
    if ('angulo' in hasta) hasta.angulo = desde.angulo + Math.atan2(Math.sin(hasta.angulo - desde.angulo), Math.cos(hasta.angulo - desde.angulo));
    anim = {desde, hasta, inicio: performance.now(), dur};
    actualizar();
  }
  function dibujar(t) {
    cuadro = 0;
    if (!anchoPx || !altoPx || !modelo) return;
    if (anim) {
      const k = limitar((t - anim.inicio) / anim.dur, 0, 1), e = suave(k);
      for (const c in anim.hasta) estado[c] = anim.desde[c] + (anim.hasta[c] - anim.desde[c]) * e;
      if (k < 1) actualizar();
      else { anim = null; capa.classList.toggle('visibles', piso > 0); }
    }
    if (plano.constant !== estado.corte) { plano.constant = estado.corte; renderer.shadowMap.needsUpdate = true; }
    const fov = T.MathUtils.degToRad(camara.fov), aspecto = anchoPx / altoPx;
    const ajuste = Math.min(fov, 2 * Math.atan(Math.tan(fov / 2) * aspecto));
    const dist = estado.radio / Math.sin(ajuste / 2) / estado.zoom, paso = dist * Math.tan(ajuste / 2);
    const {angulo: a, elevacion: el} = estado;
    dir.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el));
    derecha.set(Math.cos(a), 0, -Math.sin(a));
    arriba.crossVectors(dir, derecha).normalize();
    centro.set(0, estado.alto, 0).addScaledVector(derecha, estado.dx * paso).addScaledVector(arriba, estado.dy * paso);
    camara.position.copy(centro).addScaledVector(dir, dist);
    camara.aspect = aspecto;
    camara.updateProjectionMatrix();
    camara.lookAt(centro);
    renderer.render(escena, camara);
    for (const [el, p] of rotulos) {
      v.copy(p).project(camara);
      el.style.transform = `translate(${(v.x + 1) * anchoPx / 2}px,${(1 - v.y) * altoPx / 2}px) translate(-50%,-50%)`;
    }
  }
  function actualizar() { if (!cuadro) cuadro = requestAnimationFrame(dibujar); }
  function tamano() {
    anchoPx = canvas.clientWidth; altoPx = canvas.clientHeight;
    if (!anchoPx || !altoPx) return;
    renderer.setSize(anchoPx, altoPx, false);
    actualizar();
  }
  new ResizeObserver(tamano).observe(canvas);

  function ponerRotulos() {
    capa.replaceChildren();
    rotulos = !piso ? [] : modelo.espacios[piso - 1].map(([nombre, medida, x, z]) => {
      const el = document.createElement('span'), titulo = document.createElement('b');
      titulo.textContent = nombre;
      el.append(titulo);
      if (medida) {
        const pie = document.createElement('small');
        pie.textContent = medida;
        el.append(pie);
      }
      capa.append(el);
      return [el, new T.Vector3(x - 335, (piso - 1) * NIVEL + 14, z - modelo.largo / 2)];
    });
  }
  function mostrar(tipo, n) {
    tamano();
    const nuevo = tipo !== clave;
    if (nuevo) {
      const m = construir(tipo);
      if (modelo) { escena.remove(modelo.raiz); modelo.liberar(); }
      modelo = m; clave = tipo;
      escena.add(m.raiz);
      renderer.shadowMap.needsUpdate = true;
    }
    piso = n;
    modelo.arboles.visible = !n;
    ponerRotulos();
    const meta = {...vista(n), zoom: 1, dx: 0, dy: 0};
    if (!nuevo) return animar(meta);
    // Al cambiar de tipología la casa crece desde el suelo hasta el corte pedido.
    Object.assign(estado, meta, {corte: 0});
    animar({corte: meta.corte}, 1500);
  }
  function inicio() { if (modelo) animar({...vista(piso), zoom: 1, dx: 0, dy: 0}); }
  // Si la persona toma el control, la cámara deja de animarse pero el corte termina su recorrido.
  function soltarCamara() {
    if (!anim) return;
    for (const k in anim.hasta) if (k !== 'corte') { delete anim.hasta[k]; delete anim.desde[k]; }
  }
  function mover(dx, dy, pan) {
    soltarCamara();
    if (pan) {
      const f = 2 / Math.min(anchoPx, altoPx);
      estado.dx = limitar(estado.dx - dx * f, -1.4, 1.4);
      estado.dy = limitar(estado.dy + dy * f, -1.4, 1.4);
    } else {
      estado.angulo -= dx * .008;
      estado.elevacion = limitar(estado.elevacion + dy * .006, .05, 1.5);
    }
    actualizar();
  }
  function acercar(f) {
    soltarCamara();
    estado.zoom = limitar(estado.zoom * f, .7, 4.5);
    actualizar();
  }
  const punteros = new Map();
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    punteros.set(e.pointerId, e);
  };
  canvas.onpointermove = e => {
    const previo = punteros.get(e.pointerId);
    if (!previo) return;
    const dx = e.clientX - previo.clientX, dy = e.clientY - previo.clientY;
    const otro = [...punteros.values()].find(p => p.pointerId !== e.pointerId);
    if (otro) {
      const distancia = p => Math.hypot(p.clientX - otro.clientX, p.clientY - otro.clientY);
      acercar(distancia(e) / Math.max(1, distancia(previo)));
      mover(dx / 2, dy / 2, true);
    } else mover(dx, dy, e.shiftKey || e.buttons === 2);
    punteros.set(e.pointerId, e);
  };
  canvas.onlostpointercapture = e => punteros.delete(e.pointerId);
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onkeydown = e => {
    const acciones = {ArrowLeft: () => mover(-24, 0, e.shiftKey), ArrowRight: () => mover(24, 0, e.shiftKey),
      ArrowDown: () => mover(0, 20, e.shiftKey), ArrowUp: () => mover(0, -20, e.shiftKey),
      '+': () => acercar(1.2), '-': () => acercar(1 / 1.2), Home: inicio};
    if (Object.hasOwn(acciones, e.key)) { e.preventDefault(); acciones[e.key](); }
  };
  return {mostrar, inicio, acercar, girar: () => animar({angulo: estado.angulo - .55}, 650)};
}
