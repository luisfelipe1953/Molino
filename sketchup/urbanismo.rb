# encoding: UTF-8
# urbanismo.rb: el loteo completo de Betania Residencial en SketchUp (en metros).
#
# Uso: edite las rutas de abajo y en Extensiones > Developer > Consola de Ruby escriba
#   load 'C:/laragon/www/molino/sketchup/urbanismo.rb'
# Si se vuelve a correr, borra y rehace los grupos Lotes, Casas, Calles, Andenes, Parque y Árboles.
# Los componentes de las casas se reutilizan si ya están en el modelo (así puede editarlos y volver
# a correr este script); si no están, los crea con casas.rb.
#
# Supuestos:
# - Los lotes del geojson miden 12,9 a 13,5 m de fondo y la casa 15 m (brochure). La casa se
#   encoge a lo hondo para caber en su lote; la fachada no cambia. En lotes más angostos que 6,70
#   también se encoge a lo ancho, y en los más anchos queda pegada al lado izquierdo.
# - El frente de cada lote es el lado corto que no da contra otro lote. Si ninguno da contra otro,
#   es el que mira a la fila de lotes más cercana al otro lado de la calle.
# - Las calles son los huecos de 7 a 20 m entre manzanas (y entre manzanas y parque). Los huecos
#   más angostos, como el de atrás de la manzana 18, quedan como zona verde. Donde una calle
#   oriente-occidente remata en zona verde lleva un retorno redondo con isla verde, como en la planta.
# - La zona verde es solo una franja de 12 m alrededor de lotes y parque, sin base cuadrada.
# - Lotes y andenes a nivel 0, asfalto a -0,15 (el sardinel es el escalón de 0,15).
# - Parque, plazas, senderos, bancas, juegos, fuentes, cancha múltiple (piso, líneas, arcos, tableros y
#   gradas) y árboles del parque salen de betania-360/parque.js y cancha.js, tomados de la planta general.
# - Árboles: componente BET_Arbol (etiqueta Árboles) en el parque, en los andenes (uno cada dos lotes,
#   frente al antejardín) y en la zona verde. Son de bajo detalle para reemplazarlos en D5.

RUTA_GEOJSON = 'C:/laragon/www/molino/betania-3d/lotes_betania.geojson'
RUTA_CASAS = 'C:/laragon/www/molino/sketchup/casas.rb'
CASAR_TODOS = false # true: casa en todos los lotes (render del proyecto terminado)

require 'json'
unless defined?(Betania::Casas)
  antes = $betania_libreria
  $betania_libreria = true
  load RUTA_CASAS
  $betania_libreria = antes
end

