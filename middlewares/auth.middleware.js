import { JwtService } from '../services/jwt.service.js';

export const authMiddleware = (req, res, next) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

    if (!token) {
        return res.status(401).json({ error: 'Token no proporcionado' });
    }

    try {
        req.user = JwtService.verifyToken(token);
        return next();
    } catch (err) {
        // ERRORES LÓGICOS (flujo de seguridad esperado): token expirado o
        // malformado. Respondemos 401/403 de forma limpia y NO los lanzamos,
        // por lo que NUNCA llegan al manejador de Sentry (no son crashes).
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Token expirado' });
        }
        return res.status(403).json({ error: 'Token invalido' });
    }
};
