const AppError = require('../utils/AppError');
const BaseCrudService = require('./baseCrudService');

class BannerService extends BaseCrudService {
  async listPublic() {
    return this.repository.findAll({ active: true }, { sort: { position: 1, createdAt: -1 } });
  }

  async getPublicById(id) {
    const banner = await this.getById(id);
    if (!banner.active) throw new AppError('Không tìm thấy dữ liệu yêu cầu', 404);
    return banner;
  }
}

module.exports = BannerService;
