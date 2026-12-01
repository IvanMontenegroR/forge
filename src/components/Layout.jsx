import { Link, NavLink, Outlet } from 'react-router-dom'
import { Home, LineChart, Sparkles, Flame, User, Plus } from 'lucide-react'
import { useNutritionStreak } from '../data/hooks'

const NAV_LEFT = [
  { to: '/', label: 'Hoy', icon: Home, end: true },
  { to: '/progress', label: 'Progreso', icon: LineChart },
]
const NAV_RIGHT = [
  { to: '/coach', label: 'Coach', icon: Sparkles },
  { to: '/profile', label: 'Perfil', icon: User },
]

function NavItem({ to, label, icon: Icon, end }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => (isActive ? 'active' : '')}>
      <Icon size={21} />
      <span>{label}</span>
    </NavLink>
  )
}

export default function Layout() {
  const nut = useNutritionStreak()

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="logo"><Flame size={16} strokeWidth={2.4} /></span>
          <span>Forge</span>
        </Link>
        <Link to="/rachas" className="streak-chip" aria-label={`Racha de nutrición: ${nut.current} días`}>
          <Flame size={15} color={nut.current > 0 ? 'var(--accent)' : 'var(--text-faint)'} />
          {nut.current} <small>{nut.current === 1 ? 'día' : 'días'}</small>
        </Link>
      </header>

      <main>
        <Outlet />
      </main>

      <nav className="bottom-nav" aria-label="Navegación principal">
        {NAV_LEFT.map((n) => <NavItem key={n.to} {...n} />)}
        <NavLink to="/nutrition" className="fab" aria-label="Registrar comida">
          <Plus size={26} strokeWidth={2.4} />
        </NavLink>
        {NAV_RIGHT.map((n) => <NavItem key={n.to} {...n} />)}
      </nav>
    </div>
  )
}
