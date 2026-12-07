const mongoose = require('mongoose');
const Animal = require('../models/Animal');
const User = require('../models/User');
const { removeAnimalPhotos } = require('./animalController');
const { deletePhotos, uploadPhotos } = require('../services/cloudinaryService');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LISTING_TYPES = ['sale', 'sold'];
const GENDERS = ['', 'male', 'female'];

function pageOptions(query) {
    const page = Math.max(Number.parseInt(query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 20, 1), 100);
    return { page, limit, skip: (page - 1) * limit };
}

function invalidId(id) {
    return !mongoose.isValidObjectId(id);
}

function animalForAdmin(animal, uploader = null) {
    const item = typeof animal.toObject === 'function' ? animal.toObject() : animal;
    const populatedUploader = item.feltoltoid && typeof item.feltoltoid === 'object' && item.feltoltoid.felhasznalonev
        ? item.feltoltoid
        : uploader;
    return {
        ...item,
        name: item.allatnev,
        listingType: item.statusz,
        species: item.leiras?.osztaly || '',
        breed: item.leiras?.faj || '',
        gender: item.leiras?.nem || item.leiras?.nemMegnevezes || '',
        birthMonth: item.leiras?.kor ? new Date(item.leiras.kor).toISOString().slice(0, 7) : '',
        description: item.leiras?.szoveg || item.leiras?.kinezet || item.leiras?.viselkedes || '',
        city: item.telepules || '',
        price: item.ar,
        priceType: item.arTipus || (item.ar === 0 ? 'free' : 'paid'),
        photos: item.kepek || [],
        uploaderName: populatedUploader?.felhasznalonev || '',
        uploaderEmail: populatedUploader?.email || '',
        uploaderId: String(populatedUploader?._id || item.feltoltoid || ''),
    };
}

async function listAnimals(req, res, next) {
    try {
        const { page, limit, skip } = pageOptions(req.query);
        const [animals, total] = await Promise.all([
            Animal.find().sort({ _id: -1 }).skip(skip).limit(limit),
            Animal.countDocuments(),
        ]);

        const uploaderIds = [...new Set(animals
            .map((animal) => {
                const item = typeof animal.toObject === 'function' ? animal.toObject() : animal;
                const uploader = item.feltoltoid;
                return uploader && typeof uploader === 'object' && uploader._id ? String(uploader._id) : String(uploader || '');
            })
            .filter(Boolean))];

        let uploaders = [];
        if (uploaderIds.length) {
            const query = User.find({ _id: { $in: uploaderIds } }).select('felhasznalonev email');
            uploaders = await query;
        }
        const uploaderById = new Map(uploaders.map((uploader) => [String(uploader._id), uploader]));

        return res.json({
            animals: animals.map((animal) => {
                const item = typeof animal.toObject === 'function' ? animal.toObject() : animal;
                const uploaderId = item.feltoltoid && typeof item.feltoltoid === 'object'
                    ? String(item.feltoltoid._id || '')
                    : String(item.feltoltoid || '');
                return animalForAdmin(animal, uploaderById.get(uploaderId));
            }),
            page,
            limit,
            total,
        });
    } catch (error) {
        return next(error);
    }
}

