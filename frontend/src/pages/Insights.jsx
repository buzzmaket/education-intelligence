import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { insightsApi, documentsApi } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import styles from './Insights.module.css'

const SUGGESTED = [
  'מה הם החוזקות הבולטות של מערכת החינוך ברשות?',
  'מהם האתגרים העיקריים שעולים מהראיונות?',
  'כיצד מדדי הבגרות של הרשות משווים לממוצע הארצי?',
  'מה אחוז הנשירה ומה הסיבות העיקריות?',
  'אילו תוכניות חדשניות פועלות כיום ברשות?',
]

export default function Insights() {
  const { user } = useAuth()
  const { currentId: PROJECT_ID } = useProject()
  const [history, setHistory] = useState([])
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [docs, setDocs] = useState({})
  const bottomRef = useRef()

  useEffect(() => {
    if (!PROJECT_ID) return
    insightsApi.list(PROJECT_ID).then(r => setHistory(r.data.reverse()))
  }, [PROJECT_ID])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [history])

  const ask = async (q = question) => {
    if (!q.trim() || loading) return
    setQuestion('')
    setLoading(true)
    const optimistic = { id: 'tmp', question: q, answer: '', created_at: new Date().toISOString() }
    setHistory(h => [...h, optimistic])
    try {
      const r = await insightsApi.ask(PROJECT_ID, q, user?.id)
      setHistory(h => h.map(item => item.id === 'tmp' ? r.data : item))
      if (r.data.source_document_ids?.length) {
        loadSourceDocs(r.data.source_document_ids)
      }
    } catch {
      setHistory(h => h.filter(item => item.id !== 'tmp'))
    } finally {
      setLoading(false)
    }
  }

  const loadSourceDocs = async (ids) => {
    const newDocs = {}
    await Promise.all(ids.map(async id => {
      if (!docs[id]) {
        const r = await documentsApi.get(id)
        newDocs[id] = r.data
      }
    }))
    setDocs(d => ({ ...d, ...newDocs }))
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>תובנות AI</h1>
        <p className={styles.sub}>שאל שאלה על מערכת החינוך ברשות – Claude מנתח את כל המסמכים שנאספו</p>
      </div>

      {/* Chat history */}
      <div className={styles.chatArea}>
        {history.length === 0 && (
          <div className={styles.emptyChat}>
            <div className={styles.emptyChatIcon}>💡</div>
            <p>אין תובנות עדיין. שאל שאלה כדי להתחיל.</p>
            <div className={styles.suggested}>
              {SUGGESTED.map(s => (
                <button key={s} className={styles.suggestedBtn} onClick={() => ask(s)}>{s}</button>
              ))}
            </div>
          </div>
        )}
        {history.map(item => (
          <div key={item.id} className={styles.thread}>
            <div className={styles.questionBubble}>
              <span className={styles.questionIcon}>❓</span>
              {item.question}
            </div>
            <div className={styles.answerBubble}>
              {item.answer
                ? <ReactMarkdown>{item.answer}</ReactMarkdown>
                : <div className={styles.answerLoading}><div className="spinner" /><span>Claude חושב...</span></div>
              }
              {item.source_document_ids?.length > 0 && (
                <details className={styles.sources}>
                  <summary>מקורות ששימשו ({item.source_document_ids.length})</summary>
                  <ul>
                    {item.source_document_ids.map(id => (
                      <li key={id}>{docs[id]?.title || id}</li>
                    ))}
                  </ul>
                </details>
              )}
              <div className={styles.answerMeta}>
                {new Date(item.created_at).toLocaleString('he-IL')}
                {item.tokens_used && <span> · {item.tokens_used.toLocaleString()} טוקנים</span>}
              </div>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className={styles.inputArea}>
        <textarea
          className={styles.input}
          value={question}
          onChange={e => setQuestion(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask() } }}
          placeholder="שאל שאלה על מערכת החינוך ברשות... (Enter לשליחה)"
          rows={3}
          disabled={loading}
        />
        <button className={`btn btn-primary ${styles.sendBtn}`} onClick={() => ask()} disabled={loading || !question.trim()}>
          {loading ? <span className="spinner" /> : 'שלח'}
        </button>
      </div>
    </div>
  )
}
