import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Clock3, RefreshCw, Leaf, Minus, Plus, Search, ShoppingBag, Sparkles, UtensilsCrossed, X } from 'lucide-react'
import './App.css'

type TrackingCredentials = { orderNumber: string; accessToken: string }
type TrackedOrder = {
  orderNumber: string
  status: string
  tableNumber: string
  totalAmount: number
  createdAt: string
  updatedAt: string
  items: { itemName: string; quantity: number }[]
}

type MenuItem = {
  id: number
  backendId: string
  name: string
  description: string
  price: number
  category: string
  tag?: string
  vegetarian: boolean
  emoji: string
}

const categories = ['All', 'Starters', 'Mains', 'Pizza', 'Drinks', 'Desserts']

const menu: MenuItem[] = [
  { id: 1, backendId: '20000000-0000-4000-8000-000000000001', name: 'Truffle Parmesan Fries', description: 'Crispy golden fries, parmesan, herbs and truffle aioli.', price: 189, category: 'Starters', tag: 'Bestseller', vegetarian: true, emoji: '🍟' },
  { id: 2, backendId: '20000000-0000-4000-8000-000000000002', name: 'Crispy Lotus Stem', description: 'Sweet chilli glaze, toasted sesame and spring onion.', price: 219, category: 'Starters', vegetarian: true, emoji: '🥢' },
  { id: 3, backendId: '20000000-0000-4000-8000-000000000003', name: 'Garden Pesto Bowl', description: 'Basil pesto, roasted vegetables, cherry tomatoes and feta.', price: 329, category: 'Mains', tag: 'Fresh pick', vegetarian: true, emoji: '🥗' },
  { id: 4, backendId: '20000000-0000-4000-8000-000000000004', name: 'Smoky Paneer Tikka', description: 'Chargrilled paneer, peppers, mint yoghurt and pickled onion.', price: 349, category: 'Mains', vegetarian: true, emoji: '🍢' },
  { id: 5, backendId: '20000000-0000-4000-8000-000000000005', name: 'Classic Margherita', description: 'San Marzano tomato, fresh mozzarella and basil.', price: 399, category: 'Pizza', tag: 'Bestseller', vegetarian: true, emoji: '🍕' },
  { id: 6, backendId: '20000000-0000-4000-8000-000000000006', name: 'Wild Mushroom Pizza', description: 'Roasted mushrooms, mozzarella, thyme and garlic cream.', price: 469, category: 'Pizza', vegetarian: true, emoji: '🍄' },
  { id: 7, backendId: '20000000-0000-4000-8000-000000000007', name: 'Peach Iced Tea', description: 'Freshly brewed tea, peach and a hint of lemon.', price: 129, category: 'Drinks', vegetarian: true, emoji: '🍹' },
  { id: 8, backendId: '20000000-0000-4000-8000-000000000008', name: 'Cold Coffee', description: 'Slow-brewed coffee, chilled milk and vanilla.', price: 149, category: 'Drinks', vegetarian: true, emoji: '🧋' },
  { id: 9, backendId: '20000000-0000-4000-8000-000000000009', name: 'Lotus Biscoff Cheesecake', description: 'Creamy baked cheesecake with a caramel biscuit crumb.', price: 229, category: 'Desserts', tag: 'Must try', vegetarian: true, emoji: '🍰' },
]

