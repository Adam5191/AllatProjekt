jest.mock('../models/Animal', () => ({
    create: jest.fn(),
    find: jest.fn(),
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findOneAndDelete: jest.fn(),
    findByIdAndDelete: jest.fn(),
    deleteMany: jest.fn(),
    countDocuments: jest.fn(),
}));
jest.mock('../models/User', () => ({
    exists: jest.fn(),
    create: jest.fn(),
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    updateOne: jest.fn(),
    findById: jest.fn(),
    countDocuments: jest.fn(),
    findByIdAndDelete: jest.fn(),
}));
jest.mock('../services/emailService', () => ({
    sendPasswordResetEmail: jest.fn(),
}));
jest.mock('../services/cloudinaryService', () => ({
    deletePhotos: jest.fn(),
    uploadPhotos: jest.fn(),
}));

const bcrypt = require('bcrypt');
const crypto = require('crypto');
const request = require('supertest');
const Animal = require('../models/Animal');
const User = require('../models/User');
const { sendPasswordResetEmail } = require('../services/emailService');
const { deletePhotos, uploadPhotos } = require('../services/cloudinaryService');
const { createToken } = require('../utils/authToken');
const app = require('../app');

describe('Backend és fiók API', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        sendPasswordResetEmail.mockResolvedValue(undefined);
        uploadPhotos.mockImplementation(async (files) => files.map((_, index) => `https://res.cloudinary.com/test/image/upload/v1/allatprojekt/animals/photo-${index}.jpg`));
        process.env.JWT_SECRET = 'test-password-reset-secret-for-jest-only';
    });

    it('renders the backend overview at /api', async () => {
        const response = await request(app).get('/api');
        expect(response.status).toBe(200);
        expect(response.text).toContain('Backend áttekintő');
        expect(response.text).toContain('/api/auth/register');
        expect(response.text).toContain('href="/">Frontend megnyitása</a>');
        expect(response.text).toContain('href="/login">Bejelentkezés</a>');
        expect(response.text).toContain('href="/register">Regisztráció</a>');
        expect(response.text).not.toContain('http://localhost:3000');
    });

    it('renders the dashboard with a database-unavailable message', async () => {
        const response = await request(app).get('/dashboard');
        expect(response.status).toBe(200);
        expect(response.text).toContain('Adatdashboard');
        expect(response.text).toContain('Az adatbázis nem csatlakozik.');
        expect(response.text).toContain('href="/admin"');
        expect(response.text).toContain('href="/api"');
        expect(response.text).toContain('href="/api/animals"');
    });

    it('returns a clear unavailable response from the dashboard JSON endpoint', async () => {
        const response = await request(app).get('/api/dashboard');
        expect(response.status).toBe(503);
        expect(response.body.message).toContain('adatbázis');
    });

    it('requires authentication and admin role for admin endpoints', async () => {
        const anonymousResponse = await request(app).get('/api/admin/animals');
        expect(anonymousResponse.status).toBe(401);

        User.findById.mockResolvedValue({ id: 'user-1', role: 'user' });
        const userResponse = await request(app)
            .get('/api/admin/animals')
            .set('Authorization', `Bearer ${createToken('user-1')}`);

        expect(userResponse.status).toBe(403);
        expect(userResponse.body.message).toContain('admin jogosultság');
        expect(Animal.find).not.toHaveBeenCalled();
    });

    it('serves the admin panel from the backend and redirects anonymous visitors to its login page', async () => {
        const panelResponse = await request(app).get('/admin');
        expect(panelResponse.status).toBe(302);
        expect(panelResponse.headers.location).toBe('/admin/login');

        const loginResponse = await request(app).get('/admin/login');
        expect(loginResponse.status).toBe(200);
        expect(loginResponse.text).toContain('Admin bejelentkezés');
    });

    it('authenticates backend admin login with an HttpOnly cookie session', async () => {
        const admin = {
            id: '507f1f77bcf86cd799439011',
            felhasznalonev: 'Admin Teszt',
            email: 'admin@example.com',
            role: 'admin',
            jelszo: await bcrypt.hash('secure-pass-123', 4),
        };
        User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(admin) });
        User.findById.mockResolvedValue(admin);
        Animal.find.mockReturnValue({
            sort: jest.fn().mockReturnValue({
                skip: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
            }),
        });
        Animal.countDocuments.mockResolvedValue(0);
        const client = request.agent(app);

        const loginResponse = await client.post('/admin/login').type('form').send({ email: admin.email, password: 'secure-pass-123' });
        expect(loginResponse.status).toBe(303);
        expect(loginResponse.headers['set-cookie'][0]).toContain('HttpOnly');
        expect(loginResponse.headers['set-cookie'][0]).toContain('SameSite=Strict');

        const panelResponse = await client.get('/admin');
        expect(panelResponse.status).toBe(200);
        expect(panelResponse.text).toContain('Admin Teszt');

        const listingsResponse = await client.get('/api/admin/animals');
        expect(listingsResponse.status).toBe(200);
        expect(listingsResponse.body.animals).toEqual([]);
    });

    it('deletes only the selected listing photo from the admin panel', async () => {
        const admin = {
            id: '507f1f77bcf86cd799439011',
            felhasznalonev: 'Admin Teszt',
            email: 'admin@example.com',
            role: 'admin',
            jelszo: await bcrypt.hash('secure-pass-123', 4),
        };
        const photoToKeep = 'https://res.cloudinary.com/test/image/upload/v1/allatprojekt/animals/keep.jpg';
        const photoToRemove = 'https://res.cloudinary.com/test/image/upload/v1/allatprojekt/animals/remove.jpg';
        const listing = {
            _id: '507f1f77bcf86cd799439012',
            allatnev: 'Bodri',
            kepek: [photoToKeep, photoToRemove],
            save: jest.fn().mockResolvedValue(undefined),
        };
        User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(admin) });
        User.findById.mockResolvedValue(admin);
        Animal.findById.mockResolvedValue(listing);
        const client = request.agent(app);

        await client.post('/admin/login').type('form').send({ email: admin.email, password: 'secure-pass-123' });
        const response = await client
            .patch(`/api/admin/animals/${listing._id}/photos`)
            .field('retainedPhotos', JSON.stringify([photoToKeep]));

        expect(response.status).toBe(200);
        expect(listing.kepek).toEqual([photoToKeep]);
        expect(listing.save).toHaveBeenCalledTimes(1);
        expect(deletePhotos).toHaveBeenCalledWith([photoToRemove]);
        expect(response.body.animal.photos).toEqual([photoToKeep]);
    });

    it('shows a useful page instead of Cannot GET on the backend root', async () => {
        const response = await request(app).get('/');
        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('text/html');
        expect(response.text).toContain('<html');
    });

    it('registers a user without requiring a settlement or phone number and returns a token', async () => {
        User.exists.mockResolvedValue(false);
        User.create.mockImplementation(async (values) => ({
            id: 'user-1',
            felhasznalonev: values.felhasznalonev,
            email: values.email,
        }));

        const response = await request(app).post('/api/auth/register').send({
            name: 'Teszt Elek',
            email: 'TESZT@example.com',
            password: 'secure-pass-123',
        });

        expect(response.status).toBe(201);
        expect(response.body.user).toMatchObject({ name: 'Teszt Elek', email: 'teszt@example.com' });
        expect(response.body.user).not.toHaveProperty('city');
        expect(response.body.user).not.toHaveProperty('phone');
        expect(response.body.token).toEqual(expect.any(String));
        const savedUser = User.create.mock.calls[0][0];
        expect(savedUser).not.toHaveProperty('telepules');
        expect(savedUser).not.toHaveProperty('telefonszam');
        expect(savedUser.jelszo).not.toBe('secure-pass-123');
        expect(await bcrypt.compare('secure-pass-123', savedUser.jelszo)).toBe(true);
    });

    it('logs in with a valid password', async () => {
        const user = {
            id: 'user-1',
            felhasznalonev: 'Teszt Elek',
            email: 'teszt@example.com',
            telefonszam: '',
            jelszo: await bcrypt.hash('secure-pass-123', 4),
        };
        User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(user) });

        const response = await request(app).post('/api/auth/login').send({
            email: 'TESZT@example.com', password: 'secure-pass-123',
        });
        expect(response.status).toBe(200);
        expect(response.body.user.email).toBe('teszt@example.com');
        expect(response.body.token).toEqual(expect.any(String));
    });

    it('returns a generic response and does not send an email for an unknown address', async () => {
        User.findOne.mockResolvedValue(null);

        const response = await request(app)
            .post('/api/auth/forgot-password')
            .send({ email: 'unknown@example.com' });

        expect(response.status).toBe(200);
        expect(response.body.message).toBe('Ha a címhez tartozik fiók, elküldtük a jelszó-visszaállítás lépéseit.');
        expect(sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('stores only a token hash and sends a one-hour reset link', async () => {
        const user = { save: jest.fn().mockResolvedValue(undefined) };
        User.findOne.mockResolvedValue(user);

        const response = await request(app)
            .post('/api/auth/forgot-password')
            .send({ email: 'TEST@example.com' });

        expect(response.status).toBe(200);
        expect(response.body.message).toBe('Ha a címhez tartozik fiók, elküldtük a jelszó-visszaállítás lépéseit.');
        expect(User.findOne).toHaveBeenCalledWith({ email: 'test@example.com' });
        expect(user.passwordResetToken).toMatch(/^[a-f0-9]{64}$/);
        expect(user.passwordResetExpires.getTime()).toBeGreaterThan(Date.now());
        expect(user.save).toHaveBeenCalledTimes(1);

        const { email, resetUrl } = sendPasswordResetEmail.mock.calls[0][0];
        const link = new URL(resetUrl);
        const token = link.searchParams.get('token');
        expect(email).toBe('test@example.com');
        expect(link.pathname).toBe('/reset-password');
        expect(crypto.createHash('sha256').update(token).digest('hex')).toBe(user.passwordResetToken);
    });

    it('keeps the generic response and clears reset state when Resend fails', async () => {
        const user = { save: jest.fn().mockResolvedValue(undefined) };
        User.findOne.mockResolvedValue(user);
        sendPasswordResetEmail.mockRejectedValue(new Error('provider internal details'));
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

        const response = await request(app)
            .post('/api/auth/forgot-password')
            .send({ email: 'test@example.com' });

        expect(response.status).toBe(200);
        expect(response.body.message).toBe('Ha a címhez tartozik fiók, elküldtük a jelszó-visszaállítás lépéseit.');
        expect(response.text).not.toContain('provider internal details');
        expect(user.passwordResetToken).toBeUndefined();
        expect(user.passwordResetExpires).toBeUndefined();
        expect(consoleError).toHaveBeenCalled();
        consoleError.mockRestore();
    });

    it('sets a new hashed password and consumes the password reset token', async () => {
        const token = 'a'.repeat(43);
        User.exists.mockResolvedValue(true);
        User.findOneAndUpdate.mockResolvedValue({ id: 'user-1' });

        const response = await request(app)
            .post('/api/auth/reset-password')
            .send({ token, password: 'new-secure-pass-456' });

        expect(response.status).toBe(200);
        expect(response.body.message).toContain('sikeresen megváltoztattuk');
        expect(User.findOneAndUpdate).toHaveBeenCalledWith(
            {
                passwordResetToken: crypto.createHash('sha256').update(token).digest('hex'),
                passwordResetExpires: { $gt: expect.any(Date) },
            },
            {
                $set: { jelszo: expect.any(String) },
                $unset: { passwordResetToken: 1, passwordResetExpires: 1 },
            },
            { new: true, runValidators: true },
        );
        const savedPassword = User.findOneAndUpdate.mock.calls[0][1].$set.jelszo;
        expect(await bcrypt.compare('new-secure-pass-456', savedPassword)).toBe(true);
    });

    it('accepts a photo upload with a valid login token', async () => {
        User.findById.mockResolvedValue({ id: 'user-1' });
        Animal.create.mockImplementation(async (values) => ({ ...values, _id: 'animal-1' }));
        const response = await request(app)
            .post('/api/animals')
            .set('Authorization', `Bearer ${createToken('user-1')}`)
            .field('listingType', 'adoption')
            .field('name', 'Bodri')
            .field('species', 'kutya')
            .field('city', 'Budapest')
            .field('birthMonth', '2023-05')
            .field('description', 'Barátságos kutya')
            .field('priceType', 'free')
            .field('phone', '+36301234567')
            .attach('photos', Buffer.from('fake image data'), { filename: 'bodri.jpg', contentType: 'image/jpeg' });

        expect(response.status).toBe(201);
        expect(response.body.animal.name).toBe('Bodri');
        expect(response.body.animal.listingType).toBe('sale');
        expect(response.body.animal.phone).toBe('+36301234567');
        expect(response.body.animal.photos).toHaveLength(1);
        expect(Animal.create.mock.calls[0][0].feltoltoid).toBe('user-1');
        expect(Animal.create.mock.calls[0][0].leiras.szoveg).toBe('Barátságos kutya');
        expect(Animal.create.mock.calls[0][0].leiras).not.toHaveProperty('kinezet');
        expect(Animal.create.mock.calls[0][0].leiras).not.toHaveProperty('viselkedes');
        expect(Animal.create.mock.calls[0][0]).toMatchObject({ statusz: 'sale', ar: 0, arTipus: 'free' });
        expect(response.body.animal.photos[0]).toBe('https://res.cloudinary.com/test/image/upload/v1/allatprojekt/animals/photo-0.jpg');
    });

    it('returns a public animal detail without exposing the advertiser contact details', async () => {
        Animal.findById.mockReturnValue({
            populate: jest.fn().mockResolvedValue({
            _id: '507f1f77bcf86cd799439012',
            feltoltoid: { _id: '507f1f77bcf86cd799439011', felhasznalonev: 'Teszt Feladó', email: 'private@example.com' },
            allatnev: 'Bodri',
            statusz: 'sale',
            leiras: { osztaly: 'kutya', faj: 'keverék', kor: new Date('2023-05-01'), szoveg: 'Barátságos' },
            ar: 10000,
            telepules: 'Budapest',
            kapcsolatModja: 'phone',
            kapcsolatiTelefon: '+36301234567',
            kapcsolatiEmail: 'owner@example.com',
            kepek: [],
            }),
        });

        const response = await request(app).get('/api/animals/507f1f77bcf86cd799439012');

        expect(response.status).toBe(200);
        expect(response.body.animal.name).toBe('Bodri');
        expect(response.body.animal.uploaderName).toBe('Teszt Feladó');
        expect(response.body.animal.feltoltoid).toBe('507f1f77bcf86cd799439011');
        expect(response.body.animal).not.toHaveProperty('email');
        expect(Animal.findById.mock.results[0].value.populate).toHaveBeenCalledWith('feltoltoid', 'felhasznalonev');
        expect(response.body.animal.phone).toBeUndefined();
        expect(response.body.animal.email).toBeUndefined();
        expect(response.body.animal.kapcsolatiTelefon).toBeUndefined();
        expect(response.body.animal.kapcsolatiEmail).toBeUndefined();
    });

    it('requires login before returning an advertiser contact', async () => {
        const response = await request(app).get('/api/animals/507f1f77bcf86cd799439012/contact');

        expect(response.status).toBe(401);
        expect(response.body.message).toContain('jelentkezz be');
        expect(Animal.findById).not.toHaveBeenCalled();
    });

    it('returns contact details to an authenticated user', async () => {
        User.findById.mockResolvedValue({ id: '507f1f77bcf86cd799439011' });
        Animal.findById.mockResolvedValue({
            kapcsolatModja: 'email',
            kapcsolatiTelefon: '',
            kapcsolatiEmail: 'owner@example.com',
        });

        const response = await request(app)
            .get('/api/animals/507f1f77bcf86cd799439012/contact')
            .set('Authorization', `Bearer ${createToken('507f1f77bcf86cd799439011')}`);

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ contactMethod: 'email', phone: '', email: 'owner@example.com' });
    });

    it('rejects stray-animal listings', async () => {
        User.findById.mockResolvedValue({ id: 'user-1' });
        const response = await request(app)
            .post('/api/animals')
            .set('Authorization', `Bearer ${createToken('user-1')}`)
            .field('listingType', 'stray')
            .field('name', 'Bodri')
            .field('species', 'kutya')
            .field('city', 'Budapest')
            .field('birthMonth', '2023-05')
            .field('description', 'Barátságos kutya')
            .field('priceType', 'free')
            .field('phone', '+36301234567');

        expect(response.status).toBe(400);
        expect(Animal.create).not.toHaveBeenCalled();
    });

    it('separates free listings from paid listings by price type only', async () => {
        Animal.find.mockReturnValue({
            populate: jest.fn().mockReturnValue({
                sort: jest.fn().mockReturnValue({
                    limit: jest.fn().mockResolvedValue([]),
                }),
            }),
        });

        await request(app).get('/api/animals?priceType=free');
        await request(app).get('/api/animals?priceType=paid');

        expect(Animal.find).toHaveBeenNthCalledWith(1, {
            ar: 0,
            statusz: { $in: ['sale'] },
        });
        expect(Animal.find).toHaveBeenNthCalledWith(2, {
            ar: { $gt: 0 },
            statusz: { $in: ['sale'] },
        });
    });

    it('filters listings by maximum price and combines it with paid selection', async () => {
        Animal.find.mockReturnValue({
            populate: jest.fn().mockReturnValue({
                sort: jest.fn().mockReturnValue({
                    limit: jest.fn().mockResolvedValue([]),
                }),
            }),
        });

        await request(app).get('/api/animals?maxPrice=50000');
        await request(app).get('/api/animals?priceType=paid&maxPrice=50000');

        expect(Animal.find).toHaveBeenNthCalledWith(1, {
            ar: { $lte: 50000 },
            statusz: { $in: ['sale'] },
        });
        expect(Animal.find).toHaveBeenNthCalledWith(2, {
            ar: { $gt: 0, $lte: 50000 },
            statusz: { $in: ['sale'] },
        });
    });

    it('rejects invalid maximum listing prices', async () => {
        const response = await request(app).get('/api/animals?maxPrice=-1');

        expect(response.status).toBe(400);
        expect(response.body.message).toContain('maximális ár');
        expect(Animal.find).not.toHaveBeenCalled();
    });

    it('only searches for status changes owned by the authenticated user', async () => {
        const ownerId = '507f1f77bcf86cd799439011';
        User.findById.mockResolvedValue({ id: ownerId });
        Animal.findOneAndUpdate.mockResolvedValue(null);
        const response = await request(app)
            .patch('/api/animals/507f1f77bcf86cd799439012/status')
            .set('Authorization', `Bearer ${createToken(ownerId)}`)
            .send({ listingType: 'sold' });

        expect(response.status).toBe(404);
        expect(Animal.findOneAndUpdate).toHaveBeenCalledWith(
            { _id: '507f1f77bcf86cd799439012', feltoltoid: ownerId },
            { $set: { statusz: 'sold' } },
            { new: true, runValidators: true },
        );
    });

    it('only deletes a listing when it belongs to the authenticated user', async () => {
        const ownerId = '507f1f77bcf86cd799439011';
        User.findById.mockResolvedValue({ id: ownerId });
        Animal.findOneAndDelete.mockResolvedValue(null);
        const response = await request(app)
            .delete('/api/animals/507f1f77bcf86cd799439012')
            .set('Authorization', `Bearer ${createToken(ownerId)}`);

        expect(response.status).toBe(404);
        expect(Animal.findOneAndDelete).toHaveBeenCalledWith({
            _id: '507f1f77bcf86cd799439012',
            feltoltoid: ownerId,
        });
    });

    it('deletes the authenticated account and all of its listings', async () => {
        const ownerId = '507f1f77bcf86cd799439011';
        User.findById.mockResolvedValue({ id: ownerId });
        Animal.find.mockResolvedValue([
            { kepek: [], feltoltoid: ownerId },
        ]);

        const response = await request(app)
            .delete('/api/auth/account')
            .set('Authorization', `Bearer ${createToken(ownerId)}`);

        expect(response.status).toBe(200);
        expect(response.body.message).toContain('törölve');
        expect(Animal.find).toHaveBeenCalledWith({ feltoltoid: ownerId });
        expect(Animal.deleteMany).toHaveBeenCalledWith({ feltoltoid: ownerId });
        expect(User.findByIdAndDelete).toHaveBeenCalledWith(ownerId);
    });

    it('stores, lists and removes authenticated favorites in the database model', async () => {
        const animalId = '507f1f77bcf86cd799439012';
        const user = {
            id: '507f1f77bcf86cd799439011',
            role: 'user',
            favorites: [],
            save: jest.fn().mockResolvedValue(undefined),
        };
        const animal = {
            _id: animalId,
            statusz: 'sale',
            allatnev: 'Mancs',
            leiras: { osztaly: 'Kutya', faj: 'Mopsz', kor: new Date(), szoveg: 'Barátságos' },
            orvosilap: { oltas: true, chip: false },
            ar: 10000,
            kepek: [],
            telepules: 'Budapest',
            toObject: function () { return { ...this }; },
        };

        User.findById.mockResolvedValue(user);
        Animal.findById.mockResolvedValue(animal);

        const token = createToken(user.id);
        const addResponse = await request(app)
            .put(`/api/auth/favorites/${animalId}`)
            .set('Authorization', `Bearer ${token}`);

        expect(addResponse.status).toBe(200);
        expect(user.favorites).toEqual([animalId]);
        expect(user.save).toHaveBeenCalledTimes(1);

        Animal.find.mockReturnValue({
            populate: jest.fn().mockResolvedValue([animal]),
        });
        const listResponse = await request(app)
            .get('/api/auth/favorites')
            .set('Authorization', `Bearer ${token}`);

        expect(listResponse.status).toBe(200);
        expect(listResponse.body.favorites).toEqual([animalId]);
        expect(listResponse.body.animals[0].name).toBe('Mancs');

        const removeResponse = await request(app)
            .delete(`/api/auth/favorites/${animalId}`)
            .set('Authorization', `Bearer ${token}`);

        expect(removeResponse.status).toBe(200);
        expect(user.favorites).toEqual([]);
        expect(user.save).toHaveBeenCalledTimes(2);
    });
});
