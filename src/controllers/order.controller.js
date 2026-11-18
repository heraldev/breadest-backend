const orders = require('../services/order.service');
const userModel = require('../models/user.model');

function idOf(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw orders.fail('ID inválido');
  return id;
}
const handler = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (err) { next(err); }
};

const create = handler(async (req, res) => {
  // El permiso de consulta no habilita la compra; por política esta ruta exige rol Usuario.
  if (!req.user.roles.includes('Usuario')) throw orders.fail('Solo cuentas de Usuario pueden realizar pedidos', 403);
  const data = await orders.createOrder(req.user.id, req.body);
  res.status(201).json(data);
});

const mine = handler(async (req, res) => res.json(await orders.listOrders(req.user.id)));

const all = handler(async (req, res) => res.json(await orders.listOrders(req.user.id, true)));

const detail = handler(async (req, res) => {
  const manage = req.user.permisos.includes('pedidos.gestionar');
  res.json(await orders.getOrder(idOf(req.params.id), req.user.id, manage));
});

const status = handler(async (req, res) => res.json(await orders.changeStatus(idOf(req.params.id), req.body?.estado)));

const payment = handler(async (req, res) => res.json(await orders.registerPayment(idOf(req.params.id))));

module.exports = { create, mine, all, detail, status, payment };
