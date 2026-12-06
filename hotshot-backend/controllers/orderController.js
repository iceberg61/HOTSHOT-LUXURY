import crypto from 'crypto'
import { Buffer } from 'node:buffer'
import mongoose from 'mongoose'
import process from 'process'
import Order from '../models/Order.js'
import Product from '../models/Product.js'
import { sendOrderConfirmationEmail } from '../utils/emailService.js'

// Read at call time (dotenv has not run yet when this module is first imported)
const korapayApiUrl = () =>
  process.env.KORAPAY_API_URL || 'https://api.korapay.com/merchant/api/v1'

// Helper to deduct stock after confirmed payment
const deductStock = async (items) => {
  for (const item of items) {
    const product = await Product.findById(item.product)
    if (product) {
      product.countInStock = Math.max(0, product.countInStock - item.quantity)
      await product.save()
    }
  }
}

// Atomically flips an order to paid. Only the call that actually flips it
// deducts stock and sends the confirmation email, so verify + webhook
// arriving together can't double-deduct or double-send.
const markOrderPaid = async (orderId) => {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, paymentStatus: { $ne: 'paid' } },
    { $set: { paymentStatus: 'paid', status: 'confirmed' } },
    { new: true }
  )

  if (order) {
    await deductStock(order.items)

    // An email failure must never undo or block a confirmed payment
    try {
      await sendOrderConfirmationEmail(order)
    } catch (err) {
      console.error('Order email error:', err)
    }
  }

  return order
}

// Ask Korapay for the real status of a charge (server-side, secret key)
const fetchKorapayCharge = async (reference) => {
  const res = await fetch(
    `${korapayApiUrl()}/charges/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${process.env.KORAPAY_SECRET_KEY}` } }
  )
  const body = await res.json().catch(() => null)
  return { ok: res.ok, body }
}

// Single code path used by both verifyPayment and the webhook.
// Returns 'paid' | 'failed' | 'pending'
const settleOrder = async (order) => {
  if (order.paymentStatus === 'paid') return 'paid'
  if (!order.paymentRef) return 'pending'

  const { ok, body } = await fetchKorapayCharge(order.paymentRef)
  const apiOk = ok && (body?.status === true || body?.status === 'true')
  const charge = body?.data

  // Couldn't confirm either way (unknown reference, abandoned checkout, API error)
  if (!apiOk || !charge) return 'pending'

  const chargeStatus = String(charge.status).toLowerCase()

  if (chargeStatus === 'success') {
    const paidAmount = Number(charge.amount_paid ?? charge.amount)
    const currencyOk = !charge.currency || charge.currency === 'NGN'

    if (paidAmount >= order.totalPrice && currencyOk) {
      await markOrderPaid(order._id)
      return 'paid'
    }

    console.error(
      `Korapay amount/currency mismatch for order ${order._id}: expected ${order.totalPrice} NGN, got`,
      charge.amount_paid ?? charge.amount, charge.currency
    )
    return 'pending'
  }

  if (chargeStatus === 'failed') {
    await Order.updateOne(
      { _id: order._id, paymentStatus: 'pending' },
      { $set: { paymentStatus: 'failed' } }
    )
    return 'failed'
  }

  return 'pending' // processing / still waiting
}

// @desc    Create order
// @route   POST /api/orders
// @access  Public (guest checkout allowed)
const createOrder = async (req, res) => {
  const { items, shippingAddress, paymentMethod } = req.body

  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ message: 'No order items' })
    return
  }

  // Total quantity requested per product (same product can appear in several sizes)
  const requestedByProduct = {}
  for (const item of items) {
    const key = String(item.product)
    requestedByProduct[key] = (requestedByProduct[key] || 0) + Number(item.quantity)
  }

  // Build items from the DATABASE, never from client-sent prices
  const orderItems = []
  let totalPrice = 0

  for (const item of items) {
    const quantity = Number(item.quantity)
    if (!Number.isInteger(quantity) || quantity < 1) {
      res.status(400).json({ message: 'Invalid item quantity' })
      return
    }
    if (!mongoose.isValidObjectId(item.product)) {
      res.status(400).json({ message: 'Invalid product in cart' })
      return
    }

    const product = await Product.findById(item.product)

    if (!product || product.isHidden) {
      res.status(400).json({ message: `${item.name || 'An item'} is no longer available` })
      return
    }
    if (!product.inStock || product.countInStock < requestedByProduct[String(product._id)]) {
      res.status(400).json({
        message: product.countInStock > 0 && product.inStock
          ? `Only ${product.countInStock} of ${product.name} left in stock`
          : `${product.name} is out of stock`,
      })
      return
    }
    if (product.sizes?.length > 0 && !product.sizes.includes(item.size)) {
      res.status(400).json({ message: `Invalid size for ${product.name}` })
      return
    }

    orderItems.push({
      name: product.name,
      price: product.price,
      image: product.image,
      size: item.size,
      quantity,
      product: product._id,
    })
    totalPrice += product.price * quantity
  }

  // Server-generated, unique payment reference
  const paymentRef = `HSL-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`

  const order = await Order.create({
    user: req.user ? req.user._id : null,
    items: orderItems,
    shippingAddress,
    paymentMethod,
    totalPrice,
    paymentRef,
    paymentStatus: 'pending',
  })

  // No email here. The confirmation email is sent only after payment is confirmed
  // (see markOrderPaid).
  res.status(201).json(order)
}

