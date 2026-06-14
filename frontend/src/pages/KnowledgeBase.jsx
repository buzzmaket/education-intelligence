import { useEffect, useRef, useState } from 'react'
import { documentsApi, integrationsApi } from '../lib/api'
import { useProject } from '../contexts/ProjectContext'
import { supabase } from '../lib/supabase'
import styles from './KnowledgeBase.module.css'

const TABS = [
  { key: 'interview',    label: 'ראיונות' },
  { key: 'survey',       label: 'סקר' },
  { key: 'api_data',     label: 'נתוני API' },
  { key: 'web_scrape',   label: 'אינטרנט' },
  { key: 'transcription',label: 'תמלולים' },
  { key: 'upload',       label: 'כללי' },
]

const SOURCE_BADGE = {
  interview: 'badge-blue', survey: 'badge-green', api_data: 'badge-yellow',
  web_scrape: 'badge-gray', transcription: 'badge-blue', upload: 'badge-gray',
}
const SOURCE_LABEL = {
  interview: 'ראיון', survey: 'סקר', api_data: 'API',
  web_scrape: 'אינטרנט', transcription: 'תמלול', upload: 'מסמך',
}
const STATUS_BADGE = { pending: 'badge-yellow', processing: 'badge-blue', ready: 'badge-green', error: 'badge-red' }
const STATUS_LABEL = { pending: 'ממתין', processing: 'מעבד...', ready: 'מוכן', error: 'שגיאה' }

