// Función de Netlify para los datos compartidos del equipo (se guardan en Netlify Blobs).
import { getStore } from '@netlify/blobs';
import webpush from 'web-push';
import { manejar } from '../../servidor/sincronizacion.mjs';
import { avisarStockBajo } from '../../servidor/avisos.mjs';

export default async function (req) {
  var store = getStore({ name: 'agrolacau', consistency: 'strong' });
  return manejar(req, store, process.env.AGROLACAU_CLAVE, {
    alBajarStock: function (bajos) { return avisarStockBajo(store, webpush, bajos); }
  });
}

export var config = { path: '/api/datos' };
