import * as THREE from 'three';

const ANCHO = 17.2, LARGO = 33.5;
const FIN_FUTBOL = 13.55, FIN_BASQUET = 11.95, ARO = 10.66;

// El pavimento y los soportes comparten coordenadas en metros.
function pavimento() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 2048;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width/ANCHO,0,0,canvas.height/LARGO,canvas.width/2,canvas.height/2);
  const zona = (color,x,z,w,d) => { ctx.fillStyle=color; ctx.fillRect(x,z,w,d); };
  function linea(puntos) {
    ctx.beginPath(); ctx.moveTo(...puntos[0]);
    for (const p of puntos.slice(1)) ctx.lineTo(...p);
    ctx.stroke();
  }
  function arco(x,z,r,inicio,fin) {
    ctx.beginPath(); ctx.arc(x,z,r,inicio,fin); ctx.stroke();
  }
  zona('#b7ac96',-ANCHO/2,-LARGO/2,ANCHO,LARGO);
  zona('#a56349',-7.67,-14.42,15.34,28.84);
  zona('#477d79',-6.94,-FIN_FUTBOL,13.88,2*FIN_FUTBOL);
  ctx.strokeStyle='#f4eedc'; ctx.lineWidth=.085;
  ctx.strokeRect(-6.40,-FIN_BASQUET,12.80,2*FIN_BASQUET);
  for (const sentido of [-1,1]) {
    ctx.save(); ctx.scale(1,sentido);
    zona('#b57656',-1.88,6.94,3.76,FIN_BASQUET-6.94);
    ctx.strokeRect(-1.88,6.94,3.76,FIN_BASQUET-6.94);
    arco(0,6.94,1.88,Math.PI,2*Math.PI);
    ctx.setLineDash([.23,.16]); arco(0,6.94,1.88,0,Math.PI); ctx.setLineDash([]);
    const r=5.48, dx=5.25, dz=Math.sqrt(r*r-dx*dx), a=Math.atan2(dz,dx);
    arco(0,ARO,r,Math.PI+a,2*Math.PI-a);
    for (const x of [-dx,dx]) linea([[x,ARO-dz],[x,FIN_BASQUET]]);
    ctx.restore();
  }
  linea([[-6.40,0],[6.40,0]]); arco(0,0,1.65,0,Math.PI*2);
  ctx.strokeStyle='#e1c276'; ctx.lineWidth=.065;
  ctx.strokeRect(-6.94,-FIN_FUTBOL,13.88,2*FIN_FUTBOL);
  for (const s of [-1,1]) {
    ctx.save();ctx.scale(1,s);
    arco(-1.5,FIN_FUTBOL,3.7,Math.PI,1.5*Math.PI);
    linea([[-1.5,FIN_FUTBOL-3.7],[1.5,FIN_FUTBOL-3.7]]);
    arco(1.5,FIN_FUTBOL,3.7,1.5*Math.PI,2*Math.PI);
    ctx.restore();
  }
  // Grano fino del acabado acrílico; la semilla conserva el aspecto entre visitas.
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  let semilla=2731;
  for (let i=0;i<pixels.data.length;i+=4) {
    semilla=(Math.imul(1664525,semilla)+1013904223)>>>0;
    const n=(semilla/4294967296-.5)*10;
    for(let j=0;j<3;j++) pixels.data[i+j]+=n;
  }
  ctx.putImageData(pixels,0,0);
  const tex=new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  return tex;
}

