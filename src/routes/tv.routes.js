const express = require('express');
const controller = require('../controllers/tv.controller');
const { verifyAuth } = require('../middlewares/auth.middleware');
const { requirePermission } = require('../middlewares/role.middleware');

const router = express.Router();

// Lectura para las pantallas Android TV.
// Solo devuelve contenido activo y vigente.
router.get('/feed', controller.feed);

// A partir de aquí, solo usuarios autenticados
// con el permiso promociones.gestionar.
router.use(
  verifyAuth,
  requirePermission('promociones.gestionar')
);

router.get('/', controller.list);
router.post('/', controller.create);
router.patch('/:id', controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
