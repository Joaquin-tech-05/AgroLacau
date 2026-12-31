// Función de Netlify para suscribir celulares a las notificaciones (stock bajo).
import { getStore } from '@netlify/blobs';
import webpush from 'web-push';
import { manejarPush } from '../../servidor/avisos.mjs';

export default async function (req) {
  var store = getStore({ name: 'agrolacau', consistency: 'strong' });
  return manejarPush(req, store, process.env.AGROLACAU_CLAVE, webpush);
}

export var config = { path: '/api/push' };
