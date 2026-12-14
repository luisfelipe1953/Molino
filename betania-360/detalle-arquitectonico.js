import * as THREE from 'three';
import { solLocal } from './sol.js';

const { degToRad, radToDeg, smoothstep } = THREE.MathUtils;
const reloj = m => { const r = Math.round(m); return Math.floor(r/60)+':'+String(r%60).padStart(2,'0'); };
const VIENTOS = ['norte','noreste','este','sureste','sur','suroeste','oeste','noroeste'];
// Colores del estudio de día, al atardecer y de noche; el sol se calienta cuando está bajo.
const FONDO_DIA=new THREE.Color('#d8e2dc'), FONDO_DORADO=new THREE.Color('#f0cfae'), FONDO_NOCHE=new THREE.Color('#0e1a2b');
const SOL_ALTO=new THREE.Color('#ffeed7'), SOL_BAJO=new THREE.Color('#ffa75e');
const CIELO_DIA=new THREE.Color('#f3f7fb'), CIELO_NOCHE=new THREE.Color('#3a5185');

// La órbita usa las mallas del proyecto en un estudio separado. La cámara
// fotográfica conserva su posición y encuadre originales al cerrar el detalle.
export function crearInspector(renderer, entorno, pedirCuadro) {
  const dialogo=document.getElementById('detalle-modelo');
  const superficie=dialogo.querySelector('.orbita');
  const camara=new THREE.PerspectiveCamera(38,1,.08,500);
  const centro=new THREE.Vector3(), punteros=new Map();
  let escena, liberar, sol, cielo, suelo, base, azimut, elevacion, distancia, inicial;
  let actualizarSombras=false, nitidezPrevia=1;
  // Animación de entrada (cámara que baja desde lo alto) y cotas que aparecen al terminar.
  let intro, finIntro=0, cotas=null;
  const cajaCotas=dialogo.querySelector('.cotas'), resumen=dialogo.querySelector('.resumen-modelo');
  // Sol real del lote: hora del reloj en minutos, rumbo del eje frente→fondo y luces de la casa.
  let hora=600, rumbo=null, iluminar=null, reproducir=false, ultimo=0, ladoLuz=-1;
  const controlSol=dialogo.querySelector('.control-sol'), rango=controlSol.querySelector('input');
  const textoHora=controlSol.querySelector('output'), botonDia=controlSol.querySelector('button');
  const cortar=()=>{ if(intro){intro=null;finIntro=performance.now();} };
  const medida=n=>n.toLocaleString('es-CO',{minimumFractionDigits:1,maximumFractionDigits:1})+' m';
  function crearCotas({frente,fondo,alto,construido,antejardin,pisos}) {
    const mat=new THREE.LineBasicMaterial({color:'#1d5a49',transparent:true,opacity:0,fog:false,toneMapped:false});
    const puntos=[],etiquetas=[];
    function etiqueta(clase,html,p,detras=false) {
      const el=document.createElement('span');
      el.className=clase;el.innerHTML=html;
      cajaCotas.appendChild(el);etiquetas.push({el,p,detras});
    }
    function cota(a,b,t,nombre,valor) {
      puntos.push(a,b,a.clone().addScaledVector(t,-.4),a.clone().addScaledVector(t,.4),b.clone().addScaledVector(t,-.4),b.clone().addScaledVector(t,.4));
      etiqueta('cota','<small>'+nombre+'</small>'+valor,a.clone().lerp(b,.5));
    }
    const x=frente/2,z=fondo/2,y=.05;
    cota(new THREE.Vector3(-x,y,-z-1.1),new THREE.Vector3(x,y,-z-1.1),new THREE.Vector3(0,0,1),'Frente del lote',medida(frente));
    cota(new THREE.Vector3(-x-1.1,y,-z),new THREE.Vector3(-x-1.1,y,z),new THREE.Vector3(1,0,0),'Fondo del lote',medida(fondo));
    cota(new THREE.Vector3(x+.9,0,-z-.9),new THREE.Vector3(x+.9,alto,-z-.9),new THREE.Vector3(1,0,0),'Altura · '+pisos+(pisos>1?' pisos':' piso'),medida(alto));
    let orientacion='';
    if(rumbo!=null) {
      const r=degToRad(rumbo), d=Math.hypot(frente,fondo)/2+1.8;
      etiqueta('cota norte','N',new THREE.Vector3(Math.sin(r)*d,0,Math.cos(r)*d),true);
      orientacion='<span>Fachada hacia el '+VIENTOS[Math.round(((rumbo+180)%360+360)%360/45)%8]+'</span>';
    }
    const geo=new THREE.BufferGeometry().setFromPoints(puntos);
    geo.setIndex([...puntos.keys()]);
    const lineas=new THREE.LineSegments(geo,mat);lineas.renderOrder=10;
    resumen.innerHTML='<b>'+medida(frente)+' × '+medida(fondo)+'</b> · '+Math.round(frente*fondo)+' m² de lote'
      +'<span>Casa: '+medida(construido)+' de fondo · antejardín '+medida(antejardin)+'</span>'+orientacion
      +'<em>Medidas aproximadas del modelo 3D.</em>';
    resumen.hidden=false;
    return {lineas,mat,geo,etiquetas};
  }
  const lejos=new THREE.Vector3();
  function ubicarCotas(v) {
    cotas.mat.opacity=v;cajaCotas.style.opacity=v;resumen.style.opacity=v;
    camara.updateMatrixWorld();
    const alCentro=camara.position.lengthSq();
    for(const {el,p,detras} of cotas.etiquetas) {
      lejos.copy(p).project(camara);
      el.style.transform='translate('+((lejos.x+1)*innerWidth/2)+'px,'+((1-lejos.y)*innerHeight/2)+'px) translate(-50%,-50%)';
      // La N se esconde cuando queda detrás de la casa (más lejos que el centro del lote).
      el.hidden=lejos.z>1 || detras && p.distanceToSquared(camara.position)>alCentro;
    }
  }
  const haciaSol=new THREE.Vector3();
  function ambientar() {
    const radio=Math.max(inicial.ancho,inicial.fondo);
    haciaSol.fromArray(solLocal(hora,rumbo));
    const alto=radToDeg(Math.asin(haciaSol.y));
    const dia=smoothstep(alto,-6,6), dorado=1-smoothstep(alto,3,26), noche=1-smoothstep(alto,-5,4);
    if(alto>-1) {
      sol.position.copy(haciaSol).multiplyScalar(radio*2);
      sol.intensity=2.6*smoothstep(alto,-1,10);
      sol.color.lerpColors(SOL_ALTO,SOL_BAJO,dorado);
    } else {
      // De noche la misma luz hace de luna, alta y del lado de la cámara, para leer el volumen.
      sol.position.set(ladoLuz*.45,.8,-.4).normalize().multiplyScalar(radio*2);
      sol.intensity=.65*(1-smoothstep(alto,-8,-1));sol.color.set('#9fb3e8');
    }
    cielo.intensity=.42+.78*dia;cielo.color.lerpColors(CIELO_NOCHE,CIELO_DIA,dia);
    escena.environmentIntensity=.1+.46*dia;
    escena.background.lerpColors(FONDO_NOCHE,FONDO_DIA,dia).lerp(FONDO_DORADO,dorado*dia*.75);
    escena.fog.color.copy(escena.background);
    const oscuro=dia<.45;
    dialogo.classList.toggle('oscuro',oscuro);
    cotas?.mat.color.set(oscuro ? '#eef3ee' : '#1d5a49');
    iluminar?.(noche,dia);
    rango.value=hora;textoHora.value=reloj(hora);
    actualizarSombras=true;
  }
  // La hora y el lado de la cámara (signo de x) con más sol sobre lo que se ve: la fachada (−z)
  // y el costado del lado de la cámara. Una fachada al norte en diciembre no recibe sol directo.
  function mejorLuz() {
    let mejor={hora:600,lado:-1}, puntaje=0;
    for(let m=420;m<=1020;m+=15) for(const lado of [-1,1]) {
      const [x,y,z]=solLocal(m,rumbo), p=smoothstep(radToDeg(Math.asin(y)),12,38)*(Math.max(0,-z)+.6*Math.max(0,lado*x));
      if(p>puntaje){puntaje=p;mejor={hora:m,lado};}
    }
    return mejor;
  }
  function alternarDia(activo) {
    reproducir=activo;botonDia.textContent=activo ? '❚❚' : '▶';
    botonDia.setAttribute('aria-pressed',activo);
    botonDia.setAttribute('aria-label',activo ? 'Pausar el recorrido del sol' : 'Ver el recorrido del sol');
    if(activo){cortar();if(hora>=1165)hora=330;ultimo=performance.now();pedirCuadro();}
  }
  botonDia.onclick=()=>alternarDia(!reproducir);
  rango.addEventListener('input',()=>{alternarDia(false);cortar();hora=+rango.value;ambientar();pedirCuadro();});
  function ajustar() {
    camara.aspect=innerWidth/innerHeight;
    camara.updateProjectionMatrix();
  }
  function encuadre() {
    ajustar();
    const tangente=Math.tan(THREE.MathUtils.degToRad(camara.fov*.5));
    const { ancho, alto, fondo }=inicial;
    const angulo=azimut, altura=elevacion;
    const extensionX=Math.abs(Math.cos(angulo))*ancho+Math.abs(Math.sin(angulo))*fondo;
    const extensionZ=Math.abs(Math.sin(angulo))*ancho+Math.abs(Math.cos(angulo))*fondo;
    const extensionY=alto*Math.cos(altura)+extensionZ*Math.sin(altura);
    return Math.max(extensionY,extensionX/camara.aspect)*.58/tangente+extensionZ*.46;
  }
  function restablecer() {
    cortar();
    const vertical=innerWidth<innerHeight && inicial.fondo>inicial.ancho*1.75 && inicial.alto<5;
    azimut=vertical ? .14 : inicial.angulo;
    elevacion=vertical ? .91 : inicial.altura;
    distancia=encuadre();pedirCuadro();
  }
  function zoom(factor) {
    cortar();
    const referencia=encuadre();
    distancia=THREE.MathUtils.clamp(distancia*factor,referencia*.25,referencia*2.8);
    pedirCuadro();
  }
  function giro(dx,dy) {
    cortar();
    azimut-=dx*.006;
    elevacion=THREE.MathUtils.clamp(elevacion+dy*.006,.12,1.47);
    pedirCuadro();
  }
  function abrir({modelo,titulo,ancho,fondo,alto,angulo,altura,liberarModelo,cotas:medidas,rumbo:rumboLote,iluminar:luces}) {
    if(dialogo.open) return;
    rumbo=rumboLote ?? null;iluminar=luces || null;
    // Un solo modelo en pantalla: se dibuja a más resolución que la pantalla (supermuestreo),
    // con un tope de unos 6 millones de píxeles para que la animación siga fluida.
    nitidezPrevia=renderer.getPixelRatio();
    renderer.setPixelRatio(Math.max(nitidezPrevia,Math.min(2,Math.sqrt(6e6/(innerWidth*innerHeight)))));
    escena=new THREE.Scene();
    escena.background=new THREE.Color('#d8e2dc');
    escena.environment=entorno;escena.environmentIntensity=.62;
    const radio=Math.max(ancho,fondo);
    escena.fog=new THREE.Fog('#d8e2dc',radio*2.8,radio*6.5);
    cielo=new THREE.HemisphereLight(0xf3f7fb,0xc1ae97,1.32);
    escena.add(modelo,cielo);
    sol=new THREE.DirectionalLight(0xffeed7,2.2);
    sol.position.set(-radio*.74,radio*1.35,-radio*.80);
    // Con el sol real la luz llega de cualquier lado: la sombra cubre más terreno.
    const cubre=radio*(rumbo==null ? .8 : 1.3);
    const lado=renderer.capabilities.maxTextureSize>=8192 && Math.min(innerWidth,innerHeight)>700 ? 4096 : 2048;
    Object.assign(sol.shadow.camera,{left:-cubre,right:cubre,top:cubre,bottom:-cubre,near:.5,far:radio*4});
    sol.shadow.camera.updateProjectionMatrix();sol.castShadow=true;
    sol.shadow.mapSize.set(lado,lado);sol.shadow.normalBias=.017;sol.shadow.bias=-.00016;
    escena.add(sol,sol.target);
    base=new THREE.Mesh(new THREE.BoxGeometry(ancho+.16,.34,fondo+.16),
      new THREE.MeshStandardMaterial({color:'#b6b2a3',roughness:.96}));
    base.position.y=-.18;base.castShadow=base.receiveShadow=true;escena.add(base);
    suelo=new THREE.Mesh(new THREE.PlaneGeometry(radio*24,radio*24),
      new THREE.MeshStandardMaterial({color:'#d2cfc4',roughness:1}));
    suelo.rotation.x=-Math.PI/2;suelo.position.y=-.359;suelo.receiveShadow=true;escena.add(suelo);
    const luz=rumbo==null ? null : mejorLuz();
    if(luz) {angulo=Math.abs(angulo)*luz.lado;ladoLuz=luz.lado;}
    inicial={ancho,fondo,alto,angulo,altura};centro.set(0,alto*.40,0);
    liberar=liberarModelo;actualizarSombras=true;
    dialogo.querySelector('h2').textContent=titulo;
    controlSol.hidden=rumbo==null;
    dialogo.showModal();superficie.focus({preventScroll:true});restablecer();
    if(medidas) {cotas=crearCotas(medidas);escena.add(cotas.lineas);}
    const llegada=[azimut,elevacion,distancia];
    if(matchMedia('(prefers-reduced-motion: reduce)').matches) finIntro=performance.now()-800;
    else {
      intro={t0:performance.now(),dur:3000,d:[azimut+2.2,1.25,distancia*2.4],h:llegada};
      [azimut,elevacion,distancia]=intro.d;
    }
    if(luz) {
      // Amanece mientras la cámara llega; se detiene en la hora con mejor luz.
      if(intro) intro.horas=[345,luz.hora];
      hora=intro ? 345 : luz.hora;ambientar();
    }
    pedirCuadro();
  }
  function cerrar() { if(dialogo.open) dialogo.close(); }
  dialogo.addEventListener('close',()=>{
    punteros.clear(); liberar?.(); liberar=null;
    alternarDia(false);iluminar?.(0,1);iluminar=null;dialogo.classList.remove('oscuro');
    renderer.setPixelRatio(nitidezPrevia);
    sol.shadow.dispose();
    for(const m of [suelo,base]) {m.geometry.dispose();m.material.dispose();}
    if(cotas){cotas.geo.dispose();cotas.mat.dispose();cotas=null;}
    cajaCotas.replaceChildren();resumen.hidden=true;intro=null;
    escena.clear();escena=null;
    renderer.shadowMap.needsUpdate=true;pedirCuadro();
  });
  const btn=accion=>dialogo.querySelector('[data-accion="'+accion+'"]');
  btn('salir').onclick=cerrar;btn('inicio').onclick=restablecer;
  btn('acercar').onclick=()=>zoom(.81);btn('alejar').onclick=()=>zoom(1/.81);
  superficie.addEventListener('pointerdown',e=>{
    superficie.setPointerCapture(e.pointerId);punteros.set(e.pointerId,[e.clientX,e.clientY]);
  });
  const separacion=()=>{const [a,b]=punteros.values();return Math.hypot(a[0]-b[0],a[1]-b[1]);};
  superficie.addEventListener('pointermove',e=>{
    const previo=punteros.get(e.pointerId);if(!previo)return;
    const anterior=punteros.size===2 ? separacion() : 0;
    punteros.set(e.pointerId,[e.clientX,e.clientY]);
    if(punteros.size===1) giro(e.clientX-previo[0],e.clientY-previo[1]);
    else if(anterior>0) zoom(anterior/Math.max(1,separacion()));
  });
  superficie.addEventListener('lostpointercapture',e=>punteros.delete(e.pointerId));
  superficie.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(THREE.MathUtils.clamp(e.deltaY,-240,240)*.0016));},{passive:false});
  superficie.addEventListener('keydown',e=>{
    const paso={ArrowRight:[30,0],ArrowLeft:[-30,0],ArrowUp:[0,16],ArrowDown:[0,-16]}[e.key];
    if(paso){e.preventDefault();giro(...paso);}
    else if(e.key==='+' || e.key==='=')zoom(.83);
    else if(e.key==='-')zoom(1/.83);
  });
  return {
    abrir,
    dibujar() {
      if(!dialogo.open || !escena)return false;
      ajustar();
      const ahora=performance.now();
      if(intro) {
        const p=Math.min(1,(ahora-intro.t0)/intro.dur), e=p<.5 ? 4*p*p*p : 1-Math.pow(-2*p+2,3)/2;
        [azimut,elevacion,distancia]=intro.d.map((v,i)=>v+(intro.h[i]-v)*e);
        if(intro.horas){hora=intro.horas[0]+(intro.horas[1]-intro.horas[0])*e;ambientar();}
        if(p<1) pedirCuadro(); else {intro=null;finIntro=ahora;}
      }
      if(reproducir) {
        // Unas 14 horas de sol en 10 segundos.
        hora=Math.min(1170,hora+(ahora-ultimo)*.084);ultimo=ahora;ambientar();
        if(hora>=1170) alternarDia(false); else pedirCuadro();
      }
      const horizontal=distancia*Math.cos(elevacion);
      camara.position.set(centro.x+horizontal*Math.sin(azimut),centro.y+distancia*Math.sin(elevacion),centro.z-horizontal*Math.cos(azimut));
      camara.lookAt(centro);
      const radio=Math.max(inicial.ancho,inicial.fondo);
      escena.fog.near=distancia+radio*1.2;escena.fog.far=distancia+radio*6;
      if(actualizarSombras){renderer.shadowMap.needsUpdate=true;actualizarSombras=false;}
      renderer.render(escena,camara);
      if(cotas) {
        const v=intro ? 0 : Math.min(1,(ahora-finIntro)/700);
        ubicarCotas(v);if(v<1) pedirCuadro();
      }
      return true;
    }
  };
}
