const crypto = require('crypto');

const TOKEN_LIFETIME_SECONDS = 7 * 24 * 60 * 60;

function getSecret() {
    if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
        throw new Error('Production módban állítsd be a JWT_SECRET környezeti változót.');
    }
    return process.env.JWT_SECRET || 'development-only-secret-change-before-deploying';
}

function sign(payload) {
    return crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
}

function createToken(userId) {
    const payload = Buffer.from(JSON.stringify({
        sub: userId,
        exp: Math.floor(Date.now() / 1000) + TOKEN_LIFETIME_SECONDS,
    })).toString('base64url');
    return `${payload}.${sign(payload)}`;
}

function verifyToken(token) {
    const [payload, signature] = String(token || '').split('.');
    if (!payload || !signature) return null;

    const expected = Buffer.from(sign(payload), 'base64url');
    const received = Buffer.from(signature, 'base64url');
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return null;

    try {
        const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (!claims.sub || claims.exp <= Math.floor(Date.now() / 1000)) return null;
        return claims.sub;
    } catch (_error) {
        return null;
    }
}

module.exports = { createToken, verifyToken };