const { catalogPaths, resourcePaths } = require('../crud');

module.exports = {
  ...catalogPaths({
    path: 'products',
    tag: 'Products',
    schema: 'Product',
    label: 'điện thoại',
    id: 'phone-1',
    updateExample: { price: 32990000, stock: 15 },
  }),
  ...catalogPaths({
    path: 'accessories',
    tag: 'Accessories',
    schema: 'Accessory',
    label: 'phụ kiện',
    id: 'accessory-1',
    updateExample: { price: 5190000, stock: 25 },
  }),
  ...resourcePaths({
    path: 'categories',
    tag: 'Categories',
    schema: 'Category',
    label: 'danh mục',
    id: 'category-1',
    updateExample: { description: 'Điện thoại thông minh chính hãng' },
    errors: [409],
    removeErrors: [409],
    listNote: 'Trả về cả danh mục ngừng hoạt động (`active: false`).',
  }),
  ...resourcePaths({
    path: 'brands',
    tag: 'Brands',
    schema: 'Brand',
    label: 'thương hiệu',
    id: 'brand-1',
    updateExample: { description: 'Sản phẩm Apple chính hãng' },
    errors: [409],
    removeErrors: [409],
    listNote: 'Trả về cả thương hiệu ngừng hoạt động (`active: false`).',
  }),
};
