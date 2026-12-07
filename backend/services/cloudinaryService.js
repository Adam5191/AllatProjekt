const cloudinary = require('cloudinary').v2;

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_API_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

function ensureConfigured() {
    const required = ['CLOUDINARY_API_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];
    if (required.some((name) => !process.env[name])) {
        throw new Error('A Cloudinary nincs megfelelően konfigurálva.');
    }
}

function uploadBuffer(buffer) {
    ensureConfigured();
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            { folder: 'allatprojekt/animals', resource_type: 'image' },
            (error, result) => {
                if (error) return reject(error);
                if (!result?.secure_url) return reject(new Error('A Cloudinary nem adott vissza kép URL-t.'));
                return resolve(result.secure_url);
            },
        );
        stream.end(buffer);
    });
}

async function deletePhotos(photoUrls = []) {
    const publicIds = photoUrls.map(getPublicId).filter(Boolean);
    await Promise.all(publicIds.map(async (publicId) => {
        try {
            await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
        } catch (error) {
            console.error(`Nem sikerült törölni a Cloudinary-képet (${publicId}): ${error.message}`);
        }
    }));
}

function getPublicId(photoUrl) {
    if (typeof photoUrl !== 'string') return null;
    try {
        const url = new URL(photoUrl);
        const cloudName = process.env.CLOUDINARY_API_CLOUD_NAME;
        if (url.hostname !== 'res.cloudinary.com' || !cloudName) return null;

        const pathname = url.pathname;
        const uploadMarker = `/${cloudName}/image/upload/`;
        const markerIndex = pathname.indexOf(uploadMarker);
        if (markerIndex < 0) return null;

        const publicIdPath = decodeURIComponent(pathname.slice(markerIndex + uploadMarker.length));
        const pathWithoutVersion = publicIdPath.replace(/^v\d+\//, '');
        return pathWithoutVersion.replace(/\.[^/.]+$/, '') || null;
    } catch {
        return null;
    }
}

async function uploadPhotos(files = []) {
    const uploadedUrls = [];
    try {
        for (const file of files) {
            uploadedUrls.push(await uploadBuffer(file.buffer));
        }
        return uploadedUrls;
    } catch (error) {
        await deletePhotos(uploadedUrls);
        throw error;
    }
}

module.exports = { deletePhotos, uploadPhotos };