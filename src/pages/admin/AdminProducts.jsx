import { useState, useEffect } from 'react'
import { Plus, Pencil, Trash2, X, Eye, EyeOff } from 'lucide-react'
import AdminLayout from './AdminLayout'
import useAuthStore from '../../store/authStore'
import {
  fetchAdminProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  setProductHidden,
} from '../../api/adminApi'
import { CATEGORIES, getSizesForCategory } from '../../constants/categories'

const emptyForm = {
  name: '', price: '', description: '', image: '',
  category: 'TOPS', sizes: '', tag: '', countInStock: 10, inStock: true,
}

function AdminProducts() {
  const { user } = useAuthStore()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editProduct, setEditProduct] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [pageError, setPageError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [togglingId, setTogglingId] = useState(null)

  // declare as function declaration so it is hoisted for useEffect
  async function loadProducts() {
    try {
      setLoading(true)
      setPageError('')
      const data = await fetchAdminProducts(user.token)
      setProducts(data)
    } catch (err) {
      console.error(err)
      setPageError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const t = setTimeout(() => { loadProducts() })
    return () => clearTimeout(t)
  }, [])

  const handleImageUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('image', file)
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${user.token}` },
        body: formData,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message)
      setForm({ ...form, image: data.url })
    } catch (err) {
      setError('Image upload failed: ' + err.message)
    } finally {
      setUploading(false)
    }
  }

  const handleEdit = (product) => {
    setEditProduct(product)
    setForm({
      name: product.name,
      price: product.price,
      description: product.description,
      image: product.image,
      category: product.category,
      sizes: product.sizes.join(', '),
      tag: product.tag || '',
      countInStock: product.countInStock,
      inStock: product.inStock,
    })
    setShowForm(true)
  }

  const handleDelete = async (productId) => {
    if (!window.confirm('Delete this product?')) return
    try {
      await deleteProduct(user.token, productId)
      setProducts(products.filter((p) => p._id !== productId))
    } catch (err) {
      console.error(err)
      setPageError(err.message)
    }
  }

  // When the category changes, drop any selected sizes that don't exist in the new category
  const handleCategoryChange = (category) => {
    const allowed = getSizesForCategory(category)
    const kept = form.sizes
      .split(',')
      .map((s) => s.trim())
      .filter((s) => allowed.includes(s))
    setForm({ ...form, category, sizes: kept.join(', ') })
  }

  const handleToggleHidden = async (product) => {
    if (togglingId) return
    setTogglingId(product._id)
    setPageError('')
    try {
      const updated = await setProductHidden(user.token, product._id, !product.isHidden)
      setProducts((prev) => prev.map((p) => (p._id === product._id ? updated : p)))
    } catch (err) {
      console.error(err)
      setPageError(err.message)
    } finally {
      setTogglingId(null)
    }
  }

  const handleSubmit = async () => {
    if (!form.name || !form.price || !form.image || !form.description) {
      setError('Please fill all required fields')
      return
    }
    setSaving(true)
    setError('')
    try {
      const productData = {
        ...form,
        price: Number(form.price),
        countInStock: Number(form.countInStock),
        sizes: form.sizes.split(',').map((s) => s.trim()).filter(Boolean),
        tag: form.tag || null,
      }
      if (editProduct) {
        const updated = await updateProduct(user.token, editProduct._id, productData)
        setProducts(products.map((p) => p._id === editProduct._id ? updated : p))
      } else {
        const created = await createProduct(user.token, productData)
        setProducts([created, ...products])
      }
      setShowForm(false)
      setEditProduct(null)
      setForm(emptyForm)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const inputClass = 'w-full bg-zinc-900 border rounded-lg border-zinc-700 text-white text-xs px-4 py-3 tracking-wider placeholder-zinc-600 focus:outline-none focus:border-red-500 transition-colors'

  const hiddenCount = products.filter((p) => p.isHidden).length

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6">

        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-white text-xl sm:text-2xl font-black uppercase tracking-wider">Products</h1>
            <p className="text-zinc-500 text-xs tracking-wider mt-1">
              {products.length} products{hiddenCount > 0 && ` · ${hiddenCount} hidden`}
            </p>
          </div>
          <button
            onClick={() => { setShowForm(true); setEditProduct(null); setForm(emptyForm) }}
            className="flex items-center gap-2 bg-red-500 rounded-lg text-white text-xs tracking-widest uppercase px-3 sm:px-4 py-3 hover:bg-red-600 transition-colors shrink-0"
          >
            <Plus size={14} />
            <span className="hidden sm:inline">Add Product</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>

        {pageError && (
          <div className="bg-red-500/10 border border-red-500 rounded-lg px-4 py-3 flex items-center justify-between gap-3">
            <p className="text-red-500 text-xs">{pageError}</p>
            <button onClick={() => setPageError('')} className="text-red-500 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Form Modal */}
        {showForm && (
          <div className="fixed inset-0 bg-black/80 z-50 flex items-start justify-center p-4 overflow-y-auto">
            <div className="bg-zinc-950 border rounded-lg  border-zinc-800 w-full max-w-2xl my-4">
              <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-zinc-800">
                <h2 className="text-white text-sm font-black tracking-widest uppercase">
                  {editProduct ? 'Edit Product' : 'Add Product'}
                </h2>
                <button onClick={() => { setShowForm(false); setEditProduct(null) }} className="text-zinc-400 hover:text-white">
                  <X size={18} />
                </button>
              </div>

              <div className="p-4 sm:p-6 flex flex-col gap-4">
                {error && (
                  <div className="bg-red-500/10 border border-red-500 px-4 py-3">
                    <p className="text-red-500 text-xs">{error}</p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-zinc-500 text-xs  tracking-widest uppercase mb-2 block">Name *</label>
                    <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Product name" className={inputClass} />
                  </div>
                  <div>
                    <label className="text-zinc-500 text-xs tracking-widest uppercase mb-2 block">Price *</label>
                    <input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="229" className={inputClass} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-zinc-500 text-xs tracking-widest uppercase mb-2 block">Description *</label>
                    <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Product description" rows={3} className={`${inputClass} resize-none`} />
                  </div>
                  <div>
                    <label className="text-zinc-500 text-xs tracking-widest uppercase mb-2 block">Category</label>
                    <select value={form.category} onChange={(e) => handleCategoryChange(e.target.value)} className={inputClass}>
                      {!CATEGORIES.includes(form.category) && (
                        <option value={form.category}>{form.category} (old)</option>
                      )}
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-zinc-500 text-xs tracking-widest uppercase mb-2 block">Tag</label>
                    <select value={form.tag} onChange={(e) => setForm({ ...form, tag: e.target.value })} className={inputClass}>
                      <option value="">None</option>
                      <option value="NEW">NEW</option>
                      <option value="LIMITED">LIMITED</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-zinc-500 text-xs tracking-widest uppercase mb-3 block">Sizes</label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {getSizesForCategory(form.category).map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => {
                            const current = form.sizes ? form.sizes.split(',').map(s => s.trim()).filter(Boolean) : []
                            const updated = current.includes(size)
                              ? current.filter(s => s !== size)
                              : [...current, size]
                            setForm({ ...form, sizes: updated.join(', ') })
                          }}
                          className={`px-3 py-2 text-xs tracking-widest rounded-lg uppercase border transition-all duration-200 ${
                            form.sizes && form.sizes.split(',').map(s => s.trim()).includes(size)
                              ? 'border-red-500 text-red-500 bg-red-500/10'
                              : 'border-zinc-700 text-zinc-500 hover:border-zinc-400 hover:text-zinc-300'
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-zinc-500 text-xs tracking-widest uppercase mb-2 block">Stock Count</label>
                    <input type="number" value={form.countInStock} onChange={(e) => setForm({ ...form, countInStock: e.target.value })} className={inputClass} />
                  </div>
                  <div className="flex items-center gap-3">
                    <input type="checkbox" checked={form.inStock} onChange={(e) => setForm({ ...form, inStock: e.target.checked })} id="inStock" className="accent-red-500 w-4 h-4" />
                    <label htmlFor="inStock" className="text-zinc-400 text-xs tracking-wider uppercase">In Stock</label>
                  </div>
                </div>

                {/* Image Upload */}
                <div className="sm:col-span-2">
                  <label className="text-zinc-500 text-xs tracking-widest uppercase mb-2 block">
                    Product Image *
                  </label>

                  {/* Image Preview */}
                  {form.image && (
                    <div className="relative w-full h-48 bg-zinc-900 border  border-zinc-700 overflow-hidden mb-3">
                      <img
                        src={form.image}
                        alt="preview"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }}
                      />
                      <button
                        onClick={() => setForm({ ...form, image: '' })}
                        className="absolute top-2 right-2 bg-black border border-zinc-700 p-1.5 text-zinc-400 hover:text-red-500 hover:border-red-500 transition-all"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  {/* File Picker */}
                  {!form.image && (
                    <label className={`flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-zinc-700 hover:border-red-500 transition-colors cursor-pointer bg-zinc-900 ${uploading ? 'opacity-50 cursor-not-allowed' : ''}`}>
                      <input
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        onChange={handleImageUpload}
                        disabled={uploading}
                        className="hidden"
                      />
                      {uploading ? (
                        <div className="flex flex-col items-center gap-2">
                          <div className="w-6 h-6 border-2  border-red-500 border-t-transparent rounded-full animate-spin" />
                          <p className="text-zinc-500 text-xs tracking-wider">Uploading...</p>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-2">
                          <div className="w-8 h-8 border border-zinc-600 flex items-center justify-center">
                            <Plus size={16} className="text-zinc-400" />
                          </div>
                          <p className="text-zinc-400 text-xs tracking-wider">Click to upload image</p>
                          <p className="text-zinc-600 text-xs">JPG, PNG, WEBP — max 5MB</p>
                        </div>
                      )}
                    </label>
                  )}

                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={handleSubmit}
                    disabled={saving}
                    className={`flex-1 text-xs tracking-[0.3em] uppercase rounded-lg py-4 transition-all duration-300 ${
                      saving ? 'bg-zinc-700 text-zinc-400 cursor-not-allowed' : 'bg-red-500 text-white hover:bg-red-600'
                    }`}
                  >
                    {saving ? 'Saving...' : editProduct ? 'Update' : 'Add Product'}
                  </button>
                  <button
                    onClick={() => { setShowForm(false); setEditProduct(null) }}
                    className="border border-zinc-700 rounded-lg text-zinc-400 text-xs tracking-widest uppercase px-4 py-4 hover:border-white hover:text-white transition-all duration-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Products — card layout on mobile, table on desktop */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2  border-red-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block bg-black border rounded-lg border-zinc-800 overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-zinc-800">
                    <th className="text-left px-6 py-3 text-zinc-600 text-xs tracking-widest uppercase">Product</th>
                    <th className="text-left px-6 py-3 text-zinc-600 text-xs tracking-widest uppercase">Category</th>
                    <th className="text-left px-6 py-3 text-zinc-600 text-xs tracking-widest uppercase">Price</th>
                    <th className="text-left px-6 py-3 text-zinc-600 text-xs tracking-widest uppercase">Stock</th>
                    <th className="text-left px-6 py-3 text-zinc-600 text-xs tracking-widest uppercase">Tag</th>
                    <th className="text-left px-6 py-3 text-zinc-600 text-xs tracking-widest uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr
                      key={product._id}
                      className={`border-b border-zinc-900 hover:bg-zinc-950 transition-colors ${product.isHidden ? 'opacity-50' : ''}`}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-zinc-900 overflow-hidden shrink-0 rounded-lg border border-zinc-800">
                            <img src={product.image} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-white text-xs font-bold uppercase">{product.name}</p>
                            {product.isHidden && (
                              <span className="text-zinc-400 border border-zinc-700 rounded-lg text-[10px] px-2 py-0.5 uppercase tracking-wider">
                                Hidden
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-zinc-400 text-xs">{product.category}</td>
                      <td className="px-6 py-4 text-red-500 text-xs font-bold">₦{product.price}.00</td>
                      <td className="px-6 py-4">
                        <span className={`text-xs font-bold ${product.inStock ? 'text-green-500' : 'text-red-500'}`}>
                          {product.inStock ? `${product.countInStock} left` : 'Out of Stock'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {product.tag && <span className="bg-red-500 rounded-lg text-white text-xs px-2 py-1 uppercase">{product.tag}</span>}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handleToggleHidden(product)}
                            disabled={togglingId === product._id}
                            title={product.isHidden ? 'Show on store' : 'Hide from store'}
                            className="text-zinc-400 hover:text-white transition-colors disabled:opacity-40"
                          >
                            {product.isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                          <button onClick={() => handleEdit(product)} className="text-zinc-400 hover:text-white transition-colors">
                            <Pencil size={14} />
                          </button>
                          <button onClick={() => handleDelete(product._id)} className="text-zinc-400 hover:text-red-500 transition-colors">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden flex flex-col gap-3">
              {products.map((product) => (
                <div
                  key={product._id}
                  className={`bg-black border rounded-lg border-zinc-800 p-4 flex items-center gap-4 ${product.isHidden ? 'opacity-50' : ''}`}
                >
                  <div className="w-14 h-14 bg-zinc-900 overflow-hidden shrink-0 border rounded-lg border-zinc-800">
                    <img src={product.image} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-xs font-bold uppercase truncate">{product.name}</p>
                    <p className="text-red-500 text-xs font-bold mt-1">₦{product.price}.00</p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-zinc-500 text-xs">{product.category}</span>
                      {product.isHidden && (
                        <span className="text-zinc-400 border border-zinc-700 rounded-lg text-[10px] px-1.5 py-0.5 uppercase tracking-wider">
                          Hidden
                        </span>
                      )}
                      {product.tag && <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-lg uppercase">{product.tag}</span>}
                      <span className={`text-xs font-bold ${product.inStock ? 'text-green-500' : 'text-red-500'}`}>
                        {product.inStock ? `${product.countInStock} left` : 'Out'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 shrink-0">
                    <button
                      onClick={() => handleToggleHidden(product)}
                      disabled={togglingId === product._id}
                      className="text-zinc-400 hover:text-white transition-colors disabled:opacity-40"
                    >
                      {product.isHidden ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                    <button onClick={() => handleEdit(product)} className="text-zinc-400 hover:text-white transition-colors">
                      <Pencil size={16} />
                    </button>
                    <button onClick={() => handleDelete(product._id)} className="text-zinc-400 hover:text-red-500 transition-colors">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  )
}

export default AdminProducts