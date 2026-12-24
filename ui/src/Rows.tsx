import { Skeleton } from '@kirocrew/app-sdk/ui'
import { ChevronRight } from 'lucide-react'
import { fmtCompact, fmtCredits, fmtDateTime, fmtNumber, fmtShare, fmtUsd, usedTone, type HarnessUsage, type Window } from './api'
import { chartTitle, ModelChart } from './Chart'
import { BILLS_CREDITS, CLI, HarnessLogo, harnessName } from './harnesses'

/** What a row says about the plan windows. */
export type QuotaView =
  | { kind: 'loading' }
  | { kind: 'windows'; windows: Window[] }
  | { kind: 'no_reading' }
  | { kind: 'no_limits' }
  | { kind: 'signed_out' }

const EM_DASH = '\u2014'

export const COLUMNS = ['Harness', 'Plan', 'Quota', 'Tokens', 'Spend', 'Sessions']

function WindowRow({ w }: { w: Window }) {
  const tone = w.stale ? 'muted' : usedTone(w.usedPercent)
  const left = Math.max(0, 100 - w.usedPercent)
  const reset = w.resetsAt != null ? `Resets ${fmtDateTime(w.resetsAt)}` : w.resetsText ? `Resets ${w.resetsText}` : 'The provider did not report a reset time.'
  return (
    <div className="hu-window">
      <div className="hu-window-head">
        <span className="hu-window-label">{w.label}</span>
        <span className={`hu-window-value hu-tone-${tone}`}>{w.stale ? EM_DASH : `${fmtShare(w.usedPercent)} used \u00b7 ${fmtShare(left)} left`}</span>
      </div>
      <div className="hu-reset">{reset}</div>
    </div>
  )
}

/** The window with the least left: what the collapsed row shows. */
function tightest(windows: Window[]): Window | null {
  const live = windows.filter(w => !w.stale)
  return live.length ? live.reduce((a, b) => (b.usedPercent > a.usedPercent ? b : a)) : null
}

function QuotaCell({ quota }: { quota: QuotaView }) {
  if (quota.kind === 'loading') return <Skeleton className="hu-skel-wide" />
  if (quota.kind === 'windows') {
    const w = tightest(quota.windows)
    if (!w) return <span className="hu-quiet">{EM_DASH}</span>
    return (
      <>
        <span className={`hu-quota-value hu-tone-${usedTone(w.usedPercent)}`}>{fmtShare(Math.max(0, 100 - w.usedPercent))} left</span>
        <span className="hu-quiet">{w.label}</span>
      </>
    )
  }
  if (quota.kind === 'signed_out') return <span className="hu-danger">Sign-in expired</span>
  return <span className="hu-quiet">{quota.kind === 'no_limits' ? 'No plan limits' : 'No reading yet'}</span>
}

function tokensText(u: HarnessUsage | undefined, id: string): string {
  if (!u) return fmtCompact(0)
  // Kiro reports credits per turn, not tokens.
  if (BILLS_CREDITS.has(id) && u.tokens.total === 0) return EM_DASH
  return fmtCompact(u.tokens.total)
}

function spendText(u: HarnessUsage | undefined, id: string): string {
  if (BILLS_CREDITS.has(id)) return `${fmtCredits(u?.credits ?? 0)} credits`
  // A harness that used tokens but wrote no cost does not report one.
  if (u && u.cost === 0 && u.tokens.total > 0) return EM_DASH
  return fmtUsd(u?.cost ?? 0)
}

function Detail({ id, usage, quota }: { id: string; usage: HarnessUsage | undefined; quota: QuotaView }) {
  const message = quota.kind === 'signed_out'
    ? `Sign-in expired. Run ${CLI[id] ?? id} once to refresh it.`
    : quota.kind === 'no_limits' ? 'This harness reports no plan limits.'
      : quota.kind === 'no_reading' ? 'No reading yet' : null
  return (
    <div className="hu-detail">
      {quota.kind === 'windows'
        ? <div className="hu-detail-windows">{quota.windows.map(w => <WindowRow key={w.label} w={w} />)}</div>
        : message && <p className="hu-message">{message}</p>}
      {usage?.chart && (
        <>
          <div className="hu-chart-title">{chartTitle(usage.chart)}</div>
          <ModelChart chart={usage.chart} />
        </>
      )}
    </div>
  )
}

export function HarnessRow({ id, usage, quota, plan, loading, open, onToggle }: {
  id: string
  usage: HarnessUsage | undefined
  quota: QuotaView
  plan: string | null
  loading: boolean
  open: boolean
  onToggle: () => void
}) {
  const name = harnessName(id)
  const detailId = `hu-detail-${id}`
  const cell = (text: string, mono = true) => (loading ? <Skeleton className="hu-skel" /> : <span className={mono ? 'hu-num' : undefined}>{text}</span>)
  return (
    <div className="hu-row">
      <button type="button" className="hu-summary hu-cols" aria-expanded={open} aria-controls={detailId} onClick={onToggle}>
        <span className="hu-cell hu-name-cell">
          <ChevronRight size={14} aria-hidden="true" className={`hu-chevron${open ? ' is-open' : ''}`} />
          <span className="hu-title-mark"><HarnessLogo id={id} /></span>
          <span className="hu-name">{name}</span>
        </span>
        <span className="hu-cell">{cell(plan || EM_DASH, false)}</span>
        <span className="hu-cell hu-quota">{loading ? <Skeleton className="hu-skel-wide" /> : <QuotaCell quota={quota} />}</span>
        <span className="hu-cell">{cell(tokensText(usage, id))}</span>
        <span className="hu-cell">{cell(spendText(usage, id))}</span>
        <span className="hu-cell">{cell(fmtNumber(usage?.sessions ?? 0))}</span>
      </button>
      {open && !loading && <div id={detailId}><Detail id={id} usage={usage} quota={quota} /></div>}
    </div>
  )
}
