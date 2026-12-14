// Configuración del visor 3D de Betania Residencial.
// Sin llaves funciona con imagen satelital plana (Esri World Imagery).
window.BETANIA_CONFIG = {
  // Opcional: token gratuito de https://ion.cesium.com (Access Tokens).
  // Activa el relieve real (Farallones, valle) con Cesium World Terrain.
  CESIUM_ION_TOKEN: '',

  // Opcional: API key de Google Maps Platform con "Map Tiles API" habilitada.
  // Activa el entorno 3D fotorrealista (Photorealistic 3D Tiles).
  // Ojo: cobra por sesión después de la cuota gratuita y exige mostrar el logo de Google.
  GOOGLE_MAPS_API_KEY: '',

  // Ajuste fino si los lotes quedan corridos respecto a la imagen (en metros).
  // Positivo = mover hacia el este / hacia el norte.
  AJUSTE_ESTE_M: 0,
  AJUSTE_NORTE_M: 0,

  // Datos de contacto para el botón de la ficha (vacío = botón oculto).
  WHATSAPP: '', // ej. '573001234567'
};
