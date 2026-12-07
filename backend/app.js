const path = require('path');
const fs = require('fs');
const cors = require('cors');
const express = require('express');
const mongoose = require('mongoose');
const authRoutes = require('./routes/authRoutes');
const animalRoutes = require('./routes/animalRoutes');
const adminRoutes = require('./routes/adminRoutes');
const requireAuth = require('./middlewares/requireAuth');
const uploadPhotos = require('./middlewares/uploadPhotos');
const { createAnimal } = require('./controllers/animalController');
const Animal = require('./models/Animal');
const User = require('./models/User');
const { verifyPassword } = require('./controllers/authController');
const { createToken } = require('./utils/authToken');
const { COOKIE_NAME, getAdminFromRequest, requireAdminSession } = require('./middlewares/requireAdminSession');

const app = express();
const frontendOrigins = process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(',').map((origin) => origin.trim())
    : ['http://localhost:3000', 'http://127.0.0.1:3000'];

app.use(cors({ origin: frontendOrigins }));
app.use(express.json({ limit: '20kb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
const frontendBuildPath = path.join(__dirname, '..', 'frontend', 'dist');
const frontendIndexPath = path.join(frontendBuildPath, 'index.html');
app.use(express.static(frontendBuildPath));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.get('/admin/login', async (req, res, next) => {
    try {
        const session = await getAdminFromRequest(req);
        if (session.user) return res.redirect('/admin');
        return res.render('admin-login', { error: null, email: '' });
    } catch (error) {
        return next(error);
    }
});

app.post('/admin/login', async (req, res, next) => {
    try {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const password = typeof req.body?.password === 'string' ? req.body.password : '';
        const user = email && password ? await User.findOne({ email }).select('+jelszo') : null;
        if (!user || !(await verifyPassword(user, password))) {
            return res.status(401).render('admin-login', { error: 'Hibás e-mail cím vagy jelszó.', email });
        }
        if (user.role !== 'admin') {
            return res.status(403).render('admin-login', { error: 'Ehhez a vezérlőpulthoz admin jogosultság szükséges.', email });
        }
        const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
        res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(createToken(user.id))}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${secure}`);
        res.setHeader('Cache-Control', 'no-store');
        return res.redirect(303, '/admin');
    } catch (error) {
        return next(error);
    }
});

app.post('/admin/logout', (_req, res) => {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`);
    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(303, '/admin/login');
});

app.get('/admin', requireAdminSession({ redirect: true }), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.render('admin', { adminName: req.user.felhasznalonev || req.user.email });
});

async function getDashboardData() {
    const [userCount, [animalBreakdown]] = await Promise.all([
        User.countDocuments(),
        Animal.aggregate([{
            $facet: {
                statuses: [
                    { $group: { _id: { $ifNull: ['$statusz', 'ismeretlen'] }, count: { $sum: 1 } } },
                    { $sort: { count: -1 } },
                ],
                species: [
                    { $group: { _id: { $ifNull: ['$leiras.osztaly', 'Nincs megadva'] }, count: { $sum: 1 } } },
                    { $sort: { count: -1 } },
                    { $limit: 8 },
                ],
                cities: [
                    { $match: { telepules: { $nin: [null, ''] } } },
                    { $group: { _id: '$telepules', count: { $sum: 1 } } },
                    { $sort: { count: -1 } },
                    { $limit: 8 },
                ],
                medical: [{
                    $group: {
                        _id: null,
                        vaccinated: { $sum: { $cond: [{ $eq: ['$orvosilap.oltas', true] }, 1, 0] } },
                        chipped: { $sum: { $cond: [{ $eq: ['$orvosilap.chip', true] }, 1, 0] } },
                        freeListings: { $sum: { $cond: [{ $eq: ['$ar', 0] }, 1, 0] } },
                    },
                }],
                recent: [
                    { $sort: { _id: -1 } },
                    { $limit: 8 },
                    { $project: { _id: 0, allatnev: 1, status: '$statusz', species: '$leiras.osztaly', city: '$telepules', price: '$ar' } },
                ],
            },
        }]),
    ]);
    const breakdown = animalBreakdown || {};
    const statuses = breakdown.statuses || [];
    const medical = (breakdown.medical || [])[0] || {};
    const statusLabels = { sale: 'Eladó', sold: 'Elkelt' };
    const animalsCount = statuses.reduce((total, item) => total + item.count, 0);

    return {
        stats: {
            users: userCount,
            animals: animalsCount,
            freeListings: medical.freeListings || 0,
            vaccinated: medical.vaccinated || 0,
            chipped: medical.chipped || 0,
        },
        breakdowns: {
            statuses: statuses.map((item) => ({ label: statusLabels[item._id] || item._id, count: item.count })),
            species: (breakdown.species || []).map((item) => ({ label: item._id, count: item.count })),
            cities: (breakdown.cities || []).map((item) => ({ label: item._id, count: item.count })),
        },
        recentAnimals: (breakdown.recent || []).map((animal) => ({
            ...animal,
            status: statusLabels[animal.status] || animal.status,
        })),
    };
}

app.get('/dashboard', async (_req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    const emptyData = {
        stats: { users: 0, animals: 0, freeListings: 0, vaccinated: 0, chipped: 0 },
        breakdowns: { statuses: [], species: [], cities: [] },
        recentAnimals: [],
    };
    if (!dbConnected) return res.render('dashboard', { dbConnected, ...emptyData, dashboardError: null });
    try {
        return res.render('dashboard', { dbConnected, ...await getDashboardData(), dashboardError: null });
    } catch (error) {
        console.error(`Dashboard-adatok lekérése sikertelen: ${error.message}`);
        return res.status(500).render('dashboard', { dbConnected, ...emptyData, dashboardError: true });
    }
});

app.get('/api/dashboard', async (_req, res) => {
    if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ message: 'Az adatbázis jelenleg nem érhető el.' });
    }
    try {
        return res.json({ generatedAt: new Date().toISOString(), ...(await getDashboardData()) });
    } catch (error) {
        console.error(`Dashboard-adatok lekérése sikertelen: ${error.message}`);
        return res.status(500).json({ message: 'A dashboard-adatok lekérése sikertelen.' });
    }
});

