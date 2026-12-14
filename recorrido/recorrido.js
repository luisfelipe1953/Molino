(() => {
const $ = s => document.querySelector(s);
const movimientoReducido = matchMedia('(prefers-reduced-motion: reduce)');
const MEDIA = '/recorrido/media/';

// Conteos en vivo desde el plano de noviembre (betania-3d/data.js).
const lotes = (window.BETANIA_LOTES?.features || []).map(f => f.properties);
function cuenta(zonas) {
  const c = { total: 0, disponible: 0, vendido: 0, reservado: 0 };
  for (const p of lotes) if (!zonas || zonas.includes(p.zona)) { c.total++; c[p.estado] = (c[p.estado] || 0) + 1; }
  return c;
}
const n = x => x.toLocaleString('es-CO');
const COLOR = { disponible: 'var(--disponible)', vendido: 'var(--vendido)', reservado: 'var(--reservado)', parque: 'var(--parque)' };
const ZA = ['azul', 'amarilla'], ZB = ['morada', 'naranja'];
const TODO = cuenta(), A = cuenta(ZA), B = cuenta(ZB), R = cuenta(['reservada']);

// pin = posición en % sobre media/masterplan-360-v8.webp (toma cenital del 360°, girada 180° como el render).
// recorte = [x0, y0, ancho] en % del master plan: la imagen de la etapa es justo ese pedazo del plano, en más detalle.
const E = {
  portada: { nombre: 'Portada', ceja: 'Residencial · Río Claro, Jamundí',
    titulo: 'Betania', acciones: [] },
  plan: { img: 'masterplan-360-v8', padre: 'portada', nombre: 'Master plan', lado: 'derecha', ceja: 'Betania Residencial',
    titulo: 'Master plan', texto: 'Elige una etapa para ver sus lotes.',
    datos: [['disponible', TODO.disponible, 'disponibles'], ['vendido', TODO.vendido, 'vendidos'], ['reservado', TODO.reservado, 'reservados']],
    destinos: true, acciones: [['#v360', 'Ver todo en 360°', 1]] },
  lotesA: { img: 'etapa-23', recorte: [12.35, 2, 42], padre: 'plan', pin: [29.5, 28], color: 'disponible', nombre: 'Etapas 2 y 3', c: A, z: ZA,
    ceja: 'Lotes · Etapas 2 y 3', titulo: 'Lotes junto<br>a los cultivos',
    texto: 'Manzanas al borde de los campos de cultivo.',
    acciones: [['#v360', 'Ver en 360°', 1]] },
  lotesB: { img: 'etapa-45', recorte: [18.15, 37.6, 42], padre: 'plan', pin: [41.5, 66], color: 'disponible', nombre: 'Etapas 4 y 5', c: B, z: ZB,
    ceja: 'Lotes · Etapas 4 y 5', titulo: 'Lotes frente<br>al parque',
    texto: 'Las manzanas centrales, a pocos pasos del parque y la cancha. La franja inferior pertenece a las <a href="#lotesA">etapas 2 y 3</a>.',
    acciones: [['#v360', 'Ver en 360°', 1]] },
  reservada: { img: 'etapa-reservada', recorte: [6.6, 56.8, 42], padre: 'plan', pin: [23.5, 80], color: 'reservado', nombre: 'Zona reservada', c: R,
    ceja: 'Zona reservada', titulo: 'La última<br>etapa',
    texto: 'Manzanas reservadas al norte del proyecto, junto al canal.',
    acciones: [] },
  parque: { img: 'parque', padre: 'plan', pin: [57.5, 52], color: 'parque', nombre: 'Parque central',
    ceja: 'Zonas comunes', titulo: 'Parque<br>central',
    texto: 'Juegos infantiles, cancha múltiple y sombra de árboles en el corazón de Betania.',
    acciones: [['#v360-cancha', 'Ver la cancha en 360°', 1]] },
  calle: { padre: 'portada', nombre: 'Las casas', ceja: 'Betania Residencial · Vista de calle',
    titulo: 'Las casas', acciones: [] },
  fachada: { padre: 'calle', nombre: 'Fachada', ceja: 'Betania Residencial · Arquitectura',
    titulo: 'Fachada', acciones: [] },
};
const imagenes = document.querySelectorAll('.imagen-relato picture');
const vistasRecorrido = new Map(Array.from(imagenes, imagen => [imagen.dataset.vista, imagen]));
const PINES = ['lotesA', 'lotesB', 'reservada', 'parque'];

const capas = [$('#capaA'), $('#capaB')];
let frente = 0, actual = null, ocupado = false;
const url = k => MEDIA + E[k].img + '.webp';
const pct = p => p[0] + '% ' + p[1] + '%';

async function cargar(img, src) {
  if (img.getAttribute('src') !== src) img.src = src;
  try { await img.decode(); } catch { /* se pinta igual cuando llegue */ }
}

async function ponerImagen(k) {
  const f = capas[frente], o = capas[1 - frente];
  await cargar(f, url(k));
  for (const c of capas) { c.getAnimations().forEach(a => a.cancel()); c.style.transform = ''; }
  f.style.opacity = 1; f.style.zIndex = 2; o.style.opacity = 0; o.style.zIndex = 1;
}

// Sin video: acercamiento al pin, alejamiento, o fundido con zoom suave.
async function fundir(previo, k) {
  const sale = capas[frente], entra = capas[1 - frente];
  const hijo = E[k].padre === previo ? E[k] : E[previo].padre === k ? E[previo] : null;
  if (hijo?.recorte) return acercar(sale, entra, k, hijo.recorte, hijo === E[k]);
  let o1 = '50% 50%', o2 = '50% 50%', s1 = 1.06, s2 = 1.06, d = 900;
  if (E[k].padre === previo && E[k].pin) { o1 = pct(E[k].pin); s1 = 3; s2 = 1.15; d = 1600; }
  else if (E[previo].padre === k && E[previo].pin) { o2 = pct(E[previo].pin); s1 = .9; s2 = 3; d = 1500; }
  await cargar(entra, url(k));
  sale.style.transformOrigin = o1; entra.style.transformOrigin = o2;
  sale.style.zIndex = 1; entra.style.zIndex = 2;
  const ease = 'cubic-bezier(.65,0,.35,1)';
  sale.animate([{ transform: 'scale(1)', opacity: 1 }, { opacity: 1, offset: .55 }, { transform: `scale(${s1})`, opacity: 0 }], { duration: d, easing: ease, fill: 'forwards' });
  const a = entra.animate([{ transform: `scale(${s2})`, opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: d * .7, delay: d * .3, easing: ease, fill: 'forwards' });
  await a.finished;
  frente = 1 - frente;
  await ponerImagen(k);
}

// Etapa recortada del plano: el zoom termina justo en su recorte y ahí se cambia de imagen, sin salto.
async function acercar(sale, entra, k, [x0, y0, w], entrando) {
  const S = 100 / w, origen = `${x0 / (1 - w / 100)}% ${y0 / (1 - w / 100)}%`, ease = 'cubic-bezier(.65,0,.35,1)';
  await cargar(entra, url(k));
  sale.style.zIndex = 1; entra.style.zIndex = 2;
  if (entrando) {
    sale.style.transformOrigin = origen;
    await sale.animate([{ transform: 'scale(1)' }, { transform: `scale(${S})` }], { duration: 1500, easing: ease, fill: 'forwards' }).finished;
    await entra.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, fill: 'forwards' }).finished;
  } else {
    entra.style.transformOrigin = origen;
    await entra.animate([{ transform: `scale(${S})`, opacity: 0 }, { transform: `scale(${S})`, opacity: 1 }], { duration: 350, fill: 'forwards' }).finished;
    await entra.animate([{ transform: `scale(${S})`, opacity: 1 }, { transform: 'scale(1)', opacity: 1 }], { duration: 1400, easing: ease, fill: 'forwards' }).finished;
  }
  frente = 1 - frente;
  await ponerImagen(k);
}

const boton = ([href, texto, principal]) => `<a class="boton${principal ? ' principal' : ''}" href="${href}">${texto}</a>`;
const dato = (estado, valor, texto) => valor ? `<li class="dato"><i class="punto" style="--c:${COLOR[estado]}"></i><b>${n(valor)}</b> ${texto}</li>` : '';
function datosDe(e) {
  const fila = e.datos || (e.c ? [['disponible', e.c.disponible, 'disponibles'], ['vendido', e.c.vendido, 'vendidos'], ['reservado', e.c.reservado, 'reservados']] : []);
  const pend = e.pendiente ? `<li class="dato pendiente"><i class="punto" style="--c:var(--pendiente)"></i>${e.pendiente}</li>` : '';
  const html = fila.map(d => dato(...d)).join('') + pend;
  return html ? `<ul class="datos">${html}</ul>` : '';
}
// Lotes disponibles por manzana; cada número abre la ficha del lote.
function libresDe(zonas) {
  const mz = {};
  for (const p of lotes) if (p.estado === 'disponible' && zonas.includes(p.zona)) (mz[p.manzana] ||= []).push(p);
  const filas = Object.keys(mz).sort((a, b) => a - b).map(m => `<li><b>Mz ${m}</b>${mz[m].sort((a, b) => a.lote - b.lote).map(p => `<a href="#lote:${p.id}" aria-label="Manzana ${m}, lote ${p.lote}">${p.lote}</a>`).join('')}</li>`);
  return filas.length ? `<details class="libres" open><summary>Lotes disponibles</summary><ul>${filas.join('')}</ul></details>` : '';
}

// Lotes sobre cada render: por fila de lotes ("manzana:y de la fila en la planta"), las 4 esquinas
// (px de una imagen de 1672x944) de su caja del plano, en orden (x0,y0) (x1,y0) (x1,y1) (x0,y1) de la planta.
// Ajustadas sobre cada imagen con las líneas divisorias y los techos del render.
const ESQUINAS = {
  'lotes-a': { '3:1831': [271.6, 854, 1231.7, 852.8, 1248.6, 952.4, 248.9, 933.8], '6:1675': [301.4, 587.4, 1311, 586.2, 1317.7, 636.6, 295.8, 631.5], '6:1721': [295.8, 631.5, 1209.8, 636.1, 1221.2, 743.9, 281.4, 745], '9:1532': [358.1, 373.9, 1291, 370.4, 1308.4, 440, 343.8, 438.9], '9:1578': [343.8, 438.9, 1260, 439.9, 1275.2, 507.1, 328.3, 509.4], '12:1389': [387.3, 198.3, 1168.7, 190.7, 1177.7, 251.5, 378.2, 252.2], '12:1435': [378.2, 252.2, 1266.8, 251.5, 1277.6, 310.6, 368.4, 310.6], '15:1246': [409.6, 41.1, 1146.2, 40.6, 1150.9, 85.6, 404.9, 89.8], '15:1292': [404.9, 89.8, 1150.9, 85.6, 1156.5, 138.4, 399.3, 147], '16:1246': [1224.2, 22, 1390.2, 22, 1390.2, 89, 1224.2, 89] },
  'lotes-b': { '15:1246': [181.5, 733.2, 1107, 708.5, 1119.6, 771, 166.7, 798.8], '15:1292': [166.7, 798.8, 1119.6, 771, 1135, 847.3, 150, 872.8], '16:1246': [1197.7, 703.5, 1415.7, 703.5, 1454.3, 766, 1196.5, 766], '19:1103': [240.3, 545.5, 1064.1, 531.5, 1074.4, 586.3, 229.1, 593.7], '19:1149': [229.1, 593.7, 1074.4, 586.3, 1085.1, 643.4, 212.2, 666.1], '20:1103': [1092.1, 529.9, 1389.1, 526.1, 1392.6, 573.6, 1108.5, 582.3], '20:1149': [1108.5, 582.3, 1285.3, 576.8, 1295.2, 636.7, 1127, 641.3], '21:960': [320.8, 406.3, 1065.1, 386.9, 1079.8, 430.8, 307.1, 448], '21:1006': [307.1, 448, 1079.8, 430.8, 1095.8, 478.3, 290.9, 497.1], '22:960': [1089, 385.7, 1358.9, 380.6, 1378.1, 423.4, 1095.8, 430.3], '22:1006': [1095.8, 430.3, 1346.7, 424.2, 1367.5, 474.2, 1103.2, 478.7], '23:817': [-452, 287.5, 203.6, 287.5, 192.8, 322, -448.6, 322], '24:817': [277.7, 283.7, 959.5, 270.3, 966.9, 306.4, 262.6, 321.1], '24:863': [262.6, 321.1, 966.9, 306.4, 975.3, 347, 245.6, 363.3], '25:817': [1026.1, 265, 1341.1, 265, 1339.9, 305, 1031.6, 305], '25:863': [1065.6, 305, 1368, 305, 1366.1, 345, 1070.3, 345], '26:719': [-528.9, 208, 331.5, 208, 328.7, 245, -533.7, 245], '27:673': [486, 174.6, 935.9, 165.8, 942.6, 198.6, 477.5, 207.6], '27:719': [297.8, 211.1, 942.6, 198.6, 950.3, 236.4, 282.4, 246.4], '28:673': [999.1, 160, 1331.6, 160, 1332.2, 197.1, 1004.4, 197.1], '28:719': [1008.6, 197.1, 1280, 197.1, 1281.3, 235, 1013.9, 235] }
};
// Lotes que la ilustración no dibuja (caerían sobre la calle o fuera de la imagen): no se pintan en esa vista.
const OCULTOS = { 'lotes-b': 'M20-L13 M20-L01 M21-L19 M21-L18 M23-L02 M23-L03 M23-L04 M23-L05 M23-L06 M23-L07 M23-L08 M23-L09 M23-L10 M23-L11 M23-L12 M26-L07 M26-L08 M26-L09 M26-L10' };
// Casas que dibuja cada ilustración, por fila: [v donde empieza y termina la casa a lo largo del fondo del lote,
// alto de la casa en px, lotes con casa, corrimiento en x cuando la casa dibujada no cae justo en su lote].
// Un lote disponible con casa se pinta como caja 3D; toda casa, vendida o no, tapa lo que queda detrás de ella.
const CASAS = {
  'lotes-a': { '15:1246': [[.18, .99, 35, '34-36'], [.04, .98, 28, '33'], [.09, 1, 30, '26 29']], '15:1292': [[-.01, .8, 35, '1-3'], [.08, .92, 35, '17 18']], '12:1389': [[.05, .96, 30, '35-38'], [.04, 1, 27, '30'], [.12, .97, 28, '21']], '12:1435': [[-.04, .82, 30, '1-6'], [.14, .99, 40, '20']], '9:1532': [[.26, 1.13, 38, '32-39'], [.17, 1, 30, '20']], '9:1578': [[.14, .94, 39, '1-11'], [.15, .97, 40, '19']], '6:1675': [[.13, 1.6, 30, '25-36'], [.34, 1.69, 38, '20', -12], [.17, 1.51, 30, '18', -13]], '6:1721': [[.34, .96, 40, '1-8 10 11'], [.34, .95, 38, '17', -12]] },
  'lotes-b': { '27:719': [[.02, .73, 30, '2-4 7']], '24:817': [[.33, 1.22, 30, '35 36']], '24:863': [[.15, .87, 30, '2-5'], [.01, .85, 30, '6']], '22:960': [[.61, .99, 39, '15-17', -6]], '22:1006': [[-.01, .97, 39, '1-3', -6]], '19:1103': [[.72, 1.64, 31, '19-21 26 31-36'], [.78, 1.66, 31, '28', -15]], '19:1149': [[.45, .84, 31, '1-6 11 16-18'], [.52, .93, 31, '9', -15]], '20:1103': [[1.09, 2.22, 35, '6-9', -10]], '15:1246': [[.05, .95, 22, '26 29 33-36']], '15:1292': [[.4, .83, 36, '1-3'], [.2, .99, 43, '17 18']] }
};
const fila = p => p.manzana + ':' + p.px[1];
const cajas = {};
for (const p of lotes) if (p.px) {
  const c = cajas[fila(p)] ||= [Infinity, -Infinity];
  c[0] = Math.min(c[0], p.px[0]); c[1] = Math.max(c[1], p.px[2]);
}
const rango = s => s.split(' ').flatMap(r => { const [a, b = a] = r.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
const poli = pts => pts.map(a => a.map(v => v.toFixed(1)).join(',')).join(' ');
const medio = pts => [0, 1].map(i => pts.reduce((s, a) => s + a[i], 0) / pts.length);
// Cada traza contiene el centro del número, el contorno visible y, para las casas, la fachada visible.
// Un punto sin contorno indica una unidad cuya fachada no se distingue en el render.
const TRAZAS = {
  'lotes-a': {
    'M06-L09': [[752, 701], [[725.8, 662.5], [778.7, 662.5], [778.7, 742.7], [724.8, 742.7]]],
    'M06-L12': [[914, 701], [[888.4, 662.5], [939, 662.5], [943.8, 742.7], [889.4, 742.7], [889.4, 700]]],
    'M06-L13': [[968, 701], [[939, 662.5], [990.6, 662.5], [996.5, 742.7], [943.8, 742.7]]],
    'M06-L14': [[1021, 701], [[990.6, 662.5], [1044.3, 662.5], [1052.2, 742.7], [996.5, 742.7]]],
    'M06-L15': [[1075, 701], [[1044.3, 662.5], [1096.9, 662.5], [1106.1, 742.7], [1052.2, 742.7]]],
    'M06-L16': [[1128, 701], [[1096.9, 662.5], [1149.2, 662.5], [1158.5, 729.5], [1160.2, 742.7], [1106.1, 742.7]]],
    'M06-L19': [[1228, 624], [[1201.8, 586.5], [1244.9, 586.5], [1243.7, 592], [1256.2, 662.5], [1214, 662.5]]],
    'M06-L21': [[1116, 624], [[1087.4, 586.5], [1140.4, 586.5], [1139.7, 592], [1149.2, 662.5], [1096.9, 662.5]]],
    'M06-L22': [[1064, 624], [[1035.9, 586.5], [1087.4, 586.5], [1096.9, 662.5], [1044.3, 662.5]]],
    'M06-L23': [[1011, 624], [[983.4, 586.5], [1035.9, 586.5], [1044.3, 662.5], [990.6, 662.5]]],
    'M06-L24': [[960, 624], [[937.6, 586.5], [983.4, 586.5], [990.6, 662.5], [939, 662.5], [940.8, 633.5]]],
    'M16-L02': [[1270, 62], [[1251.3, 35.5], [1286, 35.5], [1293.8, 87.4], [1251, 87.2], [1255.5, 59]]],
    'M16-L03': [[1309, 62], [[1286, 35.5], [1325, 35.5], [1323, 45], [1332.5, 87.6], [1293.8, 87.4]]],
  },
  'lotes-b': {
    'M19-L04': [[374, 609], [[352.8, 593.2], [398, 592.5], [392.5, 625.5], [346.1, 626.4]], [[346.1, 626.4], [392.5, 625.5], [396.2, 650.4], [350.7, 651.6]]],
    'M19-L05': [[418, 608], [[398, 592.5], [443, 591.5], [438.2, 624.3], [392.5, 625.5]], [[392.5, 625.5], [438.2, 624.3], [441.2, 649.5], [396.2, 650.4]]],
    'M19-L06': [[459, 607], [[443, 591.5], [478.8, 591.1], [476.1, 623], [438.2, 624.3]], [[438.2, 624.3], [476.1, 623], [478.4, 648.6], [441.2, 649.5]]],
    'M19-L09': [[605, 602], [[580.5, 588.1], [628.7, 587], [629.5, 615.4], [580.5, 617.4]], [[580.5, 617.4], [629.5, 615.4], [631.8, 643.7], [580.8, 644.2]]],
    'M19-L11': [[720, 600], [[697.7, 585], [743.6, 583.9], [743.5, 612.3], [697.4, 613.8]], [[697.4, 613.8], [743.5, 612.3], [743.4, 640.3], [697.7, 640.7]]],
    'M19-L12': [[770, 621], [[748.6, 590.6], [791.5, 590], [795, 650.4], [748.3, 651.7]]],
    'M19-L13': [[817, 620], [[791.5, 590], [839.7, 589], [844.3, 649.2], [795, 650.4]]],
    'M19-L14': [[865, 619], [[839.7, 589], [886, 588], [893, 648.3], [844.3, 649.2]]],
    'M19-L15': [[912, 618], [[886, 588], [927.5, 587.1], [937.6, 647], [893, 648.3]]],
    'M19-L22': [[904, 560], [[879.8, 535], [927.9, 533.9], [925.2, 569], [927.5, 587.1], [886, 588]]],
    'M19-L23': [[858, 562], [[834.3, 536.1], [879.8, 535], [886, 588], [839.7, 589]]],
    'M19-L24': [[812, 562], [[788.4, 537.3], [834.3, 536.1], [839.7, 589], [791.5, 590]]],
    'M19-L25': [[767, 562], [[744.3, 537.8], [788.4, 537.3], [791.5, 590], [748.6, 590.6], [748.6, 567], [745, 566]]],
    'M19-L26': [[721, 565], [[698.4, 547], [744.3, 546.4], [743.6, 583.9], [697.7, 585]]],
    'M19-L27': [[666, 565], [[631.4, 539.7], [698.2, 538.4], [697.7, 585], [697.4, 590.8], [634.2, 590.9], [634.2, 571], [632.4, 570]]],
    'M19-L28': [[605, 568], [[580.6, 550], [629.2, 549], [628.7, 587], [580.5, 588.1]]],
    'M19-L29': [[570, 568], [[561.4, 541], [580.6, 540.8], [580.6, 550], [579.4, 571], [578.6, 590.8], [562, 591]]],
    'M19-L30': [[537, 568], [[511, 541.4], [561.4, 541], [562, 591], [517, 591.5], [516, 567], [513.5, 564]]],
    'M19-L31': [[462, 570], [[449, 546.4], [481.8, 545.6], [482.4, 550.4], [478.8, 591.1], [443, 591.5]]],
    'M19-L32': [[425, 570], [[405.6, 547], [449, 546.4], [443, 591.5], [398, 592.5]]],
    'M20-L02': [[1161, 609], [[1144.2, 580.7], [1187.2, 579.5], [1204.7, 638], [1161.5, 639]]],
    'M20-L12': [[1158, 555], [[1130, 529.8], [1171.4, 529.1], [1187.2, 579.5], [1144.2, 580.7]]],
    'M20-L11': [[1202, 554], [[1171.4, 529.1], [1217.2, 529], [1232.7, 578.5], [1187.2, 579.5]]],
    'M20-L10': [[1231, 543], [[1217.2, 529], [1262, 528.4], [1267.7, 545.2], [1238, 546], [1232.7, 578.5]]],
    'M20-L09': [[1277, 536.7]],
    'M20-L08': [[1312, 535.8]],
    'M20-L07': [[1346, 535.2]],
    'M22-L03': [[1168, 419], [[1138.6, 400.9], [1179.3, 399], [1193.6, 437.7], [1150.5, 438.8]], [[1150.5, 438.8], [1193.6, 437.7], [1189.6, 465.3], [1148, 466.4]]],
    'M22-L15': [[1154, 382], [[1127.6, 362.9], [1167.8, 361.3], [1179.3, 399], [1138.6, 400.9]]],
    'M22-L04': [[1208, 451], [[1190.4, 428.1], [1219.4, 427.6], [1235.9, 475], [1196.2, 476.2], [1190, 457], [1193.6, 437.7]]],
    'M22-L05': [[1250, 451], [[1219.4, 427.6], [1262.4, 426.5], [1280.3, 474.5], [1235.9, 475]]],
    'M22-L06': [[1294, 450], [[1262.4, 426.5], [1304.6, 425.2], [1323.4, 473.7], [1280.3, 474.5]]],
    'M22-L07': [[1336, 449], [[1304.6, 425.2], [1347.7, 424.2], [1366.1, 470.4], [1356.7, 473.6], [1349.4, 478.2], [1347.4, 473.4], [1323.4, 473.7]]],
    'M22-L08': [[1379, 448], [[1347.7, 424.2], [1389.1, 423.1], [1411.8, 470.4], [1400, 467.8], [1390, 467.8], [1379, 468.5], [1366.1, 470.4]]],
    'M22-L09': [[1397, 401]],
    'M22-L10': [[1358, 402], [[1330, 382.6], [1370.3, 381.4], [1389.1, 423.1], [1347.7, 424.2]]],
    'M22-L11': [[1316, 403], [[1287.7, 383.2], [1330, 382.6], [1347.7, 424.2], [1304.6, 425.2]]],
    'M22-L12': [[1274, 405], [[1245.9, 383.7], [1287.7, 383.2], [1304.6, 425.2], [1262.4, 426.5]]],
    'M22-L13': [[1230, 405], [[1203.9, 384.3], [1245.9, 383.7], [1262.4, 426.5], [1219.4, 427.6]]],
    'M22-L14': [[1195, 406], [[1176.4, 385.1], [1203.9, 384.3], [1219.4, 427.6], [1190.4, 428.1]]],
  },
};
// ¿El punto cae dentro del cuadrilátero convexo q? (todos van en el mismo sentido de giro)
const dentro = ([x, y], q) => q.every((a, i) => { const b = q[(i + 1) % 4]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; });
// Zona reservada del master plan: su contorno y sus lotes, en magenta, llevan a su escena.
function reservada(M, f = q => q) {
  const r = window.MASTERPLAN_RESERVADA, pares = a => [0, 2, 4, 6].map(i => f(a.slice(i, i + 2)));
  if (!r) return '';
  const contorno = r.reduce((a, v, i) => (i % 2 ? a[a.length - 1].push(v) : a.push([v]), a), []).map(f);
  const suyos = lotes.filter(p => p.zona === 'reservada' && M[p.id]).map(p => `<polygon class="lote" points="${poli(pares(M[p.id]))}"/>`);
  return `<a class="reservada" href="#reservada" tabindex="-1"><title>Zona reservada</title><polygon class="zona" points="${poli(contorno)}"/>${suyos.join('')}</a>`;
}
function capaLotes(img, zonas, rec) {
  // Master plan: cada lote tiene sus esquinas exactas de la toma del 360 y los disponibles están vacíos (sin casas que tapen).
  // Etapa con recorte: las mismas esquinas, llevadas a su pedazo del plano.
  const M = (img === 'masterplan-360-v8' || rec) && window.MASTERPLAN_LOTES;
  if (M) {
    const k = rec ? 100 / rec[2] : 1, ox = rec ? rec[0] * 16.72 : 0, oy = rec ? rec[1] * 9.44 : 0;
    const f = ([x, y]) => [(x - ox) * k, (y - oy) * k];
    return (zonas ? '' : reservada(M, f)) + lotes.filter(p => p.estado === 'disponible' && M[p.id] && (zonas ? zonas.includes(p.zona) : !rec)).map(p => {
      const pts = [0, 2, 4, 6].map(i => f(M[p.id].slice(i, i + 2)));
      const num = rec ? `<text x="${(pts.reduce((a, q) => a + q[0], 0) / 4).toFixed(1)}" y="${(pts.reduce((a, q) => a + q[1], 0) / 4).toFixed(1)}">${p.lote}</text>` : '';
      return `<a href="#lote:${p.id}" tabindex="-1"><title>Manzana ${p.manzana} · Lote ${p.lote} · disponible</title><polygon points="${poli(pts)}"/>${num}</a>`;
    }).join('');
  }
  const Q = ESQUINAS[img];
  if (!Q) return '';
  const C = CASAS[img] || {}, ocultos = (OCULTOS[img] || '').split(' ');
  const grupo = p => (C[fila(p)] || []).find(g => rango(g[3]).includes(p.lote));
  const vista = lotes.filter(p => p.px && Q[fila(p)]), conCasa = vista.filter(grupo);
  // ¿Comparte el lado k (0 arriba, 1 derecha, 2 abajo, 3 izquierda en la planta) con otra casa? Esa pared no se ve.
  const pegada = (p, k) => conCasa.some(o => o !== p && o.manzana === p.manzana && (k % 2
    ? o.px[k === 1 ? 0 : 2] === p.px[k === 1 ? 2 : 0] && o.px[1] < p.px[3] && o.px[3] > p.px[1]
    : o.px[k === 2 ? 1 : 3] === p.px[k === 2 ? 3 : 1] && o.px[0] < p.px[2] && o.px[2] > p.px[0]));
  const siluetas = [], siluetasDelante = [], planos = [], casas3d = [[], []], numeros = [], trazados = [];
  const enlace = (p, html) => `<a href="#lote:${p.id}" tabindex="-1"><title>Manzana ${p.manzana} · Lote ${p.lote} · disponible</title>${html}</a>`;
  const numero = (p, [x, y]) => numeros.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${p.lote}</text>`);
  for (const p of vista) {
    const q = Q[fila(p)], [X0, X1] = cajas[fila(p)];
    const en = (u, v) => [0, 1].map(i => (1 - u) * (1 - v) * q[i] + u * (1 - v) * q[2 + i] + u * v * q[4 + i] + (1 - u) * v * q[6 + i]);
    const u0 = (p.px[0] - X0) / (X1 - X0), u1 = (p.px[2] - X0) / (X1 - X0), g = grupo(p);
    const libre = p.estado === 'disponible' && !ocultos.includes(p.id) && (!zonas || zonas.includes(p.zona)); // solo los de esta etapa
    const traza = TRAZAS[img]?.[p.id];
    if (traza) {
      if (libre) {
        const [[x, y], contorno, fachada] = traza;
        const forma = contorno ? `<polygon points="${poli(contorno)}"/>`
          : `<circle class="marca-lote" cx="${x}" cy="${y}" r="6.5"/><text x="${x}" y="${y}">${p.lote}</text>`;
        const frente = fachada ? `<polygon class="fachada-trazada" points="${poli(fachada)}"/>` : '';
        trazados.push(enlace(p, forma + frente));
        if (contorno) numero(p, [x, y]);
      }
      continue;
    }
    if (g) {
      // Caja: base en el suelo, techo h px más arriba y cuatro paredes; se ven las que miran a la cámara (su borde va hacia la izquierda).
      const [a, b, h, , dx = 0] = g, base = [en(u0, a), en(u1, a), en(u1, b), en(u0, b)].map(([x, y]) => [x + dx, y]);
      const techo = base.map(([x, y]) => [x, y - h]), paredes = base.map((P, k) => [P, base[(k + 1) % 4], techo[(k + 1) % 4], techo[k]]);
      const alFrente = lotes.some(o => o.manzana === p.manzana && o.px?.[3] === p.px[1]); // tiene otra fila detrás
      const silueta = [base, techo, ...paredes.map(w => w[1][0] < w[0][0] ? w : w.slice().reverse())];
      siluetas.push(...silueta);
      if (alFrente) siluetasDelante.push(...silueta);
      if (!libre) continue;
      const caras = paredes.map((w, k) => w[1][0] < w[0][0] && !pegada(p, k) ? `<polygon class="${k === 2 ? 'frente' : 'lado'}" points="${poli(w)}"/>` : '');
      casas3d[+alFrente].push(enlace(p, `<polygon class="techo" points="${poli(techo)}"/>${caras.join('')}`));
      numero(p, medio(techo));
    } else if (libre) planos.push([p, [en(u0, 0), en(u1, 0), en(u1, 1), en(u0, 1)], v => en((u0 + u1) / 2, v)]);
  }
  // El número de un lote plano va en una parte que no tape ninguna casa; si no hay, no lleva número.
  const areas = planos.map(([p, pts, eje]) => {
    const pt = [.5, .3, .7, .15, .85].map(eje).find(c => !siluetas.some(m => dentro(c, m)));
    if (pt) numero(p, pt);
    return enlace(p, `<polygon points="${poli(pts)}"/>`);
  });
  const d = qs => qs.map(q => 'M' + poli(q) + 'Z').join('');
  const mascara = (id, qs) => `<mask id="${id}"><rect width="100%" height="100%" fill="#fff"/><path d="${d(qs)}"/></mask>`;
  // Las casas tapan los lotes planos; las de la fila de adelante tapan además las cajas de la fila de atrás.
  return `<defs>${mascara('sinCasas', siluetas)}${mascara('sinDelante', siluetasDelante)}</defs>`
    + `<g mask="url(#sinCasas)">${areas.join('')}</g><path class="tapa" fill="none" pointer-events="fill" d="${d(siluetas)}"/>`
    + `<g mask="url(#sinDelante)">${casas3d[0].join('')}</g><path class="tapa" fill="none" pointer-events="fill" d="${d(siluetasDelante)}"/>` // la máscara no corta el clic
    + `<g>${casas3d[1].join('')}</g><g class="suelo-trazado">${trazados.join('')}</g><g>${numeros.join('')}</g>`;
}

function resumen(k) {
  const c = E[k].c;
  if (!c) return k === 'parque' ? 'Juegos y cancha' : 'Calle y fachadas';
  return c.disponible ? `${n(c.disponible)} disponibles de ${n(c.total)}` : `${n(c.reservado || c.total)} lotes reservados`;
}
function destinos() {
  const filas = PINES.map(k => `<li><a href="#${k}"><i class="punto" style="--c:${COLOR[E[k].color]}"></i><span><strong>${E[k].nombre}</strong><small>${resumen(k)}${E[k].pendiente ? ' · animación pendiente' : ''}</small></span><span class="ir" aria-hidden="true">→</span></a></li>`);
  filas.push(`<li><a href="#calle"><i class="punto" style="--c:#fff"></i><span><strong>Las casas</strong><small>Calle y fachadas</small></span><span class="ir" aria-hidden="true">→</span></a></li>`);
  return `<ul class="destinos">${filas.join('')}</ul>`;
}

const conmutarPlano = $('.conmutar-plano');
function mostrarFicha(visible) {
  document.body.classList.toggle('sin-ficha', !visible);
  conmutarPlano.setAttribute('aria-expanded', visible);
  conmutarPlano.textContent = visible ? 'Ocultar ficha' : 'Ver ficha';
}
conmutarPlano.onclick = () => mostrarFicha(document.body.classList.contains('sin-ficha'));
matchMedia('(orientation:portrait)').addEventListener('change', () => mostrarFicha(true));

function pintar(k) {
  const e = E[k], panel = $('#panel');
  document.body.dataset.escena = k;
  $('#lotesCapa').innerHTML = capaLotes(e.img, e.z, e.recorte);
  document.body.classList.toggle('mover', !!e.z);
  document.body.dataset.lado = e.lado || '';
  document.title = (k === 'portada' ? '' : e.nombre + ' · ') + 'Betania Residencial · Recorrido';
  const acciones = e.acciones.map(boton);
  if (k === 'lotesA' || k === 'lotesB') {
    const otra = k === 'lotesA' ? 'lotesB' : 'lotesA';
    acciones.push(`<a class="boton etapa-movil" href="#${otra}">${E[otra].nombre} →</a>`);
  }
  const relato = vistasRecorrido.has(k);
  if (e.padre && !relato) acciones.push(`<a class="boton volver" href="#${e.padre}">← ${E[e.padre].nombre}</a>`);
  document.documentElement.classList.toggle('con-relato', relato);
  if (relato) {
    const enlace = $('.enlace-vista');
    enlace.href = k === 'calle' ? '#fachada' : '#calle';
    enlace.textContent = k === 'calle' ? 'Ver la fachada' : 'Ver desde la calle';
  }
  for (const enlace of document.querySelectorAll('.vistas-recorrido a')) {
    if (enlace.hash === '#' + k) enlace.setAttribute('aria-current', 'page');
    else enlace.removeAttribute('aria-current');
  }
  for (const imagen of imagenes) imagen.hidden = imagen.dataset.vista !== k;
  panel.className = relato ? 'panel relato' : 'panel tarjeta';
  const titulo = `<h1 tabindex="-1">${e.titulo}</h1>`;
  const descripcion = e.texto ? `<p class="texto">${e.texto}</p>` : '';
  panel.innerHTML = `<p class="ceja">${e.ceja}</p>` + titulo + descripcion
    + datosDe(e) + (e.z ? libresDe(e.z) : '') + (e.destinos ? destinos() : '')
    + (acciones.length ? `<div class="acciones">${acciones.join('')}</div>` : '');
  mostrarFicha(true);
  panel.scrollTop = 0;
  const mini = $('#mini');
  mini.hidden = !(e.padre === 'plan' && e.pin);
  if (!mini.hidden) {
    const p = $('#mini-punto');
    p.style.left = e.pin[0] + '%'; p.style.top = e.pin[1] + '%'; p.style.setProperty('--c', COLOR[e.color]);
  }
}

const reproductores = [$('#vuelo'), $('#continuacion')];
const saltar = $('#saltar');
let interrumpir;

function desplazar(seccion, titulo) {
  $(titulo).focus({preventScroll:true});
  $(seccion).scrollIntoView({behavior:movimientoReducido.matches ? 'instant' : 'smooth'});
}
$('.explorar').onclick = () => desplazar('#proyecto', '#titulo-proyecto');
$('.subir').onclick = () => desplazar('.primera-vista', '#panel h1');

const vuelos = {
  'portada-calle': 'vuelo',
  'calle-portada': 'regreso',
  'calle-fachada': 'acercamiento',
  'fachada-calle': 'retirada'
};
// En móvil el encuadre ya sigue a la cámara dentro del MP4.
const alturaVista = { portada: '15%', calle: '50%', fachada: '22%' };
function reproducirVuelo(origen, destino) {
  const directo = vuelos[origen + '-' + destino];
  // Para ir del aire a la fachada se reutilizan los mismos dos archivos.
  const recorrido = directo ? [origen, destino] : [origen, 'calle', destino];
  const clips = recorrido.slice(1).map((fin, i) => vuelos[recorrido[i] + '-' + fin]);
  if (clips.some(clip => !clip)) return false;
  const velocidad = directo ? 1 : 1.4;
  const movil = matchMedia('(max-aspect-ratio:4/5)').matches;
  return new Promise(resolve => {
    const escena = $('.primera-vista');
    escena.setAttribute('aria-busy','true');
    let luz;
    let iniciado = false;
    let terminado = false;
    let limite = setTimeout(terminar, 3200);
    function terminar() {
      if (terminado) return;
      terminado = true;
      clearTimeout(limite);
      saltar.onclick = interrumpir = null;
      escena.removeAttribute('aria-busy');
      luz?.cancel();
      for (const video of reproductores) {
        video.onplaying = video.onended = video.onerror = null;
        video.pause();
        if (video.hasAttribute('src') && !video.ended) {
          video.removeAttribute('src');
          video.load();
        }
        video.getAnimations().forEach(animacion => animacion.cancel());
        video.hidden = true;
      }
      saltar.hidden = true;
      document.body.classList.remove('en-vuelo');
      resolve(iniciado);
    }
    function mostrar(i) {
      const video = reproductores[i];
      video.onplaying = null;
      iniciado = true;
      clearTimeout(limite);
      limite = setTimeout(terminar, 7000);
      video.hidden = saltar.hidden = false;
      if (i) reproductores[i-1].hidden = true;
      document.body.classList.add('en-vuelo');
      const duration = video.duration * 1000 / velocidad;
      // Mantener la imagen limpia durante el empalme de los dos tramos.
      luz?.cancel();
      luz = $('.velo').animate([
        {opacity:i === 0 ? 1 : 0}, {opacity:0,offset:.09},
        {opacity:0,offset:.91}, {opacity:i === clips.length-1 ? 1 : 0}
      ], {duration, fill:'forwards'});
      video.animate([
        {objectPosition: '50% ' + alturaVista[recorrido[i]]},
        {objectPosition: '50% ' + alturaVista[recorrido[i+1]]}
      ], {duration, fill:'forwards'});
    }
    function iniciar(i) {
      const video = reproductores[i];
      video.playbackRate = velocidad;
      video.play().catch(terminar);
    }
    saltar.onclick = interrumpir = terminar;
    clips.forEach((clip, i) => {
      const video = reproductores[i];
      video.muted = true;
      video.preload = i ? 'auto' : 'none';
      video.onplaying = () => mostrar(i);
      video.onended = i + 1 < clips.length ? () => iniciar(i+1) : terminar;
      video.onerror = terminar;
      video.src = MEDIA + 'betania-' + clip + (movil ? '-movil' : '') + '.mp4?v=2';
    });
    iniciar(0);
  });
}

async function transicion(previo, k, vista) {
  if (!navigator.connection?.saveData && await reproducirVuelo(previo, k)) return;
  if (ruta() !== k) return;
  vista.hidden = false;
  vista.style.zIndex = 1;
  const fundido = vista.animate([{opacity:0}, {opacity:1}], {duration:420, easing:'ease-in-out'});
  interrumpir = () => fundido.finish();
  await fundido.finished;
  vista.style.zIndex = '';
  interrumpir = null;
}

async function ir(k, enfocar) {
  const previo = actual;
  if (previo && vistasRecorrido.has(previo)) window.scrollTo(0, 0);
  actual = k; ocupado = true;
  document.body.classList.remove('mover'); mover(-px, -py);
  const desdeRelato = vistasRecorrido.has(previo);
  const vista = vistasRecorrido.get(k);
  try {
    if (vista) {
      // Mantener la vista anterior hasta que el navegador tenga lista la siguiente.
      const img = vista.querySelector('img');
      img.loading = 'eager';
      try {
        await img.decode();
      } catch {
        if (!img.naturalWidth && img.currentSrc !== img.src) vista.querySelector('source').removeAttribute('srcset');
      }
      if (desdeRelato && !movimientoReducido.matches && ruta() === k) await transicion(previo, k, vista);
      return;
    }
    if (!previo || desdeRelato || movimientoReducido.matches) await ponerImagen(k);
    else if (E[previo].padre === 'plan' && E[k].padre === 'plan' && E[previo].recorte && E[k].recorte) { // entre etapas: se aleja al plano y se acerca a la otra
      document.body.classList.add('en-transito');
      await fundir(previo, 'plan'); await fundir('plan', k);
    } else {
      document.body.classList.add('en-transito');
      await fundir(previo, k);
    }
  } finally {
    if (previo && desdeRelato !== !!vista && document.startViewTransition && !movimientoReducido.matches) {
      const cambio = document.startViewTransition(() => pintar(k));
      await cambio.updateCallbackDone;
    } else pintar(k);
    document.body.classList.remove('en-transito');
    ocupado = false;
    if (enfocar) $('#panel h1').focus({ preventScroll: true });
  }
}

// Rutas por hash: los enlaces son <a href="#escena"> y el botón Atrás del navegador funciona.
function ruta() {
  try { return decodeURIComponent(location.hash.slice(1)) || 'portada'; }
  catch { return 'portada'; }
}
const visor = $('#visor360');
const cerrar360 = $('#cerrar360');
visor.addEventListener('cancel', e => {
  e.preventDefault();
  cerrar360.click();
});

function abrir360(q) {
  const f = visor.querySelector('iframe'), src = '../betania-360/' + q;
  if (f.getAttribute('src') !== src) f.src = src;
  cerrar360.href = '#' + (actual || 'portada');
  if (!visor.open) visor.showModal();
}
// Ficha de lote: medidas, compartir y WhatsApp. El enlace #lote:ID abre la etapa del lote con su ficha.
const ficha = $('#ficha');
const ETAPA = new Map((window.BETANIA_SECCIONES || []).map(s => [s.z, s.n]));
const ESTADO = { disponible: 'Disponible', vendido: 'Vendido', reservado: 'Reservado' };
const m = x => x.toLocaleString('es-CO', { maximumFractionDigits: 1 });
const cerrarFicha = () => { location.hash = actual || 'portada'; };
ficha.addEventListener('cancel', e => { e.preventDefault(); cerrarFicha(); });
ficha.addEventListener('click', e => { if (e.target === ficha) cerrarFicha(); }); // clic en el fondo
$('#ficha-cerrar').onclick = cerrarFicha;
function abrirFicha(p) {
  const etapa = ETAPA.get(p.zona) || '', medidas = `Frente ${m(p.frente_m)} m · fondo ${m(p.fondo_m)} m · área ${m(p.frente_m * p.fondo_m)} m²`;
  $('#ficha-etapa').textContent = etapa;
  $('#ficha-titulo').textContent = `Manzana ${p.manzana} · Lote ${p.lote}`;
  $('#ficha-datos').innerHTML = [['Frente', m(p.frente_m) + ' m'], ['Fondo', m(p.fondo_m) + ' m'], ['Área', m(p.frente_m * p.fondo_m) + ' m²'], ['Estado', ESTADO[p.estado] || p.estado]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const texto = `Hola, quiero información del lote ${p.lote} de la manzana ${p.manzana} (${etapa}) en Betania Residencial. ${medidas}.`;
  $('#ficha-wa').href = `https://wa.me/${encodeURIComponent(window.BETANIA_CONFIG?.WHATSAPP || '')}?text=${encodeURIComponent(texto)}`;
  const aviso = $('#ficha-aviso'), url = new URL('#lote:' + p.id, location.href).href;
  aviso.textContent = '';
  $('#ficha-compartir').onclick = async () => {
    if (navigator.share) return navigator.share({ title: $('#ficha-titulo').textContent + ' · Betania Residencial', text: medidas, url }).catch(() => {});
    try { await navigator.clipboard.writeText(url); aviso.textContent = 'Enlace copiado.'; }
    catch { prompt('Copia el enlace de este lote:', url); } // clipboard falla fuera de https
  };
  if (!ficha.open) ficha.showModal();
}
async function mostrarRuta(enfocar = false) {
  if (ocupado) return;
  const h = ruta();
  const lote = h.startsWith('lote:') && lotes.find(p => p.id === h.slice(5));
  if (lote) {
    if (!actual) await ir(ZA.includes(lote.zona) ? 'lotesA' : ZB.includes(lote.zona) ? 'lotesB' : lote.zona === 'reservada' ? 'reservada' : 'plan', false);
    if (ruta() !== h) return mostrarRuta(true);
    return abrirFicha(lote);
  }
  if (ficha.open) ficha.close();
  if (h === 'v360' || h === 'v360-cancha' || h.startsWith('v360:')) {
    if (!actual) await ir('portada', false);
    if (ruta() !== h) return mostrarRuta(true);
    return abrir360(h === 'v360-cancha' ? '?vista=cancha' : h.startsWith('v360:') ? '?lote=' + encodeURIComponent(h.slice(5)) : '');
  }
  if (visor.open) visor.close();
  const escena = Object.hasOwn(E, h) ? h : 'portada';
  if (actual !== escena) {
    await ir(escena, enfocar);
    if (ruta() !== h) await mostrarRuta(true);
  }
}
addEventListener('hashchange', () => {
  interrumpir?.();
  mostrarRuta(true);
});
// Etapas: el render se ve un poco más grande y se arrastra (o rueda/flechas) para moverlo un poco.
const lienzo = $('#lienzo'), escenario = $('.escenario'), moviendo = () => document.body.classList.contains('mover');
let px = 0, py = 0, arrastre = null, movio = false;
function mover(dx, dy) {
  const mx = Math.max(0, (lienzo.offsetWidth - innerWidth) / 2), my = Math.max(0, (lienzo.offsetHeight - innerHeight) / 2);
  px = Math.max(-mx, Math.min(mx, px + dx)); py = Math.max(-my, Math.min(my, py + dy));
  lienzo.style.setProperty('--x', px + 'px'); lienzo.style.setProperty('--y', py + 'px');
}
escenario.addEventListener('wheel', ev => { if (moviendo()) { ev.preventDefault(); mover(-ev.deltaX, -ev.deltaY); } }, { passive: false });
escenario.addEventListener('pointerdown', ev => { if (moviendo() && !ev.button) { arrastre = [ev.clientX, ev.clientY]; movio = false; } });
escenario.addEventListener('dragstart', ev => ev.preventDefault());
addEventListener('pointermove', ev => {
  if (!arrastre) return;
  const dx = ev.clientX - arrastre[0], dy = ev.clientY - arrastre[1];
  if (!movio && Math.hypot(dx, dy) < 6) return;
  movio = true; document.body.classList.add('arrastrando');
  arrastre = [ev.clientX, ev.clientY]; mover(dx, dy);
});
addEventListener('pointerup', () => { arrastre = null; document.body.classList.remove('arrastrando'); });
escenario.addEventListener('click', ev => { if (movio) { ev.preventDefault(); ev.stopPropagation(); movio = false; } }, true);
addEventListener('resize', () => mover(0, 0));
addEventListener('keydown', ev => {
  if (moviendo() && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && !ev.target.closest?.('#panel')) mover(0, ev.key === 'ArrowUp' ? 60 : -60);
  if (ev.key === 'Escape' && interrumpir) interrumpir();
  else if (ev.key === 'Escape' && !visor.open && !ficha.open && actual && E[actual].padre) location.hash = E[actual].padre;
});

// Los pines son atajos visuales; el teclado y los lectores usan la lista del panel.
const pin = (k, e) => `<a class="pin${e.pin[0] > 50 ? ' izq' : ''}" tabindex="-1" href="${e.url || '#' + k}" style="left:${e.pin[0]}%;top:${e.pin[1]}%;--c:${COLOR[e.color]}"><i></i><span>${e.nombre}<small>${e.resumen || resumen(k)}</small></span></a>`;
$('#pines').innerHTML = PINES.map(k => pin(k, E[k])).join('');

mostrarRuta().then(() => $('#carga').classList.add('fuera'));
})();
