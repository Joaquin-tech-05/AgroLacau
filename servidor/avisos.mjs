// Notificaciones al celular (Web Push), aunque la app esté cerrada o el celular bloqueado.
// GET    /api/push → clave pública para que el celular se suscriba.
// POST   /api/push → guarda la suscripción de un celular.
// DELETE /api/push → la borra.
// Las claves VAPID se generan la primera vez y quedan guardadas en el mismo almacenamiento de datos.
import { respuesta, verificarClave } from './sincronizacion.mjs';

var CLAVE_VAPID = 'avisos/vapid';
var PREFIJO = 'avisos/suscripcion/';
var CONTACTO = 'https://agrolacau.netlify.app';

async function clavesVapid(store, webpush) {
  var guardadas = await store.get(CLAVE_VAPID, { type: 'json' });
  if (guardadas) return guardadas;
  var nuevas = webpush.generateVAPIDKeys();
  var escritura = await store.setJSON(CLAVE_VAPID, nuevas, { onlyIfNew: true });
  // Si otro pedido las creó al mismo tiempo, se usan esas.
  return escritura.modified ? nuevas : await store.get(CLAVE_VAPID, { type: 'json' });
}

function idDe(endpoint) {
  var h = 0;
  for (var i = 0; i < endpoint.length; i++) h = (h * 31 + endpoint.charCodeAt(i)) >>> 0;
  return h.toString(36) + endpoint.length.toString(36);
}

export async function manejarPush(req, store, claveEquipo, webpush) {
  var error = verificarClave(req, claveEquipo);
  if (error) return error;
  if (req.method === 'GET') {
    var claves = await clavesVapid(store, webpush);
    return respuesta(200, { clavePublica: claves.publicKey });
  }
  var cuerpo;
  try { cuerpo = await req.json(); } catch (e) { return respuesta(400, { error: 'Datos inválidos.' }); }
  var sus = cuerpo && cuerpo.suscripcion;
  if (!sus || !sus.endpoint) return respuesta(400, { error: 'Falta la suscripción.' });
  if (req.method === 'POST') {
    await store.setJSON(PREFIJO + idDe(sus.endpoint), { suscripcion: sus, nombre: cuerpo.nombre || '', creada: Date.now() });
    return respuesta(200, { ok: true });
  }
  if (req.method === 'DELETE') {
    await store.delete(PREFIJO + idDe(sus.endpoint));
    return respuesta(200, { ok: true });
  }
  return respuesta(405, { error: 'Método no permitido.' });
}

function textoUnidad(n, unidad) { return Math.round(n * 10) / 10 + ' ' + (unidad || ''); }

// Manda un aviso por cada producto que quedó bajo su mínimo, a todos los celulares suscriptos.
export async function avisarStockBajo(store, webpush, bajos) {
  var claves = await clavesVapid(store, webpush);
  var opciones = { vapidDetails: { subject: CONTACTO, publicKey: claves.publicKey, privateKey: claves.privateKey }, TTL: 86400, urgency: 'high' };
  var lista = await store.list({ prefix: PREFIJO });
  var subs = await Promise.all(lista.blobs.map(function (b) { return store.get(b.key, { type: 'json' }).then(function (v) { return { key: b.key, v: v }; }); }));
  var envios = [];
  bajos.forEach(function (b) {
    var p = b.producto;
    var mensaje = JSON.stringify({
      titulo: b.stock <= 0 ? 'Sin stock: ' + p.nombre : 'Stock bajo: ' + p.nombre,
      cuerpo: 'Quedan ' + textoUnidad(Math.max(0, b.stock), p.unidad) + (Number(p.minimo) > 0 ? ' (mínimo ' + textoUnidad(Number(p.minimo), p.unidad) + ')' : ''),
      url: '/#/stock/' + p.id,
      etiqueta: 'stock-' + p.id
    });
    subs.forEach(function (s) {
      if (!s.v) return;
      envios.push(webpush.sendNotification(s.v.suscripcion, mensaje, opciones).catch(function (e) {
        // La suscripción ya no existe (celular desinstalado o permiso quitado): se borra.
        if (e.statusCode === 404 || e.statusCode === 410) return store.delete(s.key);
        console.error('Aviso no enviado', e.statusCode || e.message);
      }));
    });
  });
  await Promise.all(envios);
}
