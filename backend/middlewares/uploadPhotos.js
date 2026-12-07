// Keep uploads in memory; the controller streams them directly to Cloudinary.
const multer = require('multer');

module.exports = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 5 },
    fileFilter: (_req, file, callback) => {
        if (!file.mimetype.startsWith('image/')) {
            return callback(new Error('Csak képfájl tölthető fel.'));
        }
        return callback(null, true);
    },
}).array('photos', 5);
