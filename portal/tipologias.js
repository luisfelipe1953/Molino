(() => {
  const botones = [...document.querySelectorAll('.pestanas button')];
  const visor = document.querySelector('#ampliacion');
  const papel = visor.querySelector('.papel');
  const imagen = papel.querySelector('img');
  const zoom = visor.querySelector('#zoom');
  const estudio=document.getElementById('estudio');
  const canvas=document.getElementById('maqueta');
  const dibujo=document.getElementById('dibujo');
  const modos=['modo-3d','modo-2d'].map(id=>document.getElementById(id));
  const niveles=[...document.querySelectorAll('.niveles button')];
  const descripciones=[
    ['Sala, comedor y cocina comparten un espacio abierto junto al patio. El estudio queda junto al garaje.',
      'Tres alcobas, dos baños y una sala de TV. La segunda alcoba tiene salida al balcón.'],
    ['Dos alcobas y dos baños. La zona social comunica con la cocina, el patio y la zona de ropas.',
      'Acceso independiente por la escalera exterior. Dos alcobas, dos baños y un estudio al frente.'],
    ['Un espacio comercial abierto con acceso desde la calle y una escalera lateral al altillo.',
      'El altillo ocupa la parte posterior del local y deja un espacio de doble altura hacia la calle.'],
    ['Local comercial con acceso a la calle. La entrada al apartamento es independiente.',
      'Dos alcobas, dos baños, sala-comedor y cocina. La alcoba principal incluye vestier.']
  ];
  const completas=[
    'Dos pisos con antejardín, garaje y un patio interior que llega hasta la cubierta. Elige un piso para ver su distribución por dentro.',
    'Un apartamento en cada piso; el de arriba tiene escalera propia desde el antejardín. Elige un piso para recorrerlo por dentro.',
    'Local con fachada en vidrio, doble altura hacia la calle y un altillo al fondo. Elige una planta para ver el interior.',
    'Local en el primer piso y apartamento en el segundo, con entradas independientes. Elige un piso para ver su interior.'
  ];
  // nivel 0 es la casa completa (solo en 3D); 1 y 2 son los pisos y sus planos.
  let planos, pagina, nombre, tipo, nivel=1, maqueta, tridimensional=false;
  estudio.hidden=false;
  const campo=id=>document.getElementById(id);
  const plantaActual=()=>Math.max(nivel,1)-1;
  function mostrarPlanta(){
    if(!tridimensional && !nivel) nivel=1;
    const original=planos[plantaActual()].querySelector('img');
    dibujo.firstElementChild.src=original.src;
    dibujo.firstElementChild.alt=original.alt;
    campo('ambientes').textContent=nivel?descripciones[tipo][plantaActual()]:completas[tipo];
    niveles.forEach((b,i)=>b.setAttribute('aria-pressed',i===nivel));
    niveles[0].hidden=!tridimensional;
    estudio.classList.toggle('volumen',tridimensional);
    dibujo.hidden=tridimensional;
    canvas.hidden=!tridimensional;
    modos.forEach((b,i)=>b.setAttribute('aria-pressed',tridimensional===(i===0)));
    if(tridimensional) maqueta.mostrar(original.src.split('/').pop().replace(/-\d\.svg$/,''),nivel);
  }
  niveles.forEach((b,i)=>b.onclick=()=>{nivel=i;mostrarPlanta()});
  modos.forEach((b,i)=>b.onclick=()=>{tridimensional=i===0;mostrarPlanta()});
  campo('aumentar').onclick=()=>maqueta.acercar(1.25);
  campo('reducir').onclick=()=>maqueta.acercar(.8);
  campo('encuadrar').onclick=()=>maqueta.inicio();
  campo('girar').onclick=()=>maqueta.girar();
  dibujo.onclick=campo('ver-cotas').onclick=()=>abrir(plantaActual());
  const expandir=campo('expandir');
  function pantalla(abierta){
    estudio.classList.toggle('expandido',abierta);
    expandir.title=abierta?'Salir de pantalla completa':'Pantalla completa';
    expandir.setAttribute('aria-label',expandir.title);
    for(const el of document.querySelectorAll('body > header, .banda, .pestanas, body > footer, .saltar')) el.inert=abierta;
    expandir.focus({preventScroll:true});
  }
  expandir.onclick=()=>pantalla(!estudio.classList.contains('expandido'));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !visor.open && estudio.classList.contains('expandido')) pantalla(false);
  });

  function elegir(boton) {
    for (const otro of botones) {
      otro.setAttribute('aria-pressed', otro === boton);
      document.getElementById(otro.getAttribute('aria-controls')).hidden = otro !== boton;
    }
    nombre = boton.textContent;
    planos = [...document.querySelectorAll('.tipo:not([hidden]) figure')];
    tipo=botones.indexOf(boton);
    nivel=tridimensional?0:1;
    campo('indice-tipo').textContent='Tipología 0'+(tipo+1)+' / 04';
    campo('nombre-tipo').textContent=nombre;
    campo('fondo-tipo').textContent=tipo<2?'15,00 m':'10,00 m';
    niveles[0].textContent=tipo<2?'Casa completa':'Vista completa';
    niveles[2].textContent=tipo===2?'Altillo':'Segundo piso';
    mostrarPlanta();
  }
  function desdeEnlace() {
    elegir(botones.find(b => '#' + b.getAttribute('aria-controls') === location.hash) || botones[0]);
  }
  for (const b of botones) b.onclick = () => {
    elegir(b);
    history.replaceState(null,'','#' + b.getAttribute('aria-controls'));
  };
  desdeEnlace();
  // Mientras carga Three.js el plano SVG ya está disponible.
  import('./maqueta.js?v=5').then(({iniciar})=>{
    maqueta=iniciar(canvas);
    modos[0].disabled=false;
    tridimensional=true;
    nivel=0;
    mostrarPlanta();
  }).catch(soloDibujo);
  function soloDibujo(){
    tridimensional=false;
    modos[0].disabled=true;
    modos[0].title='La vista 3D requiere WebGL 2';
    mostrarPlanta();
  }
  canvas.addEventListener('webglcontextlost',soloDibujo);
  addEventListener('hashchange', desdeEnlace);

  function ampliar(activo) {
    papel.classList.toggle('ampliada', activo);
    zoom.textContent = activo ? 'Ajustar' : 'Ampliar';
    zoom.setAttribute('aria-pressed', activo);
    papel.scrollLeft = (papel.scrollWidth - papel.clientWidth) / 2;
    papel.scrollTop = 0;
  }
  function abrir(n) {
    pagina = (n + planos.length) % planos.length;
    const figura = planos[pagina], original = figura.querySelector('img');
    imagen.src = original.src;
    imagen.alt = original.alt;
    visor.querySelector('#nombre-plano').textContent = nombre + ' · ' + figura.querySelector('figcaption').textContent;
    visor.querySelector('#pagina').textContent = (pagina + 1) + ' / ' + planos.length;
    if (!visor.open) visor.showModal();
    ampliar(false);
    if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
      imagen.animate([{opacity:.25},{opacity:1}],{duration:250});
  }
  for (const enlace of document.querySelectorAll('.tipo a')) enlace.onclick = e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    abrir(planos.indexOf(enlace.closest('figure')));
  };
  imagen.onclick = zoom.onclick = () => ampliar(!papel.classList.contains('ampliada'));
  visor.querySelector('#anterior').onclick = () => abrir(pagina - 1);
  visor.querySelector('#siguiente').onclick = () => abrir(pagina + 1);
  visor.querySelector('#cerrar-plano').onclick = () => visor.close();
  visor.onclose = () => { if (plantaActual() !== pagina) { nivel = pagina + 1; mostrarPlanta(); } };
  visor.onkeydown = e => {
    if (papel.classList.contains('ampliada')) return;
    if (e.key === 'ArrowLeft') abrir(pagina - 1);
    if (e.key === 'ArrowRight') abrir(pagina + 1);
  };
})();
