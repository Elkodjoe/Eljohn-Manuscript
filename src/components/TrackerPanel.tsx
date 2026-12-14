import { useEffect, useState } from 'react'
import type { Project, Chapter } from '../types'
import { api } from '../lib/db'

type TrackerData = {
  total: number
  history: { date: string; total_words: number; written: number }[]
  chapters: { id: string; title: string; status: string; word_count: number; order_index: number }[]
  lastSaved: string | null
  wordGoal: number
  dailyGoal: number
}

type Props = {
  project: Project
  chapters: Chapter[]
  sessionWords: number
  sessionStart: number
  onChanged: () => void
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10)
}

export default function TrackerPanel({ project, chapters, sessionWords, sessionStart, onChanged }: Props) {
  const [data, setData] = useState<TrackerData | null>(null)
  const [now, setNow] = useState(Date.now())
  const [dailyGoal, setDailyGoal] = useState(project.daily_goal || 1000)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => { load() }, [project.id, chapters])

  async function load() {
    setData(await api.trackerGet(project.id))
    setDailyGoal(project.daily_goal || 1000)
  }

  if (!data) return <div className="panel"><h2>Writing Tracker</h2><div className="muted">Loading...</div></div>

  const today = todayStr()
  const todayRow = data.history.find(h => h.date === today)
  const todayWritten = todayRow ? todayRow.written : 0

  // streak: consecutive days with words written, ending today (or yesterday if today is still empty)
  const byDate = new Map(data.history.map(h => [h.date, h]))
  let streak = 0
  const day = new Date()
  if (!byDate.get(todayStr())?.written) day.setDate(day.getDate() - 1)
  for (;;) {
    const key = day.toISOString().slice(0, 10)
    const row = byDate.get(key)
    if (row && row.written > 0) { streak++; day.setDate(day.getDate() - 1) }
    else break
  }

  // 7-day chart (last 7 days, oldest first)
  const days: { date: string; label: string; written: number }[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i)
    const key = d.toISOString().slice(0, 10)
    days.push({
      date: key,
      label: d.toLocaleDateString(undefined, { weekday: 'short' }),
      written: byDate.get(key)?.written || 0,
    })
  }
  const maxDay = Math.max(1, ...days.map(d => d.written))
  const todayPct = Math.min(100, Math.round((todayWritten / (dailyGoal || 1000)) * 100))
  const bookPct = Math.min(100, Math.round((data.total / (data.wordGoal || 50000)) * 100))
  const chaptersFinal = data.chapters.filter(c => c.status === 'final').length
  const sessionSecs = Math.max(0, Math.floor((now - sessionStart) / 1000))
  const sessionLabel = `${Math.floor(sessionSecs / 3600)}h ${Math.floor((sessionSecs % 3600) / 60)}m ${sessionSecs % 60}s`

  async function saveDailyGoal() {
    await api.updateProject(project.id, { daily_goal: dailyGoal })
    onChanged()
    load()
  }

  return (
    <div className="panel">
      <h2>Writing Tracker</h2>
      <p className="muted">Counts automatically from what you type. No manual logging.</p>

      <div className="stats">
        <div className="stat"><b>{todayWritten.toLocaleString()}</b><span>words today</span></div>
        <div className="stat"><b>{streak}</b><span>day streak</span></div>
        <div className="stat"><b>{Math.max(0, sessionWords).toLocaleString()}</b><span>words this session</span></div>
        <div className="stat"><b>{sessionLabel}</b><span>session time</span></div>
      </div>

      <h3>Today vs daily goal</h3>
      <div className="progress"><div className="progress-fill" style={{ width: todayPct + '%' }} /></div>
      <div className="row" style={{ marginTop: 6 }}>
        <span className="muted">{todayWritten.toLocaleString()} / {dailyGoal.toLocaleString()} words</span>
        <input type="number" style={{ width: 90 }} value={dailyGoal} onChange={e => setDailyGoal(Number(e.target.value) || 0)} />
        <button className="mini" onClick={saveDailyGoal}>Set daily goal</button>
      </div>

      <h3>Last saved</h3>
      <p className="muted">{data.lastSaved ? new Date(data.lastSaved).toLocaleString() : 'Not yet'}</p>

      <h3>Project progress</h3>
      <div className="progress"><div className="progress-fill" style={{ width: bookPct + '%' }} /></div>
      <p className="muted">
        {data.total.toLocaleString()} / {data.wordGoal.toLocaleString()} words ({bookPct}%) • {chaptersFinal}/{data.chapters.length} chapters final
      </p>

      <h3>Last 7 days</h3>
      <div className="chart">
        {days.map(d => (
          <div key={d.date} className="chart-col" title={d.date + ': ' + d.written + ' words'}>
            <div className="chart-bar-wrap">
              <div className={'chart-bar' + (d.date === today ? ' today' : '')} style={{ height: Math.max(2, (d.written / maxDay) * 100) + '%' }} />
            </div>
            <small>{d.label}</small>
            <small className="chart-num">{d.written}</small>
          </div>
        ))}
      </div>

      <h3>Chapters</h3>
      <div className="tracker-table">
        {data.chapters.map(c => (
          <div key={c.id} className="tracker-row">
            <span className="tracker-title">
              <span className={'status-dot s-' + c.status} /> {c.title}
            </span>
            <span className={'status-pill s-' + c.status}>{c.status}</span>
            <span className="muted">{c.word_count.toLocaleString()} words</span>
          </div>
        ))}
        {data.chapters.length === 0 && <div className="muted">No chapters yet.</div>}
      </div>
    </div>
  )
}
