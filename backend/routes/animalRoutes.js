// Animal API routes: public listing reads and authenticated creation.
const express = require('express');
const requireAuth = require('../middlewares/requireAuth');
const uploadPhotos = require('../middlewares/uploadPhotos');
const {
	createAnimal,
	deleteMyAnimal,
	getAnimal,
	getAnimalContact,
	listAnimals,
	listMyAnimals,
	updateMyAnimalStatus,
	updateMyAnimal,
} = require('../controllers/animalController');

const router = express.Router();

router.get('/', listAnimals);
router.get('/mine', requireAuth, listMyAnimals);
router.get('/:id/contact', requireAuth, getAnimalContact);
router.patch('/:id/status', requireAuth, updateMyAnimalStatus);
router.patch('/:id', requireAuth, uploadPhotos, updateMyAnimal);
router.delete('/:id', requireAuth, deleteMyAnimal);
router.get('/:id', getAnimal);
router.post('/', requireAuth, uploadPhotos, createAnimal);

module.exports = router;
