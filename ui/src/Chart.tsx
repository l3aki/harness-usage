import { fmtCompact, fmtCredits, fmtDay, type Chart } from './api'

/** Categorical colours by model rank (the host's --tile-* tokens); Other is gray. */
const TONES = ['var(--tile-blue)', 'var(--tile-red)', 'var(--tile-green)', 'var(--tile-orange)', 'var(--tile-purple)', 'var(--tile-teal)', 'var(--tile-pink)']
const OTHER = 'var(--tile-gray)'
const MAX_LABELS = 7

/** The next round number at or above *value*, as Usage Lens's charts.tsx picks its axis top. */
function niceCeil(value: number): number {
  if (value <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const scaled = value / magnitude
  const step = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10
  return step * magnitude
}

export function chartTitle(chart: Chart): string {
  return `${chart.metric === 'credits' ? 'Credits' : 'Tokens'} by model \u00b7 ${chart.bucket === 'hour' ? 'hourly' : 'daily'}`
}

function labelText(chart: Chart, raw: string): string {
  return chart.bucket === 'hour' ? `${raw}h` : fmtDay(raw)
}

/** Time on x, one stacked bar per bucket, one colour per model (Usage Lens StackedBars, drawn with HTML boxes). */
export function ModelChart({ chart }: { chart: Chart }) {
  const fmt = chart.metric === 'credits' ? fmtCredits : fmtCompact
  const totals = chart.labels.map((_, i) => chart.layers.reduce((sum, layer) => sum + (layer.values[i] ?? 0), 0))
  const top = niceCeil(Math.max(0, ...totals))
  const ticks = [1, 0.75, 0.5, 0.25, 0].map(f => top * f)
  const colour = (index: number, other: boolean) => (other ? OTHER : TONES[index % TONES.length])
  const stride = Math.max(1, Math.ceil(chart.labels.length / MAX_LABELS))
  const shown = chart.labels.filter((_, i) => i % stride === 0 || i === chart.labels.length - 1)
  if (chart.layers.length === 0) return <p className="hu-message">No reading yet</p>
  return (
    <div className="hu-chart">
      <div className="hu-chart-body">
        <div className="hu-yaxis" aria-hidden="true">{ticks.map(t => <span key={t}>{fmt(t)}</span>)}</div>
        <div className={`hu-plot${chart.labels.length <= 7 ? ' is-few' : ''}`} role="img" aria-label={chartTitle(chart)}>
          <div className="hu-gridlines" aria-hidden="true">{ticks.map(t => <span key={t} />)}</div>
          {chart.labels.map((raw, i) => (
            <div key={raw} className="hu-bar" title={`${labelText(chart, raw)} \u00b7 ${fmt(totals[i])}`}>
              {/* Bottom of the stack first, matching the legend: the largest model sits on the axis. */}
              {chart.layers.map((layer, k) => {
                const value = layer.values[i] ?? 0
                if (value <= 0) return null
                return <div key={layer.model} style={{ height: `${(value / top) * 100}%`, background: colour(k, layer.other) }} />
              }).reverse()}
            </div>
          ))}
        </div>
      </div>
      <div className="hu-xlabels" aria-hidden="true">{shown.map(raw => <span key={raw}>{labelText(chart, raw)}</span>)}</div>
      <div className="hu-legend">
        {chart.layers.map((layer, k) => (
          <span key={layer.model}>
            <span className="hu-swatch" style={{ background: colour(k, layer.other) }} />
            <span className="hu-legend-name">{layer.model === 'auto' ? 'Auto \u2014 backend chose, no id reported' : layer.model}</span>
            <span className="hu-legend-value">{fmt(layer.total)}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
