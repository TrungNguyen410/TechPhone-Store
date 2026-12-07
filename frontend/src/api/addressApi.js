import { USE_MOCK } from '../utils/constants';
import { mockDb } from '../mock/mockDb';
import axiosClient from './axiosClient';

export const addressApi = {
  list: () => (USE_MOCK ? mockDb.listAddresses() : axiosClient.get('/addresses')),
  create: (payload) =>
    USE_MOCK ? mockDb.createAddress(payload) : axiosClient.post('/addresses', payload),
  update: (id, payload) =>
    USE_MOCK ? mockDb.updateAddress(id, payload) : axiosClient.put(`/addresses/${id}`, payload),
  remove: (id) => (USE_MOCK ? mockDb.removeAddress(id) : axiosClient.delete(`/addresses/${id}`)),
  setDefault: (id) =>
    USE_MOCK ? mockDb.setDefaultAddress(id) : axiosClient.put(`/addresses/${id}/default`),
};
