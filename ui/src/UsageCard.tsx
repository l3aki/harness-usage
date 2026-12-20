import { Card, CardTitle, Skeleton } from '@kirocrew/app-sdk/ui'
import type { KeyboardEvent } from 'react'
import { fmtCompact, fmtCredits, fmtDateTime, fmtNumber, fmtShare, fmtUsd, usedTone, type HarnessUsage, type Window } from './api'
import { BILLS_CREDITS, CLI, HarnessLogo, harnessName } from './harnesses'

/** What the card says about the plan windows. */
export type QuotaView =
  | { kind: 'loading' }
  | { kind: 'windows'; windows: Window[] }
  | { kind: 'no_reading' }
  | { kind: 'no_limits' }
  | { kind: 'signed_out' }

const EM_DASH = '\u2014'

export function WindowRow({ w }: { w: Window }) {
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

function QuotaPart({ id, quota }: { id: string; quota: QuotaView }) {
  if (quota.kind === 'loading') return <Skeleton className="hu-loading-line" />
  if (quota.kind === 'windows') {
    return <div className="hu-windows">{quota.windows.map(w => <WindowRow key={w.label} w={w} />)}</div>
  }
  const text = quota.kind === 'signed_out'
    ? `Sign-in expired. Run ${CLI[id] ?? id} once to refresh it.`
    : quota.kind === 'no_reading' ? 'No reading yet' : 'No plan limits'
  return <p className="hu-message">{text}</p>
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="hu-row">
      <span className="hu-row-label">{label}</span>
      <span className="hu-row-value">{value}</span>
    </div>
  )
}

export function totalTokensText(u: HarnessUsage | undefined, id: string): string {
  if (!u) return fmtCompact(0)
  // Kiro reports credits per turn, not tokens.
  if (BILLS_CREDITS.has(id) && u.tokens.total === 0) return EM_DASH
  return fmtCompact(u.tokens.total)
}

export function costRow(u: HarnessUsage | undefined, id: string): [string, string] {
  if (BILLS_CREDITS.has(id)) return ['Credits used', fmtCredits(u?.credits ?? 0)]
  // A harness that used tokens but wrote no cost does not report one.
  if (u && u.cost === 0 && u.tokens.total > 0) return ['Total cost', EM_DASH]
  return ['Total cost', fmtUsd(u?.cost ?? 0)]
}

export function UsageCard({ id, usage, quota, plan, loading, onOpen, className = '' }: {
  id: string
  usage: HarnessUsage | undefined
  quota: QuotaView
  plan: string | null
  loading: boolean
  onOpen?: () => void
  className?: string
}) {
  const name = harnessName(id)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (onOpen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen() }
  }
  const [costLabel, costValue] = costRow(usage, id)
  return (
    <Card
      className={`${onOpen ? 'hu-card' : 'hu-card-static'} ${className}`.trim()}
      style={onOpen ? undefined : { margin: 0 }}
      onClick={onOpen}
      onKeyDown={onOpen ? onKeyDown : undefined}
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      aria-label={onOpen ? `${name} usage` : undefined}
    >
      <CardTitle><span className="hu-title-mark"><HarnessLogo id={id} /></span> {name}</CardTitle>
      {loading ? <Skeleton className="hu-loading" /> : (
        <div className="hu-card-body">
          <QuotaPart id={id} quota={quota} />
          <div className="hu-rows">
            <Row label="Plan" value={plan || EM_DASH} />
            <Row label="Total tokens" value={totalTokensText(usage, id)} />
            <Row label={costLabel} value={costValue} />
            <Row label="Sessions" value={fmtNumber(usage?.sessions ?? 0)} />
          </div>
        </div>
      )}
    </Card>
  )
}
