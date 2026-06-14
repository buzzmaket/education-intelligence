import { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { tasksApi, documentsApi, projectsApi } from '../lib/api'
import { useProject } from '../contexts/ProjectContext'
import styles from './Tasks.module.css'

const PHASE_NAMES = { 1: 'אבחון ומיפוי', 2: 'סקר ונתונים', 3: 'ניתוח נתונים', 4: 'המלצות ויישום' }

const STATUS_CONFIG = {
  pending:     { label: 'ממתין',   icon: '○',  cls: 'pending' },
  in_progress: { label: 'בתהליך',  icon: '◑',  cls: 'inprogress' },
  done:        { label: 'הושלם',   icon: '●',  cls: 'done' },
  blocked:     { label: 'חסום',    icon: '✕',  cls: 'blocked' },
}

function StatusIcon({ status, size = 16 }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending
  return (
    <span className={`${styles.statusIcon} ${styles[cfg.cls]}`} style={{ fontSize: size }}>
      {cfg.icon}
    </span>
  )
}

function formatDate(d) {
  if (!d) return null
  return new Date(d).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit' })
}

function timeAgo(d) {
  if (!d) return ''
  const diff = Date.now() - new Date(d).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'עכשיו'
  if (mins < 60) return `לפני ${mins} ד'`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `לפני ${hrs} ש'`
  return new Date(d).toLocaleDateString('he-IL')
}

// ── New Task Modal ─────────────────────────────────────────────────
function NewTaskModal({ onClose, onCreated, members }) {
  const [form, setForm] = useState({ title: '', description: '', phase: 1, assigned_to: '', due_date: '' })
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!form.title.trim()) return
    setSaving(true)
    try {
      const task = await tasksApi.create({ ...form, project_id: PROJECT_ID, phase: Number(form.phase) || null, assigned_to: form.assigned_to || null, due_date: form.due_date || null })
      onCreated(task.data)
    } finally { setSaving(false) }
  }

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <h3 className={styles.modalTitle}>משימה חדשה</h3>
        <label className={styles.fieldLabel}>כותרת *</label>
        <input className={styles.fieldInput} value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="שם המשימה" autoFocus />

        <label className={styles.fieldLabel}>תיאור</label>
        <textarea className={styles.fieldTextarea} rows={3} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} placeholder="פרטים נוספים..." />

        <div className={styles.fieldRow}>
          <div>
            <label className={styles.fieldLabel}>שלב</label>
            <select className={styles.fieldSelect} value={form.phase} onChange={e => setForm(p => ({ ...p, phase: e.target.value }))}>
              {Object.entries(PHASE_NAMES).map(([k, v]) => <option key={k} value={k}>{k} – {v}</option>)}
            </select>
          </div>
          <div>
            <label className={styles.fieldLabel}>תאריך יעד</label>
            <input type="date" className={styles.fieldInput} value={form.due_date} onChange={e => setForm(p => ({ ...p, due_date: e.target.value }))} />
          </div>
        </div>

        <label className={styles.fieldLabel}>אחראי</label>
        <select className={styles.fieldSelect} value={form.assigned_to} onChange={e => setForm(p => ({ ...p, assigned_to: e.target.value }))}>
          <option value="">— לא שויך —</option>
          {(members || []).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>

        <div className={styles.modalActions}>
          <button className="btn btn-outline" onClick={onClose}>ביטול</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving || !form.title.trim()}>
            {saving ? 'שומר...' : 'צור משימה'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Attach Document Modal ──────────────────────────────────────────
function AttachDocModal({ task, attachedIds, onAttach, onClose }) {
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    documentsApi.list(PROJECT_ID).then(r => {
      const available = (r.data || []).filter(d => !attachedIds.includes(d.id))
      setDocs(available)
    }).finally(() => setLoading(false))
  }, [])

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <h3 className={styles.modalTitle}>צרף מסמך למשימה</h3>
        {loading ? <div className="spinner" /> : docs.length === 0
          ? <p style={{ color: 'var(--text-light)', textAlign: 'center', padding: '24px 0' }}>אין מסמכים זמינים</p>
          : <div className={styles.docPickList}>
            {docs.map(d => (
              <button key={d.id} className={styles.docPickItem} onClick={() => onAttach(d)}>
                <span>📄</span>
                <span className={styles.docPickTitle}>{d.title}</span>
                <span className={styles.docPickMeta}>{d.source_type}</span>
              </button>
            ))}
          </div>
        }
        <div className={styles.modalActions}>
          <button className="btn btn-outline" onClick={onClose}>סגור</button>
        </div>
      </div>
    </div>
  )
}

