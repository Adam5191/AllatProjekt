const User = require('../models/User');
const { verifyToken } = require('../utils/authToken');

const COOKIE_NAME = 'allatborze-admin';

function getCookieToken(req) {
    const cookieHeader = req.get('cookie') || '';
    const cookie = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`));
    if (!cookie) return null;
    try {
        return decodeURIComponent(cookie.slice(COOKIE_NAME.length + 1));
    } catch (_error) {
        return null;
    }
}

async function getAdminFromRequest(req) {
    const [scheme, bearerToken] = (req.get('authorization') || '').split(' ');
    const token = getCookieToken(req) || (scheme === 'Bearer' ? bearerToken : null);
    const userId = verifyToken(token);
    if (!userId) return { error: 'unauthenticated' };
    const user = await User.findById(userId);
    if (!user) return { error: 'unauthenticated' };
    if (user.role !== 'admin') return { error: 'forbidden' };
    return { user };
}

function requireAdminSession({ redirect = false } = {}) {
    return async (req, res, next) => {
        try {
            const result = await getAdminFromRequest(req);
            if (result.error === 'unauthenticated') {
                if (redirect) return res.redirect('/admin/login');
                return res.status(401).json({ message: 'A művelethez admin bejelentkezés szükséges.' });
            }
            if (result.error === 'forbidden') {
                if (redirect) return res.status(403).render('admin-error', { message: 'Ehhez a vezérlőpulthoz admin jogosultság szükséges.' });
                return res.status(403).json({ message: 'Ehhez a művelethez admin jogosultság szükséges.' });
            }
            req.user = result.user;
            return next();
        } catch (error) {
            return next(error);
        }
    };
}

module.exports = { COOKIE_NAME, getAdminFromRequest, requireAdminSession };
