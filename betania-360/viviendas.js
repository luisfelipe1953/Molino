import * as THREE from 'three';
import { crearCopaJardin, crearMata } from './vegetacion.js';

// La textura se repite por metro según la escala de cada pieza, así el grano no se estira.
// En una caja se toman los dos ejes de cada cara; en una tapa, el ancho y el fondo.
function porMetro(material, metro, caja) {
  material.customProgramCacheKey = () => 'porMetro' + metro + caja;
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 escalaPieza = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        ${caja ? 'vec3 cara = abs(normal); vMapUv = uv*(cara.x > .5 ? escalaPieza.zy : cara.y > .5 ? escalaPieza.xz : escalaPieza.xy)' : 'vMapUv *= escalaPieza.xz'}/${metro.toFixed(2)};
        #ifdef USE_BUMPMAP
          vBumpMapUv = vMapUv;
        #endif
      #endif`);
  };
  return material;
}

// Luz de un aplique sobre el muro: un haz hacia arriba y otro hacia abajo, con el foco al centro.
function texturaAplique() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d'), img = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    const dx = (x + .5) / 64 - .5, dy = Math.abs((y + .5) / 128 - .5);
    const haz = Math.exp(-((dx / (.03 + .5 * dy)) ** 2)) * Math.exp(-dy * 1.6) * (1 - dy * 2);
    const v = Math.min(1, haz + 1.6 * Math.exp(-(dx * dx + dy * dy) / .0012)) * 255, i = (y * 64 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Cada pieza se coloca en metros desde el centro del frente del predio.
// Una tanda por material permite dibujar el conjunto con pocas llamadas a la GPU.
export function construirViviendas(lotes, config, texturas) {
  const {techo:texturaTecho, copa:texturaCopa, pasto:texturaPasto, ventanal, puerta, vidrioPatio, estuco, adoquin}=texturas;
  const grupo = new THREE.Group();
  grupo.name = 'Viviendas y locales ilustrativos';
  const cubo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const tapa = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const grupos = [];
  const detalles = new Map();
  const huellas = [], indicesLote = [];
  function tanda(nombre, geometria, material, proyecta = true) {
    const tanda = { nombre, geometria, material, proyecta, matrices: [], colores: [] };
    grupos.push(tanda);
    return tanda;
  }
  const opaco = new THREE.MeshStandardMaterial({ roughness: .89 });
  const obra = tanda('Estuco y carpintería', cubo, porMetro(new THREE.MeshStandardMaterial({
    map:estuco, roughness:.9, bumpMap:estuco, bumpScale:.0011
  }), 1, true));
  const sueloExterior = porMetro(new THREE.MeshStandardMaterial({map:adoquin,roughness:.92}), 1.45, false);
  const pavers=tanda('Adoquinado de acceso y patio',tapa,sueloExterior,false);
  const matas=tanda('Jardineras de fachada',crearMata(),new THREE.MeshStandardMaterial({
    vertexColors:true,side:THREE.DoubleSide,roughness:.9
  }));
  const balcon = tanda('Marcos y barandas', cubo, new THREE.MeshStandardMaterial({ roughness: .48, metalness: .25 }));
  const cristal = tanda('Ventanas', cubo, new THREE.MeshStandardMaterial({ roughness: .16, metalness: .5, envMapIntensity: 1.35,
    emissive:'#ffd9a0', emissiveIntensity:0 }));
  const cubierta = tanda('Membrana de cubierta', tapa, new THREE.MeshStandardMaterial({ map: texturaTecho, roughness: .96 }), false);
  const fachada = new THREE.PlaneGeometry(1,1).rotateY(Math.PI);
  const ventanas = tanda('Ventanas del render de Betania', fachada, new THREE.MeshStandardMaterial({
    map:ventanal, roughness:.15, metalness:.10, envMapIntensity:.85,
    emissiveMap:ventanal, emissive:'#ffc98c', emissiveIntensity:0,
  }), false);
  const correderas=tanda('Correderas del balcón',fachada,new THREE.MeshStandardMaterial({
    map:vidrioPatio,roughness:.15,metalness:.1,envMapIntensity:.95,
    emissiveMap:vidrioPatio,emissive:'#ffc98c',emissiveIntensity:0
  }),false);
  const ventanaTrasera = tanda('Carpintería del patio', new THREE.PlaneGeometry(1,1), ventanas.material, false);
  const cristalBaranda = tanda('Paños de balcón', cubo, new THREE.MeshStandardMaterial({
    color:'#bddad6', roughness:.2, metalness:.08, transparent:true, opacity:.28, depthWrite:false
  }), false);
  // Solo se ven de noche en el estudio 3D; en la vista del dron quedan apagadas.
  const apliques = tanda('Luz de los apliques', fachada, new THREE.MeshBasicMaterial({
    map:texturaAplique(), color:'#ffc27a', transparent:true, blending:THREE.AdditiveBlending,
    depthWrite:false, toneMapped:false, visible:false, opacity:0,
  }), false);
  const puertas = tanda('Puertas de madera', fachada, new THREE.MeshStandardMaterial({map:puerta,roughness:.78}),false);
  const hojas = crearCopaJardin(texturaCopa);
  const copas = tanda('Arbolado de los patios', hojas.geometria, hojas.material);
  const tallos = tanda('Troncos', new THREE.CylinderGeometry(.38,.52,1,6).translate(0,.5,0), opaco);
  const cesped = tanda('Césped de los predios', tapa, new THREE.MeshStandardMaterial({map:texturaPasto,roughness:1}),false);
  const terreno = tanda('Jardines y accesos', cubo, opaco, false);
  const base = new THREE.Vector3(), ejeX = new THREE.Vector3(), ejeZ = new THREE.Vector3();
  const arriba = new THREE.Vector3(0, 1, 0), giro = new THREE.Quaternion(), orientacion = new THREE.Matrix4();
  const pos = new THREE.Vector3(), escala = new THREE.Vector3();
  function pieza(tanda, x, y, z, w, h, d, color) {
    pos.copy(base).addScaledVector(ejeX, x).addScaledVector(ejeZ, z);
    pos.y += y;
    tanda.matrices.push(new THREE.Matrix4().compose(pos, giro, escala.set(w, h, d)));
    tanda.colores.push(color);
  }
  function arbol(x, z, radio, altura, tono) {
    pieza(tallos,x,.19,z,.22,altura*.66,.22,'#685d48');
    pieza(copas,x,altura*.56,z,radio,altura*.50,radio*1.14,tono);
  }
  const tonos = ['#dbd1c1', '#e9e2d7', '#d7d2c8', '#e0d8cc'];
  const porticos = ['#a99f91', '#b3a695', '#bab4a9', '#a79d91'];
  for (const [indice, lote] of lotes.entries()) {
    if (lote.e !== 'vendido') continue;
    const inicio = grupos.map(t => t.matrices.length);
    const [a, b, c, d] = lote.c.map(p => new THREE.Vector3(...p));
    const [izq, der, fondo] = lote.fr === 'N' ? [a, b, d] : [d, c, a];
    base.copy(izq).lerp(der, .5);
    ejeZ.subVectors(fondo, izq).setY(0).normalize();
    ejeX.crossVectors(arriba, ejeZ).normalize();
    giro.setFromRotationMatrix(orientacion.makeBasis(ejeX, arriba, ejeZ));
    const w = izq.distanceTo(der) * .94, prof = izq.distanceTo(fondo);
    const local = lote.t === 'local';
    const h = local ? config.ALTURA_LOCAL_M || 4.5 : config.ALTURA_CASA_M || 6.4;
    const variante = (lote.l + lote.m * 3) % tonos.length;
    const lado = lote.l % 2 ? 1 : -1;
    const patio = local ? 1.1 : Math.min(3.7, prof * .23);
    const fondoCasa = Math.min(prof - patio - 1, prof * (local ? .75 : .61 + variante*.015));
    const centro = patio + fondoCasa / 2;
    const esquinas = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z]) =>
      base.clone().addScaledVector(ejeX,x*w/2).addScaledVector(ejeZ,centro+z*fondoCasa/2));
    const puntos = [...esquinas, ...esquinas.map(v => v.clone().addScaledVector(arriba,h+.4))];
    const caras = [4,5,6,4,6,7];
    for (let j=0; j<4; j++) {
      const k=(j+1)%4;
      caras.push(j,k,k+4,j,k+4,j+4);
    }
    for (const punto of caras) huellas.push(...puntos[punto].toArray());
    indicesLote.push(indice);
    pieza(cesped, 0, .18, prof / 2, w*1.02, 1, prof*.98, ['#c5c99a','#cad6aa','#ddd9af','#c5d2ad'][variante]);
    if (!local && lote.l % 3 !== 0) {
      arbol(lado*w*.42, patio*.50 + .3, .85+variante*.12, 2.5+variante*.26, '#e6eedb');
    }
    if (!local && (lote.l+lote.m)%3 !== 1) {
      arbol(-lado*w*.27, prof-1.1, 1.29+variante*.18, 3.25+variante*.32, '#e8efd4');
    }
    pieza(terreno, 0, .19, .45, w * 1.045, .08, .89, '#b5afa3');
    pieza(terreno, -lado*w*.21, .19, patio/2, w*.48, .075, patio, '#a9a49a');
    pieza(terreno, lado*w*.34, .19, (patio+.99)/2, .93, .08, patio+.99, '#beb5a6');
    const retiro = local ? .15 : 1.05;
    const frente = patio + retiro;
    const pisoAlto = h*.5 + .21, techoY = h+.23, fin = patio + fondoCasa;
    const anchoBahia = w*.40, anchoSala = w-anchoBahia;
    const xBahia = -lado*anchoSala/2, xSala = lado*anchoBahia/2;
    const profundidadBalcon = Math.min(2.05, fondoCasa*.24);
    const balconAbierto = variante % 2 === 0;
    pieza(pavers,0,.278,.45,w*1.045,1,.89,'#ece7d9');
    pieza(pavers,-lado*w*.21,.271,patio/2+.43,w*.48,1,Math.max(.1,patio-.86),'#e7e1d5');
    if (local) {
      pieza(obra,0,.21,centro+retiro/2,w,h,fondoCasa-retiro,tonos[variante]);
      pieza(cristal,0,.35,frente-.07,w*.89,h*.65,.15,'#768286');
      for (const x of [-.23,0,.23]) pieza(balcon,x*w,.33,frente-.155,.075,h*.66,.045,'#464c49');
      pieza(obra,0,h*.73,patio-.19,w,.24,.70,porticos[variante]);
    } else {
      const garaje = Math.min(4.45, fondoCasa*.52);
      // Dos cuerpos dejan una bahía real bajo la planta alta y un balcón frente a los dormitorios.
      pieza(obra,xSala,.21,(frente+fin)/2,anchoSala,h*.5,fin-frente,tonos[variante]);
      pieza(obra,xBahia,.21,(patio+garaje+fin)/2,anchoBahia,h*.5,fin-patio-garaje,tonos[variante]);
      pieza(obra,0,pisoAlto-.19,centro,w,.22,fondoCasa,'#d4c8b9');
      pieza(obra,xSala,pisoAlto,centro,anchoSala,h*.5-.02,fondoCasa,tonos[variante]);
      pieza(obra,xBahia,pisoAlto,centro+profundidadBalcon/2,anchoBahia,h*.5-.02,fondoCasa-profundidadBalcon,tonos[variante]);
      pieza(obra,-lado*(w/2-.11),.21,patio+.20,.20,pisoAlto-.2,.32,porticos[variante]);
      pieza(terreno,xBahia,.20,patio+garaje/2,anchoBahia-.10,.10,garaje,'#a8a399');
      pieza(pavers,lado*w*.34,.278,(frente+.89)/2,.93,1,frente-.89,'#efeadf');
      pieza(pavers,xBahia,.306,patio+garaje/2,anchoBahia-.10,1,garaje,'#d6d2c8');
      pieza(terreno,lado*w*.34,.26,frente-.28,1.13,.10,.58,'#c5bbae');
      pieza(obra,lado*w*.34,.30,frente-.015,1.05,2.26,.085,'#68594a');
      pieza(puertas,lado*(w*.34),1.43,frente-.066,.97,2.14,1,'#fff8eb');
      pieza(ventanas,lado*w*.075,1.43,frente-.041,w*.20,1.91,1,'#efebe2');
      pieza(ventanas,xSala,pisoAlto+1.52,patio-.041,anchoSala*.79,1.57,1,'#fffaf2');
      pieza(correderas,xBahia,pisoAlto+1.31,patio+profundidadBalcon-.05,anchoBahia*.88,2.34,1,'#eeeae0');
      for (const x of [.218,.462]) {
        pieza(balcon,lado*w*x,1.78,frente-.10,.105,.22,.10,'#534f45');
        pieza(obra,lado*w*x,1.84,frente-.155,.074,.07,.025,'#dfcaa8');
        pieza(apliques,lado*w*x,1.9,frente-.006,.6,2.6,1,'#ffffff'); // sobre el muro: el cuerpo tapa el foco
      }
      const jardinX=lado*w*.075;
      pieza(terreno,jardinX,.18,frente-.48,anchoSala*.57,.18,.55,'#877968');
      for(let j=0;j<4;j++){
        pieza(matas,jardinX+(j-1.5)*anchoSala*.135,.35,frente-.49,.32,.48+j%2*.09,.32,'#e3e9bd');
      }
      // Baldosas y baranda en L. El vidrio deja ver las correderas situadas al fondo.
      pieza(terreno,xBahia,pisoAlto+.037,patio+profundidadBalcon/2,anchoBahia-.10,.05,profundidadBalcon,'#c3b5a1');
      const macetaX=xBahia-lado*(anchoBahia/2-.39);
      pieza(obra,macetaX,pisoAlto+.09,patio+profundidadBalcon-.36,.46,.38,.45,'#ac8b6d');
      pieza(matas,macetaX,pisoAlto+.47,patio+profundidadBalcon-.36,.44,.72,.46,'#dbe5b7');
      const zBaranda=patio+.10, xExterior=-lado*(w-.16)/2;
      pieza(cristalBaranda,xBahia,pisoAlto+.15,zBaranda,anchoBahia-.14,.91,.022,'#f4fffc');
      pieza(cristalBaranda,xExterior,pisoAlto+.15,patio+profundidadBalcon/2,.022,.91,profundidadBalcon-.16,'#f4fffc');
      for (const x of [xExterior,xBahia,xBahia+lado*(anchoBahia/2-.08)]) {
        pieza(balcon,x,pisoAlto+.08,zBaranda,.043,1.04,.045,'#434947');
      }
      pieza(balcon,xBahia,pisoAlto+1.10,zBaranda,anchoBahia-.08,.055,.065,'#444b47');
      pieza(balcon,xExterior,pisoAlto+1.10,patio+profundidadBalcon/2,.065,.055,profundidadBalcon-.12,'#444b47');
      // El marco de estuco vuela delante del ventanal, proyectando sombra sobre el vidrio.
      pieza(obra,xSala,pisoAlto+.61,patio-.10,anchoSala,.16,.43,porticos[variante]);
      pieza(obra,lado*(w-.19)/2,pisoAlto+.60,patio-.08,.19,h*.5-.35,.43,porticos[variante]);
      pieza(obra,xSala,h-.05,patio-.10,anchoSala,.30,.43,porticos[variante]);
      // Los paños del fondo abren sobre el patio de cada lote.
      for (const x of [-w*.23,w*.23]) {
        pieza(ventanaTrasera,x,pisoAlto+1.40,fin+.036,w*.30,1.33,1,'#e9e6dc');
        pieza(obra,x,pisoAlto+.70,fin+.075,w*.32,.09,.25,'#b8afa3');
      }
      pieza(ventanaTrasera,xSala,1.39,fin+.035,anchoSala*.68,2.18,1,'#f6f0e6');
      const fondoPatio=prof-fin;
      pieza(terreno,xSala,.20,fin+fondoPatio*.26,anchoSala,.09,fondoPatio*.52,'#b8ac98');
      pieza(pavers,xSala,.30,fin+fondoPatio*.26,anchoSala,1,fondoPatio*.52,'#d9cbb8');
      pieza(obra,0,.19,prof-.12,w,.82,.12,'#c4b9a5');
      for (const x of [-1,1]) pieza(obra,x*(w-.12)/2,.19,fin+fondoPatio/2,.12,.80,fondoPatio,'#c4b9a5');
    }
    // Membrana clara: desde el dron los techos son casi todo lo que se ve de cada casa.
    const colorTecho=['#ece8df','#e2e0da','#efe9dc','#d9d7d0'][variante];
    // Sobre el balcón abierto la cubierta retrocede hasta la línea de las correderas.
    const entrante = (!local && balconAbierto) ? profundidadBalcon : 0;
    if (entrante) {
      pieza(cubierta,xSala,techoY,centro,anchoSala,1,fondoCasa,colorTecho);
      pieza(cubierta,xBahia,techoY,centro+entrante/2,anchoBahia,1,fondoCasa-entrante,colorTecho);
      pieza(obra,xBahia,techoY-.05,patio+entrante,anchoBahia,.22,.13,tonos[variante]);
      pieza(obra,xSala-lado*anchoSala/2,techoY-.05,patio+entrante/2,.12,.22,entrante,tonos[variante]);
    } else {
      pieza(obra,0,h+.07,centro,w,.14,fondoCasa,tonos[variante]);
      pieza(cubierta,0,techoY,centro,w-.14,1,fondoCasa-.14,colorTecho);
    }
    for (const x of [-1,1]) {
      const recorte=x===-lado ? entrante : 0;
      pieza(obra,x*(w-.13)/2,techoY-.09,centro+recorte/2,.13,.29,fondoCasa-recorte,tonos[variante]);
    }
    pieza(obra,0,techoY-.09,fin,w,.27,.14,tonos[variante]);
    pieza(obra,entrante ? xSala : 0,techoY-.09,patio,entrante ? anchoSala : w,.27,.14,porticos[variante]);
    if (!local) {
      // El vano superior tiene un marco saliente. Una cubierta escalonada
      // le da espesor y deja leer las dos crujías desde la toma aérea.
      const modulo = anchoSala*.91;
      const xMarco = lado*(w-modulo)/2;
      const profundidad = fondoCasa*(variante % 2 ? .40 : .51);
      const zMarco = patio+profundidad/2;
      pieza(obra,xMarco,techoY-.09,zMarco,modulo,.55,profundidad,porticos[variante]);
      pieza(cubierta,xMarco,techoY+.47,zMarco,modulo-.12,1,profundidad-.14,'#e6e0d1');
      pieza(obra,xMarco,techoY-.14,patio-.15,modulo,.53,.44,porticos[variante]);
      // Pérgola liviana sobre parte del acceso de las viviendas con porche.
      if (variante === 1 || variante === 3) {
        const xPorche=-lado*w*.23, anchoPorche=w*.44;
        for (let j=0;j<5;j++) pieza(obra,xPorche,2.68,patio-.3-j*.38,anchoPorche,.12,.12,'#876e53');
        for (const extremo of [-1,1]) {
          const x=xPorche+extremo*(anchoPorche-.09)/2;
          pieza(balcon,x,.25,patio-1.85,.08,2.42,.08,'#524e46');
          pieza(balcon,x,2.61,patio-.94,.08,.12,1.93,'#524e46');
        }
      }
    }
    // Patio de luz con marco y vidrio, proporcionado al ancho de cada unidad.
    pieza(balcon, lado*w*.20, techoY, centro+fondoCasa*.22, w*.24, .17, 1.4, '#868780');
    pieza(cristal, lado*w*.20, techoY+.17, centro+fondoCasa*.22, w*.21, .06, 1.2, '#748683');
    if (!local) pieza(obra, -lado*w*.29, techoY, centro+fondoCasa*.33, .36, .34, .45, '#a5a299');
    const centroPredio=base.clone().addScaledVector(ejeZ,prof/2);
    centroPredio.y+=.18;
    const inversa=new THREE.Matrix4().makeBasis(ejeX,arriba,ejeZ).setPosition(centroPredio).invert();
    detalles.set(lote.id,{inversa,ancho:w/0.94,fondo:prof,alto:h+.6,
      orientacion:THREE.MathUtils.radToDeg(Math.atan2(ejeZ.z,ejeZ.x)),
      cotas:{frente:w/0.94,fondo:prof,alto:h,construido:fondoCasa,antejardin:patio,pisos:local?1:2},
      rangos:grupos.map((t,i)=>[inicio[i],t.matrices.length])});
  }
  const mallas=[];
  for (const t of grupos) {
    if (!t.matrices.length) { mallas.push(null); continue; }
    const mesh = new THREE.InstancedMesh(t.geometria, t.material, t.matrices.length);
    mesh.name = t.nombre;
    t.matrices.forEach((mat, i) => {
      mesh.setMatrixAt(i, mat);
      mesh.setColorAt(i, new THREE.Color(t.colores[i]));
    });
    mesh.castShadow = t.proyecta;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    grupo.add(mesh); mallas.push(mesh);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(huellas,3));
  const seleccion = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  function detalleVivienda(id) {
    const {inversa,ancho,fondo,alto,rangos,cotas,orientacion}=detalles.get(id);
    const modelo=new THREE.Group(), matriz=new THREE.Matrix4(), color=new THREE.Color();
    rangos.forEach(([a,b],i)=>{
      if(a===b) return;
      const origen=mallas[i], m=new THREE.InstancedMesh(origen.geometry,origen.material,b-a);
      for(let k=a;k<b;k++) {
        origen.getMatrixAt(k,matriz);origen.getColorAt(k,color);
        m.setMatrixAt(k-a,matriz.premultiply(inversa));m.setColorAt(k-a,color);
      }
      m.castShadow=origen.castShadow;m.receiveShadow=true;modelo.add(m);
    });
    return {modelo,ancho,fondo,alto,cotas,orientacion,iluminar,liberarModelo:()=>modelo.children.forEach(m=>m.dispose())};
  }
  // f: 0 de día, 1 de noche; dia: luz del cielo, que apaga el follaje (sin sombreado propio).
  // Los materiales son los de la vista del dron: al cerrar se deja en (0, 1).
  function iluminar(f, dia = 1) {
    copas.material.color.setScalar(.16 + .84 * dia);
    ventanas.material.emissiveIntensity = correderas.material.emissiveIntensity = f*1.3;
    cristal.material.emissiveIntensity = f*.8;
    apliques.material.opacity = f; apliques.material.visible = f > .01;
  }
  return {grupo, seleccion, indicesLote, detalleVivienda};
}
