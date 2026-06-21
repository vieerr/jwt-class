import { JwtService } from '../services/jwt.service.js';

export class AuthController {
    /**
     * Simula un servidor de autenticación que genera un token.
     */
    static async generateToken(req, res) {
        const { username, password } = req.body;

        if (username !== 'admin' || password !== 'admin123') {
            return res.status(401).json({ error: 'Credenciales invalidas' });
        }

        const token = JwtService.signToken({ id: 1, name: 'Admin User' });

        return res.status(200).json({ token });
    }
}
