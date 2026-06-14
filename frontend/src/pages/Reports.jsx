import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { reportsApi } from '../lib/api'
import { useProject } from '../contexts/ProjectContext'
import styles from './Reports.module.css'

const PHASES = [
  { num: 1, label: 'אבחון ומיפוי' },
  { num: 2, label: 'סקר ונתונים' },
  { num: 3, label: 'דוח סיכום מתכלל' },
  { num: 4, label: 'יעוץ שיווקי ושיתוף ציבור' },
]

export default function Reports() {
  const { currentId: PROJECT_ID } = useProject()
  const [reports, setReports] = useState([])
  const [selectedReport, setSelectedReport] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [selectedPhase, setSelectedPhase] = useState(1)
  const [exportLoading, setExportLoading] = useState(false)

  useEffect(() => {
    if (!PROJECT_ID) return
    reportsApi.list(PROJECT_ID).then(r => setReports(r.data))
  }, [PROJECT_ID])

  const generate = async () => {
    setGenerating(true)
    try {
      const r = await reportsApi.generate(PROJECT_ID, selectedPhase)
      setReports(prev => [r.data, ...prev])
      setSelectedReport(r.data)
    } finally {
      setGenerating(false)
    }
  }

  const exportPdf = async (docId, title) => {
    setExportLoading(true)
    try {
      const r = await reportsApi.exportPdf(docId)
      const url = URL.createObjectURL(r.data)
      const a = document.createElement('a')
      a.href = url
      a.download = `${title}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setExportLoading(false)
    }
  }

  return (
    <div className={styles.layout}>
      {/* Sidebar */}
      <div className={styles.sidebar}>
        <h2 className={styles.sidebarTitle}>דוחות</h2>

        <div className={styles.generateBox}>
          <label className={styles.phaseLabel}>צור דוח חדש – בחר שלב:</label>
          <select value={selectedPhase} onChange={e => setSelectedPhase(+e.target.value)} className={styles.phaseSelect}>
            {PHASES.map(p => (
              <option key={p.num} value={p.num}>שלב {p.num} – {p.label}</option>
            ))}
          </select>
          <button className="btn btn-primary" onClick={generate} disabled={generating} style={{ width: '100%' }}>
            {generating ? <><span className="spinner" /> יוצר דוח...</> : '✨ צור דוח AI'}
          </button>
        </div>

        <div className={styles.reportList}>
          {reports.length === 0 && <p className={styles.noReports}>אין דוחות עדיין</p>}
          {reports.map(r => (
            <button
              key={r.id}
              className={`${styles.reportItem} ${selectedReport?.id === r.id ? styles.reportItemActive : ''}`}
              onClick={() => setSelectedReport(r)}
            >
              <span className={styles.reportTitle}>{r.title}</span>
              <span className={styles.reportDate}>{new Date(r.created_at).toLocaleDateString('he-IL')}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className={styles.content}>
        {!selectedReport ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}>📄</div>
            <p>בחר דוח מהרשימה או צור דוח חדש</p>
          </div>
        ) : (
          <>
            <div className={styles.reportHeader}>
              <h1 className={styles.reportTitle}>{selectedReport.title}</h1>
              <button
                className="btn btn-outline btn-sm"
                onClick={() => exportPdf(selectedReport.id, selectedReport.title)}
                disabled={exportLoading}
              >
                {exportLoading ? <span className="spinner" /> : '⬇️'} ייצא PDF
              </button>
            </div>
            <div className={styles.reportBody}>
              <ReactMarkdown>{selectedReport.content}</ReactMarkdown>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
