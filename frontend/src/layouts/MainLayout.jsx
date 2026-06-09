import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import styles from './MainLayout.module.css'

const NAV = [
  { to: '/',             label: 'לוח בקרה',     icon: '📊' },
  { to: '/knowledge',    label: 'מאגר ידע',      icon: '📁' },
  { to: '/insights',     label: 'תובנות AI',     icon: '💡' },
  { to: '/reports',      label: 'דוחות',         icon: '📄' },
]

export default function MainLayout({ children }) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  return (
    <div className={styles.layout}>
      <aside className={styles.sidebar}>
        <div className={styles.logo}>
          <span className={styles.logoMain}>BuzzMarket</span>
          <span className={styles.logoSub}>אקוסיסטם חינוכי</span>
        </div>
        <nav className={styles.nav}>
          {NAV.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `${styles.navItem} ${isActive ? styles.navActive : ''}`
              }
            >
              <span className={styles.navIcon}>{icon}</span>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className={styles.userSection}>
          <span className={styles.userEmail}>{user?.email}</span>
          <button className="btn btn-ghost btn-sm" onClick={handleSignOut}>יציאה</button>
        </div>
      </aside>
      <main className={styles.main}>{children}</main>
    </div>
  )
}
