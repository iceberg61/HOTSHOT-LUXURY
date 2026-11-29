import Product from '../models/Product.js'

// @desc    Get all visible products (public store)
// @route   GET /api/products
// @access  Public
const getProducts = async (req, res) => {
  const { category, sort, maxPrice, search, tag } = req.query

  // $ne: true also matches old products that don't have the isHidden field yet
  let query = { isHidden: { $ne: true } }

  if (category && category !== 'ALL') query.category = category
  if (maxPrice) query.price = { $lte: Number(maxPrice) }
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ]
  }
  if (tag) query.tag = tag

  let products = await Product.find(query).sort({ createdAt: -1 })

  if (sort === 'Price: Low to High') products = products.sort((a, b) => a.price - b.price)
  if (sort === 'Price: High to Low') products = products.sort((a, b) => b.price - a.price)
  if (sort === 'Newest') products = products.sort((a, b) => b.createdAt - a.createdAt)

  res.json(products)
}

// @desc    Get ALL products including hidden ones
// @route   GET /api/products/admin/all
// @access  Private/Admin
const getAllProductsAdmin = async (req, res) => {
  const products = await Product.find({}).sort({ createdAt: -1 })
  res.json(products)
}

// @desc    Get single product (hidden products return 404 to the public)
// @route   GET /api/products/:id
// @access  Public
const getProductById = async (req, res) => {
  const product = await Product.findById(req.params.id)

  if (product && !product.isHidden) {
    res.json(product)
  } else {
    res.status(404)
    throw new Error('Product not found')
  }
}

// @desc    Create product
// @route   POST /api/products
// @access  Private/Admin
const createProduct = async (req, res) => {
  const { name, price, description, image, category, sizes, tag, countInStock, inStock } = req.body

  const product = await Product.create({
    name,
    price,
    description,
    image,
    category,
    sizes,
    tag,
    countInStock,
    // Bug fix: inStock was ignored before. Fall back to the model default if not sent.
    ...(inStock !== undefined && { inStock }),
  })

  res.status(201).json(product)
}

// @desc    Update product
// @route   PUT /api/products/:id
// @access  Private/Admin
const updateProduct = async (req, res) => {
  const product = await Product.findById(req.params.id)

  if (product) {
    product.name = req.body.name || product.name
    product.description = req.body.description || product.description
    product.image = req.body.image || product.image
    product.category = req.body.category || product.category
    product.sizes = req.body.sizes || product.sizes
    product.tag = req.body.tag !== undefined ? req.body.tag : product.tag
    product.inStock = req.body.inStock !== undefined ? req.body.inStock : product.inStock

    // Bug fix: `||` treated 0 as "not provided", so stock could never be set to 0
    product.price = req.body.price !== undefined ? req.body.price : product.price
    product.countInStock =
      req.body.countInStock !== undefined ? req.body.countInStock : product.countInStock

    const updatedProduct = await product.save()
    res.json(updatedProduct)
  } else {
    res.status(404)
    throw new Error('Product not found')
  }
}

// @desc    Hide or show a product on the public store
// @route   PUT /api/products/:id/visibility
// @access  Private/Admin
const toggleProductVisibility = async (req, res) => {
  const { isHidden } = req.body

  if (typeof isHidden !== 'boolean') {
    res.status(400)
    throw new Error('isHidden must be true or false')
  }

  const product = await Product.findById(req.params.id)

  if (product) {
    product.isHidden = isHidden
    const updatedProduct = await product.save()
    res.json(updatedProduct)
  } else {
    res.status(404)
    throw new Error('Product not found')
  }
}

// @desc    Delete product
// @route   DELETE /api/products/:id
// @access  Private/Admin
const deleteProduct = async (req, res) => {
  const product = await Product.findById(req.params.id)

  if (product) {
    await product.deleteOne()
    res.json({ message: 'Product removed' })
  } else {
    res.status(404)
    throw new Error('Product not found')
  }
}

export {
  getProducts,
  getAllProductsAdmin,
  getProductById,
  createProduct,
  updateProduct,
  toggleProductVisibility,
  deleteProduct,
}