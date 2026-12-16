const express = require('express');
const requireAuth = require('../middlewares/requireAuth');
const { forgotPassword, login, register, resetPassword, deleteAccount, getAccount, updateAccountName, changePassword, getFavorites, addFavorite, removeFavorite } = require('../controllers/authController');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/account', requireAuth, getAccount);
router.patch('/account/name', requireAuth, updateAccountName);
router.patch('/account/password', requireAuth, changePassword);
router.delete('/account', requireAuth, deleteAccount);
router.get('/favorites', requireAuth, getFavorites);
router.put('/favorites/:animalId', requireAuth, addFavorite);
router.delete('/favorites/:animalId', requireAuth, removeFavorite);

module.exports = router;