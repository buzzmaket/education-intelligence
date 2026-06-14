import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { useState, useEffect, useRef } from 'react'
import api from '../lib/api'
import styles from './MainLayout.module.css'

const NAV = [
  { to: '/',          label: 'לוח בקרה',  icon: '📊' },
  { to: '/tasks',     label: 'משימות',    icon: '✅' },
  { to: '/knowledge', label: 'מאגר ידע',  icon: '📁' },
  { to: '/insights',  label: 'תובנות AI', icon: '💡' },
  { to: '/reports',   label: 'דוחות',     icon: '📄' },
]

const STATUS_ICONS = { pending: '⬜', in_progress: '🔵', done: '✅', blocked: '🔴' }
const PHASE_NAMES = { 1: 'אבחון', 2: 'סקר', 3: 'ניתוח', 4: 'המלצות' }
const MU_TYPE = { city: 'עיר', local_council: 'מועצה מקומית', regional_council: 'מועצה אזורית', other: 'רשות' }

// ── New Project Modal ──────────────────────────────────────────────
function NewProjectModal({ onClose, onCreate }) {
  const [form, setForm] = useState({ name: '', municipality: '', municipality_type: 'city' })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const handleCreate = async () => {
    if (!form.name.trim() || !form.municipality.trim()) {
      setErr('שם ורשות הם שדות חובה')
      return
    }
    setSaving(true)
    try {
      await onCreate(form)
      onClose()
    } catch (e) {
      setErr('שגיאה ביצירת הפרויקט')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modal} onClick={e => e.stopPropagation()}>
        <h3 className={styles.modalTitle}>פרויקט חדש</h3>
        <p className={styles.modalSub}>ניתן להוסיף פרטי פרופיל מלאים לאחר היצירה מלוח הבקרה</p>

        <label className={styles.fieldLabel}>שם הפרויקט *</label>
        <input
          className={styles.fieldInput}
          placeholder="לדוגמה: פרויקט שוהם 2025"
          value={form.name}
          onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
          autoFocus
        />

        <label className={styles.fieldLabel}>שם הרשות *</label>
        <input
          className={styles.fieldInput}
          placeholder="לדוגמה: שוהם"
          value={form.municipality}
          onChange={e => setForm(p => ({ ...p, municipality: e.target.value }))}
        />

        <label className={styles.fieldLabel}>סוג רשות</label>
        <select className={styles.fieldInput} value={form.municipality_type} onChange={e => setForm(p => ({ ...p, municipality_type: e.target.value }))}>
          <option value="city">עיר</option>
          <option value="local_council">מועצה מקומית</option>
          <option value="regional_council">מועצה אזורית</option>
          <option value="other">אחר</option>
        </select>

        {err && <p className={styles.fieldError}>{err}</p>}

        <div className={styles.modalActions}>
          <button className="btn btn-outline" onClick={onClose}>ביטול</button>
          <button className="btn btn-primary" onClick={handleCreate} disabled={saving}>
            {saving ? 'יוצר...' : 'צור פרויקט'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main Layout ────────────────────────────────────────────────────
export default function MainLayout({ children }) {
  const { user, signOut } = useAuth()
  const { projects, currentId, currentProject, switchProject, createProject } = useProject()
  const navigate = useNavigate()

  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [searching, setSearching] = useState(false)
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [showNewProject, setShowNewProject] = useState(false)

  const searchRef = useRef(null)
  const switcherRef = useRef(null)
  const timerRef = useRef(null)

  // ── Search ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!query.trim() || query.length < 2 || !currentId) {
      setResults(null)
      return
    }
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await api.get('/search/', { params: { project_id: currentId, q: query } })
        setResults(res.data)
      } catch { setResults(null) }
      finally { setSearching(false) }
    }, 350)
  }, [query, currentId])

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setResults(null); setQuery('')
      }
      if (switcherRef.current && !switcherRef.current.contains(e.target)) {
        setSwitcherOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  const handleSwitch = (id) => {
    switchProject(id)
    setSwitcherOpen(false)
    navigate('/')
  }

  const handleCreateProject = async (data) => {
    await createProject(data)
    navigate('/')
  }

  const total = results ? (results.tasks?.length + results.documents?.length + results.insights?.length) : 0

  return (
    <div className={styles.layout}>
      <aside className={styles.sidebar}>
        {/* Logo */}
        <div className={styles.logo}>
          <span className={styles.logoMain}>BuzzMarket</span>
          <span className={styles.logoSub}>אקוסיסטם חינוכי</span>
        </div>

        {/* Project Switcher */}
        <div className={styles.switcherWrapper} ref={switcherRef}>
          <button
            className={styles.switcherBtn}
            onClick={() => setSwitcherOpen(o => !o)}
            title="החלף פרויקט"
          >
            <div className={styles.switcherCurrent}>
              <span className={styles.switcherMunicipality}>
                {currentProject?.municipality || '—'}
              </span>
              <span className={styles.switcherType}>
                {MU_TYPE[currentProject?.municipality_type] || 'פרויקט'}
              </span>
            </div>
            <span className={styles.switcherChevron}>{switcherOpen ? '▲' : '▼'}</span>
          </button>

          {switcherOpen && (
            <div className={styles.switcherDropdown}>
              {projects.map(p => (
                <button
                  key={p.id}
                  className={`${styles.switcherItem} ${p.id === currentId ? styles.switcherItemActive : ''}`}
                  onClick={() => handleSwitch(p.id)}
                >
                  <span className={styles.switcherItemDot} />
                  <div>
                    <div className={styles.switcherItemMuni}>{p.municipality}</div>
                    <div className={styles.switcherItemName}>{p.name}</div>
                  </div>
                  {p.id === currentId && <span className={styles.switcherCheck}>✓</span>}
                </button>
              ))}
              <div className={styles.switcherDivider} />
              <button
                className={styles.switcherNewBtn}
                onClick={() => { setSwitcherOpen(false); setShowNewProject(true) }}
              >
                + פרויקט חדש
              </button>
            </div>
          )}
        </div>

        {/* Nav */}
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

        {/* User */}
        <div className={styles.userSection}>
          <span className={styles.userEmail}>{user?.email}</span>
          <button className="btn btn-ghost btn-sm" onClick={handleSignOut}>יציאה</button>
        </div>
      </aside>

      {/* Main area */}
      <div className={styles.mainWrapper}>
        {/* Search topbar */}
        <header className={styles.topbar}>
          <div className={styles.searchBox} ref={searchRef}>
            <span className={styles.searchIcon}>🔍</span>
            <input
              className={styles.searchInput}
              type="text"
              placeholder={`חיפוש ב${currentProject?.municipality || 'פרויקט'}...`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {searching && <div className={styles.searchSpinner} />}
            {results && (
              <div className={styles.searchDropdown}>
                {total === 0 && <div className={styles.searchEmpty}>לא נמצאו תוצאות</div>}

                {results.tasks?.length > 0 && (
                  <div className={styles.searchGroup}>
                    <div className={styles.searchGroupLabel}>משימות</div>
                    {results.tasks.map(t => (
                      <button key={t.id} className={styles.searchResult} onClick={() => {
                        navigate(`/tasks?task=${t.id}`)
                        setResults(null); setQuery('')
                      }}>
                        <span>{STATUS_ICONS[t.status] || '⬜'}</span>
                        <span className={styles.searchResultTitle}>{t.title}</span>
                        {t.phase && <span className={styles.searchResultMeta}>{PHASE_NAMES[t.phase]}</span>}
                      </button>
                    ))}
                  </div>
                )}

                {results.documents?.length > 0 && (
                  <div className={styles.searchGroup}>
                    <div className={styles.searchGroupLabel}>מסמכים</div>
                    {results.documents.map(d => (
                      <button key={d.id} className={styles.searchResult} onClick={() => {
                        navigate('/knowledge')
                        setResults(null); setQuery('')
                      }}>
                        <span>📄</span>
                        <span className={styles.searchResultTitle}>{d.title}</span>
                        <span className={styles.searchResultMeta}>{d.source_type}</span>
                      </button>
                    ))}
                  </div>
                )}

                {results.insights?.length > 0 && (
                  <div className={styles.searchGroup}>
                    <div className={styles.searchGroupLabel}>תובנות AI</div>
                    {results.insights.map(i => (
                      <button key={i.id} className={styles.searchResult} onClick={() => {
                        navigate('/insights')
                        setResults(null); setQuery('')
                      }}>
                        <span>💡</span>
                        <span className={styles.searchResultTitle}>{i.question}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className={styles.main}>{children}</main>
      </div>

      {showNewProject && (
        <NewProjectModal
          onClose={() => setShowNewProject(false)}
          onCreate={handleCreateProject}
        />
      )}
    </div>
  )
}
