const request = require('supertest');

const baseURL = 'http://localhost:3600';

async function getRequest(path) {
    try {
        const response = await request(baseURL)
            .get(path)
            .set('Accept', 'application/json')
            .expect('Content-Type', 'application/json; charset=utf-8')
            .expect(200);

        return response.body;
    } catch (error) {
        console.log(`Hiba: ${error.message}`);
        return;
    }
}

module.exports = getRequest;