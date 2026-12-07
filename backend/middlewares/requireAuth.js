// Checks the login token and loads the signed-in user for protected endpoints.
const User = require('../models/User');
const { verifyToken } = require('../utils/authToken');

async function requireAuth(req, res, next) {
    const [scheme, token] = (req.get('authorization') || '').split(' ');
    if (scheme !== 'Bearer' || !token) {
        return res.status(401).json({ message: 'A művelethez jelentkezz be.' });
    }

    try {
        const userId = verifyToken(token);
        if (!userId) return res.status(401).json({ message: 'A munkamenet érvénytelen vagy lejárt.' });

        const user = await User.findById(userId);
        if (!user) return res.status(401).json({ message: 'A felhasználó már nem található.' });

        req.user = user;
        return next();
    } catch (error) {
        return next(error);
    }
}

module.exports = requireAuth;