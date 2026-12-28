const AppError = require('../utils/AppError');
const reviewRepository = require('../repositories/reviewRepository');
const orderRepository = require('../repositories/orderRepository');
const accessoryRepository = require('../repositories/accessoryRepository');
const productRepository = require('../repositories/productRepository');
const pick = require('../utils/pick');

const reviewCreateFields = ['productId', 'accessoryId', 'rating', 'comment', 'images'];
const reviewUpdateFields = ['rating', 'comment', 'images', 'status'];
const ownReviewFields = ['rating', 'comment', 'images'];

class ReviewService {
  async listPublic() {
    return reviewRepository.findAll({ status: 'approved' }, { sort: { createdAt: -1 } });
  }

  async listAdmin() {
    return reviewRepository.findAll({}, { sort: { createdAt: -1 } });
  }

  async getByProduct(productId) {
    return reviewRepository.findAll({ productId, status: 'approved' }, { sort: { createdAt: -1 } });
  }

  async getByAccessory(accessoryId) {
    return reviewRepository.findAll({ accessoryId, status: 'approved' }, { sort: { createdAt: -1 } });
  }

  async create(payload, user) {
    const dto = pick(payload, reviewCreateFields);
    const userId = user?.id;
    const productId = dto.productId || 'general';
    const accessoryId = dto.accessoryId || null;
    const target = accessoryId
      ? await accessoryRepository.findById(accessoryId)
      : await productRepository.findById(productId);
    if (!target || target.isDeleted || target.status !== 'active') {
      throw new AppError('Sản phẩm đánh giá không tồn tại', 404);
    }
    let verifiedPurchase = false;
    const orders = await orderRepository.findAll({ userId }, { sort: { createdAt: -1 } });
    verifiedPurchase = orders.some((order) =>
      ['delivered', 'completed'].includes(order.status)
      && order.items.some((item) =>
        (accessoryId && item.accessoryId === accessoryId)
        || (!accessoryId && item.productId === productId)),
    );
    const existingReview = await reviewRepository.findByUserAndTarget(userId, { productId, accessoryId });
    if (existingReview) {
      throw new AppError('Bạn đã đánh giá mặt hàng này rồi', 409);
    }

    try {
      return await reviewRepository.create({
        ...dto,
        userId,
        userName: user?.fullName,
        productId,
        accessoryId,
        images: Array.isArray(dto.images) ? dto.images.slice(0, 5) : [],
        verifiedPurchase,
        status: 'pending',
      });
    } catch (error) {
      if (error?.code === 11000) {
        throw new AppError('Bạn đã đánh giá mặt hàng này rồi', 409);
      }
      throw error;
    }
  }

  async listMine(userId) {
    return reviewRepository.findAll({ userId }, { sort: { createdAt: -1 } });
  }

  async findOrFail(id, userId) {
    const review = await reviewRepository.findById(id);
    if (!review || (userId && review.userId !== userId)) throw new AppError('Không tìm thấy đánh giá', 404);
    return review;
  }

  /** Điểm của sản phẩm/phụ kiện là trung bình các đánh giá đã duyệt; chưa có đánh giá thì bằng 0. */
  async refreshRating(review) {
    const repository = review.accessoryId ? accessoryRepository : productRepository;
    const rating = await reviewRepository.averageApprovedRating(review);
    await repository.setRating(review.accessoryId || review.productId, rating);
  }

  async applyUpdate(review, changes) {
    const updated = await reviewRepository.update(review.id, changes);
    if ([review.status, updated.status].includes('approved')) await this.refreshRating(review);
    return updated;
  }

  async applyRemoval(review) {
    const result = await reviewRepository.softDelete(review.id);
    if (review.status === 'approved') await this.refreshRating(review);
    return result;
  }

  async update(id, payload) {
    const dto = pick(payload, reviewUpdateFields);
    if (Object.keys(dto).length === 0) throw new AppError('Dữ liệu cập nhật không hợp lệ', 422);
    return this.applyUpdate(await this.findOrFail(id), dto);
  }

  /** Khách sửa đánh giá của mình thì đánh giá phải được duyệt lại. */
  async updateMine(id, payload, userId) {
    const dto = pick(payload, ownReviewFields);
    if (Object.keys(dto).length === 0) throw new AppError('Dữ liệu cập nhật không hợp lệ', 422);
    return this.applyUpdate(await this.findOrFail(id, userId), { ...dto, status: 'pending' });
  }

  async approve(id) {
    return this.applyUpdate(await this.findOrFail(id), { status: 'approved' });
  }

  async reject(id) {
    return this.applyUpdate(await this.findOrFail(id), { status: 'rejected' });
  }

  async remove(id) {
    return this.applyRemoval(await this.findOrFail(id));
  }

  async removeMine(id, userId) {
    return this.applyRemoval(await this.findOrFail(id, userId));
  }
}

module.exports = new ReviewService();
