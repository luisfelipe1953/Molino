// node herramientas/prueba_sol.mjs  (desde betania-360/)
// Compara el sol calculado con el medido en la foto del dron (26-jun-2026, 9:47 a. m.; data360.js
// trae ese sol: rumbo 54,7°, altura 51,7°) y revisa que amanezca hacia las 6:00 todo el año.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// sol.js es un módulo del navegador; sin package.json, node lo cargaría como CommonJS.
const fuente = readFileSync(new URL('../sol.js', import.meta.url), 'utf8');
const { solLocal } = await import('data:text/javascript,' + encodeURIComponent(fuente));

const grados = r => r * 180 / Math.PI;
// Con rumbo 0, +z apunta al norte y +x al oeste.
const [x, y, z] = solLocal(9 * 60 + 47, 0, new Date(2026, 5, 26));
assert.ok(Math.abs(grados(Math.atan2(-x, z)) - 54.7) < 3, 'rumbo del sol: ' + grados(Math.atan2(-x, z)));
assert.ok(Math.abs(grados(Math.asin(y)) - 51.7) < 3, 'altura del sol: ' + grados(Math.asin(y)));
// Girar el lote no cambia la altura y rota el sol en el sentido contrario.
const [xg, yg, zg] = solLocal(9 * 60 + 47, 90, new Date(2026, 5, 26));
assert.ok(Math.abs(yg - y) < 1e-12 && Math.abs(grados(Math.atan2(-xg, zg)) - (54.7 - 90)) < 3, 'rumbo del lote');
for (const mes of [0, 3, 6, 9]) {
  const fecha = new Date(2026, mes, 15);
  assert.ok(solLocal(5 * 60 + 35, 0, fecha)[1] < 0 && solLocal(6 * 60 + 35, 0, fecha)[1] > 0, 'amanecer en el mes ' + (mes + 1));
}
console.log('sol: ok');
