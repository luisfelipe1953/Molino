// Posición del sol en Jamundí (3,26° N, 76,54° O), con la hora del reloj de Colombia (UTC−5).
// minutos: hora en minutos desde la medianoche. rumbo: azimut, en grados desde el norte, del eje +z
// del modelo (del frente al fondo del lote). Devuelve [x, y, z], la dirección hacia el sol en ese
// marco, con +y hacia arriba. Prueba: node herramientas/prueba_sol.mjs
const RAD = Math.PI / 180, LATITUD = 3.26 * RAD, LONGITUD = -76.54;
export function solLocal(minutos, rumbo, fecha = new Date()) {
  const dia = (fecha - new Date(fecha.getFullYear(), 0, 0)) / 864e5;
  const b = 2 * Math.PI * (dia - 81) / 365, declinacion = 23.44 * RAD * Math.sin(b);
  const ecuacion = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b); // minutos
  const horario = ((minutos + 4 * (LONGITUD + 75) + ecuacion) / 60 - 12) * 15 * RAD;
  const este = -Math.cos(declinacion) * Math.sin(horario);
  const norte = Math.sin(declinacion) * Math.cos(LATITUD) - Math.cos(declinacion) * Math.cos(horario) * Math.sin(LATITUD);
  const arriba = Math.sin(declinacion) * Math.sin(LATITUD) + Math.cos(declinacion) * Math.cos(horario) * Math.cos(LATITUD);
  const giro = Math.atan2(este, norte) - rumbo * RAD, plano = Math.hypot(este, norte);
  return [-plano * Math.sin(giro), arriba, plano * Math.cos(giro)];
}
