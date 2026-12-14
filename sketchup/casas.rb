# encoding: UTF-8
# casas.rb: las 4 tipologías de Betania Residencial como componentes de SketchUp (en metros).
#
# Uso: Extensiones > Developer > Consola de Ruby y escribir
#   load 'C:/laragon/www/molino/sketchup/casas.rb'
# Crea (o rehace) los componentes "Casa unifamiliar", "Bifamiliar", "Local con altillo" y
# "Local con apartamento" y pone uno de cada uno en fila. Si ya existen, los rehace por dentro y
# todas sus copias se actualizan.
#
# Cada componente tiene el origen en la esquina frontal izquierda del lote y el frente hacia -Y.
# Por dentro van grupos con nombre: Muros, Losas, Ventanas, Puertas, Escalera, Cubierta,
# Antejardín y Barandas.
#
# De dónde salen las medidas: las plantas son las de portal/planos/generar.py, en píxeles de las
# láminas del brochure (págs. 8, 13, 17 y 18), y cada plano trae su caja de conversión a metros.
# Los muros salen igual que en generar.py: son lo que queda entre los espacios. Después se ajustan
# a 0,15 m los exteriores y a 0,10 m los interiores.
#
# Supuestos (lo que el brochure no dice o no cuadra):
# - Piso terminado del primer piso a +0,15 sobre el lote. Piso a piso 2,70 y losa de 0,12.
# - 2 × 2,70 + 0,40 de antepecho da 5,80 y no los 6,40 pedidos. Para llegar a 6,40 sube el
#   antepecho del volumen de fachada (el primer metro de fondo), que además tapa el tanque.
#   El resto de la cubierta lleva antepecho de 0,40.
# - Local con altillo: 4,50 hasta el remate. Altillo a +2,45 (2,18 libres abajo y 1,53 arriba).
# - Escalera de la unifamiliar: en L, 15 contrahuellas de 0,18 y 13 huellas de 0,28. La del plano no
#   da para 2,70 con huella de 0,28, así que el primer tramo arranca 0,22 m dentro de la sala.
# - Escalera exterior de la bifamiliar: recta, arranca en el antejardín y llega a un descanso en el
#   segundo piso con puerta al hall. 15 contrahuellas de 0,19 (sube 2,85 desde el lote) y 14 huellas
#   de 0,28. El porche de la escalera es de doble altura, como en el render.
# - Ventanas no dibujadas en las plantas: ventana del estudio al garaje (unifamiliar), ventana de la
#   cocina al patio y al vacío (bifamiliar) y ventana alta en la doble altura del local (render).
# - Antepechos de ventanas a 0,90 y dinteles a 2,20. Baños a 1,50. Puertas de 2,10 y la de entrada
#   de 2,20. Vitrinas de local de 0,30 a 2,40.
# - Fachada (render y lámina de fachada del brochure): primer piso blanco; en el segundo, volumen
#   izquierdo blanco y volumen del balcón en gris oscuro con baranda de vidrio.
# - Antejardín como en la lámina de fachada: muro bajo de 0,40 con reja de listones hasta 1,20 y garaje
#   con dos franjas de concreto sobre prado. Los volúmenes grises llevan un marco que sale 0,20-0,25 m.