// ── Task Detail Panel ──────────────────────────────────────────────
function TaskPanel({ task, members, onUpdate, onClose }) {
  const [comments, setComments] = useState([])
  const [taskDocs, setTaskDocs] = useState([])
  const [commentText, setCommentText] = useState('')
  const [showAttach, setShowAttach] = useState(false)
  const [editDesc, setEditDesc] = useState(false)
  const [descDraft, setDescDraft] = useState(task.description || '')
  const [savingComment, setSavingComment] = useState(false)
  const commentsEndRef = useRef(null)

  useEffect(() => {
    setDescDraft(task.description || '')
    setEditDesc(false)
    loadComments()
    loadTaskDocs()
  }, [task.id])

  const loadComments = async () => {
    const res = await tasksApi.listComments(task.id)
    setComments(res.data || [])
  }

  const loadTaskDocs = async () => {
    const res = await tasksApi.listDocuments(task.id)
    setTaskDocs(res.data || [])
  }

  const handleStatusChange = (status) => {
    onUpdate(task.id, { status })
  }

  const handleDescSave = async () => {
    await onUpdate(task.id, { description: descDraft })
    setEditDesc(false)
  }

  const handleComment = async () => {
    if (!commentText.trim()) return
    setSavingComment(true)
    try {
      const res = await tasksApi.addComment(task.id, {
        project_id: PROJECT_ID,
        author_name: 'אני',
        content: commentText.trim(),
      })
      setComments(prev => [...prev, res.data])
      setCommentText('')
      setTimeout(() => commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
    } finally { setSavingComment(false) }
  }

  const handleAttach = async (doc) => {
    await tasksApi.attachDocument(task.id, doc.id)
    setTaskDocs(prev => [...prev, doc])
    setShowAttach(false)
  }

  const handleDetach = async (docId) => {
    await tasksApi.detachDocument(task.id, docId)
    setTaskDocs(prev => prev.filter(d => d.id !== docId))
  }

  const assigneeName = members?.find(m => m.id === task.assigned_to)?.name
    || task.team_members?.name
    || '—'

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>{task.title}</h2>
        <button className={styles.panelClose} onClick={onClose}>✕</button>
      </div>

      {/* Meta row */}
      <div className={styles.panelMeta}>
        <div className={styles.metaItem}>
          <span className={styles.metaLabel}>סטטוס</span>
          <select
            className={`${styles.statusSelect} ${styles[STATUS_CONFIG[task.status]?.cls]}`}
            value={task.status || 'pending'}
            onChange={e => handleStatusChange(e.target.value)}
          >
            {Object.entries(STATUS_CONFIG).map(([k, v]) => (
              <option key={k} value={k}>{v.icon} {v.label}</option>
            ))}
          </select>
        </div>

        <div className={styles.metaItem}>
          <span className={styles.metaLabel}>אחראי</span>
          <span className={styles.metaValue}>
            <span className={styles.avatarChip}>{assigneeName[0]}</span>
            {assigneeName}
          </span>
        </div>

        <div className={styles.metaItem}>
          <span className={styles.metaLabel}>שלב</span>
          <span className={styles.metaValue}>
            <span className="badge">{task.phase || '—'}</span>
            {task.phase ? PHASE_NAMES[task.phase] : ''}
          </span>
        </div>

        {task.due_date && (
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>תאריך יעד</span>
            <span className={styles.metaValue}>📅 {formatDate(task.due_date)}</span>
          </div>
        )}
      </div>

      {/* Description */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionTitle}>תיאור</span>
          {!editDesc && <button className={styles.editBtn} onClick={() => setEditDesc(true)}>ערוך</button>}
        </div>
        {editDesc ? (
          <div>
            <textarea
              className={styles.fieldTextarea}
              rows={4}
              value={descDraft}
              onChange={e => setDescDraft(e.target.value)}
              autoFocus
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button className="btn btn-primary btn-sm" onClick={handleDescSave}>שמור</button>
              <button className="btn btn-outline btn-sm" onClick={() => { setEditDesc(false); setDescDraft(task.description || '') }}>ביטול</button>
            </div>
          </div>
        ) : (
          <p className={styles.descText}>
            {task.description || <em style={{ color: 'var(--text-light)' }}>אין תיאור — לחץ ערוך להוספה</em>}
          </p>
        )}
      </div>

      {/* Comments */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionTitle}>תגובות</span>
          <span className={styles.sectionCount}>{comments.length}</span>
        </div>
        <div className={styles.commentsList}>
          {comments.length === 0 && (
            <p className={styles.emptyNote}>אין תגובות עדיין</p>
          )}
          {comments.map(c => (
            <div key={c.id} className={styles.comment}>
              <div className={styles.commentHeader}>
                <span className={styles.avatarChip}>{(c.author_name || '?')[0]}</span>
                <strong className={styles.commentAuthor}>{c.author_name}</strong>
                <span className={styles.commentTime}>{timeAgo(c.created_at)}</span>
              </div>
              <p className={styles.commentBody}>{c.content}</p>
            </div>
          ))}
          <div ref={commentsEndRef} />
        </div>
        <div className={styles.commentInput}>
          <textarea
            className={styles.commentTextarea}
            rows={2}
            placeholder="הוסף תגובה..."
            value={commentText}
            onChange={e => setCommentText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleComment() }}
          />
          <button className="btn btn-primary btn-sm" onClick={handleComment} disabled={savingComment || !commentText.trim()}>
            {savingComment ? '...' : 'שלח'}
          </button>
        </div>
      </div>

      {/* Documents */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionTitle}>מסמכים מצורפים</span>
          <span className={styles.sectionCount}>{taskDocs.length}</span>
          <button className={styles.attachBtn} onClick={() => setShowAttach(true)}>+ צרף</button>
        </div>
        {taskDocs.length === 0
          ? <p className={styles.emptyNote}>אין מסמכים מצורפים</p>
          : taskDocs.map(d => (
            <div key={d.id} className={styles.attachedDoc}>
              <span>📄</span>
              <span className={styles.attachedDocTitle}>{d.title}</span>
              <span className={styles.attachedDocMeta}>{d.source_type}</span>
              <button className={styles.detachBtn} onClick={() => handleDetach(d.id)} title="נתק מסמך">✕</button>
            </div>
          ))
        }
      </div>

      {showAttach && (
        <AttachDocModal
          task={task}
          attachedIds={taskDocs.map(d => d.id)}
          onAttach={handleAttach}
          onClose={() => setShowAttach(false)}
        />
      )}
    </div>
  )
}