export default function KnowledgeBase() {
  const { currentId: PROJECT_ID, currentProject } = useProject()
  const [activeTab, setActiveTab] = useState('interview')
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const [scraping, setScraping] = useState(false)
  const fileRef = useRef()

  const municipality = currentProject?.municipality || ''

  const loadDocs = () => {
    if (!PROJECT_ID) return
    setLoading(true)
    documentsApi.list(PROJECT_ID, { source_type: activeTab })
      .then(r => setDocs(r.data))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadDocs() }, [activeTab, PROJECT_ID])

  // Real-time updates when documents are inserted or updated
  useEffect(() => {
    if (!PROJECT_ID) return
    const channel = supabase.channel(`docs-${PROJECT_ID}-${activeTab}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'documents',
        filter: `project_id=eq.${PROJECT_ID}`
      }, loadDocs)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'documents',
        filter: `project_id=eq.${PROJECT_ID}`
      }, loadDocs)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [activeTab, PROJECT_ID])

  const handleUpload = async (e) => {
    e.preventDefault()
    const form = e.target
    const fd = new FormData(form)
    fd.append('project_id', PROJECT_ID)
    fd.append('source_type', activeTab)
    setUploading(true)
    try {
      await documentsApi.upload(fd)
      setShowUpload(false)
      form.reset()
      loadDocs()
    } finally {
      setUploading(false)
    }
  }

  const handleFetchGov = async () => {
    if (!municipality) {
      alert('לא הוגדרה רשות לפרויקט זה. ערוך את פרופיל הרשות תחילה.')
      return
    }
    setScraping(true)
    try {
      await integrationsApi.fetchGovData(PROJECT_ID, municipality)
      loadDocs()
    } catch {
      alert('שגיאה בשליפת נתונים. בדוק שהשרת פועל.')
    } finally {
      setScraping(false)
    }
  }

  const handleSearchWeb = async () => {
    if (!municipality) {
      alert('לא הוגדרה רשות לפרויקט זה')
      return
    }
    setScraping(true)
    await integrationsApi.searchWeb(PROJECT_ID, municipality)
    // Web search takes longer – poll after 15s
    setTimeout(() => { setScraping(false); loadDocs() }, 15000)
  }

  const handleScrape = async () => {
    const url = prompt('הכנס URL של אתר הרשות:')
    if (!url) return
    setScraping(true)
    await integrationsApi.scrapeWebsite(PROJECT_ID, url)
    setTimeout(() => { setScraping(false); loadDocs() }, 5000)
  }

  return (
    <div>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>מאגר ידע</h1>
          {municipality && <p className={styles.sub}>{municipality}</p>}
        </div>
        <div className={styles.actions}>
          {activeTab === 'api_data' && (
            <button className="btn btn-outline btn-sm" onClick={handleFetchGov} disabled={scraping}>
              {scraping ? <span className="spinner" /> : '🔄'} שאוב מ-data.gov.il
            </button>
          )}
          {activeTab === 'web_scrape' && (
            <>
              <button className="btn btn-outline btn-sm" onClick={handleSearchWeb} disabled={scraping}>
                {scraping ? <span className="spinner" /> : '🌐'} חיפוש אינטרנט ({municipality})
              </button>
              <button className="btn btn-outline btn-sm" onClick={handleScrape} disabled={scraping}>
                🔗 Scrape אתר ספציפי
              </button>
            </>
          )}
          <button className="btn btn-primary btn-sm" onClick={() => setShowUpload(true)}>+ הוסף מסמך</button>
        </div>
      </div>

      {/* Tabs */}
      <div className={styles.tabs}>
        {TABS.map(t => (
          <button
            key={t.key}
            className={`${styles.tab} ${activeTab === t.key ? styles.tabActive : ''}`}
            onClick={() => setActiveTab(t.key)}
          >
            {t.label}
            {activeTab === t.key && docs.length > 0 && (
              <span className={styles.tabCount}>{docs.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* Documents list */}
      {loading ? (
        <div className={styles.loading}><div className="spinner" /></div>
      ) : docs.length === 0 ? (
        <div className={styles.empty}>אין מסמכים בקטגוריה זו. לחץ "+ הוסף מסמך" להתחיל.</div>
      ) : (
        <div className={styles.docList}>
          {docs.map(doc => <DocCard key={doc.id} doc={doc} onDelete={() => { documentsApi.delete(doc.id).then(loadDocs) }} />)}
        </div>
      )}

      {/* Upload modal */}
      {showUpload && (
        <div className={styles.overlay} onClick={() => setShowUpload(false)}>
          <div className={styles.modal} onClick={e => e.stopPropagation()}>
            <h2 className={styles.modalTitle}>העלאת מסמך – {TABS.find(t => t.key === activeTab)?.label}</h2>
            <form onSubmit={handleUpload} className={styles.form}>
              <label>כותרת<input name="title" required placeholder="שם המסמך" /></label>
              <label>שלב
                <select name="phase">
                  <option value="">—</option>
                  <option value="1">שלב 1 – אבחון ומיפוי</option>
                  <option value="2">שלב 2 – סקר</option>
                  <option value="3">שלב 3 – דוח</option>
                  <option value="4">שלב 4 – שיווק</option>
                </select>
              </label>
              <label>תגיות (מופרדות בפסיקים)<input name="tags" placeholder="ראיון, חינוך, תקציב" /></label>
              <label>קובץ<input ref={fileRef} name="file" type="file" required accept=".pdf,.doc,.docx,.xlsx,.xls,.txt,.mp3,.wav,.m4a,.jpg,.png" /></label>
              <div className={styles.formActions}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowUpload(false)}>ביטול</button>
                <button type="submit" className="btn btn-primary" disabled={uploading}>
                  {uploading ? <span className="spinner" /> : 'העלה'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

function DocCard({ doc, onDelete }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div className={`card ${styles.docCard}`}>
      <div className={styles.docHeader}>
        <div className={styles.docMeta}>
          <span className={`badge ${SOURCE_BADGE[doc.source_type]}`}>{SOURCE_LABEL[doc.source_type]}</span>
          <span className={`badge ${STATUS_BADGE[doc.processing_status]}`}>{STATUS_LABEL[doc.processing_status]}</span>
          {doc.phase && <span className="badge badge-gray">שלב {doc.phase}</span>}
        </div>
        <div className={styles.docActions}>
          <button className="btn btn-ghost btn-sm" onClick={() => setExpanded(e => !e)}>{expanded ? '▲' : '▼'}</button>
          <button className="btn btn-ghost btn-sm" onClick={onDelete} title="מחק">🗑</button>
        </div>
      </div>
      <h3 className={styles.docTitle}>{doc.title}</h3>
      <div className={styles.docDate}>{new Date(doc.created_at).toLocaleDateString('he-IL')}</div>
      {doc.tags?.length > 0 && (
        <div className={styles.docTags}>{doc.tags.map(t => <span key={t} className={styles.tag}>#{t}</span>)}</div>
      )}
      {expanded && doc.content && (
        <pre className={styles.docContent}>{doc.content.slice(0, 2000)}{doc.content.length > 2000 ? '...' : ''}</pre>
      )}
    </div>
  )
}