export function construirCancha() {
  const grupo = new THREE.Group(); grupo.name = 'Cancha múltiple';
  const caja = new THREE.BoxGeometry(1,1,1), tubo = new THREE.CylinderGeometry(1,1,1,10);
  const opaco = new THREE.MeshStandardMaterial({roughness:.72});
  const arriba = new THREE.Vector3(0,1,0), neutro = new THREE.Quaternion();
  const cajas=[], tubos=[], hilos=[];
  const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
  function bloque(x,y,z,w,h,d,color) {
    cajas.push([new THREE.Matrix4().compose(vec(x,y,z),neutro,vec(w,h,d)),color]);
  }
  function barra(inicio,fin,radio,color) {
    const a=vec(...inicio), b=vec(...fin), delta=b.clone().sub(a);
    const escala=vec(radio,delta.length(),radio);
    const q=new THREE.Quaternion().setFromUnitVectors(arriba,delta.normalize());
    tubos.push([new THREE.Matrix4().compose(a.lerp(b,.5),q,escala),color]);
  }
  function hilo(a,b) { hilos.push(...a,...b); }
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO,LARGO).rotateX(-Math.PI/2),
    new THREE.MeshStandardMaterial({map:pavimento(),roughness:.94}));
  piso.name='Pista deportiva';piso.receiveShadow=true; piso.position.y=.015;grupo.add(piso);
  bloque(0,-.085,0,ANCHO,.17,LARGO,'#aaa391');

  for (const s of [-1,1]) {
    const z=FIN_FUTBOL*s, fondo=z+s*.94;
    // Una portería de tres metros con dos escuadras y red hasta el suelo.
    for(const x of [-1.5,1.5]) {
      barra([x,.03,z],[x,2.04,z],.05,'#efeee2');
      barra([x,2.04,z],[x,1.83,fondo],.035,'#d2d4ca');
      barra([x,1.83,fondo],[x,.05,fondo],.035,'#c5c6b8');
      barra([x,.05,fondo],[x,.05,z],.035,'#c5c6b8');
      for(let i=1;i<=8;i++) hilo([x,2*i/9,z],[x,1.83*i/9,fondo]);
      for(let j=1;j<5;j++) hilo([x,0,z+s*.94*j/5],[x,2.04-.21*j/5,z+s*.94*j/5]);
    }
    barra([-1.5,2.04,z],[1.5,2.04,z],.05,'#efeee2');
    barra([-1.5,1.83,fondo],[1.5,1.83,fondo],.035,'#bfc3bc');
    for(let i=0;i<=16;i++){
      const x=-1.5+3*i/16; hilo([x,2.03,z],[x,1.83,fondo]);hilo([x,1.83,fondo],[x,.06,fondo]);
    }
    for(let i=1;i<10;i++) hilo([-1.5,1.83*i/10,fondo],[1.5,1.83*i/10,fondo]);
    // El brazo salva la portería. La cara del tablero mira hacia la pista.
    const poste=s*14.86, tablero=s*(ARO+.40), aro=s*ARO;
    bloque(0,1.96,poste,.19,3.92,.19,'#55655e');
    barra([0,3.84,poste],[0,3.84,tablero],.093,'#677871');
    barra([0,2.54,poste],[0,3.8,poste-2.05*s],.062,'#738278');
    bloque(0,3.52,tablero,1.80,1.05,.09,'#e0e4df');
    const frente=tablero-.052*s;
    for(const x of [-.29,.29]) bloque(x,3.41,frente,.041,.43,.012,'#8d513e');
    for(const y of [3.20,3.62]) bloque(0,y,frente,.61,.041,.012,'#8d513e');
    bloque(0,3.05,(aro+tablero)/2,.115,.07,.41,'#b55432');
    const anillo=new THREE.Mesh(new THREE.TorusGeometry(.235,.024,8,32),new THREE.MeshStandardMaterial({color:'#bd5234',roughness:.53}));
    anillo.rotation.x=Math.PI/2;anillo.position.set(0,3.05,aro);grupo.add(anillo);
    for(let i=0;i<14;i++){
      const a=i*Math.PI/7,b=(i+1)*Math.PI/7;
      const top=[.232*Math.cos(a),3.04,aro+.232*Math.sin(a)];
      for (const t of [a,b]) hilo(top,[.145*Math.cos(t),2.66,aro+.145*Math.sin(t)]);
    }
    // Gradas por módulos, con pasillo central detrás de la estructura de juego.
    for(const x of [-4.65,4.65]){
      for(let n=0;n<3;n++){
        const zg=s*(15.12+.55*n),h=.24+.28*n;
        bloque(x,h/2,zg,5.40,h,.57,'#b9b5a8');
        bloque(x,h+.036,zg,5.38,.072,.43,'#a88663');
      }
    }
  }
  // Canaletas longitudinales entre el acabado deportivo y la plaza.
  for (const x of [-7.95,7.95]) bloque(x,.024,0,.095,.022,28.8,'#827e72');
  for(const [lista,geo,nombre] of [[cajas,caja,'Gradas y tableros'],[tubos,tubo,'Estructuras deportivas']]){
    const m=new THREE.InstancedMesh(geo,opaco,lista.length);
    lista.forEach(([mat,color],i)=>{m.setMatrixAt(i,mat);m.setColorAt(i,new THREE.Color(color));});
    m.name=nombre;m.castShadow=m.receiveShadow=true;grupo.add(m);
  }
  const redGeo=new THREE.BufferGeometry();redGeo.setAttribute('position',new THREE.Float32BufferAttribute(hilos,3));
  const redes=new THREE.LineSegments(redGeo,new THREE.LineBasicMaterial({color:'#efecde',transparent:true,opacity:.52,depthWrite:false}));
  redes.name='Redes de porterías y cestas';grupo.add(redes);
  grupo.userData.medidas={ancho:ANCHO,fondo:LARGO,alto:4};
  return grupo;
}
