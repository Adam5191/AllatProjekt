const bcrypt = require('bcrypt');
const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const Animal = require('../models/Animal');
const { removeAnimalPhotos, normalizeAnimal } = require('./animalController');
const { createToken } = require('../utils/authToken');
const { sendPasswordResetEmail } = require('../services/emailService');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

function hashResetToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

function publicUser(user) {
    return {
        id: user.id,
        name: user.felhasznalonev,
        email: user.email,
        role: user.role || 'user',
    };
}
async function register(req, res, next) {
    try {
        const body = req.body || {};
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        if (!name || !email || !password) {
            return res.status(400).json({ message: 'A név, e-mail cím és jelszó megadása kötelező.' });
        }
        if (name.length > 100 || email.length > 254 || !EMAIL_PATTERN.test(email)) {
            return res.status(400).json({ message: 'Adj meg érvényes nevet és e-mail címet.' });
        }
        if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
            return res.status(400).json({ message: 'A jelszó 8–72 bájt hosszúságú lehet.' });
        }
        if (await User.exists({ email })) {
            return res.status(409).json({ message: 'Ezzel az e-mail címmel már regisztráltak.' });
        }

        const user = await User.create({
            felhasznalonev: name,
            email,
            jelszo: await bcrypt.hash(password, 12),
        });

        return res.status(201).json({
            token: createToken(user.id),
            user: publicUser(user),
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'Ezzel az e-mail címmel már regisztráltak.' });
        }
        return next(error);
    }
}

async function login(req, res, next) {
    try {
        const body = req.body || {};
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        if (!email || !password) {
            return res.status(400).json({ message: 'Add meg az e-mail címedet és a jelszavadat.' });
        }

        const user = await User.findOne({ email }).select('+jelszo');
        if (!user || !(await verifyPassword(user, password))) {
            return res.status(401).json({ message: 'Hibás e-mail cím vagy jelszó.' });
        }

        return res.json({
            token: createToken(user.id),
            user: publicUser(user),
        });
    } catch (error) {
        return next(error);
    }
}

async function forgotPassword(req, res, next) {
    try {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
            return res.status(400).json({ message: 'Adj meg egy érvényes e-mail címet.' });
        }
        const user = await User.findOne({ email });
        if (user) {
            const token = crypto.randomBytes(32).toString('base64url');
            user.passwordResetToken = hashResetToken(token);
            user.passwordResetExpires = new Date(Date.now() + RESET_TOKEN_TTL_MS);
            await user.save();

            const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
            const resetUrl = new URL('/reset-password', frontendUrl);
            resetUrl.searchParams.set('token', token);
            try {
                await sendPasswordResetEmail({ email, resetUrl: resetUrl.toString() });
            } catch (error) {
                user.passwordResetToken = undefined;
                user.passwordResetExpires = undefined;
                await user.save();
                console.error('Jelszó-visszaállító e-mail küldése sikertelen:', {
                    name: error.name || 'ResendError',
                    statusCode: error.statusCode || error.status || 'unknown',
                });
            }
        }

        // The same response is returned whether or not this email belongs to an account.
        return res.json({ message: 'Ha a címhez tartozik fiók, elküldtük a jelszó-visszaállítás lépéseit.' });
    } catch (error) {
        return next(error);
    }
}

async function resetPassword(req, res, next) {
    try {
        const body = req.body || {};
        const token = typeof body.token === 'string' ? body.token : '';
        const password = typeof body.password === 'string' ? body.password : '';
        if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
            return res.status(400).json({ message: 'A visszaállító hivatkozás érvénytelen vagy lejárt.' });
        }
        if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
            return res.status(400).json({ message: 'A jelszó 8–72 bájt hosszúságú lehet.' });
        }

        const resetFilter = {
            passwordResetToken: hashResetToken(token),
            passwordResetExpires: { $gt: new Date() },
        };
        if (!await User.exists(resetFilter)) {
            return res.status(400).json({ message: 'A visszaállító hivatkozás érvénytelen vagy lejárt.' });
        }

        const user = await User.findOneAndUpdate(resetFilter, {
            $set: { jelszo: await bcrypt.hash(password, 12) },
            $unset: { passwordResetToken: 1, passwordResetExpires: 1 },
        }, { new: true, runValidators: true });
        if (!user) {
            return res.status(400).json({ message: 'A visszaállító hivatkozás érvénytelen vagy lejárt.' });
        }

        return res.json({ message: 'A jelszavadat sikeresen megváltoztattuk. Most már bejelentkezhetsz.' });
    } catch (error) {
        return next(error);
    }
}

