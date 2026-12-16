// Animal controller: maps frontend listing fields to the existing Hungarian Animal schema.
const mongoose = require('mongoose');
const Animal = require('../models/Animal');
const { deletePhotos, uploadPhotos } = require('../services/cloudinaryService');

const ALLOWED_LISTING_TYPES = ['sale'];
const ALLOWED_OWNER_STATUSES = ['sale', 'sold'];
const ALLOWED_PRICE_TYPES = ['paid', 'free'];

function parseBoolean(value) {
    return value === true || value === 'true' || value === 'on' || value === '1';
}

function parseBirthDate(value) {
    if (!value) return new Date();
    const date = /^\d{4}-\d{2}$/.test(value) ? new Date(`${value}-01T00:00:00.000Z`) : new Date(value);
    return Number.isNaN(date.getTime()) || date > new Date() ? null : date;
}

function normalizeAnimal(animal, { includeContact = true } = {}) {
    const item = typeof animal.toObject === 'function' ? animal.toObject() : animal;
    const uploader = item.feltoltoid && typeof item.feltoltoid === 'object' ? item.feltoltoid : null;
    const normalized = {
        ...item,
        feltoltoid: uploader?._id || item.feltoltoid,
        uploaderName: uploader?.felhasznalonev || '',
        name: item.allatnev,
        listingType: item.statusz,
        species: item.leiras?.osztaly || '',
        breed: item.leiras?.faj || '',
        birthMonth: item.leiras?.kor ? new Date(item.leiras.kor).toISOString().slice(0, 7) : '',
        description: item.leiras?.szoveg || item.leiras?.kinezet || item.leiras?.viselkedes || '',
        gender: ['male', 'female'].includes(item.leiras?.nem)
            ? item.leiras.nem
            : (['male', 'female'].includes(item.leiras?.nemMegnevezes) ? item.leiras.nemMegnevezes : ''),
        createdAt: item.createdAt || (typeof item._id?.getTimestamp === 'function' ? item._id.getTimestamp() : null),
        vaccinated: item.orvosilap?.oltas || false,
        chipped: item.orvosilap?.chip || false,
        priceType: item.ar === 0 ? 'free' : 'paid',
        price: item.ar ?? 0,
        city: item.telepules || '',
        contactMethod: item.kapcsolatModja || 'phone',
        phone: item.kapcsolatiTelefon || '',
        email: item.kapcsolatiEmail || '',
        photos: item.kepek || [],
    };
    if (!includeContact) {
        delete normalized.kapcsolatiTelefon;
        delete normalized.kapcsolatiEmail;
        delete normalized.phone;
        delete normalized.email;
    }
    return normalized;
}

async function listAnimals(req, res, next) {
    try {
        const filter = {};
        // Accept both the API parameter names and the original homepage form names.
        const species = req.query.species || req.query.fajta;
        const city = req.query.city || req.query.hely;
        const priceType = req.query.priceType || req.query.arTipus;
        const listingType = req.query.listingType;
        const maxPriceRaw = req.query.maxPrice;
        const hasMaxPrice = maxPriceRaw !== undefined && String(maxPriceRaw).trim() !== '';
        const maxPrice = Number(maxPriceRaw);

        if (listingType && !ALLOWED_LISTING_TYPES.includes(String(listingType))) {
            return res.status(400).json({ message: 'Érvénytelen hirdetéstípus.' });
        }
        if (priceType && !ALLOWED_PRICE_TYPES.includes(String(priceType))) {
            return res.status(400).json({ message: 'Érvénytelen árkategória.' });
        }
        if (hasMaxPrice && (!Number.isFinite(maxPrice) || maxPrice < 0)) {
            return res.status(400).json({ message: 'A maximális árnak érvényes, nem negatív számnak kell lennie.' });
        }
        if (species) filter['leiras.osztaly'] = String(species);
        if (city) filter.telepules = new RegExp(String(city).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        if (priceType === 'free') {
            filter.ar = 0;
        } else {
            const priceConditions = {};
            if (priceType === 'paid') priceConditions.$gt = 0;
            if (hasMaxPrice) priceConditions.$lte = maxPrice;
            if (Object.keys(priceConditions).length) filter.ar = priceConditions;
        }
        if (listingType) {
            filter.statusz = String(listingType);
        } else {
            filter.statusz = { $in: ALLOWED_LISTING_TYPES };
        }

        const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 100);
        const animals = await Animal.find(filter)
            .populate('feltoltoid', 'felhasznalonev')
            .sort({ _id: -1 })
            .limit(limit);
        return res.json({ animals: animals.map((animal) => normalizeAnimal(animal, { includeContact: false })) });
    } catch (error) {
        return next(error);
    }
}

async function listMyAnimals(req, res, next) {
    try {
        const animals = await Animal.find({ feltoltoid: req.user.id })
            .populate('feltoltoid', 'felhasznalonev')
            .sort({ _id: -1 });
        return res.json({ animals: animals.map(normalizeAnimal) });
    } catch (error) {
        return next(error);
    }
}

