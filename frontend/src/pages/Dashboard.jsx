import { useEffect, useState } from 'react'
import { projectsApi, tasksApi } from '../lib/api'
import styles from './Dashboard.module.css'

const PHASES = [
  { num: 1, label: 'אבחון ומיפוי' },
  { num: 2, label: 'סקר' },
  { num: 3, label: 'דוח מתכלל' },
  { num: 4, label: 'יעוץ שיווקי' },
]

const STATUS_LABEL = { todo: 'פתוח', in_progress: 'בביצוע', done: 'הושלם' }
const STATUS_BADGE = { todo: 'badge-gray', in_progress: 'badge-blue', done: 'badge-green' }

export default function Dashboard() {
  const [project, setProject] = useState(null)
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)

  // TODO: replace with actual project ID from context/auth
  const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'a1b2c3d4-0000-0000-0000-000000000001'

  useEffect(() => {
    Promise.all([
      projectsApi.get(PROJECT_ID),
      tasksApi.list(PROJECT_ID),
    ]).then(([pRes, tRes]) => {
      setProject(pRes.data)
      setTasks(tRes.data)
    }).finally(() => setLoading(false))
  }, [])

  const kpis = project?.municipality_kpis?.[0]

  if (loading) return <div className={styles.loading}><div className="spinner" /></div>

  return (
    <div>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{project?.municipality}</h1>
          <p className={styles.sub}>שלב {project?.current_phase} מתוך 4 – {PHASES[project?.current_phase - 1]?.label}</p>
        </div>
        <span className="badge badge-blue">{project?.status === 'active' ? 'פעיל' : project?.status}</span>
      </div>

      {/* Phase timeline */}
      <div className={`card ${styles.timeline}`}>
        <h2 className={styles.sectionTitle}>ציר זמן</h2>
        <div className={styles.phases}>
          {PHASES.map(ph => (
            <div key={ph.num} className={`${styles.phase} ${ph.num <= project?.current_phase ? styles.phaseActive : ''} ${ph.num === project?.current_phase ? styles.phaseCurrent : ''}`}>
              <div className={styles.phaseNum}>{ph.num}</div>
              <div className={styles.phaseLabel}>{ph.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* KPI grid */}
      {kpis && (
        <div className={`card ${styles.kpiCard}`}>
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
      )}

      {/* Tasks by phase */}
      <div className={`card ${styles.tasksCard}`}>
        <h2 className={styles.sectionTitle}>משימות פתוחות</h2>
        {PHASES.map(ph => {
          const phaseTasks = tasks.filter(t => t.phase === ph.num && t.status !== 'done')
          if (!phaseTasks.length) return null
          return (
            <div key={ph.num} className={styles.phaseGroup}>
              <h3 className={styles.phaseGroupTitle}>שלב {ph.num} – {ph.label}</h3>
              {phaseTasks.map(t => (
                <div key={t.id} className={styles.taskRow}>
                  <span className={`badge ${STATUS_BADGE[t.status]}`}>{STATUS_LABEL[t.status]}</span>
                  <span className={styles.taskTitle}>{t.title}</span>
                  {t.team_members?.name && <span className={styles.taskAssignee}>{t.team_members.name}</span>}
                  {t.due_date && <span className={styles.taskDue}>{t.due_date}</span>}
                </div>
              ))}
            </div>
          )
        })}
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