// ── Main Tasks Page ────────────────────────────────────────────────
export default function Tasks() {
  const { currentId: PROJECT_ID } = useProject()
  const [tasks, setTasks] = useState([])
  const [members, setMembers] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)
  const [filterPhase, setFilterPhase] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterAssignee, setFilterAssignee] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()

  useEffect(() => {
    if (!PROJECT_ID) return
    setSelected(null)
    loadAll()
  }, [PROJECT_ID])

  useEffect(() => {
    const taskId = searchParams.get('task')
    if (taskId && tasks.length > 0) {
      const t = tasks.find(x => x.id === taskId)
      if (t) setSelected(t)
    }
  }, [searchParams, tasks])

  const loadAll = async () => {
    setLoading(true)
    try {
      const [tasksRes, projRes] = await Promise.all([
        tasksApi.list(PROJECT_ID),
        projectsApi.get(PROJECT_ID),
      ])
      setTasks(tasksRes.data || [])
      setMembers(projRes.data?.team_members || [])
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleUpdate = async (taskId, changes) => {
    const res = await tasksApi.update(taskId, changes)
    const updated = res.data
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, ...updated } : t))
    if (selected?.id === taskId) setSelected(prev => ({ ...prev, ...updated }))
  }

  const handleCreated = (task) => {
    setTasks(prev => [...prev, task])
    setSelected(task)
    setShowNew(false)
  }

  const handleSelect = (task) => {
    setSelected(task)
    setSearchParams({ task: task.id })
  }

  const handleClosePanel = () => {
    setSelected(null)
    setSearchParams({})
  }

  // filter
  const filtered = tasks.filter(t => {
    if (filterPhase && String(t.phase) !== filterPhase) return false
    if (filterStatus && t.status !== filterStatus) return false
    if (filterAssignee && t.assigned_to !== filterAssignee) return false
    return true
  })

  // group by phase
  const grouped = {}
  filtered.forEach(t => {
    const key = t.phase || 0
    if (!grouped[key]) grouped[key] = []
    grouped[key].push(t)
  })
  const phases = Object.keys(grouped).sort((a, b) => a - b)

  const statusCounts = { pending: 0, in_progress: 0, done: 0 }
  tasks.forEach(t => { if (statusCounts[t.status] !== undefined) statusCounts[t.status]++ })

  return (
    <div className={styles.page}>
      {/* Toolbar */}
      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <h1 className={styles.pageTitle}>משימות</h1>
          <div className={styles.statsPills}>
            <span className={styles.statPill} style={{ background: '#fef3c7', color: '#92400e' }}>⬜ {statusCounts.pending} ממתינות</span>
            <span className={styles.statPill} style={{ background: '#dbeafe', color: '#1d4ed8' }}>◑ {statusCounts.in_progress} בתהליך</span>
            <span className={styles.statPill} style={{ background: '#dcfce7', color: '#166534' }}>● {statusCounts.done} הושלמו</span>
          </div>
        </div>
        <div className={styles.toolbarRight}>
          <select className={styles.filterSelect} value={filterPhase} onChange={e => setFilterPhase(e.target.value)}>
            <option value="">כל השלבים</option>
            {Object.entries(PHASE_NAMES).map(([k, v]) => <option key={k} value={k}>{k} – {v}</option>)}
          </select>
          <select className={styles.filterSelect} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
            <option value="">כל הסטטוסים</option>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}
          </select>
          <select className={styles.filterSelect} value={filterAssignee} onChange={e => setFilterAssignee(e.target.value)}>
            <option value="">כל האחראים</option>
            {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <button className="btn btn-primary" onClick={() => setShowNew(true)}>+ משימה חדשה</button>
        </div>
      </div>

      {/* Columns */}
      <div className={styles.columns}>
        {/* Task list */}
        <div className={styles.listCol}>
          {loading
            ? <div style={{ padding: 32, textAlign: 'center' }}><div className="spinner" /></div>
            : phases.length === 0
              ? <div className={styles.emptyState}>
                  <div style={{ fontSize: 40 }}>✅</div>
                  <p>אין משימות — לחץ "+ משימה חדשה" כדי להתחיל</p>
                </div>
              : phases.map(phase => (
                <div key={phase} className={styles.phaseGroup}>
                  <div className={styles.phaseHeader}>
                    <span className={styles.phaseBadge}>{phase}</span>
                    {phase > 0 ? PHASE_NAMES[phase] : 'ללא שלב'}
                    <span className={styles.phaseCount}>{grouped[phase].length}</span>
                  </div>
                  {grouped[phase].map(t => (
                    <button
                      key={t.id}
                      className={`${styles.taskRow} ${selected?.id === t.id ? styles.taskRowActive : ''}`}
                      onClick={() => handleSelect(t)}
                    >
                      <StatusIcon status={t.status} size={14} />
                      <span className={styles.taskRowTitle}>{t.title}</span>
                      <div className={styles.taskRowMeta}>
                        {(t.team_members?.name || members.find(m => m.id === t.assigned_to)?.name) && (
                          <span className={styles.avatarChipSm} title={t.team_members?.name}>
                            {(t.team_members?.name || members.find(m => m.id === t.assigned_to)?.name || '?')[0]}
                          </span>
                        )}
                        {t.due_date && <span className={styles.dueDate}>{formatDate(t.due_date)}</span>}
                      </div>
                    </button>
                  ))}
                </div>
              ))
          }
        </div>

        {/* Detail panel */}
        <div className={`${styles.panelCol} ${selected ? styles.panelColOpen : ''}`}>
          {selected
            ? <TaskPanel
                key={selected.id}
                task={selected}
                members={members}
                onUpdate={handleUpdate}
                onClose={handleClosePanel}
              />
            : <div className={styles.panelEmpty}>
                <div style={{ fontSize: 48 }}>📋</div>
                <p>בחר משימה מהרשימה לצפייה בפרטים</p>
              </div>
          }
        </div>
      </div>

      {showNew && (
        <NewTaskModal
          members={members}
          onClose={() => setShowNew(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  )
}
