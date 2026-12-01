import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { Plus, Pencil, RefreshCw, Utensils, Tags, X, Trash2, ImagePlus, Upload } from 'lucide-react'
import './MenuManagement.css'

type Category = { id: string; name: string; description: string | null; displayOrder: number; active: boolean; itemCount: number }
type MenuItem = { id: string; categoryId: string; categoryName: string; name: string; description: string | null; price: number; imageUrl: string | null; available: boolean }
type Props = { authHeader: string }
const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'
const emptyItem = { name: '', description: '', price: '', categoryId: '', imageUrl: '' }
const emptyCategory = { name: '', description: '', displayOrder: '0' }
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif']
const resolveImageUrl = (url: string | null) => !url ? '' : url.startsWith('http') ? url : `${API_BASE}${url}`

export function MenuManagement({ authHeader }: Props) {
  const [categories, setCategories] = useState<Category[]>([])
  const [items, setItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [selectedImage, setSelectedImage] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [itemForm, setItemForm] = useState(emptyItem)
  const [categoryForm, setCategoryForm] = useState(emptyCategory)
  const [editingItem, setEditingItem] = useState('')
  const [editingCategory, setEditingCategory] = useState('')
  const [showItemForm, setShowItemForm] = useState(false)
  const [showCategoryForm, setShowCategoryForm] = useState(false)
  const [filter, setFilter] = useState('all')

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
    })
    const raw = await response.text()
    let data: unknown = null
    if (raw.trim()) {
      try { data = JSON.parse(raw) } catch { throw new Error(`Invalid server response (HTTP ${response.status}).`) }
    }
    if (!response.ok) {
      const payload = data && typeof data === 'object' ? data as { detail?: string; message?: string } : {}
      throw new Error(payload.detail || payload.message || `Request failed (HTTP ${response.status}).`)
    }
    return data
  }, [authHeader])

  const uploadImage = async (itemId: string, file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    const response = await fetch(`${API_BASE}/api/manager/menu/items/${itemId}/image`, {
      method: 'POST', headers: { Authorization: authHeader }, body: formData,
    })
    const raw = await response.text()
    let data: { imageUrl?: string; detail?: string; message?: string } = {}
    if (raw.trim()) { try { data = JSON.parse(raw) as typeof data } catch { throw new Error(`Image upload returned an invalid response (HTTP ${response.status}).`) } }
    if (!response.ok || !data.imageUrl) throw new Error(data.detail || data.message || `Image upload failed (HTTP ${response.status}).`)
  }

  const loadMenu = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [nextCategories, nextItems] = await Promise.all([
        request('/api/manager/menu/categories'), request('/api/manager/menu/items'),
      ])
      setCategories(nextCategories as Category[])
      setItems(nextItems as MenuItem[])
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load menu.') }
    finally { setLoading(false) }
  }, [request])

  useEffect(() => { void loadMenu() }, [loadMenu])

  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('')
    try {
      const payload = { ...itemForm, price: Number(itemForm.price), categoryId: itemForm.categoryId }
      const saved = await request(editingItem ? `/api/manager/menu/items/${editingItem}` : '/api/manager/menu/items', {
        method: editingItem ? 'PUT' : 'POST', body: JSON.stringify(payload),
      }) as MenuItem
      if (!editingItem) setEditingItem(saved.id)
      if (selectedImage) { setUploadingImage(true); await uploadImage(saved.id, selectedImage) }
      setShowItemForm(false); setEditingItem(''); setItemForm(emptyItem); setSelectedImage(null)
      setNotice(editingItem ? 'Menu item updated.' : 'Menu item added.')
      await loadMenu()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save menu item.') }
    finally { setSaving(false); setUploadingImage(false) }
  }

  const saveCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('')
    try {
      const payload = { ...categoryForm, displayOrder: Number(categoryForm.displayOrder) }
      await request(editingCategory ? `/api/manager/menu/categories/${editingCategory}` : '/api/manager/menu/categories', {
        method: editingCategory ? 'PUT' : 'POST', body: JSON.stringify(payload),
      })
      setShowCategoryForm(false); setEditingCategory(''); setCategoryForm(emptyCategory)
      setNotice(editingCategory ? 'Category updated.' : 'Category added.')
      await loadMenu()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save category.') }
    finally { setSaving(false) }
  }

  const editItem = (item: MenuItem) => {
    setEditingItem(item.id)
    setItemForm({ name: item.name, description: item.description || '', price: String(item.price), categoryId: item.categoryId, imageUrl: item.imageUrl || '' })
    setSelectedImage(null)
    setShowItemForm(true); setShowCategoryForm(false)
  }
  const closeItemForm = () => { setShowItemForm(false); setSelectedImage(null) }
  const chooseImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = ''
    if (!file) return
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) { setError('Choose a JPG, PNG or GIF image.'); return }
    if (file.size > MAX_IMAGE_BYTES) { setError('Image must be 5 MB or smaller.'); return }
    setError(''); setSelectedImage(file)
  }
  const previewUrl = useMemo(() => selectedImage ? URL.createObjectURL(selectedImage) : itemForm.imageUrl, [selectedImage, itemForm.imageUrl])
  useEffect(() => () => { if (selectedImage && previewUrl) URL.revokeObjectURL(previewUrl) }, [selectedImage, previewUrl])
  const editCategory = (category: Category) => {
    setEditingCategory(category.id)
    setCategoryForm({ name: category.name, description: category.description || '', displayOrder: String(category.displayOrder) })
    setShowCategoryForm(true); setShowItemForm(false)
  }
  const toggleAvailability = async (item: MenuItem) => {
    setError(''); setNotice('')
    try {
      await request(`/api/manager/menu/items/${item.id}/availability`, { method: 'PATCH', body: JSON.stringify({ available: !item.available }) })
      setNotice(`${item.name} is now ${item.available ? 'hidden from' : 'visible on'} the customer menu.`)
      await loadMenu()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update availability.') }
  }
  const toggleCategory = async (category: Category) => {
    setError(''); setNotice('')
    try {
      await request(`/api/manager/menu/categories/${category.id}/active`, { method: 'PATCH', body: JSON.stringify({ active: !category.active }) })
      setNotice(`${category.name} category ${category.active ? 'deactivated' : 'activated'}.`)
      await loadMenu()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update category.') }
  }

  const deleteItem = async (item: MenuItem) => {
    if (!window.confirm(`Delete ${item.name}? Existing order history will be retained.`)) return
    setError(''); setNotice('')
    try {
      await request(`/api/manager/menu/items/${item.id}`, { method: 'DELETE' })
      setNotice(`${item.name} deleted.`)
      await loadMenu()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not delete menu item.') }
  }
  const deleteCategory = async (category: Category) => {
    if (category.itemCount > 0) return
    if (!window.confirm(`Delete the empty category "${category.name}"?`)) return
    setError(''); setNotice('')
    try {
      await request(`/api/manager/menu/categories/${category.id}`, { method: 'DELETE' })
      setNotice(`${category.name} category deleted.`)
      await loadMenu()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not delete category.') }
  }

  const visibleItems = items.filter(item => filter === 'all' || item.categoryId === filter)
  const activeCategories = categories.filter(category => category.active)
  return (
    <section className="menu-admin">
      <div className="menu-admin-heading">
        <div><p className="manager-eyebrow">CATALOGUE CONTROL</p><h1>Menu<span>.</span></h1><p>Update dishes, prices and what customers can order.</p></div>
        <div className="menu-admin-actions">
          <button className="manager-secondary" onClick={() => void loadMenu()} disabled={loading}><RefreshCw size={15}/> Refresh</button>
          <button className="menu-add-button" onClick={() => { setEditingItem(''); setItemForm({ ...emptyItem, categoryId: activeCategories[0]?.id || '' }); setSelectedImage(null); setShowItemForm(true); setShowCategoryForm(false) }} disabled={!activeCategories.length}><Plus size={16}/> Add dish</button>
        </div>
      </div>
      {error && <p className="manager-error" role="alert">{error}</p>}
      {notice && <p className="menu-notice" role="status">{notice}</p>}
      <div className="menu-admin-grid">
        <section className="menu-admin-card category-admin">
          <div className="menu-card-heading"><div><Tags size={17}/><h2>Categories</h2></div><button className="menu-icon-button" onClick={() => { setEditingCategory(''); setCategoryForm(emptyCategory); setShowCategoryForm(true); setShowItemForm(false) }} aria-label="Add category"><Plus size={17}/></button></div>
          {categories.map(category => <div className="category-row" key={category.id}>
            <div><strong>{category.name}</strong><small>{category.itemCount} dish(es) · Order {category.displayOrder}</small></div>
            <div className="category-row-actions"><button className="menu-icon-button" onClick={() => editCategory(category)} aria-label={`Edit ${category.name}`}><Pencil size={14}/></button>{category.itemCount === 0 && <button className="menu-icon-button menu-delete-button" onClick={() => void deleteCategory(category)} aria-label={`Delete ${category.name}`}><Trash2 size={14}/></button>}<button className={`menu-toggle ${category.active ? 'is-on' : ''}`} onClick={() => void toggleCategory(category)}>{category.active ? 'Active' : 'Hidden'}</button></div>
          </div>)}
          {!categories.length && <p className="menu-empty">No categories yet. Add one to start building your menu.</p>}
        </section>
        <section className="menu-admin-card dishes-admin">
          <div className="menu-card-heading"><div><Utensils size={17}/><h2>Dishes</h2><span>{items.length}</span></div><select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All categories</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}{category.active ? '' : ' (hidden)'}</option>)}</select></div>
          {visibleItems.map(item => <article className={`dish-row ${!item.available ? 'dish-unavailable' : ''}`} key={item.id}>
            <div className="dish-main"><strong>{item.name}</strong><small>{item.categoryName} · ₹{Number(item.price).toFixed(2)}</small>{item.description && <p>{item.description}</p>}</div>
            <div className="dish-actions"><button className="menu-icon-button" onClick={() => editItem(item)} aria-label={`Edit ${item.name}`}><Pencil size={14}/></button><button className="menu-icon-button menu-delete-button" onClick={() => void deleteItem(item)} aria-label={`Delete ${item.name}`}><Trash2 size={14}/></button><button className={`menu-toggle ${item.available ? 'is-on' : ''}`} onClick={() => void toggleAvailability(item)}>{item.available ? 'Available' : 'Unavailable'}</button></div>
          </article>)}
          {!loading && !visibleItems.length && <p className="menu-empty">No dishes in this category yet.</p>}
        </section>
      </div>
      {loading && <p className="manager-loading">Loading menu…</p>}
      {showItemForm && <div className="menu-form-backdrop"><form className="menu-edit-form" onSubmit={saveItem}>
        <div className="menu-form-heading"><div><span className="manager-eyebrow">MENU ITEM</span><h2>{editingItem ? 'Edit dish' : 'Add a dish'}</h2></div><button type="button" className="menu-icon-button" onClick={closeItemForm} aria-label="Close"><X size={18}/></button></div>
        <label>Dish name<input required maxLength={150} value={itemForm.name} onChange={event => setItemForm({ ...itemForm, name: event.target.value })}/></label>
        <label>Description<textarea maxLength={2000} rows={3} value={itemForm.description} onChange={event => setItemForm({ ...itemForm, description: event.target.value })}/></label>
        <div className="menu-form-two"><label>Price (₹)<input required type="number" min="0" step="0.01" value={itemForm.price} onChange={event => setItemForm({ ...itemForm, price: event.target.value })}/></label><label>Category<select required value={itemForm.categoryId} onChange={event => setItemForm({ ...itemForm, categoryId: event.target.value })}><option value="">Choose category</option>{activeCategories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label></div>
        <label>Image URL (optional)<input type="url" value={itemForm.imageUrl} onChange={event => setItemForm({ ...itemForm, imageUrl: event.target.value })} placeholder="https://… or upload below"/></label>
        <div className="menu-image-field">
          <span className="menu-field-label">Dish image</span>
          {previewUrl ? <div className="menu-image-preview"><img src={selectedImage ? previewUrl : resolveImageUrl(previewUrl)} alt="Dish preview"/><button type="button" className="menu-icon-button" onClick={() => { setSelectedImage(null); setItemForm(current => ({ ...current, imageUrl: '' })) }} aria-label="Remove image"><X size={15}/></button></div> : <div className="menu-image-empty"><ImagePlus size={23}/><span>No image selected</span></div>}
          <label className="menu-upload-button"><Upload size={15}/>{selectedImage ? 'Choose a different image' : 'Upload from this device'}<input type="file" accept="image/jpeg,image/png,image/gif" onChange={chooseImage}/></label>
          <small>JPG, PNG or GIF · Maximum 5 MB. Image uploads when you save the dish.</small>
        </div>
        <button className="menu-add-button menu-save-button" disabled={saving}>{uploadingImage ? 'Uploading image…' : saving ? 'Saving…' : 'Save dish'}</button>
      </form></div>}
      {showCategoryForm && <div className="menu-form-backdrop"><form className="menu-edit-form" onSubmit={saveCategory}>
        <div className="menu-form-heading"><div><span className="manager-eyebrow">MENU CATEGORY</span><h2>{editingCategory ? 'Edit category' : 'Add a category'}</h2></div><button type="button" className="menu-icon-button" onClick={() => setShowCategoryForm(false)} aria-label="Close"><X size={18}/></button></div>
        <label>Category name<input required maxLength={100} value={categoryForm.name} onChange={event => setCategoryForm({ ...categoryForm, name: event.target.value })}/></label>
        <label>Description<textarea rows={3} maxLength={2000} value={categoryForm.description} onChange={event => setCategoryForm({ ...categoryForm, description: event.target.value })}/></label>
        <label>Display order<input type="number" min="0" step="1" value={categoryForm.displayOrder} onChange={event => setCategoryForm({ ...categoryForm, displayOrder: event.target.value })}/></label>
        <button className="menu-add-button menu-save-button" disabled={saving}>{saving ? 'Saving…' : 'Save category'}</button>
      </form></div>}
    </section>
  )
}
