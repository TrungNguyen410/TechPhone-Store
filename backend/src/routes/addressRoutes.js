const express = require('express');
const addressController = require('../controllers/addressController');
const validators = require('../validators/addressValidators');
const validate = require('../middlewares/validate');
const { protect } = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(protect);
router.get('/', addressController.list);
router.post('/', validators.create, validate, addressController.create);
router.put('/:addressId', validators.update, validate, addressController.update);
router.put('/:addressId/default', validators.addressId, validate, addressController.setDefault);
router.delete('/:addressId', validators.addressId, validate, addressController.remove);

module.exports = router;