function App() {
  const [menuItems, setMenuItems] = useState<MenuItem[]>(menu)
  const [menuCategories, setMenuCategories] = useState(categories)
  const [activeCategory, setActiveCategory] = useState('All')
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<Record<number, number>>({})
  const [cartOpen, setCartOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [tableNumber, setTableNumber] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [formError, setFormError] = useState('')
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false)
  const [trackingCredentials, setTrackingCredentials] = useState<TrackingCredentials | null>(() => {
    const saved = localStorage.getItem('restaurant-order-tracking')
    if (!saved) return null
    try { return JSON.parse(saved) as TrackingCredentials } catch { return null }
  })
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null)
  const [trackingOpen, setTrackingOpen] = useState(false)
  const [trackingLoading, setTrackingLoading] = useState(false)
  const [trackingError, setTrackingError] = useState('')

  useEffect(() => {
    const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'
    Promise.all([
      fetch(`${apiBase}/api/public/menu/categories`),
      fetch(`${apiBase}/api/public/menu/items`),
    ]).then(async ([categoryResponse, itemResponse]) => {
      if (!categoryResponse.ok || !itemResponse.ok) throw new Error('Menu API unavailable')
      const apiCategories = await categoryResponse.json() as { id: string; name: string }[]
      const apiItems = await itemResponse.json() as {
        id: string; categoryId: string; name: string; description: string | null; price: number
      }[]
      const categoryNames = new Map(apiCategories.map(category => [category.id, category.name]))
      const mappedItems = apiItems.map((item, index) => {
        const display = menu.find(sample => sample.backendId === item.id)
        return {
          id: display?.id ?? index + 1,
          backendId: item.id,
          name: item.name,
          description: item.description || '',
          price: Number(item.price),
          category: categoryNames.get(item.categoryId) || 'Other',
          tag: display?.tag,
          vegetarian: display?.vegetarian ?? false,
          emoji: display?.emoji || '🍽️',
        }
      })
      if (mappedItems.length > 0) {
        setMenuItems(mappedItems)
        setMenuCategories(['All', ...apiCategories.map(category => category.name)])
      }
    }).catch(() => {
      // Keep the bundled sample menu visible when the API is offline during local UI work.
    })
  }, [])


  const fetchTrackedOrder = async (credentials: TrackingCredentials, showLoading = false) => {
    if (showLoading) setTrackingLoading(true)
    try {
      const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'
      const response = await fetch(
        `${apiBase}/api/public/orders/${encodeURIComponent(credentials.orderNumber)}?accessToken=${encodeURIComponent(credentials.accessToken)}`,
      )
      const responseText = await response.text()
      let data: TrackedOrder & { detail?: string; message?: string } | null = null
      if (responseText.trim()) {
        try { data = JSON.parse(responseText) } catch { throw new Error('The tracking service returned an invalid response.') }
      }
      if (!response.ok || !data) throw new Error(data?.detail || data?.message || 'Unable to retrieve this order.')
      setTrackedOrder(data)
      setTrackingError('')
    } catch (error) {
      setTrackingError(error instanceof Error ? error.message : 'Unable to retrieve order status.')
    } finally {
      if (showLoading) setTrackingLoading(false)
    }
  }

  useEffect(() => {
    if (!trackingCredentials) return
    void fetchTrackedOrder(trackingCredentials, true)
    const interval = window.setInterval(() => {
      void fetchTrackedOrder(trackingCredentials)
    }, 15000)
    return () => window.clearInterval(interval)
  }, [trackingCredentials])

  const visibleItems = useMemo(() => menuItems.filter((item) => {
    const matchesCategory = activeCategory === 'All' || item.category === activeCategory
    const matchesSearch = `${item.name} ${item.description}`.toLowerCase().includes(search.toLowerCase())
    return matchesCategory && matchesSearch
  }), [menuItems, activeCategory, search])

  const cartItems = menuItems.filter((item) => cart[item.id])
  const itemCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0)
  const subtotal = cartItems.reduce((sum, item) => sum + item.price * cart[item.id], 0)

  const changeQuantity = (id: number, delta: number) => {
    setCart((current) => {
      const next = { ...current, [id]: Math.max(0, (current[id] ?? 0) + delta) }
      if (next[id] === 0) delete next[id]
      return next
    })
  }

  const continueToPayment = async () => {
    if (!tableNumber.trim() || !customerName.trim() || !/^\d{10}$/.test(phoneNumber.trim())) {
      setFormError('Enter your table number, name and a valid 10-digit phone number.')
      return
    }

    setFormError('')
    setCheckoutSubmitting(true)
    try {
      const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'
      const orderResponse = await fetch(`${apiBase}/api/public/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableNumber: tableNumber.trim(),
          customerName: customerName.trim(),
          phoneNumber: phoneNumber.trim(),
          items: cartItems.map((item) => ({ menuItemId: item.backendId, quantity: cart[item.id] })),
        }),
      })
      const orderText = await orderResponse.text()
      let order: { orderNumber?: string; accessToken?: string; detail?: string; message?: string } = {}
      if (orderText.trim()) {
        try {
          order = JSON.parse(orderText)
        } catch {
          throw new Error(`The server returned an invalid response (HTTP ${orderResponse.status}).`)
        }
      }
      if (!orderResponse.ok) {
        throw new Error(order.detail || order.message || `We could not submit your order (HTTP ${orderResponse.status}). Please try again.`)
      }

      if (order.orderNumber && order.accessToken) {
        const credentials = { orderNumber: order.orderNumber, accessToken: order.accessToken }
        localStorage.setItem('restaurant-order-tracking', JSON.stringify(credentials))
        setTrackingCredentials(credentials)
        setTrackingOpen(true)
      }
      window.alert(`Order placed successfully! Your order number is ${order.orderNumber || 'being confirmed'}. Keep your order number and tracking details safe.`)
      setCheckoutOpen(false)
      setCart({})
      setCartOpen(false)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to connect to the restaurant. Please try again.')
    } finally {
      setCheckoutSubmitting(false)
    }
  }
  return (
    <div className="storefront">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Olive and Ember home"><span className="brand-mark"><UtensilsCrossed size={19} /></span><span>olive <i>&</i> ember</span></a>
        <div className="customer-header-actions">
          {trackingCredentials && <button className="track-order-button" onClick={() => { setTrackingOpen(true); void fetchTrackedOrder(trackingCredentials, true) }}>Track order <ArrowRight size={14} /></button>}
          <div className="table-pill"><span className="live-dot" /> SCAN & ORDER</div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow"><Sparkles size={14} /> GOOD FOOD, GOOD MOOD</span>
            <h1>A little something<br /><em>delicious.</em></h1>
            <p>Made fresh, served with love. Take a look around and find your new favourite.</p>
            <div className="hero-meta"><span><Clock3 size={15} /> 20–30 min</span><span><Leaf size={15} /> Freshly prepared</span></div>
          </div>
          <div className="hero-art" role="img" aria-label="Illustration of a freshly prepared meal"><div className="plate"><span>🥑</span><span>🥬</span><span>🍅</span><span>🥕</span><span>🍋</span></div><div className="art-note">made fresh<br />for you ✳</div></div>
        </section>

        <section className="menu-section">
          <div className="section-heading"><div><span className="eyebrow">FROM OUR KITCHEN</span><h2>The menu<span>.</span></h2></div><div className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find something tasty" aria-label="Search menu" />{search && <button onClick={() => setSearch('')} aria-label="Clear search"><X size={15} /></button>}</div></div>
          <nav className="category-tabs" aria-label="Menu categories">{menuCategories.map((category) => <button key={category} className={activeCategory === category ? 'active' : ''} onClick={() => setActiveCategory(category)}>{category}</button>)}</nav>
          <div className="menu-grid">{visibleItems.map((item) => <article className="menu-card" key={item.id}><div className={`food-art food-${item.id}`}><span>{item.emoji}</span>{item.tag && <span className="food-tag">{item.tag}</span>}</div><div className="food-info"><div className="food-title-row"><h3>{item.name}</h3>{item.vegetarian && <span className="veg-mark" title="Vegetarian"><span /></span>}</div><p>{item.description}</p><div className="food-bottom"><strong>₹{item.price}</strong>{cart[item.id] ? <div className="quantity-control"><button onClick={() => changeQuantity(item.id, -1)} aria-label={`Remove one ${item.name}`}><Minus size={14} /></button><span>{cart[item.id]}</span><button onClick={() => changeQuantity(item.id, 1)} aria-label={`Add one ${item.name}`}><Plus size={14} /></button></div> : <button className="add-button" onClick={() => changeQuantity(item.id, 1)}><Plus size={15} /> Add</button>}</div></div></article>)}</div>
          {visibleItems.length === 0 && <div className="empty-state"><span>🔎</span><h3>No dishes found</h3><p>Try another search or choose a different category.</p></div>}
        </section>
      </main>

      <footer className="footer"><span>olive <i>&</i> ember</span><span>Thoughtfully made. Happily eaten.</span></footer>

      {itemCount > 0 && <button className="cart-fab" onClick={() => setCartOpen(true)}><span className="cart-count">{itemCount}</span><ShoppingBag size={19} /><span>View your order</span><strong>₹{subtotal}</strong><ArrowRight size={17} /></button>}

      {cartOpen && <div className="drawer-backdrop" onClick={() => setCartOpen(false)}><aside className="cart-drawer" onClick={(event) => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">YOUR SELECTION</span><h2>Your order<span>.</span></h2></div><button className="close-button" onClick={() => setCartOpen(false)} aria-label="Close cart"><X /></button></div>{cartItems.length ? <><div className="cart-lines">{cartItems.map((item) => <div className="cart-line" key={item.id}><span className="cart-emoji">{item.emoji}</span><div className="cart-line-info"><strong>{item.name}</strong><small>₹{item.price} each</small><div className="quantity-control"><button onClick={() => changeQuantity(item.id, -1)} aria-label={`Remove one ${item.name}`}><Minus size={13} /></button><span>{cart[item.id]}</span><button onClick={() => changeQuantity(item.id, 1)} aria-label={`Add one ${item.name}`}><Plus size={13} /></button></div></div><strong>₹{item.price * cart[item.id]}</strong></div>)}</div><div className="drawer-total"><div><span>Subtotal</span><strong>₹{subtotal}</strong></div><small>Taxes, if applicable, are calculated at checkout.</small><button className="checkout-button" onClick={() => { setCartOpen(false); setCheckoutOpen(true) }}>Continue to checkout <ArrowRight size={17} /></button></div></> : <div className="empty-state"><span>🛍️</span><h3>Your bag is empty</h3><p>Add a dish to get started.</p></div>}</aside></div>}

      {checkoutOpen && <div className="drawer-backdrop" onClick={() => setCheckoutOpen(false)}><section className="checkout-panel" onClick={(event) => event.stopPropagation()} aria-labelledby="checkout-title"><div className="drawer-head"><div><span className="eyebrow">ALMOST THERE</span><h2 id="checkout-title">Your details<span>.</span></h2></div><button className="close-button" onClick={() => setCheckoutOpen(false)} aria-label="Close checkout"><X /></button></div><p className="checkout-intro">Please tell us where to bring your order. These details are collected only when you check out.</p><form className="checkout-form" onSubmit={(event) => { event.preventDefault(); continueToPayment() }}><label>Table number<input required value={tableNumber} onChange={(event) => setTableNumber(event.target.value)} placeholder="e.g. 8" /></label><label>Customer name<input required value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Your name" /></label><label>Phone number<input required inputMode="numeric" autoComplete="tel" maxLength={10} pattern="[0-9]{10}" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit mobile number" /></label>{formError && <p className="form-error" role="alert">{formError}</p>}<div className="checkout-summary"><span>{itemCount} item(s)</span><strong>₹{subtotal}</strong></div><button className="checkout-button" type="submit" disabled={checkoutSubmitting}>{checkoutSubmitting ? "Submitting order..." : "Place order"} <ArrowRight size={17} /></button></form></section></div>}

      {trackingOpen && <div className="drawer-backdrop" onClick={() => setTrackingOpen(false)}>
        <section className="tracking-panel" onClick={(event) => event.stopPropagation()} aria-labelledby="tracking-title">
          <div className="drawer-head">
            <div><span className="eyebrow">YOUR ORDER, LIVE</span><h2 id="tracking-title">Order status<span>.</span></h2></div>
            <button className="close-button" onClick={() => setTrackingOpen(false)} aria-label="Close tracking"><X /></button>
          </div>
          {trackingLoading && !trackedOrder && <p className="tracking-message">Retrieving your order…</p>}
          {trackingError && <p className="form-error" role="alert">{trackingError}</p>}
          {trackedOrder && <>
            <div className="tracking-order-meta"><span>ORDER NUMBER</span><strong>{trackedOrder.orderNumber}</strong><span>TABLE {trackedOrder.tableNumber}</span></div>
            <div className={`tracking-current-status ${trackedOrder.status.toLowerCase().replaceAll('_', '-')}`}>
              <small>CURRENT STATUS</small><strong>{trackedOrder.status.replaceAll('_', ' ')}</strong>
              <span>Last updated {new Date(trackedOrder.updatedAt).toLocaleString()}</span>
            </div>
            <div className="tracking-timeline">
              {['PENDING_ACCEPTANCE', 'ACCEPTED', 'PREPARING', 'READY', 'COMPLETED'].map((status, index) => {
                const stages = ['PENDING_ACCEPTANCE', 'ACCEPTED', 'PREPARING', 'READY', 'COMPLETED']
                const currentIndex = stages.indexOf(trackedOrder.status)
                const isRejected = trackedOrder.status === 'REJECTED'
                const isDone = !isRejected && currentIndex >= index
                return <div className={`tracking-step ${isDone ? 'done' : ''} ${trackedOrder.status === status ? 'current' : ''}`} key={status}>
                  <span className="tracking-step-marker">{isDone ? '✓' : index + 1}</span>
                  <div><strong>{status.replaceAll('_', ' ')}</strong>{trackedOrder.status === status && <small>Current stage</small>}</div>
                </div>
              })}
              {trackedOrder.status === 'REJECTED' && <div className="tracking-rejected">This order was rejected by the restaurant. Please contact the staff for assistance.</div>}
            </div>
            <div className="tracking-items">
              <strong>Items ordered</strong>
              {trackedOrder.items.map((item, index) => <div key={index}><span>{item.quantity} × {item.itemName}</span></div>)}
              <div className="tracking-total"><span>Order total</span><strong>₹{Number(trackedOrder.totalAmount).toFixed(2)}</strong></div>
            </div>
            <p className="tracking-footnote">Status refreshes automatically every 15 seconds. Keep this browser's saved tracking details private.</p>
            <button className="checkout-button tracking-refresh" onClick={() => trackingCredentials && fetchTrackedOrder(trackingCredentials, true)} disabled={trackingLoading}>{trackingLoading ? 'Refreshing…' : 'Refresh status'} <RefreshCw size={15} /></button>
          </>}
        </section>
      </div>}
    </div>
  )
}

export default App
