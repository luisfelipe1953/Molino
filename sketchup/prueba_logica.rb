# encoding: UTF-8
# Prueba de la parte de cálculo, sin SketchUp:  ruby prueba_logica.rb
$betania_libreria = true
load File.join(__dir__, 'urbanismo.rb')
include Betania

Betania::TIPOLOGIAS.each do |t|
  pr = Casas.primitivas(t)
  caras = Casas.caras(pr)
  raise "#{t[:nombre]}: #{caras} caras" unless caras.between?(100, 5000)
  pr.each do |tipo, _, mat, pts|
    raise "material desconocido #{mat}" unless Betania::MATERIALES.key?(mat)
    (tipo == :hexa ? pts : [pts]).each { |q| raise "cara sin área en #{t[:nombre]}" if Casas.normal(q).map(&:abs).sum < 1e-9 }
  end
  puts format('ok %-22s %4d caras', t[:nombre], caras)
end

t0 = Time.now
lotes = Urbanismo.leer(RUTA_GEOJSON)
raise "lotes: #{lotes.size}" unless lotes.size == 834
fr = Urbanismo.frentes(lotes)
eje = ->(id) { fr[lotes.index { |l| l['id'] == id }][1].map { |v| v.round(2) } }
{ 'M01-L01' => [-1.0, 0.0], 'M04-L01' => [1.0, 0.0], 'M18-L05' => [1.0, 0.0], 'M23-L03' => [-1.0, 0.0], 'M33-L02' => [1.0, 0.0] }.each do |id, esperado|
  raise "frente de #{id}: #{eje.(id)} (esperado #{esperado})" unless eje.(id) == esperado
end
puts "ok frentes (#{(Time.now - t0).round(1)} s)"

px = Urbanismo.ajuste_px(lotes)
cp = Urbanismo.caja_parque(px)
t0 = Time.now
xs, ys, clase = Urbanismo.calles(lotes.map { |l| l['caja'] } + [cp])
en = ->(x, y) { clase[(xs.bsearch_index { |v| v > x } - 1) + (ys.bsearch_index { |v| v > y } - 1) * (xs.size - 1)] }
m = ->(n) { c = lotes.select { |l| l['manzana'] == n }.map { |l| l['caja'] }; [c.map { |a| a[0] }.min, c.map { |a| a[1] }.min, c.map { |a| a[2] }.max, c.map { |a| a[3] }.max] }
m2, m5, m18 = m.(2), m.(5), m.(18)
raise 'Calle D sin asfalto' unless en.((m2[0] + m2[2]) / 2, m2[3] + 8) == 4
raise 'Calle D sin andén' unless en.((m2[0] + m2[2]) / 2, m2[3] + 0.6) == 3
raise 'detrás de la Mz 18 no hay calle' unless en.((m18[0] + m18[2]) / 2, m18[3] + 2.5) == 0
raise 'Calle A\' sin asfalto' unless en.(m5[0] - 5, (m5[1] + m5[3]) / 2) == 4
m3 = m.(3)
raise 'falta el retorno al final de la Calle D' unless en.(m3[2] + 13, m3[3] + 8.9) == 4 && en.(m3[2] + 7.7, m3[3] + 8.9).zero?
raise 'la zona verde sigue siendo un cuadrado' unless clase.include?(5)
puts "ok calles (#{(Time.now - t0).round(1)} s, #{xs.size}x#{ys.size} celdas)"

if ARGV[0]
  require 'json'
  con_casa = lotes.map { |l| l['estado'] == 'vendido' }
  out = { lotes: Urbanismo.prims_lotes(lotes, con_casa), calles: Urbanismo.prims_calles(xs, ys, clase, cp),
          parque: Urbanismo.prims_parque(px, cp), frentes: fr, con_casa: con_casa,
          camaras: Urbanismo.camaras(lotes, cp) }
  File.write(ARGV[0], JSON.generate(out))
  puts "caras urbanismo: #{out[:lotes].size + out[:calles].size + out[:parque].size}"
end

pq = Urbanismo.prims_parque(px, cp)
raise 'hexaedro sin orientar' unless pq.all? { |t, _, _, q| t != :hexa || q.size == 6 }
raise 'cancha incompleta' unless %w[Piso Líneas Arcos\ y\ tableros Gradas].all? { |g| pq.any? { |p| p[1] == g } }
arb = Urbanismo.arboles(px, lotes, fr, xs, ys, clase, cp)
raise "árboles: #{arb.size}" unless arb.size.between?(300, 2500)
copa = Urbanismo.prims_arbol
raise "árbol: #{copa.size} caras" unless copa.size < 200
puts "ok parque (#{pq.size} piezas) y #{arb.size} árboles de #{copa.size} caras"
