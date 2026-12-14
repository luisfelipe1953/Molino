"""Redibuja en SVG los planos de las tipologías a partir de las láminas del brochure.

Las coordenadas están en píxeles de las imágenes del brochure (Brochure_Informativo_Betania.pdf,
págs. 8, 13, 17 y 18) y se pasan a centímetros con el recuadro exterior de cada plano.
Los muros salen solos: el fondo oscuro que queda entre espacios. Uso: python generar.py
"""
from pathlib import Path
import json

MURO, TINTA, GRIS = '#173b35', '#173b35', '#53675f'
COLOR = {'interior': '#fbfaf5', 'humedo': '#e9efea', 'closet': '#e6dccb', 'verde': '#d8e6bd',
         'piso': '#e4e2d9', 'vacio': '#eef0e6', 'escalera': '#f1efe8'}


def p1(dx=0, patio='verde'):
    """Mitad trasera común a los dos pisos del bifamiliar (dx: desplazamiento del segundo plano)."""
    z = [('interior', 160, 50, 246, 168), ('closet', 160, 50, 246, 70), ('humedo', 160, 172, 203, 256),
         ('humedo', 207, 172, 248, 256), ('humedo', 253, 50, 308, 128), (patio, 308, 50, 368, 128),
         ('interior', 253, 133, 368, 380), ('interior', 253, 128, 280, 133),
         ('interior', 160, 262, 247, 380), ('closet', 160, 262, 247, 282)]
    a = [(246, 138, 253, 166), (162, 168, 185, 172), (248, 175, 253, 200), (247, 270, 253, 300)]
    t = [(203, 135, 'Alcoba principal', '3,52 × 2,75'), (181, 215, 'Baño', '2,39 × 1,30'),
         (228, 215, 'Baño', '2,39 × 1,32'), (280, 95, 'Zona de\nropas', '2,52 × 1,68'),
         (338, 95, 'Patio' if patio == 'verde' else 'Vacío', '2,52 × 1,68' if patio == 'verde' else 'sobre el patio'),
         (310, 180, 'Cocina', '2,65 × 2,18'), (310, 235, 'Comedor', '3,50 × 1,47'),
         (310, 320, 'Sala de estar', '3,50 × 3,29'), (203, 340, 'Alcoba 2', '3,50 × 2,75')]
    mover = lambda r: (r[0] + dx, r[1], r[2] + dx, r[3])
    return ([(k, *mover(r)) for k, *r in z], [mover(r) for r in a], [(x + dx, y, n, d) for x, y, n, d in t])


bi1z, bi1a, bi1t = p1()
bi2z, bi2a, bi2t = p1(300, 'vacio')
# Local: la misma caja de 6,70 × 10,00 en las tres láminas (coordenadas de la pág. 17, primer piso).
LOCAL = dict(caja=(22, 18, 308, 445), tam=(670, 1000), muros=[(22, 18, 308, 445)], columnas=[(160, 200, 176, 212)])

