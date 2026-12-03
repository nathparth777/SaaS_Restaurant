import { useEffect, useState, type FormEvent } from 'react'
import {
  Activity, CalendarDays, CheckCircle2, ClipboardList, IndianRupee,
  LogOut, RefreshCw, ShieldCheck, TrendingUp, Users,
} from 'lucide-react'

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'
type Period = 'DAY' | 'WEEK' | 'MONTH'
type OrderItem = { itemName: string; unitPrice: number; quantity: number; lineTotal: number }
type Order = {
  id: string
  orderNumber: string
  tableNumber: string
  customerName: string
  customerPhone: string
  status: string
  totalAmount: number
  createdAt: string
  updatedAt: string
  items: OrderItem[]
}
type DashboardData = {
  period: Period
  revenue: number
  allTimeRevenue: number
  completedOrderCount: number
  statusCounts: Record<string, number>
  activeOrders: Order[]
  completedOrders: Order[]
}

const STATUS_GROUPS = [
  { id: 'PENDING_ACCEPTANCE', label: 'Pending acceptance' },
  { id: 'ACCEPTED', label: 'Accepted' },
  { id: 'PREPARING', label: 'Preparing' },
  { id: 'READY', label: 'Ready' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
]
const money = (value: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2,
}).format(Number(value || 0))
const dateTime = (value: string) => new Date(value).toLocaleString('en-IN', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
})

