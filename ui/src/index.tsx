import { useAppApi, useNavigate } from '@kirocrew/app-sdk'
import { Btn, EmptyState, ErrorNotice, PageHeader, SegmentedControl, StatCard } from '@kirocrew/app-sdk/ui'
import { ArrowLeft, Inbox } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BASE, codexWindows, cycleStart, fmtCompact, fmtNumber, fmtUsd, kiroWindows,
  type AgyQuota, type BackendProbe, type CodexQuota, type KiroUsage, type Range, type Summary,
} from './api'
import { Detail } from './Detail'
import { harnessGroup, harnessName, ORDER, READS_QUOTA } from './harnesses'
import { CSS } from './styles'
import { UsageCard, type QuotaView } from './UsageCard'

const RANGES: { key: Range; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Weekly' },
  { key: 'month', label: 'Monthly' },
  { key: 'cycle', label: 'Current cycle' },
]

const SUBTITLE = 'The usage windows that each agent provider reports for your account. The token totals come from each harness\u2019s own logs on this machine and from the turns Crew ran.'

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export default function UsagePage() {
  const api = useAppApi()
  const navigate = useNavigate()
  const [range, setRange] = useState<Range>('today')
  const [view, setView] = useState<string | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [summaryErr, setSummaryErr] = useState('')
  const [backends, setBackends] = useState<BackendProbe[] | null>(null)
  const [kiro, setKiro] = useState<KiroUsage | null | undefined>(undefined)
  const [codex, setCodex] = useState<CodexQuota | null | undefined>(undefined)
  const [agy, setAgy] = useState<AgyQuota | null | undefined>(undefined)
  const [refreshing, setRefreshing] = useState(false)

  // Only the cycle range depends on the billing cycle, so the other ranges do not reload when Kiro's answer arrives.
  const since = range === 'cycle' ? cycleStart(kiro?.billing?.resets) : null

  const loadSummary = useCallback(async (r: Range, cycleSince: string | null) => {
    try {
      setSummaryErr('')
      const q = r === 'cycle' && cycleSince ? `&since=${cycleSince}` : ''
      setSummary(await api.get<Summary>(`${BASE}/summary?range=${r}${q}`))
    } catch (err) {
      setSummaryErr(message(err))
    }
  }, [api])

  const loadQuotas = useCallback(async (force: boolean) => {
    const backendsP = api.get<{ backends: BackendProbe[] }>('/api/acp-backends')
      .then(b => setBackends(b.backends ?? []))
      .catch(() => setBackends([]))
    const kiroP = api.get<KiroUsage>('/api/usage/kiro').then(setKiro).catch(() => setKiro(null))
    const codexP = api.get<CodexQuota>(`${BASE}/quota/codex${force ? '?force=1' : ''}`).then(setCodex).catch(() => setCodex(null))
    const agyP = api.get<AgyQuota>(`${BASE}/quota/antigravity${force ? '?force=1' : ''}`).then(setAgy).catch(() => setAgy(null))
    await Promise.all([backendsP, kiroP, codexP, agyP])
  }, [api])

  useEffect(() => { void loadQuotas(false) }, [loadQuotas])
  useEffect(() => { setSummary(null); void loadSummary(range, since) }, [range, since, loadSummary])

  const refresh = async () => {
    setRefreshing(true)
    setAgy(undefined)
    setCodex(undefined)
    await Promise.all([loadSummary(range, since), loadQuotas(true)])
    setRefreshing(false)
  }

  const usageById = useMemo(() => new Map((summary?.harnesses ?? []).map(h => [h.id, h])), [summary])

  // A card for every harness the Agent Harness settings list as Installed, whatever the range, and for any that ran turns in it.
  const ids = useMemo(() => {
    if (!backends) return null
    const set = new Set<string>()
    for (const b of backends) if (b.installed === 'installed') set.add(harnessGroup(b.id))
    for (const h of summary?.harnesses ?? []) set.add(h.id)
    const rank = (id: string) => { const i = ORDER.indexOf(id); return i < 0 ? ORDER.length : i }
    return [...set].sort((a, b) => rank(a) - rank(b) || harnessName(a).localeCompare(harnessName(b)))
  }, [backends, summary])

  const quotaFor = (id: string): QuotaView => {
    if (!READS_QUOTA.has(id)) return { kind: 'no_limits' }
    if (id === 'kiro') {
      if (kiro === undefined) return { kind: 'loading' }
      const w = kiroWindows(kiro?.billing)
      return w && w.length ? { kind: 'windows', windows: w } : { kind: 'no_reading' }
    }
    if (id === 'codex') {
      // Codex's own answer first. It has no windows without a ChatGPT sign-in; when it cannot be asked,
      // the windows Crew read from Codex's session logs stand in.
      if (codex === undefined) return { kind: 'loading' }
      if (codex?.state === 'ok') {
        return { kind: 'windows', windows: codex.windows.map(w => ({ label: w.label, usedPercent: w.used_percent, resetsAt: w.resets_at })) }
      }
      if (codex?.state === 'no_windows') return { kind: 'no_limits' }
      if (kiro === undefined) return { kind: 'loading' }
      const w = codexWindows(kiro?.codex)
      if (w === null) return { kind: 'no_reading' }
      return w.length ? { kind: 'windows', windows: w } : { kind: 'no_limits' }
    }
    if (agy === undefined) return { kind: 'loading' }
    if (agy?.state === 'signed_out') return { kind: 'signed_out' }
    if (agy?.state === 'no_windows') return { kind: 'no_limits' }
    if (agy?.state === 'ok') {
      return { kind: 'windows', windows: agy.windows.map(w => ({ label: w.label, usedPercent: w.used_percent, resetsAt: w.resets_at })) }
    }
    return { kind: 'no_reading' }
  }

  const planFor = (id: string): string | null => (id === 'kiro' ? kiro?.billing?.plan ?? null : id === 'codex' ? codex?.plan ?? null : null)

  const totals = useMemo(() => {
    if (!summary) return null
    let tokens = 0, cost = 0, sessions = 0
    for (const h of summary.harnesses) { tokens += h.tokens.total; cost += h.cost; sessions += h.sessions }
    return { tokens, cost, sessions }
  }, [summary])

  const actions = (
    <>
      {view && (
        <Btn onClick={() => setView(null)}><ArrowLeft size={14} aria-hidden="true" /> All harnesses</Btn>
      )}
      <SegmentedControl<Range> segments={RANGES} value={range} onChange={setRange} ariaLabel="Range" layoutId="harness-usage-range" collapse={false} />
      <Btn onClick={() => { void refresh() }} busy={refreshing} disabled={refreshing}>Refresh</Btn>
    </>
  )

  return (
    <div className="hu-root">
      <style>{CSS}</style>
      <PageHeader title={view ? harnessName(view) : 'Usage'} subtitle={view ? undefined : SUBTITLE} actions={actions} />
      <div className="hu-body">
        <ErrorNotice title="Could not load usage" message={summaryErr} />
        {view ? (
          <Detail id={view} usage={usageById.get(view)} quota={quotaFor(view)} plan={planFor(view)} loading={!summary} />
        ) : ids && ids.length === 0 && summary ? (
          <div className="hu-center">
            <EmptyState
              icon={<Inbox size={40} />}
              title="No harness connected"
              subtitle="Connect an agent harness in Settings to see its usage here."
              action={<Btn primary onClick={() => navigate('/settings/agent')}>Open Agent Harness settings</Btn>}
            />
          </div>
        ) : (
          <>
            <div className="hu-stats">
              <StatCard label="Total tokens" value={totals ? fmtCompact(totals.tokens) : null} />
              <StatCard label="Total cost" value={totals ? fmtUsd(totals.cost) : null} />
              <StatCard label="Sessions" value={totals ? fmtNumber(totals.sessions) : null} />
            </div>
            <div className="hu-grid">
              {(ids ?? []).map(id => (
                <UsageCard
                  key={id}
                  id={id}
                  usage={usageById.get(id)}
                  quota={quotaFor(id)}
                  plan={planFor(id)}
                  loading={!summary}
                  onOpen={() => setView(id)}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
