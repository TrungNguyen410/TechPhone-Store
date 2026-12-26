const request = require('supertest');
const { app } = require('./helpers');

describe('Administrative units', () => {
  it('lists the 34 provinces without their wards', async () => {
    const { body } = await request(app).get('/api/locations/provinces').expect(200);

    expect(body.data).toHaveLength(34);
    expect(body.data).toContainEqual({ code: 86, name: 'Vĩnh Long', fullName: 'Tỉnh Vĩnh Long' });
  });

  it('lists the wards of one province', async () => {
    const { body } = await request(app).get('/api/locations/provinces/86/wards').expect(200);

    expect(body.data).toHaveLength(124);
    expect(body.data).toContainEqual({ code: 29242, name: 'Phường Trà Vinh' });
  });

  it('returns 404 for an unknown province', async () => {
    await request(app).get('/api/locations/provinces/999/wards').expect(404);
  });
});
