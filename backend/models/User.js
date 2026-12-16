const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    felhasznalonev: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    jelszo: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    passwordResetToken: { type: String, default: undefined, select: false, index: true },
    passwordResetExpires: { type: Date, default: undefined, select: false },
    favorites: [{ type: mongoose.Schema.Types.ObjectId, ref: 'animal' }],
}, { timestamps: true });

module.exports = mongoose.model('user', userSchema);
