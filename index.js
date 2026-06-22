// IMPORTANTE: la instrumentación de Sentry debe ser la PRIMERA línea cargada,
// antes de Express y del resto de módulos de la aplicación.
import './src/instrument.js';

import * as Sentry from '@sentry/node';
import express from 'express';
import { config } from './config/env.js';
import authRoutes from './routes/auth.routes.js';
import resourceRoutes from './routes/resource.routes.js';

const app = express();

app.use(express.json());

// Rutas de la aplicación.
app.use('/auth', authRoutes);
app.use('/', resourceRoutes);

// El manejador de errores de Sentry va DESPUÉS de todas las rutas
// y ANTES de los middlewares de error personalizados.
Sentry.setupExpressErrorHandler(app);

// Middleware de errores personalizado (después de Sentry).
app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'JSON malformado' });
    }
    return res.status(500).json({ error: 'Error interno del servidor' });
});

app.listen(config.PORT, () => {
    console.log(`Server running on http://localhost:${config.PORT}`);
});