// @desc    Get logged in user orders
// @route   GET /api/orders/myorders
// @access  Private
const getMyOrders = async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 })
  res.json(orders)
}

// @desc    Get order by ID
// @route   GET /api/orders/:id
// @access  Private
const getOrderById = async (req, res) => {
  const order = await Order.findById(req.params.id).populate('user', 'firstName lastName email')

  if (order) {
    res.json(order)
  } else {
    res.status(404)
    throw new Error('Order not found')
  }
}

// @desc    Get all orders
// @route   GET /api/orders
// @access  Private/Admin
const getAllOrders = async (req, res) => {
  const orders = await Order.find({})
    .populate('user', 'firstName lastName email')
    .sort({ createdAt: -1 })
  res.json(orders)
}

// @desc    Update order status
// @route   PUT /api/orders/:id/status
// @access  Private/Admin
const updateOrderStatus = async (req, res) => {
  const order = await Order.findById(req.params.id)

  if (order) {
    order.status = req.body.status || order.status
    const updatedOrder = await order.save()
    res.json(updatedOrder)
  } else {
    res.status(404)
    throw new Error('Order not found')
  }
}

// @desc    Update payment status
// @route   PUT /api/orders/:id/pay
// @access  Private/Admin
const updatePaymentStatus = async (req, res) => {
  const order = await Order.findById(req.params.id)

  if (order) {
    order.paymentStatus = req.body.paymentStatus || order.paymentStatus
    order.paymentRef = req.body.paymentRef || order.paymentRef
    const updatedOrder = await order.save()
    res.json(updatedOrder)
  } else {
    res.status(404)
    throw new Error('Order not found')
  }
}

// @desc    Verify Korapay payment (uses the reference stored on the order, not client input)
// @route   POST /api/orders/:id/verify-payment
// @access  Public (optional auth)
const verifyPayment = async (req, res) => {
  const order = await Order.findById(req.params.id)

  if (!order) {
    res.status(404).json({ message: 'Order not found' })
    return
  }

  try {
    const state = await settleOrder(order)

    if (state === 'paid') {
      res.json({ success: true, status: 'paid' })
    } else if (state === 'failed') {
      res.status(400).json({ message: 'Payment was not successful' })
    } else {
      res.status(202).json({ success: false, pending: true, message: 'Payment not confirmed yet' })
    }
  } catch (err) {
    console.error('Verify payment exception:', err)
    res.status(500).json({ message: 'Payment verification error' })
  }
}

// @desc    Korapay webhook
// @route   POST /api/orders/webhook
// @access  Public (Korapay calls this — protected by signature check)
const korapayWebhook = async (req, res) => {
  const secret = process.env.KORAPAY_SECRET_KEY
  const signature = req.headers['x-korapay-signature']
  const data = req.body?.data

  if (!secret || !signature || !data) {
    res.status(401).json({ message: 'Invalid request' })
    return
  }

  // Signature = HMAC SHA256 of ONLY the `data` object, signed with the secret key
  const expected = crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(data))
    .digest('hex')

  const expectedBuf = Buffer.from(expected)
  const receivedBuf = Buffer.from(String(signature))

  if (
    expectedBuf.length !== receivedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, receivedBuf)
  ) {
    console.warn('Korapay webhook: invalid signature')
    res.status(401).json({ message: 'Invalid signature' })
    return
  }

  const event = req.body.event
  const reference = data.payment_reference || data.reference
  console.log('Korapay webhook received:', event, reference)

  try {
    if (reference && (event === 'charge.success' || event === 'charge.failed')) {
      const order = await Order.findOne({ paymentRef: String(reference) })

      if (order) {
        if (event === 'charge.success') {
          // Re-checks with Korapay's API before marking paid
          await settleOrder(order)
        } else {
          await Order.updateOne(
            { _id: order._id, paymentStatus: 'pending' },
            { $set: { paymentStatus: 'failed' } }
          )
        }
      }
    }

    res.status(200).json({ received: true })
  } catch (err) {
    console.error('Korapay webhook processing error:', err)
    // Non-200 makes Korapay retry for up to 72 hours
    res.status(500).json({ message: 'Webhook processing error' })
  }
}

export {
  createOrder,
  getMyOrders,
  getOrderById,
  getAllOrders,
  updateOrderStatus,
  updatePaymentStatus,
  verifyPayment,
  korapayWebhook,
}