PLANOS = {
    'unifamiliar-1': dict(
        caja=(160, 42, 391, 565), tam=(670, 1500), muros=[(160, 42, 391, 565)],
        zonas=[('verde', 165, 48, 266, 133), ('humedo', 272, 48, 386, 131), ('interior', 165, 138, 386, 228),
               ('interior', 165, 228, 275, 388), ('interior', 165, 388, 265, 471), ('interior', 275, 333, 386, 386),
               ('humedo', 280, 234, 322, 280), ('piso', 272, 391, 386, 565), ('verde', 165, 477, 272, 565),
               ('piso', 232, 477, 262, 565)],
        escaleras=[(330, 234, 386, 325, 'h'), (275, 285, 330, 325, 'v')],
        aberturas=[(175, 133, 255, 138), (300, 131, 345, 138), (275, 252, 280, 272), (235, 471, 262, 477)],
        ventanas=[(175, 471, 228, 477)],
        textos=[(215, 90, 'Patio', '2,93 × 2,50'), (329, 90, 'Zona de\nropas', '3,31 × 2,50'),
                (322, 190, 'Cocina', '3,46 × 2,67'), (215, 255, 'Comedor', '2,93 × 2,82'),
                (215, 330, 'Sala de estar', '4,32 × 2,93'), (330, 360, 'Estudio', '3,46 × 1,88'),
                (301, 257, 'Baño', '1,20 × 1,25'), (329, 470, 'Garaje', ''), (198, 522, 'Antejardín', ''),
                (247, 545, 'Acceso', '')]),
    'unifamiliar-2': dict(
        caja=(473, 42, 705, 565), tam=(670, 1500), muros=[(473, 42, 705, 505)],
        zonas=[('vacio', 480, 48, 580, 133), ('interior', 586, 48, 698, 172), ('closet', 586, 48, 698, 68),
               ('humedo', 586, 177, 698, 232), ('interior', 480, 140, 580, 264), ('interior', 537, 240, 580, 368),
               ('interior', 580, 240, 590, 322), ('humedo', 480, 268, 530, 368), ('interior', 480, 372, 578, 498),
               ('closet', 480, 372, 533, 392), ('interior', 586, 330, 698, 470), ('closet', 622, 330, 698, 350),
               ('piso', 586, 476, 698, 498)],
        escaleras=[(590, 240, 698, 322, 'h')],
        aberturas=[(580, 140, 586, 170), (668, 172, 696, 177), (505, 264, 528, 268), (540, 368, 575, 372),
                   (580, 335, 586, 362), (600, 470, 690, 476)],
        ventanas=[(500, 133, 560, 140), (580, 70, 586, 120), (495, 498, 565, 505)],
        textos=[(530, 90, 'Vacío', 'sobre el patio'), (642, 110, 'Alcoba principal', '3,31 × 3,64'),
                (642, 205, 'Baño principal', '3,31 × 1,52'), (528, 205, 'Sala de TV', '3,46 × 1,88'),
                (505, 318, 'Baño', '2,83 × 1,48'), (529, 440, 'Alcoba 3', '3,63 × 2,95'),
                (642, 405, 'Alcoba 2', '4,00 × 3,31'), (642, 488, 'Balcón', '')]),
    'bifamiliar-1': dict(
        caja=(153, 43, 375, 560), tam=(670, 1500), muros=[(153, 43, 375, 560)],
        zonas=bi1z + [('verde', 160, 472, 253, 560), ('piso', 253, 387, 285, 560), ('piso', 285, 387, 368, 560)],
        escaleras=[(160, 387, 247, 472, 'h')],
        aberturas=bi1a + [(257, 380, 285, 387)],
        ventanas=[(175, 380, 240, 387), (290, 380, 365, 387)],
        textos=bi1t + [(203, 430, 'Escalera', 'sube al 2.º piso'), (206, 520, 'Antejardín', ''),
                       (326, 475, 'Garaje', ''), (269, 520, 'Acceso', '')]),
    'bifamiliar-2': dict(
        caja=(453, 43, 675, 560), tam=(670, 1500), muros=[(453, 43, 675, 470), (545, 470, 675, 495)],
        zonas=bi2z + [('interior', 545, 387, 585, 490), ('interior', 592, 380, 668, 488)],
        escaleras=[(460, 387, 545, 470, 'h')],
        aberturas=bi2a + [(555, 380, 585, 387)],
        ventanas=[(475, 380, 540, 387), (600, 488, 665, 495)],
        textos=bi2t + [(630, 440, 'Estudio', '3,07 × 2,35'), (503, 430, 'Escalera', 'llega del 1.er piso')]),
    'local-altillo-1': dict(
        LOCAL, zonas=[('interior', 28, 23, 303, 202), ('interior', 85, 202, 303, 440), ('interior', 28, 395, 85, 440)],
        escaleras=[(30, 210, 78, 392, 'h')], aberturas=[(30, 440, 75, 445)],
        ventanas=[(122, 440, 160, 445), (176, 440, 303, 445)],
        textos=[(190, 300, 'Local', '6,40 × 9,70')]),
    'local-altillo-2': dict(
        LOCAL, zonas=[('interior', 28, 23, 303, 202), ('vacio', 85, 202, 303, 440), ('vacio', 28, 395, 85, 440)],
        escaleras=[(30, 210, 78, 392, 'h')], aberturas=[], ventanas=[],
        textos=[(165, 110, 'Altillo', '6,40 × 4,41'), (190, 320, 'Doble altura', '6,40 × 5,32')]),
    'local-apto-1': dict(
        LOCAL, zonas=[('interior', 28, 23, 303, 202), ('interior', 85, 202, 303, 440), ('interior', 28, 395, 78, 440)],
        escaleras=[(30, 210, 78, 392, 'h')], aberturas=[(32, 440, 74, 445), (122, 440, 160, 445)],
        ventanas=[(176, 440, 303, 445)],
        textos=[(190, 300, 'Local', '6,40 × 9,70'), (53, 418, 'Acceso', 'apto.')]),
    'local-apto-2': dict(
        caja=(25, 21, 310, 444), tam=(670, 1000), muros=[(25, 21, 310, 444)],
        zonas=[('humedo', 32, 27, 144, 87), ('interior', 176, 27, 303, 143), ('closet', 150, 27, 176, 88),
               ('interior', 32, 95, 170, 205), ('interior', 150, 92, 172, 143), ('interior', 82, 205, 170, 288),
               ('humedo', 175, 148, 245, 285), ('humedo', 170, 205, 175, 285), ('humedo', 250, 148, 305, 285),
               ('closet', 85, 292, 132, 372), ('interior', 132, 292, 305, 440), ('humedo', 32, 378, 126, 440)],
        escaleras=[(32, 205, 80, 372, 'h')],
        aberturas=[(172, 105, 176, 142), (118, 87, 140, 95), (135, 288, 168, 292), (126, 395, 132, 435),
                   (245, 160, 250, 200)],
        ventanas=[(200, 21, 280, 27), (40, 440, 110, 444), (180, 440, 290, 444)],
        textos=[(88, 57, 'Baño', '2,63 × 1,40'), (240, 85, 'Alcoba 2', '3,62 × 2,73'),
                (115, 150, 'Sala-comedor', '4,56 × 3,23'), (210, 240, 'Cocina', '3,23 × 1,65'),
                (278, 210, 'Zona de\nropas', '2,52 × 1,68'), (108, 325, 'Vestier', '1,89 × 0,86'),
                (218, 370, 'Alcoba principal', '4,06 × 3,50'), (79, 410, 'Baño', '2,21 × 1,41')]),
}


