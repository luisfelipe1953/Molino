import * as THREE from 'three';

export function crearCopa(texCopa) {
  const follaje = new THREE.PlaneGeometry(2, 2, 14, 14).rotateX(-Math.PI/2);
  const puntos = follaje.attributes.position;
  for (let i=0; i<puntos.count; i++) {
    const x=puntos.getX(i), z=puntos.getZ(i);
    const lobulos=.07*Math.sin(10*x+2*z)*Math.cos(8*z-3*x);
    puntos.setY(i, Math.sqrt(Math.max(0,1-(x*x+z*z)*1.2))*.88 + lobulos);
  }
  follaje.computeVertexNormals();
  const hojas = new THREE.MeshBasicMaterial({ map:texCopa, alphaTest:.45, alphaToCoverage:true, side:THREE.DoubleSide, toneMapped:false });
  return {geometria:follaje, material:hojas};
}

// Pequeños grupos de hojas a distintas alturas. Desde el costado se ve el
// volumen de la copa y desde arriba se conserva la textura del follaje local.
export function crearCopaJardin(textura) {
  const pos=[],uv=[],colores=[], indices=[];
  let semilla=5921;
  const azar=()=>((semilla=(Math.imul(1664525,semilla)+1013904223)>>>0)/4294967296);
  for(let i=0;i<155;i++) {
    const a=azar()*Math.PI*2, y=azar()*2-1;
    const r=Math.cbrt(azar())*(.86+.14*Math.cos(a*3+y*2));
    const lateral=r*Math.sqrt(1-y*y);
    const centro=new THREE.Vector3(lateral*Math.cos(a),.45+.57*y*r,lateral*Math.sin(a));
    const t=azar()*Math.PI*2, inclinacion=.20+azar()*1.18, ancho=.20+azar()*.15;
    const u=new THREE.Vector3(Math.cos(t),0,Math.sin(t)).multiplyScalar(ancho);
    const v=new THREE.Vector3(-Math.sin(t)*Math.cos(inclinacion),Math.sin(inclinacion),Math.cos(t)*Math.cos(inclinacion)).multiplyScalar(ancho*.87);
    const luz=.76+.20*centro.y+.11*azar();
    for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      pos.push(...centro.clone().addScaledVector(u,x).addScaledVector(v,z).toArray());
      colores.push(luz,luz*.99,luz*.87);
    }
    uv.push(0,0,1,0,1,1,0,1);
    const k=i*4;indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geometria=new THREE.BufferGeometry();
  for(const [nombre,lista,n] of [['position',pos,3],['uv',uv,2],['color',colores,3]]) {
    geometria.setAttribute(nombre,new THREE.Float32BufferAttribute(lista,n));
  }
  geometria.setIndex(indices);
  const material=new THREE.MeshBasicMaterial({map:textura,vertexColors:true,side:THREE.DoubleSide,
    alphaTest:.42,alphaToCoverage:true,toneMapped:false});
  return {geometria,material};
}

export function crearMata() {
  const pos=[],colores=[];
  for(let i=0;i<40;i++){
    const a=i*2.39996, r=.24+.74*((i*41)%53)/53, h=.48+(1-r)*.88;
    const x=Math.cos(a),z=Math.sin(a);
    const vertices=[[0,0,0],[x*.33-z*.052,h*.65,z*.33+x*.052],
      [x*.33+z*.052,h*.65,z*.33-x*.052],[x*r,h,z*r]];
    for(const k of [0,1,2,1,3,2]){
      pos.push(...vertices[k]);
      const l=k===0?.22:.48+.19*(i%4)/3+.12*(k===3);
      colores.push(l*.73,l,l*.43);
    }
  }
  const geometria=new THREE.BufferGeometry();geometria.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometria.setAttribute('color',new THREE.Float32BufferAttribute(colores,3));geometria.computeVertexNormals();
  return geometria;
}
