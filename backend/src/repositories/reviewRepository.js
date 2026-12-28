const BaseRepository = require('./baseRepository');
const Review = require('../models/Review');

class ReviewRepository extends BaseRepository {
  constructor() {
    super(Review);
  }

  async averageApprovedRating({ productId, accessoryId }) {
    const [result] = await Review.aggregate([
      {
        $match: {
          ...(accessoryId ? { accessoryId } : { productId, accessoryId: null }),
          status: 'approved',
          isDeleted: false,
        },
      },
      { $group: { _id: null, average: { $avg: '$rating' } } },
    ]);
    return Number((result?.average || 0).toFixed(1));
  }

  async findByUserAndTarget(userId, { productId = 'general', accessoryId = null } = {}) {
    return Review.findOne({
      userId,
      productId,
      accessoryId,
      isDeleted: false,
    });
  }
}

module.exports = new ReviewRepository();