def svg(p):
    x0, y0, x1, y1 = p['caja']
    W, H = p['tam']
    a = lambda v: round(v / 5) * 5  # a la retícula de 5 cm
    X = lambda px: a((px - x0) / (x1 - x0) * W)
    Y = lambda py: a((py - y0) / (y1 - y0) * H)

    def rect(r, color, extra=''):
        x, y = X(r[0]), Y(r[1])
        return f'<rect x="{x}" y="{y}" width="{X(r[2]) - x}" height="{Y(r[3]) - y}" fill="{color}"{extra}/>'

    s = [rect(r, MURO) for r in p['muros']]
    zonas = p['zonas'] + [('interior', *r) for r in p['aberturas']] + [('escalera', *r[:4]) for r in p['escaleras']]
    for k in COLOR:  # un solo trazado por color: rectángulos sueltos dejan costuras al rasterizar
        d = ''.join(f'M{X(r[0])} {Y(r[1])}H{X(r[2])}V{Y(r[3])}H{X(r[0])}Z' for kk, *r in zonas if kk == k)
        if d:
            s.append(f'<path d="{d}" fill="{COLOR[k]}" stroke="{COLOR[k]}" stroke-width="1.5"/>')
    for k, *r in p['zonas']:
        if k == 'vacio':  # cruz de vacío, como en los planos
            s.append(f'<path d="M{X(r[0])} {Y(r[1])}L{X(r[2])} {Y(r[3])}M{X(r[2])} {Y(r[1])}L{X(r[0])} {Y(r[3])}" '
                     f'stroke="#aab5a6" stroke-width="2" stroke-dasharray="10 8"/>')
    for *r, sentido in p['escaleras']:
        ax, ay, bx, by = X(r[0]), Y(r[1]), X(r[2]), Y(r[3])
        pasos = range(ay + 28, by, 28) if sentido == 'h' else range(ax + 28, bx, 28)
        d = ''.join(f'M{ax} {v}H{bx}' if sentido == 'h' else f'M{v} {ay}V{by}' for v in pasos)
        s.append(f'<path d="{d}" stroke="#a7b1a4" stroke-width="2"/>')
    s += [rect(r, '#c9ddd6', ' stroke="#173b35" stroke-width="1.5"') for r in p['ventanas']]
    s += [rect(r, MURO) for r in p.get('columnas', [])]
    for px, py, nombre, medida in p['textos']:
        lineas = nombre.split('\n')
        y = Y(py) - (len(lineas) - 1) * 13 - (10 if medida else 0)
        spans = ''.join(f'<tspan x="{X(px)}" dy="{0 if i == 0 else 26}">{l}</tspan>' for i, l in enumerate(lineas))
        s.append(f'<text x="{X(px)}" y="{y}" class="n">{spans}</text>')
        if medida:
            s.append(f'<text x="{X(px)}" y="{y + (len(lineas) - 1) * 26 + 22}" class="m">{medida}</text>')
    m = lambda v: f'{v / 100:.2f}'.replace('.', ',') + ' m'
    s.append(f'<path d="M0 {H + 40}H{W}M0 {H + 30}v20M{W} {H + 30}v20M{W + 40} 0V{H}M{W + 30} 0h20M{W + 30} {H}h20" '
             f'stroke="{GRIS}" stroke-width="2"/>')
    s.append(f'<text x="{W / 2}" y="{H + 75}" class="c">{m(W)}</text>')
    s.append(f'<text x="{W + 75}" y="{H / 2}" class="c" transform="rotate(-90 {W + 75} {H / 2})">{m(H)}</text>')
    estilo = (f'text{{font-family:Inter,"Segoe UI",sans-serif;text-anchor:middle;fill:{TINTA}}}'
              f'.n{{font-size:24px;font-weight:600}}.m{{font-size:17px;fill:{GRIS}}}.c{{font-size:22px;fill:{GRIS}}}')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 {W + 120} {H + 120}" '
            f'width="{(W + 120) // 2}" height="{(H + 120) // 2}"><style>{estilo}</style>' + ''.join(s) + '</svg>\n')


