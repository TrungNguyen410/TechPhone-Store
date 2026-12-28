import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '../utils/constants';

const banners = [
  { id: 'on', title: 'On', active: true },
  { id: 'off', title: 'Off', active: false },
];

describe('bannerApi', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });

  it('keeps inactive banners visible to admins only in mock mode', async () => {
    vi.doMock('../utils/constants', async (original) => ({ ...(await original()), USE_MOCK: true }));
    localStorage.setItem(STORAGE_KEYS.mockBanners, JSON.stringify(banners));
    const { bannerApi } = await import('./bannerApi');

    expect((await bannerApi.getAll()).map(({ id }) => id)).toEqual(['on']);
    expect((await bannerApi.getAllAdmin()).map(({ id }) => id)).toEqual(['on', 'off']);
  });

  it('reads the admin list from the admin endpoint in real mode', async () => {
    vi.doMock('../utils/constants', async (original) => ({ ...(await original()), USE_MOCK: false }));
    vi.doMock('./axiosClient', () => ({ default: { get: vi.fn().mockResolvedValue(banners) } }));
    const { default: axiosClient } = await import('./axiosClient');
    const { bannerApi } = await import('./bannerApi');

    await bannerApi.getAllAdmin();

    expect(axiosClient.get).toHaveBeenCalledWith('/admin/banners');
  });
});
