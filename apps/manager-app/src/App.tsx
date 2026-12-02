import { useEffect, useState, type FormEvent } from 'react'
import { RefreshCw, UtensilsCrossed, LogOut, ClipboardList, Utensils } from 'lucide-react'
import { MenuManagement } from './MenuManagement'
import './App.css'

type OrderItem = { itemName: string; unitPrice: number; quantity: number; lineTotal: number }
type Order = {
  id: string; orderNumber: string; tableNumber: string; customerName: string
  customerPhone: string; status: string; totalAmount: number; createdAt: string; items: OrderItem[]
}
const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'
type OrderSection = 'PENDING_ACCEPTANCE' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'REJECTED' | 'COMPLETED'
const ORDER_SECTIONS: { id: OrderSection; label: string; statuses: string[] }[] = [
  { id: 'PENDING_ACCEPTANCE', label: 'Pending acceptance', statuses: ['PENDING_ACCEPTANCE'] },
  { id: 'ACCEPTED', label: 'Accepted', statuses: ['ACCEPTED'] },
  { id: 'PREPARING', label: 'Preparing', statuses: ['PREPARING'] },
  { id: 'READY', label: 'Ready', statuses: ['READY'] },
  { id: 'REJECTED', label: 'Rejected', statuses: ['REJECTED'] },
  { id: 'COMPLETED', label: 'Completed', statuses: ['COMPLETED'] },
]

