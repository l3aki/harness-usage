export const BASE = '/api/apps/harness-usage'

export type Range = 'today' | 'week' | 'month' | 'cycle'

export interface Tokens { input: number; output: number; cache_create: number; cache_read: number; total: number }
export interface ModelRow { model: string; tokens: Tokens; cost: number; credits: number }
export interface DayRow extends Tokens { day: string; credits: number }
export interface HarnessUsage {
  id: string
  tokens: Tokens
  cost: number
  credits: number
  sessions: number
  models: ModelRow[]
  daily: DayRow[]
}
export interface Summary { ok: true; range: Range; start: string; today: string; days: string[]; harnesses: HarnessUsage[] }

/** One plan window, whatever reported it. `resets` is either an epoch or the text the provider gave. */
export interface Window { label: string; usedPercent: number; resetsAt: number | null; resetsText?: string | null; stale?: boolean }

export interface AgyQuota { ok: true; state: 'ok' | 'signed_out' | 'missing' | 'error' | 'no_windows'; windows: { label: string; used_percent: number; resets_at: number | null }[] }

export interface CodexQuota { ok: true; state: 'ok' | 'no_windows' | 'missing' | 'error'; plan: string | null; windows: { label: string; used_percent: number; resets_at: number | null }[] }

/** The rows of GET /api/acp-backends this page reads. */
export interface BackendProbe { id: string; selectable: boolean; installed: 'installed' | 'missing' | 'unknown' }

interface CodexWindow { used_percent: number; resets_at: number | null; window_minutes: number | null; stale: boolean }
/** The parts of GET /api/usage/kiro this page reads. */
export interface KiroUsage {
  billing?: { credits_used?: number | null; credits_plan?: number | null; percentage?: number | null; resets?: string | null; plan?: string | null }
  codex?: { five_hour: CodexWindow | null; weekly: CodexWindow | null; captured_at: string | null } | null
}

export function windowLabel(minutes: number | null, fallback: string): string {
  if (!minutes) return fallback
  if (minutes % 1440 === 0) return `${minutes / 1440}-day window`
  if (minutes % 60 === 0) return `${minutes / 60}-hour window`
  return `${minutes}-minute window`
}

export function codexWindows(codex: KiroUsage['codex']): Window[] | null {
  if (!codex) return null
  const out: Window[] = []
  for (const [w, fallback] of [[codex.five_hour, '5-hour window'], [codex.weekly, '7-day window']] as const) {
    if (w) out.push({ label: windowLabel(w.window_minutes, fallback), usedPercent: w.used_percent, resetsAt: w.resets_at, stale: w.stale })
  }
  return out
}

export function kiroWindows(billing: KiroUsage['billing']): Window[] | null {
  if (!billing || billing.percentage == null) return null
  return [{ label: 'Credits', usedPercent: billing.percentage, resetsAt: null, resetsText: billing.resets ?? null }]
}

// ---------------------------------------------------------------- formatting

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat('en-US')
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const oneDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const dateTime = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const dayLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

export const fmtCompact = (n: number) => compact.format(n)
export const fmtNumber = (n: number) => whole.format(n)
export const fmtUsd = (n: number) => usd.format(n)
export const fmtCredits = (n: number) => oneDecimal.format(n)
export const fmtShare = (p: number) => `${Math.round(p)}%`
export const fmtDateTime = (epochSeconds: number) => dateTime.format(new Date(epochSeconds * 1000))
export const fmtDay = (iso: string) => dayLabel.format(new Date(`${iso}T12:00:00`))

/** Same thresholds as the host's utils/metricColor.ts, on the used share. */
export function usedTone(usedPercent: number): 'muted' | 'warn' | 'danger' {
  return usedPercent > 90 ? 'danger' : usedPercent > 70 ? 'warn' : 'muted'
}

/** The first day of the billing cycle that ends on `resets` (Kiro reports the day it resets, such as 2027-01-01). */
export function cycleStart(resets: string | null | undefined): string | null {
  const m = typeof resets === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(resets) : null
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  d.setMonth(d.getMonth() - 1)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
