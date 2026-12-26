import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { bannerApi } from '../../api/bannerApi';
import BannerManagement from './BannerManagement';

vi.mock('../../api/bannerApi', () => ({ bannerApi: { getAll: vi.fn(), getAllAdmin: vi.fn() } }));

describe('BannerManagement', () => {
  it('shows disabled banners so admins can turn them back on', async () => {
    bannerApi.getAll.mockResolvedValue([]);
    bannerApi.getAllAdmin.mockResolvedValue([
      { id: 'off', title: 'Banner đang tắt', description: '', image: '', link: '/', active: false },
    ]);

    render(<BannerManagement />);

    expect(await screen.findByText('Banner đang tắt')).toBeInTheDocument();
  });
});
