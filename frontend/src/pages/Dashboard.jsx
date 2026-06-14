import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { projectsApi, tasksApi } from '../lib/api'
import { useProject } from '../contexts/ProjectContext'
import styles from './Dashboard.module.css'

const PHASES = [
  { num: 1, label: 'אבחון ומיפוי' },
  { num: 2, label: 'סקר' },
  { num: 3, label: 'דוח מתכלל' },
  { num: 4, label: 'יעוץ שיווקי' },
]

const MU_TYPE_LABELS = {
  city: 'עיר',
  local_council: 'מועצה מקומית',
  regional_council: 'מועצה אזורית',
  other: 'רשות מקומית',
}

const STATUS_BADGE = { pending: 'badge-gray', in_progress: 'badge-blue', done: 'badge-green', blocked: 'badge-red' }
const STATUS_LABEL = { pending: 'ממתין', in_progress: 'בתהליך', done: 'הושלם', blocked: 'חסום' }

// ── Edit Profile Modal ─────────────────────────────────────────────
function EditProfileModal({ project, onSave, onClose }) {
  const [form, setForm] = useState({
    municipality: project.municipality || '',
    municipality_type: project.municipality_type || 'city',
    mayor_name: project.mayor_name || '',
    education_director: project.education_director || '',
    education_director_phone: project.education_director_phone || '',
    education_director_email: project.education_director_email || '',
    population: project.population || '',
    education_budget: project.education_budget || '',
    website_url: project.website_url || '',
    notes: project.notes || '',
  })
  const [saving, setSaving] = useState(false)

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const handleSave = async () => {
    setSaving(true)
    try {
      const payload = {
        ...form,
        population: form.population ? parseInt(form.population) : null,
        education_budget: form.education_budget ? parseInt(form.education_budget) : null,
      }
      await projectsApi.update(PROJECT_ID, payload)
      onSave(payload)
    } finally { setSaving(false) }
  }

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modal} onClick={e => e.stopPropagation()}>
        <h3 className={styles.modalTitle}>פרופיל רשות מקומית</h3>

        <div className={styles.fieldRow}>
          <div>
            <label className={styles.fieldLabel}>שם הרשות</label>
            <input className={styles.fieldInput} value={form.municipality} onChange={e => set('municipality', e.target.value)} />
          </div>
          <div>
            <label className={styles.fieldLabel}>סוג רשות</label>
            <select className={styles.fieldInput} value={form.municipality_type} onChange={e => set('municipality_type', e.target.value)}>
              <option value="city">עיר</option>
              <option value="local_council">מועצה מקומית</option>
              <option value="regional_council">מועצה אזורית</option>
              <option value="other">אחר</option>
            </select>
          </div>
        </div>

        <label className={styles.fieldLabel}>ראש הרשות</label>
        <input className={styles.fieldInput} value={form.mayor_name} onChange={e => set('mayor_name', e.target.value)} placeholder="שם מלא" />

        <label className={styles.fieldLabel}>מנהל/ת אגף חינוך</label>
        <input className={styles.fieldInput} value={form.education_director} onChange={e => set('education_director', e.target.value)} placeholder="שם מלא" />

        <div className={styles.fieldRow}>
          <div>
            <label className={styles.fieldLabel}>טלפון אגף חינוך</label>
            <input className={styles.fieldInput} value={form.education_director_phone} onChange={e => set('education_director_phone', e.target.value)} placeholder="03-XXXXXXX" />
          </div>
          <div>
            <label className={styles.fieldLabel}>מייל אגף חינוך</label>
            <input className={styles.fieldInput} value={form.education_director_email} onChange={e => set('education_director_email', e.target.value)} placeholder="name@municipality.gov.il" />
          </div>
        </div>

        <div className={styles.fieldRow}>
          <div>
            <label className={styles.fieldLabel}>אוכלוסייה (ערך מספרי)</label>
            <input type="number" className={styles.fieldInput} value={form.population} onChange={e => set('population', e.target.value)} placeholder="25000" />
          </div>
          <div>
            <label className={styles.fieldLabel}>תקציב חינוך ₪</label>
            <input type="number" className={styles.fieldInput} value={form.education_budget} onChange={e => set('education_budget', e.target.value)} placeholder="50000000" />
          </div>
        </div>

        <label className={styles.fieldLabel}>אתר רשמי</label>
        <input className={styles.fieldInput} value={form.website_url} onChange={e => set('website_url', e.target.value)} placeholder="https://..." />

        <label className={styles.fieldLabel}>הערות / הקשר נוסף</label>
        <textarea className={styles.fieldTextarea} rows={3} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="מידע רלוונטי נוסף שיועבר ל-AI..." />

        <div className={styles.modalActions}>
          <button className="btn btn-outline" onClick={onClose}>ביטול</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'שומר...' : 'שמור'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main Dashboard ─────────────────────────────────────────────────
