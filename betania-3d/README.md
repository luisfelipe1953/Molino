# Betania Residencial — Visor 3D de lotes (prototipo)

Visor web con CesiumJS que muestra los lotes de Betania sobre su ubicación real (Río Claro, Jamundí),
coloreados por estado. Es el primer paso del proyecto nuevo: aquí se prueba que el plano calza con el
terreno antes de producir órbitas, videos y 360°.

## Cómo abrirlo

Con Laragon encendido: <http://localhost/urbanizacion/betania-3d/>
(También abre con doble clic en `index.html`, pero algunos navegadores bloquean partes de Cesium desde `file://`.)

Esta carpeta es independiente del proyecto de Las Palmas: se puede mover tal cual a `C:\laragon\www\betania-3d`.

## Bases de mapa (`config.js`)

| Llaves en `config.js` | Qué se ve |
|---|---|
| Ninguna | Satélite plano (Esri). Sin relieve. |
| `CESIUM_ION_TOKEN` | Satélite + relieve real: valle y Farallones. Token gratis en ion.cesium.com. |
| `GOOGLE_MAPS_API_KEY` | Entorno 3D fotorrealista de Google. Cobra por sesión después de la cuota gratis y obliga a mostrar el logo de Google. |

`AJUSTE_ESTE_M` / `AJUSTE_NORTE_M` mueven todos los lotes unos metros si con otra base quedan corridos.

## Datos

- `data.js` (lo que usa el visor) y `lotes_betania.geojson` (lo mismo, para QGIS, Unreal o Laravel).
- 834 unidades: 799 lotes de vivienda + 35 locales (manzanas 1 y 2).
- Estado tomado del plano: círculo de color = **vendido**; número sin color = **disponible**;
  zona rosada "Zona reservada" = **reservado**.
- `px` guarda la caja del lote en píxeles del plano (2576 × 2409) para el plano 2D con Leaflet.
- Georreferencia: el plano está a escala y orientado al norte; 0,28 m por píxel. Se ajustó con las
  calles ya trazadas de la etapa roja (error < 0,5 m) y se comprobó con la vía férrea.

## Regenerar si cambia el plano

`herramientas/` tiene los scripts (Python + numpy/scipy/Pillow): `zones.py` → `lots.py` → `build_data.py`.
Si el plano nuevo cambia de tamaño o encuadre hay que rehacer la georreferencia (`georef.json`).

## Etapas

Roja = Etapa 1 · Azul = Etapa 2 · Amarilla = Etapa 3 · Morada = Etapa 4 · Naranja = Etapa 5 · Rosada = Zona reservada.
Los botones de etapa atenúan el resto, dibujan el contorno de la etapa y mueven la vista para encuadrarla.
