const express = require('express');
const locationController = require('../controllers/locationController');

const router = express.Router();

router.get('/provinces', locationController.provinces);
router.get('/provinces/:code/wards', locationController.wards);

module.exports = router;
