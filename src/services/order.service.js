const crypto = require('node:crypto');
const pool = require('../config/db');

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const CENTS = (decimal) => Math.round(Number(decimal) * 100);
const MONEY = (cents) => (cents / 100).toFixed(2);
const MAX_DISTINCT = 40;
const NEXT = {
  pendiente: ['confirmado', 'cancelado'],
  confirmado: ['en_preparacion', 'cancelado'],
  en_preparacion: ['listo', 'cancelado'],
  listo: ['entregado', 'cancelado'],
  entregado: [],
  cancelado: [],
};

function validatePickup(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    throw fail('Envía fecha_recoleccion en formato ISO UTC (new Date(...).toISOString())');
  }
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp) || timestamp < Date.now() + 2 * 60 * 60 * 1000 || timestamp > Date.now() + 14 * 86400000) {
    throw fail('Selecciona una recolección entre 2 horas y 14 días a partir de ahora');
  }
  // Guardamos UTC explícitamente en columnas DATETIME.
  return new Date(timestamp).toISOString().slice(0, 19).replace('T', ' ');
}

function cleanItems(items) {
  if (!Array.isArray(items) || !items.length || items.length > MAX_DISTINCT) throw fail('El carrito debe contener entre 1 y 40 productos');
  const seen = new Set();
  return items.map((item) => {
    if (!item || !Number.isSafeInteger(item.producto_id) || item.producto_id < 1 ||
        !Number.isSafeInteger(item.cantidad) || item.cantidad < 1 || item.cantidad > 1000 || seen.has(item.producto_id)) {
      throw fail('Productos o cantidades inválidos, repetidos o superiores a 1000');
    }
    seen.add(item.producto_id);
    return { producto_id: item.producto_id, cantidad: item.cantidad };
  }).sort((a, b) => a.producto_id - b.producto_id);
}

async function getOrder(id, usuarioId, canManage = false) {
  const [orders] = await pool.execute(`
    SELECT p.id, p.usuario_id, u.nombre AS cliente, p.codigo_recoleccion,
           CONCAT(DATE_FORMAT(p.fecha_pedido, '%Y-%m-%dT%H:%i:%s'), 'Z') AS fecha_pedido,
           CONCAT(DATE_FORMAT(p.fecha_recoleccion, '%Y-%m-%dT%H:%i:%s'), 'Z') AS fecha_recoleccion,
           p.total, p.estado, p.estado_pago
    FROM pedidos p INNER JOIN usuarios u ON u.id = p.usuario_id WHERE p.id = ?
    ${canManage ? '' : 'AND p.usuario_id = ?'} LIMIT 1`, canManage ? [id] : [id, usuarioId]);
  if (!orders.length) throw fail('Pedido no encontrado', 404);
  const [items] = await pool.execute(`
    SELECT d.producto_id, p.nombre AS nombre, d.cantidad, d.precio_unitario, d.subtotal
    FROM pedido_detalle d JOIN productos p ON p.id = d.producto_id
    WHERE d.pedido_id = ? ORDER BY d.id`, [id]);
  return { ...orders[0], total: Number(orders[0].total), detalles: items.map(x => ({ ...x, precio_unitario: Number(x.precio_unitario), subtotal: Number(x.subtotal) })) };
}