app.get('/', (_req, res) => {
    if (fs.existsSync(frontendIndexPath)) return res.sendFile(frontendIndexPath);
    return res.render('index');
});

app.get('/api', (_req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    const renderOverview = (userCount) => res.render('api', { dbConnected, userCount });
    if (!dbConnected) return renderOverview(null);
    return User.countDocuments().then(renderOverview).catch((error) => res.render('api', { dbConnected: false, userCount: null, databaseError: error.message }));
});

// Fiók létrehozása és bejelentkezés.
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);

// Az állatok listája nyilvános, új hirdetés feladásához bejelentkezés szükséges.
app.use('/api/animals', animalRoutes);

// Régi útvonal-kompatibilitás: a korábbi kliens /api/new-animal kéréseit is fogadja.
app.post('/api/new-animal', requireAuth, uploadPhotos, createAnimal);

app.use((error, _req, res, _next) => {
    if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: 'Egy kép legfeljebb 5 MB lehet.' });
    }
    if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({ message: 'Legfeljebb 5 képet tölthetsz fel.' });
    }
    if (error.message === 'Csak képfájl tölthető fel.') {
        return res.status(400).json({ message: error.message });
    }
    if (error.name === 'ValidationError') {
        return res.status(400).json({ message: 'A megadott adatok nem megfelelőek.' });
    }
    console.error(error.message);
    return res.status(500).json({ message: 'Váratlan szerverhiba történt.' });
});

app.use((req, res) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && fs.existsSync(frontendIndexPath)) {
        return res.sendFile(frontendIndexPath);
    }
    return res.status(404).json({ message: 'A kért végpont nem található.' });
});

module.exports = app;