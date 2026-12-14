"""Texturas HD de las casas del 360.

- Ventanal, puerta y vidrio del patio: los mismos recortes del render oficial
  (recursos/Render_casa_Bifamiliar_y_Unifamiliar_HD.png), ahora a resolución completa,
  ampliados 2x con Lanczos y con un enfoque suave. Las cajas se hallaron por correlación
  con las texturas anteriores, que eran esos recortes reducidos.
- Estuco fino: ruido filtrado por FFT, periódico (sin costuras), casi blanco: el color lo
  pone cada pieza. Se repite cada metro sobre los muros (ver viviendas.js).
- Ambiente 2k: la foto del dron reducida, para reflejos más nítidos en los vidrios.

Uso: python herramientas/texturas_hd.py   (desde betania-360/)
"""
import os
import cv2
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(AQUI, '..', 'img')
RENDER = os.path.join(AQUI, '..', '..', 'recursos', 'Render_casa_Bifamiliar_y_Unifamiliar_HD.png')

hd = cv2.imread(RENDER, cv2.IMREAD_COLOR)
assert hd is not None, 'No se encontró ' + RENDER
CAJAS = {'ventanal': (1261, 355, 491, 266), 'puerta': (1571, 825, 148, 371), 'vidrio-patio': (1293, 817, 208, 334)}
for nombre, (x, y, w, h) in CAJAS.items():
    c = cv2.resize(hd[y:y + h, x:x + w], (w * 2, h * 2), interpolation=cv2.INTER_LANCZOS4)
    c = cv2.addWeighted(c, 1.55, cv2.GaussianBlur(c, (0, 0), 1.3), -.55, 0)
    cv2.imwrite(os.path.join(IMG, nombre + '-hd.webp'), c, [cv2.IMWRITE_WEBP_QUALITY, 90])

N = 512
rng = np.random.default_rng(7)
k = np.hypot(*np.meshgrid(np.fft.fftfreq(N), np.fft.fftfreq(N)))
def filtrado(pasa):
    r = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * pasa))
    return (r - r.mean()) / r.std()
grano = filtrado(np.exp(-(k / .16) ** 2) * (k > .015))   # arena de 2 a 8 mm
mancha = filtrado(np.exp(-(k / .01) ** 2))               # variación suave del pañete
poros = filtrado(np.exp(-(k / .3) ** 2))
v = .925 + .03 * grano + .012 * mancha - .07 * np.clip(-poros - 2.4, 0, 1)
gris = np.clip(v * 255, 0, 255).astype(np.uint8)
cv2.imwrite(os.path.join(IMG, 'estuco-hd.webp'), cv2.merge([gris] * 3), [cv2.IMWRITE_WEBP_QUALITY, 88])

pano = cv2.imread(os.path.join(IMG, 'pano_8k.jpg'), cv2.IMREAD_COLOR)
cv2.imwrite(os.path.join(IMG, 'ambiente-2k.jpg'), cv2.resize(pano, (2048, 1024), interpolation=cv2.INTER_AREA),
            [cv2.IMWRITE_JPEG_QUALITY, 86])
print('listo')
