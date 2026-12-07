const mongoose = require('mongoose');
const Animal = require('../models/Animal');
const User = require('../models/User');

const dbConnect = async () => {
    if (!process.env.MONGO_DB) {
        throw new Error('Nincs beállítva a MONGO_DB környezeti változó.');
    }

    try {
        const connection = await mongoose.connect(process.env.MONGO_DB);
        const removedUserSettlements = await User.collection.updateMany(
            { telepules: { $exists: true } },
            { $unset: { telepules: '' } },
        );
        if (removedUserSettlements.modifiedCount > 0) {
            console.log(`Eltávolított felhasználói településadatok: ${removedUserSettlements.modifiedCount}`);
        }
        const removedUserPhoneNumbers = await User.collection.updateMany(
            { telefonszam: { $exists: true } },
            { $unset: { telefonszam: '' } },
        );
        if (removedUserPhoneNumbers.modifiedCount > 0) {
            console.log(`Eltávolított felhasználói telefonszámok: ${removedUserPhoneNumbers.modifiedCount}`);
        }
        const migratedDescriptions = await Animal.collection.updateMany(
            {
                $or: [
                    { 'leiras.kinezet': { $exists: true } },
                    { 'leiras.viselkedes': { $exists: true } },
                ],
            },
            [
                {
                    $set: {
                        'leiras.szoveg': {
                            $let: {
                                vars: {
                                    appearance: { $ifNull: ['$leiras.kinezet', ''] },
                                    behavior: { $ifNull: ['$leiras.viselkedes', ''] },
                                },
                                in: {
                                    $switch: {
                                        branches: [
                                            {
                                                case: { $and: [{ $ne: ['$$appearance', ''] }, { $ne: ['$$behavior', ''] }, { $ne: ['$$appearance', '$$behavior'] }] },
                                                then: { $concat: ['$$appearance', '\n\nViselkedés: ', '$$behavior'] },
                                            },
                                            { case: { $ne: ['$$appearance', ''] }, then: '$$appearance' },
                                            { case: { $ne: ['$$behavior', ''] }, then: '$$behavior' },
                                        ],
                                        default: '',
                                    },
                                },
                            },
                        },
                    },
                },
                { $unset: ['leiras.kinezet', 'leiras.viselkedes'] },
            ],
        );
        if (migratedDescriptions.modifiedCount > 0) {
            console.log(`Összevont hirdetésleírások: ${migratedDescriptions.modifiedCount}`);
        }
        const migratedListingTypes = await Animal.collection.updateMany(
            {
                $or: [
                    { statusz: 'adoption' },
                    { ar: 0, arTipus: { $ne: 'free' } },
                ],
            },
            [{
                $set: {
                    statusz: { $cond: [{ $eq: ['$statusz', 'adoption'] }, 'sale', '$statusz'] },
                    arTipus: { $cond: [{ $eq: ['$ar', 0] }, 'free', { $ifNull: ['$arTipus', 'paid'] }] },
                },
            }],
        );
        if (migratedListingTypes.modifiedCount > 0) {
            console.log(`Eladási hirdetésként beállított rekordok: ${migratedListingTypes.modifiedCount}`);
        }
        const removedStrayListings = await Animal.deleteMany({
            $or: [{ statusz: 'stray' }, { arTipus: 'stray' }],
        });
        if (removedStrayListings.deletedCount > 0) {
            console.log(`Eltávolított kóbor állatok hirdetései: ${removedStrayListings.deletedCount}`);
        }
        return connection;
    } catch (error) {
        throw new Error(`Adatbázis-kapcsolati hiba: ${error.message}`);
    }
};

module.exports = dbConnect;