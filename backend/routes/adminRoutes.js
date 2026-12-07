const express = require('express');
const { requireAdminSession } = require('../middlewares/requireAdminSession');
const uploadPhotos = require('../middlewares/uploadPhotos');
const {
    deleteAnimal,
    deleteUser,
    listAnimals,
    listUsers,
    updateAnimal,
    updateAnimalPhotos,
    updateUser,
} = require('../controllers/adminController');

const router = express.Router();
router.use(requireAdminSession());
router.get('/animals', listAnimals);
router.patch('/animals/:id', updateAnimal);
router.patch('/animals/:id/photos', uploadPhotos, updateAnimalPhotos);
router.delete('/animals/:id', deleteAnimal);
router.get('/users', listUsers);
router.patch('/users/:id', updateUser);
router.delete('/users/:id', deleteUser);

module.exports = router;
