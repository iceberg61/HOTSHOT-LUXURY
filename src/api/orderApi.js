import API_URL from './config'

export const createOrder = async (orderData, token = null) => {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers['Authorization'] = `Bearer ${token}`
  const res = await fetch(`${API_URL}/api/orders`, {
    method: 'POST',
    headers,
    body: JSON.stringify(orderData),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.message || 'Failed to create order')
  return data
}

// Server checks the payment with Korapay using the reference saved on the order.
// Returns { success: true } when paid, or { pending: true } (HTTP 202) if not confirmed yet.
export const verifyPayment = async (orderId, token = null) => {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers['Authorization'] = `Bearer ${token}`
  const res = await fetch(`${API_URL}/api/orders/${orderId}/verify-payment`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.message || 'Payment verification failed')
  return data
}

export const getMyOrders = async (token = null) => {
  const res = await fetch(`${API_URL}/api/orders/myorders`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.message || 'Failed to get orders')
  return data
}