async function createOrder(userId, body) {
  const items = cleanItems(body?.items);
  const pickupUtc = validatePickup(body?.fecha_recoleccion);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const details = [];
    let totalCents = 0;
    for (const item of items) {
      const [rows] = await conn.execute('SELECT id, precio, stock, activo FROM productos WHERE id = ? FOR UPDATE', [item.producto_id]);
      const product = rows[0];
      if (!product || !product.activo) throw fail(`Producto ${item.producto_id} no disponible`, 409);
      if (product.stock < item.cantidad) throw fail(`Stock insuficiente del producto ${item.producto_id}. Disponibles: ${product.stock}`, 409);
      const priceCents = CENTS(product.precio);
      const subtotalCents = priceCents * item.cantidad;
      totalCents += subtotalCents;
      details.push({ ...item, priceCents, subtotalCents });
    }
    if (totalCents > 9999999999) throw fail('El total del pedido excede el límite permitido');
    const code = `BRD-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const [insert] = await conn.execute(`
      INSERT INTO pedidos (usuario_id, codigo_recoleccion, fecha_pedido, fecha_recoleccion, total, estado, estado_pago)
      VALUES (?, ?, UTC_TIMESTAMP(), ?, ?, 'pendiente', 'pendiente')
    `, [userId, code, pickupUtc, MONEY(totalCents)]);
    for (const item of details) {
      await conn.execute(`
        INSERT INTO pedido_detalle (pedido_id, producto_id, cantidad, precio_unitario, subtotal)
        VALUES (?, ?, ?, ?, ?)
      `, [insert.insertId, item.producto_id, item.cantidad, MONEY(item.priceCents), MONEY(item.subtotalCents)]);
      await conn.execute('UPDATE productos SET stock = stock - ? WHERE id = ?', [item.cantidad, item.producto_id]);
    }
    await conn.commit();
    return getOrder(insert.insertId, userId);
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') throw fail('Conflicto al generar el código de recolección. Intenta nuevamente.', 409);
    throw err;
  } finally { conn.release(); }
}

async function listOrders(userId, canManage = false) {
  const [rows] = await pool.execute(`
    SELECT p.id, p.usuario_id, u.nombre AS cliente, p.codigo_recoleccion, p.total, p.estado, p.estado_pago,
           CONCAT(DATE_FORMAT(p.fecha_pedido, '%Y-%m-%dT%H:%i:%s'), 'Z') AS fecha_pedido,
           CONCAT(DATE_FORMAT(p.fecha_recoleccion, '%Y-%m-%dT%H:%i:%s'), 'Z') AS fecha_recoleccion
    FROM pedidos p JOIN usuarios u ON u.id = p.usuario_id
    ${canManage ? '' : 'WHERE p.usuario_id = ?'} ORDER BY p.fecha_pedido DESC, p.id DESC LIMIT 200
  `, canManage ? [] : [userId]);
  return rows.map(x => ({ ...x, total: Number(x.total) }));
}

async function changeStatus(id, newStatus) {
  if (typeof newStatus !== 'string' || !Object.hasOwn(NEXT, newStatus)) throw fail('Estado inválido');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute('SELECT estado, estado_pago FROM pedidos WHERE id = ? FOR UPDATE', [id]);
    if (!rows.length) throw fail('Pedido no encontrado', 404);
    const current = rows[0];
    if (!NEXT[current.estado].includes(newStatus)) throw fail(`No se permite pasar de ${current.estado} a ${newStatus}`, 409);
    if (newStatus === 'entregado' && current.estado_pago !== 'pagado') throw fail('Registra primero el pago en sucursal', 409);
    if (newStatus === 'cancelado' && current.estado_pago === 'pagado') throw fail('Un pedido pagado requiere devolución antes de cancelarse', 409);
    if (newStatus === 'cancelado') {
      // Bloqueo por producto en orden constante; prevenir doble restitución con bloqueo del pedido.
      const [details] = await conn.execute('SELECT producto_id, cantidad FROM pedido_detalle WHERE pedido_id = ? ORDER BY producto_id', [id]);
      for (const d of details) await conn.execute('UPDATE productos SET stock = stock + ? WHERE id = ?', [d.cantidad, d.producto_id]);
    }
    await conn.execute('UPDATE pedidos SET estado = ? WHERE id = ?', [newStatus, id]);
    await conn.commit();
    return { id, estado: newStatus };
  } catch (err) { await conn.rollback(); throw err; }
  finally { conn.release(); }
}

async function registerPayment(id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute('SELECT estado, estado_pago FROM pedidos WHERE id = ? FOR UPDATE', [id]);
    if (!rows.length) throw fail('Pedido no encontrado', 404);
    if (rows[0].estado !== 'listo') throw fail('Solo se puede cobrar un pedido listo para recoger', 409);
    if (rows[0].estado_pago !== 'pendiente') throw fail('El pedido ya fue pagado', 409);
    await conn.execute("UPDATE pedidos SET estado_pago = 'pagado' WHERE id = ?", [id]);
    await conn.commit();
    return { id, estado_pago: 'pagado' };
  } catch (err) { await conn.rollback(); throw err; }
  finally { conn.release(); }
}

module.exports = { fail, createOrder, getOrder, listOrders, changeStatus, registerPayment };
