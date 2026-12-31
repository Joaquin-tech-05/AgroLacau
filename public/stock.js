// Cálculo del stock de productos a partir de sus movimientos (ingresos y salidas).
// Lo usan la app y el servidor (para avisar cuando un producto queda por debajo de su mínimo).
(function (raiz) {
  // Stock actual de cada producto: { productoId: cantidad }.
  function calcularStock(datos) {
    var stock = {};
    ((datos && datos.productos) || []).forEach(function (p) { stock[p.id] = 0; });
    ((datos && datos.movimientos) || []).forEach(function (m) {
      if (!(m.productoId in stock)) return;
      stock[m.productoId] += (m.tipo === 'ingreso' ? 1 : -1) * (Number(m.cantidad) || 0);
    });
    return stock;
  }

  // Productos que están por debajo de su mínimo (o en cero).
  function productosBajos(datos) {
    var stock = calcularStock(datos);
    return ((datos && datos.productos) || []).filter(function (p) {
      var s = stock[p.id];
      return s <= 0 || (Number(p.minimo) > 0 && s < Number(p.minimo));
    }).map(function (p) { return { producto: p, stock: stock[p.id] }; });
  }

  var api = { calcularStock: calcularStock, productosBajos: productosBajos };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.stockProductos = api;
})(this);