def maqueta(p):
    """Rectángulos de cada planta en centímetros, con la misma retícula del SVG."""
    x0, y0, x1, y1 = p['caja']
    w, h = p['tam']
    def punto(x, y):
        return [round((x-x0) * w / (x1-x0) / 5)*5, round((y-y0) * h / (y1-y0) / 5)*5]
    def caja(x, y, u, v):
        return punto(x, y) + punto(u, v)
    return {
        'losas': [caja(*r) for r in p['muros']],
        'zonas': [[k, *caja(*r)] for k, *r in p['zonas']],
        'puertas': [caja(*r) for r in p['aberturas']],
        'ventanas': [caja(*r) for r in p['ventanas']],
        'escaleras': [[s, *caja(*r)] for *r, s in p['escaleras']],
        'columnas': [caja(*r) for r in p.get('columnas', [])],
        'espacios': [[n.replace('\n',' '), d, *punto(x,y)] for x, y, n, d in p['textos']]
    }


if __name__ == '__main__':
    aqui = Path(__file__).parent
    datos = {nombre: maqueta(plano) for nombre, plano in PLANOS.items()}
    (aqui / 'plantas.js').write_text('// Generado con generar.py. Unidades en cm.\nexport default ' +
                                    json.dumps(datos, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
    for nombre, plano in PLANOS.items():
        (aqui / f'{nombre}.svg').write_text(svg(plano), encoding='utf-8')
        print(nombre)
