"""Genera ../lugares.js: lugares reales del entorno puestos en el marco calibrado de la foto 360°.

Mismo cálculo que export360.py (to3) con los parámetros de pano_params.json. Coordenadas de
OpenStreetMap (Nominatim), revisadas sobre la foto: cada etiqueta cae sobre su lugar.
Uso: python lugares.py
"""
import json, math, re
from pathlib import Path

aqui = Path(__file__).parent
yaw, h, tn, te, de, dn = json.loads((aqui / 'pano_params.json').read_text())
lat0, lon0 = 3.224588798, -76.558197361
kx = 111320 * math.cos(math.radians(lat0)); ky = 110574

# nombre, distancia visible (sí/no), lat, lon, altura sobre el terreno del dron (m), largo del palito (px)
LUGARES = [
    ('Jamundí', True, 3.2618357, -76.5407975, 0, 70),
    ('Hospital Piloto', True, 3.2571925, -76.5443505, 0, 30),
    ('Alfaguara', True, 3.2597786, -76.5588716, 0, 30),
    ('Cali', True, 3.4108435, -76.5812127, 0, 56),
    ('Potrerito', True, 3.2284486, -76.5822762, 0, 34),
    ('Farallones de Cali', False, 3.3341176, -76.6396063, 700, 40),  # ladera del parque, sobre la cordillera
    ('Río Claro', True, 3.2054824, -76.5441088, 0, 28),
    ('Vía Jamundí – Robles', False, 3.2234929, -76.5634305, 0, 26),
]


def to3(lat, lon, alt=0):
    e = (lon - lon0) * kx - de; n = (lat - lat0) * ky - dn; z = -h + alt
    a = math.radians(tn); b = math.radians(te)
    n, z = n * math.cos(a) - z * math.sin(a), n * math.sin(a) + z * math.cos(a)
    e, z = e * math.cos(b) - z * math.sin(b), e * math.sin(b) + z * math.cos(b)
    Y = math.radians(yaw)
    return [round(n * math.cos(Y) + e * math.sin(Y), 1), round(z, 1), round(e * math.cos(Y) - n * math.sin(Y), 1)]


# distancias desde el centro del proyecto (promedio de los contornos de las etapas)
datos = (aqui / '../../betania-3d/data.js').read_text(encoding='utf-8')
secciones = json.loads(re.search(r'BETANIA_SECCIONES\s*=\s*(\[.*?\]);', datos, re.S).group(1))
puntos = [p for s in secciones for p in s['ll']]
clon = sum(p[0] for p in puntos) / len(puntos); clat = sum(p[1] for p in puntos) / len(puntos)


def distancia(lat, lon):
    m = math.hypot((lon - clon) * kx, (lat - clat) * ky)
    return f'{round(m, -2):.0f} m' if m < 1000 else f'{m / 1000:.1f} km'.replace('.', ',')


salida = [dict(n=n, d=distancia(la, lo) if ver else '', p=to3(la, lo, alt), alto=alto) for n, ver, la, lo, alt, alto in LUGARES]
assert all(abs(math.hypot(q['p'][0], q['p'][2])) > 300 for q in salida)  # todos lejos del dron: no son puntos del proyecto
(aqui / '../lugares.js').write_text('// Generado por herramientas/lugares.py\nwindow.BETANIA_LUGARES=' +
                                    json.dumps(salida, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
for q in salida: print(q['n'], q['d'], q['p'])
