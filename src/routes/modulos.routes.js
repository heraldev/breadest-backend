const express = require('express');
const { verifyAuth } = require('../middlewares/auth.middleware');
const { requireRole, requirePermission } = require('../middlewares/role.middleware');

const router = express.Router();

// Endpoints de demostración RBAC, sin conflictos
// con las rutas reales del catálogo y pedidos.

router.get('/demo/productos', verifyAuth, requirePermission('productos.ver'), (req, res) => {
  res.json({
    mensaje: 'Acceso concedido al módulo de productos',
    usuario: req.user.email
  });
});

router.post('/demo/productos', verifyAuth, requirePermission('productos.gestionar'), (req, res) => {
  res.json({
    mensaje: 'Acceso concedido para gestionar productos',
    usuario: req.user.email
  });
});

router.get('/demo/pedidos', verifyAuth, requirePermission('pedidos.ver'), (req, res) => {
  res.json({
    mensaje: 'Acceso concedido al módulo de pedidos',
    usuario: req.user.email
  });
});

router.patch('/demo/pedidos/:id', verifyAuth, requirePermission('pedidos.gestionar'), (req, res) => {
  res.json({
    mensaje: 'Acceso concedido para gestionar pedidos',
    usuario: req.user.email
  });
});

router.get('/reportes', verifyAuth, requireRole('Administrador'), (req, res) => {
  res.json({
    mensaje: 'Acceso concedido al módulo de reportes',
    usuario: req.user.email
  });
});

module.exports = router;