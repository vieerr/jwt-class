import * as Sentry from '@sentry/node';

export class ResourceController {
    /**
     * Microservicio Alpha.
     *
     * Simula un FALLO OPERACIONAL (ej. caída de la base de datos). Al lanzar
     * la excepción sin manejarla, Express la propaga al manejador de errores
     * de Sentry (Sentry.setupExpressErrorHandler), que la reporta como un
     * crash 500 en el panel de control.
     */
    static getAlphaPrivateData(req, res) {
        // Simulación de fallo operacional no controlado.
        throw new Error('Conexión perdida con la BDD');
    }

    /**
     * Microservicio Beta.
     *
     * Captura EXPLÍCITA con contexto enriquecido. Ante un fallo operacional
     * lo reportamos manualmente con Sentry.captureException añadiendo tags y
     * extra context (ej. el id del usuario), sin enviar datos sensibles.
     */
    static getBetaPrivateData(req, res) {
        try {
            // Simulación de error interno del servicio Beta.
            throw new Error('Fallo al consultar el repositorio de Beta');
        } catch (err) {
            Sentry.captureException(err, (scope) => {
                scope.setTags({
                    service: 'service-beta',
                    endpoint: '/v1/service-beta/private',
                });
                scope.setExtras({
                    // Solo identificadores no sensibles extraídos del JWT válido.
                    userId: req.user?.sub,
                    userName: req.user?.name,
                });
                return scope;
            });

            return res.status(500).json({
                error: 'Error interno del Servicio Beta',
                trackedBy: 'sentry',
            });
        }
    }
}