async function updateMyAnimalStatus(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'Érvénytelen hirdetésazonosító.' });
        }
        const { listingType } = req.body || {};
        if (!ALLOWED_OWNER_STATUSES.includes(listingType)) {
            return res.status(400).json({ message: 'Érvénytelen hirdetésállapot.' });
        }

        const animal = await Animal.findOneAndUpdate(
            { _id: req.params.id, feltoltoid: req.user.id },
            { $set: { statusz: listingType } },
            { new: true, runValidators: true },
        );
        if (!animal) return res.status(404).json({ message: 'A hirdetés nem található a saját hirdetéseid között.' });
        return res.json({ animal: normalizeAnimal(animal) });
    } catch (error) {
        return next(error);
    }
}

async function deleteMyAnimal(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'Érvénytelen hirdetésazonosító.' });
        }

        const animal = await Animal.findOneAndDelete({ _id: req.params.id, feltoltoid: req.user.id });
        if (!animal) return res.status(404).json({ message: 'A hirdetés nem található a saját hirdetéseid között.' });

        await removeAnimalPhotos(animal);
        return res.json({ message: 'A hirdetés és a hozzá tartozó képek törölve lettek.' });
    } catch (error) {
        return next(error);
    }
}

async function removeAnimalPhotos(animal) {
    await deletePhotos(animal.kepek || []);
}

async function getAnimal(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'Érvénytelen hirdetésazonosító.' });
        }
        const animal = await Animal.findById(req.params.id).populate('feltoltoid', 'felhasznalonev');
        if (!animal) return res.status(404).json({ message: 'A hirdetés nem található.' });
        if (animal.statusz === 'sold') return res.status(410).json({ message: 'Ez a hirdetés már elkelt.' });
        return res.json({ animal: normalizeAnimal(animal, { includeContact: false }) });
    } catch (error) {
        return next(error);
    }
}

async function getAnimalContact(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'Érvénytelen hirdetésazonosító.' });
        }
        const animal = await Animal.findById(req.params.id);
        if (!animal) return res.status(404).json({ message: 'A hirdetés nem található.' });
        if (animal.statusz === 'sold') return res.status(410).json({ message: 'Ez a hirdetés már elkelt.' });
        return res.json({
            contactMethod: animal.kapcsolatModja || 'phone',
            phone: animal.kapcsolatiTelefon || '',
            email: animal.kapcsolatiEmail || '',
        });
    } catch (error) {
        return next(error);
    }
}

