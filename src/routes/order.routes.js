const express = require('express');
const controller = require('../controllers/order.controller');
const { verifyAuth } = require('../middlewares/auth.middleware');
const { requirePermission, requireRole } = require('../middlewares/role.middleware');

const router = express.Router();
router.use(verifyAuth);

router.post('/', requireRole('Usuario'), controller.create);
router.get('/mis-pedidos', requirePermission('pedidos.ver'), controller.mine);
router.get('/', requirePermission('pedidos.gestionar'), controller.all);
router.get('/:id', requirePermission('pedidos.ver'), controller.detail);

router.patch('/:id/estado', requirePermission('pedidos.gestionar'), controller.status);
router.patch('/:id/pago', requirePermission('pedidos.gestionar'), controller.payment);
module.exports = router;