function App() {
  const [username, setUsername] = useState('manager')
  const [password, setPassword] = useState('')
  const [authHeader, setAuthHeader] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(false)
  const [liveConnected, setLiveConnected] = useState(true)
  const [updatingOrderId, setUpdatingOrderId] = useState('')
  const [error, setError] = useState('')
  const [activeSection, setActiveSection] = useState<'orders' | 'menu'>('orders')
  const [activeOrderSection, setActiveOrderSection] = useState<OrderSection>('PENDING_ACCEPTANCE')
  const selectedOrderSection = ORDER_SECTIONS.find(section => section.id === activeOrderSection)!
  const sectionOrders = orders.filter(order => selectedOrderSection.statuses.includes(order.status))

  // Keep the Orders view in sync with newly placed orders and status changes.
  // Poll only while signed in and viewing Orders; prevent overlapping requests.
  useEffect(() => {
    if (!authHeader || activeSection !== 'orders') return

    let inFlight = false
    const refreshOrders = async () => {
      if (inFlight) return
      inFlight = true
      try {
        const response = await fetch(`${API_BASE}/api/manager/orders`, {
          headers: { Authorization: authHeader },
        })
        if (response.status === 401 || response.status === 403) {
          setAuthHeader('')
          setPassword('')
          setOrders([])
          setError('Your manager session is no longer valid. Please sign in again.')
          return
        }
        if (!response.ok) throw new Error('Could not refresh orders.')
        const latestOrders = await response.json() as Order[]
        setOrders(latestOrders)
        setLiveConnected(true)
      } catch {
        setLiveConnected(false)
      } finally {
        inFlight = false
      }
    }

    const intervalId = window.setInterval(refreshOrders, 5000)
    return () => window.clearInterval(intervalId)
  }, [authHeader, activeSection])

  const loadOrders = async (authorization: string) => {
    setLoading(true); setError('')
    try {
      const response = await fetch(`${API_BASE}/api/manager/orders`, { headers: { Authorization: authorization } })
      if (response.status === 401 || response.status === 403) throw new Error('Sign-in failed. Check your manager username and password.')
      if (!response.ok) throw new Error('Could not load orders. Please try again.')
      setOrders(await response.json() as Order[])
      setAuthHeader(authorization)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to the backend.')
      setAuthHeader('')
    } finally { setLoading(false) }
  }

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await loadOrders(`Basic ${btoa(`${username}:${password}`)}`)
  }

  const updateOrderStatus = async (order: Order, nextStatus: string) => {
    setUpdatingOrderId(order.id); setError('')
    try {
      const response = await fetch(`${API_BASE}/api/manager/orders/${order.id}/status`, {
        method: 'PATCH', headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      const responseText = await response.text()
      let result: { status?: string; detail?: string; message?: string } = {}
      if (responseText.trim()) {
        try { result = JSON.parse(responseText) }
        catch { throw new Error(`The server returned an invalid response (HTTP ${response.status}).`) }
      }
      if (!response.ok) throw new Error(result.detail || result.message || 'Could not update this order. Please refresh and try again.')
      setOrders(current => current.map(item => item.id === order.id ? { ...item, status: result.status || nextStatus } : item))
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to update the order.') }
    finally { setUpdatingOrderId('') }
  }

  const signOut = () => {
    setAuthHeader(''); setPassword(''); setOrders([]); setError(''); setActiveSection('orders')
  }

  if (!authHeader) {
    return (
      <main className="manager-login-shell">
        <form className="manager-login" onSubmit={signIn}>
          <div className="manager-brand"><span><UtensilsCrossed size={20} /></span> olive & ember <small>MANAGER</small></div>
          <p className="manager-eyebrow">RESTAURANT OPERATIONS</p><h1>Welcome back.</h1>
          <p className="login-copy">Sign in to manage your menu and customer orders.</p>
          <label>Username<input autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required /></label>
          {error && <p className="manager-error" role="alert">{error}</p>}
        <p className={`manager-live-status ${liveConnected ? 'connected' : 'reconnecting'}`} role="status">
          <span className="manager-live-dot" /> {liveConnected ? 'Live updates on · checking every 5 seconds' : 'Reconnecting to live order updates…'}
        </p>
          <button className="manager-primary" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button>
          <p className="login-hint">Local development default: manager / change-me-now. Set MANAGER_USERNAME and MANAGER_PASSWORD before deployment.</p>
        </form>
      </main>
    )
  }

  return (
    <main className="manager-shell">
      <header className="manager-topbar">
        <div className="manager-brand"><span><UtensilsCrossed size={20} /></span> olive & ember <small>MANAGER</small></div>
        <div className="manager-actions">
          {activeSection === 'orders' && <button className="manager-secondary" onClick={() => loadOrders(authHeader)} disabled={loading}><RefreshCw size={15} /> Refresh</button>}
          <button className="manager-logout" onClick={signOut}><LogOut size={16} /> Sign out</button>
        </div>
      </header>
      <nav className="manager-section-tabs" aria-label="Manager sections">
        <button className={activeSection === 'orders' ? 'active' : ''} onClick={() => setActiveSection('orders')}><ClipboardList size={15}/> Orders</button>
        <button className={activeSection === 'menu' ? 'active' : ''} onClick={() => setActiveSection('menu')}><Utensils size={15}/> Menu management</button>
      </nav>
      {activeSection === 'menu' ? <MenuManagement authHeader={authHeader}/> : <>
        <section className="orders-heading">
          <div><p className="manager-eyebrow">RESTAURANT OPERATIONS</p><h1>Orders<span>.</span></h1><p>Review new orders and move accepted orders through the kitchen.</p></div>
          <div className="orders-count"><ClipboardList size={18}/><strong>{orders.length}</strong><span>recent orders</span></div>
        </section>
        {error && <p className="manager-error" role="alert">{error}</p>}
        {loading && <p className="manager-loading">Loading orders…</p>}
        <nav className="order-status-tabs" aria-label="Order status sections">
          {ORDER_SECTIONS.map(section => {
            const count = orders.filter(order => section.statuses.includes(order.status)).length
            return <button key={section.id} className={activeOrderSection === section.id ? 'active' : ''} aria-pressed={activeOrderSection === section.id} onClick={() => setActiveOrderSection(section.id)}>
              <span>{section.label}</span><span className="order-tab-count">{count}</span>
            </button>
          })}
        </nav>
        {sectionOrders.length === 0 ? <section className="manager-empty order-section-empty"><ClipboardList size={30}/><h2>No {selectedOrderSection.label.toLowerCase()} orders</h2><p>Orders in this section will appear here.</p></section> : <section className="orders-list">
          {sectionOrders.map(order => (
            <article className="order-card" key={order.id}>
              <div className="order-card-head">
                <div><span className="order-number">{order.orderNumber}</span><span className="order-time">{new Date(order.createdAt).toLocaleString()}</span></div>
                <span className={`order-status ${order.status.toLowerCase().replaceAll('_', '-')}`}>{order.status.replaceAll('_', ' ')}</span>
              </div>
              <div className="order-customer-grid">
                <div><small>TABLE</small><strong>{order.tableNumber || '—'}</strong></div>
                <div><small>CUSTOMER</small><strong>{order.customerName || '—'}</strong></div>
                <div><small>PHONE</small><strong>{order.customerPhone || '—'}</strong></div>
              </div>
              <div className="order-items">{order.items.map((item, index) => <div className="order-item" key={`${order.id}-${index}`}><span>{item.quantity} × {item.itemName}</span><strong>₹{Number(item.lineTotal).toFixed(2)}</strong></div>)}</div>
              <div className="order-total"><span>Order total</span><strong>₹{Number(order.totalAmount).toFixed(2)}</strong></div>
              {order.status === 'PENDING_ACCEPTANCE' && <div className="order-actions">
                <button className="order-action order-action-danger" onClick={() => updateOrderStatus(order, 'REJECTED')} disabled={!!updatingOrderId}>{updatingOrderId === order.id ? 'Updating…' : 'Reject order'}</button>
                <button className="order-action order-action-primary" onClick={() => updateOrderStatus(order, 'ACCEPTED')} disabled={!!updatingOrderId}>{updatingOrderId === order.id ? 'Updating…' : 'Accept order'}</button>
              </div>}
              {order.status === 'ACCEPTED' && <div className="order-actions"><button className="order-action order-action-primary" onClick={() => updateOrderStatus(order, 'PREPARING')} disabled={!!updatingOrderId}>{updatingOrderId === order.id ? 'Updating…' : 'Start preparing'}</button></div>}
              {order.status === 'PREPARING' && <div className="order-actions"><button className="order-action order-action-primary" onClick={() => updateOrderStatus(order, 'READY')} disabled={!!updatingOrderId}>{updatingOrderId === order.id ? 'Updating…' : 'Mark as ready'}</button></div>}
              {order.status === 'READY' && <div className="order-actions"><button className="order-action order-action-primary" onClick={() => updateOrderStatus(order, 'COMPLETED')} disabled={!!updatingOrderId}>{updatingOrderId === order.id ? 'Updating…' : 'Complete order'}</button></div>}
            </article>
          ))}
        </section>}
        <p className="manager-footnote">Rejected and completed orders are retained in their respective sections. Status changes are validated by the backend.</p>
      </>}
    </main>
  )
}
export default App
