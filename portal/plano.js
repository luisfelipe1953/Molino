(() => {
  const porId = new Map(BETANIA_LOTES.features.map(({ properties: lote }) => [lote.id, lote]));
  const unidades = Array.from(porId.values()).sort((a, b) => a.manzana - b.manzana || a.lote - b.lote);
  const etapas = new Map(BETANIA_SECCIONES.map(s => [s.z, s.n]));
  const etiquetas = { disponible: 'Disponible', reservado: 'Reservado', vendido: 'Vendido' };
  const campo = id => document.getElementById(id);
  const etapa = campo('etapa'), estado = campo('estado'), manzana = campo('manzana'), unidad = campo('unidad');
  const capa = campo('poligonos'), plano = campo('plano-lotes'), detalle = campo('detalle');
  const rectangulos = new Map();
  const numeros = campo('numeros');
  const leyenda = document.querySelectorAll('.leyenda button');
  const grupos = new Map();
  for (const lote of unidades) {
    if (!grupos.has(lote.manzana)) grupos.set(lote.manzana, []);
    grupos.get(lote.manzana).push(lote);
  }
  let actual = null;
  let base, cuadro, animacion, arrastre;
  const reducir = matchMedia('(prefers-reduced-motion:reduce)');
  const movil = matchMedia('(max-width:540px)');
  movil.addEventListener('change', filtrar);
  function dibujar(vista) {
    cuadro = vista;
    plano.setAttribute('viewBox', vista.join(' '));
    const zoom = base[2] / vista[2];
    // Los rótulos de manzana dan paso a la numeración individual al tener espacio.
    const escala = Math.min(plano.clientWidth / vista[2], plano.clientHeight / vista[3]);
    plano.classList.toggle('cerca', escala >= 1 || !!manzana.value);
    plano.classList.toggle('detalle-mapa', escala > .74 || !!manzana.value);
    plano.style.setProperty('--tamano-mz', Math.max(19, Math.min(57, 13 / escala)) + 'px');
    campo('menos').disabled = zoom <= 1.001;
    campo('mas').disabled = zoom >= 7.999;
    plano.style.touchAction = zoom > 1.001 ? 'none' : 'pan-y';
  }
  new ResizeObserver(() => { if (cuadro) dibujar(cuadro); }).observe(plano);
  function cambiarVista(destino) {
    cancelAnimationFrame(animacion);
    if (!cuadro || reducir.matches) return dibujar(destino);
    const origen = cuadro, inicio = performance.now();
    function paso(t) {
      const f = Math.max(0, Math.min(1, (t - inicio) / 470));
      const k = f * f * (3 - 2 * f);
      dibujar(origen.map((v, i) => v + k * (destino[i] - v)));
      if (f < 1) animacion = requestAnimationFrame(paso);
    }
    animacion = requestAnimationFrame(paso);
  }
  function acercar(factor) {
    const zoom = Math.max(1, Math.min(8, base[2] / cuadro[2] * factor));
    if (zoom === 1) return cambiarVista(base);
    const w = base[2] / zoom, h = base[3] / zoom;
    cambiarVista([cuadro[0] + (cuadro[2] - w)/2, cuadro[1] + (cuadro[3] - h)/2, w, h]);
  }
  function desplazar(origen, dx, dy) {
    cancelAnimationFrame(animacion);
    const siguiente = [...origen];
    for (const i of [0, 1]) {
      const max = base[i] + base[i+2] - origen[i+2];
      siguiente[i] = Math.max(base[i], Math.min(max, origen[i] + (i ? dy : dx)));
    }
    dibujar(siguiente);
  }
  campo('mas').onclick = () => acercar(1.65);
  campo('menos').onclick = () => acercar(1/1.65);
  campo('centrar').onclick = () => cambiarVista(base);
  plano.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const acciones = {
      '+': () => acercar(1.65), '-': () => acercar(1/1.65), Home: () => cambiarVista(base),
      ArrowUp: () => desplazar(cuadro, 0, -cuadro[3]/6), ArrowDown: () => desplazar(cuadro, 0, cuadro[3]/6),
      ArrowLeft: () => desplazar(cuadro, -cuadro[2]/6, 0), ArrowRight: () => desplazar(cuadro, cuadro[2]/6, 0)
    };
    if (Object.hasOwn(acciones,e.key)) { e.preventDefault(); acciones[e.key](); }
  });
  plano.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button || campo('menos').disabled) return;
    arrastre = { id:e.pointerId, x:e.clientX, y:e.clientY, inicio:cuadro, escala:plano.getScreenCTM().a };
  });
  plano.addEventListener('pointermove', e => {
    if (arrastre?.id !== e.pointerId) return;
    const dx = arrastre.x - e.clientX, dy = arrastre.y - e.clientY;
    if (Math.hypot(dx,dy) < 5 && !plano.classList.contains('arrastre')) return;
    plano.setPointerCapture(e.pointerId);
    plano.classList.add('arrastre');
    desplazar(arrastre.inicio, dx / arrastre.escala, dy / arrastre.escala);
  });
  function soltar(e) {
    if (arrastre?.id !== e.pointerId) return;
    arrastre = null;
    plano.classList.remove('arrastre');
  }
  window.addEventListener('pointerup', soltar);
  window.addEventListener('pointercancel', soltar);
  for (const [valor, nombre] of etapas) etapa.add(new Option(nombre, valor));
  function textoMapa(capa, x, y, contenido) {
    const texto = document.createElementNS(plano.namespaceURI, 'text');
    texto.setAttribute('x', x);
    texto.setAttribute('y', y);
    texto.textContent = contenido;
    capa.append(texto);
    return texto;
  }
  // Ejes horizontales tomados del plano general, en las mismas coordenadas que los lotes.
  const calles = [['D',522,1799],['E',570,1649.5],['F',595,1506.5],['G',595,1363.5],
    ['H',858,1220.5],['I',1448,1077.5],['J',1448,934.5],['K',990,791.5],
    ['L',1568,647.5],['M',1664,504.5],['N',1688,361.5]];
  for (const [letra, inicio, y] of calles) {
    const fila = unidades.filter(l => l.px[0]>=inicio && Math.abs(l.px[1]-y)<34);
    for (const mz of new Set(fila.map(l=>l.manzana))) {
      const {x, ancho} = limitesDe(fila.filter(l=>l.manzana===mz));
      textoMapa(campo('calles'), x+ancho/2, y, 'CALLE '+letra);
    }
  }
  campo('resumen-movil').textContent = grupos.size + ' manzanas';
  for (const [mz, lotes] of grupos) {
    const {x, y, ancho, alto} = limitesDe(lotes);
    const texto = textoMapa(campo('rotulos'), x+ancho/2, y+alto/2, mz);
    texto.dataset.mz = mz;
  }
  const fragmento = document.createDocumentFragment();
  for (const lote of unidades) {
    const [x, y, x2, y2] = lote.px;
    const rect = document.createElementNS(plano.namespaceURI, 'rect');
    for (const [atributo, valor] of Object.entries({ x, y, width: x2 - x, height: y2 - y, class: lote.estado })) {
      rect.setAttribute(atributo, valor);
    }
    rect.dataset.id = lote.id;
    const numero = textoMapa(numeros, (x+x2)/2, (y+y2)/2, lote.lote);
    numero.dataset.id = lote.id;
    const title = document.createElementNS(plano.namespaceURI, 'title');
    title.textContent = 'Manzana ' + lote.manzana + ' · Lote ' + lote.lote + ' · ' + etiquetas[lote.estado];
    rect.append(title);
    rectangulos.set(lote.id, rect);
    fragmento.append(rect);
  }
  capa.append(fragmento);

  function opciones(select, titulo, valores) {
    const anterior = select.value;
    select.replaceChildren(new Option(titulo, ''));
    for (const [valor, nombre] of valores) select.add(new Option(nombre, valor));
    select.value = anterior;
    if (select.selectedIndex < 0) select.selectedIndex = 0;
  }

  function limitesDe(lotes) {
    const limites = lotes.map(l => l.px);
    const x = Math.min(...limites.map(p => p[0])), y = Math.min(...limites.map(p => p[1]));
    const ancho = Math.max(...limites.map(p => p[2])) - x, alto = Math.max(...limites.map(p => p[3])) - y;
    return {x, y, ancho, alto};
  }
  function encuadrar(lotes) {
    const {x, y, ancho, alto} = limitesDe(lotes);
    // En un teléfono la manzana larga se recorre de arriba a abajo.
    const vertical = movil.matches && !!manzana.value && ancho > 192;
    const margen = Math.max(46, Math.max(ancho, alto) * (vertical ? .125 : .05));
    if (plano.classList.contains('vertical') !== vertical) {
      plano.classList.toggle('vertical', vertical);
      campo('orientacion').setAttribute('transform', vertical ? 'rotate(90)' : '');
      cuadro = null;
      if (!reducir.matches) plano.animate([{opacity:.4},{opacity:1}],{duration:320});
    }
    base = vertical
      ? [-y - alto - margen, x - margen, alto + 2 * margen, ancho + 2 * margen]
      : [x - margen, y - margen, ancho + 2 * margen, alto + 2 * margen];
    cambiarVista(base);
  }

  function mostrar(lote) {
    if (actual) rectangulos.get(actual.id).classList.remove('elegido');
    actual = lote;
    detalle.hidden = !lote;
    campo('indicacion').hidden = !!lote;
    campo('indicacion').textContent = unidad.disabled ? 'Prueba con otro estado o etapa.' : manzana.value ? 'Selecciona un lote para ver su ficha.' : 'Selecciona una manzana para ver sus lotes.';
    for (const texto of numeros.children) texto.classList.toggle('seleccion', texto.dataset.id === lote?.id);
    if (!lote) {
      detalle.replaceChildren();
      return;
    }
    unidad.value = lote.id;
    const rect = rectangulos.get(lote.id);
    rect.classList.add('elegido');
    capa.append(rect);
    const titulo = document.createElement('strong');
    titulo.textContent = 'Manzana ' + lote.manzana + ' · Lote ' + lote.lote;
    const datos = document.createElement('p');
    datos.textContent = etapas.get(lote.zona) + ' · ' + (lote.tipo === 'local' ? 'Local comercial' : 'Vivienda') +
      ' · Frente aprox. ' + lote.frente_m.toLocaleString('es-CO') + ' m';
    const situacion = document.createElement('p');
    situacion.className = 'estado';
    const punto = document.createElement('i');
    punto.className = lote.estado;
    situacion.append(punto, etiquetas[lote.estado]);
    const enlaces = document.createElement('div');
    const codigo = '?lote=' + encodeURIComponent(lote.id);
    const destinos = [['betania-360/' + codigo, 'Ver en 360° ↗'], ['planos.html' + (lote.tipo === 'local' ? '#tipo-local-altillo' : ''), 'Ver planos ↗']];
    const whatsapp = window.BETANIA_CONFIG && window.BETANIA_CONFIG.WHATSAPP;
    if (whatsapp) destinos.unshift(['https://wa.me/' + encodeURIComponent(whatsapp) + '?text=' + encodeURIComponent(
      'Hola, quiero información del lote ' + lote.lote + ' de la manzana ' + lote.manzana + ' en Betania Residencial.'), 'Solicitar información ↗']);
    for (const [href, texto] of destinos) {
      const enlace = document.createElement('a');
      enlace.href = href;
      enlace.textContent = texto;
      if (href.startsWith('https:')) { enlace.target = '_blank'; enlace.rel = 'noopener'; }
      enlaces.append(enlace);
    }
    const compartir = document.createElement('button');
    compartir.type = 'button';
    compartir.textContent = 'Compartir';
    compartir.onclick = () => compartirEnlace(compartir, titulo.textContent + ' · Betania Residencial', new URL(codigo + '#plano', location.href).href);
    enlaces.append(compartir);
    const info = document.createElement('div');
    info.append(titulo, datos);
    detalle.replaceChildren(info, situacion, enlaces);
  }

  async function compartirEnlace(boton, titulo, url) {
    if (navigator.share) return navigator.share({ title: titulo, url }).catch(() => {});
    try {
      await navigator.clipboard.writeText(url);
      boton.textContent = 'Enlace copiado';
    } catch {
      prompt('Copia el enlace de esta unidad:', url); // clipboard falla fuera de https
    }
  }

  function filtrar() {
    const candidatas = unidades.filter(lote => (!etapa.value || lote.zona === etapa.value) &&
      (!estado.value || lote.estado === estado.value));
    const manzanas = [...new Set(candidatas.map(lote => lote.manzana))];
    opciones(manzana, 'Todas', manzanas.map(n => [String(n), String(n)]));
    const visibles = candidatas.filter(lote => !manzana.value || lote.manzana === Number(manzana.value));
    opciones(unidad, visibles.length ? 'Seleccionar…' : 'Sin resultados', visibles.map(lote =>
      [lote.id, 'Mz ' + lote.manzana + ' · Lote ' + lote.lote]));
    unidad.disabled = !visibles.length;
    const ids = new Set(visibles.map(lote => lote.id));
    for (const [id, rect] of rectangulos) rect.classList.toggle('inactivo', !ids.has(id));
    for (const texto of numeros.children) texto.style.display = ids.has(texto.dataset.id) ? '' : 'none';
    for (const texto of campo('rotulos').children) texto.style.display = manzanas.includes(+texto.dataset.mz) ? '' : 'none';
    const contexto = [etapas.get(etapa.value), manzana.value && 'Manzana '+manzana.value].filter(Boolean);
    plano.classList.toggle('manzana', !!manzana.value);
    campo('resultado').textContent = [...contexto, visibles.length===1 ? '1 lote' : visibles.length+' lotes'].join(' · ');
    campo('resultado').hidden = !contexto.length && !estado.value;
    campo('restablecer').hidden = !contexto.length && !estado.value;
    const zonaEncuadre = unidades.filter(l => (!etapa.value || l.zona === etapa.value) &&
      (!manzana.value || String(l.manzana) === manzana.value));
    for (const boton of leyenda) {
      const valor = boton.dataset.estado;
      const total = zonaEncuadre.filter(l=>l.estado===valor).length;
      boton.querySelector('span').textContent = total;
      boton.setAttribute('aria-pressed', estado.value===valor);
      boton.disabled = total===0 && estado.value!==valor;
    }
    const enfocarResultados = estado.value && visibles.length && !manzana.value;
    encuadrar(enfocarResultados ? visibles : zonaEncuadre.length ? zonaEncuadre : unidades);
    mostrar(porId.get(unidad.value));
  }

  function elegir(lote) {
    if (+manzana.value === lote.manzana) return mostrar(lote);
    manzana.value = String(lote.manzana);
    unidad.value = lote.id;
    filtrar();
  }
  campo('filtros').onclick = e => {
    campo('campos').hidden = !campo('campos').hidden;
    e.currentTarget.setAttribute('aria-expanded', !campo('campos').hidden);
  };
  for (const boton of leyenda) boton.onclick = () => {
    estado.value = estado.value===boton.dataset.estado ? '' : boton.dataset.estado;
    filtrar();
  };
  for (const select of [etapa, estado, manzana]) select.addEventListener('change', filtrar);
  unidad.addEventListener('change', () => {
    const lote = porId.get(unidad.value);
    if (lote) elegir(lote); else mostrar(null);
  });
  function seleccionar(event) {
    if (event.target.dataset.mz) {
      manzana.value = event.target.dataset.mz;
      return filtrar();
    }
    const lote = porId.get(event.target.dataset.id);
    if (lote) {
      if (!plano.classList.contains('cerca')) {
        manzana.value = String(lote.manzana);
        return filtrar();
      }
      elegir(lote);
      detalle.scrollIntoView({ block: 'nearest' });
    }
  }
  capa.addEventListener('click', seleccionar);
  campo('rotulos').addEventListener('click', seleccionar);
  campo('restablecer').addEventListener('click', () => {
    for (const select of [etapa, estado, manzana, unidad]) select.value = '';
    filtrar();
  });
  const parametros = new URLSearchParams(location.search);
  const inicial = porId.get(parametros.get('lote'));
  if (!inicial) {
    if (etapas.has(parametros.get('etapa'))) etapa.value = parametros.get('etapa');
    if (Object.hasOwn(etiquetas, parametros.get('estado'))) estado.value = parametros.get('estado');
  }
  filtrar();
  if (inicial) elegir(inicial);
})();