export default function Dashboard() {
  const navigate = useNavigate()
  const { currentId: PROJECT_ID, patchProjectInList } = useProject()
  const [project, setProject] = useState(null)
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [showEdit, setShowEdit] = useState(false)

  useEffect(() => {
    if (!PROJECT_ID) return
    setLoading(true)
    Promise.all([
      projectsApi.get(PROJECT_ID),
      tasksApi.list(PROJECT_ID),
    ]).then(([pRes, tRes]) => {
      setProject(pRes.data)
      setTasks(tRes.data || [])
    }).finally(() => setLoading(false))
  }, [PROJECT_ID])

  const handleProfileSave = (changes) => {
    setProject(prev => ({ ...prev, ...changes }))
    patchProjectInList(PROJECT_ID, changes)
    setShowEdit(false)
  }

  const kpis = project?.municipality_kpis?.[0]
  const openTasks = tasks.filter(t => t.status !== 'done')
  const doneTasks = tasks.filter(t => t.status === 'done')

  if (loading) return <div className={styles.loading}><div className="spinner" /></div>

  return (
    <div>
      {/* Header */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{project?.municipality}</h1>
          <p className={styles.sub}>
            {MU_TYPE_LABELS[project?.municipality_type] || 'רשות מקומית'} ·
            שלב {project?.current_phase} מתוך 4 – {PHASES[(project?.current_phase || 1) - 1]?.label}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="badge badge-blue">{project?.status === 'active' ? 'פעיל' : project?.status}</span>
          <button className="btn btn-outline btn-sm" onClick={() => setShowEdit(true)}>✏️ ערוך פרופיל</button>
        </div>
      </div>

      {/* Municipality profile card */}
      <div className={`card ${styles.profileCard}`}>
        <div className={styles.profileHeader}>
          <h2 className={styles.sectionTitle}>פרופיל רשות</h2>
          {(!project?.mayor_name && !project?.education_director) && (
            <button className={styles.setupBtn} onClick={() => setShowEdit(true)}>
              + מלא פרטי הרשות
            </button>
          )}
        </div>
        <div className={styles.profileGrid}>
          <ProfileField icon="👤" label="ראש הרשות" value={project?.mayor_name} />
          <ProfileField icon="🎓" label="מנהל/ת אגף חינוך" value={project?.education_director} />
          <ProfileField icon="📞" label="טלפון אגף" value={project?.education_director_phone} />
          <ProfileField icon="✉️" label="מייל אגף" value={project?.education_director_email} />
          <ProfileField icon="👥" label="אוכלוסייה" value={project?.population ? project.population.toLocaleString('he-IL') : null} />
          <ProfileField icon="💰" label="תקציב חינוך" value={project?.education_budget ? `₪${(project.education_budget / 1_000_000).toFixed(1)}M` : null} />
          {project?.website_url && (
            <div className={styles.profileField}>
              <span className={styles.profileFieldIcon}>🌐</span>
              <div>
                <div className={styles.profileFieldLabel}>אתר רשמי</div>
                <a href={project.website_url} target="_blank" rel="noreferrer" className={styles.profileFieldLink}>
                  {project.website_url}
                </a>
              </div>
            </div>
          )}
          {project?.notes && (
            <div className={`${styles.profileField} ${styles.profileFieldFull}`}>
              <span className={styles.profileFieldIcon}>📝</span>
              <div>
                <div className={styles.profileFieldLabel}>הערות</div>
                <div className={styles.profileFieldValue}>{project.notes}</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Phase timeline */}
      <div className={`card ${styles.timeline}`}>
        <h2 className={styles.sectionTitle}>ציר זמן פרויקט</h2>
        <div className={styles.phases}>
          {PHASES.map(ph => (
            <div key={ph.num} className={`${styles.phase} ${ph.num <= (project?.current_phase || 1) ? styles.phaseActive : ''} ${ph.num === project?.current_phase ? styles.phaseCurrent : ''}`}>
              <div className={styles.phaseNum}>{ph.num}</div>
              <div className={styles.phaseLabel}>{ph.label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.twoCol}>
        {/* Task summary */}
        <div className="card">
          <div className={styles.cardHeaderRow}>
            <h2 className={styles.sectionTitle}>משימות</h2>
            <button className="btn btn-outline btn-sm" onClick={() => navigate('/tasks')}>כל המשימות ←</button>
          </div>
          <div className={styles.statRow}>
            <StatBox label="פתוחות" value={openTasks.length} color="#3b82f6" />
            <StatBox label="הושלמו" value={doneTasks.length} color="#22c55e" />
            <StatBox label="סה״כ" value={tasks.length} color="var(--primary)" />
          </div>
          <div className={styles.taskMiniList}>
            {openTasks.slice(0, 5).map(t => (
              <div key={t.id} className={styles.taskRow} onClick={() => navigate(`/tasks?task=${t.id}`)} style={{ cursor: 'pointer' }}>
                <span className={`badge ${STATUS_BADGE[t.status] || 'badge-gray'}`}>{STATUS_LABEL[t.status] || t.status}</span>
                <span className={styles.taskTitle}>{t.title}</span>
                {t.team_members?.name && <span className={styles.taskAssignee}>{t.team_members.name}</span>}
              </div>
            ))}
            {openTasks.length === 0 && <p className={styles.emptyNote}>כל המשימות הושלמו 🎉</p>}
          </div>
        </div>

        {/* KPI grid */}
        {kpis ? (
          <div className="card">
            <h2 className={styles.sectionTitle}>מדדי מפתח – {project?.municipality}</h2>
            <div className={styles.kpiGrid}>
              <KpiTile label="מדד טיפוח" value={kpis.tipuach_index ?? '—'} unit="/10" />
              <KpiTile label="זכאות לבגרות" value={kpis.bagrut_rate ?? '—'} unit="%" />
              <KpiTile label="בגרות מצטיינת" value={kpis.bagrut_excellence_rate ?? '—'} unit="%" />
              <KpiTile label="זכאות טכנולוגית" value={kpis.tech_bagrut_rate ?? '—'} unit="%" />
              <KpiTile label="שיעור נשירה" value={kpis.dropout_rate ?? '—'} unit="%" warn />
              <KpiTile label="השתתפות תנועות" value={kpis.youth_movement_participation ?? '—'} unit="%" />
              <KpiTile label="Well-being" value={kpis.wellbeing_score ?? '—'} unit="/100" />
              <KpiTile label="תקציב לתלמיד" value={kpis.budget_per_student ?? '—'} unit="₪" />
            </div>
          </div>
        ) : (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: 'var(--text-muted)' }}>
            <div style={{ fontSize: 36 }}>📊</div>
            <p>טרם הוזנו נתוני KPI לרשות</p>
          </div>
        )}
      </div>

      {showEdit && (
        <EditProfileModal
          project={project}
          onSave={handleProfileSave}
          onClose={() => setShowEdit(false)}
        />
      )}
    </div>
  )
}

function ProfileField({ icon, label, value }) {
  if (!value) return (
    <div className={`${styles.profileField} ${styles.profileFieldEmpty}`}>
      <span className={styles.profileFieldIcon}>{icon}</span>
      <div>
        <div className={styles.profileFieldLabel}>{label}</div>
        <div className={styles.profileFieldEmpty}>לא הוזן</div>
      </div>
    </div>
  )
  return (
    <div className={styles.profileField}>
      <span className={styles.profileFieldIcon}>{icon}</span>
      <div>
        <div className={styles.profileFieldLabel}>{label}</div>
        <div className={styles.profileFieldValue}>{value}</div>
      </div>
    </div>
  )
}

function KpiTile({ label, value, unit, warn }) {
  return (
    <div className={`${styles.kpiTile} ${warn ? styles.kpiWarn : ''}`}>
      <div className={styles.kpiValue}>{value}<span className={styles.kpiUnit}>{unit}</span></div>
      <div className={styles.kpiLabel}>{label}</div>
    </div>
  )
}

function StatBox({ label, value, color }) {
  return (
    <div className={styles.statBox}>
      <div className={styles.statValue} style={{ color }}>{value}</div>
      <div className={styles.statLabel}>{label}</div>
    </div>
  )
}