async function updateAnimal(req, res, next) {
    try {
        if (invalidId(req.params.id)) return res.status(400).json({ message: 'Érvénytelen hirdetésazonosító.' });
        const body = req.body || {};
        const allowed = new Set(['name', 'listingType', 'species', 'breed', 'gender', 'birthMonth', 'description', 'city', 'price', 'priceType']);
        if (!Object.keys(body).length || Object.keys(body).some((key) => !allowed.has(key))) {
            return res.status(400).json({ message: 'Csak a hirdetés szerkeszthető mezői módosíthatók.' });
        }

        const animal = await Animal.findById(req.params.id);
        if (!animal) return res.status(404).json({ message: 'A hirdetés nem található.' });
        const set = {};
        const assignText = (key, path, maxLength = 200) => {
            if (body[key] === undefined) return true;
            if (typeof body[key] !== 'string' || body[key].trim().length > maxLength) return false;
            set[path] = body[key].trim();
            return true;
        };
        if (!assignText('name', 'allatnev', 100) || !assignText('species', 'leiras.osztaly', 100)
            || !assignText('breed', 'leiras.faj', 100) || !assignText('description', 'leiras.szoveg', 5000)
            || !assignText('city', 'telepules', 100)) {
            return res.status(400).json({ message: 'A szöveges mezők értéke vagy hossza érvénytelen.' });
        }
        if (body.name !== undefined && !set.allatnev) return res.status(400).json({ message: 'A hirdetés neve nem lehet üres.' });
        if (body.species !== undefined && !set['leiras.osztaly']) return res.status(400).json({ message: 'A faj megadása kötelező.' });
        if (body.listingType !== undefined) {
            if (!LISTING_TYPES.includes(body.listingType)) return res.status(400).json({ message: 'Érvénytelen hirdetéstípus.' });
            set.statusz = body.listingType;
        }
        if (body.gender !== undefined) {
            if (!GENDERS.includes(body.gender)) return res.status(400).json({ message: 'Érvénytelen nem.' });
            set['leiras.nem'] = body.gender;
        }
        if (body.birthMonth !== undefined) {
            if (typeof body.birthMonth !== 'string' || !/^\d{4}-\d{2}$/.test(body.birthMonth)) {
                return res.status(400).json({ message: 'Érvénytelen születési év és hónap.' });
            }
            const [year, month] = body.birthMonth.split('-').map(Number);
            const birthDate = new Date(Date.UTC(year, month - 1, 1));
            if (month < 1 || month > 12 || birthDate > new Date()) return res.status(400).json({ message: 'Érvénytelen születési év és hónap.' });
            set['leiras.kor'] = birthDate;
        }
        if (body.priceType !== undefined && !['paid', 'free'].includes(body.priceType)) {
            return res.status(400).json({ message: 'Érvénytelen árkategória.' });
        }
        if (body.price !== undefined || body.priceType === 'free') {
            const price = body.priceType === 'free' ? 0 : Number(body.price ?? animal.ar);
            if (!Number.isFinite(price) || price < 0) return res.status(400).json({ message: 'Adj meg egy érvényes, nem negatív árat.' });
            set.ar = price;
            set.arTipus = price === 0 ? 'free' : (body.priceType || animal.arTipus || 'paid');
        }

        animal.set(set);
        await animal.save();
        return res.json({ animal: animalForAdmin(animal) });
    } catch (error) {
        return next(error);
    }
}

async function deleteAnimal(req, res, next) {
    try {
        if (invalidId(req.params.id)) return res.status(400).json({ message: 'Érvénytelen hirdetésazonosító.' });
        const animal = await Animal.findByIdAndDelete(req.params.id);
        if (!animal) return res.status(404).json({ message: 'A hirdetés nem található.' });
        await removeAnimalPhotos(animal);
        return res.json({ message: 'A hirdetés és a hozzá tartozó képek törölve lettek.' });
    } catch (error) {
        return next(error);
    }
}

