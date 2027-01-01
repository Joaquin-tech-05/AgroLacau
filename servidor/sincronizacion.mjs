// Lógica del servidor de datos compartidos. La usan la función de Netlify y el servidor local.
// GET  /api/datos → devuelve los datos del equipo.
// POST /api/datos → recibe los datos de un teléfono, los combina con los guardados y devuelve el resultado.
import combinar from '../public/combinar.js';
import stock from '../public/stock.js';

var CLAVE_BLOB = 'datos';
var INTENTOS = 5;

// La clave no distingue mayúsculas ni espacios al principio o al final (el teclado del celular
// suele poner la primera letra en mayúscula). Llega codificada para admitir ñ y tildes.
function normalizarClave(clave) {
  try { clave = decodeURIComponent(clave || ''); } catch (e) { /* ya venía sin codificar */ }
  return clave.trim().toLowerCase();
}

function respuesta(estado, cuerpo, version) {
  var headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (version) headers['X-Version'] = version;
  // 304: "no cambió nada desde tu última versión", sin cuerpo.
  return new Response(estado === 304 ? null : JSON.stringify(cuerpo), { status: estado, headers: headers });
}

// Clave del equipo correcta (o la respuesta de error que corresponde).
export function verificarClave(req, claveEquipo) {
  if (!claveEquipo || !normalizarClave(claveEquipo)) {
    return respuesta(500, { error: 'Falta configurar la variable AGROLACAU_CLAVE en Netlify.' });
  }
  if (normalizarClave(req.headers.get('x-clave')) !== normalizarClave(claveEquipo)) {
    return respuesta(401, { error: 'Clave incorrecta.' });
  }
  return null;
}

export { respuesta };

// Productos que quedaron por debajo de su mínimo con este cambio (antes no lo estaban).
function nuevosBajos(antes, despues) {
  var ya = {};
  stock.productosBajos(antes || {}).forEach(function (b) { ya[b.producto.id] = true; });
  return stock.productosBajos(despues).filter(function (b) { return !ya[b.producto.id]; });
}

// opciones.alBajarStock(lista): se llama cuando uno o más productos quedan bajo su mínimo (para avisar).
export async function manejar(req, store, claveEquipo, opciones) {
  if (!claveEquipo || !normalizarClave(claveEquipo)) {
    return respuesta(500, { error: 'Falta configurar la variable AGROLACAU_CLAVE en Netlify.' });
  }
  if (normalizarClave(req.headers.get('x-clave')) !== normalizarClave(claveEquipo)) {
    return respuesta(401, { error: 'Clave incorrecta.' });
  }

  if (req.method === 'GET') {
    var guardado = await store.getWithMetadata(CLAVE_BLOB, { type: 'json' });
    var version = guardado && guardado.etag;
    // El teléfono manda la versión que ya tiene: si es la misma, no se descargan los datos otra vez.
    if (version && req.headers.get('x-version') === version) return respuesta(304, null, version);
    return respuesta(200, (guardado && guardado.data) || {}, version);
  }

  if (req.method === 'POST') {
    var recibido;
    try { recibido = await req.json(); } catch (e) { return respuesta(400, { error: 'Datos inválidos.' }); }

    // Escritura condicional: si otro teléfono guardó justo en el medio, se vuelve a combinar.
    for (var i = 0; i < INTENTOS; i++) {
      var actual = await store.getWithMetadata(CLAVE_BLOB, { type: 'json' });
      var combinado = combinar(actual && actual.data, recibido);
      var escritura = actual
        ? await store.setJSON(CLAVE_BLOB, combinado, { onlyIfMatch: actual.etag })
        : await store.setJSON(CLAVE_BLOB, combinado, { onlyIfNew: true });
      if (escritura.modified) {
        var bajos = nuevosBajos(actual && actual.data, combinado);
        if (bajos.length && opciones && opciones.alBajarStock) {
          try { await opciones.alBajarStock(bajos); } catch (e) { console.error('No se pudo avisar del stock bajo', e); }
        }
        var nueva = await store.getWithMetadata(CLAVE_BLOB, { type: 'json' });
        return respuesta(200, combinado, nueva && nueva.etag);
      }
    }
    return respuesta(409, { error: 'Muchos cambios al mismo tiempo, se reintenta en un momento.' });
  }

  return respuesta(405, { error: 'Método no permitido.' });
}
