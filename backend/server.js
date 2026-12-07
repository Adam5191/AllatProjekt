const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = require('./app');
const dbConnect = require('./utils/dbConnect');

const PORT = process.env.PORT || 3600;

async function startServer() {
    if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
        throw new Error('Production módban kötelező beállítani a JWT_SECRET változót.');
    }
    await dbConnect();
    app.listen(PORT, () => {
        console.log(`Állatbörze API: http://localhost:${PORT}/api`);
    });
}

startServer().catch((error) => {
    console.error(`Nem sikerült elindítani a szervert: ${error.message}`);
    process.exitCode = 1;
});