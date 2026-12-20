import { Card, CardTitle } from '@kirocrew/app-sdk/ui'
import { BarChart3 } from 'lucide-react'
import { fmtCompact, fmtCredits, fmtDay, fmtUsd, type HarnessUsage } from './api'
import { BILLS_CREDITS } from './harnesses'
import { UsageCard, type QuotaView } from './UsageCard'

const SEGMENTS = [
  ['cache_read', 'hu-seg-cache-read'],
  ['cache_create', 'hu-seg-cache-create'],
  ['output', 'hu-seg-output'],
  ['input', 'hu-seg-input'],
] as const

const LEGEND = [
  ['Input', 'var(--accent)'],
  ['Output', 'var(--warn)'],
  ['Cache create', 'var(--danger)'],
  ['Cache read', 'var(--muted)'],
] as const

/** Daily bars as the host's TokenDailyChart draws them: each day's share of the busiest day. */
function DailyChart({ usage, credits }: { usage: HarnessUsage | undefined; credits: boolean }) {
  const days = usage?.daily ?? []
  const value = (d: (typeof days)[number]) => (credits ? d.credits : d.total)
  const max = Math.max(0, ...days.map(value))
  return (
    <>
      <div className="hu-bars" role="img" aria-label={credits ? 'Credits per day' : 'Tokens per day'}>
        {days.map(d => {
          const pct = max > 0 ? (value(d) / max) * 100 : 0
          return (
            <div key={d.day} className="hu-bar" title={`${fmtDay(d.day)}: ${credits ? fmtCredits(d.credits) + ' credits' : fmtCompact(d.total) + ' tokens'}`}>
              {credits
                ? <div className="hu-seg-input" style={{ height: `${pct}%` }} />
                : SEGMENTS.map(([key, cls]) => (
                  <div key={key} className={cls} style={{ height: d.total > 0 ? `${(d[key] / d.total) * pct}%` : 0 }} />
                ))}
            </div>
          )
        })}
      </div>
      <div className="hu-days">{days.map(d => <span key={d.day}>{fmtDay(d.day)}</span>)}</div>
      {!credits && (
        <div className="hu-legend">
          {LEGEND.map(([label, color]) => <span key={label}><span className="hu-swatch" style={{ background: color }} /> {label}</span>)}
        </div>
      )}
    </>
  )
}

export function Detail({ id, usage, quota, plan, loading }: {
  id: string
  usage: HarnessUsage | undefined
  quota: QuotaView
  plan: string | null
  loading: boolean
}) {
  const credits = BILLS_CREDITS.has(id)
  const models = usage?.models ?? []
  return (
    <>
      <div className="hu-top">
        <Card className="hu-chart">
          <CardTitle><BarChart3 className="lucide-inline" /> {credits ? 'Spend over time (credits)' : 'Daily Token Usage'}</CardTitle>
          <DailyChart usage={usage} credits={credits} />
        </Card>
        <div className="hu-side">
          <UsageCard id={id} usage={usage} quota={quota} plan={plan} loading={loading} />
        </div>
      </div>
      <Card className="hu-table-card">
        <CardTitle><BarChart3 className="lucide-inline" /> Token Usage</CardTitle>
        <table className="hu-table">
          <thead>
            <tr>
              <th>Model</th>
              <th>Total tokens</th>
              <th>{credits ? 'Credits used' : 'Total cost'}</th>
            </tr>
          </thead>
          <tbody>
            {models.length === 0
              ? <tr><td colSpan={3} className="hu-tone-muted">No reading yet</td></tr>
              : models.map(m => (
                <tr key={m.model}>
                  <td>{m.model}</td>
                  <td>{credits && m.tokens.total === 0 ? '\u2014' : fmtCompact(m.tokens.total)}</td>
                  <td>{credits ? fmtCredits(m.credits) : m.cost === 0 && m.tokens.total > 0 ? '\u2014' : fmtUsd(m.cost)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </Card>
    </>
  )
}