async function deleteAccount(req, res, next) {
    try {
        const animals = await Animal.find({ feltoltoid: req.user.id });
        await Promise.all(animals.map(removeAnimalPhotos));
        await Animal.deleteMany({ feltoltoid: req.user.id });
        await User.findByIdAndDelete(req.user.id);
        return res.json({ message: 'A fiókod és az összes hirdetésed törölve lett.' });
    } catch (error) {
        return next(error);
    }
}

async function getAccount(req, res) {
    return res.json({ user: publicUser(req.user) });
}

async function updateAccountName(req, res, next) {
    try {
        const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        if (!name || name.length > 100) {
            return res.status(400).json({ message: 'Adj meg érvényes, legfeljebb 100 karakteres nevet.' });
        }
        const user = await User.findByIdAndUpdate(req.user.id, { $set: { felhasznalonev: name } }, { new: true, runValidators: true });
        if (!user) return res.status(404).json({ message: 'A felhasználó nem található.' });
        return res.json({ message: 'A nevedet sikeresen módosítottuk.', user: publicUser(user) });
    } catch (error) {
        return next(error);
    }
}

async function changePassword(req, res, next) {
    try {
        const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
        const password = typeof req.body?.password === 'string' ? req.body.password : '';
        if (!currentPassword || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
            return res.status(400).json({ message: 'Add meg a jelenlegi jelszót, és válassz legalább 8 karakteres új jelszót.' });
        }
        const user = await User.findById(req.user.id).select('+jelszo');
        if (!user || !(await verifyPassword(user, currentPassword))) {
            return res.status(401).json({ message: 'A jelenlegi jelszó hibás.' });
        }
        if (await bcrypt.compare(password, user.jelszo)) {
            return res.status(400).json({ message: 'Az új jelszó nem lehet ugyanaz, mint a jelenlegi.' });
        }
        user.jelszo = await bcrypt.hash(password, 12);
        await user.save();
        return res.json({ message: 'A jelszavadat sikeresen módosítottuk.' });
    } catch (error) {
        return next(error);
    }
}

async function verifyPassword(user, password) {
    const storedPassword = user.jelszo || '';
    if (storedPassword.startsWith('$2')) {
        return bcrypt.compare(password, storedPassword);
    }

    // Upgrade an old plain-text password the next time its owner signs in.
    if (storedPassword !== password) return false;
    user.jelszo = await bcrypt.hash(password, 12);
    await user.save();
    return true;
}

async function getFavorites(req, res, next) {
    try {
        const favoriteIds = (req.user.favorites || []).map((id) => String(id));
        if (!favoriteIds.length) return res.json({ favorites: [], animals: [] });

        const animals = await Animal.find({
            _id: { $in: favoriteIds },
            statusz: 'sale',
        }).populate('feltoltoid', 'felhasznalonev');

        const animalsById = new Map(animals.map((animal) => [String(animal._id), animal]));
        const orderedAnimals = favoriteIds
            .map((id) => animalsById.get(id))
            .filter(Boolean)
            .map((animal) => normalizeAnimal(animal, { includeContact: false }));

        return res.json({
            favorites: orderedAnimals.map((animal) => String(animal._id)),
            animals: orderedAnimals,
        });
    } catch (error) {
        return next(error);
    }
}

async function addFavorite(req, res, next) {
    try {
        const animalId = req.params.animalId;
        if (!mongoose.isValidObjectId(animalId)) {
            return res.status(400).json({ message: 'Érvénytelen hirdetésazonosító.' });
        }

        const animal = await Animal.findById(animalId);
        if (!animal || animal.statusz === 'sold') {
            return res.status(404).json({ message: 'A hirdetés már nem elérhető.' });
        }

        const favoriteIds = (req.user.favorites || []).map((id) => String(id));
        if (!favoriteIds.includes(String(animalId))) {
            req.user.favorites = [...favoriteIds, String(animalId)];
            await req.user.save();
        }

        return res.json({ message: 'A hirdetés hozzáadva a kedvencekhez.', favorite: String(animalId) });
    } catch (error) {
        return next(error);
    }
}

async function removeFavorite(req, res, next) {
    try {
        const animalId = req.params.animalId;
        if (!mongoose.isValidObjectId(animalId)) {
            return res.status(400).json({ message: 'Érvénytelen hirdetésazonosító.' });
        }

        req.user.favorites = (req.user.favorites || [])
            .map((id) => String(id))
            .filter((id) => id !== String(animalId));
        await req.user.save();

        return res.json({ message: 'A hirdetés eltávolítva a kedvencekből.', favorite: String(animalId) });
    } catch (error) {
        return next(error);
    }
}

module.exports = { forgotPassword, login, register, resetPassword, verifyPassword, deleteAccount, getAccount, updateAccountName, changePassword, getFavorites, addFavorite, removeFavorite };