async function updateAnimalPhotos(req, res, next) {
    const files = req.files || [];
    let uploadedPhotos = [];
    const removeUploadedPhotos = () => deletePhotos(uploadedPhotos);

    try {
        if (invalidId(req.params.id)) {
            return res.status(400).json({ message: 'Érvénytelen hirdetésazonosító.' });
        }
        let retainedPhotos;
        try {
            retainedPhotos = JSON.parse(req.body?.retainedPhotos || '');
        } catch {
            return res.status(400).json({ message: 'A megtartandó képek listája érvénytelen.' });
        }
        if (!Array.isArray(retainedPhotos) || retainedPhotos.some((photo) => typeof photo !== 'string')
            || new Set(retainedPhotos).size !== retainedPhotos.length) {
            return res.status(400).json({ message: 'A megtartandó képek listája érvénytelen.' });
        }

        const animal = await Animal.findById(req.params.id);
        if (!animal) {
            return res.status(404).json({ message: 'A hirdetés nem található.' });
        }
        const previousPhotos = animal.kepek || [];
        if (retainedPhotos.some((photo) => !previousPhotos.includes(photo))) {
            return res.status(400).json({ message: 'Csak a hirdetéshez tartozó képek tarthatók meg.' });
        }
        if (retainedPhotos.length + files.length > 5) {
            return res.status(400).json({ message: 'Egy hirdetéshez legfeljebb 5 kép tartozhat.' });
        }

        uploadedPhotos = await uploadPhotos(files);
        const nextPhotos = [...retainedPhotos, ...uploadedPhotos];
        animal.kepek = nextPhotos;
        await animal.save();
        const removedPhotos = previousPhotos.filter((photo) => !retainedPhotos.includes(photo));
        await deletePhotos(removedPhotos);
        return res.json({ animal: animalForAdmin(animal) });
    } catch (error) {
        await removeUploadedPhotos();
        return next(error);
    }
}

async function listUsers(req, res, next) {
    try {
        const { page, limit, skip } = pageOptions(req.query);
        const [users, total] = await Promise.all([
            User.find().select('felhasznalonev email role createdAt').sort({ _id: -1 }).skip(skip).limit(limit),
            User.countDocuments(),
        ]);
        return res.json({ users: users.map((user) => ({
            id: user.id,
            name: user.felhasznalonev,
            email: user.email,
            role: user.role || 'user',
            createdAt: user.createdAt,
        })), page, limit, total });
    } catch (error) {
        return next(error);
    }
}

async function updateUser(req, res, next) {
    try {
        if (invalidId(req.params.id)) return res.status(400).json({ message: 'Érvénytelen felhasználó-azonosító.' });
        const body = req.body || {};
        const allowed = new Set(['name', 'email']);
        if (!Object.keys(body).length || Object.keys(body).some((key) => !allowed.has(key))) {
            return res.status(400).json({ message: 'Csak a felhasználói profilmezők módosíthatók.' });
        }
        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).json({ message: 'A felhasználó nem található.' });
        if (body.name !== undefined) {
            if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 100) return res.status(400).json({ message: 'Adj meg egy érvényes nevet.' });
            user.felhasznalonev = body.name.trim();
        }
        if (body.email !== undefined) {
            const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
            if (email.length > 254 || !EMAIL_PATTERN.test(email)) return res.status(400).json({ message: 'Adj meg egy érvényes e-mail címet.' });
            user.email = email;
        }
        await user.save();
        return res.json({ user: { id: user.id, name: user.felhasznalonev, email: user.email, role: user.role || 'user', createdAt: user.createdAt } });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ message: 'Ezzel az e-mail címmel már létezik fiók.' });
        return next(error);
    }
}

async function deleteUser(req, res, next) {
    try {
        if (invalidId(req.params.id)) return res.status(400).json({ message: 'Érvénytelen felhasználó-azonosító.' });
        if (String(req.params.id) === String(req.user.id)) return res.status(400).json({ message: 'A saját admin fiókodat innen nem törölheted.' });
        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).json({ message: 'A felhasználó nem található.' });
        if (user.role === 'admin' && await User.countDocuments({ role: 'admin' }) <= 1) {
            return res.status(400).json({ message: 'Az utolsó admin fiók nem törölhető.' });
        }
        const animals = await Animal.find({ feltoltoid: user._id || user.id });
        await Promise.all(animals.map(removeAnimalPhotos));
        await Animal.deleteMany({ feltoltoid: user._id || user.id });
        await User.findByIdAndDelete(req.params.id);
        return res.json({ message: 'A felhasználó és a hirdetései törölve lettek.' });
    } catch (error) {
        return next(error);
    }
}

module.exports = { deleteAnimal, deleteUser, listAnimals, listUsers, updateAnimal, updateAnimalPhotos, updateUser };
