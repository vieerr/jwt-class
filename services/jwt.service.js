import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export class JwtService {
    /**
     * Firma un token JWT basándose en el algoritmo configurado.
     * @param {Object} payload - Los datos del usuario a incluir en el token.
     * @returns {string} El token JWT generado.
     */
    static signToken(user) {
        const algorithm = config.PRIVATE_KEY ? 'RS256' : 'HS256';
        const signingKey = algorithm === 'RS256' ? config.PRIVATE_KEY : config.JWT_SECRET;

        const claims = {
            sub: user.id,
            name: user.name,
            exp: Math.floor(Date.now() / 1000) + 60
        };

        return jwt.sign(claims, signingKey, { algorithm });
    }

    /**
     * Verifica un token JWT basándose en el algoritmo configurado.
     * @param {string} token - El token JWT a verificar.
     * @returns {Object|null} El payload decodificado o null si es inválido.
     */
    static verifyToken(token) {
        const algorithm = config.PUBLIC_KEY ? 'RS256' : 'HS256';
        const verifyingKey = algorithm === 'RS256' ? config.PUBLIC_KEY : config.JWT_SECRET;

        return jwt.verify(token, verifyingKey, { algorithms: [algorithm] });
    }
}
