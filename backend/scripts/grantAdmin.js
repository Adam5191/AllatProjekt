const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const User = require('../models/User');

async function grantAdmin() {
    const email = process.argv[2]?.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Használat: npm run grant-admin -- admin@example.com');
    }
    if (!process.env.MONGO_DB) throw new Error('Nincs beállítva a MONGO_DB környezeti változó.');

    await mongoose.connect(process.env.MONGO_DB);
    const user = await User.findOneAndUpdate(
        { email },
        { $set: { role: 'admin' } },
        { new: true, runValidators: true },
    );
    if (!user) throw new Error(`Nem található felhasználó ezzel az e-mail címmel: ${email}`);
    console.log(`Admin jogosultság beállítva: ${user.email}`);
}

grantAdmin()
    .catch((error) => {
        console.error(`Nem sikerült adminná tenni a felhasználót: ${error.message}`);
        process.exitCode = 1;
    })
    .finally(async () => {
        if (mongoose.connection.readyState) await mongoose.disconnect();
    });