module Betania
  module Urbanismo
    ANDEN = 1.20
    SARDINEL = 0.15
    CALLE_MIN = 7.0
    CALLE_MAX = 20.0
    MARGEN = 15.0  # zona verde alrededor del loteo
    VERDE = 12.0   # franja verde que se dibuja alrededor de lotes y parque; lo de afuera no se dibuja
    RETORNO = 1.5  # el retorno al final de la calle sobresale 1,5 m a cada lado del andén
    RES = 0.5      # retícula para encontrar las calles
    CASA = { 'vivienda' => 'Casa unifamiliar', 'local' => 'Local con apartamento' }.freeze
    CAPAS = %w[Lotes Casas Calles Andenes Parque Árboles].freeze

    # Parque en coordenadas del recorte de betania-360/parque.js: px = 860 + c / 2.
    PARQUE = {
      'Parque' => [[163, 42], [1060, 42], [1060, 540], [30, 540]],
      'Plaza cancha' => [[148, 42], [352, 42], [352, 292], [118, 292]],
      'Plaza juegos' => [[112, 302], [352, 302], [352, 540], [32, 540]],
      'Gimnasio' => [[165, 306], [345, 306], [345, 410], [165, 410]],
      'Futuro desarrollo' => [[660, 46], [1046, 46], [1046, 276], [660, 276]]
    }.freeze
    CANCHA = { centro_px: [990.25, 939.75], ancho: 17.2, largo: 33.5 }.freeze
    # Mobiliario de betania-360/parque.js, en coordenadas del recorte.
    SENDEROS = [[[120, 297], [1060, 297]], [[36, 527], [1060, 527]],
                [[600, 527], [600, 472], [622, 436], [672, 418], [900, 400], [945, 382], [966, 342], [970, 297]],
                [[970, 297], [970, 527]], [[1052, 46], [1052, 540]]].freeze
    BANCAS = [[400, 312], [540, 312], [700, 312], [860, 312], [640, 400], [700, 398], [290, 426], [330, 426],
              [850, 428], [760, 540]].freeze
    JUEGOS = [[185, 488, 22], [225, 470, 19], [262, 490, 22], [298, 470, 19], [330, 492, 21]].freeze
    FUENTES = [[120, 380, 15], [104, 476, 15]].freeze
    BARRAS = [[200, 330], [235, 360], [270, 330], [305, 360], [320, 330]].freeze
    ARBOLES = [[405, 92], [503, 75], [478, 140], [552, 188], [598, 105], [612, 232], [420, 482], [497, 484],
               [645, 355], [715, 350], [785, 352], [858, 345], [928, 333], [1005, 330], [1003, 392], [1012, 455],
               [1003, 505], [645, 455], [718, 462], [790, 470], [870, 462], [935, 440], [380, 230], [560, 255]].freeze
    SAMAN = [455, 322, 125].freeze

    module_function

    # ------------------------------------------------------------ lectura
    def leer(ruta)
      raise "No encuentro el geojson en #{ruta}" unless File.exist?(ruta)
      feats = JSON.parse(File.read(ruta, encoding: 'UTF-8'))['features']
      raise 'El geojson no trae features' unless feats.is_a?(Array) && !feats.empty?
      anillo = lambda do |f|
        r = f.dig('geometry', 'coordinates', 0)
        raise "Lote #{f.dig('properties', 'id')}: se esperaba un polígono de 4 esquinas" unless r && r.size >= 5
        r[0..3]
      end
      todos = feats.flat_map(&anillo)
      lon0 = todos.sum { |p| p[0] } / todos.size
      lat0 = todos.sum { |p| p[1] } / todos.size
      k = 111_320 * Math.cos(lat0 * Math::PI / 180)
      feats.map do |f|
        pr = f['properties']
        q = anillo.(f).map { |lon, lat| [(lon - lon0) * k, (lat - lat0) * 110_574] }
        q.reverse! if area(q) < 0
        pr.merge('pts' => q, 'caja' => caja_de(q))
      end
    end

    def area(q)
      q.each_with_index.sum { |a, i| b = q[(i + 1) % q.size]; a[0] * b[1] - b[0] * a[1] } / 2.0
    end

    def caja_de(q)
      xs, ys = q.map(&:first), q.map(&:last)
      [xs.min, ys.min, xs.max, ys.max]
    end

    def en_poligono?(q, x, y)
      dentro = false
      q.each_with_index do |a, i|
        b = q[i - 1]
        dentro = !dentro if (a[1] > y) != (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]
      end
      dentro
    end

    # Ajuste afín píxel de la planta -> metros, con las cajas px de los lotes (mínimos cuadrados).
    def ajuste_px(lotes)
      filas = lotes.flat_map do |l|
        px0, py0, px1, py1 = l['px']
        x0, y0, x1, y1 = l['caja']
        [[px0, py0, x0, y1], [px1, py1, x1, y0]]
      end
      resolver = lambda do |col|
        a = Array.new(3) { Array.new(4, 0.0) }
        filas.each do |f|
          v = [f[0], f[1], 1.0]
          3.times { |i| 3.times { |j| a[i][j] += v[i] * v[j] }; a[i][3] += v[i] * f[col] }
        end
        3.times do |i| # Gauss
          (i + 1...3).each { |r| m = a[r][i] / a[i][i]; (i..3).each { |c| a[r][c] -= m * a[i][c] } }
        end
        s = [0.0, 0.0, 0.0]
        2.downto(0) { |i| s[i] = (a[i][3] - (i + 1...3).sum { |j| a[i][j] * s[j] }) / a[i][i] }
        s
      end
      cx, cy = resolver.(2), resolver.(3)
      ->(px, py) { [cx[0] * px + cx[1] * py + cx[2], cy[0] * px + cy[1] * py + cy[2]] }
    end

    # ------------------------------------------------------------ frentes
    # Para cada lote: [origen, eje_x, frente, fondo] con el origen en la esquina frontal izquierda.
    def frentes(lotes)
      celda = 20.0
      malla = Hash.new { |h, k| h[k] = [] }
      lotes.each_with_index do |l, i|
        x0, y0, x1, y1 = l['caja']
        ((x0 / celda).floor..(x1 / celda).floor).each { |a| ((y0 / celda).floor..(y1 / celda).floor).each { |b| malla[[a, b]] << i } }
      end
      ocupado = lambda do |x, y, propio|
        malla.fetch([(x / celda).floor, (y / celda).floor], []).any? { |i| i != propio && en_poligono?(lotes[i]['pts'], x, y) }
      end
      lotes.each_with_index.map do |l, i|
        q = l['pts']
        cg = [q.sum(&:first) / 4, q.sum(&:last) / 4]
        lados = 4.times.map { |a| [q[a], q[(a + 1) % 4]] }.sort_by { |a, b| Math.hypot(b[0] - a[0], b[1] - a[1]) }
        info = lados[0, 2].map do |a, b|
          m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
          len = Math.hypot(b[0] - a[0], b[1] - a[1])
          n = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len]
          n = n.map(&:-@) if n[0] * (m[0] - cg[0]) + n[1] * (m[1] - cg[1]) < 0
          d = (0..40).map { |s| s + 0.5 }.find { |s| ocupado.(m[0] + n[0] * s, m[1] + n[1] * s, i) }
          [a, b, n, d || Float::INFINITY]
        end
        f = if info[0][3] == 0.5 && info[1][3] > 0.5 then info[1]
            elsif info[1][3] == 0.5 && info[0][3] > 0.5 then info[0]
            else info.min_by { |*, d| d }
            end
        a, b, n = f
        ex = [-n[1], n[0]] # a la derecha de quien mira el lote desde la calle
        origen = [a, b].min_by { |p| p[0] * ex[0] + p[1] * ex[1] }
        frente = Math.hypot(b[0] - a[0], b[1] - a[1])
        fondo = Math.hypot(lados[2][1][0] - lados[2][0][0], lados[2][1][1] - lados[2][0][1])
        [origen, ex, frente, fondo]
      end
    end

    # ------------------------------------------------------------ calles
    def suma_caja(a, nx, ny, rr)
      w = nx + 1
      ii = Array.new(w * (ny + 1), 0)
      ny.times do |j|
        fila = 0
        base, arriba = (j + 1) * w, j * w
        nx.times do |i|
          fila += a[i + j * nx]
          ii[base + i + 1] = ii[arriba + i + 1] + fila
        end
      end
      out = Array.new(nx * ny)
      ny.times do |j|
        j0, j1 = [j - rr, 0].max, [j + rr + 1, ny].min
        nx.times do |i|
          i0, i1 = [i - rr, 0].max, [i + rr + 1, nx].min
          s = ii[i1 + j1 * w] - ii[i0 + j1 * w] - ii[i1 + j0 * w] + ii[i0 + j0 * w]
          out[i + j * nx] = s.zero? ? 0 : (s == (i1 - i0) * (j1 - j0) ? 2 : 1)
        end
      end
      out
    end

    # Cierre morfológico: rellena los huecos de hasta 2·rr celdas entre bloques.
    def cierre(m, nx, ny, rr)
      d = suma_caja(m, nx, ny, rr).map { |v| v > 0 ? 1 : 0 }
      suma_caja(d, nx, ny, rr).map { |v| v == 2 ? 1 : 0 }
    end

    # bloques: cajas [x0, y0, x1, y1] de lotes y parque.
    # atajo: supone lotes alineados a los ejes, como vienen en el geojson; si llegan girados hay que
    # rasterizar los polígonos en vez de las cajas.
    # Devuelve celdas de una retícula comprimida: [xs, ys, clase] con clase 0 verde, 1 bloque,
    # 3 andén, 4 asfalto y 5 fuera (no se dibuja).
    def calles(bloques)
      e = [bloques.map { |b| b[0] }.min - MARGEN, bloques.map { |b| b[1] }.min - MARGEN,
           bloques.map { |b| b[2] }.max + MARGEN, bloques.map { |b| b[3] }.max + MARGEN]
      # 1. retícula fina para saber dónde hay calle
      fx, fy = e[0] - 20, e[1] - 20
      nx, ny = ((e[2] - e[0] + 40) / RES).ceil, ((e[3] - e[1] + 40) / RES).ceil
      m = Array.new(nx * ny, 0)
      bloques.each do |x0, y0, x1, y1|
        (((y0 - fy) / RES - 0.5).ceil..((y1 - fy) / RES - 0.5).floor).each do |j|
          (((x0 - fx) / RES - 0.5).ceil..((x1 - fx) / RES - 0.5).floor).each { |i| m[i + j * nx] = 1 }
        end
      end
      ancho = cierre(m, nx, ny, (CALLE_MAX / 2 / RES).round)
      angosto = cierre(m, nx, ny, (CALLE_MIN / 2 / RES).ceil + 1)
      calle = Array.new(nx * ny) { |q| ancho[q] == 1 && angosto[q].zero? && m[q].zero? }
      es_calle = lambda do |x, y|
        i, j = ((x - fx) / RES).floor, ((y - fy) / RES).floor
        return true if calle[i + j * nx]
        # celdas finas que la caja del lote tapa a medias: miran a sus vecinas
        m[i + j * nx] == 1 && [-1, 0, 1].product([-1, 0, 1]).any? { |a, b| calle[i + a + (j + b) * nx] }
      end

      # 2. retícula comprimida con los bordes exactos de los bloques y de sus andenes
      unico = lambda do |vs|
        vs.sort.each_with_object([]) { |v, o| o << v if o.empty? || v - o[-1] > 0.01 }
      end
      rango = ->(vs, a, b) { (vs.bsearch_index { |v| v >= a - 0.005 } || vs.size)...(vs.bsearch_index { |v| v >= b - 0.005 } || vs.size) }
      bordes = ->(k) { bloques.flat_map { |b| [b[k], b[k + 2], b[k] - ANDEN, b[k + 2] + ANDEN, b[k] - VERDE, b[k + 2] + VERDE] } }
      # clase 5: fuera de la franja verde, no se dibuja
      reticula = lambda do |ex, ey|
        xs, ys = unico.(bordes.(0) + ex), unico.(bordes.(1) + ey)
        cx, cy = xs.size - 1, ys.size - 1
        clase = Array.new(cx * cy, 5)
        cerca = Array.new(cx * cy, false)
        bloques.each do |x0, y0, x1, y1|
          rango.(ys, y0 - VERDE, y1 + VERDE).each { |j| rango.(xs, x0 - VERDE, x1 + VERDE).each { |i| clase[i + j * cx] = 0 if clase[i + j * cx] == 5 } }
        end
        bloques.each do |x0, y0, x1, y1|
          rango.(ys, y0, y1).each { |j| rango.(xs, x0, x1).each { |i| clase[i + j * cx] = 1 } }
          rango.(ys, y0 - ANDEN, y1 + ANDEN).each { |j| rango.(xs, x0 - ANDEN, x1 + ANDEN).each { |i| cerca[i + j * cx] = true } }
        end
        cy.times do |j|
          cx.times do |i|
            q = i + j * cx
            next unless clase[q].zero? && es_calle.((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)
            clase[q] = cerca[q] ? 3 : 4
          end
        end
        [xs, ys, clase]
      end
      xs, ys, clase = reticula.([], [])

      # 3. retorno circular donde una calle oriente-occidente remata en zona verde (como en la planta)
      cx, cy = xs.size - 1, ys.size - 1
      fines = []
      [1, -1].each do |s|
        cy.times do |j|
          cx.times do |i|
            k = i + s
            next unless clase[i + j * cx] == 4 && k.between?(0, cx - 1) && [0, 5].include?(clase[k + j * cx])
            fines << [s, s > 0 ? xs[i + 1] : xs[i], ys[j], ys[j + 1]]
          end
        end
      end
      circulos = fines.sort_by { |s, x, y0, _| [s, x.round(2), y0] }
                      .chunk_while { |a, b| a[0] == b[0] && (a[1] - b[1]).abs < 0.05 && (b[2] - a[3]).abs < 0.05 }
                      .select { |g| g[-1][3] - g[0][2] > 5 }
                      .map do |g|
        s, x = g[0][0], g[0][1]
        r = (g[-1][3] - g[0][2]) / 2 + ANDEN + RETORNO
        [x + s * (r - 2), (g[0][2] + g[-1][3]) / 2, r]
      end
      return [xs, ys, clase] if circulos.empty?
      paso = ->(c, r) { (0..(2 * r / 0.6).ceil).map { |k| c - r + k * 0.6 } }
      xs, ys, clase = reticula.(circulos.flat_map { |x, _, r| paso.(x, r + 3) }, circulos.flat_map { |_, y, r| paso.(y, r + 3) })
      cx = xs.size - 1
      clase.each_index do |q|
        next unless [0, 5].include?(clase[q])
        px, py = (xs[q % cx] + xs[q % cx + 1]) / 2, (ys[q / cx] + ys[q / cx + 1]) / 2
        circulos.each do |ccx, ccy, r|
          d = Math.hypot(px - ccx, py - ccy)
          next if d > r + 3
          clase[q] = d > r ? 0 : d <= 3.0 ? 0 : d > r - ANDEN ? 3 : 4 # isla verde al centro, andén alrededor
          break
        end
      end
      [xs, ys, clase]
    end

    # Primitivas de calles, andenes, sardinel y zona verde a partir de la retícula comprimida.
    def prims_calles(xs, ys, clase, parque)
      cx, cy = xs.size - 1, ys.size - 1
      prims = []
      cara = ->(g, m, x0, y0, x1, y1, z) { prims << [:cara, g, m, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]] }
      dentro_parque = ->(i, j) { Casas.dentro?(parque, (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2) }
      lab = clase.each_with_index.map do |c, q|
        case c
        when 0 then dentro_parque.(q % cx, q / cx) ? nil : ['Zona verde', 'BET_Prado', 0.0]
        when 3 then ['Andén', 'BET_Anden', 0.0]
        when 4 then ['Asfalto', 'BET_Asfalto', -SARDINEL]
        end
      end
      Casas.cajas(lab, cx, cy).each do |(g, m, z), i0, j0, _, i1, j1, _|
        cara.(g, m, xs[i0], ys[j0], xs[i1], ys[j1], z)
      end
      # sardinel: cara vertical donde el asfalto toca otra cosa, mirando hacia la calle
      asf = ->(i, j) { i >= 0 && j >= 0 && i < cx && j < cy && clase[i + j * cx] == 4 }
      [[cx + 1, cy, :x], [cy + 1, cx, :y]].each do |n_lineas, n_tramos, eje|
        n_lineas.times do |a|
          b = 0
          while b < n_tramos
            izq, der = eje == :x ? [asf.(a - 1, b), asf.(a, b)] : [asf.(b, a - 1), asf.(b, a)]
            (b += 1; next) if izq == der
            s = b
            b += 1 while b < n_tramos && (eje == :x ? [asf.(a - 1, b), asf.(a, b)] : [asf.(b, a - 1), asf.(b, a)]) == [izq, der]
            if eje == :x
              x = xs[a]
              q = [[x, ys[s], -SARDINEL], [x, ys[b], -SARDINEL], [x, ys[b], 0.0], [x, ys[s], 0.0]]
              q.reverse! if (Casas.normal(q)[0] > 0) != der # la normal mira al lado con asfalto
            else
              y = ys[a]
              q = [[xs[s], y, -SARDINEL], [xs[b], y, -SARDINEL], [xs[b], y, 0.0], [xs[s], y, 0.0]]
              q.reverse! if (Casas.normal(q)[1] > 0) != der
            end
            prims << [:cara, 'Sardinel', 'BET_Anden', q]
          end
        end
      end
      prims
    end

    # ------------------------------------------------------------ parque
    def prims_parque(px_a_m, caja_parque)
      a_m = ->(pts) { pts.map { |cx, cy| px_a_m.(860 + cx / 2.0, 860 + cy / 2.0) } }
      plano = lambda do |pts, z|
        q = pts.map { |x, y| [x, y, z] }
        area(pts) < 0 ? q.reverse : q
      end
      zs = { 'Parque' => 0.0, 'Plaza cancha' => 0.02, 'Plaza juegos' => 0.02, 'Futuro desarrollo' => 0.02, 'Gimnasio' => 0.04 }
      mats = { 'Parque' => 'BET_Prado', 'Futuro desarrollo' => 'BET_Prado' }
      prims = PARQUE.map { |n, pts| [:cara, n, mats[n] || 'BET_Piso_Exterior', plano.(a_m.(pts), zs[n])] }
      # lo que queda de la caja del parque al oeste del borde inclinado
      con = a_m.(PARQUE['Parque'])
      resto = [con[3], con[0], [caja_parque[0], caja_parque[3]]]
      prims << [:cara, 'Zona verde', 'BET_Prado', plano.(resto, 0.0)]
      Casas.orientadas(prims + mobiliario(px_a_m))
    end

    def poligono_z(pts, z)
      q = pts.map { |x, y| [x, y, z] }
      area(pts) < 0 ? q.reverse : q
    end

    def circulo(cx, cy, r, n = 16)
      (0...n).map { |i| a = 2 * Math::PI * i / n; [cx + r * Math.cos(a), cy + r * Math.sin(a)] }
    end

    def arco(cx, cy, r, a0, a1, n = 12)
      (0..n).map { |i| a = a0 + (a1 - a0) * i / n; [cx + r * Math.cos(a), cy + r * Math.sin(a)] }
    end

    # Prisma vertical de base poligonal (tapa, fondo y lados con la normal hacia afuera).
    def prisma(g, m, pts, z0, z1)
      pts = pts.reverse if area(pts) < 0
      lados = pts.each_with_index.map do |a, i|
        b = pts[(i + 1) % pts.size]
        [:cara, g, m, [[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]]]
      end
      lados + [[:cara, g, m, pts.map { |x, y| [x, y, z1] }], [:cara, g, m, pts.reverse.map { |x, y| [x, y, z0] }]]
    end

    # Cinta de ancho fijo con esquinas a inglete (sin traslapes que parpadeen en D5).
    def cinta(g, m, pts, ancho, z)
      n = pts.each_cons(2).map { |a, b| l = Math.hypot(b[0] - a[0], b[1] - a[1]); [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] }
      off = pts.each_index.map do |i|
        a, b = n[[i - 1, 0].max], n[[i, n.size - 1].min]
        s = [a[0] + b[0], a[1] + b[1]]
        ls = Math.hypot(*s)
        k = (ancho / 2) / [(s[0] * a[0] + s[1] * a[1]) / ls, 0.3].max / ls
        [s[0] * k, s[1] * k]
      end
      pts.each_cons(2).with_index.map do |(a, b), i|
        q = [[a[0] + off[i][0], a[1] + off[i][1]], [a[0] - off[i][0], a[1] - off[i][1]],
             [b[0] - off[i + 1][0], b[1] - off[i + 1][1]], [b[0] + off[i + 1][0], b[1] + off[i + 1][1]]]
        [:cara, g, m, poligono_z(q, z)]
      end
    end

    # Cancha múltiple de betania-360/cancha.js: placa, zonas de color, líneas de baloncesto y
    # microfútbol, arcos con escuadras, tableros con aro y tres gradas en cada cabecera.
    def prims_cancha(cx, cy)
      pr = []
      c = lambda do |x0, y0, x1, y1, z0, z1, m, g = 'Arcos y tableros'|
        pr << [:hexa, g, m, Casas.caja(cx + x0, cy + y0, z0, cx + x1, cy + y1, z1)]
      end
      rect = ->(w, l, z, m) { pr << [:cara, 'Piso', m, [[cx - w, cy - l, z], [cx + w, cy - l, z], [cx + w, cy + l, z], [cx - w, cy + l, z]]] }
      lin = ->(pts, z = 0.15) { pr.concat(cinta('Líneas', 'BET_Linea_Blanca', pts.map { |x, y| [cx + x, cy + y] }, 0.08, z)) }
      cuadro = ->(x0, y0, x1, y1) { lin.([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]) }
      w, l = CANCHA[:ancho] / 2, CANCHA[:largo] / 2
      c.(-w, -l, w, l, 0.02, 0.12, 'BET_Losa_Concreto', 'Piso')
      rect.(7.67, 14.42, 0.13, 'BET_Cancha_Roja')
      rect.(6.94, 13.55, 0.14, 'BET_Cancha_Verde')
      cuadro.(-6.40, -11.95, 6.40, 11.95)
      lin.([[-6.40, 0], [6.40, 0]])
      lin.(arco(0, 0, 1.65, 0, 2 * Math::PI, 24))
      [-1, 1].each do |s|
        y0 = s * 6.94
        cuadro.(-1.88, [y0, s * 11.95].min, 1.88, [y0, s * 11.95].max)
        lin.(arco(0, y0, 1.88, 0, 2 * Math::PI, 20))
        r, dx = 5.48, 5.25
        a = Math.atan2(Math.sqrt(r * r - dx * dx), dx)
        tres = s > 0 ? arco(0, s * 10.66, r, Math::PI + a, 2 * Math::PI - a, 16) : arco(0, s * 10.66, r, Math::PI - a, a, 16)
        lin.([[-dx, s * 11.95]] + tres + [[dx, s * 11.95]])
        lin.(arco(-1.5, s * 13.55, 3.7, Math::PI, s > 0 ? 1.5 * Math::PI : 0.5 * Math::PI, 8) +
             arco(1.5, s * 13.55, 3.7, s > 0 ? 1.5 * Math::PI : 0.5 * Math::PI, 0.0 + (s > 0 ? 2 * Math::PI : 0), 8), 0.155)
        # arco de microfútbol de 3 × 2 m con escuadras hacia atrás
        y, f = s * 13.55, s * 14.49
        [-1.5, 1.5].each do |x|
          c.(x - 0.05, y - 0.05, x + 0.05, y + 0.05, 0.14, 2.10, 'BET_Linea_Blanca')
          c.(x - 0.03, [y, f].min, x + 0.03, [y, f].max, 0.14, 0.20, 'BET_Baranda')
          pr << [:hexa, 'Arcos y tableros', 'BET_Baranda', Casas.barra([cx + x, cy + y, 2.04], [cx + x, cy + f, 1.83], 0.05, -0.03, 0.03)]
          c.(x - 0.03, f - 0.03, x + 0.03, f + 0.03, 0.14, 1.86, 'BET_Baranda')
        end
        c.(-1.55, y - 0.05, 1.55, y + 0.05, 2.0, 2.10, 'BET_Linea_Blanca')
        c.(-1.5, f - 0.03, 1.5, f + 0.03, 1.80, 1.86, 'BET_Baranda')
        # baloncesto: paral, brazo, tablero y aro
        poste, tablero, aro = s * 14.86, s * 11.06, s * 10.66
        c.(-0.10, poste - 0.10, 0.10, poste + 0.10, 0.12, 3.92, 'BET_Baranda')
        c.(-0.06, [poste, tablero].min, 0.06, [poste, tablero].max, 3.78, 3.90, 'BET_Baranda')
        c.(-0.90, tablero - 0.045, 0.90, tablero + 0.045, 3.00, 4.05, 'BET_Linea_Blanca')
        ap = circulo(0, aro, 0.235, 12)
        ap.each_with_index do |p, i|
          q = ap[(i + 1) % 12]
          pr << [:hexa, 'Arcos y tableros', 'BET_Cancha_Roja', Casas.barra([cx + p[0], cy + p[1], 3.05], [cx + q[0], cy + q[1], 3.05], 0.03, -0.015, 0.015)]
        end
        [-4.65, 4.65].each do |x|
          3.times do |n|
            yg, h = s * (15.12 + 0.55 * n), 0.24 + 0.28 * n
            c.(x - 2.70, yg - 0.285, x + 2.70, yg + 0.285, 0.12, h + 0.12, 'BET_Losa_Concreto', 'Gradas')
          end
        end
      end
      pr
    end

    # Senderos, bancas, juegos, barras, fuentes y cancha del parque.
    def mobiliario(px_a_m)
      m = ->(cx, cy) { px_a_m.(860 + cx / 2.0, 860 + cy / 2.0) }
      pr = []
      caja = ->(g, mat, x, y, w, d, z0, z1) { pr << [:hexa, g, mat, Casas.caja(x - w / 2, y - d / 2, z0, x + w / 2, y + d / 2, z1)] }
      SENDEROS.each_with_index { |s, i| pr.concat(cinta('Senderos', 'BET_Sendero', s.map { |p| m.(*p) }, 2.3, 0.03 + 0.01 * i)) }
      BANCAS.each do |cx, cy|
        x, y = m.(cx, cy)
        [-0.7, 0.7].each { |dx| caja.('Bancas', 'BET_Losa_Concreto', x + dx, y, 0.15, 0.40, 0.03, 0.42) }
        caja.('Bancas', 'BET_Madera_Exterior', x, y, 1.9, 0.47, 0.42, 0.48)
        caja.('Bancas', 'BET_Madera_Exterior', x, y - 0.21, 1.9, 0.06, 0.55, 0.88)
      end
      JUEGOS.each_with_index do |(cx, cy, r), i|
        x, y = m.(cx, cy)
        pr << [:cara, 'Juegos', 'BET_Caucho', poligono_z(circulo(x, y, r / 2.0 * 0.28, 24), 0.025)]
        if i.even? # torre con tobogán
          [-0.7, 0.7].product([-0.7, 0.7]).each { |dx, dy| caja.('Juegos', 'BET_Madera_Exterior', x + dx, y + dy, 0.10, 0.10, 0.03, 2.97) }
          caja.('Juegos', 'BET_Madera_Exterior', x, y, 1.6, 1.6, 1.45, 1.59)
          caja.('Juegos', 'BET_Cancha_Roja', x, y, 2.0, 2.0, 2.97, 3.12)
          pr << [:hexa, 'Juegos', 'BET_Cancha_Verde', Casas.barra([x, y - 0.8, 1.52], [x, y - 2.9, 0.10], 0.62, -0.04, 0.04)]
        else # columpio
          [-1.26, 1.26].each { |dx| caja.('Juegos', 'BET_Baranda', x + dx, y, 0.12, 0.14, 0.03, 2.76) }
          caja.('Juegos', 'BET_Baranda', x, y, 2.7, 0.14, 2.62, 2.76)
          [-0.56, 0.56].each do |dx|
            [-0.3, 0.3].each { |d2| caja.('Juegos', 'BET_Baranda', x + dx + d2, y, 0.035, 0.035, 0.50, 2.62) }
            caja.('Juegos', 'BET_Madera_Exterior', x + dx, y, 0.72, 0.30, 0.45, 0.50)
          end
        end
      end
      BARRAS.each do |cx, cy|
        x, y = m.(cx, cy)
        [-0.9, 0.9].each { |dx| caja.('Gimnasio', 'BET_Baranda', x + dx, y, 0.12, 0.12, 0.04, 2.2) }
        caja.('Gimnasio', 'BET_Baranda', x, y, 1.8, 0.06, 2.14, 2.2)
      end
      FUENTES.each do |cx, cy, r|
        x, y = m.(cx, cy)
        rm = r / 2.0 * 0.28
        pr.concat(prisma('Fuentes', 'BET_Losa_Concreto', circulo(x, y, rm, 20), 0.02, 0.45))
        pr << [:cara, 'Fuentes', 'BET_Agua', poligono_z(circulo(x, y, rm * 0.8, 20), 0.46)]
      end
      pr + prims_cancha(*px_a_m.(*CANCHA[:centro_px]))
    end

    # Árbol tipo (componente BET_Arbol): tronco octogonal y copa facetada de 3,6 m de ancho y 5,2 m
    # de alto. Las copias se escalan; en D5 se pueden reemplazar por árboles de su biblioteca.
    def prims_arbol
      pr = prisma('Tronco', 'BET_Tronco', circulo(0, 0, 0.16, 8), 0.0, 2.6)
      t = (1 + Math.sqrt(5)) / 2
      v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
           [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
      v = v.map { |p| l = Math.sqrt(p.sum { |c| c * c }); p.map { |c| c / l } }
      f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6],
           [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
      medio = {}
      mid = lambda do |a, b|
        medio[[a, b].sort] ||= begin
          p = (0..2).map { |k| (v[a][k] + v[b][k]) / 2 }
          l = Math.sqrt(p.sum { |c| c * c })
          v << p.map { |c| c / l }
          v.size - 1
        end
      end
      f = f.flat_map do |a, b, c|
        ab, bc, ca = mid.(a, b), mid.(b, c), mid.(c, a)
        [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]
      end
      f.each do |tri|
        q = tri.map { |k| [v[k][0] * 1.8, v[k][1] * 1.8, 3.6 + v[k][2] * 1.6] }
        n = Casas.normal(q)
        cg = (0..2).map { |k| q.sum { |p| p[k] } / 3 }
        q.reverse! if n[0] * cg[0] + n[1] * cg[1] + n[2] * (cg[2] - 3.6) < 0
        pr << [:cara, 'Copa', 'BET_Follaje', q]
      end
      pr
    end

    # [x, y, ancho de copa, alto, giro] de cada árbol: parque (posiciones de parque.js), andenes (uno
    # cada dos lotes, frente al antejardín) y zona verde (retícula de 13 m con un desorden fijo, lejos de
    # calles y lotes).
    def arboles(px_a_m, lotes, fr, xs, ys, clase, cp)
      m = ->(cx, cy) { px_a_m.(860 + cx / 2.0, 860 + cy / 2.0) }
      azar = ->(a, b) { ((a * 73_856_093) ^ (b * 19_349_663)) % 1000 / 1000.0 }
      out = ARBOLES.each_with_index.map do |(cx, cy), i|
        r = 3 + ((i * 37) % 10) / 10.0 * 1.6
        [*m.(cx, cy), r * 2, 6.5 + r * 0.6, azar.(i, 7) * 6.28]
      end
      gx, gy, gr = SAMAN
      c = m.(gx, gy)
      big = gr / 2.0 * 0.28
      out << [*c, big * 1.24, 15, 0]
      5.times { |i| a = i * 2 * Math::PI / 5; out << [c[0] + Math.cos(a) * big * 0.45, c[1] + Math.sin(a) * big * 0.45, big * 0.84, 12.5, a] }
      cl = lambda do |x, y|
        i, j = xs.bsearch_index { |v| v > x }, ys.bsearch_index { |v| v > y }
        i && j && i > 0 && j > 0 ? clase[(i - 1) + (j - 1) * (xs.size - 1)] : -1
      end
      lotes.each_with_index do |l, i|
        next unless l['lote'].to_i.even?
        o, ex = fr[i]
        x, y = o[0] + ex[0] * 1.6 + ex[1] * 0.6, o[1] + ex[1] * 1.6 - ex[0] * 0.6
        out << [x, y, 3.2 + azar.(i, 3), 5.0 + azar.(i, 5), azar.(i, 9) * 6.28] if cl.(x, y) == 3
      end
      x0, y0, x1, y1 = xs.first, ys.first, xs.last, ys.last
      (0..((x1 - x0) / 13)).each do |a|
        (0..((y1 - y0) / 13)).each do |b|
          x, y = x0 + 4 + a * 13 + azar.(a, b) * 6, y0 + 4 + b * 13 + azar.(b, a) * 6
          next if Casas.dentro?(cp, x, y) || !cl.(x, y).zero?
          next unless [[4, 0], [-4, 0], [0, 4], [0, -4]].all? { |dx, dy| [0, -1, 5].include?(cl.(x + dx, y + dy)) }
          out << [x, y, 4 + azar.(a + 1, b) * 3, 6 + azar.(a, b + 1) * 4, azar.(a, b + 2) * 6.28]
        end
      end
      out
    end

    def caja_parque(px_a_m)
      caja_de(PARQUE['Parque'].map { |cx, cy| px_a_m.(860 + cx / 2.0, 860 + cy / 2.0) })
    end

    # ------------------------------------------------------------ lotes
    def prims_lotes(lotes, con_casa)
      lotes.each_with_index.flat_map do |l, i|
        g = "Mz #{l['manzana']}"
        q = l['pts'].map { |x, y| [x, y, 0.0] }
        next [[:cara, g, 'BET_Prado', q]] if con_casa[i]
        u = ->(a, b) { d = Math.hypot(b[0] - a[0], b[1] - a[1]); [(b[0] - a[0]) / d, (b[1] - a[1]) / d] }
        dentro = q.each_with_index.map do |p, k|
          s, t = u.(p, q[(k + 1) % 4]), u.(p, q[k - 1])
          [p[0] + 0.10 * (s[0] + t[0]), p[1] + 0.10 * (s[1] + t[1]), 0.0]
        end
        borde = 4.times.map { |k| [:cara, g, 'BET_Anden', [q[k], q[(k + 1) % 4], dentro[(k + 1) % 4], dentro[k]]] }
        borde + [[:cara, g, 'BET_Prado', dentro]]
      end
    end

    # ------------------------------------------------------------ cámaras
    # [nombre, ojo, mira] en metros.
    def camaras(lotes, caja_parque)
      mz = ->(n) { lotes.select { |l| l['manzana'] == n }.map { |l| l['caja'] } }
      union = ->(cs) { [cs.map { |c| c[0] }.min, cs.map { |c| c[1] }.min, cs.map { |c| c[2] }.max, cs.map { |c| c[3] }.max] }
      m5, m8, m2 = union.(mz.(5)), union.(mz.(8)), union.(mz.(2))
      todo = union.(lotes.map { |l| l['caja'] })
      calle_e = (m5[3] + m8[1]) / 2
      pc = [(caja_parque[0] + caja_parque[2]) / 2, (caja_parque[1] + caja_parque[3]) / 2]
      ct = [(todo[0] + todo[2]) / 2, (todo[1] + todo[3]) / 2]
      [['Calle tipo (Calle E)', [m5[0] + 12, m5[3] + 0.6, 1.6], [m5[0] + 80, calle_e, 2.2]],
       ['Locales sobre Calle D', [(m2[0] + m2[2]) / 2 + 14, m2[3] + 15, 1.6], [(m2[0] + m2[2]) / 2 - 4, m2[3], 3.2]],
       ['Aérea del parque', [pc[0] + 70, pc[1] - 75, 55], [pc[0], pc[1], 0]],
       ['Vista general del loteo', [ct[0] - 190, ct[1] - 290, 170], [ct[0] + 10, ct[1] + 30, 0]]]
    end

    # ------------------------------------------------------------ SketchUp
    def construir(model, ruta = RUTA_GEOJSON, casar_todos = CASAR_TODOS)
      t0 = Time.now
      paso = ->(msg) { puts format('[%5.1f s] %s', Time.now - t0, msg); Sketchup.status_text = "Betania: #{msg}" }
      model.start_operation('Betania urbanismo', true)
      Casas.metros!(model)
      mats = Casas.materiales(model)
      defs = CASA.values.to_h { |n| [n, model.definitions[n]] }
      if defs.values.any? { |d| d.nil? || d.entities.size.zero? }
        paso.('creando los componentes de las casas')
        defs = Casas.construir(model)
      end
      capas = CAPAS.to_h { |n| [n, model.layers[n] || model.layers.add(n)] }
      model.entities.grep(Sketchup::Group).select { |g| CAPAS.include?(g.name) }.each(&:erase!)
      raiz = CAPAS.to_h do |n|
        g = model.entities.add_group
        g.name = n
        g.layer = capas[n]
        [n, g]
      end

      lotes = leer(ruta)
      paso.("#{lotes.size} lotes leídos")
      px_a_m = ajuste_px(lotes)
      cp = caja_parque(px_a_m)
      con_casa = lotes.map { |l| CASA.key?(l['tipo']) && (casar_todos || l['estado'] == 'vendido') }

      Casas.emitir(raiz['Lotes'].entities, prims_lotes(lotes, con_casa), mats)
      paso.('lotes dibujados por manzana')

      fr = frentes(lotes)
      n = 0
      lotes.each_with_index do |l, i|
        next unless con_casa[i]
        d = defs[CASA[l['tipo']]]
        t = Betania::TIPOLOGIAS.find { |x| x[:nombre] == d.name }
        origen, ex, frente, fondo = fr[i]
        tr = Geom::Transformation.axes(Geom::Point3d.new(origen[0].m, origen[1].m, 0),
                                       Geom::Vector3d.new(ex[0], ex[1], 0), Geom::Vector3d.new(-ex[1], ex[0], 0),
                                       Geom::Vector3d.new(0, 0, 1)) *
             Geom::Transformation.scaling([1.0, frente / t[:ancho]].min, [1.0, fondo / t[:fondo]].min, 1.0)
        inst = raiz['Casas'].entities.add_instance(d, tr)
        inst.name = l['id'].to_s
        n += 1
        paso.("#{n} casas puestas") if (n % 100).zero?
      end
      paso.("#{n} casas puestas (componentes, no copias)")

      xs, ys, clase = calles(lotes.map { |l| l['caja'] } + [cp])
      paso.('calles encontradas entre las filas de lotes')
      pc = prims_calles(xs, ys, clase, cp)
      Casas.emitir(raiz['Calles'].entities, pc.select { |p| p[1] == 'Asfalto' }, mats)
      Casas.emitir(raiz['Andenes'].entities, pc.select { |p| %w[Andén Sardinel].include?(p[1]) }, mats)
      Casas.emitir(raiz['Parque'].entities, pc.select { |p| p[1] == 'Zona verde' } + prims_parque(px_a_m, cp), mats)
      paso.('calles, andenes, sardinel, parque y cancha dibujados')

      arbol = model.definitions['BET_Arbol'] || model.definitions.add('BET_Arbol')
      arbol.entities.clear!
      Casas.emitir(arbol.entities, prims_arbol, mats)
      lista = arboles(px_a_m, lotes, fr, xs, ys, clase, cp)
      lista.each do |x, y, ancho, alto, giro|
        tr = Geom::Transformation.translation(Geom::Point3d.new(x.m, y.m, 0)) *
             Geom::Transformation.rotation(ORIGIN, Z_AXIS, giro) *
             Geom::Transformation.scaling(ancho / 3.6, ancho / 3.6, alto / 5.2)
        raiz['Árboles'].entities.add_instance(arbol, tr)
      end
      paso.("#{lista.size} árboles puestos (componente BET_Arbol)")

      camaras(lotes, cp).each { |nombre, ojo, mira| Casas.escena(model, nombre, ojo, mira) }
      model.commit_operation
      model.pages.selected_page = model.pages['Vista general del loteo']
      paso.('listo: escenas creadas en Ventana > Escenas')
      { lotes: lotes.size, casas: n }
    rescue StandardError => e
      model.abort_operation
      puts "Betania: error: #{e.message}"
      puts e.backtrace.first(5)
      raise
    end
  end
end

Betania::Urbanismo.construir(Sketchup.active_model) if defined?(Sketchup) && !$betania_libreria
