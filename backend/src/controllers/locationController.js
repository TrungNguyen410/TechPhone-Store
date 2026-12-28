const locationService = require('../services/locationService');
const { successResponse } = require('../utils/apiResponse');

const provinces = (_req, res) => {
  successResponse(res, locationService.listProvinces(), 'Provinces retrieved');
};

const wards = (req, res) => {
  successResponse(res, locationService.listWards(req.params.code), 'Wards retrieved');
};

module.exports = { provinces, wards };