async function createAnimal(req, res, next) {
    let uploadedPhotos = [];
    try {
        const body = req.body || {};
        const name = String(body.name || body.allatnev || body['animal-name'] || '').trim();
        const species = String(body.species || body.faj || '').trim();
        const breed = String(body.breed || '').trim();
        const city = String(body.city || body.telepules || '').trim();
        const description = String(body.description || body.leiras?.kinezet || '').trim();
        const requestedListingType = body.listingType || body.statusz || 'sale';
        const listingType = requestedListingType === 'adoption' ? 'sale' : requestedListingType;
        const priceType = body.priceType || body['price-type'] || 'paid';
        const priceValue = body.price ?? body.ar;
        const birthMonth = body.birthMonth || body['birth-month'] || body.leiras?.kor;
        if (!birthMonth) return res.status(400).json({ message: 'Add meg az állat születési évét és hónapját.' });
        const birthDate = parseBirthDate(birthMonth);

        if (!name || !species || !city || !description) {
            return res.status(400).json({ message: 'Az állat neve, faja, települése és leírása kötelező.' });
        }
        if (!ALLOWED_LISTING_TYPES.includes(listingType) || !ALLOWED_PRICE_TYPES.includes(priceType)) {
            return res.status(400).json({ message: 'Érvénytelen hirdetéstípus vagy árkategória.' });
        }
        if (!birthDate) return res.status(400).json({ message: 'Érvénytelen születési dátum.' });

        const price = priceType === 'paid' ? Number(priceValue) : 0;
        if (priceType === 'paid' && (priceValue === '' || priceValue === undefined || priceValue === null)) {
            return res.status(400).json({ message: 'A fizetős hirdetéshez add meg az árat.' });
        }
        if (!Number.isFinite(price) || price < 0) {
            return res.status(400).json({ message: 'Adj meg egy érvényes, nem negatív árat.' });
        }
        const contactMethod = body.contactMethod || body['contact-method'] || 'phone';
        const phone = String(body.phone || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        if (!['phone', 'email'].includes(contactMethod)) {
            return res.status(400).json({ message: 'Érvénytelen kapcsolatfelvételi mód.' });
        }
        if (contactMethod === 'phone' && !phone) {
            return res.status(400).json({ message: 'A telefonszám megadása szükséges.' });
        }
        if (contactMethod === 'email' && !email) {
            return res.status(400).json({ message: 'Az e-mail cím megadása szükséges.' });
        }
        uploadedPhotos = await uploadPhotos(req.files || []);
        const animal = await Animal.create({
            feltoltoid: req.user.id,
            statusz: listingType,
            allatnev: name,
            leiras: {
                osztaly: species,
                faj: breed || species,
                nem: ['male', 'female'].includes(body.gender) ? body.gender : '',
                kor: birthDate,
                szoveg: description,
            },
            orvosilap: {
                oltas: parseBoolean(body.vaccinated ?? body.oltas),
                chip: parseBoolean(body.chipped ?? body.chip),
            },
            ar: price,
            telepules: city,
            fajta: breed,
            arTipus: priceType,
            kapcsolatModja: contactMethod,
            kapcsolatiTelefon: phone,
            kapcsolatiEmail: email,
            kepek: uploadedPhotos,
        });

        return res.status(201).json({ animal: normalizeAnimal(animal) });
    } catch (error) {
        if (uploadedPhotos.length) await deletePhotos(uploadedPhotos);
        return next(error);
    }
}

async function updateMyAnimal(req, res, next) {
    let uploadedPhotos = [];
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'Érvénytelen hirdetésazonosító.' });
        }

        const animal = await Animal.findOne({ _id: req.params.id, feltoltoid: req.user.id });
        if (!animal) return res.status(404).json({ message: 'A hirdetés nem található a saját hirdetéseid között.' });

        const body = req.body || {};
        const name = String(body.name || body.allatnev || '').trim();
        const species = String(body.species || '').trim();
        const breed = String(body.breed || '').trim();
        const city = String(body.city || body.telepules || '').trim();
        const description = String(body.description || '').trim();
        const birthMonth = body.birthMonth || '';
        const birthDate = parseBirthDate(birthMonth);

        if (!name || !species || !city || !description) {
            return res.status(400).json({ message: 'Az állat neve, faja, települése és leírása kötelező.' });
        }
        if (!birthMonth || !birthDate) return res.status(400).json({ message: 'Érvénytelen születési dátum.' });

        const priceType = body.priceType || 'paid';
        const price = priceType === 'paid' ? Number(body.price) : 0;
        if (!ALLOWED_PRICE_TYPES.includes(priceType)) {
            return res.status(400).json({ message: 'Érvénytelen árkategória.' });
        }
        if (priceType === 'paid' && (!Number.isFinite(price) || price < 0)) {
            return res.status(400).json({ message: 'Adj meg egy érvényes, nem negatív árat.' });
        }

        const contactMethod = body.contactMethod || 'phone';
        const phone = String(body.phone || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        if (!['phone', 'email'].includes(contactMethod)) {
            return res.status(400).json({ message: 'Érvénytelen kapcsolatfelvételi mód.' });
        }
        if (contactMethod === 'phone' && !phone) {
            return res.status(400).json({ message: 'A telefonszám megadása szükséges.' });
        }
        if (contactMethod === 'email' && !email) {
            return res.status(400).json({ message: 'Az e-mail cím megadása szükséges.' });
        }

        let requestedExistingPhotos = [];
        if (body.existingPhotos) {
            try {
                requestedExistingPhotos = JSON.parse(body.existingPhotos);
            } catch {
                return res.status(400).json({ message: 'Érvénytelen képadatok.' });
            }
        }
        if (!Array.isArray(requestedExistingPhotos)) {
            return res.status(400).json({ message: 'Érvénytelen képadatok.' });
        }
        const oldPhotos = animal.kepek || [];
        const keptPhotos = requestedExistingPhotos.filter((photo) => oldPhotos.includes(photo)).slice(0, 5);

        uploadedPhotos = await uploadPhotos(req.files || []);
        const finalPhotos = [...keptPhotos, ...uploadedPhotos].slice(0, 5);
        const removedPhotos = oldPhotos.filter((photo) => !finalPhotos.includes(photo));

        animal.statusz = animal.statusz === 'sold' ? 'sold' : 'sale';
        animal.allatnev = name;
        animal.leiras.osztaly = species;
        animal.leiras.faj = breed || species;
        animal.leiras.nem = ['male', 'female'].includes(body.gender) ? body.gender : '';
        animal.leiras.kor = birthDate;
        animal.leiras.szoveg = description;
        animal.orvosilap.oltas = parseBoolean(body.vaccinated);
        animal.orvosilap.chip = parseBoolean(body.chipped);
        animal.ar = price;
        animal.telepules = city;
        animal.fajta = breed;
        animal.arTipus = priceType;
        animal.kapcsolatModja = contactMethod;
        animal.kapcsolatiTelefon = phone;
        animal.kapcsolatiEmail = email;
        animal.kepek = finalPhotos;

        await animal.save();
        if (removedPhotos.length) await deletePhotos(removedPhotos);
        return res.json({ animal: normalizeAnimal(animal) });
    } catch (error) {
        if (uploadedPhotos.length) await deletePhotos(uploadedPhotos);
        return next(error);
    }
}

module.exports = {
    createAnimal,
    deleteMyAnimal,
    getAnimal,
    getAnimalContact,
    listAnimals,
    listMyAnimals,
    removeAnimalPhotos,
    normalizeAnimal,
    updateMyAnimalStatus,
    updateMyAnimal,
};
