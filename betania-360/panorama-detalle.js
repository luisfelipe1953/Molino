import * as THREE from 'three';

// Una tesela cubre 45° por lado de la fotografía DJI de 12.000 × 6.000.
// Las coordenadas angulares del fragmento son las mismas que las de la esfera base.
const COLS = 8, FILAS = 4, PASO = Math.PI / 4;
function parche(col, fila, textura) {
  const vertices = [], indices = [];
  const centro = -Math.PI + (col + .5) * PASO;
  const pasos = 12;
  for (let j = 0; j <= pasos; j++) {
    const lat = Math.PI / 2 - (fila + j / pasos) * PASO;
    for (let i = 0; i <= pasos; i++) {
      const lon = centro + (i / pasos - .5) * PASO;
      vertices.push(4920*Math.cos(lat)*Math.cos(lon), 4920*Math.sin(lat), 4920*Math.cos(lat)*Math.sin(lon));
      if (i < pasos && j < pasos) {
        const a = j*(pasos+1)+i;
        indices.push(a, a+1, a+pasos+1, a+1, a+pasos+2, a+pasos+1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
    uniforms: { mapa: {value:textura}, eje: {value:new THREE.Vector2(Math.cos(centro),Math.sin(centro))}, fila:{value:fila} },
    vertexShader: `varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `varying vec3 dir; uniform sampler2D mapa; uniform vec2 eje; uniform float fila;
      void main(){
        vec3 d=normalize(dir);
        float u=0.5+atan(d.z*eje.x-d.x*eje.y,d.x*eje.x+d.z*eje.y)/0.7853981634;
        float v=1.0+fila-acos(clamp(d.y,-1.0,1.0))/0.7853981634;
        gl_FragColor=texture2D(mapa,(vec2(u,v)*1500.0+4.0)/1508.0);
      }`
  });
  const mesh = new THREE.Mesh(geo,material);
  mesh.renderOrder=-1;
  return mesh;
}

export function prepararDetalle(scene, renderer, pedirCuadro) {
  const capa = new THREE.Group();
  capa.name = 'Detalle fotográfico DJI';
  scene.add(capa);
  const cache = new Map(), enCurso = new Set(), fallidas = new Set();
  const cargador = new THREE.TextureLoader(), dir = new THREE.Vector3();
  const limite = matchMedia('(max-width:700px)').matches ? 4 : 8;
  let deseadas = new Set();
  function cargar() {
    for (const clave of deseadas) {
      if (enCurso.size >= 2) break;
      if (cache.has(clave) || enCurso.has(clave) || fallidas.has(clave)) continue;
      enCurso.add(clave);
      cargador.load('img/detalle/' + clave + '.jpg', textura => {
        enCurso.delete(clave);
        if (deseadas.has(clave)) {
          if (cache.size >= limite) {
            const antigua = [...cache.keys()].find(k => !deseadas.has(k));
            if (antigua !== undefined) {
              const mesh = cache.get(antigua);
              mesh.removeFromParent(); mesh.material.uniforms.mapa.value.dispose();
              mesh.material.dispose(); mesh.geometry.dispose(); cache.delete(antigua);
            }
          }
          textura.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
          const [fila,col] = clave.split('-').map(Number);
          const mesh = parche(col,fila,textura);
          capa.add(mesh); cache.set(clave,mesh);
          pedirCuadro();
        } else textura.dispose();
        cargar();
      }, undefined, () => { enCurso.delete(clave); fallidas.add(clave); cargar(); });
    }
  }
  // Muestreo desde el centro hacia los bordes, incluido el desplazamiento del panel.
  const muestras = [];
  for (const y of [-1,-.5,0,.5,1]) for (const x of [-1,-.66,-.33,0,.33,.66,1]) muestras.push([x,y]);
  muestras.sort((a,b) => Math.hypot(...a)-Math.hypot(...b));
  return camera => {
    capa.visible = camera.fov <= 58;
    deseadas = new Set();
    if (!capa.visible) return;
    for (const [x,y] of muestras) {
      dir.set(x,y,.5).unproject(camera).sub(camera.position).normalize();
      const col = Math.floor((Math.atan2(dir.z,dir.x)/(2*Math.PI)+.5)*COLS)%COLS;
      const fila = Math.min(FILAS-1, Math.floor(Math.acos(THREE.MathUtils.clamp(dir.y,-1,1))/PASO));
      deseadas.add(fila+'-'+col);
      if (deseadas.size === limite) break;
    }
    for (const [clave,mesh] of cache) mesh.visible = deseadas.has(clave);
    cargar();
  };
}
