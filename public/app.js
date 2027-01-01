// AgroLacau – app simple de monitoreo.
// Pantallas: Lotes (agrupados por cultivo) → Lote → Monitoreo (paneos de 1 m o ½ m) y productos aplicados;
// Plagas por cultivo; semáforo de cuándo se recorrió cada lote. Todo se organiza por campaña (2025/26, 2026/27…).
// Los datos se guardan en el teléfono (localStorage) y, si el teléfono está conectado al equipo,
// se sincronizan con el servidor (/api/datos) para que todos vean lo mismo.
(function () {
  var CULTIVOS = ['Soja 1ra', 'Soja 2da', 'Maíz 1ra', 'Maíz 2da', 'Girasol', 'Trigo', 'Otro'];
  // Nombres de cultivo de versiones anteriores de la app.
  var CULTIVOS_ANTERIORES = { 'Maíz': 'Maíz 1ra' };

  // Etapas del cultivo (se anotan en cada monitoreo).
  var ETAPAS = [
    { id: 'vegetativo', nombre: 'Vegetativo', corto: 'Veg.', ejemplo: 'V1, V6…' },
    { id: 'reproductivo', nombre: 'Reproductivo', corto: 'Repr.', ejemplo: 'R1, R5…' }
  ];

  // Plagas que se cuentan en cada cultivo (pantalla "Plagas por cultivo").
  // Los datos se guardan como "umbrales" porque antes también tenían un umbral de daño por etapa; ya no se usa.
  function sinUmbral(plaga) { return { plaga: plaga, umbral: { vegetativo: null, reproductivo: null } }; }
  var PLAGAS_SOJA = [
    { plaga: 'Chinches', umbral: { vegetativo: null, reproductivo: 1 } },
    { plaga: 'Orugas defoliadoras', umbral: { vegetativo: 20, reproductivo: 15 } },
    { plaga: 'Isoca bolillera', umbral: { vegetativo: null, reproductivo: 2 } }
  ];
  var UMBRALES_INICIALES = {
    'Soja 1ra': PLAGAS_SOJA,
    'Soja 2da': PLAGAS_SOJA,
    'Maíz 1ra': [sinUmbral('Cogollero'), sinUmbral('Chinches')],
    'Maíz 2da': [sinUmbral('Cogollero'), sinUmbral('Chinches')],
    'Girasol': [sinUmbral('Orugas defoliadoras'), sinUmbral('Chinches')],
    'Trigo': [sinUmbral('Pulgones'), sinUmbral('Orugas')],
    'Otro': [sinUmbral('Chinches'), sinUmbral('Orugas')]
  };

  var MALEZAS = ['Rama negra', 'Yuyo colorado', 'Sorgo de Alepo', 'Capín', 'Pata de ganso', 'Gramón', 'Otra'];
  var NIVELES = ['Baja', 'Media', 'Alta'];
  var TIPOS_PRODUCTO = ['Herbicida', 'Insecticida', 'Fungicida', 'Fertilizante', 'Coadyuvante', 'Otro'];

  // Semáforo de recorrida: verde hasta DIAS_VERDE días desde el último monitoreo, amarillo hasta DIAS_AMARILLO, rojo después.
  var DIAS_VERDE = 7;
  var DIAS_AMARILLO = 14;
  var ESTADOS = {
    verde: 'Hasta ' + DIAS_VERDE + ' días',
    amarillo: (DIAS_VERDE + 1) + ' a ' + DIAS_AMARILLO + ' días',
    rojo: 'Más de ' + DIAS_AMARILLO + ' días'
  };

  // Días hacia atrás de productos aplicados que se incluyen al compartir un monitoreo.
  var DIAS_PRODUCTOS_RECIENTES = 30;

  var CLAVE = 'agrolacau-v1';
  var CLAVE_EQUIPO = 'agrolacau-clave-equipo';
  var COLECCIONES = ['lotes', 'monitoreos', 'aplicaciones', 'lugares', 'productos', 'movimientos'];

  // Estado de la sincronización con el equipo.
  var sync = { estado: 'desconectado', mensaje: '', ultima: null, pendiente: false, enCurso: false, repetir: false, temporizador: null };
  var app = document.getElementById('app');
  var selectorCampania = document.getElementById('campania');

  // ---------- Íconos ----------

  var ICONOS = {
    mas: '<path d="M12 5v14M5 12h14"/>',
    menos: '<path d="M5 12h14"/>',
    flecha: '<path d="m9 18 6-6-6-6"/>',
    volver: '<path d="m15 18-6-6 6-6"/>',
    editar: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    borrar: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
    descargar: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    ajustes: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    brote: '<path d="M7 20h10"/><path d="M12 20v-8"/><path d="M12 12C12 8 9 5 4 5c0 4 3 7 8 7Z"/><path d="M12 10c0-4 3-6 8-6 0 4-3 6-8 6Z"/>',
    calendario: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    persona: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    frasco: '<path d="M9 3h6"/><path d="M10 3v6L4 19a1.5 1.5 0 0 0 1.3 2h13.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7 15h10"/>',
    alerta: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    microfono: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
    mensaje: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    planilla: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    mapa: '<path d="M9 3 3 5.5V21l6-2.5 6 2.5 6-2.5V3l-6 2.5Z"/><path d="M9 3v15.5M15 5.5V21"/>',
    grafico: '<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-7"/>',
    casa: '<path d="M3 11 12 3l9 8"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    ubicacion: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>',
    nube: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>',
    regla: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2"/>'
  };

  function icono(nombre) {
    return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICONOS[nombre] + '</svg>';
  }

  // ---------- Campañas ----------

  // La campaña agrícola va de julio a junio: octubre de 2026 → "2026/27".
  function campaniaDeFecha(iso) {
    var anio = Number(iso.slice(0, 4));
    var mes = Number(iso.slice(5, 7));
    var inicio = mes >= 7 ? anio : anio - 1;
    return inicio + '/' + String((inicio + 1) % 100).padStart(2, '0');
  }

  function campaniaSiguiente(c) {
    var inicio = Number(c.slice(0, 4)) + 1;
    return inicio + '/' + String((inicio + 1) % 100).padStart(2, '0');
  }

  // Campañas con datos, más la actual y la siguiente (para poder empezar una nueva).
  function campaniasDisponibles() {
    var actual = campaniaDeFecha(hoy());
    var lista = [actual, campaniaSiguiente(actual), datos.campania];
    datos.lotes.forEach(function (l) { lista = lista.concat(Object.keys(l.cultivos)); });
    datos.monitoreos.forEach(function (m) { lista.push(m.campania); });
    datos.aplicaciones.forEach(function (a) { lista.push(a.campania); });
    return lista.filter(function (c, i) { return c && lista.indexOf(c) === i; }).sort().reverse();
  }

  // ---------- Datos ----------

  function datosIniciales() {
    var c = campaniaDeFecha(hoy());
    function lote(id, nombre, cultivo, ha) {
      var cultivos = {};
      cultivos[c] = cultivo;
      return { id: id, nombre: nombre, ha: ha, cultivos: cultivos };
    }
    return {
      campania: c,
      lotes: [
        lote('l1', 'Lote 07 – Demo', 'Soja 1ra', 85),
        lote('l2', 'Lote 03 – El Ombú', 'Soja 1ra', 110),
        lote('l3', 'Lote 02 – El Molino', 'Soja 1ra', 64),
        lote('l4', 'Lote 09 – La Tranquera', 'Soja 2da', 70),
        lote('l5', 'Lote 12 – La Laguna', 'Maíz 1ra', 92),
        lote('l6', 'Lote 05 – Los Álamos', 'Girasol', 58)
      ],
      monitoreos: [],
      aplicaciones: []
    };
  }

  function umbralesIniciales() { return JSON.parse(JSON.stringify(UMBRALES_INICIALES)); }

  function cargar() {
    var d = null;
    try {
      var guardado = JSON.parse(localStorage.getItem(CLAVE));
      if (guardado && guardado.lotes) d = guardado;
    } catch (e) { /* sin acceso a localStorage: se usan datos de ejemplo */ }
    d = d || datosIniciales();

    // Datos guardados con versiones anteriores de la app no traen estas partes.
    var actual = campaniaDeFecha(hoy());
    d.campania = d.campania || actual;
    d.aplicaciones = d.aplicaciones || [];
    d.lugares = d.lugares || [];
    d.productos = d.productos || [];
    d.movimientos = d.movimientos || [];
    d.umbrales = d.umbrales || umbralesIniciales();
    // Antes había un solo umbral por plaga: se usa para las dos etapas.
    Object.keys(d.umbrales).forEach(function (cultivo) {
      d.umbrales[cultivo].forEach(function (u) {
        if (u.umbral == null || typeof u.umbral === 'number') u.umbral = { vegetativo: u.umbral, reproductivo: u.umbral };
      });
    });
    // Antes el lote tenía un solo cultivo: pasa a ser el de la campaña actual.
    d.lotes.forEach(function (l) {
      if (!l.cultivos) {
        l.cultivos = {};
        if (l.cultivo) l.cultivos[actual] = l.cultivo;
      }
      d.monitoreos.forEach(function (m) { if (m.loteId === l.id && !m.cultivo) m.cultivo = l.cultivo; });
      delete l.cultivo;
    });
    d.monitoreos.forEach(function (m) { m.campania = m.campania || campaniaDeFecha(m.fecha); });
    d.aplicaciones.forEach(function (a) { a.campania = a.campania || campaniaDeFecha(a.fecha); });
    // Para sincronizar: lo borrado se recuerda (id → cuándo) para que no vuelva desde otro teléfono.
    d.borrados = d.borrados || {};
    COLECCIONES.forEach(function (col) { d.borrados[col] = d.borrados[col] || {}; });
    d.umbralesActualizado = d.umbralesActualizado || 0;
    migrarCultivos(d);
    return d;
  }

  // Pasa los cultivos con nombres viejos ("Maíz") a los actuales ("Maíz 1ra"), en lotes, monitoreos y umbrales.
  function migrarCultivos(d) {
    function nuevo(c) { return CULTIVOS_ANTERIORES[c] || c; }
    d.lotes.forEach(function (l) {
      Object.keys(l.cultivos || {}).forEach(function (c) { l.cultivos[c] = nuevo(l.cultivos[c]); });
    });
    d.monitoreos.forEach(function (m) { if (m.cultivo) m.cultivo = nuevo(m.cultivo); });
    Object.keys(CULTIVOS_ANTERIORES).forEach(function (viejo) {
      var lista = d.umbrales && d.umbrales[viejo];
      if (!lista) return;
      // El cultivo nuevo y los que se separaron de él (Maíz 1ra y 2da) arrancan con los umbrales del viejo.
      CULTIVOS.filter(function (c) { return c.indexOf(viejo + ' ') === 0; }).forEach(function (c) {
        if (!d.umbrales[c]) d.umbrales[c] = JSON.parse(JSON.stringify(lista));
      });
      delete d.umbrales[viejo];
    });
  }

  var datos = cargar();

  function guardarLocal() {
    try { localStorage.setItem(CLAVE, JSON.stringify(datos)); } catch (e) { alert('No se pudo guardar en este navegador.'); }
  }

  // Guarda en el teléfono y avisa al equipo (si hay conexión).
  function guardar() {
    guardarLocal();
    sync.pendiente = true;
    programarSincronizacion();
  }

  // Marca un lote, monitoreo o producto como modificado ahora (gana sobre versiones anteriores).
  function tocar(registro) { registro.actualizado = Date.now(); }
  function tocarUmbrales() { datos.umbralesActualizado = Date.now(); }

  function borrarRegistros(col, condicion) {
    datos[col] = datos[col].filter(function (r) {
      if (!condicion(r)) return true;
      datos.borrados[col][r.id] = Date.now();
      return false;
    });
  }

  function nuevoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function buscarLote(id) { return datos.lotes.find(function (l) { return l.id === id; }); }
  function buscarMonitoreo(id) { return datos.monitoreos.find(function (m) { return m.id === id; }); }
  function buscarAplicacion(id) { return datos.aplicaciones.find(function (a) { return a.id === id; }); }

  function cultivoEn(lote, campania) { return lote.cultivos[campania || datos.campania] || null; }

  // Variedad o híbrido sembrado en el lote en una campaña (texto libre, puede estar vacío).
  function variedadEn(lote, campania) { return (lote.variedades || {})[campania || datos.campania] || ''; }

  // "Soja 1ra (DM 46i20)" o solo "Soja 1ra" si no tiene variedad cargada.
  function cultivoConVariedad(cultivo, variedad) { return variedad ? cultivo + ' (' + variedad + ')' : cultivo; }

  // Variedades ya cargadas para un cultivo (en cualquier lote o campaña), para sugerirlas al escribir.
  function variedadesUsadas(cultivo) {
    var lista = [];
    datos.lotes.forEach(function (l) {
      Object.keys(l.cultivos).forEach(function (c) {
        if (l.cultivos[c] === cultivo && variedadEn(l, c)) lista.push(variedadEn(l, c));
      });
    });
    datos.monitoreos.forEach(function (m) { if (m.cultivo === cultivo && m.variedad) lista.push(m.variedad); });
    return lista.filter(function (v, i) { return lista.indexOf(v) === i; }).sort();
  }

  function opcionesVariedad(cultivo) {
    return variedadesUsadas(cultivo).map(function (v) { return '<option value="' + esc(v) + '">'; }).join('');
  }

  function porFechaDesc(a, b) { return b.fecha.localeCompare(a.fecha); }

  function monitoreosDe(loteId) {
    return datos.monitoreos
      .filter(function (m) { return m.loteId === loteId && m.campania === datos.campania; })
      .sort(porFechaDesc);
  }

  function aplicacionesDe(loteId) {
    return datos.aplicaciones
      .filter(function (a) { return a.loteId === loteId && a.campania === datos.campania; })
      .sort(porFechaDesc);
  }

  function plagasDe(cultivo) { return datos.umbrales[cultivo] || (datos.umbrales[cultivo] = []); }


  function nombreEtapa(id) {
    var e = ETAPAS.find(function (x) { return x.id === id; });
    return e ? e.nombre : '';
  }

  // "V6" → vegetativo, "R5" → reproductivo; si no se reconoce, null.
  function etapaDesdeTexto(texto) {
    var t = (texto || '').trim().toUpperCase();
    if (/^V/.test(t)) return 'vegetativo';
    if (/^R/.test(t)) return 'reproductivo';
    return null;
  }

  function etapaDe(m) { return m.etapa || etapaDesdeTexto(m.estadio); }

  // ---------- Cálculos ----------

  // Individuos por metro lineal = total contado / (cantidad de paneos × largo del paño)
  function porMetro(plaga, monitoreo) {
    var total = plaga.conteos.reduce(function (s, n) { return s + (Number(n) || 0); }, 0);
    var metros = plaga.conteos.length * monitoreo.largo;
    return metros ? total / metros : 0;
  }

  // Resultado de cada plaga de un monitoreo, en ind/m lineal.
  function resultados(m) {
    return m.plagas.map(function (p) { return { nombre: p.nombre, valor: porMetro(p, m) }; });
  }

  function diasDesde(iso) {
    var d = new Date(iso + 'T12:00:00');
    var h = new Date(hoy() + 'T12:00:00');
    return Math.max(0, Math.round((h - d) / 864e5));
  }

  // Última recorrida del lote en la campaña: fecha, días, quién y color del semáforo (null si no se recorrió).
  function recorridaDe(lote) {
    var ultimo = cultivoEn(lote) && monitoreosDe(lote.id)[0];
    if (!ultimo) return null;
    var dias = diasDesde(ultimo.fecha);
    return {
      fecha: ultimo.fecha,
      dias: dias,
      monitoreador: ultimo.monitoreador,
      estado: dias <= DIAS_VERDE ? 'verde' : dias <= DIAS_AMARILLO ? 'amarillo' : 'rojo'
    };
  }

  function textoHace(dias) { return dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : 'hace ' + dias + ' días'; }

  function cantidadPaneos(m) { return m.plagas.length ? m.plagas[0].conteos.length : 0; }

  // ---------- Formato ----------

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return n.toLocaleString('es-AR', { maximumFractionDigits: 1 }); }
  function fecha(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function hoy() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function restarDias(iso, dias) {
    var d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() - dias);
    return d.toISOString().slice(0, 10);
  }
  function nombreLargo(largo) { return largo === 1 ? '1 metro' : '½ metro'; }
  function paneos(n) { return n + (n === 1 ? ' paneo' : ' paneos'); }

  function resumenPlagas(m) {
    var partes = resultados(m)
      .filter(function (r) { return r.valor > 0; })
      .map(function (r) { return r.nombre + ' ' + num(r.valor) + ' ind/m'; });
    return partes.length ? partes.join(' · ') : 'Sin plagas';
  }

  function etapaTexto(m) {
    var etapa = etapaDe(m);
    if (etapa) return nombreEtapa(etapa) + (m.estadio ? ' (' + m.estadio + ')' : '');
    return m.estadio ? 'Estado ' + m.estadio : '';
  }

  // Etiqueta de la recorrida: "Hoy", "Hace 3 días" o "Sin recorrer", con el color del semáforo.
  function chipRecorrida(r) {
    if (!r) return '<span class="chip">Sin recorrer</span>';
    var t = textoHace(r.dias);
    return '<span class="chip ' + r.estado + '">' + t.charAt(0).toUpperCase() + t.slice(1) + '</span>';
  }

  // Fila del cuadro de resultados: plaga y valor.
  function filaResultado(r) {
    return '<div class="resultado-fila"><span>' + esc(r.nombre) + '</span><b>' + num(r.valor) + ' ind/m</b></div>';
  }

  function itemLote(l) {
    var ultimo = monitoreosDe(l.id)[0];
    var recorrida = recorridaDe(l);
    var variedad = variedadEn(l);
    var detalle = l.ha + ' ha · ' + (variedad ? variedad + ' · ' : '') + (ultimo ? fecha(ultimo.fecha) + ' – ' + resumenPlagas(ultimo) : 'Sin monitoreos');
    return '<a class="item ' + (recorrida ? 'borde-' + recorrida.estado : '') + '" href="#/lote/' + l.id + '">' +
      '<span class="item-icono">' + icono('brote') + '</span>' +
      '<div class="item-cuerpo"><div class="item-titulo">' + esc(l.nombre) + ' ' + chipRecorrida(recorrida) + '</div>' +
      '<div class="item-detalle">' + esc(detalle) + '</div></div>' + icono('flecha') + '</a>';
  }

  function porNombre(a, b) { return a.nombre.localeCompare(b.nombre); }

  // ---------- Pantalla: Lotes ----------

  function vistaLotes() {
    var conCultivo = datos.lotes.filter(function (l) { return cultivoEn(l); });
    var sinCultivo = datos.lotes.filter(function (l) { return !cultivoEn(l); }).sort(porNombre);
    var hectareas = conCultivo.reduce(function (s, l) { return s + (Number(l.ha) || 0); }, 0);
    var monitoreos = datos.monitoreos.filter(function (m) { return m.campania === datos.campania; });
    var aplicaciones = datos.aplicaciones.filter(function (a) { return a.campania === datos.campania; });
    // Para recorrer: sin monitoreos en la campaña o con el último hace más de DIAS_AMARILLO días.
    var paraRecorrer = conCultivo.filter(function (l) {
      var r = recorridaDe(l);
      return !r || r.estado === 'rojo';
    });

    var html = '<h1>Lotes</h1><p class="sub">Campaña ' + esc(datos.campania) + ' · ordenados por cultivo</p>' +
      bloqueEstadoSync() +
      '<div class="resumen">' +
      '<div class="dato"><span>Lotes</span><b>' + conCultivo.length + '</b><small>' + num(hectareas) + ' ha</small></div>' +
      '<div class="dato"><span>Monitoreos</span><b>' + monitoreos.length + '</b><small>en la campaña</small></div>' +
      '<div class="dato' + (paraRecorrer.length ? ' alerta' : '') + '"><span>Para recorrer</span><b>' + paraRecorrer.length + '</b><small>más de ' + DIAS_AMARILLO + ' días o nunca</small></div>' +
      '<a class="dato' + (productosBajos().length ? ' alerta' : '') + '" href="#/stock"><span>Stock bajo</span><b>' + productosBajos().length + '</b><small>' +
      (datos.productos.length ? 'de ' + datos.productos.length + ' productos' : 'cargá tus productos') + '</small></a>' +
      '</div>' +
      '<div class="fila-botones dos"><a class="btn btn-secundario" href="#/lote/nuevo">' + icono('mas') + 'Agregar lote</a>' +
      '<a class="btn btn-suave" href="#/stock">' + icono('frasco') + 'Stock</a></div>' +
      '<a class="btn btn-suave ancho boton-campo" href="#/campo/mapa">' + icono('mapa') + 'Mapa y gráficos</a>';

    CULTIVOS.forEach(function (cultivo) {
      var lotes = conCultivo.filter(function (l) { return cultivoEn(l) === cultivo; }).sort(porNombre);
      if (!lotes.length) return;
      var ha = lotes.reduce(function (s, l) { return s + (Number(l.ha) || 0); }, 0);
      html += '<h2>' + esc(cultivo) + ' <span class="contador">' + lotes.length + '</span><span class="extra">' + num(ha) + ' ha</span></h2>' +
        '<div class="lista">' + lotes.map(itemLote).join('') + '</div>';
    });

    if (sinCultivo.length) {
      html += '<h2>Sin cultivo en esta campaña <span class="contador">' + sinCultivo.length + '</span></h2>' +
        '<div class="lista">' + sinCultivo.map(function (l) {
          return '<a class="item" href="#/lote/' + l.id + '/editar"><span class="item-icono">' + icono('brote') + '</span>' +
            '<div class="item-cuerpo"><div class="item-titulo">' + esc(l.nombre) + '</div>' +
            '<div class="item-detalle">' + l.ha + ' ha · Tocá para asignar el cultivo</div></div>' + icono('flecha') + '</a>';
        }).join('') + '</div>';
    }

    if (!datos.lotes.length) html += '<p class="vacio">Todavía no hay lotes. Agregá el primero.</p>';

    html += '<div class="pie">' +
      '<button class="btn-texto" data-accion="exportar">' + icono('descargar') + 'Descargar monitoreos (CSV para Excel)</button>' +
      '<button class="btn-texto" data-accion="exportar-aplicaciones">' + icono('descargar') + 'Descargar productos (CSV para Excel)</button>' +
      '<a class="btn btn-texto" href="#/equipo">' + icono('nube') + 'Compartir con el equipo</a>' +
      '<img class="logo-pie" src="/img/logo-agrolacau.png" alt="Agro Lacau S.A."/></div>';
    app.innerHTML = html;
  }

  // ---------- Pantalla: Plagas por cultivo ----------

  function vistaPlagas() {
    var html = '<a class="volver" href="#/">' + icono('volver') + 'Lotes</a><h1>Plagas por cultivo</h1>' +
      '<p class="sub">Son las plagas que aparecen para contar en cada monitoreo. En el monitoreo también se puede sumar otra.</p>';

    CULTIVOS.forEach(function (cultivo) {
      html += '<h2>' + esc(cultivo) + '</h2><div class="tarjeta">' +
        plagasDe(cultivo).map(function (u, i) {
          return '<div class="plaga-fila"><span>' + esc(u.plaga) + '</span>' +
            '<button type="button" class="btn-peligro" data-accion="quitar-plaga-umbral" data-cultivo="' + esc(cultivo) +
            '" data-indice="' + i + '" aria-label="Quitar ' + esc(u.plaga) + '">' + icono('borrar') + '</button></div>';
        }).join('') +
        '<button type="button" class="btn-texto" data-accion="agregar-plaga-umbral" data-cultivo="' + esc(cultivo) + '">' + icono('mas') + 'Agregar plaga</button></div>';
    });

    html += '<div class="fila-botones"><button type="button" class="btn-texto" data-accion="restablecer-umbrales">Volver a las plagas iniciales</button></div>';
    app.innerHTML = html;
  }

  // ---------- Pantalla: Agregar / editar lote ----------

  function formLote(lote) {
    var editando = !!lote;
    var cultivo = editando ? cultivoEn(lote) : CULTIVOS[0];
    var variedad = editando ? variedadEn(lote) : '';
    lote = lote || { nombre: '', ha: '', cultivos: {}, variedades: {} };
    app.innerHTML =
      '<a class="volver" href="' + (editando ? '#/lote/' + lote.id : '#/') + '">' + icono('volver') + 'Volver</a>' +
      '<h1>' + (editando ? 'Editar lote' : 'Nuevo lote') + '</h1>' +
      '<p class="sub">El cultivo y la variedad se guardan para la campaña ' + esc(datos.campania) + '.</p>' +
      '<form id="form-lote" class="tarjeta">' +
      '<div class="campo"><label for="f-nombre">Nombre</label><input id="f-nombre" name="nombre" required placeholder="Ej: Lote 07 – El Ombú" value="' + esc(lote.nombre) + '"/></div>' +
      '<div class="campos-2">' +
      '<div class="campo"><label for="f-cultivo">Cultivo ' + esc(datos.campania) + '</label><select id="f-cultivo" name="cultivo">' +
      (editando ? '<option value=""' + (cultivo ? '' : ' selected') + '>Sin cultivo</option>' : '') +
      CULTIVOS.map(function (c) { return '<option' + (c === cultivo ? ' selected' : '') + '>' + c + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="campo"><label for="f-ha">Hectáreas</label><input id="f-ha" name="ha" type="number" inputmode="decimal" min="0" step="any" value="' + esc(lote.ha) + '"/></div>' +
      '</div>' +
      '<div class="campo"><label for="f-variedad">Variedad / híbrido <span class="opcional">(opcional)</span></label>' +
      '<input id="f-variedad" name="variedad" list="variedades-usadas" autocomplete="off" placeholder="Ej: DM 46i20, NS 7621" value="' + esc(variedad) + '"/>' +
      '<datalist id="variedades-usadas">' + opcionesVariedad(cultivo) + '</datalist></div>' +
      '<button class="btn-principal" type="submit">Guardar lote</button>' +
      '</form>';

    // Las sugerencias de variedad dependen del cultivo elegido.
    document.getElementById('f-cultivo').addEventListener('change', function (e) {
      document.getElementById('variedades-usadas').innerHTML = opcionesVariedad(e.target.value);
    });

    document.getElementById('form-lote').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      if (editando) {
        // Puede haber llegado una versión nueva desde otro teléfono mientras se editaba.
        lote = buscarLote(lote.id);
        if (!lote) { alert('Este lote fue borrado desde otro teléfono.'); location.hash = '#/'; return; }
      } else {
        lote.id = nuevoId();
        datos.lotes.push(lote);
      }
      tocar(lote);
      lote.nombre = f.nombre.value.trim();
      lote.ha = Number(f.ha.value) || 0;
      lote.variedades = lote.variedades || {};
      if (f.cultivo.value) lote.cultivos[datos.campania] = f.cultivo.value;
      else delete lote.cultivos[datos.campania];
      if (f.cultivo.value && f.variedad.value.trim()) lote.variedades[datos.campania] = f.variedad.value.trim();
      else delete lote.variedades[datos.campania];
      guardar();
      location.hash = '#/lote/' + lote.id;
    });
  }

  // ---------- Pantalla: Lote ----------

  function vistaLote(lote) {
    var cultivo = cultivoEn(lote);
    var monitoreos = monitoreosDe(lote.id);
    var aplicaciones = aplicacionesDe(lote.id);
    var html =
      '<a class="volver" href="#/">' + icono('volver') + 'Lotes</a>' +
      '<h1>' + esc(lote.nombre) + '</h1>' +
      '<p class="sub">' + (cultivo ? esc(cultivoConVariedad(cultivo, variedadEn(lote))) + ' · ' : '') + lote.ha + ' ha · Campaña ' + esc(datos.campania) + '</p>';

    if (cultivo) {
      html += '<a class="btn btn-principal" href="#/lote/' + lote.id + '/monitoreo">' + icono('planilla') + 'Nuevo monitoreo</a>';
    } else {
      html += '<div class="aviso"><p>Este lote no tiene cultivo cargado en la campaña ' + esc(datos.campania) + '.</p>' +
        '<a class="btn btn-secundario" href="#/lote/' + lote.id + '/editar">Asignar cultivo</a></div>';
    }

    html += '<h2>Monitoreos <span class="contador">' + monitoreos.length + '</span></h2>';
    if (monitoreos.length) {
      html += '<div class="lista">' + monitoreos.map(function (m) {
        return '<a class="item" href="#/monitoreo/' + m.id + '">' +
          '<div class="item-cuerpo"><div class="item-titulo">' + fecha(m.fecha) + ' <span class="hace">' + textoHace(diasDesde(m.fecha)) + '</span></div>' +
          '<div class="item-detalle">' + esc(resumenPlagas(m)) + '</div>' +
          '<div class="item-detalle">' + esc([etapaTexto(m), 'Paneo de ' + nombreLargo(m.largo), paneos(cantidadPaneos(m)), m.monitoreador].filter(Boolean).join(' · ')) + '</div>' +
          '</div>' + icono('flecha') + '</a>';
      }).join('') + '</div>';
    } else {
      html += '<p class="vacio">Sin monitoreos en esta campaña.</p>';
    }

    html += '<h2>Productos aplicados <span class="contador">' + aplicaciones.length + '</span></h2>' +
      '<a class="btn btn-suave ancho" href="#/lote/' + lote.id + '/aplicacion">' + icono('frasco') + 'Registrar producto aplicado</a>';
    if (aplicaciones.length) {
      html += '<div class="lista" style="margin-top:8px">' + aplicaciones.map(function (a) {
        return '<a class="item" href="#/aplicacion/' + a.id + '"><span class="item-icono">' + icono('frasco') + '</span>' +
          '<div class="item-cuerpo"><div class="item-titulo">' + esc(a.producto) +
          (a.dosis ? ' <span class="dosis">' + esc(a.dosis) + '</span>' : '') + '</div>' +
          '<div class="item-detalle">' + fecha(a.fecha) + ' · ' + esc(a.tipo) + (a.notas ? ' · ' + esc(a.notas) : '') + '</div></div>' +
          icono('editar') + '</a>';
      }).join('') + '</div>';
    } else {
      html += '<p class="vacio" style="margin-top:8px">Sin productos registrados en esta campaña.</p>';
    }

    html += '<div class="fila-botones" style="margin-top:24px">' +
      (lote.contorno && lote.contorno.length >= 3
        ? '<a class="btn btn-texto" href="#/campo/mapa/' + lote.id + '">' + icono('mapa') + 'Ver en el mapa</a>'
        : '<a class="btn btn-texto" href="#/campo/dibujar/' + lote.id + '">' + icono('mapa') + 'Dibujar en el mapa</a>') +
      '<a class="btn btn-texto" href="#/lote/' + lote.id + '/editar">' + icono('editar') + 'Editar lote</a>' +
      '<button class="btn-peligro" data-accion="borrar-lote" data-id="' + lote.id + '">' + icono('borrar') + 'Borrar lote</button></div>';
    app.innerHTML = html;
  }

  // ---------- Pantalla: Registrar / editar producto aplicado ----------

  function formAplicacion(lote, aplicacion) {
    var editando = !!aplicacion;
    var a = aplicacion || { producto: '', tipo: TIPOS_PRODUCTO[0], fecha: hoy(), dosis: '', notas: '', haAplicadas: lote.ha };
    var stock = stockActual();
    var productos = datos.productos.slice().sort(function (x, y) { return x.nombre.localeCompare(y.nombre); });
    // Si se edita, lo que ya descontó esta aplicación vuelve a estar disponible.
    var movPrevio = editando && datos.movimientos.find(function (m) { return m.aplicacionId === a.id; });
    if (movPrevio) stock[movPrevio.productoId] += Number(movPrevio.cantidad) || 0;
    var elegido = a.productoId && buscarProducto(a.productoId) ? a.productoId : (editando ? 'otro' : (productos[0] ? productos[0].id : 'otro'));
    var usados = datos.aplicaciones.map(function (x) { return x.producto; })
      .filter(function (p, i, arr) { return p && arr.indexOf(p) === i; }).sort();

    app.innerHTML =
      '<a class="volver" href="#/lote/' + lote.id + '">' + icono('volver') + esc(lote.nombre) + '</a>' +
      '<h1>' + (editando ? 'Editar producto' : 'Producto aplicado') + '</h1>' +
      '<p class="sub">' + esc(lote.nombre) + ' · ' + esc(cultivoConVariedad(cultivoEn(lote, a.campania) || '', variedadEn(lote, a.campania))) + ' · ' + lote.ha + ' ha</p>' +
      '<form id="form-aplicacion" class="tarjeta">' +
      '<div class="campo"><label for="a-stock">Producto</label><select id="a-stock" name="stock">' +
      productos.map(function (p) {
        return '<option value="' + p.id + '"' + (p.id === elegido ? ' selected' : '') + '>' + esc(p.nombre) + ' · quedan ' + cantidadTexto(stock[p.id], p.unidad) + '</option>';
      }).join('') + '<option value="otro"' + (elegido === 'otro' ? ' selected' : '') + '>Otro (no se descuenta del stock)</option></select>' +
      (productos.length ? '' : '<p class="sub" style="margin:6px 0 0">Para descontar del stock, primero cargá el producto en <a href="#/stock">Stock</a>.</p>') + '</div>' +

      // Producto del stock: dosis por hectárea y cantidad usada (se descuenta)
      '<div id="con-stock">' +
      '<div class="campos-2">' +
      '<div class="campo"><label for="a-dosisha">Dosis por ha (<span class="unidad"></span>/ha)</label><input id="a-dosisha" name="dosisha" type="number" inputmode="decimal" min="0" step="any" placeholder="Ej: 2" value="' + esc(a.dosisPorHa || '') + '"/></div>' +
      '<div class="campo"><label for="a-ha">Hectáreas aplicadas</label><input id="a-ha" name="ha" type="number" inputmode="decimal" min="0" step="any" value="' + esc(a.haAplicadas != null ? a.haAplicadas : lote.ha) + '"/></div>' +
      '</div>' +
      '<div class="campo"><label for="a-cantidad">Cantidad usada (<span class="unidad"></span>) · se descuenta del stock</label><input id="a-cantidad" name="cantidad" type="number" inputmode="decimal" min="0" step="any" value="' + esc(a.cantidad || '') + '"/>' +
      '<p class="sub" id="stock-despues" style="margin:6px 0 0"></p></div>' +
      '</div>' +

      // Producto fuera del stock: como antes
      '<div id="sin-stock">' +
      '<div class="campo"><label for="a-producto">Nombre del producto</label><input id="a-producto" name="producto" list="productos-usados" placeholder="Ej: Glifosato 66%" value="' + esc(a.productoId ? '' : a.producto) + '"/>' +
      '<datalist id="productos-usados">' + usados.map(function (p) { return '<option value="' + esc(p) + '">'; }).join('') + '</datalist></div>' +
      '<div class="campos-2">' +
      '<div class="campo"><label for="a-tipo">Tipo</label><select id="a-tipo" name="tipo">' +
      TIPOS_PRODUCTO.map(function (t) { return '<option' + (t === a.tipo ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><label for="a-dosis">Dosis</label><input id="a-dosis" name="dosis" placeholder="Ej: 2 l/ha" value="' + esc(a.productoId ? '' : a.dosis) + '"/></div>' +
      '</div></div>' +

      '<div class="campo"><label for="a-fecha">Fecha</label><input id="a-fecha" name="fecha" type="date" value="' + a.fecha + '"/></div>' +
      '<div class="campo"><label for="a-notas">Notas</label><textarea id="a-notas" name="notas" rows="2" placeholder="Opcional">' + esc(a.notas) + '</textarea>' +
      botonDictado('a-notas') + '</div>' +
      '<button class="btn-principal" type="submit">Guardar producto</button>' +
      '</form>' +
      (editando ? '<div class="fila-botones"><button type="button" class="btn-peligro" data-accion="borrar-aplicacion" data-id="' + a.id + '">' + icono('borrar') + 'Borrar producto</button></div>' : '');

    var f = document.getElementById('form-aplicacion');
    var cantidadTocada = editando && !!a.cantidad;
    function actualizar() {
      var p = buscarProducto(f.stock.value);
      document.getElementById('con-stock').hidden = !p;
      document.getElementById('sin-stock').hidden = !!p;
      f.producto.required = !p;
      if (!p) return;
      document.querySelectorAll('#form-aplicacion .unidad').forEach(function (el) { el.textContent = p.unidad; });
      var dosis = parseFloat(String(f.dosisha.value).replace(',', '.')) || 0;
      var ha = parseFloat(String(f.ha.value).replace(',', '.')) || 0;
      if (!cantidadTocada && dosis && ha) f.cantidad.value = Math.round(dosis * ha * 100) / 100;
      var usada = parseFloat(String(f.cantidad.value).replace(',', '.')) || 0;
      var queda = stock[p.id] - usada;
      var txt = document.getElementById('stock-despues');
      txt.textContent = 'Hay ' + cantidadTexto(stock[p.id], p.unidad) + ' · después quedan ' + cantidadTexto(queda, p.unidad) +
        (estaBajo(p, queda) ? (queda < 0 ? ' (no alcanza)' : ' (por debajo del mínimo)') : '');
      txt.classList.toggle('error-texto', estaBajo(p, queda));
    }
    f.addEventListener('input', function (e) {
      if (e.target.name === 'cantidad') cantidadTocada = !!e.target.value;
      if (e.target.name === 'dosisha' || e.target.name === 'ha') cantidadTocada = false;
      actualizar();
    });
    f.stock.addEventListener('change', function () { cantidadTocada = false; actualizar(); });
    actualizar();

    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var p = buscarProducto(f.stock.value);
      var cantidad = p ? parseFloat(String(f.cantidad.value).replace(',', '.')) || 0 : 0;
      if (p && !(cantidad > 0)) { alert('Cargá la dosis por hectárea o la cantidad usada.'); return; }
      if (editando) {
        a = buscarAplicacion(a.id);
        if (!a) { alert('Este producto fue borrado desde otro teléfono.'); location.hash = '#/lote/' + lote.id; return; }
      } else {
        a = { id: nuevoId(), loteId: lote.id, campania: datos.campania };
        datos.aplicaciones.push(a);
      }
      tocar(a);
      a.fecha = f.fecha.value || hoy();
      a.notas = f.notas.value.trim();
      var mov = datos.movimientos.find(function (m) { return m.aplicacionId === a.id; });
      if (p) {
        var dosis = parseFloat(String(f.dosisha.value).replace(',', '.')) || 0;
        a.productoId = p.id;
        a.producto = p.nombre;
        a.tipo = p.tipo || 'Otro';
        a.dosisPorHa = dosis || null;
        a.haAplicadas = parseFloat(String(f.ha.value).replace(',', '.')) || null;
        a.cantidad = cantidad;
        a.dosis = (dosis ? num(dosis) + ' ' + p.unidad + '/ha · ' : '') + cantidadTexto(cantidad, p.unidad);
        var antes = stockActual()[p.id];
        if (mov && mov.productoId === p.id) {
          mov.cantidad = cantidad;
          mov.fecha = a.fecha;
          tocar(mov);
        } else {
          if (mov) borrarRegistros('movimientos', function (x) { return x.id === mov.id; });
          mov = { id: nuevoId(), productoId: p.id, tipo: 'salida', cantidad: cantidad, fecha: a.fecha, loteId: lote.id, aplicacionId: a.id, quien: quienSoy() };
          tocar(mov);
          datos.movimientos.push(mov);
        }
        guardar();
        revisarStockBajo(p, antes);
      } else {
        delete a.productoId; delete a.dosisPorHa; delete a.haAplicadas; delete a.cantidad;
        a.producto = f.producto.value.trim();
        a.tipo = f.tipo.value;
        a.dosis = f.dosis.value.trim();
        if (mov) borrarRegistros('movimientos', function (x) { return x.id === mov.id; });
        guardar();
      }
      location.hash = '#/lote/' + lote.id;
    });
  }

  // ---------- Stock de productos ----------

  var UNIDADES = ['l', 'kg', 'bolsas', 'bidones', 'unidades'];

  function buscarProducto(id) { return datos.productos.find(function (p) { return p.id === id; }); }
  function stockActual() { return window.stockProductos.calcularStock(datos); }
  function productosBajos() { return window.stockProductos.productosBajos(datos); }
  function cantidadTexto(n, unidad) { return num(Math.round(n * 10) / 10) + ' ' + (unidad || ''); }
  function estaBajo(p, s) { return s <= 0 || (Number(p.minimo) > 0 && s < Number(p.minimo)); }

  function movimientosDe(productoId) {
    return datos.movimientos.filter(function (m) { return m.productoId === productoId; })
      .sort(function (a, b) { return (b.fecha + (b.actualizado || 0)).localeCompare(a.fecha + (a.actualizado || 0)); });
  }

  // Nombre de quien hace el movimiento (el mismo que se usa en los monitoreos de este celular).
  function quienSoy() {
    if (!datos.ultimoMonitoreador) {
      var n = (prompt('¿Cómo te llamás? Queda anotado en el historial del stock.') || '').trim();
      if (n) { datos.ultimoMonitoreador = n; guardarLocal(); }
    }
    return datos.ultimoMonitoreador || '';
  }

  // Registra un ingreso o una salida. Avisa si el producto queda por debajo de su mínimo.
  function registrarMovimiento(producto, tipo, cantidad, extra) {
    var antes = stockActual()[producto.id];
    var m = Object.assign({ id: nuevoId(), productoId: producto.id, tipo: tipo, cantidad: cantidad, fecha: hoy(), quien: quienSoy() }, extra || {});
    tocar(m);
    datos.movimientos.push(m);
    guardar();
    revisarStockBajo(producto, antes);
    return m;
  }

  function revisarStockBajo(producto, antes) {
    var ahora = stockActual()[producto.id];
    if (estaBajo(producto, ahora) && !estaBajo(producto, antes)) avisoStockBajo(producto, ahora);
  }

  // Aviso en pantalla y, si el celular lo permite, notificación del sistema (misma etiqueta que la del servidor: no se duplica).
  function avisoStockBajo(producto, cantidad) {
    var titulo = cantidad <= 0 ? 'Sin stock: ' + producto.nombre : 'Stock bajo: ' + producto.nombre;
    var cuerpo = 'Quedan ' + cantidadTexto(Math.max(0, cantidad), producto.unidad) +
      (Number(producto.minimo) > 0 ? ' (mínimo ' + cantidadTexto(Number(producto.minimo), producto.unidad) + ')' : '');
    mostrarToast(titulo + '. ' + cuerpo, 'alerta');
    if (window.Notification && Notification.permission === 'granted' && navigator.serviceWorker) {
      navigator.serviceWorker.ready.then(function (reg) {
        reg.showNotification(titulo, { body: cuerpo, tag: 'stock-' + producto.id, icon: '/img/icono-192.png', badge: '/img/favicon.png', data: { url: '/#/stock/' + producto.id } });
      }).catch(function () { /* sin service worker: alcanza con el aviso en pantalla */ });
    }
  }

  function mostrarToast(texto, tipo) {
    var t = document.createElement('div');
    t.className = 'toast ' + (tipo || '');
    t.setAttribute('role', 'status');
    t.textContent = texto;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('saliendo'); }, 4500);
    setTimeout(function () { t.remove(); }, 5000);
  }

  function itemProducto(p, s) {
    var bajo = estaBajo(p, s);
    return '<a class="item ' + (bajo ? 'borde-rojo' : '') + '" href="#/stock/' + p.id + '"><span class="item-icono">' + icono('frasco') + '</span>' +
      '<div class="item-cuerpo"><div class="item-titulo">' + esc(p.nombre) + (bajo ? ' <span class="chip rojo">' + (s <= 0 ? 'Sin stock' : 'Stock bajo') + '</span>' : '') + '</div>' +
      '<div class="item-detalle">' + esc(p.tipo || '') + (Number(p.minimo) > 0 ? ' · mínimo ' + cantidadTexto(Number(p.minimo), p.unidad) : '') + '</div></div>' +
      '<b class="stock-cantidad' + (bajo ? ' bajo' : '') + '">' + cantidadTexto(s, p.unidad) + '</b></a>';
  }

  function vistaStock() {
    var stock = stockActual();
    var productos = datos.productos.slice().sort(function (a, b) {
      var ba = estaBajo(a, stock[a.id]) ? 0 : 1, bb = estaBajo(b, stock[b.id]) ? 0 : 1;
      return ba - bb || a.nombre.localeCompare(b.nombre);
    });
    var bajos = productos.filter(function (p) { return estaBajo(p, stock[p.id]); });
    var html = '<a class="volver" href="#/">' + icono('volver') + 'Lotes</a><h1>Stock de productos</h1>' +
      '<p class="sub">Se descuenta solo al registrar un producto aplicado en un lote. Avisa cuando un producto queda por debajo de su mínimo.</p>' +
      '<div id="avisos-push"></div>' +
      '<a class="btn btn-secundario ancho" href="#/stock/nuevo">' + icono('mas') + 'Agregar producto</a>';
    if (bajos.length) html += '<h2 class="titulo-alerta">' + icono('alerta') + 'Stock bajo <span class="contador rojo">' + bajos.length + '</span></h2>';
    html += productos.length
      ? '<h2>Productos <span class="contador">' + productos.length + '</span></h2><div class="lista">' + productos.map(function (p) { return itemProducto(p, stock[p.id]); }).join('') + '</div>'
      : '<p class="vacio" style="margin-top:12px">Todavía no hay productos. Agregá el primero con su stock actual.</p>';
    app.innerHTML = html;
    pintarAvisosPush();
  }

  function vistaProducto(p) {
    var s = stockActual()[p.id];
    var bajo = estaBajo(p, s);
    var movs = movimientosDe(p.id);
    var html = '<a class="volver" href="#/stock">' + icono('volver') + 'Stock</a><h1>' + esc(p.nombre) + '</h1>' +
      '<p class="sub">' + esc(p.tipo || '') + (Number(p.minimo) > 0 ? ' · aviso con menos de ' + cantidadTexto(Number(p.minimo), p.unidad) : ' · sin mínimo cargado') + '</p>' +
      '<div class="tarjeta stock-grande' + (bajo ? ' bajo' : '') + '"><span>Stock actual</span><b>' + cantidadTexto(s, p.unidad) + '</b>' +
      (bajo ? '<span class="chip rojo">' + (s <= 0 ? 'Sin stock' : 'Por debajo del mínimo') + '</span>' : '') + '</div>' +
      '<div class="fila-botones tres">' +
      '<button type="button" class="btn-suave" data-accion="stock-restar" data-id="' + p.id + '" data-valor="5">−5 ' + esc(p.unidad) + '</button>' +
      '<button type="button" class="btn-suave" data-accion="stock-restar" data-id="' + p.id + '" data-valor="10">−10 ' + esc(p.unidad) + '</button>' +
      '<button type="button" class="btn-suave" data-accion="stock-restar" data-id="' + p.id + '">Otra cantidad</button></div>' +
      '<div class="fila-botones"><button type="button" class="btn-secundario ancho" data-accion="stock-cargar" data-id="' + p.id + '">' + icono('mas') + 'Cargar stock (entra producto)</button></div>' +
      '<h2>Historial <span class="contador">' + movs.length + '</span></h2>';
    html += movs.length ? '<div class="lista">' + movs.map(function (m) {
      var lote = m.loteId && buscarLote(m.loteId);
      var signo = m.tipo === 'ingreso' ? '+' : '−';
      return '<div class="item"><div class="item-cuerpo"><div class="item-titulo"><span class="mov ' + m.tipo + '">' + signo + cantidadTexto(Number(m.cantidad), p.unidad) + '</span></div>' +
        '<div class="item-detalle">' + fecha(m.fecha) + (m.quien ? ' · ' + esc(m.quien) : '') +
        (lote ? ' · aplicado en ' + esc(lote.nombre) : m.tipo === 'ingreso' ? ' · ingreso' : ' · salida') + (m.nota ? ' · ' + esc(m.nota) : '') + '</div></div>' +
        (m.aplicacionId ? '' : '<button type="button" class="btn-peligro" data-accion="stock-borrar-mov" data-id="' + m.id + '" aria-label="Borrar movimiento">' + icono('borrar') + '</button>') + '</div>';
    }).join('') + '</div>' : '<p class="vacio">Sin movimientos todavía.</p>';
    html += '<div class="fila-botones" style="margin-top:24px">' +
      '<a class="btn btn-texto" href="#/stock/' + p.id + '/editar">' + icono('editar') + 'Editar producto</a>' +
      '<button type="button" class="btn-peligro" data-accion="stock-borrar-producto" data-id="' + p.id + '">' + icono('borrar') + 'Borrar producto</button></div>';
    app.innerHTML = html;
  }

  function formProducto(p) {
    var editando = !!p;
    p = p || { nombre: '', tipo: TIPOS_PRODUCTO[0], unidad: 'l', minimo: '' };
    app.innerHTML = '<a class="volver" href="' + (editando ? '#/stock/' + p.id : '#/stock') + '">' + icono('volver') + 'Volver</a>' +
      '<h1>' + (editando ? 'Editar producto' : 'Nuevo producto') + '</h1>' +
      '<form id="form-producto" class="tarjeta">' +
      '<div class="campo"><label for="p-nombre">Nombre</label><input id="p-nombre" name="nombre" required placeholder="Ej: Glifosato 66%" value="' + esc(p.nombre) + '"/></div>' +
      '<div class="campos-2">' +
      '<div class="campo"><label for="p-tipo">Tipo</label><select id="p-tipo" name="tipo">' +
      TIPOS_PRODUCTO.map(function (t) { return '<option' + (t === p.tipo ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><label for="p-unidad">Unidad</label><select id="p-unidad" name="unidad">' +
      UNIDADES.map(function (u) { return '<option' + (u === p.unidad ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></div>' +
      '</div><div class="campos-2">' +
      (editando ? '' : '<div class="campo"><label for="p-inicial">Stock actual</label><input id="p-inicial" name="inicial" type="number" inputmode="decimal" min="0" step="any" placeholder="0"/></div>') +
      '<div class="campo"><label for="p-minimo">Avisar con menos de</label><input id="p-minimo" name="minimo" type="number" inputmode="decimal" min="0" step="any" placeholder="Ej: 200" value="' + esc(p.minimo) + '"/></div>' +
      '</div>' +
      '<button class="btn-principal" type="submit">Guardar producto</button></form>';

    document.getElementById('form-producto').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      if (editando) {
        p = buscarProducto(p.id);
        if (!p) { alert('Este producto fue borrado desde otro teléfono.'); location.hash = '#/stock'; return; }
      } else {
        p = { id: nuevoId() };
        datos.productos.push(p);
      }
      tocar(p);
      p.nombre = f.nombre.value.trim();
      p.tipo = f.tipo.value;
      p.unidad = f.unidad.value;
      p.minimo = Number(f.minimo.value) || 0;
      var inicial = !editando && Number(f.inicial.value);
      if (inicial > 0) {
        registrarMovimiento(p, 'ingreso', inicial, { nota: 'Stock inicial' });
      } else {
        guardar();
      }
      location.hash = '#/stock/' + p.id;
    });
  }

  function pedirCantidad(texto) {
    var v = prompt(texto);
    if (v == null) return null;
    var n = parseFloat(String(v).replace(',', '.'));
    if (!(n > 0)) { alert('Escribí una cantidad mayor a cero.'); return null; }
    return n;
  }

  function accionStock(accion, el) {
    var p = el.dataset.id && buscarProducto(el.dataset.id);
    if (accion === 'stock-restar' && p) {
      var n = el.dataset.valor ? Number(el.dataset.valor) : pedirCantidad('¿Cuánto restar de ' + p.nombre + '? (en ' + p.unidad + ')');
      if (!n) return true;
      var s = stockActual()[p.id];
      if (n > s && !confirm('El stock de ' + p.nombre + ' quedaría en negativo (' + cantidadTexto(s - n, p.unidad) + '). ¿Restar igual?')) return true;
      registrarMovimiento(p, 'salida', n);
      vistaProducto(p);
      return true;
    }
    if (accion === 'stock-cargar' && p) {
      var c = pedirCantidad('¿Cuánto entra de ' + p.nombre + '? (en ' + p.unidad + ')');
      if (!c) return true;
      registrarMovimiento(p, 'ingreso', c);
      vistaProducto(p);
      return true;
    }
    if (accion === 'stock-borrar-mov') {
      var m = datos.movimientos.find(function (x) { return x.id === el.dataset.id; });
      if (!m || !confirm('¿Borrar este movimiento? El stock se recalcula.')) return true;
      p = buscarProducto(m.productoId);
      var antes = stockActual()[p.id];
      borrarRegistros('movimientos', function (x) { return x.id === m.id; });
      guardar();
      revisarStockBajo(p, antes);
      vistaProducto(p);
      return true;
    }
    if (accion === 'stock-borrar-producto' && p) {
      if (!confirm('¿Borrar "' + p.nombre + '" y todo su historial? Los productos aplicados en los lotes no se borran.')) return true;
      borrarRegistros('movimientos', function (x) { return x.productoId === p.id; });
      borrarRegistros('productos', function (x) { return x.id === p.id; });
      guardar();
      location.hash = '#/stock';
      return true;
    }
    if (accion === 'activar-avisos') { activarAvisos(); return true; }
    if (accion === 'desactivar-avisos') { desactivarAvisos(); return true; }
    return false;
  }

  // ----- Avisos (notificaciones push) -----

  function soportaAvisos() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }

  function base64aBytes(b64) {
    var s = (b64 + '==='.slice((b64.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    var bin = atob(s);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function pedirPush(metodo, cuerpo) {
    return fetch('/api/push', {
      method: metodo, cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-Clave': encodeURIComponent(claveEquipo() || '') },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Error ' + r.status); return j; }); });
  }

  function cajaAvisos(html) {
    var caja = document.getElementById('avisos-push');
    if (caja) caja.innerHTML = html;
  }

  function pintarAvisosPush() {
    var esIphone = /iPhone|iPad/.test(navigator.userAgent);
    var instalada = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (!soportaAvisos()) {
      return cajaAvisos('<div class="aviso"><p><b>Avisos de stock bajo:</b> ' + (esIphone && !instalada
        ? 'en iPhone llegan solo si la app está instalada. Tocá Compartir → "Agregar a pantalla de inicio" y abrila desde el ícono.'
        : 'este navegador no permite notificaciones. Los avisos se ven igual dentro de la app.') + '</p></div>');
    }
    if (!claveEquipo()) {
      return cajaAvisos('<div class="aviso"><p><b>Avisos de stock bajo:</b> conectá este celular con el equipo para recibirlos.</p>' +
        '<a class="btn btn-secundario" href="#/equipo">Conectar con el equipo</a></div>');
    }
    if (Notification.permission === 'denied') {
      return cajaAvisos('<div class="aviso error"><p><b>Las notificaciones están bloqueadas</b> para esta app. Habilitalas en la configuración del celular (Notificaciones → Agro Lacau) y volvé a esta pantalla.</p></div>');
    }
    navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      cajaAvisos(sub && Notification.permission === 'granted'
        ? '<div class="tarjeta avisos-ok">' + icono('alerta') + '<span><b>Avisos activados en este celular.</b> Llegan aunque esté bloqueado.</span>' +
          '<button type="button" class="btn-texto" data-accion="desactivar-avisos">Desactivar</button></div>'
        : '<div class="aviso"><p><b>Recibí un aviso en este celular</b> cuando un producto quede por debajo de su mínimo, aunque esté bloqueado.</p>' +
          '<button type="button" class="btn btn-secundario" data-accion="activar-avisos">' + icono('alerta') + 'Activar avisos</button></div>');
    });
  }

  function activarAvisos() {
    cajaAvisos('<p class="sub">Activando avisos…</p>');
    Notification.requestPermission().then(function (permiso) {
      if (permiso !== 'granted') throw new Error('No se dio permiso para las notificaciones.');
      return Promise.all([navigator.serviceWorker.ready, pedirPush('GET')]);
    }).then(function (r) {
      var reg = r[0];
      return reg.pushManager.getSubscription().then(function (vieja) {
        return vieja || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64aBytes(r[1].clavePublica) });
      });
    }).then(function (sub) {
      return pedirPush('POST', { suscripcion: sub.toJSON(), nombre: datos.ultimoMonitoreador || '' });
    }).then(function () {
      mostrarToast('Listo: este celular va a recibir los avisos de stock bajo.');
      pintarAvisosPush();
    }).catch(function (e) {
      cajaAvisos('<div class="aviso error"><p>No se pudieron activar los avisos: ' + esc(e.message) + '</p>' +
        '<button type="button" class="btn btn-secundario" data-accion="activar-avisos">Probar de nuevo</button></div>');
    });
  }

  function desactivarAvisos() {
    navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (!sub) return;
      return pedirPush('DELETE', { suscripcion: sub.toJSON() }).catch(function () {}).then(function () { return sub.unsubscribe(); });
    }).then(pintarAvisosPush);
  }

  // ---------- Pantalla: Nuevo / editar monitoreo ----------

  // Monitoreo que se está cargando; se conserva si se sale y se vuelve a la pantalla.
  var borrador = null;

  function nuevoBorrador(lote) {
    var cultivo = cultivoEn(lote);
    return {
      loteId: lote.id,
      cultivo: cultivo,
      variedad: variedadEn(lote),
      fecha: hoy(),
      monitoreador: datos.ultimoMonitoreador || '',
      estadio: '',
      etapa: null,
      largo: 1,
      plagas: plagasDe(cultivo).map(function (u) { return { nombre: u.plaga, conteos: [0] }; }),
      malezas: [],
      notas: ''
    };
  }

  function borradorDesde(m) {
    var b = JSON.parse(JSON.stringify(m));
    b.editandoId = m.id;
    b.etapa = etapaDe(m);
    b.monitoreador = b.monitoreador || '';
    if (!b.plagas.length) b.plagas = plagasDe(m.cultivo).map(function (u) { return { nombre: u.plaga, conteos: [0] }; });
    return b;
  }

  function formMonitoreo(lote) {
    if (!lote) { borrador = null; location.hash = '#/'; return; }
    var b = borrador;
    var cantidad = cantidadPaneos(b) || 1;
    var volver = b.editandoId ? '#/monitoreo/' + b.editandoId : '#/lote/' + lote.id;
    var nombres = datos.monitoreos.map(function (m) { return m.monitoreador; })
      .filter(function (n, i, arr) { return n && arr.indexOf(n) === i; }).sort();

    var html =
      '<a class="volver" href="' + volver + '">' + icono('volver') + (b.editandoId ? 'Cancelar' : esc(lote.nombre)) + '</a>' +
      '<h1>' + (b.editandoId ? 'Editar monitoreo' : 'Nuevo monitoreo') + '</h1><p class="sub">' + esc(lote.nombre) + ' · ' + esc(cultivoConVariedad(b.cultivo, b.variedad)) + '</p>' +

      '<div class="tarjeta"><div class="campos-2">' +
      '<div class="campo"><label for="m-fecha">Fecha</label><input id="m-fecha" type="date" data-campo="fecha" value="' + b.fecha + '"/></div>' +
      '<div class="campo"><label for="m-monitoreador">Monitoreó</label><input id="m-monitoreador" data-campo="monitoreador" list="monitoreadores" autocomplete="name" placeholder="Nombre" value="' + esc(b.monitoreador) + '"/>' +
      '<datalist id="monitoreadores">' + nombres.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist></div>' +
      '</div>' +
      '<div class="campo"><label for="m-estadio">Estado del cultivo</label><input id="m-estadio" data-campo="estadio" placeholder="Ej: R5" value="' + esc(b.estadio) + '"/></div>' +
      '<label>Etapa del cultivo</label><div class="opciones" id="etapas">' +
      ETAPAS.map(function (e) {
        return '<button type="button" data-accion="etapa" data-valor="' + e.id + '" class="' + (b.etapa === e.id ? 'activo' : '') + '">' +
          e.nombre + '<small>' + e.ejemplo + '</small></button>';
      }).join('') + '</div>' +
      '<label>Tipo de paneo</label><div class="opciones">' +
      '<button type="button" data-accion="largo" data-valor="1" class="' + (b.largo === 1 ? 'activo' : '') + '">1 metro</button>' +
      '<button type="button" data-accion="largo" data-valor="0.5" class="' + (b.largo === 0.5 ? 'activo' : '') + '">½ metro</button>' +
      '</div></div>' +

      '<h2>' + icono('regla') + 'Paneos <span class="contador">' + cantidad + '</span></h2>';

    for (var i = 0; i < cantidad; i++) {
      html += '<div class="tarjeta"><div class="paneo-cabecera"><strong>Paneo ' + (i + 1) + '</strong>' +
        (cantidad > 1 ? '<button type="button" class="btn-peligro" data-accion="quitar-paneo" data-paneo="' + i + '">' + icono('borrar') + 'Quitar</button>' : '') +
        '</div>';
      b.plagas.forEach(function (p, j) {
        html += '<div class="plaga-fila"><span>' + esc(p.nombre) + '</span><div class="stepper">' +
          '<button type="button" data-accion="restar" data-plaga="' + j + '" data-paneo="' + i + '" aria-label="Restar">' + icono('menos') + '</button>' +
          '<input type="number" inputmode="numeric" min="0" data-plaga="' + j + '" data-paneo="' + i + '" value="' + p.conteos[i] + '" aria-label="' + esc(p.nombre) + ', paneo ' + (i + 1) + '"/>' +
          '<button type="button" data-accion="sumar" data-plaga="' + j + '" data-paneo="' + i + '" aria-label="Sumar">' + icono('mas') + '</button>' +
          '</div></div>';
      });
      html += '</div>';
    }

    html += '<div class="fila-botones dos" style="margin-bottom:12px"><button type="button" class="btn-suave" data-accion="agregar-paneo">' + icono('mas') + 'Agregar paneo</button>' +
      '<button type="button" class="btn-texto" data-accion="agregar-plaga">' + icono('mas') + 'Otra plaga</button></div>' +

      '<div class="resultado" id="resultado"></div>' +

      '<h2>' + icono('brote') + 'Malezas</h2><div class="tarjeta">' +
      (b.malezas.length ? '' : '<p class="sub" style="margin:0 0 12px">Sin malezas anotadas.</p>') +
      b.malezas.map(function (mz, k) {
        return '<div class="maleza-fila"><strong>' + esc(mz.nombre) + '</strong>' +
          '<button type="button" class="btn-peligro" data-accion="quitar-maleza" data-maleza="' + k + '">' + icono('borrar') + 'Quitar</button>' +
          '<div class="opciones chico">' + NIVELES.map(function (n) {
            return '<button type="button" data-accion="nivel" data-maleza="' + k + '" data-valor="' + n + '" class="' + (mz.nivel === n ? 'activo' : '') + '">' + n + '</button>';
          }).join('') + '</div></div>';
      }).join('') +
      '<select data-accion="agregar-maleza" aria-label="Agregar maleza"><option value="">+ Agregar maleza…</option>' +
      MALEZAS.map(function (n) { return '<option>' + n + '</option>'; }).join('') + '</select></div>' +

      '<h2>Notas</h2><div class="tarjeta"><textarea id="m-notas" rows="3" data-campo="notas" placeholder="Observaciones (opcional)">' + esc(b.notas) + '</textarea>' +
      botonDictado('m-notas') + '</div>' +

      '<div class="barra-guardar"><div><button type="button" class="btn-principal" data-accion="guardar-monitoreo">' +
      (b.editandoId ? 'Guardar cambios' : 'Guardar monitoreo') + '</button></div></div>';

    app.innerHTML = html;
    actualizarResultado();
  }

  function actualizarResultado() {
    var caja = document.getElementById('resultado');
    if (!caja || !borrador) return;
    var cantidad = cantidadPaneos(borrador);
    caja.innerHTML = '<h3>Resultado por metro lineal</h3>' +
      '<p class="nota">' + paneos(cantidad) + ' de ' + nombreLargo(borrador.largo) +
      ' = ' + num(cantidad * borrador.largo) + ' m revisados</p>' +
      resultados(borrador).map(filaResultado).join('');
  }

  function marcarEtapa() {
    document.querySelectorAll('#etapas button').forEach(function (btn) {
      btn.classList.toggle('activo', btn.dataset.valor === borrador.etapa);
    });
  }

  function guardarMonitoreo() {
    var b = borrador;
    var valores = {
      fecha: b.fecha || hoy(),
      monitoreador: b.monitoreador.trim(),
      estadio: b.estadio.trim(),
      etapa: b.etapa,
      largo: b.largo,
      cantidadPaneos: cantidadPaneos(b),
      plagas: b.plagas.map(function (p) { return { nombre: p.nombre, conteos: p.conteos.map(function (n) { return Number(n) || 0; }) }; }),
      malezas: b.malezas.slice(),
      notas: b.notas.trim()
    };
    var m;
    if (b.editandoId) {
      m = buscarMonitoreo(b.editandoId);
      if (!m) { alert('Este monitoreo fue borrado desde otro teléfono.'); borrador = null; location.hash = '#/lote/' + b.loteId; return; }
      Object.assign(m, valores);
    } else {
      m = Object.assign({ id: nuevoId(), loteId: b.loteId, campania: datos.campania, cultivo: b.cultivo, variedad: b.variedad }, valores);
      datos.monitoreos.push(m);
    }
    tocar(m);
    if (valores.monitoreador) datos.ultimoMonitoreador = valores.monitoreador;
    guardar();
    borrador = null;
    location.hash = b.editandoId ? '#/monitoreo/' + m.id : '#/lote/' + b.loteId;
  }

  // ---------- Pantalla: Ver monitoreo ----------

  function vistaMonitoreo(m) {
    var lote = buscarLote(m.loteId) || { nombre: 'Lote borrado', id: '' };
    var html =
      '<a class="volver" href="#/lote/' + lote.id + '">' + icono('volver') + esc(lote.nombre) + '</a>' +
      '<h1>Monitoreo ' + fecha(m.fecha) + '</h1>' +
      '<div class="datos-fila">' +
      '<span>' + icono('brote') + esc(cultivoConVariedad(m.cultivo, m.variedad)) + (etapaTexto(m) ? ' · ' + esc(etapaTexto(m)) : '') + '</span>' +
      '<span>' + icono('regla') + 'Paneo de ' + nombreLargo(m.largo) + ' · ' + paneos(cantidadPaneos(m)) + '</span>' +
      (m.monitoreador ? '<span>' + icono('persona') + esc(m.monitoreador) + '</span>' : '') +
      '</div>' +
      '<div class="resultado"><h3>Resultado por metro lineal</h3><p class="nota">' + num(cantidadPaneos(m) * m.largo) + ' m revisados</p>' +
      resultados(m).map(filaResultado).join('') + '</div>' +
      '<a class="btn btn-whatsapp" href="' + enlaceWhatsapp(m) + '" target="_blank" rel="noopener">' + icono('mensaje') + 'Compartir por WhatsApp</a>' +
      '<h2>Conteo por paneo</h2><div class="tarjeta">' +
      m.plagas.map(function (p) {
        return '<div class="plaga-fila"><span>' + esc(p.nombre) + '</span><span>' + p.conteos.join(' · ') + '</span></div>';
      }).join('') + '</div>' +
      '<h2>Malezas</h2><div class="tarjeta">' +
      (m.malezas.length ? m.malezas.map(function (mz) {
        return '<div class="plaga-fila"><span>' + esc(mz.nombre) + '</span><b>' + esc(mz.nivel) + '</b></div>';
      }).join('') : 'Sin malezas anotadas.') + '</div>' +
      (m.notas ? '<h2>Notas</h2><div class="tarjeta">' + esc(m.notas) + '</div>' : '') +
      '<div class="fila-botones">' +
      '<a class="btn btn-suave" href="#/monitoreo/' + m.id + '/editar">' + icono('editar') + 'Editar</a>' +
      '<button class="btn-peligro" data-accion="borrar-monitoreo" data-id="' + m.id + '">' + icono('borrar') + 'Borrar monitoreo</button></div>';
    app.innerHTML = html;
  }

  // ---------- Compartir por WhatsApp ----------

  function textoWhatsapp(m) {
    var lote = buscarLote(m.loteId) || { nombre: 'Lote', ha: '' };
    var lineas = [
      '*AgroLacau – Monitoreo*',
      '📍 ' + lote.nombre + ' (' + m.cultivo + (m.variedad ? ' ' + m.variedad : '') + (lote.ha ? ' · ' + lote.ha + ' ha' : '') + ')',
      '📅 ' + fecha(m.fecha) + (etapaTexto(m) ? ' · ' + etapaTexto(m) : '')
    ];
    if (m.monitoreador) lineas.push('👤 ' + m.monitoreador);
    lineas.push('🔎 ' + paneos(cantidadPaneos(m)) + ' de ' + nombreLargo(m.largo) + ' (' + num(cantidadPaneos(m) * m.largo) + ' m)');

    lineas.push('', '*Plagas (ind/m lineal)*');
    resultados(m).forEach(function (r) {
      lineas.push('• ' + r.nombre + ': ' + num(r.valor));
    });

    if (m.malezas.length) {
      lineas.push('', '*Malezas*');
      m.malezas.forEach(function (mz) { lineas.push('• ' + mz.nombre + ' – ' + mz.nivel); });
    }

    var desde = restarDias(m.fecha, DIAS_PRODUCTOS_RECIENTES);
    var productos = datos.aplicaciones.filter(function (a) {
      return a.loteId === m.loteId && a.fecha >= desde && a.fecha <= m.fecha;
    }).sort(porFechaDesc);
    if (productos.length) {
      lineas.push('', '*Productos aplicados (últimos ' + DIAS_PRODUCTOS_RECIENTES + ' días)*');
      productos.forEach(function (a) {
        lineas.push('• ' + fecha(a.fecha) + ' ' + a.producto + (a.dosis ? ' – ' + a.dosis : '') + ' (' + a.tipo + ')');
      });
    }

    if (m.notas) lineas.push('', '📝 ' + m.notas);
    return lineas.join('\n');
  }

  function enlaceWhatsapp(m) { return 'https://wa.me/?text=' + encodeURIComponent(textoWhatsapp(m)); }

  // ---------- Exportar ----------

  function exportarMonitoreos() {
    var filas = [['Campaña', 'Lote', 'Cultivo', 'Variedad', 'Fecha', 'Monitoreó', 'Estado del cultivo', 'Etapa', 'Tipo de paneo', 'Paneos', 'Plaga', 'Conteos', 'Ind/m', 'Malezas', 'Notas']];
    datos.monitoreos.slice().sort(function (a, b) { return a.fecha.localeCompare(b.fecha); }).forEach(function (m) {
      var lote = buscarLote(m.loteId) || { nombre: '' };
      var malezas = m.malezas.map(function (mz) { return mz.nombre + ' (' + mz.nivel + ')'; }).join(', ');
      resultados(m).forEach(function (r, i) {
        filas.push([m.campania, lote.nombre, m.cultivo, m.variedad || '', fecha(m.fecha), m.monitoreador || '', m.estadio, nombreEtapa(etapaDe(m)),
          nombreLargo(m.largo), cantidadPaneos(m), r.nombre, m.plagas[i].conteos.join(' '), num(r.valor), malezas, m.notas]);
      });
    });
    descargarCsv(filas, 'monitoreos');
  }

  function exportarAplicaciones() {
    var filas = [['Campaña', 'Lote', 'Cultivo', 'Variedad', 'Fecha', 'Producto', 'Tipo', 'Dosis', 'Notas']];
    datos.aplicaciones.slice().sort(function (a, b) { return a.fecha.localeCompare(b.fecha); }).forEach(function (a) {
      var lote = buscarLote(a.loteId) || { nombre: '', cultivos: {} };
      filas.push([a.campania, lote.nombre, lote.cultivos[a.campania] || '', variedadEn(lote, a.campania), fecha(a.fecha), a.producto, a.tipo, a.dosis, a.notas]);
    });
    descargarCsv(filas, 'productos-aplicados');
  }

  function descargarCsv(filas, nombre) {
    var csv = filas.map(function (f) {
      return f.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(';');
    }).join('\r\n');
    var url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = nombre + '-agrolacau-' + hoy() + '.csv';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ---------- Eventos ----------

  app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-accion]');
    if (!el || el.tagName === 'SELECT') return;
    var accion = el.dataset.accion;
    var b = borrador;
    var lote = b && buscarLote(b.loteId);

    if (accion === 'exportar') return exportarMonitoreos();
    if (accion === 'sincronizar') return sincronizar();
    if (accionCampo(accion, el)) return;
    if (accionStock(accion, el)) return;
    if (accion === 'ver-clave') {
      var campo = document.getElementById('e-clave');
      campo.type = campo.type === 'password' ? 'text' : 'password';
      el.textContent = campo.type === 'password' ? 'Ver' : 'Ocultar';
      return;
    }
    if (accion === 'desconectar') {
      if (!confirm('¿Desconectar este teléfono del equipo? Los datos quedan en el teléfono pero dejan de sincronizarse.')) return;
      guardarClaveEquipo(null);
      cambiarEstadoSync('desconectado');
      return vistaEquipo();
    }
    if (accion === 'usar-equipo') return conectar(datosDelEquipo.clave, datosDelEquipo);
    if (accion === 'sumar-telefono') return conectar(datosDelEquipo.clave, null);
    if (accion === 'exportar-aplicaciones') return exportarAplicaciones();

    if (accion === 'borrar-lote') {
      var l = buscarLote(el.dataset.id);
      if (!confirm('¿Borrar "' + l.nombre + '" con todos sus monitoreos y productos aplicados de todas las campañas?')) return;
      borrarRegistros('lotes', function (x) { return x.id === l.id; });
      borrarRegistros('monitoreos', function (x) { return x.loteId === l.id; });
      borrarRegistros('aplicaciones', function (x) { return x.loteId === l.id; });
      guardar();
      location.hash = '#/';
      return;
    }

    if (accion === 'borrar-aplicacion') {
      var ap = buscarAplicacion(el.dataset.id);
      if (!confirm('¿Borrar "' + ap.producto + '" del ' + fecha(ap.fecha) + '?' + (ap.productoId ? ' Lo descontado vuelve al stock.' : ''))) return;
      borrarRegistros('aplicaciones', function (x) { return x.id === ap.id; });
      // Se devuelve al stock lo que se había descontado.
      borrarRegistros('movimientos', function (x) { return x.aplicacionId === ap.id; });
      guardar();
      location.hash = '#/lote/' + ap.loteId;
      return;
    }

    if (accion === 'agregar-plaga-umbral') {
      var plaga = (prompt('Nombre de la plaga') || '').trim();
      if (!plaga) return;
      plagasDe(el.dataset.cultivo).push(sinUmbral(plaga));
      tocarUmbrales();
      guardar();
      vistaPlagas();
      return;
    }

    if (accion === 'quitar-plaga-umbral') {
      var lista = plagasDe(el.dataset.cultivo);
      var u = lista[Number(el.dataset.indice)];
      if (!confirm('¿Quitar "' + u.plaga + '" de ' + el.dataset.cultivo + '? Los monitoreos ya guardados no cambian.')) return;
      lista.splice(Number(el.dataset.indice), 1);
      tocarUmbrales();
      guardar();
      vistaPlagas();
      return;
    }

    if (accion === 'restablecer-umbrales') {
      if (!confirm('¿Volver las plagas de todos los cultivos a las iniciales?')) return;
      datos.umbrales = umbralesIniciales();
      tocarUmbrales();
      guardar();
      vistaPlagas();
      return;
    }

    if (accion === 'borrar-monitoreo') {
      var m = buscarMonitoreo(el.dataset.id);
      if (!confirm('¿Borrar este monitoreo?')) return;
      borrarRegistros('monitoreos', function (x) { return x.id === m.id; });
      guardar();
      location.hash = '#/lote/' + m.loteId;
      return;
    }

    if (!b) return;

    if (accion === 'sumar' || accion === 'restar') {
      var p = b.plagas[el.dataset.plaga];
      var i = Number(el.dataset.paneo);
      p.conteos[i] = Math.max(0, (Number(p.conteos[i]) || 0) + (accion === 'sumar' ? 1 : -1));
      el.parentNode.querySelector('input').value = p.conteos[i];
      actualizarResultado();
    } else if (accion === 'etapa') {
      b.etapa = el.dataset.valor;
      marcarEtapa();
      actualizarResultado();
    } else if (accion === 'largo') {
      b.largo = Number(el.dataset.valor);
      formMonitoreo(lote);
    } else if (accion === 'agregar-paneo') {
      b.plagas.forEach(function (p) { p.conteos.push(0); });
      formMonitoreo(lote);
    } else if (accion === 'quitar-paneo') {
      var idx = Number(el.dataset.paneo);
      b.plagas.forEach(function (p) { p.conteos.splice(idx, 1); });
      formMonitoreo(lote);
    } else if (accion === 'agregar-plaga') {
      var nombre = (prompt('Nombre de la plaga') || '').trim();
      if (!nombre) return;
      b.plagas.push({ nombre: nombre, conteos: new Array(cantidadPaneos(b) || 1).fill(0) });
      formMonitoreo(lote);
    } else if (accion === 'nivel') {
      b.malezas[el.dataset.maleza].nivel = el.dataset.valor;
      formMonitoreo(lote);
    } else if (accion === 'quitar-maleza') {
      b.malezas.splice(Number(el.dataset.maleza), 1);
      formMonitoreo(lote);
    } else if (accion === 'guardar-monitoreo') {
      guardarMonitoreo();
    }
  });

  // Acciones de la pantalla Mapa y gráficos; devuelve true si la manejó.
  function accionCampo(accion, el) {
    var d = campo.dibujo;
    var lote;
    switch (accion) {
      case 'ver-en-mapa':
        lote = buscarLote(el.dataset.id);
        if (campo.mapa && lote && lote.contorno) {
          window.scrollTo(0, 0);
          campo.mapa.fitBounds(lote.contorno, { padding: [30, 30], maxZoom: 17 });
        }
        return true;
      case 'guiar':
        campo.destinoId = el.dataset.id;
        if (campo.mapa) campo.mapa.closePopup();
        iniciarGps();
        if (campo.posicion) {
          // Muestra a la vez dónde estás y el lote al que vas.
          var destino = destinoActual();
          if (destino) campo.mapa.fitBounds([[campo.posicion.lat, campo.posicion.lng]].concat(destino.puntos), { padding: [40, 40], maxZoom: 17 });
          actualizarBandaGps();
        } else {
          campo.centrarEnGps = true;
          banda('Buscando tu ubicación para guiarte…');
        }
        return true;
      case 'dejar-de-guiar':
        campo.destinoId = null;
        actualizarBandaGps();
        return true;
      case 'punto-gps':
        if (!d) return true;
        if (!campo.posicion) { iniciarGps(); banda('Todavía no hay señal de GPS. Esperá unos segundos al aire libre.', 'aviso'); return true; }
        d.puntos.push([campo.posicion.lat, campo.posicion.lng]);
        pintarDibujo();
        return true;
      case 'deshacer-punto':
        if (d) { d.puntos.pop(); pintarDibujo(); }
        return true;
      case 'guardar-contorno':
        if (!d || d.puntos.length < 3) return true;
        lote = buscarLote(d.loteId);
        if (!lote) { alert('Este lote fue borrado desde otro teléfono.'); location.hash = '#/campo/mapa'; return true; }
        lote.contorno = d.puntos.map(function (p) { return [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6]; });
        if (!lote.ha) lote.ha = Math.round(hectareas(lote.contorno) * 10) / 10;
        tocar(lote);
        guardar();
        location.hash = '#/campo/mapa/' + lote.id;
        return true;
      case 'borrar-contorno':
        lote = buscarLote(el.dataset.id);
        if (!lote || !confirm('¿Quitar "' + lote.nombre + '" del mapa? El lote y sus monitoreos no se borran.')) return true;
        delete lote.contorno;
        tocar(lote);
        guardar();
        location.hash = '#/campo/mapa';
        return true;
      case 'color-mapa':
        modoColorElegido = el.dataset.valor;
        try { localStorage.setItem(CLAVE_COLOR_MAPA, el.dataset.valor); } catch (e) { /* sin almacenamiento: dura hasta recargar */ }
        document.querySelectorAll('#color-mapa button').forEach(function (b) { b.classList.toggle('activo', b === el); });
        var leyenda = document.getElementById('leyenda-mapa');
        if (leyenda) leyenda.innerHTML = leyendaMapa();
        pintarLotesEnMapa();
        return true;
      case 'vista-grafico':
        campo.vistaGrafico = el.dataset.valor;
        vistaGraficos();
        return true;
      case 'resumen-grafico':
        campo.resumen = el.dataset.valor;
        vistaGraficos();
        return true;
      case 'serie-grafico':
        campo.seriesOcultas[el.dataset.valor] = !campo.seriesOcultas[el.dataset.valor];
        el.classList.toggle('activo', !campo.seriesOcultas[el.dataset.valor]);
        actualizarSeries();
        return true;
    }
    return false;
  }

  function actualizarSeries() {
    if (!campo.grafico) return;
    campo.grafico.data.datasets.forEach(function (ds) {
      ds.hidden = !!campo.seriesOcultas[ds.plaga];
    });
    campo.grafico.update();
  }

  // Los globos del mapa frenan la propagación de los toques: sus botones se escuchan antes.
  document.addEventListener('click', function (e) {
    var el = e.target.closest('.popup-lote [data-accion]');
    if (el) accionCampo(el.dataset.accion, el);
  }, true);

  app.addEventListener('input', function (e) {
    var el = e.target;
    if (!borrador) return;
    if (el.dataset.campo) {
      borrador[el.dataset.campo] = el.value;
      // Al escribir "V6" o "R5" se elige sola la etapa.
      if (el.dataset.campo === 'estadio' && etapaDesdeTexto(el.value)) {
        borrador.etapa = etapaDesdeTexto(el.value);
        marcarEtapa();
        actualizarResultado();
      }
    } else if (el.dataset.plaga != null) {
      borrador.plagas[el.dataset.plaga].conteos[el.dataset.paneo] = Math.max(0, Number(el.value) || 0);
      actualizarResultado();
    }
  });

  app.addEventListener('change', function (e) {
    var el = e.target;
    if (el.dataset.accion === 'lote-grafico') {
      campo.loteGrafico = el.value;
      return vistaGraficos();
    }
    if (el.dataset.accion !== 'agregar-maleza' || !el.value || !borrador) return;
    borrador.malezas.push({ nombre: el.value, nivel: 'Baja' });
    formMonitoreo(buscarLote(borrador.loteId));
  });

  // ---------- Pantalla: Mapa y gráficos ----------

  // Las librerías del mapa y de los gráficos se cargan solo al entrar a esta pantalla.
  var LIBRERIAS = {
    leaflet: { js: '/vendor/leaflet/leaflet.js', css: '/vendor/leaflet/leaflet.css', global: 'L' },
    chart: { js: '/vendor/chartjs/chart.umd.js', global: 'Chart' }
  };
  var cargando = {};

  function cargarLibreria(nombre) {
    var lib = LIBRERIAS[nombre];
    if (window[lib.global]) return Promise.resolve();
    if (cargando[nombre]) return cargando[nombre];
    if (lib.css) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = lib.css;
      document.head.appendChild(link);
    }
    cargando[nombre] = new Promise(function (ok, error) {
      var script = document.createElement('script');
      script.src = lib.js;
      script.onload = ok;
      script.onerror = function () { delete cargando[nombre]; error(); };
      document.head.appendChild(script);
    });
    return cargando[nombre];
  }

  // Imagen satelital y capa de caminos/nombres (Esri). Se guardan en el teléfono a medida que se miran.
  var CAPA_SATELITE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  var CAPA_CAMINOS = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}';
  var CAPA_NOMBRES = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
  var VISTA_INICIAL = { centro: [-34.6, -60.9], zoom: 7 };
  var COLOR_ESTADO = { rojo: '#c0392b', amarillo: '#d99a06', verde: '#3f8f4a' };
  var COLOR_SIN_DATOS = '#e7ebe2';
  // Colores fijos por cultivo (paleta categórica, en orden; no se reutilizan los del semáforo).
  var COLOR_CULTIVO = {
    'Soja 1ra': '#2a78d6',
    'Soja 2da': '#1baf7a',
    'Maíz 1ra': '#eb6834',
    'Maíz 2da': '#e87ba4',
    'Girasol': '#eda100',
    'Trigo': '#008300',
    'Otro': '#8a8f87'
  };
  var CLAVE_COLOR_MAPA = 'agrolacau-color-mapa';

  // Cómo se pintan los lotes en el mapa: 'cultivo' o 'semaforo' (se recuerda en cada teléfono).
  var modoColorElegido = null;
  function modoColorMapa() {
    if (modoColorElegido) return modoColorElegido;
    try { return localStorage.getItem(CLAVE_COLOR_MAPA) === 'semaforo' ? 'semaforo' : 'cultivo'; } catch (e) { return 'cultivo'; }
  }

  function leyendaMapa() {
    var html;
    if (modoColorMapa() === 'cultivo') {
      var presentes = CULTIVOS.filter(function (c) { return lotesDibujados().some(function (l) { return cultivoEn(l) === c; }); });
      html = (presentes.length ? presentes : ['Soja 1ra', 'Soja 2da', 'Maíz 1ra']).map(function (c) {
        return '<span><i class="punto" style="background:' + COLOR_CULTIVO[c] + '"></i>' + c + '</span>';
      }).join('') + '<span><i class="punto"></i>Sin cultivo</span>';
    } else {
      html = '<span><i class="punto verde"></i>Recorrido ' + ESTADOS.verde.toLowerCase() + '</span>' +
        '<span><i class="punto amarillo"></i>' + ESTADOS.amarillo + '</span>' +
        '<span><i class="punto rojo"></i>' + ESTADOS.rojo + '</span><span><i class="punto"></i>Sin recorrer</span>';
    }
    return html + (datos.lugares.length ? '<span><i class="punto lugar"></i>Casco</span>' : '');
  }

  // Estado de la pantalla (se limpia al salir).
  var campo = {
    mapa: null,
    capaLotes: null,
    gps: null,          // id de watchPosition
    posicion: null,     // { lat, lng, precision }
    marcaGps: null,
    circuloGps: null,
    destinoId: null,    // lote al que se quiere llegar
    lineaDestino: null,
    centrarEnGps: false,
    dibujo: null,       // { loteId, puntos: [[lat, lng]], capa }
    grafico: null,
    vistaGrafico: 'plagas',
    loteGrafico: null,
    seriesOcultas: {},
    resumen: 'recorrida'
  };

  function salirDeCampo() {
    if (campo.gps != null) navigator.geolocation.clearWatch(campo.gps);
    if (campo.mapa) campo.mapa.remove();
    if (campo.grafico) campo.grafico.destroy();
    campo.gps = null;
    campo.mapa = null;
    campo.capaLotes = null;
    campo.marcaGps = null;
    campo.circuloGps = null;
    campo.lineaDestino = null;
    campo.dibujo = null;
    campo.grafico = null;
  }

  function pestaniasCampo(activa) {
    return '<div class="opciones pestanias">' +
      '<a class="' + (activa === 'mapa' ? 'activo' : '') + '" href="#/campo/mapa">' + icono('mapa') + 'Mapa</a>' +
      '<a class="' + (activa === 'graficos' ? 'activo' : '') + '" href="#/campo/graficos">' + icono('grafico') + 'Gráficos</a></div>';
  }

  // ----- Geometría (los lotes miden pocos km: alcanza con una proyección plana local) -----

  var M_POR_GRADO_LAT = 110574;

  function aMetros(punto, latRef) {
    return [punto[1] * 111320 * Math.cos(latRef * Math.PI / 180), punto[0] * M_POR_GRADO_LAT];
  }

  function hectareas(puntos) {
    if (puntos.length < 3) return 0;
    var latRef = puntos[0][0];
    var xy = puntos.map(function (p) { return aMetros(p, latRef); });
    var area = 0;
    for (var i = 0; i < xy.length; i++) {
      var j = (i + 1) % xy.length;
      area += xy[i][0] * xy[j][1] - xy[j][0] * xy[i][1];
    }
    return Math.abs(area) / 2 / 10000;
  }

  function centroDe(puntos) {
    var lat = 0;
    var lng = 0;
    puntos.forEach(function (p) { lat += p[0]; lng += p[1]; });
    return [lat / puntos.length, lng / puntos.length];
  }

  // ¿El punto está dentro del contorno? (algoritmo del rayo)
  function dentroDe(punto, contorno) {
    var dentro = false;
    for (var i = 0, j = contorno.length - 1; i < contorno.length; j = i++) {
      var a = contorno[i];
      var b = contorno[j];
      if ((a[1] > punto[1]) !== (b[1] > punto[1]) &&
          punto[0] < (b[0] - a[0]) * (punto[1] - a[1]) / (b[1] - a[1]) + a[0]) dentro = !dentro;
    }
    return dentro;
  }

  function distanciaMetros(a, b) {
    var rad = Math.PI / 180;
    var dLat = (b[0] - a[0]) * rad;
    var dLng = (b[1] - a[1]) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  function rumbo(a, b) {
    var rad = Math.PI / 180;
    var y = Math.sin((b[1] - a[1]) * rad) * Math.cos(b[0] * rad);
    var x = Math.cos(a[0] * rad) * Math.sin(b[0] * rad) - Math.sin(a[0] * rad) * Math.cos(b[0] * rad) * Math.cos((b[1] - a[1]) * rad);
    var grados = (Math.atan2(y, x) / rad + 360) % 360;
    return ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'][Math.round(grados / 45) % 8];
  }

  function textoDistancia(m) { return m < 1000 ? Math.round(m / 10) * 10 + ' m' : num(m / 1000) + ' km'; }

  function lotesDibujados() { return datos.lotes.filter(function (l) { return l.contorno && l.contorno.length >= 3; }); }

  function estadoLote(l) {
    var r = recorridaDe(l);
    return r ? r.estado : null;
  }

  // Línea de la etiqueta del mapa con la última recorrida: "27/12 · hace 3 días" o "Sin recorrer".
  function textoRecorridaCorto(l) {
    var r = recorridaDe(l);
    return r ? fecha(r.fecha).slice(0, 5) + ' · ' + textoHace(r.dias) : 'Sin recorrer';
  }

  // ----- Mapa -----

  function vistaMapa(loteFoco) {
    var dibujados = lotesDibujados();
    var sinDibujar = datos.lotes.filter(function (l) { return !l.contorno || l.contorno.length < 3; }).sort(porNombre);
    var html = '<h1>Mapa y gráficos</h1>' + pestaniasCampo('mapa') +
      '<div id="banda-gps" class="banda-gps"></div>' +
      '<div class="opciones chico color-mapa" id="color-mapa"><span>Pintar por:</span>' +
      '<button type="button" data-accion="color-mapa" data-valor="cultivo" class="' + (modoColorMapa() === 'cultivo' ? 'activo' : '') + '">Cultivo</button>' +
      '<button type="button" data-accion="color-mapa" data-valor="semaforo" class="' + (modoColorMapa() === 'semaforo' ? 'activo' : '') + '">Semáforo</button></div>' +
      '<div id="mapa" class="mapa"></div>' +
      '<div class="leyenda-mapa" id="leyenda-mapa">' + leyendaMapa() + '</div>';

    if (sinDibujar.length) {
      html += '<h2>Lotes sin dibujar <span class="contador">' + sinDibujar.length + '</span></h2><div class="lista">' +
        sinDibujar.map(function (l) {
          return '<a class="item" href="#/campo/dibujar/' + l.id + '"><span class="item-icono">' + icono('editar') + '</span>' +
            '<div class="item-cuerpo"><div class="item-titulo">' + esc(l.nombre) + '</div>' +
            '<div class="item-detalle">Tocá para dibujar su contorno en el mapa</div></div>' + icono('flecha') + '</a>';
        }).join('') + '</div>';
    }
    if (dibujados.length) {
      html += '<h2>Lotes en el mapa <span class="contador">' + dibujados.length + '</span></h2><div class="lista">' +
        dibujados.sort(porNombre).map(function (l) {
          return '<div class="item"><div class="item-cuerpo"><div class="item-titulo">' + esc(l.nombre) + '</div>' +
            '<div class="item-detalle">' + num(hectareas(l.contorno)) + ' ha dibujadas</div></div>' +
            '<button type="button" class="btn-suave" data-accion="ver-en-mapa" data-id="' + l.id + '">Ver</button>' +
            '<a class="btn btn-texto" href="#/campo/dibujar/' + l.id + '" aria-label="Redibujar ' + esc(l.nombre) + '">' + icono('editar') + '</a></div>';
        }).join('') + '</div>';
    }
    app.innerHTML = html;
    banda('Cargando mapa…');

    cargarLibreria('leaflet').then(function () {
      if (!document.getElementById('mapa')) return;
      crearMapa();
      pintarLotesEnMapa();
      var foco = loteFoco && loteFoco.contorno && loteFoco.contorno.length >= 3 ? loteFoco : null;
      if (foco) campo.mapa.fitBounds(foco.contorno, { padding: [30, 30], maxZoom: 17 });
      else if (dibujados.length) campo.mapa.fitBounds(dibujados.map(function (l) { return l.contorno; }), { padding: [20, 20], maxZoom: 16 });
      else campo.centrarEnGps = true;
      iniciarGps();
    }).catch(function () {
      banda('No se pudo cargar el mapa. Abrí esta pantalla una vez con señal para guardarlo en el teléfono.', 'error');
    });
  }

  function crearMapa() {
    var L = window.L;
    campo.mapa = L.map('mapa', { zoomControl: true, attributionControl: true })
      .setView(VISTA_INICIAL.centro, VISTA_INICIAL.zoom);
    var opciones = { maxNativeZoom: 18, maxZoom: 20, crossOrigin: true };
    L.tileLayer(CAPA_SATELITE, Object.assign({ attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics' }, opciones)).addTo(campo.mapa);
    var referencias = L.layerGroup([L.tileLayer(CAPA_CAMINOS, opciones), L.tileLayer(CAPA_NOMBRES, opciones)]).addTo(campo.mapa);
    L.control.layers(null, { 'Caminos y nombres': referencias }, { position: 'topright' }).addTo(campo.mapa);
    campo.capaLotes = L.layerGroup().addTo(campo.mapa);
    // Con poco zoom los nombres de los lotes se amontonan: se muestran al acercarse.
    function nombresSegunZoom() { campo.mapa.getContainer().classList.toggle('mapa-lejos', campo.mapa.getZoom() < 13); }
    campo.mapa.on('zoomend', nombresSegunZoom);
    nombresSegunZoom();
    // El punto de ubicación va por encima de los nombres de los lotes.
    campo.mapa.createPane('gps').style.zIndex = 660;

    // Botón "dónde estoy".
    var BotonGps = L.Control.extend({
      options: { position: 'bottomright' },
      onAdd: function () {
        var boton = L.DomUtil.create('button', 'boton-gps');
        boton.type = 'button';
        boton.title = 'Dónde estoy';
        boton.setAttribute('aria-label', 'Centrar el mapa en dónde estoy');
        boton.innerHTML = icono('ubicacion');
        L.DomEvent.disableClickPropagation(boton);
        L.DomEvent.on(boton, 'click', function () {
          if (campo.posicion) campo.mapa.setView([campo.posicion.lat, campo.posicion.lng], Math.max(campo.mapa.getZoom(), 16));
          else { campo.centrarEnGps = true; iniciarGps(); }
        });
        return boton;
      }
    });
    campo.mapa.addControl(new BotonGps());
    campo.mapa.on('click', function (e) {
      if (!campo.dibujo) return;
      campo.dibujo.puntos.push([e.latlng.lat, e.latlng.lng]);
      pintarDibujo();
    });
  }

  function pintarLotesEnMapa() {
    if (!campo.mapa) return;
    var L = window.L;
    campo.capaLotes.clearLayers();
    lotesDibujados().forEach(function (l) {
      if (campo.dibujo && campo.dibujo.loteId === l.id) return;
      var porCultivo = modoColorMapa() === 'cultivo';
      var cultivo = cultivoEn(l);
      var estado = estadoLote(l);
      var relleno = porCultivo ? (cultivo ? COLOR_CULTIVO[cultivo] || COLOR_CULTIVO.Otro : COLOR_SIN_DATOS)
        : (estado ? COLOR_ESTADO[estado] : COLOR_SIN_DATOS);
      var conColor = relleno !== COLOR_SIN_DATOS;
      var poligono = L.polygon(l.contorno, {
        color: '#ffffff',
        weight: 2,
        fillColor: relleno,
        fillOpacity: conColor ? 0.5 : 0.3
      });
      // La etiqueta dice el cultivo (al pintar por cultivo) y cuándo se recorrió por última vez.
      poligono.bindTooltip(esc(l.nombre) + (porCultivo && cultivo ? '<small>' + esc(cultivo) + '</small>' : '') +
        (cultivo ? '<small>' + esc(textoRecorridaCorto(l)) + '</small>' : ''),
        { permanent: true, direction: 'center', className: 'etiqueta-lote' });
      if (!campo.dibujo) poligono.bindPopup(function () { return popupLote(l); }, { maxWidth: 260 });
      poligono.addTo(campo.capaLotes);
    });
    // Puntos de referencia (casco, etc.)
    datos.lugares.forEach(function (lugar) {
      if (!lugar.punto) return;
      var marca = L.marker(lugar.punto, {
        icon: L.divIcon({ className: 'marca-lugar', html: icono('casa') + '<span>' + esc(lugar.nombre) + '</span>', iconSize: null, iconAnchor: [19, 19] }),
        keyboard: false
      });
      if (!campo.dibujo) marca.bindPopup(function () { return popupLugar(lugar); }, { maxWidth: 240 });
      marca.addTo(campo.capaLotes);
    });
  }

  function buscarLugar(id) { return datos.lugares.find(function (x) { return x.id === id; }); }

  function popupLugar(lugar) {
    return '<div class="popup-lote"><b>' + esc(lugar.nombre) + '</b>' +
      '<div class="popup-botones">' +
      '<button type="button" class="btn-suave" data-accion="guiar" data-id="' + lugar.id + '">Guiarme</button>' +
      '<a class="btn btn-texto" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' +
      lugar.punto[0].toFixed(6) + ',' + lugar.punto[1].toFixed(6) + '">Abrir en Google Maps</a></div></div>';
  }

  // Destino de "Guiarme": un lote dibujado o un punto de referencia.
  function destinoActual() {
    var id = campo.destinoId;
    var lote = id && buscarLote(id);
    if (lote && lote.contorno && lote.contorno.length >= 3) {
      return { nombre: lote.nombre, centro: centroDe(lote.contorno), puntos: lote.contorno,
        llegaste: function (p) { return dentroDe(p, lote.contorno); } };
    }
    var lugar = id && buscarLugar(id);
    if (lugar && lugar.punto) {
      return { nombre: lugar.nombre, centro: lugar.punto, puntos: [lugar.punto],
        llegaste: function (p) { return distanciaMetros(p, lugar.punto) < 80; } };
    }
    return null;
  }

  function popupLote(l) {
    var cultivo = cultivoEn(l);
    var recorrida = recorridaDe(l);
    var centro = centroDe(l.contorno);
    return '<div class="popup-lote"><b>' + esc(l.nombre) + '</b>' +
      '<div>' + (cultivo ? esc(cultivoConVariedad(cultivo, variedadEn(l))) + ' · ' : '') + num(hectareas(l.contorno)) + ' ha</div>' +
      '<div>' + (recorrida ? 'Última recorrida: ' + fecha(recorrida.fecha) + ' ' + chipRecorrida(recorrida) +
        (recorrida.monitoreador ? ' · ' + esc(recorrida.monitoreador) : '') : 'Sin recorrer en la campaña') + '</div>' +
      '<div class="popup-botones">' +
      '<a class="btn btn-secundario" href="#/lote/' + l.id + '">Ver lote</a>' +
      '<button type="button" class="btn-suave" data-accion="guiar" data-id="' + l.id + '">Guiarme</button>' +
      '<a class="btn btn-texto" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' +
      centro[0].toFixed(6) + ',' + centro[1].toFixed(6) + '">Abrir en Google Maps</a></div></div>';
  }

  // ----- GPS -----

  function iniciarGps() {
    if (campo.gps != null) return;
    if (!navigator.geolocation) return banda('Este teléfono no permite usar la ubicación.', 'error');
    campo.gps = navigator.geolocation.watchPosition(posicionNueva, function (error) {
      campo.gps = null;
      banda(error.code === 1
        ? 'Para ver dónde estás, permití el acceso a la ubicación en la configuración del navegador.'
        : 'Buscando señal de GPS… Probá al aire libre.', 'aviso');
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
    if (!campo.posicion) banda('Buscando tu ubicación…');
  }

  function posicionNueva(pos) {
    if (!campo.mapa) return;
    var L = window.L;
    var p = { lat: pos.coords.latitude, lng: pos.coords.longitude, precision: pos.coords.accuracy };
    campo.posicion = p;
    var punto = [p.lat, p.lng];
    if (!campo.marcaGps) {
      campo.circuloGps = L.circle(punto, { radius: p.precision, color: '#2a78d6', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(campo.mapa);
      campo.marcaGps = L.circleMarker(punto, { pane: 'gps', radius: 8, color: '#ffffff', weight: 3, fillColor: '#2a78d6', fillOpacity: 1, interactive: false }).addTo(campo.mapa);
    } else {
      campo.marcaGps.setLatLng(punto);
      campo.circuloGps.setLatLng(punto).setRadius(p.precision);
    }
    if (campo.centrarEnGps) {
      campo.centrarEnGps = false;
      campo.mapa.setView(punto, 16);
    }
    actualizarBandaGps();
  }

  function actualizarBandaGps() {
    var p = campo.posicion;
    if (campo.dibujo) return pintarDibujo();
    if (!p) return;
    var punto = [p.lat, p.lng];
    var dibujados = lotesDibujados();
    var aqui = dibujados.find(function (l) { return dentroDe(punto, l.contorno); });
    var destino = destinoActual();
    var html;

    if (campo.lineaDestino) { campo.lineaDestino.remove(); campo.lineaDestino = null; }
    if (destino) {
      var centro = destino.centro;
      if (destino.llegaste(punto)) {
        html = '<b>Llegaste a ' + esc(destino.nombre) + '</b>';
        campo.destinoId = null;
      } else {
        campo.lineaDestino = window.L.polyline([punto, centro], { color: '#ffffff', weight: 3, dashArray: '6 8', interactive: false }).addTo(campo.mapa);
        html = 'Hacia <b>' + esc(destino.nombre) + '</b>: ' + textoDistancia(distanciaMetros(punto, centro)) + ' al ' + rumbo(punto, centro) +
          ' <button type="button" class="btn-texto" data-accion="dejar-de-guiar">Terminar</button>';
      }
    } else if (aqui) {
      var r = recorridaDe(aqui);
      html = 'Estás en <b>' + esc(aqui.nombre) + '</b>' + (cultivoEn(aqui) ? ' · ' + esc(cultivoConVariedad(cultivoEn(aqui), variedadEn(aqui))) : '') +
        ' <a class="btn-texto" href="#/lote/' + aqui.id + '">Ver lote</a>' +
        '<small>' + (r ? 'Última recorrida: ' + fecha(r.fecha) + ' (' + textoHace(r.dias) + ')' : 'Sin recorrer en la campaña') + '</small>';
    } else if (dibujados.length) {
      var cercano = dibujados.map(function (l) { return { lote: l, d: distanciaMetros(punto, centroDe(l.contorno)) }; })
        .sort(function (a, b) { return a.d - b.d; })[0];
      html = 'Fuera de los lotes · el más cercano es <b>' + esc(cercano.lote.nombre) + '</b>, a ' + textoDistancia(cercano.d) + ' al ' + rumbo(punto, centroDe(cercano.lote.contorno));
    } else {
      html = 'Tu ubicación está marcada en azul. Dibujá los lotes para saber en cuál estás.';
    }
    banda(html + '<small>Precisión del GPS: ±' + Math.round(p.precision) + ' m</small>', 'ok', true);
  }

  function banda(contenido, tipo, esHtml) {
    var caja = document.getElementById('banda-gps');
    if (!caja) return;
    caja.className = 'banda-gps ' + (tipo || '');
    caja.innerHTML = icono('ubicacion') + '<span>' + (esHtml ? contenido : esc(contenido)) + '</span>';
  }

  // ----- Dibujar el contorno de un lote -----

  function vistaDibujo(lote) {
    app.innerHTML = '<a class="volver" href="#/campo/mapa">' + icono('volver') + 'Mapa</a>' +
      '<h1>Dibujar ' + esc(lote.nombre) + '</h1>' +
      '<div id="banda-gps" class="banda-gps"></div>' +
      '<div id="mapa" class="mapa"></div>' +
      '<div class="fila-botones dos">' +
      '<button type="button" class="btn-suave" data-accion="punto-gps">' + icono('ubicacion') + 'Punto donde estoy</button>' +
      '<button type="button" class="btn-suave" data-accion="deshacer-punto">' + icono('volver') + 'Deshacer punto</button></div>' +
      '<div class="fila-botones dos">' +
      '<a class="btn btn-texto" href="#/campo/mapa">Cancelar</a>' +
      '<button type="button" class="btn-principal" data-accion="guardar-contorno" id="guardar-contorno" disabled>Guardar contorno</button></div>' +
      (lote.contorno ? '<div class="fila-botones"><button type="button" class="btn-peligro" data-accion="borrar-contorno" data-id="' + lote.id + '">' +
        icono('borrar') + 'Quitar el lote del mapa</button></div>' : '');
    banda('Cargando mapa…');

    cargarLibreria('leaflet').then(function () {
      if (!document.getElementById('mapa')) return;
      crearMapa();
      campo.dibujo = { loteId: lote.id, puntos: [], capa: window.L.layerGroup().addTo(campo.mapa) };
      pintarLotesEnMapa();
      var dibujados = lotesDibujados();
      if (lote.contorno && lote.contorno.length >= 3) campo.mapa.fitBounds(lote.contorno, { padding: [30, 30] });
      else if (dibujados.length) campo.mapa.fitBounds(dibujados.map(function (l) { return l.contorno; }), { padding: [20, 20], maxZoom: 16 });
      else campo.centrarEnGps = true;
      // El contorno anterior se muestra de referencia mientras se dibuja el nuevo.
      if (lote.contorno) window.L.polygon(lote.contorno, { color: '#ffffff', weight: 1, dashArray: '4 6', fill: false, interactive: false }).addTo(campo.mapa);
      iniciarGps();
      pintarDibujo();
    }).catch(function () {
      banda('No se pudo cargar el mapa. Abrí esta pantalla una vez con señal para guardarlo en el teléfono.', 'error');
    });
  }

  function pintarDibujo() {
    var d = campo.dibujo;
    if (!d) return;
    var L = window.L;
    d.capa.clearLayers();
    if (d.puntos.length >= 2) {
      L.polygon(d.puntos, { color: '#ffffff', weight: 3, fillColor: '#526344', fillOpacity: 0.35, interactive: false }).addTo(d.capa);
    }
    d.puntos.forEach(function (p, i) {
      L.circleMarker(p, { radius: 7, color: '#244331', weight: 2, fillColor: i === 0 ? '#ffffff' : '#e7ebe2', fillOpacity: 1, interactive: false }).addTo(d.capa);
    });
    var n = d.puntos.length;
    banda(n === 0
      ? 'Tocá el mapa en cada esquina del lote, en orden. También podés caminar el borde y usar “Punto donde estoy”.'
      : n + (n === 1 ? ' punto' : ' puntos') + (n >= 3 ? ' · ' + num(hectareas(d.puntos)) + ' ha' : ' · faltan ' + (3 - n) + ' para cerrar el lote'),
      n >= 3 ? 'ok' : '');
    var guardarBtn = document.getElementById('guardar-contorno');
    if (guardarBtn) guardarBtn.disabled = n < 3;
  }

  // ----- Gráficos -----

  // Colores fijos por plaga (siempre en el mismo orden, nunca rotados).
  var COLORES_SERIE = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
  var GRILLA = '#e3e6e0';
  var TEXTO_EJES = '#5f6a60';

  function colorDePlaga(cultivo, nombre) {
    var orden = plagasDe(cultivo).map(function (u) { return u.plaga; });
    var i = orden.indexOf(nombre);
    if (i === -1) i = orden.length + (nombre.length % 3);
    return COLORES_SERIE[i % COLORES_SERIE.length];
  }

  function vistaGraficos() {
    if (campo.grafico) { campo.grafico.destroy(); campo.grafico = null; }
    var conMonitoreos = datos.lotes.filter(function (l) { return cultivoEn(l) && monitoreosDe(l.id).length; }).sort(porNombre);
    if (!buscarLote(campo.loteGrafico) || !monitoreosDe(campo.loteGrafico).length) {
      var masReciente = conMonitoreos.slice().sort(function (a, b) { return monitoreosDe(b.id)[0].fecha.localeCompare(monitoreosDe(a.id)[0].fecha); })[0];
      campo.loteGrafico = masReciente ? masReciente.id : null;
    }
    var html = '<h1>Mapa y gráficos</h1>' + pestaniasCampo('graficos') +
      '<div class="opciones" id="vista-grafico">' +
      '<button type="button" data-accion="vista-grafico" data-valor="plagas" class="' + (campo.vistaGrafico === 'plagas' ? 'activo' : '') + '">Plagas</button>' +
      '<button type="button" data-accion="vista-grafico" data-valor="resumen" class="' + (campo.vistaGrafico === 'resumen' ? 'activo' : '') + '">Resumen de la campaña</button></div>';

    if (campo.vistaGrafico === 'plagas') {
      if (!conMonitoreos.length) {
        app.innerHTML = html + '<p class="vacio">Todavía no hay monitoreos en la campaña ' + esc(datos.campania) + '.</p>';
        return;
      }
      html += '<div class="campo"><label for="g-lote">Lote</label><select id="g-lote" data-accion="lote-grafico">' +
        conMonitoreos.map(function (l) {
          return '<option value="' + l.id + '"' + (l.id === campo.loteGrafico ? ' selected' : '') + '>' + esc(l.nombre) + ' · ' + esc(cultivoEn(l)) + '</option>';
        }).join('') + '</select></div>';
    } else {
      html += '<div class="chips" role="group" aria-label="Qué mostrar">' + [['recorrida', 'Recorrida de los lotes'], ['productos', 'Productos por tipo'], ['hectareas', 'Hectáreas por cultivo']].map(function (o) {
        return '<button type="button" class="chip-filtro' + (campo.resumen === o[0] ? ' activo' : '') + '" data-accion="resumen-grafico" data-valor="' + o[0] + '">' + o[1] + '</button>';
      }).join('') + '</div>';
    }
    html += '<div class="tarjeta tarjeta-grafico"><div id="titulo-grafico" class="titulo-grafico"></div>' +
      '<div class="lienzo-grafico"><canvas id="grafico" role="img"></canvas></div><div id="series-grafico" class="chips"></div></div>' +
      '<details class="tabla-datos"><summary>Ver los datos en tabla</summary><div id="tabla-grafico"></div></details>';
    app.innerHTML = html;

    cargarLibreria('chart').then(function () {
      if (!document.getElementById('grafico')) return;
      if (campo.vistaGrafico === 'plagas') graficoPlagas(buscarLote(campo.loteGrafico));
      else graficoResumen();
    }).catch(function () {
      document.querySelector('.lienzo-grafico').innerHTML = '<p class="vacio">No se pudo cargar el gráfico. Abrí esta pantalla una vez con señal.</p>';
    });
  }

  function opcionesBase() {
    window.Chart.defaults.font.family = 'Manrope, system-ui, sans-serif';
    window.Chart.defaults.color = TEXTO_EJES;
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 250 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1d2420',
          padding: 10,
          cornerRadius: 8,
          titleFont: { weight: '700' },
          boxPadding: 4
        }
      }
    };
  }

  function graficoPlagas(lote) {
    var monitoreos = monitoreosDe(lote.id).slice().reverse();
    var cultivo = cultivoEn(lote);
    var nombres = [];
    monitoreos.forEach(function (m) { m.plagas.forEach(function (p) { if (nombres.indexOf(p.nombre) === -1) nombres.push(p.nombre); }); });
    var tiempo = function (m) { return new Date(m.fecha + 'T12:00:00').getTime(); };

    var series = [];
    nombres.forEach(function (nombre) {
      var color = colorDePlaga(cultivo, nombre);
      var valores = monitoreos.map(function (m) {
        var r = resultados(m).find(function (x) { return x.nombre === nombre; });
        return r ? { x: tiempo(m), y: Math.round(r.valor * 10) / 10 } : null;
      }).filter(Boolean);
      series.push({
        label: nombre, plaga: nombre, data: valores, borderColor: color, backgroundColor: color,
        borderWidth: 2, pointRadius: 4, pointHoverRadius: 6, pointBorderColor: '#ffffff', pointBorderWidth: 2, tension: 0,
        hidden: !!campo.seriesOcultas[nombre]
      });
    });

    document.getElementById('titulo-grafico').innerHTML = '<b>' + esc(lote.nombre) + '</b> · individuos por metro lineal en cada monitoreo';
    document.getElementById('grafico').setAttribute('aria-label', 'Evolución de plagas en ' + lote.nombre);
    var opciones = opcionesBase();
    opciones.interaction = { mode: 'index', intersect: false };
    opciones.scales = {
      x: {
        type: 'linear',
        grid: { display: false },
        border: { color: GRILLA },
        ticks: {
          maxTicksLimit: 6,
          callback: function (v) { var d = new Date(v); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); }
        }
      },
      y: { beginAtZero: true, grid: { color: GRILLA }, border: { display: false }, title: { display: true, text: 'ind/m' } }
    };
    // El eje de fechas va del primer al último monitoreo, con un margen de dos días.
    opciones.scales.x.min = tiempo(monitoreos[0]) - 2 * 864e5;
    opciones.scales.x.max = tiempo(monitoreos[monitoreos.length - 1]) + 2 * 864e5;
    opciones.plugins.tooltip.callbacks = {
      title: function (items) { return items.length ? fecha(new Date(items[0].parsed.x).toISOString().slice(0, 10)) : ''; },
      label: function (item) { return ' ' + item.dataset.label + ': ' + num(item.parsed.y) + ' ind/m'; }
    };
    campo.grafico = new window.Chart(document.getElementById('grafico'), { type: 'line', data: { datasets: series }, options: opciones });

    // Botones para mostrar u ocultar cada plaga (sirven de leyenda).
    document.getElementById('series-grafico').innerHTML = nombres.map(function (nombre) {
      return '<button type="button" class="chip-filtro' + (campo.seriesOcultas[nombre] ? '' : ' activo') + '" data-accion="serie-grafico" data-valor="' + esc(nombre) + '">' +
        '<i class="muestra" style="background:' + colorDePlaga(cultivo, nombre) + '"></i>' + esc(nombre) + '</button>';
    }).join('');

    document.getElementById('tabla-grafico').innerHTML = '<table><thead><tr><th>Fecha</th>' +
      nombres.map(function (n) { return '<th>' + esc(n) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      monitoreos.slice().reverse().map(function (m) {
        var rs = resultados(m);
        return '<tr><td>' + fecha(m.fecha) + '</td>' + nombres.map(function (n) {
          var r = rs.find(function (x) { return x.nombre === n; });
          return '<td>' + (r ? num(r.valor) : '—') + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table>';
  }

  function graficoResumen() {
    var lotes = datos.lotes.filter(function (l) { return cultivoEn(l); });
    var etiquetas;
    var valores;
    var colores;
    var titulo;
    var unidad;

    if (campo.resumen === 'recorrida') {
      var cuenta = { rojo: 0, amarillo: 0, verde: 0, sin: 0 };
      lotes.forEach(function (l) { var e = estadoLote(l); cuenta[e || 'sin']++; });
      etiquetas = [ESTADOS.verde, ESTADOS.amarillo, ESTADOS.rojo, 'Sin recorrer'];
      valores = [cuenta.verde, cuenta.amarillo, cuenta.rojo, cuenta.sin];
      colores = [COLOR_ESTADO.verde, COLOR_ESTADO.amarillo, COLOR_ESTADO.rojo, '#b9c0b4'];
      titulo = 'Cuándo se recorrió cada lote por última vez';
      unidad = 'lotes';
    } else if (campo.resumen === 'productos') {
      var aplicaciones = datos.aplicaciones.filter(function (a) { return a.campania === datos.campania; });
      etiquetas = TIPOS_PRODUCTO.filter(function (t) { return aplicaciones.some(function (a) { return a.tipo === t; }); });
      valores = etiquetas.map(function (t) { return aplicaciones.filter(function (a) { return a.tipo === t; }).length; });
      colores = '#526344';
      titulo = 'Productos aplicados por tipo';
      unidad = 'aplicaciones';
    } else {
      etiquetas = CULTIVOS.filter(function (c) { return lotes.some(function (l) { return cultivoEn(l) === c; }); });
      valores = etiquetas.map(function (c) {
        return lotes.filter(function (l) { return cultivoEn(l) === c; }).reduce(function (s, l) { return s + (Number(l.ha) || 0); }, 0);
      });
      colores = '#526344';
      titulo = 'Hectáreas por cultivo';
      unidad = 'ha';
    }

    document.getElementById('titulo-grafico').innerHTML = '<b>' + titulo + '</b> · campaña ' + esc(datos.campania);
    document.getElementById('grafico').setAttribute('aria-label', titulo);
    document.getElementById('series-grafico').innerHTML = '';
    if (!etiquetas.length || !valores.some(function (v) { return v > 0; })) {
      document.querySelector('.lienzo-grafico').innerHTML = '<p class="vacio">Todavía no hay datos para mostrar.</p>';
      document.getElementById('tabla-grafico').innerHTML = '';
      return;
    }
    var opciones = opcionesBase();
    opciones.scales = {
      x: { grid: { display: false }, border: { color: GRILLA } },
      y: { beginAtZero: true, grid: { color: GRILLA }, border: { display: false }, ticks: { precision: 0 } }
    };
    opciones.plugins.tooltip.callbacks = { label: function (item) { return ' ' + num(item.parsed.y) + ' ' + unidad; } };
    campo.grafico = new window.Chart(document.getElementById('grafico'), {
      type: 'bar',
      data: { labels: etiquetas, datasets: [{ data: valores, backgroundColor: colores, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 56 }] },
      options: opciones
    });
    document.getElementById('tabla-grafico').innerHTML = '<table><tbody>' + etiquetas.map(function (e, i) {
      return '<tr><td>' + esc(e) + '</td><td>' + num(valores[i]) + ' ' + unidad + '</td></tr>';
    }).join('') + '</tbody></table>';
  }

  // ---------- Sincronización con el equipo ----------

  function claveEquipo() {
    try { return localStorage.getItem(CLAVE_EQUIPO); } catch (e) { return null; }
  }

  function guardarClaveEquipo(clave) {
    try {
      if (clave) localStorage.setItem(CLAVE_EQUIPO, clave);
      else localStorage.removeItem(CLAVE_EQUIPO);
    } catch (e) { /* sin acceso a localStorage */ }
  }

  // Lo que se comparte con el equipo (la campaña elegida y el último monitoreador quedan en cada teléfono).
  function datosCompartidos() {
    return {
      lotes: datos.lotes,
      monitoreos: datos.monitoreos,
      aplicaciones: datos.aplicaciones,
      lugares: datos.lugares,
      productos: datos.productos,
      movimientos: datos.movimientos,
      umbrales: datos.umbrales,
      umbralesActualizado: datos.umbralesActualizado,
      borrados: datos.borrados
    };
  }

  // Suma lo que llegó del servidor; devuelve true si cambió algo en este teléfono.
  function aplicarDelServidor(remoto) {
    var antes = JSON.stringify(datosCompartidos());
    Object.assign(datos, window.combinarDatos(datosCompartidos(), remoto));
    migrarCultivos(datos);
    guardarLocal();
    return JSON.stringify(datosCompartidos()) !== antes;
  }

  function pedirAlServidor(metodo, clave, cuerpo, version) {
    var headers = { 'Content-Type': 'application/json', 'X-Clave': encodeURIComponent(clave) };
    if (version) headers['X-Version'] = version;
    return fetch('/api/datos', {
      method: metodo,
      cache: 'no-store',
      headers: headers,
      body: cuerpo ? JSON.stringify(cuerpo) : undefined
    }).then(function (r) {
      var v = r.headers.get('x-version');
      if (r.status === 304) return { estado: 304, datos: null, version: v };
      return r.json().catch(function () { return {}; }).then(function (j) { return { estado: r.status, datos: j, version: v }; });
    });
  }

  // Lo que cambió en este teléfono desde la última subida (así no se manda todo cada vez).
  function cambiosPendientes() {
    var desde = datos.syncSubida || 0;
    var cambios = { borrados: {} };
    var hay = false;
    COLECCIONES.forEach(function (col) {
      // La primera vez (desde = 0) se sube todo, también lo guardado sin fecha de modificación.
      cambios[col] = datos[col].filter(function (r) { return !desde || (r.actualizado || 0) > desde; });
      if (cambios[col].length) hay = true;
      var b = datos.borrados[col] || {};
      cambios.borrados[col] = {};
      Object.keys(b).forEach(function (id) { if (!desde || b[id] > desde) { cambios.borrados[col][id] = b[id]; hay = true; } });
    });
    if (!desde || (datos.umbralesActualizado || 0) > desde) {
      cambios.umbrales = datos.umbrales;
      cambios.umbralesActualizado = datos.umbralesActualizado;
      hay = true;
    }
    return hay || !desde ? cambios : null;
  }

  function mensajeDeError(r) {
    if (r.estado === 404) return 'No se encontró el servidor del equipo. ¿La app está publicada en Netlify?';
    return (r.datos && r.datos.error) || 'Error del servidor (' + r.estado + ').';
  }

  function programarSincronizacion() {
    clearTimeout(sync.temporizador);
    sync.temporizador = setTimeout(sincronizar, 800);
  }

  function sincronizar() {
    var clave = claveEquipo();
    if (!clave) return cambiarEstadoSync('desconectado');
    if (!navigator.onLine) return cambiarEstadoSync('sin-senal');
    if (sync.enCurso) { sync.repetir = true; return; }
    sync.enCurso = true;
    sync.pendiente = false;
    var inicio = Date.now();
    var cambios = cambiosPendientes();
    // Con cambios propios se suben; si no, solo se pregunta si hay novedades (sin descargar si no las hay).
    var pedido = cambios ? pedirAlServidor('POST', clave, cambios) : pedirAlServidor('GET', clave, null, datos.syncVersion);
    if (cambios || !sync.ultima) cambiarEstadoSync('sincronizando');
    pedido.then(function (r) {
      if (r.estado === 200 || r.estado === 304) {
        var cambio = r.estado === 200 && aplicarDelServidor(r.datos);
        if (cambios) datos.syncSubida = inicio;
        if (r.version) datos.syncVersion = r.version;
        guardarLocal();
        sync.ultima = new Date();
        cambiarEstadoSync('ok');
        if (cambio) refrescar();
      } else {
        sync.pendiente = true;
        cambiarEstadoSync(r.estado === 401 ? 'clave-incorrecta' : 'error', mensajeDeError(r));
      }
    }).catch(function () {
      sync.pendiente = true;
      cambiarEstadoSync(navigator.onLine ? 'error' : 'sin-senal', 'No se pudo conectar con el servidor.');
    }).then(function () {
      sync.enCurso = false;
      if (sync.repetir) { sync.repetir = false; sincronizar(); }
    });
  }

  function cambiarEstadoSync(estado, mensaje) {
    sync.estado = estado;
    sync.mensaje = mensaje || '';
    var caja = document.getElementById('estado-sync');
    if (caja) caja.outerHTML = bloqueEstadoSync();
  }

  function hora(d) { return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

  // Línea de estado (o aviso para conectar) que se muestra en el inicio y en la pantalla Equipo.
  function bloqueEstadoSync() {
    var e = sync.estado;
    if (e === 'desconectado') {
      return '<div id="estado-sync" class="aviso"><p><b>Este teléfono no comparte datos con el equipo.</b> ' +
        'Conectalo para ver y cargar los mismos lotes y monitoreos en todos los teléfonos.</p>' +
        '<a class="btn btn-secundario" href="#/equipo">' + icono('nube') + 'Conectar con el equipo</a></div>';
    }
    if (e === 'clave-incorrecta') {
      return '<div id="estado-sync" class="aviso error"><p><b>La clave del equipo no es correcta o cambió.</b> ' +
        'Los cambios quedan guardados en este teléfono hasta que vuelvas a conectar.</p>' +
        '<a class="btn btn-secundario" href="#/equipo">Volver a conectar</a></div>';
    }
    var texto = {
      'sincronizando': 'Sincronizando con el equipo…',
      'ok': 'Sincronizado con el equipo' + (sync.ultima ? ' · ' + hora(sync.ultima) : ''),
      'sin-senal': 'Sin señal: ' + (sync.pendiente ? 'los cambios se suben' : 'se sincroniza') + ' al volver la conexión',
      'error': 'No se pudo sincronizar. ' + sync.mensaje
    }[e];
    return '<a id="estado-sync" class="estado-sync ' + e + '" href="#/equipo">' + icono('nube') + '<span>' + esc(texto) + '</span></a>';
  }

  // ---------- Pantalla: Equipo ----------

  // Datos del equipo leídos al conectar, mientras se elige qué hacer con los de este teléfono.
  var datosDelEquipo = null;

  function vistaEquipo(mensaje) {
    var conectado = !!claveEquipo();
    var html = '<a class="volver" href="#/">' + icono('volver') + 'Lotes</a><h1>Compartir con el equipo</h1>' +
      '<p class="sub">Con la misma clave, todos los teléfonos ven y cargan los mismos lotes, monitoreos, productos y plagas. ' +
      'Sin señal se sigue usando igual: los cambios se suben solos al volver la conexión.</p>';

    if (conectado) {
      html += bloqueEstadoSync() +
        '<div class="fila-botones dos"><button class="btn-secundario" data-accion="sincronizar">' + icono('nube') + 'Sincronizar ahora</button>' +
        '<button class="btn-suave" data-accion="desconectar">Desconectar</button></div>';
    } else if (datosDelEquipo) {
      var n = (datosDelEquipo.lotes || []).length;
      html += '<div class="tarjeta"><p style="margin-top:0"><b>La clave es correcta.</b> El equipo ya tiene ' + n + (n === 1 ? ' lote cargado' : ' lotes cargados') +
        '. ¿Qué hacemos con los datos que hay en este teléfono?</p>' +
        '<button class="btn-principal" data-accion="usar-equipo">Usar solo los datos del equipo</button>' +
        '<p class="sub" style="margin:8px 0 14px">Recomendado si este teléfono tiene solo los lotes de ejemplo o datos de prueba.</p>' +
        '<button class="btn-suave ancho" data-accion="sumar-telefono">Sumar también los datos de este teléfono</button>' +
        '<p class="sub" style="margin:8px 0 0">Si tenés monitoreos cargados acá que el equipo todavía no tiene.</p></div>';
    } else {
      html += '<form id="form-equipo" class="tarjeta">' +
        '<div class="campo"><label for="e-clave">Clave del equipo</label>' +
        '<div class="campo-clave"><input id="e-clave" name="clave" type="password" required autocomplete="current-password" ' +
        'autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="La misma en todos los teléfonos"/>' +
        '<button type="button" class="btn-texto" data-accion="ver-clave">Ver</button></div>' +
        '<p class="sub" style="margin:6px 0 0">No importan mayúsculas ni minúsculas.</p></div>' +
        (mensaje ? '<p class="error-texto">' + esc(mensaje) + '</p>' : '') +
        '<button class="btn-principal" type="submit">' + icono('nube') + 'Conectar</button></form>';
    }
    app.innerHTML = html;

    var form = document.getElementById('form-equipo');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var clave = form.clave.value.trim();
      var boton = form.querySelector('button');
      boton.disabled = true;
      boton.textContent = 'Conectando…';
      pedirAlServidor('GET', clave).then(function (r) {
        if (r.estado !== 200) return vistaEquipo(r.estado === 401 ? 'Clave incorrecta.' : mensajeDeError(r));
        var tieneDatos = (r.datos.lotes || []).length > 0;
        if (tieneDatos && datos.lotes.length) {
          datosDelEquipo = r.datos;
          datosDelEquipo.clave = clave;
          return vistaEquipo();
        }
        conectar(clave, tieneDatos ? r.datos : null);
      }).catch(function () {
        vistaEquipo('No se pudo conectar. Revisá que haya señal.');
      });
    });
  }

  // reemplazo: datos del equipo que reemplazan a los de este teléfono (o null para sumarlos).
  function conectar(clave, reemplazo) {
    if (reemplazo) {
      COLECCIONES.forEach(function (col) { datos[col] = reemplazo[col] || []; });
      datos.borrados = reemplazo.borrados || {};
      COLECCIONES.forEach(function (col) { datos.borrados[col] = datos.borrados[col] || {}; });
      if (reemplazo.umbrales) {
        datos.umbrales = reemplazo.umbrales;
        datos.umbralesActualizado = reemplazo.umbralesActualizado || 0;
      }
      guardarLocal();
    }
    datosDelEquipo = null;
    datos.syncSubida = reemplazo ? Date.now() : 0;
    datos.syncVersion = null;
    guardarLocal();
    guardarClaveEquipo(clave);
    sync.estado = 'sincronizando';
    sincronizar();
    router();
  }

  // Vuelve a dibujar la pantalla con los datos nuevos, salvo que se esté completando un formulario.
  function refrescar() {
    var ruta = location.hash.replace(/^#\/?/, '');
    if (/^campo/.test(ruta)) {
      if (campo.mapa && !campo.dibujo) { pintarLotesEnMapa(); actualizarBandaGps(); }
      if (campo.grafico) vistaGraficos();
      return;
    }
    var enFormulario = /(^|\/)(nuevo|editar|monitoreo|aplicacion)$/.test(ruta) || /^aplicacion\//.test(ruta) || ruta === 'equipo';
    var activo = document.activeElement;
    var escribiendo = activo && app.contains(activo) && /^(INPUT|TEXTAREA|SELECT)$/.test(activo.tagName);
    if (enFormulario || escribiendo) return;
    var y = window.scrollY;
    router();
    window.scrollTo(0, y);
  }

  window.addEventListener('online', sincronizar);
  window.addEventListener('offline', function () { cambiarEstadoSync(claveEquipo() ? 'sin-senal' : 'desconectado'); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) sincronizar(); });
  setInterval(function () { if (!document.hidden) sincronizar(); }, 30000);

  // ---------- Dictado de notas (voz a texto) ----------

  // Usa el reconocimiento de voz del navegador (Chrome en Android, Safari en iPhone). Casi siempre necesita señal.
  var Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition;
  var dictado = { rec: null, campo: null, boton: null };

  function botonDictado(idCampo) {
    return '<div class="dictado"><button type="button" class="btn-suave btn-dictar" data-accion="dictar" data-campo-id="' + idCampo + '">' +
      icono('microfono') + '<span>Dictar</span></button><span class="dictado-estado" id="estado-' + idCampo + '"></span></div>';
  }

  function avisoDictado(texto, error) {
    var caja = dictado.campo && document.getElementById('estado-' + dictado.campo.id);
    if (!caja) return;
    caja.textContent = texto;
    caja.classList.toggle('error', !!error);
  }

  function detenerDictado() {
    if (dictado.rec) { try { dictado.rec.stop(); } catch (e) { /* ya estaba detenido */ } }
  }

  function alternarDictado(boton) {
    if (dictado.rec) return detenerDictado();
    var campo = document.getElementById(boton.dataset.campoId);
    dictado.campo = campo;
    if (!Reconocimiento) return avisoDictado('Este navegador no permite dictar. Usá el micrófono del teclado del celular.', true);
    if (!navigator.onLine) return avisoDictado('Sin señal: usá el micrófono del teclado del celular.', true);

    var base = campo.value.trim() ? campo.value.replace(/\s*$/, ' ') : '';
    var rec = new Reconocimiento();
    rec.lang = 'es-AR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = function (e) {
      var texto = '';
      for (var i = 0; i < e.results.length; i++) texto += e.results[i][0].transcript;
      texto = texto.trim();
      if (!base && texto) texto = texto.charAt(0).toUpperCase() + texto.slice(1);
      campo.value = base + texto;
      // Avisa al formulario (el monitoreo guarda las notas en el borrador al escribir).
      campo.dispatchEvent(new Event('input', { bubbles: true }));
    };
    rec.onerror = function (e) {
      var mensajes = {
        'not-allowed': 'Permití el uso del micrófono para esta página en la configuración del navegador.',
        'service-not-allowed': 'Este celular no permite dictar desde la app. Usá el micrófono del teclado.',
        'no-speech': 'No se escuchó nada. Probá de nuevo.',
        'network': 'Sin conexión: usá el micrófono del teclado del celular.',
        'audio-capture': 'No se encontró el micrófono.'
      };
      avisoDictado(mensajes[e.error] || 'No se pudo dictar (' + e.error + ').', true);
    };
    rec.onend = function () {
      dictado.rec = null;
      if (dictado.boton) {
        dictado.boton.classList.remove('grabando');
        dictado.boton.querySelector('span').textContent = 'Dictar';
      }
      var caja = document.getElementById('estado-' + campo.id);
      if (caja && !caja.classList.contains('error')) caja.textContent = '';
    };
    dictado.rec = rec;
    dictado.boton = boton;
    boton.classList.add('grabando');
    boton.querySelector('span').textContent = 'Detener';
    avisoDictado('Escuchando… hablá normalmente. Tocá "Detener" al terminar.');
    try { rec.start(); } catch (e) { dictado.rec = null; avisoDictado('No se pudo empezar a dictar.', true); }
  }

  // Los botones de dictado se escuchan en toda la página (también dentro de formularios).
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-accion="dictar"]');
    if (!el) return;
    e.preventDefault();
    alternarDictado(el);
  });

  // ---------- Campaña (encabezado) ----------

  function pintarCampanias() {
    selectorCampania.innerHTML = campaniasDisponibles().map(function (c) {
      return '<option' + (c === datos.campania ? ' selected' : '') + '>' + c + '</option>';
    }).join('');
  }

  selectorCampania.addEventListener('change', function () {
    datos.campania = selectorCampania.value;
    guardarLocal();
    // Un monitoreo nuevo a medio cargar pertenece a la campaña anterior.
    if (borrador && !borrador.editandoId) borrador = null;
    router();
  });

  // ---------- Rutas ----------

  function router() {
    var partes = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    var lote, m, a;
    window.scrollTo(0, 0);
    pintarCampanias();
    salirDeCampo();
    detenerDictado();

    if (partes[0] !== 'equipo') datosDelEquipo = null;
    if (partes[0] === 'equipo') return vistaEquipo();
    if (partes[0] === 'plagas' || partes[0] === 'umbrales') return vistaPlagas();
    if (partes[0] === 'stock') {
      var prod;
      if (partes[1] === 'nuevo') return formProducto(null);
      if (partes[1] && (prod = buscarProducto(partes[1]))) return partes[2] === 'editar' ? formProducto(prod) : vistaProducto(prod);
      return vistaStock();
    }
    if (partes[0] === 'campo') {
      if (partes[1] === 'graficos') return vistaGraficos();
      if (partes[1] === 'dibujar' && (lote = buscarLote(partes[2]))) return vistaDibujo(lote);
      return vistaMapa(buscarLote(partes[2]));
    }
    if (partes[0] === 'lote' && partes[1] === 'nuevo') return formLote(null);
    if (partes[0] === 'lote' && (lote = buscarLote(partes[1]))) {
      if (partes[2] === 'editar') return formLote(lote);
      if (partes[2] === 'aplicacion') return formAplicacion(lote, null);
      if (partes[2] === 'monitoreo' && cultivoEn(lote)) {
        if (!borrador || borrador.loteId !== lote.id || borrador.editandoId) borrador = nuevoBorrador(lote);
        return formMonitoreo(lote);
      }
      return vistaLote(lote);
    }
    if (partes[0] === 'monitoreo' && (m = buscarMonitoreo(partes[1]))) {
      if (partes[2] === 'editar') {
        if (!borrador || borrador.editandoId !== m.id) borrador = borradorDesde(m);
        return formMonitoreo(buscarLote(m.loteId));
      }
      return vistaMonitoreo(m);
    }
    if (partes[0] === 'aplicacion' && (a = buscarAplicacion(partes[1]))) return formAplicacion(buscarLote(a.loteId), a);
    vistaLotes();
  }

  window.addEventListener('hashchange', router);
  if (claveEquipo()) sync.estado = navigator.onLine ? 'sincronizando' : 'sin-senal';
  router();
  sincronizar();
})();
