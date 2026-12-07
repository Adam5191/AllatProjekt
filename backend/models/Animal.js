const mongoose = require('mongoose')

const animalSchema = new mongoose.Schema(
    {
        feltoltoid: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
        statusz: { type: String, enum: ['sale', 'sold'], required: true },
        allatnev: { type: String, required: true },
        leiras: {
            osztaly: { type: String, required: true },
            faj: { type: String, required: true },
            nem: { type: String, enum: ['', 'male', 'female'], default: '' },
            nemMegnevezes: { type: String, enum: ['', 'male', 'female'], default: '' },
            kor: { type: Date, required: true },
            szoveg: { type: String, required: true },
        },
        orvosilap: {
            oltas: { type: Boolean, required: true },
            chip: { type: Boolean, required: true},
        },
        ar: { type: Number, required: true },

        // Kiegészítő frontend mezők: a régi magyar mezőket és a meglévő rekordokat nem cserélik le.
        telepules: { type: String, default: '' },
        fajta: { type: String, default: '' },
        arTipus: { type: String, enum: ['paid', 'free'], default: 'paid' },
        kapcsolatModja: { type: String, enum: ['phone', 'email'], default: 'phone' },
        kapcsolatiTelefon: { type: String, default: '' },
        kapcsolatiEmail: { type: String, default: '' },
        kepek: [{ type: String }],
    }
)

const AnimalModel = mongoose.model("animal", animalSchema);

module.exports = AnimalModel;
