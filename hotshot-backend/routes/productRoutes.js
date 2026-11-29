import express from 'express'
import {
  getProducts,
  getAllProductsAdmin,
  getProductById,
  createProduct,
  updateProduct,
  toggleProductVisibility,
  deleteProduct,
} from '../controllers/productController.js'
import { protect, admin } from '../middleware/authMiddleware.js'

const router = express.Router()

router.get('/', getProducts)
// Must come BEFORE '/:id' or Express treats "admin" as a product id
router.get('/admin/all', protect, admin, getAllProductsAdmin)
router.get('/:id', getProductById)
router.post('/', protect, admin, createProduct)
router.put('/:id/visibility', protect, admin, toggleProductVisibility)
router.put('/:id', protect, admin, updateProduct)
router.delete('/:id', protect, admin, deleteProduct)

export default router