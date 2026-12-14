/* Visor 3D de lotes — Betania Residencial (prototipo) */
(async function () {
  const C = window.BETANIA_CONFIG || {};
  const DATOS = window.BETANIA_LOTES;
  const PLANO = window.BETANIA_PLANO;

  const COLORES = {
    disponible: Cesium.Color.fromCssColorString('#1fa35c'),
    vendido: Cesium.Color.fromCssColorString('#e0413a'),
    reservado: Cesium.Color.fromCssColorString('#f39c12'),
  };
  const ETIQUETA_ESTADO = { disponible: 'Disponible', vendido: 'Vendido', reservado: 'Reservado' };
  const SECC = window.BETANIA_SECCIONES || [];
  const ZONAS = Object.fromEntries(SECC.map((s) => [s.z, s.n]));
  const AREA_REF = { vivienda: '100,5 m²', local: '73,7 m²' }; // brochure Betania

  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function aviso(txt, ms = 7000) {
    const el = $('#aviso'); el.textContent = txt; el.hidden = false;
    clearTimeout(aviso.t); aviso.t = setTimeout(() => (el.hidden = true), ms);
  }

  // ---------- Visor ----------
  const usarIon = !!C.CESIUM_ION_TOKEN;
  const usarGoogle = !!C.GOOGLE_MAPS_API_KEY;
  if (usarIon) Cesium.Ion.defaultAccessToken = C.CESIUM_ION_TOKEN;

  const esri = new Cesium.UrlTemplateImageryProvider({
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maximumLevel: 19,
    credit: new Cesium.Credit('Imagen satelital © Esri, Maxar, Earthstar Geographics'),
  });

  const viewer = new Cesium.Viewer('mapa', {
    baseLayer: new Cesium.ImageryLayer(esri),
    terrain: usarIon ? Cesium.Terrain.fromWorldTerrain() : undefined,
    baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
    navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: false,
    infoBox: false, selectionIndicator: false,
  });
  const scene = viewer.scene;
  scene.globe.depthTestAgainstTerrain = usarIon;
  scene.fog.enabled = true;
  scene.globe.showGroundAtmosphere = true;

  let modoTiles = false;
  if (usarGoogle) {
    try {
      const ts = await Cesium.createGooglePhotorealistic3DTileset(C.GOOGLE_MAPS_API_KEY);
      scene.primitives.add(ts);
      scene.globe.show = false;
      modoTiles = true;
    } catch (e) {
      console.error(e);
      aviso('No se pudo cargar Google 3D Tiles (revisa la API key y que "Map Tiles API" esté habilitada). Sigo con la imagen satelital.');
    }
  }
  $('#modo').textContent = modoTiles
    ? 'Base: Google Photorealistic 3D Tiles'
    : usarIon ? 'Base: satélite + relieve (Cesium World Terrain)' : 'Imagen satelital · Esri';

  // ---------- Geometría ----------
  const lat0 = (PLANO.north + PLANO.south) / 2;
  const dLon = (C.AJUSTE_ESTE_M || 0) / (111320 * Math.cos(lat0 * Math.PI / 180));
  const dLat = (C.AJUSTE_NORTE_M || 0) / 110574;

  // encoge cada lote un 6 % hacia su centro para que se vean las divisiones
  function anillo(coords, factor = 0.94) {
    const pts = coords.slice(0, -1);
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const flat = [];
    for (const [x, y] of pts) flat.push(cx + (x - cx) * factor + dLon, cy + (y - cy) * factor + dLat);
    return { flat, centro: [cx + dLon, cy + dLat] };
  }

  // altura del suelo (para volúmenes y cámara)
  const centroSitio = Cesium.Cartographic.fromDegrees(
    (PLANO.west + PLANO.east) / 2 + dLon, (PLANO.north + PLANO.south) / 2 + dLat);
  let alturaBase = 0;
  try {
    if (modoTiles) {
      await new Promise((r) => setTimeout(r, 1500));
      const [c] = await scene.sampleHeightMostDetailed([centroSitio.clone()]);
      if (c && Number.isFinite(c.height)) alturaBase = c.height;
    } else if (usarIon) {
      const [c] = await Cesium.sampleTerrainMostDetailed(scene.terrainProvider, [centroSitio.clone()]);
      if (c && Number.isFinite(c.height)) alturaBase = c.height;
    }
  } catch (e) { console.warn('Sin altura de suelo', e); }

  // ---------- Lotes ----------
  const lotes = [];
  const porId = new Map();
  const manzanas = new Map();
  for (const f of DATOS.features) {
    const p = f.properties;
    const { flat, centro } = anillo(f.geometry.coordinates[0]);
    const color = COLORES[p.estado];
    const ent = viewer.entities.add({
      id: p.id,
      polygon: {
        hierarchy: Cesium.Cartesian3.fromDegreesArray(flat),
        material: color.withAlpha(0.62),
        classificationType: Cesium.ClassificationType.BOTH,
      },
    });
    const lote = { p, ent, centro };
    lotes.push(lote); porId.set(p.id, lote);
    const m = manzanas.get(p.manzana) || { xs: 0, ys: 0, n: 0, z: p.zona };
    m.xs += centro[0]; m.ys += centro[1]; m.n++; manzanas.set(p.manzana, m);
  }
  const etiquetas = [];
  for (const [num, m] of manzanas) {
    etiquetas.push({ z: m.z, e: viewer.entities.add({
      position: Cesium.Cartesian3.fromDegrees(m.xs / m.n, m.ys / m.n, alturaBase + 2),
      label: {
        text: 'Mz ' + num, font: '600 14px Inter, sans-serif',
        fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.fromCssColorString('#08325e'), outlineWidth: 4,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        heightReference: (modoTiles || usarIon) ? Cesium.HeightReference.CLAMP_TO_GROUND : Cesium.HeightReference.NONE,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 650),
      },
    }) });
  }

  // ---------- Volumen ----------
  let volumen = false;
  function aplicarVolumen() {
    for (const { p, ent } of lotes) {
      const pg = ent.polygon;
      if (volumen) {
        pg.height = alturaBase;
        pg.extrudedHeight = alturaBase + (p.tipo === 'local' ? 4 : 6);
        pg.classificationType = undefined;
      } else {
        pg.height = undefined;
        pg.extrudedHeight = undefined;
        pg.classificationType = Cesium.ClassificationType.BOTH;
      }
    }
    $('#b-volumen').setAttribute('aria-pressed', String(volumen));
  }
  $('#b-volumen').onclick = () => { volumen = !volumen; aplicarVolumen(); };

  // ---------- Plano superpuesto ----------
  let capaPlano = null;
  const bPlano = $('#b-plano');
  if (modoTiles) { bPlano.disabled = true; bPlano.title = 'El plano se superpone sobre la imagen satelital, no sobre Google 3D'; }
  bPlano.onclick = async () => {
    if (!capaPlano) {
      const prov = await Cesium.SingleTileImageryProvider.fromUrl('img/plano.jpg', {
        rectangle: Cesium.Rectangle.fromDegrees(PLANO.west + dLon, PLANO.south + dLat, PLANO.east + dLon, PLANO.north + dLat),
      });
      capaPlano = viewer.imageryLayers.addImageryProvider(prov);
      capaPlano.alpha = 0.85; capaPlano.show = false;
    }
    capaPlano.show = !capaPlano.show;
    bPlano.setAttribute('aria-pressed', String(capaPlano.show));
  };

  // ---------- Filtros y conteo ----------
  const visibles = { disponible: true, vendido: true, reservado: true };
  let zonaSel = '';
  let seleccionado = null;
    $('#conteo').innerHTML = Object.keys(ETIQUETA_ESTADO).map((k) =>
    `<button type="button" class="${k}" data-estado="${k}" aria-pressed="true"><b>0</b><span>${ETIQUETA_ESTADO[k]}s</span></button>`).join('');
  $('#conteo').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-estado]'); if (!b) return;
    const k = b.dataset.estado; visibles[k] = !visibles[k];
    b.setAttribute('aria-pressed', String(visibles[k]));
    if (seleccionado && !visibles[seleccionado.p.estado]) cerrarFicha();
    filtrar();
  });
  function filtrar() {
    const cuenta = { disponible: 0, vendido: 0, reservado: 0 };
    for (const l of lotes) {
      l.enSec = !zonaSel || l.p.zona === zonaSel;
      if (l.enSec) cuenta[l.p.estado]++;
      l.ent.show = visibles[l.p.estado];
      if (l !== seleccionado) l.ent.polygon.material = COLORES[l.p.estado].withAlpha(l.enSec ? 0.62 : 0.12);
    }
    for (const k in cuenta) $(`#conteo [data-estado=${k}] b`).textContent = cuenta[k];
    for (const c of contornos) c.e.show = !zonaSel || c.z === zonaSel;
    for (const t of etiquetas) t.e.show = !zonaSel || t.z === zonaSel;
  }

  // ---------- Secciones (etapas) ----------
  const contornos = SECC.map((sec) => ({
    z: sec.z,
    e: viewer.entities.add({
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArray([...sec.ll, sec.ll[0]].flatMap(([x, y]) => [x + dLon, y + dLat])),
        width: 4, clampToGround: true, material: Cesium.Color.fromCssColorString(sec.col),
      },
    }),
  }));
  $('#secciones').innerHTML = `<button type="button" data-z="" aria-pressed="true">Todas</button>` +
    SECC.map((s) => `<button type="button" data-z="${esc(s.z)}" aria-pressed="false"><i style="background:${esc(s.col)}"></i>${esc(s.n)}</button>`).join('');
  $('#secciones').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-z]'); if (b) elegirSeccion(b.dataset.z);
  });
  function elegirSeccion(z) {
    zonaSel = z;
    document.querySelectorAll('#secciones button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.z === z)));
    if (seleccionado && z && seleccionado.p.zona !== z) cerrarFicha();
    filtrar();
    if (!z) return vistaGeneral();
    const pts = lotes.filter((l) => l.p.zona === z).map((l) => Cesium.Cartesian3.fromDegrees(l.centro[0], l.centro[1], alturaBase));
    const bs = Cesium.BoundingSphere.fromPoints(pts);
    viewer.camera.flyToBoundingSphere(bs, {
      offset: new Cesium.HeadingPitchRange(viewer.camera.heading, Cesium.Math.toRadians(-45), Math.max(220, bs.radius * 3.2)),
      duration: 1.5,
    });
  }

  // ---------- Selección y ficha ----------
  function pintar(l, activo) {
    const c = COLORES[l.p.estado];
    l.ent.polygon.material = activo ? Cesium.Color.WHITE.withAlpha(0.9) : c.withAlpha(l.enSec === false ? 0.12 : 0.62);
  }
  function dibujoLote(p) {
    const w = 120, h = Math.round(120 * (p.fondo_m / p.frente_m) * 0.55);
    return `<svg width="${w + 60}" height="${h + 34}" viewBox="0 0 ${w + 60} ${h + 34}" aria-hidden="true">
      <rect x="30" y="6" width="${w}" height="${h}" rx="4" fill="#eef4fa" stroke="#0b4a8b" stroke-width="2"/>
      <text x="${30 + w / 2}" y="${h + 26}" text-anchor="middle" font-size="12" fill="#5b6b7a">≈ ${p.frente_m.toLocaleString('es-CO')} m de frente</text>
    </svg>`;
  }
  function abrirFicha(l) {
    if (seleccionado) pintar(seleccionado, false);
    seleccionado = l; pintar(l, true);
    const p = l.p;
    const wa = C.WHATSAPP
      ? `<a class="cta" target="_blank" rel="noopener" href="https://wa.me/${encodeURIComponent(C.WHATSAPP)}?text=${encodeURIComponent(`Hola, quiero información del lote ${p.lote} de la manzana ${p.manzana} en Betania Residencial.`)}">Solicitar información</a>`
      : '';
    $('#ficha-cuerpo').innerHTML = `
      <h2>Manzana ${p.manzana} · Lote ${p.lote}</h2>
      <p class="sub">${esc(ZONAS[p.zona] || p.zona)} · ${p.tipo === 'local' ? 'Local comercial' : 'Lote para vivienda'}</p>
      <span class="chip ${p.estado}">${ETIQUETA_ESTADO[p.estado]}</span>
      ${dibujoLote(p)}
      <dl>
        <dt>Frente aprox.</dt><dd>${p.frente_m.toLocaleString('es-CO')} m</dd>
        <dt>Área de referencia</dt><dd>${AREA_REF[p.tipo]}</dd>
        <dt>Código</dt><dd>${esc(p.id)}</dd>
      </dl>
      <p class="nota">Medidas aproximadas tomadas del plano. Precio personalizado: solicita tu cotización.</p>
      ${wa}
      <a class="alternativa" href="../betania-360/?lote=${encodeURIComponent(p.id)}">Ver este lote en 360° ↗</a>`;
    $('#ficha').hidden = false;
  }
  function cerrarFicha() {
    if (seleccionado) pintar(seleccionado, false);
    seleccionado = null; $('#ficha').hidden = true;
  }
  $('#cerrar').onclick = cerrarFicha;

  function irALote(l) {
    if (!visibles[l.p.estado]) document.querySelector(`#conteo [data-estado="${l.p.estado}"]`).click();
    if (zonaSel && zonaSel !== l.p.zona) elegirSeccion(l.p.zona);
    abrirFicha(l);
    const pos = Cesium.Cartesian3.fromDegrees(l.centro[0], l.centro[1], alturaBase);
    viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(pos, 10), {
      offset: new Cesium.HeadingPitchRange(viewer.camera.heading, Cesium.Math.toRadians(-38), 130),
      duration: 1.2,
    });
  }

  const handler = new Cesium.ScreenSpaceEventHandler(scene.canvas);
  handler.setInputAction((ev) => {
    const pick = scene.pick(ev.position);
    const l = pick && pick.id && porId.get(pick.id.id);
    if (l && l.enSec !== false) abrirFicha(l); else cerrarFicha();
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  let tHover = 0;
  handler.setInputAction((ev) => {
    const now = performance.now(); if (now - tHover < 60) return; tHover = now;
    const pick = scene.pick(ev.endPosition);
    scene.canvas.style.cursor = pick && pick.id && porId.has(pick.id.id) ? 'pointer' : '';
  }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

  $('#buscar').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = ($('#q').value.match(/\d+/g) || []).map(Number);
    if (n.length < 2) { aviso('Escribe manzana y lote, por ejemplo 15-7.', 3500); return; }
    const l = porId.get(`M${String(n[0]).padStart(2, '0')}-L${String(n[1]).padStart(2, '0')}`);
    if (l) irALote(l); else aviso(`No encontré el lote ${n[1]} en la manzana ${n[0]}.`, 3500);
  });

  // ---------- Cámara ----------
  const centro = Cesium.Cartesian3.fromDegrees(
    (PLANO.west + PLANO.east) / 2 + dLon, (PLANO.north + PLANO.south) / 2 + dLat, alturaBase);
  function vistaGeneral(dur = 2) {
    viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(centro, 380), {
      offset: new Cesium.HeadingPitchRange(Cesium.Math.toRadians(-70), Cesium.Math.toRadians(-28), 850),
      duration: dur,
    });
  }
  $('#b-inicio').onclick = () => elegirSeccion('');
  filtrar();
  vistaGeneral(0);
  const codigoInicial = new URLSearchParams(location.search).get('lote');
  if (codigoInicial) {
    const l = porId.get(codigoInicial);
    if (l) irALote(l); else aviso('Esta unidad no figura en el plano.');
  }

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input,select')) return;
    if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('sin-ui');
    if (e.key === 'Escape') cerrarFicha();
  });

  window.betania = { viewer, lotes, irALote, vistaGeneral, elegirSeccion }; // para depurar en consola
})().catch((e) => {
  console.error(e);
  const el = document.getElementById('aviso');
  el.textContent = 'El navegador no pudo cargar el mapa 3D. ';
  const enlace = document.createElement('a');
  enlace.href = '../lotes.html' + location.search;
  enlace.textContent = 'Abrir el plano de lotes';
  enlace.style.color = 'inherit';
  el.append(enlace);
  el.hidden = false;
});