module Betania
  Z0 = 0.15          # piso terminado del primer piso sobre el lote
  PISO = 2.70        # piso a piso
  LOSA = 0.12
  ANTEPECHO = 0.40
  ALTO_CASA = 6.40   # remate de fachada de las tipologías de 2 pisos
  ALTO_LOCAL = 4.50  # remate del local con altillo
  ALTILLO = 2.30     # nivel del altillo sobre el piso del local
  CERCO = 0.40       # muro bajo del antejardín
  REJA = 1.20        # remate de la reja de listones sobre el muro bajo
  HUELLA = 0.28
  C = 0.05           # retícula de cálculo (5 cm)

  MATERIALES = {
    'BET_Estuco_Blanco' => [240, 238, 232], 'BET_Estuco_Gris' => [84, 84, 82],
    'BET_Vidrio' => [150, 185, 195], 'BET_Marco_Aluminio_Negro' => [28, 28, 28],
    'BET_Madera_Puerta' => [140, 96, 60], 'BET_Losa_Concreto' => [168, 166, 160],
    'BET_Piso_Exterior' => [192, 186, 175], 'BET_Asfalto' => [58, 58, 60],
    'BET_Anden' => [204, 201, 192], 'BET_Prado' => [96, 140, 62], 'BET_Baranda' => [40, 40, 40],
    # parque y árboles (urbanismo.rb)
    'BET_Cancha_Verde' => [71, 125, 121], 'BET_Cancha_Roja' => [165, 99, 73], 'BET_Linea_Blanca' => [244, 238, 220],
    'BET_Sendero' => [216, 205, 187], 'BET_Caucho' => [168, 117, 88], 'BET_Madera_Exterior' => [151, 119, 88],
    'BET_Agua' => [111, 156, 153], 'BET_Tronco' => [107, 74, 47], 'BET_Follaje' => [86, 128, 58]
  }.freeze
  BLANCO, GRIS = 'BET_Estuco_Blanco', 'BET_Estuco_Gris'

  # Vanos: [z inferior, z superior] sobre el piso del nivel y grupo donde van.
  VANOS = {
    puerta: [0.0, 2.10, 'Puertas'], puerta_ext: [0.0, 2.20, 'Puertas'], puerta_vidrio: [0.0, 2.40, 'Puertas'],
    vano: [0.0, 2.10, nil], ventana: [0.90, 2.20, 'Ventanas'], ventana_alta: [1.50, 2.10, 'Ventanas'],
    ventanal: [0.0, 2.20, 'Ventanas'], vitrina: [0.30, 2.40, 'Ventanas']
  }.freeze

  # ---------------------------------------------------------------- tipologías
  # zonas: [tipo, x0, y0, x1, y1] en píxeles del brochure (tipo :int, :prado, :piso o :vacio).
  # vanos: [tipo, x0, y0, x1, y1] en píxeles. vanos_m, muro_extra, repintar (cambia el tipo de un área), huecos,
  # marcos, etc. en metros,
  # medidos desde la esquina frontal izquierda (y crece hacia el fondo).
  CAJA_LOCAL = [22, 18, 308, 445]

  TIPOLOGIAS = [
    { nombre: 'Casa unifamiliar', ancho: 6.70, fondo: 15.0, frente: 5.25,
      bajos: [[0, 0, 6.70, 1.70]], remate: [[0, 1.70, 6.70, 2.75]],
      gris: [[3.20, 1.70, 6.70, 2.60, 2.70, 6.45]],
      marcos: [[3.20, 6.70, 1.70, 2.60, 6.40, 0.20, 0.25, 0.97, 0.25, GRIS]], # volumen gris del balcón (fachada)
      pisos: [
        { caja: [160, 42, 391, 565], muros: [[160, 42, 391, 565]],
          zonas: [[:prado, 165, 48, 266, 133], [:int, 272, 48, 386, 131], [:int, 165, 138, 386, 228],
                  [:int, 165, 228, 275, 388], [:int, 165, 388, 265, 471], [:int, 275, 333, 386, 386],
                  [:int, 280, 234, 322, 280], [:piso, 272, 391, 386, 565], [:prado, 165, 477, 272, 565],
                  [:piso, 232, 477, 262, 565], [:int, 330, 234, 386, 325], [:int, 275, 285, 330, 325]],
          vanos: [[:ventanal, 175, 133, 255, 138], [:vano, 300, 131, 345, 138], [:puerta, 275, 252, 280, 272],
                  [:puerta_ext, 235, 471, 262, 477], [:ventana, 175, 471, 228, 477],
                  [:ventana, 290, 386, 375, 391]], # supuesto: ventana del estudio al garaje (render)
          repintar: [[3.25, 0, 6.55, 1.70, :prado], [3.80, 0, 4.40, 1.70, :piso], [5.30, 0, 5.90, 1.70, :piso]] }, # garaje: dos franjas en prado
        { caja: [473, 42, 705, 565], muros: [[473, 42, 705, 505]],
          zonas: [[:vacio, 480, 48, 580, 133], [:int, 586, 48, 698, 172], [:int, 586, 177, 698, 232],
                  [:int, 480, 140, 580, 264], [:int, 537, 240, 580, 368], [:int, 580, 240, 590, 322],
                  [:int, 480, 268, 530, 368], [:int, 480, 372, 578, 498], [:int, 586, 330, 698, 470],
                  [:piso, 586, 476, 698, 498], [:int, 590, 240, 698, 322]],
          vanos: [[:puerta, 580, 140, 586, 170], [:puerta, 668, 172, 696, 177], [:puerta, 505, 264, 528, 268],
                  [:puerta, 540, 368, 575, 372], [:puerta, 580, 335, 586, 362], [:ventanal, 600, 470, 690, 476],
                  [:ventana, 500, 133, 560, 140], [:ventana, 580, 70, 586, 120], [:ventana, 495, 498, 565, 505]],
          repintar: [[3.25, 1.70, 6.50, 1.95, :piso]],              # frente del balcón: baranda, no muro
          huecos: [[3.10, 6.90, 6.55, 8.05], [5.35, 8.05, 6.55, 9.45]],
          barandas: [[[3.25, 1.76], [6.50, 1.76]], [[3.12, 6.90], [3.12, 8.07], [5.33, 8.07], [5.33, 9.10]]] }
      ],
      escaleras: [{ tramo: [3.10, 6.85, 5.34, 8.05], dir: :x, n: 8, k: 1, h: 0.18, base: Z0, macizo: true },
                  { descanso: [5.34, 6.85, 6.55, 8.05], k: 9, h: 0.18, base: Z0, macizo: true },
                  { tramo: [5.34, 8.05, 6.55, 9.45], dir: :y, n: 5, k: 10, h: 0.18, base: Z0, macizo: false }] },

    { nombre: 'Bifamiliar', ancho: 6.70, fondo: 15.0, frente: 5.25,
      bajos: [[0, 0, 6.70, 1.85], [0, 0, 2.78, 2.55]], remate: [[0, 1.85, 6.70, 2.90]],
      gris: [[2.78, 1.85, 6.70, 2.70, 2.70, 6.45]],
      marcos: [[2.78, 6.70, 1.85, 2.60, 6.40, 0.20, 0.25, 0.97, 0.25, GRIS]],
      pisos: [
        { caja: [153, 43, 375, 560], muros: [[153, 43, 375, 560]],
          zonas: [[:int, 160, 50, 246, 168], [:int, 160, 172, 203, 256], [:int, 207, 172, 248, 256],
                  [:int, 253, 50, 308, 128], [:prado, 308, 50, 368, 128], [:int, 253, 133, 368, 380],
                  [:int, 253, 128, 280, 133], [:int, 160, 262, 247, 380], [:prado, 160, 472, 253, 560],
                  [:piso, 253, 387, 285, 560], [:piso, 285, 387, 368, 560], [:piso, 160, 387, 247, 472]],
          vanos: [[:puerta, 246, 138, 253, 166], [:puerta, 162, 168, 185, 172], [:puerta, 248, 175, 253, 200],
                  [:puerta, 247, 270, 253, 300], [:puerta_ext, 257, 380, 285, 387],
                  [:ventana, 175, 380, 240, 387], [:ventana, 290, 380, 365, 387],
                  [:ventana, 315, 128, 360, 133]],  # supuesto: ventana de la cocina al patio
          repintar: [[3.98, 0, 6.50, 1.85, :prado], [4.45, 0, 5.05, 1.85, :piso], [5.50, 0, 6.10, 1.85, :piso]] },
        { caja: [453, 43, 675, 560], muros: [[453, 43, 675, 470], [545, 470, 675, 495]],
          zonas: [[:int, 460, 50, 546, 168], [:int, 460, 172, 503, 256], [:int, 507, 172, 548, 256],
                  [:int, 553, 50, 608, 128], [:vacio, 608, 50, 668, 128], [:int, 553, 133, 668, 380],
                  [:int, 553, 128, 580, 133], [:int, 460, 262, 547, 380], [:int, 545, 387, 585, 490],
                  [:int, 592, 380, 668, 488], [:piso, 460, 387, 545, 470]],
          vanos: [[:puerta, 546, 138, 553, 166], [:puerta, 462, 168, 485, 172], [:puerta, 548, 175, 553, 200],
                  [:puerta, 547, 270, 553, 300], [:puerta, 555, 380, 585, 387],
                  [:ventana, 475, 380, 540, 387], [:ventana, 600, 488, 665, 495],
                  [:ventana, 615, 128, 660, 133]],  # supuesto: ventana de la cocina al vacío
          muro_extra: [[2.78, 1.85, 2.93, 5.05]],   # cierre del hall contra el porche de la escalera
          vanos_m: [[:puerta_ext, 2.78, 4.10, 2.93, 5.00]],
          huecos: [[0.15, 2.55, 2.78, 4.02]],      # doble altura del porche, menos el descanso
          barandas: [[[1.27, 4.04], [2.76, 4.04]]] }
      ],
      escaleras: [{ tramo: [0.20, 0.10, 1.25, 4.02], dir: :y, n: 14, k: 1, h: 0.19, base: 0.0, macizo: false }],
      barandas_libres: [[[1.27, 0.10, 0.19], [1.27, 4.02, 2.85]]] },

    { nombre: 'Local con altillo', ancho: 6.70, fondo: 10.0, frente: 0,
      alto: ALTO_LOCAL - ANTEPECHO - Z0, gris: [[0, 0, 6.70, 0.05, 3.60, 4.55]],
      marcos: [[0, 6.70, 0.0, 0.0, ALTO_LOCAL, 0.20, 0.0, 0.52, 0.20, GRIS]],
      pisos: [
        { caja: CAJA_LOCAL, muros: [CAJA_LOCAL],
          zonas: [[:int, 28, 23, 303, 202], [:int, 85, 202, 303, 440], [:int, 28, 395, 85, 440],
                  [:int, 30, 210, 78, 392]],
          vanos: [[:puerta_vidrio, 30, 440, 75, 445], [:vitrina, 122, 440, 160, 445], [:vitrina, 176, 440, 303, 445]],
          vanos_m: [[:ventana, 1.55, 0.0, 6.50, 0.15, 2.60, 3.65]], # supuesto: ventana alta (render)
          repintar: [[0.15, 5.45, 1.45, 5.75, :int]] }             # llegada de la escalera al altillo
      ],
      losas_extra: [[0.15, 5.70, 6.55, 9.85, Z0 + ALTILLO]],
      columnas: [[3.25, 5.45, 3.60, 5.75, 0.0, Z0 + ALTILLO - LOSA]],
      barandas_libres: [[[1.45, 5.73, Z0 + ALTILLO], [6.55, 5.73, Z0 + ALTILLO]]],
      escaleras: [{ tramo: [0.20, 2.34, 1.30, 5.70], dir: :y, n: 12, k: 1, h: ALTILLO / 13, base: Z0, macizo: true }] },

    { nombre: 'Local con apartamento', ancho: 6.70, fondo: 10.0, frente: 0,
      remate: [[0, 0, 6.70, 1.0]], gris: [[0, 0, 6.70, 0.05, 2.70, 6.45]],
      marcos: [[0, 6.70, 0.0, 2.60, 6.40, 0.20, 0.25, 0.97, 0.20, GRIS]],
      pisos: [
        { caja: CAJA_LOCAL, muros: [CAJA_LOCAL],
          zonas: [[:int, 28, 23, 303, 202], [:int, 85, 202, 303, 440], [:int, 28, 395, 78, 440],
                  [:int, 30, 210, 78, 392]],
          vanos: [[:puerta_ext, 32, 440, 74, 445], [:puerta_vidrio, 122, 440, 160, 445], [:vitrina, 176, 440, 303, 445]],
          repintar: [[0.15, 1.05, 1.30, 1.30, :int]],   # el acceso del apartamento entra a la escalera
          columnas: [[3.25, 5.45, 3.60, 5.75]] },
        { caja: [25, 21, 310, 444], muros: [[25, 21, 310, 444]],
          zonas: [[:int, 32, 27, 144, 87], [:int, 176, 27, 303, 143], [:int, 150, 27, 176, 88],
                  [:int, 32, 95, 170, 205], [:int, 150, 92, 172, 143], [:int, 82, 205, 170, 288],
                  [:int, 175, 148, 245, 285], [:int, 170, 205, 175, 285], [:int, 250, 148, 305, 285],
                  [:int, 85, 292, 132, 372], [:int, 132, 292, 305, 440], [:int, 32, 378, 126, 440],
                  [:int, 32, 205, 80, 372]],
          vanos: [[:puerta, 172, 105, 176, 142], [:puerta, 118, 87, 140, 95], [:puerta, 135, 288, 168, 292],
                  [:puerta, 126, 395, 132, 435], [:vano, 245, 160, 250, 200],
                  [:ventana, 200, 21, 280, 27], [:ventana_alta, 40, 440, 110, 444], [:ventana, 180, 440, 290, 444]],
          repintar: [[1.25, 3.65, 1.40, 5.70, :int]],   # hall abierto sobre la escalera (va baranda)
          huecos: [[0.15, 1.75, 1.30, 5.35]],
          barandas: [[[1.32, 3.70], [1.32, 5.35]]] }
      ],
      escaleras: [{ tramo: [0.20, 1.40, 1.30, 5.32], dir: :y, n: 14, k: 1, h: 0.18, base: Z0, macizo: true }] }
  ].freeze

  module Casas
    GRUPOS = %w[Muros Losas Ventanas Puertas Escalera Cubierta Antejardín Barandas].freeze
    module_function

    # ------------------------------------------------------------ utilidades
    def snap(v)
      (v / C).round * C
    end

    # px del brochure -> [x0, y0, x1, y1] en metros desde la esquina frontal izquierda
    def a_metros(caja, ancho, fondo, r)
      cx0, cy0, cx1, cy1 = caja
      fx = ->(v) { snap((v - cx0).to_f / (cx1 - cx0) * ancho) }
      fy = ->(v) { snap(fondo - (v - cy0).to_f / (cy1 - cy0) * fondo) }
      [fx.(r[0]), fy.(r[3]), fx.(r[2]), fy.(r[1])]
    end

    def dentro?(r, x, y)
      x > r[0] && x < r[2] && y > r[1] && y < r[3]
    end

    def pintar(g, nx, ny, r, v)
      i0, i1 = [(r[0] / C).round, 0].max, [(r[2] / C).round, nx].min
      j0, j1 = [(r[1] / C).round, 0].max, [(r[3] / C).round, ny].min
      (j0...j1).each { |j| (i0...i1).each { |i| g[i + j * nx] = v } }
    end

    # Ancho de muro: interiores a 0,10 (centrado) y exteriores a 0,15 desde la cara de afuera.
    def adelgazar!(g, nx, ny)
      lado = ->(v) { v == :int ? :i : :e }
      [[nx, ny, ->(a, b) { a + b * nx }], [ny, nx, ->(a, b) { b + a * nx }]].each do |na, nb, ix|
        nb.times do |b|
          a = 0
          while a < na
            (a += 1; next) unless g[ix.(a, b)] == :muro
            s = a
            a += 1 while a < na && g[ix.(a, b)] == :muro
            len = a - s
            next if len > 6 # es un muro a lo largo, no un espesor
            izq = s > 0 ? g[ix.(s - 1, b)] : :out
            der = a < na ? g[ix.(a, b)] : :out
            li, ld = lado.(izq), lado.(der)
            keep = if li == :i && ld == :i then len <= 2 ? (0...len) : (((len - 2) / 2)...((len - 2) / 2 + 2))
                   elsif li == :e && ld == :i then 0...[3, len].min
                   elsif li == :i && ld == :e then [len - 3, 0].max...len
                   elsif len <= 3 then 0...len
                   elsif izq == :out then 0...3
                   elsif der == :out then (len - 3)...len
                   else ((len - 3) / 2)...((len - 3) / 2 + 3)
                   end
            relleno = li == :i || ld == :i ? :int : (izq == :out ? der : izq)
            len.times { |o| g[ix.(s + o, b)] = relleno unless keep.include?(o) }
          end
        end
      end
    end

    # Unión de celdas iguales en cajas (x, luego y, luego z). lab: arreglo de etiquetas (nil = vacío).
    def cajas(lab, nx, ny, nz = 1)
      ix = ->(i, j, k) { i + nx * (j + ny * k) }
      hecho = Array.new(lab.size, false)
      libre = ->(q, l) { lab[q] == l && !hecho[q] }
      out = []
      nz.times do |k|
        ny.times do |j|
          nx.times do |i|
            q = ix.(i, j, k)
            l = lab[q]
            next if l.nil? || hecho[q]
            i1 = i
            i1 += 1 while i1 + 1 < nx && libre.(ix.(i1 + 1, j, k), l)
            j1 = j
            j1 += 1 while j1 + 1 < ny && (i..i1).all? { |ii| libre.(ix.(ii, j1 + 1, k), l) }
            k1 = k
            k1 += 1 while k1 + 1 < nz && (j..j1).all? { |jj| (i..i1).all? { |ii| libre.(ix.(ii, jj, k1 + 1), l) } }
            (k..k1).each { |kk| (j..j1).each { |jj| (i..i1).each { |ii| hecho[ix.(ii, jj, kk)] = true } } }
            out << [l, i, j, k, i1 + 1, j1 + 1, k1 + 1]
          end
        end
      end
      out
    end

    def caja(x0, y0, z0, x1, y1, z1)
      [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]
    end

    # Prisma a lo largo de un segmento (barandas, marcos): base p0->p1 con z propias, ancho t, de dz0 a dz1.
    def barra(p0, p1, t, dz0, dz1)
      dx, dy = p1[0] - p0[0], p1[1] - p0[1]
      l = Math.hypot(dx, dy)
      nx, ny = -dy / l * t / 2, dx / l * t / 2
      b = [[p0, -1], [p1, -1], [p1, 1], [p0, 1]].map { |p, s| [p[0] + s * nx, p[1] + s * ny, p[2]] }
      b.map { |x, y, z| [x, y, z + dz0] } + b.map { |x, y, z| [x, y, z + dz1] }
    end

    # ------------------------------------------------------------ geometría pura
    # Devuelve [[:hexa | :cara, grupo, material, puntos], ...] en metros.
    def primitivas(t)
      w, d = t[:ancho], t[:fondo]
      nx, ny = (w / C).round, (d / C).round
      prims = []
      hexa = ->(g, m, pts) { prims << [:hexa, g, m, pts] }
      gris = ->(x, y, z) { (t[:gris] || []).any? { |r| x > r[0] && x < r[2] && y > r[1] && y < r[3] && z > r[4] && z < r[5] } }
      bajo = ->(x, y) { (t[:bajos] || []).any? { |r| dentro?(r, x, y) } }
      centro = ->(i) { (i + 0.5) * C }
      techo = nil
      ultimo = t[:pisos].size - 1

      t[:pisos].each_with_index do |p, n|
        alto = t[:alto] || PISO
        nivel = Z0 + n * PISO
        m = ->(r) { a_metros(p[:caja], w, d, r) }
        g = Array.new(nx * ny, :out)
        p[:muros].each { |r| pintar(g, nx, ny, m.(r), :muro) }
        p[:zonas].each { |k, *r| pintar(g, nx, ny, m.(r), k) }
        adelgazar!(g, nx, ny)
        (p[:muro_extra] || []).each { |r| pintar(g, nx, ny, r, :muro) }
        (p[:repintar] || []).each { |*r, k| pintar(g, nx, ny, r, k) }
        hueco = ->(x, y) { (p[:huecos] || []).any? { |r| dentro?(r, x, y) } }

        # vanos: rectángulo de corte = espesor real del muro × largo del vano
        vanos = (p[:vanos] || []).map { |k, *r| [k, m.(r), *VANOS[k][0, 2]] } +
                (p[:vanos_m] || []).map { |k, *v| [k, v[0, 4], v[4] || VANOS[k][0], v[5] || VANOS[k][1]] }
        vanos = vanos.filter_map do |k, r, z0, z1|
          eje = (r[2] - r[0]) < (r[3] - r[1]) ? :x : :y
          s0, s1 = eje == :x ? [r[1], r[3]] : [r[0], r[2]]
          c = ((eje == :x ? (r[0] + r[2]) : (r[1] + r[3])) / 2 / C).floor
          fila = (((s0 + s1) / 2) / C).floor
          celda = ->(a) { eje == :x ? g[a + fila * nx] : g[fila + a * nx] }
          lim = eje == :x ? nx : ny
          a = (0..6).flat_map { |o| [c - o, c + o] }.find { |q| q.between?(0, lim - 1) && celda.(q) == :muro }
          next unless a
          b = a
          a -= 1 while a > 0 && celda.(a - 1) == :muro && b - a < 7
          b += 1 while b < lim - 1 && celda.(b + 1) == :muro && b - a < 7
          corte = eje == :x ? [a * C, s0, (b + 1) * C, s1] : [s0, a * C, s1, (b + 1) * C]
          [k, corte, nivel + z0, nivel + z1, eje]
        end

        # muros en bandas de altura (los vanos y los cercos parten las bandas)
        zb = n.zero? ? 0.0 : nivel
        zt = nivel + alto - LOSA
        zs = ([zb, zt] + vanos.flat_map { |v| [v[2], v[3]] } + (n.zero? ? [CERCO] : []))
             .map { |z| z.round(3) }.select { |z| z >= zb && z <= zt }.uniq.sort
        nz = zs.size - 1
        lab = Array.new(nx * ny * nz)
        por_celda = Hash.new { |h, q| h[q] = [] }
        vanos.each do |v|
          pintar_idx = ->(i, j) { por_celda[i + j * nx] << v }
          r = v[1]
          ((r[1] / C).round...(r[3] / C).round).each { |j| ((r[0] / C).round...(r[2] / C).round).each { |i| pintar_idx.(i, j) } }
        end
        ny.times do |j|
          nx.times do |i|
            next unless g[i + j * nx] == :muro
            x, y = centro.(i), centro.(j)
            es_bajo = n.zero? && bajo.(x, y)
            nz.times do |k|
              zc = (zs[k] + zs[k + 1]) / 2
              next if es_bajo && zc > CERCO
              next if por_celda.key?(i + j * nx) && por_celda[i + j * nx].any? { |v| zc > v[2] && zc < v[3] }
              lab[i + nx * (j + ny * k)] = [es_bajo ? 'Antejardín' : 'Muros', gris.(x, y, zc) ? GRIS : BLANCO]
            end
          end
        end
        cajas(lab, nx, ny, nz).each do |(grupo, mat), i0, j0, k0, i1, j1, k1|
          hexa.(grupo, mat, caja(i0 * C, j0 * C, zs[k0], i1 * C, j1 * C, zs[k1]))
          reja(prims, i0 * C, j0 * C, i1 * C, j1 * C) if grupo == 'Antejardín' && (zs[k1] - CERCO).abs < 1e-6
        end

        # marcos, vidrios y hojas de puerta
        vanos.each do |k, r, z0, z1, eje|
          grupo = VANOS[k][2]
          next unless grupo
          a, b = eje == :x ? [r[0], r[2]] : [r[1], r[3]]
          s0, s1 = eje == :x ? [r[1], r[3]] : [r[0], r[2]]
          mid, pr, prof = (a + b) / 2, 0.05, [b - a, 0.08].min
          pt = ->(s, u) { eje == :x ? [mid + u, s] : [s, mid + u] }
          bx = lambda do |sa, sb, za, zb2, grosor, mat|
            p0, p1 = pt.(sa, -grosor / 2), pt.(sb, grosor / 2)
            hexa.(grupo, mat, caja([p0[0], p1[0]].min, [p0[1], p1[1]].min, za, [p0[0], p1[0]].max, [p0[1], p1[1]].max, zb2))
          end
          marco = 'BET_Marco_Aluminio_Negro'
          bx.(s0, s0 + pr, z0, z1, prof, marco)
          bx.(s1 - pr, s1, z0, z1, prof, marco)
          bx.(s0 + pr, s1 - pr, z1 - pr, z1, prof, marco)
          con_umbral = %i[ventana ventana_alta vitrina].include?(k)
          bx.(s0 + pr, s1 - pr, z0, z0 + pr, prof, marco) if con_umbral
          zi = con_umbral ? z0 + pr : z0
          if %i[puerta puerta_ext].include?(k)
            bx.(s0 + pr, s1 - pr, zi, z1 - pr, 0.04, 'BET_Madera_Puerta')
          else
            bx.(s0 + pr, s1 - pr, zi, z1 - pr, 0.006, 'BET_Vidrio')
            if s1 - s0 > 1.4
              sm = (s0 + s1) / 2
              bx.(sm - 0.025, sm + 0.025, zi, z1 - pr, prof, marco)
            end
          end
        end

        # losas: placa de contrapiso en el primer piso, entrepiso en los demás
        lab = Array.new(nx * ny)
        ny.times do |j|
          nx.times do |i|
            v = g[i + j * nx]
            x, y = centro.(i), centro.(j)
            lab[i + j * nx] =
              if n.zero?
                case v
                when :int then ['Losas', 'BET_Losa_Concreto', 0.0, Z0]
                when :prado, :piso
                  [y < t[:frente] ? 'Antejardín' : 'Losas', v == :prado ? 'BET_Prado' : 'BET_Piso_Exterior', 0.02]
                end
              elsif v != :out && v != :vacio && !hueco.(x, y)
                ['Losas', gris.(x, y, nivel - LOSA / 2) ? GRIS : 'BET_Losa_Concreto', nivel - LOSA, nivel]
              end
          end
        end
        cajas(lab, nx, ny).each do |(grupo, mat, za, zb2), i0, j0, _, i1, j1, _|
          x0, y0, x1, y1 = i0 * C, j0 * C, i1 * C, j1 * C
          if zb2 then hexa.(grupo, mat, caja(x0, y0, za, x1, y1, zb2))
          else prims << [:cara, grupo, mat, [[x0, y0, za], [x1, y0, za], [x1, y1, za], [x0, y1, za]]]
          end
        end

        (p[:barandas] || []).each do |linea|
          linea.each_cons(2) { |a, b| baranda(prims, [*a, nivel], [*b, nivel]) }
        end
        (p[:columnas] || []).each { |x0, y0, x1, y1| hexa.('Muros', BLANCO, caja(x0, y0, 0.0, x1, y1, zt)) }
        techo = [g, nivel + alto] if n == ultimo
      end

      # cubierta: losa, antepecho de 0,40 y remate de fachada hasta el alto total
      g, ztop = techo
      cub = ->(i, j) { i >= 0 && j >= 0 && i < nx && j < ny && g[i + j * nx] != :out && g[i + j * nx] != :vacio }
      alto_total = t[:pisos].size > 1 ? ALTO_CASA : ztop + ANTEPECHO
      zs = [ztop - LOSA, ztop, ztop + ANTEPECHO, alto_total].uniq
      lab = Array.new(nx * ny * (zs.size - 1))
      ny.times do |j|
        nx.times do |i|
          next unless cub.(i, j)
          x, y = centro.(i), centro.(j)
          borde = (-3..3).any? { |a| (-3..3).any? { |b| !cub.(i + a, j + b) } }
          (zs.size - 1).times do |k|
            zc = (zs[k] + zs[k + 1]) / 2
            next if k == 1 && !borde
            next if k == 2 && !(borde && (t[:remate] || []).any? { |r| dentro?(r, x, y) })
            mat = k.zero? ? 'BET_Losa_Concreto' : BLANCO
            mat = GRIS if gris.(x, y, zc)
            lab[i + nx * (j + ny * k)] = mat
          end
        end
      end
      cajas(lab, nx, ny, zs.size - 1).each do |mat, i0, j0, k0, i1, j1, k1|
        hexa.('Cubierta', mat, caja(i0 * C, j0 * C, zs[k0], i1 * C, j1 * C, zs[k1]))
      end

      (t[:marcos] || []).each { |m| marco(prims, *m) }
      (t[:losas_extra] || []).each { |x0, y0, x1, y1, z| hexa.('Losas', 'BET_Losa_Concreto', caja(x0, y0, z - LOSA, x1, y1, z)) }
      (t[:columnas] || []).each { |x0, y0, x1, y1, z0, z1| hexa.('Muros', BLANCO, caja(x0, y0, z0, x1, y1, z1)) }
      (t[:barandas_libres] || []).each { |a, b| baranda(prims, a, b) }
      (t[:escaleras] || []).each { |e| escalera(prims, e) }
      orientadas(prims)
    end

    # Pasa cada hexaedro de 8 esquinas a sus 6 caras con la normal hacia afuera.
    def orientadas(prims)
      prims.map { |tipo, gr, mat, pts| [tipo, gr, mat, tipo == :hexa && pts[0][0].is_a?(Numeric) ? orientar(pts) : pts] }
    end

    # Peldaños reales: cada huella es un bloque; macizo baja hasta el piso, si no queda volado.
    def escalera(prims, e)
      if e[:descanso]
        x0, y0, x1, y1 = e[:descanso]
        z = e[:base] + e[:k] * e[:h]
        prims << [:hexa, 'Escalera', 'BET_Losa_Concreto', caja(x0, y0, e[:macizo] ? e[:base] : z - 0.15, x1, y1, z)]
        return
      end
      x0, y0, x1, y1 = e[:tramo]
      e[:n].times do |i|
        z = e[:base] + (e[:k] + i) * e[:h]
        zi = e[:macizo] ? e[:base] : [e[:base], z - e[:h] - 0.15].max
        a, b = i * HUELLA, (i + 1) * HUELLA
        r = case e[:dir]
            when :x then [x0 + a, y0, x0 + b, y1]
            when :y then [x0, y0 + a, x1, y0 + b]
            end
        prims << [:hexa, 'Escalera', 'BET_Losa_Concreto', caja(r[0], r[1], zi, r[2], r[3], z)]
      end
    end

    # Reja del antejardín (como la lámina de fachada): parales y 5 listones horizontales sobre el muro bajo.
    def reja(prims, x0, y0, x1, y1)
      largo, eje = (x1 - x0) >= (y1 - y0) ? [x1 - x0, :x] : [y1 - y0, :y]
      return if largo < 0.4
      c = eje == :x ? (y0 + y1) / 2 : (x0 + x1) / 2
      a0 = eje == :x ? x0 : y0
      pt = ->(a, z) { eje == :x ? [a, c, z] : [c, a, z] }
      n = (largo / 1.5).ceil
      (0..n).each do |k|
        a = [[a0 + k * largo / n, a0 + 0.025].max, a0 + largo - 0.025].min
        p = pt.(a, CERCO)
        prims << [:hexa, 'Antejardín', 'BET_Baranda', caja(p[0] - 0.025, p[1] - 0.025, CERCO, p[0] + 0.025, p[1] + 0.025, REJA)]
      end
      5.times do |k|
        z = CERCO + 0.12 + k * (REJA - CERCO - 0.12) / 4.5
        prims << [:hexa, 'Antejardín', 'BET_Baranda', barra(pt.(a0, z), pt.(a0 + largo, z), 0.03, 0.0, 0.07)]
      end
    end

    # Marco saliente de fachada: dos lados, banda inferior y superior, sobresaliendo `sale` del plano y.
    def marco(prims, x0, x1, y, z0, z1, lado, abajo, arriba, sale, mat)
      b = ->(a, c, za, zb) { prims << [:hexa, 'Muros', mat, caja(a, y - sale, za, c, y, zb)] }
      b.(x0, x0 + lado, z0, z1)
      b.(x1 - lado, x1, z0, z1)
      b.(x0 + lado, x1 - lado, z0, z0 + abajo) if abajo > 0
      b.(x0 + lado, x1 - lado, z1 - arriba, z1)
    end

    # Baranda: pasamanos y parales metálicos con panel de vidrio. a, b = [x, y, z] (z del piso).
    def baranda(prims, a, b)
      prims << [:hexa, 'Barandas', 'BET_Baranda', barra(a, b, 0.05, 0.95, 1.00)]
      prims << [:hexa, 'Barandas', 'BET_Vidrio', barra(a, b, 0.012, 0.10, 0.95)]
      [a, b].each do |p|
        prims << [:hexa, 'Barandas', 'BET_Baranda', caja(p[0] - 0.025, p[1] - 0.025, p[2], p[0] + 0.025, p[1] + 0.025, p[2] + 0.95)]
      end
    end

    # Ordena los 6 lados de un hexaedro para que la normal (regla de la mano derecha) mire afuera.
    LADOS = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].freeze
    def orientar(pts)
      cg = (0..2).map { |k| pts.sum { |p| p[k] } / 8.0 }
      LADOS.map do |idx|
        q = idx.map { |k| pts[k] }
        n = normal(q)
        fc = (0..2).map { |k| q.sum { |p| p[k] } / 4.0 }
        (0..2).sum { |k| n[k] * (fc[k] - cg[k]) } < 0 ? q.reverse : q
      end
    end

    def normal(q) # Newell
      n = [0.0, 0.0, 0.0]
      q.each_with_index do |a, i|
        b = q[(i + 1) % q.size]
        n[0] += (a[1] - b[1]) * (a[2] + b[2])
        n[1] += (a[2] - b[2]) * (a[0] + b[0])
        n[2] += (a[0] - b[0]) * (a[1] + b[1])
      end
      n
    end

    def caras(prims)
      prims.sum { |tipo, *| tipo == :hexa ? 6 : 1 }
    end

    # ------------------------------------------------------------ SketchUp
    def materiales(model)
      MATERIALES.to_h do |nombre, rgb|
        m = model.materials[nombre] || model.materials.add(nombre)
        m.color = Sketchup::Color.new(*rgb)
        m.alpha = 0.35 if nombre == 'BET_Vidrio'
        [nombre, m]
      end
    end

    # Escribe las primitivas en entities, un grupo por nombre. Cada cara queda con la normal hacia
    # afuera y el mismo material por las dos caras, para que en D5 ninguna salga negra.
    def emitir(ents, prims, mats)
      pt = ->(p) { Geom::Point3d.new(p[0].m, p[1].m, p[2].m) }
      prims.group_by { |pr| pr[1] }.each do |nombre, lista|
        grupo = ents.add_group
        grupo.name = nombre
        caras = []
        hacer = lambda do |add|
          lista.each do |tipo, _, mat, pts|
            (tipo == :hexa ? pts : [pts]).each do |q|
              f = begin
                add.call(q.map(&pt))
              rescue StandardError
                nil # cara repetida o sin área: queda tapada por la vecina
              end
              caras << [f, normal(q), mats[mat]] if f
            end
          end
        end
        if grupo.entities.respond_to?(:build)
          grupo.entities.build { |b| hacer.call(->(q) { b.add_face(q) }) }
        else
          hacer.call(->(q) { grupo.entities.add_face(q) })
        end
        caras.each do |f, n, m|
          next unless f.valid?
          f.reverse! if f.normal.dot(Geom::Vector3d.new(*n)) < 0
          f.material = m
          f.back_material = m
        end
      end
    end

    def construir(model)
      mats = materiales(model)
      TIPOLOGIAS.to_h do |t|
        d = model.definitions[t[:nombre]] || model.definitions.add(t[:nombre])
        d.entities.clear!
        prims = primitivas(t)
        emitir(d.entities, prims, mats)
        d.description = "Betania #{t[:nombre]}, lote #{t[:ancho]} x #{t[:fondo]} m. Origen: esquina frontal izquierda, frente a -Y."
        puts format('  %-22s %5d caras', t[:nombre], caras(prims))
        [t[:nombre], d]
      end
    end

    def escena(model, nombre, ojo, mira, fov = 55)
      pt = ->(p) { Geom::Point3d.new(*p.map(&:m)) }
      model.pages.erase(model.pages[nombre]) if model.pages[nombre]
      cam = Sketchup::Camera.new(pt.(ojo), pt.(mira), Geom::Vector3d.new(0, 0, 1))
      cam.perspective = true
      cam.fov = fov
      model.active_view.camera = cam
      model.pages.add(nombre)
    end

    def metros!(model)
      u = model.options['UnitsOptions']
      u['LengthFormat'] = 0
      u['LengthUnit'] = 4
    end

    # Corre solo: construye los componentes y pone uno de cada uno en fila.
    def demo(model)
      model.start_operation('Betania casas', true)
      metros!(model)
      puts 'Betania: construyendo tipologías...'
      defs = construir(model)
      ya = model.entities.grep(Sketchup::ComponentInstance).map(&:definition)
      defs.values.each_with_index do |d, i|
        x = i * 9.7
        model.entities.add_instance(d, Geom::Transformation.translation([x.m, 0, 0])) unless ya.include?(d)
        escena(model, "Fachada #{d.name}", [x - 1.7, -11, 1.6], [x + 3.6, 4, 3.0], 50)
      end
      model.commit_operation
      puts 'Betania: listo.'
      defs
    end
  end
end

Betania::Casas.demo(Sketchup.active_model) if defined?(Sketchup) && !$betania_libreria
