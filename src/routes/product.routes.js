const express = require('express');
const controller = require('../controllers/product.controller');
const { verifyAuth } = require('../middlewares/auth.middleware');
const { requirePermission } = require('../middlewares/role.middleware');

const router = express.Router();

// Rutas públicas del catálogo
router.get('/categorias', controller.categories);
router.get('/', controller.list);

// Rutas protegidas para administrar productos
router.get('/admin', verifyAuth, requirePermission('productos.gestionar'), controller.listAll);
router.post('/', verifyAuth, requirePermission('productos.gestionar'), controller.create);
router.patch('/:id', verifyAuth, requirePermission('productos.gestionar'), controller.update);
router.delete('/:id', verifyAuth, requirePermission('productos.gestionar'), controller.remove);

// Detalle de producto: dejar después de las rutas específicas
router.get('/:id', controller.detail);

module.exports = router;