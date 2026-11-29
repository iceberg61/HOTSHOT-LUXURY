// Single source of truth for storefront + admin categories and sizes.
// Keep CATEGORIES in sync with the enum in hotshot-backend/models/Product.js
export const CATEGORIES = ['TOPS', 'HOODIES', 'JACKETS', 'JEANS', 'TRACKS']
export const TAB_CATEGORIES = ['ALL', ...CATEGORIES]

const LETTER_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const WAIST_SIZES = ['28', '30', '32', '34', '36', '38']

const SIZES_BY_CATEGORY = {
  JEANS: WAIST_SIZES,
}

export const getSizesForCategory = (category) =>
  SIZES_BY_CATEGORY[category] || LETTER_SIZES