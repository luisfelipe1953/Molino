# Betania Residencial — Vista 360° del dron con lotes (prototipo)

La foto 360° real del dron (DJI Mini 4 Pro, 26-jun-2026, 252 m de altura) es el fondo, y encima
Three.js dibuja los lotes en 3D, clicables y por estado, y opcionalmente las casas en los lotes
vendidos (volúmenes ilustrativos con la sombra del sol de la foto).

Abrir con Laragon: <http://localhost/molino/betania-360/>

## Cómo calza

Los lotes están en metros reales, en el mismo marco que la foto. La foto trae en sus metadatos el
GPS, la altura y el rumbo del dron. Con eso, más un ajuste fino contra las calles pavimentadas de la
etapa roja, quedó:

| Parámetro | Valor |
|---|---|
| Rumbo del centro de la foto | −1,46° |
| Altura sobre el terreno | 249,3 m (el dron reportó 252,4 m) |
| Inclinación | 0,67° / −0,89° |
| Corrección GPS | −8,0 m este, +3,1 m norte |

Las calles de la etapa roja y la Calle B' calzan casi exacto. En el oriente (etapas azul y amarilla)
el terreno solo está descapotado; confirmar en obra que la explanación sigue el plano.

Si se toma otra 360° desde otro punto, hay que repetir la calibración (scripts en `betania-3d/herramientas`
+ `herramientas/` de esta carpeta).

## Archivos

- `img/pano_8k.jpg` (escritorio) y `img/pano_4k.jpg` (celulares).
- `data360.js`: lotes con sus esquinas en el marco de la foto (x, y, z en metros), estado, zona, frente.
- `config.js`: WhatsApp, vista inicial, altura de casas.
- Teclas: H oculta controles, Esc cierra la ficha.

## Etapas

Roja = Etapa 1 · Azul = Etapa 2 · Amarilla = Etapa 3 · Morada = Etapa 4 · Naranja = Etapa 5 · Rosada = Zona reservada.
Los botones de etapa atenúan el resto, dibujan el contorno de la etapa y mueven la vista para encuadrarla.

## Parque

`parque.js` construye el parque del plano: cancha múltiple con arcos y gradería, gimnasio al aire libre,
juegos infantiles, fuentes, senderos, bancas, 24 árboles y el samán central, y el letrero del Área 3 de
futuro desarrollo (1.800 m²). Todo se define en píxeles del plano y se lleva a la foto con `BETANIA_PX_A_3D`.
