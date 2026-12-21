const addressService = require('../services/addressService');
const asyncHandler = require('../utils/asyncHandler');
const { successResponse } = require('../utils/apiResponse');

const list = asyncHandler(async (req, res) => {
  successResponse(res, await addressService.list(req.user.id), 'Addresses retrieved');
});

const create = asyncHandler(async (req, res) => {
  successResponse(res, await addressService.create(req.user.id, req.body), 'Address saved', 201);
});

const update = asyncHandler(async (req, res) => {
  const addresses = await addressService.update(req.user.id, req.params.addressId, req.body);
  successResponse(res, addresses, 'Address updated');
});

const remove = asyncHandler(async (req, res) => {
  successResponse(res, await addressService.remove(req.user.id, req.params.addressId), 'Address deleted');
});

const setDefault = asyncHandler(async (req, res) => {
  const addresses = await addressService.setDefault(req.user.id, req.params.addressId);
  successResponse(res, addresses, 'Default address updated');
});

module.exports = { list, create, update, remove, setDefault };