function App() {
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [authHeader, setAuthHeader] = useState('')
  const [period, setPeriod] = useState<Period>('DAY')
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [connected, setConnected] = useState(true)

  const loadDashboard = async (authorization: string, selectedPeriod: Period) => {
    const response = await fetch(`${API_BASE}/api/admin/dashboard?period=${selectedPeriod}`, {
      headers: { Authorization: authorization },
    })
    if (response.status === 401 || response.status === 403) {
      throw new Error('Admin sign-in failed or your session has expired.')
    }
    if (!response.ok) throw new Error('Unable to load admin dashboard data.')
    return await response.json() as DashboardData
  }

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    const authorization = `Basic ${btoa(`${username}:${password}`)}`
    try {
      const data = await loadDashboard(authorization, period)
      setDashboard(data)
      setAuthHeader(authorization)
      setConnected(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to the backend.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!authHeader) return
    let inFlight = false
    let active = true
    const refresh = async () => {
      if (inFlight || !active) return
      inFlight = true
      try {
        const data = await loadDashboard(authHeader, period)
        if (active) {
          setDashboard(data)
          setConnected(true)
          setError('')
        }
      } catch (err) {
        if (active) {
          setConnected(false)
          const message = err instanceof Error ? err.message : 'Unable to refresh dashboard.'
          if (message.includes('sign-in failed')) {
            setAuthHeader('')
            setDashboard(null)
            setPassword('')
            setError(message)
          }
        }
      } finally {
        inFlight = false
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 5000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [authHeader, period])

  const signOut = () => {
    setAuthHeader('')
    setPassword('')
    setDashboard(null)
    setError('')
  }

  if (!authHeader) {
    return (
      <main className="admin-login-page">
        <form className="admin-login-card" onSubmit={signIn}>
          <div className="admin-mark"><ShieldCheck size={25} /></div>
          <p className="admin-kicker">RESTAURANT CONTROL CENTRE</p>
          <h1>Admin sign in</h1>
          <p className="admin-muted">Access live operations, completed orders and revenue reports.</p>
          <label>Admin username
            <input value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" required />
          </label>
          <label>Password
            <input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required />
          </label>
          {error && <p className="admin-error" role="alert">{error}</p>}
          <button className="admin-primary" disabled={loading}>{loading ? 'Signing in…' : 'Sign in to dashboard'}</button>
          <p className="admin-login-note">Admin access is separate from manager access. Configure ADMIN_USERNAME and ADMIN_PASSWORD on the backend.</p>
        </form>
      </main>
    )
  }

  const data = dashboard
  const activeCount = data?.activeOrders.length ?? 0

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div className="admin-brand"><span><ShieldCheck size={21} /></span><div><strong>Restaurant Admin</strong><small>OPERATIONS OVERVIEW</small></div></div>
        <div className="admin-header-actions">
          <span className={connected ? 'connection-pill' : 'connection-pill offline'}><i />{connected ? 'Live · 5 sec refresh' : 'Reconnecting'}</span>
          <button className="admin-icon-button" onClick={() => void loadDashboard(authHeader, period).then(setDashboard).catch(err => setError(err.message))} title="Refresh dashboard"><RefreshCw size={16} /></button>
          <button className="admin-signout" onClick={signOut}><LogOut size={16} /> Sign out</button>
        </div>
      </header>

      <section className="admin-welcome">
        <div><p className="admin-kicker">LIVE RESTAURANT PERFORMANCE</p><h1>Dashboard<span>.</span></h1><p className="admin-muted">Monitor every order and track completed sales.</p></div>
        <div className="admin-updated"><Activity size={15} /> Auto-refreshing every 5 seconds</div>
      </section>
      {error && <p className="admin-error" role="alert">{error}</p>}

      <section className="admin-kpi-grid">
        <article className="admin-kpi revenue-kpi"><div className="kpi-icon"><IndianRupee size={18} /></div><span>Completed revenue · {period.toLowerCase()}</span><strong>{money(data?.revenue ?? 0)}</strong><small>Completed orders only</small></article>
        <article className="admin-kpi"><div className="kpi-icon"><TrendingUp size={18} /></div><span>Lifetime revenue</span><strong>{money(data?.allTimeRevenue ?? 0)}</strong><small>All completed orders</small></article>
        <article className="admin-kpi"><div className="kpi-icon"><CheckCircle2 size={18} /></div><span>Completed orders · {period.toLowerCase()}</span><strong>{data?.completedOrderCount ?? 0}</strong><small>For selected period</small></article>
        <article className="admin-kpi"><div className="kpi-icon"><Activity size={18} /></div><span>Active orders right now</span><strong>{activeCount}</strong><small>Pending through ready</small></article>
        <article className="admin-kpi"><div className="kpi-icon"><Users size={18} /></div><span>All orders recorded</span><strong>{Object.values(data?.statusCounts ?? {}).reduce((sum, count) => sum + count, 0)}</strong><small>Across every status</small></article>
      </section>

      <section className="admin-panel">
        <div className="admin-panel-heading"><div><p className="admin-kicker">CURRENT OPERATIONS</p><h2>Orders by status</h2></div><span className="panel-live"><i /> Live counts</span></div>
        <div className="status-count-grid">
          {STATUS_GROUPS.map(status => <div className="status-count-card" key={status.id}>
            <span>{status.label}</span><strong>{data?.statusCounts?.[status.id] ?? 0}</strong>
          </div>)}
        </div>
        <div className="admin-panel-heading active-orders-heading"><div><h2>Live order details</h2><p className="admin-muted">Orders not yet completed, rejected or cancelled.</p></div></div>
        {(['PENDING_ACCEPTANCE', 'ACCEPTED', 'PREPARING', 'READY'] as const).map(statusId => {
          const group = STATUS_GROUPS.find(status => status.id === statusId)!
          const groupOrders = data?.activeOrders.filter(order => order.status === statusId) ?? []
          return <section className="admin-live-group" key={statusId}>
            <div className="admin-live-group-title"><h3>{group.label}</h3><span>{groupOrders.length}</span></div>
            {groupOrders.length === 0 ? <p className="admin-live-group-empty">No {group.label.toLowerCase()} orders.</p> : <div className="admin-live-orders">
              {groupOrders.map(order => <article className="admin-order-card" key={order.id}>
                <div className="admin-order-top"><div><strong>{order.orderNumber}</strong><small>{dateTime(order.createdAt)}</small></div><span className={`admin-status ${order.status.toLowerCase().replaceAll('_', '-')}`}>{order.status.replaceAll('_', ' ')}</span></div>
                <div className="admin-order-meta"><span><b>Table</b>{order.tableNumber || '—'}</span><span><b>Customer</b>{order.customerName || '—'}</span><span><b>Phone</b>{order.customerPhone || '—'}</span></div>
                <div className="admin-order-items">{order.items.map((item, index) => <div key={`${order.id}-${index}`}><span>{item.quantity} × {item.itemName}</span><strong>{money(item.lineTotal)}</strong></div>)}</div>
                <div className="admin-order-total"><span>Order total</span><strong>{money(order.totalAmount)}</strong></div>
              </article>)}
            </div>}
          </section>
        })}
      </section>

      <section className="admin-panel completed-panel">
        <div className="admin-panel-heading completed-heading">
          <div><p className="admin-kicker">SALES HISTORY</p><h2>Completed orders</h2><p className="admin-muted">Review orders completed during the selected period.</p></div>
          <div className="period-switch" role="group" aria-label="Completed order period">
            {(['DAY', 'WEEK', 'MONTH'] as Period[]).map(value => <button key={value} className={period === value ? 'selected' : ''} onClick={() => setPeriod(value)}><CalendarDays size={14} />{value[0] + value.slice(1).toLowerCase()}</button>)}
          </div>
        </div>
        <div className="completed-summary"><div><TrendingUp size={17} /><span>Revenue</span><strong>{money(data?.revenue ?? 0)}</strong></div><div><ClipboardList size={17} /><span>Completed orders</span><strong>{data?.completedOrderCount ?? 0}</strong></div></div>
        {!data?.completedOrders.length ? <div className="admin-empty">No completed orders for this {period.toLowerCase()}.</div> : <div className="completed-order-list">
          {data.completedOrders.map(order => <article className="completed-order-row" key={order.id}>
            <div className="completed-order-main"><strong>{order.orderNumber}</strong><span>{order.customerName || 'Customer'} · Table {order.tableNumber || '—'}</span><small>Completed {dateTime(order.updatedAt)}</small></div>
            <div className="completed-order-items">{order.items.map((item, index) => <span key={`${order.id}-${index}`}>{item.quantity} × {item.itemName}</span>)}</div>
            <strong className="completed-order-amount">{money(order.totalAmount)}</strong>
          </article>)}
        </div>}
      </section>
      <footer className="admin-footer">Revenue is calculated from completed orders using the order total. Online payment collection is not enabled in this MVP.</footer>
    </main>
  )
}

export default App
