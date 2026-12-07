const request = require('supertest');
const { app, createUser, login } = require('./helpers');
const Product = require('../src/models/Product');
const { resolveAddressUnits } = require('../src/utils/vnAddress');

const customer = {
  fullName: 'Nguyễn Văn A',
  email: 'buyer@test.com',
  phone: '0912345678',
  address: '12 Lê Lợi',
  province: 'TP. Hồ Chí Minh',
  ward: 'Phường Sài Gòn',
};

const createProduct = () => Product.create({
  name: 'iPhone Test',
  slug: `iphone-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  price: 1000000,
  stock: 10,
  status: 'active',
  categoryId: 'category-test',
  brandId: 'brand-test',
});

describe('Vietnamese 2-level administrative units', () => {
  it('normalizes province and ward names to the post-merger catalogue', () => {
    expect(resolveAddressUnits({ province: 'Ho Chi Minh', ward: 'sai gon' })).toMatchObject({
      province: 'TP. Hồ Chí Minh',
      ward: 'Phường Sài Gòn',
    });
    expect(resolveAddressUnits({ province: 'Thành phố Hà Nội', ward: 'Ba Đình' })).toMatchObject({
      province: 'Hà Nội',
      ward: 'Phường Ba Đình',
    });
  });

  it('rejects merged-away provinces and wards from another province', () => {
    expect(resolveAddressUnits({ province: 'Bình Dương', ward: 'Thủ Dầu Một' })).toBeNull();
    expect(resolveAddressUnits({ province: 'Hà Nội', ward: 'Phường Sài Gòn' })).toBeNull();
  });

  it('does not guess between wards that differ only by diacritics', () => {
    expect(resolveAddressUnits({ province: 'TP. Hồ Chí Minh', ward: 'Xã Thạnh An' }))
      .toMatchObject({ ward: 'Xã Thạnh An' });
    expect(resolveAddressUnits({ province: 'Thái Nguyên', ward: 'van lang' })).toBeNull();
    expect(resolveAddressUnits({ province: 'Thái Nguyên', ward: 'Văn Lăng' }))
      .toMatchObject({ ward: 'Xã Văn Lăng' });
  });
});

describe('saved shipping addresses', () => {
  let token;

  beforeEach(async () => {
    await createUser({ email: 'address@test.com', phone: '0912345678' });
    token = await login('0912345678');
  });

  const auth = (req) => req.set('Authorization', `Bearer ${token}`);

  it('saves the first order address as default and skips it next time unless asked', async () => {
    const product = await createProduct();
    const items = [{ productId: product.id, quantity: 1 }];

    const first = await auth(request(app).post('/api/orders')).send({ items, customer });
    expect(first.status).toBe(201);
    expect(first.body.data.customer).toMatchObject({ province: 'TP. Hồ Chí Minh', ward: 'Phường Sài Gòn' });

    let addresses = (await auth(request(app).get('/api/addresses'))).body.data;
    expect(addresses).toHaveLength(1);
    expect(addresses[0]).toMatchObject({ address: '12 Lê Lợi', isDefault: true });

    const other = { ...customer, address: '1 Tràng Tiền', province: 'Hà Nội', ward: 'Hoàn Kiếm' };
    await auth(request(app).post('/api/orders')).send({ items, customer: other });
    addresses = (await auth(request(app).get('/api/addresses'))).body.data;
    expect(addresses).toHaveLength(1);

    await auth(request(app).post('/api/orders')).send({ items, customer: other, saveAddress: true });
    addresses = (await auth(request(app).get('/api/addresses'))).body.data;
    expect(addresses).toHaveLength(2);
    expect(addresses[1]).toMatchObject({ ward: 'Phường Hoàn Kiếm', isDefault: false });
  });

  it('adds, switches default, and removes addresses', async () => {
    const created = await auth(request(app).post('/api/addresses')).send({ ...customer, label: 'Nhà' });
    expect(created.status).toBe(201);
    const second = await auth(request(app).post('/api/addresses'))
      .send({ ...customer, label: 'Công ty', address: '99 Nguyễn Huệ' });
    const secondId = second.body.data.find((item) => item.label === 'Công ty').id;

    const switched = await auth(request(app).put(`/api/addresses/${secondId}/default`));
    expect(switched.body.data[0]).toMatchObject({ id: secondId, isDefault: true });
    expect(switched.body.data.filter((item) => item.isDefault)).toHaveLength(1);

    const removed = await auth(request(app).delete(`/api/addresses/${secondId}`));
    expect(removed.body.data).toHaveLength(1);
    expect(removed.body.data[0].isDefault).toBe(true);
  });

  it('rejects addresses outside the new administrative catalogue', async () => {
    const response = await auth(request(app).post('/api/addresses'))
      .send({ ...customer, province: 'Bình Dương', ward: 'Phú Cường' });
    expect(response.status).toBe(422);
  });
});
