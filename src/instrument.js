// Inicialización de Sentry. Este archivo DEBE cargarse antes que Express
// y cualquier otro módulo de la aplicación (ver primera línea de index.js).
import 'dotenv/config';
import * as Sentry from '@sentry/node';

Sentry.init({
    // DSN público del proyecto. Se lee desde variables de entorno (.env).
    dsn: process.env.SENTRY_DSN,

    // Entorno lógico (development, staging, production). Permite filtrar en el panel.
    environment: process.env.SENTRY_ENVIRONMENT || 'development',

    // Activamos el envío de PII solo si se habilita explícitamente.
    sendDefaultPii: false,

    // Muestreo de trazas de performance (1.0 = 100% en desarrollo).
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 1.0),
});

export default Sentry;
