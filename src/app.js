const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

require('./config/db');

const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');

const modulosRoutes = require('./routes/modulos.routes'); //para probar el sistema de seguridad RBAC (control de acceso basado en roles y permisos)

const configRoutes = require('./routes/config.routes'); //para el banner de temporada
const contactoRoutes = require('./routes/contact.routes'); //para enviar el correo de contacto
const productRoutes = require('./routes/product.routes'); 
const orderRoutes = require('./routes/order.routes');
const tvRoutes = require('./routes/tv.routes');

const app = express();

app.set('trust proxy', 1);

app.use(helmet());

app.use(cors({
  origin: [
    'https://heraldev.online',
    'https://www.heraldev.online',
    'http://216.238.92.39',
    'http://localhost:5173'
  ],
  credentials: true
}));

app.use(express.json());

// Autenticación y usuarios
app.use('/api/auth', authRoutes);
app.use('/api/usuarios', userRoutes);
app.use('/api/configuracion', configRoutes); //para el banner de temporada
app.use('/api/contacto', contactoRoutes); //para enviar el correo de contacto
app.use('/api/productos', productRoutes); // Catálogo de productos
app.use('/api/pedidos', orderRoutes); // Pedidos/Ordenes
app.use('/api', modulosRoutes); // Rutas de demostración RBAC
app.use('/api/tv', tvRoutes); // Rutas para la televisión

// Ruta no encontrada
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});


// Manejo de errores
app.use((err, req, res, next) => {
  console.error(err);

  const status = err.status || 500;
  const mensaje = status === 500
    ? 'Error interno del servidor'
    : err.message;

  res.status(status).json({ error: mensaje });
});

module.exports = app;